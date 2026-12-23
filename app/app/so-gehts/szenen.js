// Die Bilder der sechs Szenen von „So funktioniert’s“, je Szene eine Komponente, nach der id aus lib/erklaerung/szenen.js.
//
// Vertrag zwischen Abspieler und Szene: Eine Szene bekommt {daten, aktiv, ruhig}.
// - daten: das Szenen-Objekt aus szenen() (id, titel, untertitel, sprecher und die errechneten Werte). Die Szene zeigt
//   nur diese Werte und ruft keine Logik der App auf.
// - aktiv: Die Szene ist die gezeigte und der Abspieler hat begonnen. Animationen laufen nur dann (Klasse oder
//   Keyframes erst mit aktiv); vorher zeigt die Szene ihr erstes Bild. Der Abspieler hängt nur die gezeigte Szene ein
//   und hängt sie beim Wiederkommen neu ein: Ihre Animationen beginnen dann von vorn.
// - ruhig: „Bewegung reduzieren“. Die Szene zeigt sofort ihr Endbild, ohne jede Bewegung, und läuft nicht weiter. Die
//   CSS-Regeln der Szene schalten Animationen zusätzlich unter @media (prefers-reduced-motion: reduce) ab: Vor dem
//   Einhängen kennt der Abspieler die Einstellung noch nicht.
//   ruhig kommt auch ohne „Bewegung reduzieren“: Wer in der Pause zu einer Szene wechselt, sieht ihr Endbild statt
//   eines leeren ersten Bildes. Geht es weiter, bleibt das Endbild (ruhig) noch kurz stehen, dann kommt die nächste
//   Szene. Das Endbild muss also allein aus ruhig entstehen, ohne Animation.
// - Szenenwechsel: Der Abspieler hängt die neue Szene sofort ein, ohne die Bühne auszublenden; nur Überschrift und
//   Untertitel kommen kurz herein. Das erste Element einer Szene kommt darum früh (um 120 ms), sonst steht die Bühne leer.
// - Anhalten (Halten, Pause, Hintergrund) ist Sache des Abspielers: Er setzt die Klasse .steht, darunter stehen alle
//   CSS-Animationen still (animation-play-state), und laufen danach an derselben Stelle weiter. Darum nur CSS-Animationen
//   (Keyframes, Transitions) und keine Zeitgeber in JS; animiert werden nur transform und opacity.
// - Überschrift, Untertitel und der vorgelesene Text (daten.sprecher) setzt der Abspieler. Das Bild der Szene ist für
//   Screenreader ausgeblendet (aria-hidden) und darf keine Bedienelemente enthalten: Tippen gehört dem Abspieler.
// - Schriftgrößen in rem; wird das Bild bei großer Schrift höher als der Bildschirm, scrollt die Bühne.

//
// Choreografie: Jede Szene führt ihre Zeitpunkte (ms ab Beginn der Szene) in einer Tabelle; die Elemente bekommen sie als
// CSS-Variablen --ein (kommt) und --aus (geht), die Bewegung selbst steht in stil.css (sg-*). Ohne Animation (ruhig,
// „Bewegung reduzieren“) gelten die Grundregeln: Sie sind das Endbild. Elemente, die am Ende fehlen (Share-Sheet,
// Tipp-Ringe), sind darum im Grundzustand unsichtbar, und ihre Keyframes nennen Anfang und Ende ausdrücklich.
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Logo} from '../logo.js';
import {WeiterSymbol} from '../rahmen.js';
import {wertSkala, vz} from '../kurve.js';
import {ERKLAERUNG_TEXTE} from '../../lib/erklaerung/texte.js';

const B = ERKLAERUNG_TEXTE.bild;
const ms = (n) => `${n}ms`;
// Zeitpunkte eines Elements als CSS-Variablen.
const bei = (ein, aus) => ({'--ein': ms(ein), ...(aus != null && {'--aus': ms(aus)})});
// Wurzel jeder Szene: laeuft erst mit aktiv (vorher steht das erste Bild), ruhig zeigt das Endbild.
const wurzel = (name, aktiv, ruhig) => `sg-sz ${name}${aktiv ? ' laeuft' : ''}${ruhig ? ' ruhig' : ''}`;
const QUELLE_KLASSE = {Bahn: 'db', Transitous: 'transitous', geschätzt: 'geschaetzt'};

// Ein Finger tippt: Ring über der Mitte des Ziels (das Ziel ist position: relative).
const Tipp = ({ein}) => <span className="sg-tipp" style={bei(ein)} />;

// Bildwechsel an einer Stelle: Alle Bilder liegen in derselben Zelle, Wert i gilt ab zeiten[i], bis der nächste kommt.
// Ohne Animation steht das letzte. Gleiche Werte hintereinander sind ein Bild und bewegen sich nicht.
// art: zahl (das alte Bild rollt ganz nach oben hinaus, erst dann rollt das neue von unten herein; die Zelle schneidet
// ab), pille (die alte schrumpft weg, dann springt die neue auf), blende (Flächen überblenden), folge (das alte blendet
// ganz aus, erst dann blendet das neue ein: für Zeilen und Karten, die sich als Ganzes ändern).
// als: div für Bilder mit Blöcken (Karten, Zeilen); die Zelle ist so groß wie das größte Bild.
const WEG = {zahl: 280, pille: 280, blende: 0, folge: 250};
function Wechsel({zeiten, werte, zeige = (w) => w, art = 'zahl', className = '', als: Element = 'span'}) {
	const bilder = werte.map((w, i) => ({w, t: zeiten[i], k: JSON.stringify(w) ?? ''})).filter((b, i, a) => i === 0 || b.k !== a[i - 1].k);
	return (
		<Element className={`sg-wechsel sg-${art}${className ? ` ${className}` : ''}`}>
			{bilder.map((b, i) => (
				<Element key={i} className={i === bilder.length - 1 ? 'zuletzt' : undefined} style={bei(i ? b.t + WEG[art] : b.t, bilder[i + 1]?.t)}>{zeige(b.w)}</Element>
			))}
		</Element>
	);
}

// ---------- 1 Reise anlegen ----------

// zuege: Die Zeilen kommen schon, während die Reise hereinfährt (sonst steht dort kurz eine leere Karte).
const ANLEGEN = {
	teilen: 700, blatt: 1350, wahl: 2350, blattWeg: 3050, neu: 3300, anlegen: 4100, reise: 4800,
	zuege: 4950, abstand: 300, pille: 6000,
	druck: 280,
};

const TeilenSymbol = () => (
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M6 11H5v9.5h14V11h-1" /></svg>
);

function Anlegen({daten, aktiv, ruhig}) {
	const {navigator: N, zuege, umstiege} = daten;
	const A = ANLEGEN;
	const route = `${zuege[0].von} → ${zuege.at(-1).nach}`;
	// Die Reise baut sich auf: Zug, Umstieg, Zug.
	const reihe = zuege.flatMap((z, i) => [{zug: z}, ...(umstiege[i] ? [{umstieg: umstiege[i], bahnhof: z.nach}] : [])]);
	return (
		<div className={wurzel('sg-anlegen', aktiv, ruhig)}>
			<div className="sg-geraet">
				<div className="sg-schirm">
					{/* Die Verbindung, stilisiert wie in einer Fahrplan-App: ohne Logo und Markenfarben. */}
					<div className="sg-ebene sg-navi" style={bei(0, A.blattWeg)}>
						<div className="sg-leiste">
							<span className="sg-zurueck">‹</span>
							<span className="sg-teilen sg-druck" style={bei(A.teilen + A.druck)}><TeilenSymbol />{N.teilen}<Tipp ein={A.teilen} /></span>
						</div>
						<div className="sg-navi-kopf"><strong>{zuege[0].ab} – {zuege.at(-1).an}</strong><span>{route}</span></div>
						<div className="sg-navi-weg">
							{zuege.map((z, i) => (
								<div key={i} className="sg-navi-zug">
									<div className="sg-navi-halt"><b>{z.ab}</b>{z.von}</div>
									<span className="sg-chip">{z.zug}</span>
									<div className="sg-navi-halt"><b>{z.an}</b>{z.nach}</div>
									{umstiege[i] && <div className="sg-navi-umstieg">{umstiege[i].text}</div>}
								</div>
							))}
						</div>
					</div>
					<div className="sg-ebene sg-dunkel" style={bei(A.blatt, A.blattWeg)} />
					<div className="sg-ebene sg-blatt-ebene">
						<div className="sg-blatt" style={bei(A.blatt, A.blattWeg)}>
							<i className="sg-griff" />
							<div className="sg-apps"><i /><i /><i /><i /></div>
							<div className="sg-aktion"><i /></div>
							<div className="sg-aktion sg-wahl sg-druck" style={bei(A.wahl + A.druck)}><Logo />{N.app}<Tipp ein={A.wahl} /></div>
							<div className="sg-aktion"><i /></div>
						</div>
					</div>
					{/* Safari öffnet Weichenlotse mit dem geteilten Text: „Neue Reise“. */}
					<div className="sg-ebene sg-neu" style={bei(A.neu, A.reise)}>
						<div className="sg-leiste"><strong>{B.neueReise}</strong></div>
						<div className="sg-feld">
							<strong>{route}</strong>
							{zuege.map((z, i) => <span key={i}>{z.zug} · {z.ab}–{z.an}</span>)}
						</div>
						<span className="sg-knopf sg-druck" style={bei(A.anlegen + A.druck)}>{N.anlegen}<Tipp ein={A.anlegen} /></span>
					</div>
					{/* Die angelegte Reise: Zug für Zug. */}
					<div className="sg-ebene sg-reise" style={bei(A.reise)}>
						<div className="sg-leiste"><strong>{route}</strong></div>
						<div className="sg-mini">
							{reihe.map((r, i) => r.zug ? (
								<div key={i} className="sg-mini-zug sg-hinein" style={bei(A.zuege + i * A.abstand)}>
									<strong>{r.zug.zug}</strong>
									<span>{B.ab} {r.zug.ab} {r.zug.von}</span>
									<span>{B.an} {r.zug.an} {r.zug.nach}</span>
								</div>
							) : (
								<div key={i} className="sg-mini-umstieg sg-hinein" style={bei(A.zuege + i * A.abstand)}>
									<span><strong>{B.umstieg}</strong> · {r.umstieg.text}<small>{r.bahnhof}</small></span>
									<span className={`ampel ${r.umstieg.farbe} sg-plopp sg-fokus`} style={bei(A.pille)}>{r.umstieg.wort}</span>
								</div>
							))}
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}

// ---------- Bausteine der Reiseseite, darstellend (wie Zug und Umstieg in app/reise/[id]/page.js und app/teile.js) ----------

const Quelle = ({q}) => q ? <span className={`quelle ${QUELLE_KLASSE[q] ?? ''}`}>{q}</span> : null;

// Abweichung wie in app/teile.js; welche (Ab- oder Ankunft, mit Echtzeit) entscheidet seite() in lib/erklaerung/szenen.js.
const Abweichung = ({min}) => min == null ? null
	: min === 0 ? <span>{B.puenktlich}</span> : <span className={min > 0 ? 'spaet' : 'frueh'}>{min > 0 ? `+${min}` : min} {B.min}</span>;
// Versatz als Plakette wie in app/teile.js: +60 min, −3 min, pünktlich.
const Versatz = ({min}) => min == null ? null
	: <span className={`versatz ${min > 0 ? 'spaet' : min < 0 ? 'frueh' : 'puenktlich'}`}>{min === 0 ? B.puenktlich : `${min > 0 ? '+' : '−'}${Math.abs(min)} ${B.min}`}</span>;
// Uhrzeit wie Zeit in app/teile.js: weicht sie vom Plan ab, die neue in Farbe und die geplante durchgestrichen daneben.
const Uhrzeit = ({plan, ist}) => !ist || ist === plan ? plan
	: <span className="zeit-paar"><span className={ist > plan ? 'spaet' : 'frueh'}>{ist}</span><s className="planzeit">{plan}</s></span>;

// Ein Zug im aktuellen Plan wie Zug in der Reiseseite. zusatz: was neben dem Namen steht (sonst „unterwegs“, wenn man
// darin sitzt), damit eine Szene es eigens erscheinen lassen kann.
function Zug({z, zusatz}) {
	return (
		<div className={`zug${z.fertig ? ' fertig' : ''}`}>
			<span className="name">{z.zug} {zusatz !== undefined ? zusatz : z.unterwegs && <span className="leise">{B.unterwegs}</span>}</span>
			<span className="zeiten"><Abweichung min={z.abweichung} /> <Quelle q={z.quelle} /></span>
			<span className="halt">{B.ab} <Uhrzeit plan={z.planAb} ist={z.ab} /> {z.von}</span>
			<span className="halt">{B.an} <Uhrzeit plan={z.planAn} ist={z.an} /> {z.nach}</span>
		</div>
	);
}

// Tendenz wie auf der Ankunftskarte, mit Pfeil wie in der Reiseseite (steigt ↑, sinkt ↓).
const PFEIL = {wächst: ['steigt', '↑'], schrumpft: ['sinkt', '↓']};
const Tendenz = ({t}) => PFEIL[t] ? <>{B.tendenz[t]} <span className={`pfeil ${PFEIL[t][0]}`}>{PFEIL[t][1]}</span></> : null;

// pille: die Ampel rechts, als eigenes Element (die Szenen lassen sie aufspringen oder wechseln). notiz: die leise Zeile
// unter dem Bahnhof, als Element, wenn eine Szene sie erscheinen lässt.
const Umstieg = ({zeile, bahnhof, pille, notiz = zeile.notiz}) => (
	<div className="umstieg">
		<span className="umstieg-text"><strong>{B.umstieg}</strong> · {zeile.text}<span className="leise">{bahnhof}</span>{notiz && (typeof notiz === 'string' ? <span className="leise">{notiz}</span> : notiz)}</span>
		{pille}
	</div>
);

// ---------- 2 Unterwegs ----------

const UNTERWEGS = {strich: 120, rat: 200, karte: 900, pille: 1500, plan: 1900, umstieg: 2450};

function Unterwegs({daten, aktiv, ruhig}) {
	const s = daten.seite, U = UNTERWEGS;
	const ziel = s.zuege.at(-1).nach;
	return (
		<div className={wurzel('sg-unterwegs', aktiv, ruhig)}>
			<div className="empfehlung sg-empfehlung">
				<i className="sg-strich" style={bei(U.strich)} />
				<p className="empfehlung-text sg-hinein" style={bei(U.rat)}>{s.empfehlung}</p>
				{s.zusatz && <p className="empfehlung-zusatz sg-hinein" style={bei(U.rat)}>{s.zusatz}</p>}
			</div>
			<div className={`karte ankunft ${s.kopf.farbe} sg-hinein`} style={bei(U.karte)}>
				<div className="zeile kopfzeile">
					<small>{B.ankunft(ziel)}</small>
					<span className="plakette live sg-live"><i className="sg-puls" />{B.live}</span>
				</div>
				{s.planZeile && (
					<div className="rechnung">
						{s.planZeile.geplant && <div className="leise">{s.planZeile.geplant}</div>}
						{s.planZeile.abweichung && <div className={s.planZeile.abweichung.art === 'spaet' ? 'spaet' : 'frueh'}>{s.planZeile.abweichung.text}</div>}
					</div>
				)}
				<div className="zeit">{s.ankunft.erwartet}</div>
				<div className="stufe">
					<span className={`ampel ${s.pille.farbe} sg-plopp`} style={bei(U.pille)}>{s.pille.wort}</span>
					{s.pille.zusatz && <span className="leise">{s.pille.zusatz}</span>}
				</div>
				{s.tendenz && <div className="leise"><Tendenz t={s.tendenz} /></div>}
			</div>
			<div className="sg-h2 sg-hinein" style={bei(U.plan)}>{B.plan}</div>
			<div className="karte sg-hinein" style={bei(U.plan)}>
				{s.zuege.map((z, i) => (
					<div key={i}>
						<Zug z={z} />
						{s.umstiege[i] && <Umstieg zeile={s.umstiege[i]} bahnhof={z.nach}
							pille={<span className={`ampel ${s.umstiege[i].farbe} sg-plopp`} style={bei(U.umstieg)}>{s.umstiege[i].wort}</span>} />}
					</div>
				))}
			</div>
		</div>
	);
}

// ---------- 3 Verspätung ----------

// stufen: wann die Runden 1–3 ankommen. Je Runde zwei Schläge: erst die neue Angabe (die Kurve zeichnet sich ab vorlauf
// davor zum neuen Punkt, .5s in stil.css; Zahl und Stand wechseln), dann, wenn die Zahl steht, die Folgen (puffer: die
// Minuten des Umstiegs, kurz danach ampel: Ampeln und Fläche). Nur die letzte Runde bekommt den Ring am Punkt. Der Push
// kommt nach der letzten Runde und steht danach noch 3 s (Szene 9 s).
const VERSPAETUNG = {karten: 120, stufen: [1000, 2500, 4000], vorlauf: 250, puffer: 650, ampel: 800, push: 5450};

// Die Kurve an einem Halt (wie app/haltkurve.js), ohne Fadenkreuz: Je Runde gibt ein Deckel, der per scaleX schrumpft,
// das nächste Stück frei (ab zeiten[i] − vorlauf); ping: wann der Ring am letzten Punkt aufgeht. Raster und Achsen liegen
// über den Deckeln und stehen von Anfang an. Wie app/kurve.js misst sie ihre Breite: Eine Einheit im SVG ist ein Pixel,
// die Beschriftung bleibt so groß wie in der App, auch auf schmalen Schirmen (die Messung ist kein Zeitgeber; sie stellt
// nur das Raster neu, die Bewegung bleibt in CSS).
const KURVE = {hoehe: 132, links: 30, rechts: 36, oben: 10, unten: 22, punkt: 3.5};
const uhrMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
// Verspätung als große Zahl: +3, −2, 0 (ohne ±, das in der Kurve steht).
const minuten = (v) => v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0';

function Kurvenbild({kurve, zeiten, vorlauf, ping}) {
	const K = KURVE;
	const huelle = useRef(null);
	const [breite, setBreite] = useState(320);
	useEffect(() => {
		const el = huelle.current;
		if (!el) return;
		const ro = new ResizeObserver(([e]) => setBreite(Math.max(160, Math.round(e.contentRect.width))));
		ro.observe(el);
		return () => ro.disconnect();
	}, []);
	const t0 = uhrMin(kurve[0].zeit), t1 = uhrMin(kurve.at(-1).zeit);
	const werte = kurve.map((p) => p.versp);
	const {unten, oben, striche} = wertSkala(Math.min(...werte), Math.max(...werte, 10));
	const x = (zeit) => K.links + ((uhrMin(zeit) - t0) / (t1 - t0)) * (breite - K.links - K.rechts);
	const y = (w) => K.oben + (1 - (w - unten) / (oben - unten)) * (K.hoehe - K.oben - K.unten);
	const prozent = (v, ganz) => `${(v / ganz * 100).toFixed(2)}%`;
	const punkte = kurve.map((p) => [x(p.zeit), y(p.versp)]);
	const linie = punkte.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
	const letzter = punkte.at(-1);
	// Deckel i liegt über dem Stück bis Punkt i (samt Punkt); der letzte reicht bis zum Rand (Endbeschriftung).
	const kante = (i) => i >= punkte.length - 1 ? breite : punkte[i][0] + K.punkt + 2;
	const svg = (kinder) => <svg viewBox={`0 0 ${breite} ${K.hoehe}`}>{kinder}</svg>;
	return (
		<div className="kurve sg-kurve" ref={huelle}>
			<div className="kurve-flaeche">
				{svg(<>
					<path d={linie} className="kurve-linie ziel" />
					{punkte.map(([px, py], i) => <circle key={i} cx={px} cy={py} r={K.punkt} className="kurve-runde" />)}
					<text x={letzter[0] + 8} y={letzter[1]} className="kurve-ende" dominantBaseline="middle">{vz(werte.at(-1))}</text>
				</>)}
				{punkte.slice(1).map((_, i) => (
					<i key={i} className="sg-deckel" style={{left: prozent(kante(i), breite), right: prozent(breite - kante(i + 1), breite),
						bottom: prozent(K.unten, K.hoehe), ...bei(zeiten[i] - vorlauf)}} />
				))}
				<i className="sg-ping" style={{left: prozent(letzter[0], breite), top: prozent(letzter[1], K.hoehe), ...bei(ping)}} />
				<div className="sg-kurve-raster">
					{svg(<>
						{striche.map((w) => (
							<g key={w}>
								<line x1={K.links} x2={breite - K.rechts} y1={y(w)} y2={y(w)} className={w === 0 ? 'kurve-null' : 'kurve-raster'} />
								<text x={K.links - 6} y={y(w)} className="kurve-achse" textAnchor="end" dominantBaseline="middle">{w > 0 ? `+${w}` : w < 0 ? `−${-w}` : '0'}</text>
							</g>
						))}
						{kurve.map((p) => <text key={p.zeit} x={x(p.zeit)} y={K.hoehe - 6} className="kurve-achse" textAnchor="middle">{p.zeit}</text>)}
					</>)}
				</div>
			</div>
		</div>
	);
}

function Verspaetung({daten, aktiv, ruhig}) {
	const {start, stufen, kurve, push} = daten;
	const V = VERSPAETUNG;
	const alle = [start, ...stufen];
	const halt = start.seite.zuege[0].nach;
	// Zeitpunkte je Runde, für jedes Element um seinen Versatz verschoben; Runde 0 steht mit den Karten da.
	const zu = (versatz = 0) => [V.karten, ...V.stufen.map((t) => t + versatz)];
	const pille = (p) => (
		<span className="sg-stufe"><span className={`ampel ${p.farbe}`}>{p.wort}</span>{p.zusatz && <span className="leise">{p.zusatz}</span>}</span>
	);
	return (
		<div className={wurzel('sg-verspaetung', aktiv, ruhig)}>
			<div className="sg-push glas" style={bei(V.push)}>
				<Logo />
				<div>
					<div className="sg-push-kopf"><span>{ERKLAERUNG_TEXTE.push.absender}</span><span>{ERKLAERUNG_TEXTE.push.wann}</span></div>
					<strong>{push.titel}</strong>
					<p>{push.text}</p>
				</div>
			</div>
			<div className="karte ankunft sg-ampelkarte sg-hinein" style={bei(V.karten)}>
				{/* Die Fläche der Karte wechselt nur, wenn die Ampel wechselt. */}
				<Wechsel art="blende" className="sg-flaechen" zeiten={zu(V.ampel)} werte={alle.map((s) => s.seite.kopf.farbe)} zeige={(f) => <i className={`ankunft ${f}`} />} />
				<div className="zeile kopfzeile">
					<small>{start.zug} · {halt}</small>
					<small><Wechsel zeiten={zu()} werte={alle.map((s) => s.stand)} /></small>
				</div>
				{/* Nur die Zahl rollt; „min“ und die Quelle stehen daneben still (die Quelle wechselt nur, wenn sie sich ändert). */}
				<div className="zeit sg-versp">
					<Wechsel className="sg-zahl-rechts" zeiten={zu()} werte={alle.map((s) => minuten(s.versp))} />
					<span className="sg-einheit">{B.min}</span> <Wechsel zeiten={zu()} werte={alle.map((s) => s.quelle)} zeige={(q) => <Quelle q={q} />} />
				</div>
				<div className="stufe">
					<Wechsel art="pille" zeiten={zu(V.ampel)} werte={alle.map((s) => s.seite.pille)} zeige={pille} />
				</div>
				<div className="leise">
					<Wechsel zeiten={zu()} werte={alle.map((s) => s.tendenz)} zeige={(t) => t ? <Tendenz t={t} /> : '\u00a0'} />
				</div>
			</div>
			<div className="karte sg-hinein" style={bei(V.karten + 120)}>
				<Kurvenbild kurve={kurve} zeiten={V.stufen} vorlauf={V.vorlauf} ping={V.stufen.at(-1) + V.vorlauf} />
				<Umstieg zeile={{text: <Wechsel zeiten={zu(V.puffer)} werte={alle.map((s) => s.umstieg.text)} />}} bahnhof={halt}
					pille={<Wechsel art="pille" className="sg-rechts" zeiten={zu(V.ampel)} werte={alle.map((s) => ({farbe: s.umstieg.farbe, wort: s.umstieg.wort}))}
						zeige={(u) => <span className={`ampel ${u.farbe}`}>{u.wort}</span>} />} />
			</div>
		</div>
	);
}

// ---------- 4 Alternativen und Zugbindung ----------

// karten: die Alternativen fahren ein (je abstand später); tipp/umlegen: Finger und Schalter; karte: die Ticketkarte zeigt
// den neuen Stand (der Schalter ist dann schon umgelegt); schloss: das Schloss am IC öffnet sich, gleich darauf (frei)
// werden Fläche, Plaketten und Text der Karte erlaubt; flip: die Karten tauschen ihre Plätze (Dauer in stil.css);
// oeffnen/knopf: Die Karte klappt auf, „Die nehme ich“ springt auf; nehmen: der Finger tippt darauf; haken: Haken am
// Knopf, die andere Karte tritt zurück.
const ALTERNATIVEN = {
	ticket: 120, karten: 500, abstand: 200, tipp: 1800, umlegen: 2050, karte: 2700,
	schloss: 3600, frei: 3750, flip: 4450, oeffnen: 5200, knopf: 5350, nehmen: 6000, haken: 6300,
	druck: 280,
};

// Der Schalter der Reiseseite (app/schalter.js) als Bild. umlegen: Zeitpunkt, zu dem er von aus nach an springt.
function Schalter({an, umlegen = null, tipp = null}) {
	return (
		<span className={`schalter sg-schalter${an || umlegen != null ? ' an' : ''}${umlegen != null ? ' sg-legt-um' : ''}`} style={umlegen != null ? bei(umlegen) : undefined}>
			<i className="sg-schalter-an" /><i className="sg-knauf" />
			{tipp != null && <Tipp ein={tipp} />}
		</span>
	);
}

// Die Ticketkarte, voll wie in der Reiseseite (Zeile, Grund, Handschalter). Damit die Szene auf einen Bildschirm passt,
// lässt das Bild die Werte der Zugbindung, ihre Erklärung und die leise Zeile unter dem Schalter weg (der Grund sagt
// schon, was zu tun ist). Nach dem Schalter bleibt die Karte stehen, der Schalter an seinem Platz: Nur Zeile und Grund
// wechseln (die alten gehen, dann kommen die neuen, unten bündig über dem Schalter), und die Fläche „prüfen“ blendet in
// die des neuen Stands über, die nur so hoch ist wie er (Raster in stil.css). Darüber bleibt die Höhe der alten Karte
// frei, so steht die Liste darunter still.
function TicketKarte({vor, nach, S, A}) {
	const neu = A.karte + WEG.folge;
	const pruefen = (t) => t.zustand === 'pruefen' ? ' pruefen' : '';
	const zeilen = (t, pille = null) => (
		<>
			<div className="zeile"><strong>{t.zeile}</strong>{t.zustand === 'aufgehoben' && pille}</div>
			{t.grund && <div className="leise">{t.grund}</div>}
		</>
	);
	return (
		<div className="karte ticket sg-ticketkarte">
			<i className={`sg-tk-flaeche vor${pruefen(vor)}`} style={bei(0, neu)} />
			<i className={`sg-tk-flaeche nach${pruefen(nach)}`} style={bei(neu)} />
			<div className={`sg-tk-vor${pruefen(vor)}`} style={bei(0, A.karte)}>{zeilen(vor)}</div>
			<div className="sg-tk-nach" style={bei(neu)}>{zeilen(nach, <span className="ampel sicher sg-plopp" style={bei(neu + 250)}>{B.fernzuegeFrei}</span>)}</div>
			<div className="schalter-zeile sg-schalter-zeile"><strong>{S.titel}</strong><Schalter an={vor.an} umlegen={A.umlegen} tipp={A.tipp} /></div>
		</div>
	);
}

// Das Schloss neben „nicht erlaubt“. auf: Zeitpunkt, zu dem der Bügel aufspringt.
const Schloss = ({auf}) => (
	<svg className="sg-schloss" viewBox="0 0 16 20" style={bei(auf)}>
		<path className="sg-buegel" d="M4.5 9.5V6.5a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
		<rect x="2" y="9" width="12" height="9.5" rx="2.2" fill="currentColor" />
	</svg>
);
const Pillen = ({pillen, schloss = null}) => (
	<span className="sg-pillen">{schloss}{pillen.map((x) => <span key={x.text} className={`ampel ${x.farbe}`}>{x.text}</span>)}</span>
);

// Die Abfahrten einer Alternative wie in ihrer Karte, mit dem Ausstieg davor (wo man umsteigt).
const Weg = ({k}) => (
	<div className="weg">
		{k.ausstieg && `${k.ausstieg}: `}
		{k.weg.map((a, i) => <span key={i}>{i > 0 && B.dann}<Uhrzeit plan={a.planAb} ist={a.ab} />{a.quelle && <Quelle q={a.quelle} />} <strong>{a.zug}</strong></span>)}
	</div>
);

// Eine Alternative wie in der Liste der Reiseseite. vor/nach: die Karte vor und nach dem Schalter. Wird sie erlaubt,
// öffnet sich das Schloss, die Fläche wird deckend, Plaketten und Text wechseln. offen: die beste, aufgeklappt mit
// ihrem Knopf, der nach dem Tipp einen Haken bekommt. leiser: Zeitpunkt, zu dem eine Karte zurücktritt (die nicht
// gewählte; nur für Karten, die nicht erst erlaubt werden, deren Fläche schon eine eigene Bewegung hat).
function AltKarte({vor, nach, A, leiser = null}) {
	const frei = !vor.erlaubt && nach.erlaubt;
	const offen = nach.beste;
	const unten = (k) => (
		<>
			{!k.erlaubt && <div className="leise">{k.grund}</div>}
			<Weg k={k} />
			{k.erlaubt && k.grund && <div className="leise">{k.grund}</div>}
			{k === nach && offen && (
				<div className="sg-nehmen sg-plopp" style={bei(A.knopf)}>
					<span className="knopf breit sg-druck" style={bei(A.nehmen + A.druck)}>{nach.knopf.text}<Haken ein={A.haken} /><Tipp ein={A.nehmen} /></span>
				</div>
			)}
		</>
	);
	const zurueck = leiser != null && !frei;
	return (
		<div className={`karte klappe${frei ? ' sg-alt sg-hebt' : nach.erlaubt ? '' : ' gesperrt'}${zurueck ? ' sg-leiser' : ''}`}
			style={frei ? bei(A.frei) : zurueck ? bei(leiser) : undefined}>
			{frei && <><i className="sg-flaeche gesperrt" style={bei(0, A.frei)} /><i className="sg-flaeche frei" style={bei(A.frei)} /></>}
			<div className="zeile">
				<span><strong className={`gross${frei ? ' sg-hell' : ''}`} style={frei ? bei(A.frei) : undefined}>{nach.an}</strong> <Versatz min={nach.versatzMin} /></span>
				<span className="rechts">
					{frei
						? <Wechsel art="pille" className="sg-rechts" zeiten={[0, A.frei]} werte={[{p: vor.pillen, schloss: true}, {p: nach.pillen}]}
							zeige={(w) => <Pillen pillen={w.p} schloss={w.schloss && <Schloss auf={A.schloss} />} />} />
						: <Pillen pillen={nach.pillen} />}
					<span className={`klappe-zeichen${offen ? ' sg-klappt' : ''}`} style={offen ? bei(A.oeffnen) : undefined}><WeiterSymbol /></span>
				</span>
			</div>
			{frei ? <Wechsel als="div" art="folge" zeiten={[0, A.frei]} werte={['vor', 'nach']} zeige={(w) => unten(w === 'vor' ? vor : nach)} /> : unten(nach)}
		</div>
	);
}

// Die Alternativen tauschen ihre Plätze per transform (FLIP): Gezeichnet wird die Ordnung nach dem Schalter; jeder Block
// beginnt um --weg verschoben an seinem Platz von vorher. Die Höhen misst die Liste selbst (wie das Kurvenbild seine
// Breite), die Bewegung bleibt in CSS. Ein Block ist eine Karte; die Reihenfolge ist die der Reiseseite (deren
// Gruppenüberschriften lässt das Bild weg, damit die Szene auf einen Bildschirm passt: Ausstieg und Sperre sagt die Karte).
function useFlip(reihe) {
	const liste = useRef(null);
	const [weg, setWeg] = useState({});
	const schluessel = reihe.join('|');
	useLayoutEffect(() => {
		const el = liste.current;
		if (!el) return;
		const messen = () => {
			const bloecke = [...el.children];
			const mass = Object.fromEntries(bloecke.map((b) => [b.dataset.id, {top: b.offsetTop, hoehe: b.offsetHeight}]));
			let y = bloecke[0]?.offsetTop ?? 0;
			const neu = {};
			for (const id of schluessel.split('|')) {
				if (!mass[id]) continue;
				neu[id] = y - mass[id].top;
				y += mass[id].hoehe;
			}
			setWeg((alt) => JSON.stringify(alt) === JSON.stringify(neu) ? alt : neu);
		};
		messen();
		const ro = new ResizeObserver(messen);
		ro.observe(el);
		return () => ro.disconnect();
	}, [schluessel]);
	return [liste, weg];
}

function Alternativen({daten, aktiv, ruhig}) {
	const {vorher, nachher, schalter: S} = daten;
	const A = ALTERNATIVEN;
	const reiheVorher = vorher.reihe;
	const [liste, weg] = useFlip(reiheVorher);
	const ids = nachher.reihe;
	return (
		<div className={wurzel('sg-alternativen', aktiv, ruhig)}>
			{/* Die Ticketkarte zeigt nach dem Schalter den neuen Stand. */}
			<div className="sg-hinein" style={bei(A.ticket)}>
				<TicketKarte vor={vorher.ticket} nach={nachher.ticket} S={S} A={A} />
			</div>
			<div className="sg-alt-liste" ref={liste}>
				{ids.map((id) => {
					const vor = vorher.alternativen.find((k) => k.id === id), nach = nachher.alternativen.find((k) => k.id === id);
					return (
						<div key={id} data-id={id} className={`sg-block${nach.beste ? ' sg-steigt' : ''}`} style={{'--weg': `${weg[id] ?? 0}px`, ...bei(A.flip)}}>
							<div className="sg-hinein" style={bei(A.karten + reiheVorher.indexOf(id) * A.abstand)}>
								<AltKarte vor={vor} nach={nach} A={A} leiser={nach.beste ? null : A.haken} />
							</div>
						</div>
					);
				})}
			</div>
		</div>
	);
}

// ---------- 5 Rückfrage ----------

// Erst ändert sich der Plan, dann fragt die App: umschalten: Der Plan zeigt den Stand, zu dem die App fragt (IC
// angekommen, RE 4 unterwegs, Umstieg offen), je Zeile abstand später. weg: Die Empfehlung geht; platz: Der Plan rückt
// nach unten (er stand bis dahin dicht unter der Empfehlung, beide um die halbe Lücke zur Mitte gerückt), und die Frage
// gleitet in den Platz hoch (frage). tipp/haken: „Ja, drin“; antwort: Dann ändert sich nur der Umstieg (Ampel und Notiz).
const RUECKFRAGE = {
	karten: 120, plan: 300, umschalten: 1700, abstand: 150, weg: 2400, platz: 2650, frage: 2850,
	tipp: 4300, druck: 280, haken: 4600, antwort: 5200,
};

const Haken = ({ein}) => (
	<svg className="sg-haken" viewBox="0 0 24 24" style={bei(ein)}><path d="M6 12.5l4 4L18 8" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
// Was ein Zug in der Zeile zeigt (ohne „unterwegs“, das eigens erscheint).
const zugBild = ({unterwegs, status, ...z}) => z;

// Wie weit der Plan anfangs höher steht: Das Fach ist so hoch wie die Frage, die Empfehlung davor steht oben darin.
// Gemessen wie in useFlip, bewegt wird per transform in CSS.
function useLuecke() {
	const fach = useRef(null), erstes = useRef(null);
	const [luecke, setLuecke] = useState(0);
	useLayoutEffect(() => {
		const f = fach.current, e = erstes.current;
		if (!f || !e) return;
		const messen = () => setLuecke(Math.max(0, f.offsetHeight - e.offsetHeight));
		messen();
		const ro = new ResizeObserver(messen);
		ro.observe(f);
		return () => ro.disconnect();
	}, []);
	return [fach, erstes, luecke];
}

function Rueckfrage({daten, aktiv, ruhig}) {
	const {vorher, beiFrage, nachher, frage, knoepfe} = daten;
	const R = RUECKFRAGE;
	const [fach, erstes, luecke] = useLuecke();
	return (
		<div className={wurzel('sg-rueckfrage', aktiv, ruhig)}>
			{/* Oben steht, was zu tun ist; dort erscheint die Frage, wie in der Reiseseite. Das Fach ist so hoch wie die Frage. */}
			<div className="sg-fach" ref={fach}>
				<div ref={erstes} style={{transform: `translateY(${luecke / 2}px)`}}>
					<div className="empfehlung sg-geht" style={bei(R.karten, R.weg)}><p className="empfehlung-text">{vorher.empfehlung}</p></div>
				</div>
				<div className="sg-frage" style={bei(R.frage)}>
					<div className="empfehlung karte frage">
						<p className="empfehlung-text">{frage.text}</p>
						{frage.kontext && <p className="leise">{frage.kontext}</p>}
						<div className="antworten">
							<span className="knopf sg-druck" style={bei(R.tipp + R.druck)}>{knoepfe.ja}<Haken ein={R.haken} /><Tipp ein={R.tipp} /></span>
							<span className="knopf zweit sg-leiser" style={bei(R.haken)}>{knoepfe.nein}</span>
						</div>
					</div>
					<p className="woanders-knopf sg-leiser" style={bei(R.haken)}><span className="textknopf">{knoepfe.anders}</span></p>
				</div>
			</div>
			<div className="sg-rutscht" style={{'--weg': `${-luecke / 2}px`, ...bei(R.platz)}}>
				<div className="sg-h2 sg-hinein" style={bei(R.plan)}>{B.plan}</div>
				<div className="karte sg-hinein" style={bei(R.plan)}>
					{beiFrage.zuege.map((f, i) => {
						const v = vorher.zuege[i], t = R.umschalten + i * R.abstand;
						const gleich = JSON.stringify(zugBild(v)) === JSON.stringify(zugBild(f));
						const u = [vorher.umstiege[i], beiFrage.umstiege[i], nachher.umstiege[i]];
						const zeiten = [0, t + R.abstand, R.antwort];
						return (
							<div key={i}>
								{gleich
									? <Zug z={f} zusatz={f.unterwegs && <span className={`leise${v.unterwegs ? '' : ' sg-erscheint'}`} style={v.unterwegs ? undefined : bei(t)}>{B.unterwegs}</span>} />
									: <Wechsel als="div" art="folge" zeiten={[0, t]} werte={[v, f]} zeige={(z) => <Zug z={z} />} />}
								{u[1] && <Umstieg zeile={u[1]} bahnhof={f.nach}
									notiz={<span className="leise"><Wechsel art="folge" zeiten={zeiten} werte={u.map((x) => x.notiz ?? '')} /></span>}
									pille={<Wechsel art="pille" className="sg-rechts" zeiten={zeiten} werte={u.map((x) => ({farbe: x.farbe, wort: x.wort}))}
										zeige={(x) => <span className={`ampel ${x.farbe}`}>{x.wort}</span>} />} />}
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);
}

// ---------- 6 Rückblick ----------

// Die gebuchte Fahrt baut sich Zeile für Zeile auf (zeilen, je abstand); die Bruchstelle pulsiert einmal (puls nach ihrem
// Erscheinen, danach eine Pause von stille); dann gleitet das Weiterkommen herein, die Ergebnisse folgen, und die
// Differenz zählt hoch (zaehlen, Bilder in stil.css).
const RUECKBLICK = {karte: 100, zeilen: 250, abstand: 380, puls: 450, stille: 450, weiter: 450, ergebnis: 500, zaehlen: 150};

// Eine Zeit der gebuchten Fahrt wie GZeit im Rückblick: später rot, früher grün, „laut Fahrplan“, wenn sie von dort stammt.
const GZeit = ({t, W, ohneZeichen = false}) => !t ? null
	: <><span className={t.min > 0 ? 'spaet' : t.min < 0 ? 'frueh' : ''}>{t.zeit}</span>{t.lautFahrplan && !ohneZeichen && <span className="quelle">{W.lautFahrplan}</span>}</>;

// Ein Zug der gebuchten Fahrt wie GZug im Rückblick (ohne Ausfall, den das Beispiel nicht kennt).
function GZug({z, W, className = '', style}) {
	const beideFahrplan = z.lautFahrplan.ab && z.lautFahrplan.an && z.ist.an;
	return (
		<div className={`gf-zug ${className}`} style={style}>
			<div className="gf-kopf"><strong>{z.zug}</strong> <span className="gf-strecke">{z.strecke}</span></div>
			<dl className="gf-zeiten">
				<dt>{W.geplant}</dt><dd className="gf-plan">{z.geplant}</dd>
				{z.tatsaechlich && <><dt>{z.istWort}</dt>
					<dd className="gf-ist">{z.ist.an ? <><GZeit t={z.ist.ab} W={W} ohneZeichen={beideFahrplan} /> – <GZeit t={z.ist.an} W={W} /></> : <>{B.ab} <GZeit t={z.ist.ab} W={W} /></>}</dd></>}
			</dl>
			{z.notiz && <div className="gf-leise">{z.notiz}</div>}
			{z.gewechselt && <div className="gf-leise">{z.gewechselt}</div>}
		</div>
	);
}

const GUmstieg = ({u, W, className = '', style}) => (
	<div className={`umstieg gf-umstieg ${className}`} style={style}>
		<span><strong>{W.umstieg}</strong> <span className="gf-strecke">{u.bahnhof}</span></span>
		<span className="gf-min">{u.geplant && <>{u.geplant} {W.geplant}</>}{u.geplant && u.tatsaechlich && ' · '}
			{u.tatsaechlich && <><span className={u.reisst ? 'spaet' : ''}>{u.tatsaechlich}</span> {u.istWort}</>}</span>
	</div>
);

function Rueckblick({daten, aktiv, ruhig}) {
	const {gebucht: a, worte: W, zaehler} = daten;
	const R = RUECKBLICK;
	// Zeitpunkte der Zeilen in ihrer Reihenfolge: Bruchstelle, Zug, Umstieg; nach der Bruchstelle eine Pause.
	let t = R.zeilen;
	const takt = (bruch = false) => { const jetzt = t; t += R.abstand + (bruch ? R.puls + R.stille : 0); return jetzt; };
	// Der Zug hinter einer verpassten Umstiegs-Bruchstelle steht nur als diese da: Die Szene passt so auf einen Bildschirm,
	// und weiter geht es mit „So wärst du weitergekommen“.
	const zeilen = a.zuege.map((z) => {
		const verpasst = z.bruch && z.bruchArt === 'umstieg';
		return {z, bruch: verpasst ? takt(true) : null, zug: verpasst ? null : takt(), umstieg: z.umstieg ? takt() : null};
	});
	const weiter = t + R.weiter - R.abstand;
	const ergebnis = weiter + (a.weiter ? R.ergebnis + R.abstand : 0);
	return (
		<div className={wurzel('sg-rueckblick', aktiv, ruhig)}>
			<div className="sg-h2 sg-hinein" style={bei(R.karte)}>{W.titel}</div>
			<div className="karte gebuchte-fahrt sg-hinein" style={bei(R.karte)}>
				{zeilen.map(({z, bruch, zug, umstieg}, i) => (
					<div key={i}>
						{bruch != null && (
							<div className="gf-bruch sg-bruch sg-plopp" style={{...bei(bruch), '--puls': ms(bruch + R.puls)}}>
								<span aria-hidden="true">✕ </span>{z.bruch}<i className="sg-bruch-ring" />
							</div>
						)}
						{zug != null && <GZug z={z} W={W} className="sg-hinein" style={bei(zug)} />}
						{umstieg != null && <GUmstieg u={z.umstieg} W={W} className="sg-hinein" style={bei(umstieg)} />}
					</div>
				))}
				{a.weiter && (
					<div className="gf-teil sg-gleitet" style={bei(weiter)}>
						<div className="sg-gf-titel">{a.weiter.titel}</div>
						{a.weiter.zeilen.map((w, i) => (
							<div key={i}>
								<GZug z={w} W={W} />
								{a.weiter.umstiege[i] && <GUmstieg u={a.weiter.umstiege[i]} W={W} />}
							</div>
						))}
					</div>
				)}
				{a.ergebnis.zeilen.length > 0 && (
					<div className="gf-teil gf-ergebnis sg-erscheint" style={bei(ergebnis)}>
						{a.ergebnis.zeilen.map((z, i) => {
							const ein = bei(ergebnis + i * R.abstand);
							if (z.label) return (
								<div key={i} className="zeile sg-hinein" style={ein}>
									<span>{z.label}</span>
									{z.wert
										? <span className="leise">{z.wert}</span>
										: <span className="gf-wert">
											<span><strong>{z.zeit}</strong> <Versatz min={z.versatzMin} /></span>
											{(z.zusatz || z.angenommen) && <span className="gf-zusatz">{z.zusatz && <span className="quelle">{z.zusatz}</span>}{z.angenommen && ` ${W.angenommen}`}</span>}
										</span>}
								</div>
							);
							// Die Differenz: Die Zahl zählt in Bildern hoch, der Satz drumherum steht.
							const zahl = z.differenzMin != null && zaehler;
							return (
								<p key={i} className={`${z.differenzMin != null ? 'gf-differenz ' : ''}sg-hinein`} style={ein}>
									{zahl ? <>{zaehler.vor}<span className="sg-zaehler"><span className="sg-zaehler-band" style={bei(ergebnis + i * R.abstand + R.zaehlen)}>
										{zaehler.zahlen.map((n) => <span key={n}>{n}</span>)}
									</span></span>{zaehler.nach}</> : z.text}
								</p>
							);
						})}
					</div>
				)}
			</div>
		</div>
	);
}

export const SZENEN = {
	anlegen: Anlegen,
	unterwegs: Unterwegs,
	verspaetung: Verspaetung,
	alternativen: Alternativen,
	rueckfrage: Rueckfrage,
	rueckblick: Rueckblick,
};
