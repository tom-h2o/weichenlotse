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
//   eines leeren ersten Bildes. Geht es weiter, hängt der Abspieler die Szene neu ein (ruhig false) und sie läuft von
//   vorn, im Takt mit dem Fortschrittsbalken. Das Endbild muss also allein aus ruhig entstehen, ohne Animation.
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
import {useEffect, useRef, useState} from 'react';
import {Logo} from '../logo.js';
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
// ab), pille (die alte schrumpft weg, dann springt die neue auf), blende (Flächen überblenden).
const WEG = {zahl: 280, pille: 280, blende: 0};
function Wechsel({zeiten, werte, zeige = (w) => w, art = 'zahl', className = ''}) {
	const bilder = werte.map((w, i) => ({w, t: zeiten[i], k: JSON.stringify(w) ?? ''})).filter((b, i, a) => i === 0 || b.k !== a[i - 1].k);
	return (
		<span className={`sg-wechsel sg-${art}${className ? ` ${className}` : ''}`}>
			{bilder.map((b, i) => (
				<span key={i} className={i === bilder.length - 1 ? 'zuletzt' : undefined} style={bei(i ? b.t + WEG[art] : b.t, bilder[i + 1]?.t)}>{zeige(b.w)}</span>
			))}
		</span>
	);
}

// ---------- 1 Reise anlegen ----------

const ANLEGEN = {
	teilen: 700, blatt: 1350, wahl: 2350, blattWeg: 3050, neu: 3300, anlegen: 4100, reise: 4800,
	zuege: 5150, abstand: 350, pille: 6300,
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
									<span className={`ampel ${r.umstieg.farbe} sg-plopp`} style={bei(A.pille)}>{r.umstieg.wort}</span>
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

function Zug({z}) {
	return (
		<div className="zug">
			<span className="name">{z.zug}</span>
			<span className="zeiten"><Abweichung min={z.abweichung} /> <Quelle q={z.quelle} /></span>
			<span className="halt">{B.ab} {z.ab} {z.von}</span>
			<span className="halt">{B.an} {z.an} {z.nach}</span>
		</div>
	);
}

// Tendenz wie auf der Ankunftskarte, mit Pfeil wie in der Reiseseite (steigt ↑, sinkt ↓).
const PFEIL = {wächst: ['steigt', '↑'], schrumpft: ['sinkt', '↓']};
const Tendenz = ({t}) => PFEIL[t] ? <>{B.tendenz[t]} <span className={`pfeil ${PFEIL[t][0]}`}>{PFEIL[t][1]}</span></> : null;

// pille: die Ampel rechts, als eigenes Element (die Szenen lassen sie aufspringen oder wechseln).
const Umstieg = ({zeile, bahnhof, pille}) => (
	<div className="umstieg">
		<span className="umstieg-text"><strong>{B.umstieg}</strong> · {zeile.text}<span className="leise">{bahnhof}</span></span>
		{pille}
	</div>
);

// ---------- 2 Unterwegs ----------

const UNTERWEGS = {strich: 250, rat: 350, karte: 900, pille: 1500, plan: 1900, umstieg: 2450};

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

// stufen: wann die Runden 1–3 ankommen; zeichnen: so lange zeichnet sich die Kurve bis zum nächsten Punkt, davor.
// Je Runde nacheinander: Kurve, Zahl, Puffer, Ampel.
const VERSPAETUNG = {karten: 250, stufen: [1800, 3300, 4800], zeichnen: 650, puffer: 150, ampel: 300, push: 5900};

// Die Kurve an einem Halt (wie app/haltkurve.js), ohne Fadenkreuz: Je Runde gibt ein Deckel, der per scaleX schrumpft,
// das nächste Stück frei. Raster und Achsen liegen über den Deckeln und stehen von Anfang an. Wie app/kurve.js misst sie
// ihre Breite: Eine Einheit im SVG ist ein Pixel, die Beschriftung bleibt so groß wie in der App, auch auf schmalen
// Schirmen (die Messung ist kein Zeitgeber; sie stellt nur das Raster neu, die Bewegung bleibt in CSS).
const KURVE = {hoehe: 132, links: 30, rechts: 36, oben: 10, unten: 22, punkt: 3.5};
const uhrMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
// Verspätung als große Zahl: +3, −2, 0 (ohne ±, das in der Kurve steht).
const minuten = (v) => v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0';

function Kurvenbild({kurve, zeiten, zeichnen}) {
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
						bottom: prozent(K.unten, K.hoehe), ...bei(zeiten[i] - zeichnen)}} />
				))}
				{punkte.slice(1).map(([px, py], i) => (
					<i key={i} className="sg-ping" style={{left: prozent(px, breite), top: prozent(py, K.hoehe), ...bei(zeiten[i])}} />
				))}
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
					<small><Wechsel zeiten={zu(-V.zeichnen)} werte={alle.map((s) => s.stand)} /></small>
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
				<Kurvenbild kurve={kurve} zeiten={V.stufen} zeichnen={V.zeichnen} />
				<Umstieg zeile={{text: <Wechsel zeiten={zu(V.puffer)} werte={alle.map((s) => s.umstieg.text)} />}} bahnhof={halt}
					pille={<Wechsel art="pille" className="sg-rechts" zeiten={zu(V.ampel)} werte={alle.map((s) => ({farbe: s.umstieg.farbe, wort: s.umstieg.wort}))}
						zeige={(u) => <span className={`ampel ${u.farbe}`}>{u.wort}</span>} />} />
			</div>
		</div>
	);
}

// Platzhalter bis zu den Szenen 4–6: Titel und Untertitel.
function Platzhalter({daten}) {
	return (
		<div className="sg-platzhalter">
			<strong>{daten.titel}</strong>
			<span>{daten.untertitel}</span>
		</div>
	);
}

export const SZENEN = {
	anlegen: Anlegen,
	unterwegs: Unterwegs,
	verspaetung: Verspaetung,
	alternativen: Platzhalter,
	rueckfrage: Platzhalter,
	rueckblick: Platzhalter,
};
