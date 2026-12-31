// Die Bilder der sechs Szenen von „So funktioniert’s“, je Szene eine Komponente, nach der id aus lib/erklaerung/szenen.js.
//
// Vertrag zwischen Abspieler und Szene: Eine Szene bekommt {daten, teile, aktiv, ruhig}.
// - daten: das Szenen-Objekt aus ohneZeilen(szenen()) (id, titel, untertitel, sprecher und die errechneten Werte). Die
//   Szene zeigt nur diese Werte und ruft keine Logik der App auf.
// - teile: ihre fertigen Bausteine (Satz, Ankunft, Strecke, Verbindung) aus bausteine.js, auf dem Server gezeichnet. Hier
//   wird keiner von ihnen nachgebaut.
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
import {HakenSymbol, ZurueckSymbol} from '../rahmen.js';
import {wertSkala, vz} from '../kurve.js';
import {ERKLAERUNG_TEXTE} from '../../lib/erklaerung/texte.js';

const B = ERKLAERUNG_TEXTE.bild;
const ms = (n) => `${n}ms`;
// Zeitpunkte eines Elements als CSS-Variablen.
const bei = (ein, aus) => ({'--ein': ms(ein), ...(aus != null && {'--aus': ms(aus)})});
// Wurzel jeder Szene: laeuft erst mit aktiv (vorher steht das erste Bild), ruhig zeigt das Endbild.
const wurzel = (name, aktiv, ruhig) => `sg-sz ${name}${aktiv ? ' laeuft' : ''}${ruhig ? ' ruhig' : ''}`;

// Ein Finger tippt: Ring über der Mitte des Ziels (das Ziel ist position: relative).
const Tipp = ({ein}) => <span className="sg-tipp" style={bei(ein)} />;

// Bildwechsel an einer Stelle: Alle Bilder liegen in derselben Zelle, Wert i gilt ab zeiten[i], bis der nächste kommt.
// Ohne Animation steht das letzte. Gleiche Werte hintereinander sind ein Bild und bewegen sich nicht. Bausteine vom Server
// stehen nicht in werte, sondern werden dort über ihre Nummer oder ihren Namen genannt (zeige holt sie).
// art: zahl (das alte Bild rollt ganz nach oben hinaus, erst dann rollt das neue von unten herein; die Zelle schneidet
// ab), folge (das alte blendet ganz aus, erst dann blendet das neue ein: für Zeilen, die sich als Ganzes ändern), innen
// (wie folge, aber der blaue Block steht: Nur Zeiten, Minuten und Zeichen darin wechseln).
// als: div für Bilder mit Blöcken; die Zelle ist so groß wie das größte Bild.
const WEG = {zahl: 280, folge: 250, innen: 250};
function Wechsel({zeiten, werte, zeige = (w) => w, art = 'zahl', className = '', als: Element = 'span'}) {
	const bilder = werte.map((w, i) => ({w, t: zeiten[i]})).filter((b, i, a) => i === 0 || b.w !== a[i - 1].w);
	return (
		<Element className={`sg-wechsel sg-${art}${className ? ` ${className}` : ''}`}>
			{bilder.map((b, i) => (
				<Element key={i} className={i === bilder.length - 1 ? 'zuletzt' : undefined} style={bei(i ? b.t + WEG[art] : b.t, bilder[i + 1]?.t)}>{zeige(b.w)}</Element>
			))}
		</Element>
	);
}

// Eine Strecke, die sich Zeile für Zeile aufbaut: ab ein, je Zeile abstand später (stil.css zählt die Zeilen).
const Reihen = ({ein, abstand, className = '', children}) => <div className={`sg-reihen ${className}`} style={{...bei(ein), '--abstand': ms(abstand)}}>{children}</div>;

// ---------- 1 Reise anlegen ----------

// strecke: Die Zeilen kommen schon, während die Reise hereinfährt (sonst steht dort kurz ein leerer Bildschirm).
const ANLEGEN = {
	teilen: 700, blatt: 1350, wahl: 2350, blattWeg: 3050, neu: 3300, anlegen: 4100, reise: 4800,
	strecke: 4950, abstand: 300,
	druck: 280,
};

const TeilenSymbol = () => (
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M6 11H5v9.5h14V11h-1" /></svg>
);

function Anlegen({daten, teile, aktiv, ruhig}) {
	const {navigator: N, zuege, umstiege} = daten;
	const A = ANLEGEN;
	const route = `${zuege[0].von} – ${zuege.at(-1).nach}`;
	return (
		<div className={wurzel('sg-anlegen', aktiv, ruhig)}>
			<div className="sg-geraet">
				<div className="sg-schirm">
					{/* Die Verbindung, stilisiert wie in einer Fahrplan-App: ohne Logo und Markenfarben. */}
					<div className="sg-ebene sg-navi" style={bei(0, A.blattWeg)}>
						<div className="sg-leiste">
							<span className="sg-zurueck"><ZurueckSymbol /></span>
							<span className="sg-teilen sg-druck" style={bei(A.teilen + A.druck)}><TeilenSymbol />{N.teilen}<Tipp ein={A.teilen} /></span>
						</div>
						<div className="sg-navi-kopf"><strong>{zuege[0].ab} – {zuege.at(-1).an}</strong><span>{route}</span></div>
						<div className="sg-navi-weg">
							{zuege.map((z, i) => (
								<div key={i} className="sg-navi-zug">
									<div className="sg-navi-halt"><b>{z.ab}</b>{z.von}</div>
									<span className="sg-chip">{z.zug}</span>
									<div className="sg-navi-halt"><b>{z.an}</b>{z.nach}</div>
									{umstiege[i] && <div className="sg-navi-umstieg">{umstiege[i]}</div>}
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
					{/* Die angelegte Reise: Ihre Strecke baut sich auf. */}
					<div className="sg-ebene sg-reise" style={bei(A.reise)}>
						<div className="sg-leiste"><strong>{route}</strong></div>
						<Reihen ein={A.strecke} abstand={A.abstand} className="sg-klein">{teile.strecke}</Reihen>
					</div>
				</div>
			</div>
		</div>
	);
}

// ---------- 2 Unterwegs ----------

// Von oben nach unten, wie man liest: Satz, Ankunft, Strecke; zuletzt springt die Lampe am Umstieg auf.
const UNTERWEGS = {satz: 200, ankunft: 900, strecke: 1900, lampe: 2450};

function Unterwegs({teile, aktiv, ruhig}) {
	const U = UNTERWEGS;
	return (
		<div className={wurzel('sg-unterwegs', aktiv, ruhig)}>
			<div className="sg-hinein" style={bei(U.satz)}>{teile.satz}</div>
			<div className="sg-hinein" style={bei(U.ankunft)}>{teile.ankunft}</div>
			<div className="sg-hinein" style={{...bei(U.strecke), '--lampe': ms(U.lampe)}}>{teile.strecke}</div>
		</div>
	);
}

// ---------- 3 Verspätung ----------

// stufen: wann die Runden 1–3 ankommen. Je Runde zwei Schläge: erst die neue Angabe (die Kurve zeichnet sich ab vorlauf
// davor zum neuen Punkt, .5s in stil.css; die Zahl wechselt), dann, wenn die Zahl steht, die Folge (umstieg: Minuten, Wort
// und Lampe im blauen Block). Nur die letzte Runde bekommt den Ring am Punkt. Der Push kommt nach der letzten Runde und
// steht danach noch 3 s (Szene 9 s).
const VERSPAETUNG = {karten: 120, stufen: [1000, 2500, 4000], vorlauf: 250, umstieg: 650, push: 5450};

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

function Verspaetung({daten, teile, aktiv, ruhig}) {
	const {start, stufen, kurve, push} = daten;
	const V = VERSPAETUNG;
	const alle = [start, ...stufen];
	// Zeitpunkte je Runde, für jedes Element um seinen Versatz verschoben; Runde 0 steht von Anfang an da.
	const zu = (versatz = 0) => [V.karten, ...V.stufen.map((t) => t + versatz)];
	return (
		<div className={wurzel('sg-verspaetung', aktiv, ruhig)}>
			<div className="sg-push" style={bei(V.push)}>
				<Logo />
				<div>
					<div className="sg-push-kopf"><span>{ERKLAERUNG_TEXTE.push.absender}</span><span>{ERKLAERUNG_TEXTE.push.wann}</span></div>
					<strong>{push.titel}</strong>
					<p>{push.text}</p>
				</div>
			</div>
			<div className="sg-hinein" style={bei(V.karten)}>
				{/* Nur die Zahl rollt; „min“, Zug und Quelle stehen still. Die Tendenz kommt mit der ersten Verspätung. */}
				<div className="ankunft-oben">
					<p className="ankunft-zeit"><Wechsel className="sg-zahl-rechts" zeiten={zu()} werte={alle.map((s) => minuten(s.versp))} /><span className="sg-einheit"> min</span></p>
					<p className="ankunft-ort">
						<strong>{start.zug} in {start.halt}</strong>laut {start.quelle}
						<Wechsel art="folge" className="sg-tendenz" zeiten={zu()} werte={alle.map((s) => s.tendenz)} zeige={(t) => B.tendenz[t] ?? '\u00a0'} />
					</p>
				</div>
				<Kurvenbild kurve={kurve} zeiten={V.stufen} vorlauf={V.vorlauf} ping={V.stufen.at(-1) + V.vorlauf} />
			</div>
			<div className="sg-hinein" style={bei(V.karten + 120)}>
				<Wechsel als="div" art="innen" zeiten={zu(V.umstieg)} werte={alle.map((_, i) => i)} zeige={(i) => teile.umstiege[i]} />
			</div>
		</div>
	);
}

// ---------- 4 Alternativen und Zugbindung ----------

// zeilen: die Verbindungen fahren ein (je abstand später); tipp/umlegen: Finger und Schalter; ticket: das Ticket zeigt den
// neuen Stand (der Schalter ist dann schon umgelegt); schloss: das Schloss am IC springt auf, gleich darauf (frei) wird
// seine Zeile erlaubt; flip: die Zeilen tauschen ihre Plätze (Dauer in stil.css); knopf: „Die nehme ich“ springt auf;
// nehmen: der Finger tippt darauf; haken: Haken am Knopf, die andere Zeile tritt zurück; strecke: darunter die neue
// Strecke, und die Weiche liegt um.
const ALTERNATIVEN = {
	anfang: 120, zeilen: 500, abstand: 200, tipp: 1800, umlegen: 2050, ticket: 2700,
	schloss: 3600, frei: 3750, flip: 4450, knopf: 5350, nehmen: 6000, haken: 6300, strecke: 6800, weiter: 250,
	druck: 280,
};

// Der Schalter der Reiseseite (app/schalter.js) als Bild, das von aus nach an springt. Knauf und Füllung bewegen sich per
// transform und opacity statt über die Übergänge von .schalter.
const Schalter = ({umlegen, tipp}) => (
	<span className="schalter sg-schalter" style={bei(umlegen)}><i className="sg-knauf" /><i className="sg-schalter-an"><i className="sg-knauf" /></i><Tipp ein={tipp} /></span>
);

// Das Ticket, wie die aufgeklappte Zeile der Reiseseite: Name und Stand, Grund, Handschalter. Damit die Szene auf einen Bildschirm passt,
// lässt das Bild die Werte der Zugbindung und die leise Zeile unter dem Schalter weg (der Grund sagt schon, was zu tun ist).
// Es bleibt so groß wie mit dem alten Stand: So stehen der Schalter und die Zeilen darunter still.
const Ticket = ({vorher, nachher, schalter, A}) => (
	<section className="ticket">
		<Wechsel als="div" art="folge" zeiten={[0, A.ticket]} werte={[vorher, nachher]} zeige={(t) => (
			<>
				<p className="ticket-kopf"><strong>{t.name}</strong>{t.stand && <span className="leise">{t.stand}</span>}</p>
				{t.grund && <div className="leise">{t.grund}</div>}
			</>
		)} />
		<div className="schalter-zeile"><span><strong>{schalter.titel}</strong></span><Schalter umlegen={A.umlegen} tipp={A.tipp} /></div>
	</section>
);

// Das Schloss an der gesperrten Verbindung, dort, wo sonst die Lampe steht. auf: Zeitpunkt, zu dem der Bügel aufspringt.
const Schloss = ({auf}) => (
	<svg className="sg-schloss" viewBox="0 0 16 20" style={bei(auf)}>
		<path className="sg-buegel" d="M4.5 9.5V6.5a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
		<rect x="2" y="9" width="12" height="9.5" rx="2.2" fill="currentColor" />
	</svg>
);

const Haken = ({ein}) => <span className="sg-haken" style={bei(ein)}><HakenSymbol /></span>;

// Die Alternativen tauschen ihre Plätze per transform (FLIP): Gezeichnet wird die Ordnung nach dem Schalter; jeder Block
// beginnt um --von verschoben an seinem Platz von vorher. Die Höhen misst die Liste selbst (wie das Kurvenbild seine
// Breite), die Bewegung bleibt in CSS. Ein Block ist eine Verbindung; die Reihenfolge ist die der Reiseseite (deren
// Gruppenüberschriften lässt das Bild weg, damit die Szene auf einen Bildschirm passt).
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

function Alternativen({daten, teile, aktiv, ruhig}) {
	const {vorher, nachher, schalter, beste} = daten;
	const A = ALTERNATIVEN;
	const [liste, weg] = useFlip(vorher.reihe);
	return (
		<div className={wurzel('sg-alternativen', aktiv, ruhig)}>
			<div className="sg-hinein" style={bei(A.anfang)}><Ticket vorher={vorher.ticket} nachher={nachher.ticket} schalter={schalter} A={A} /></div>
			<div className="verbindungen sg-liste" ref={liste}>
				{nachher.reihe.map((id) => (
					<div key={id} data-id={id} className={`sg-block${id === beste.id ? ' sg-steigt' : ''}`} style={{'--von': `${weg[id] ?? 0}px`, ...bei(A.flip)}}>
						<div className="sg-hinein" style={bei(A.zeilen + vorher.reihe.indexOf(id) * A.abstand)}>
							{id === beste.id ? (
								<Wechsel als="div" art="folge" zeiten={[0, A.frei]} werte={['gesperrt', 'erlaubt']} zeige={(w) => w === 'gesperrt'
									? <div className="sg-gesperrt"><Schloss auf={A.schloss} />{teile.vorher[id]}</div>
									: <>
										{teile.nachher[id]}
										<div className="sg-plopp" style={bei(A.knopf)}>
											<span className="knopf breit sg-druck" style={bei(A.nehmen + A.druck)}>{beste.knopf}<Haken ein={A.haken} /><Tipp ein={A.nehmen} /></span>
										</div>
									</>} />
							) : <div className="sg-leiser" style={bei(A.haken)}>{teile.nachher[id]}</div>}
						</div>
					</div>
				))}
			</div>
			<Reihen ein={A.strecke} abstand={A.weiter}>{teile.strecke}</Reihen>
		</div>
	);
}

// ---------- 5 Rückfrage ----------

// Erst ändert sich die Strecke, dann fragt die App: umschalten: Sie zeigt den Stand, zu dem die App fragt (IC angekommen,
// Umstieg offen). weg: Der Satz geht; platz: Die Strecke rückt nach unten (sie stand bis dahin dicht unter dem Satz, beide
// um die halbe Lücke zur Mitte gerückt), und die Frage gleitet in den Platz hoch (frage). tipp/haken: „Ja, drin“;
// antwort: Dann ist der Umstieg geschafft, und du sitzt im RE 4.
const RUECKFRAGE = {
	satz: 120, strecke: 300, umschalten: 1700, weg: 2400, platz: 2650, frage: 2850,
	tipp: 4300, druck: 280, haken: 4600, antwort: 5200,
};

// Wie weit die Strecke anfangs höher steht: Das Fach ist so hoch wie die Frage, der Satz davor steht oben darin.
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

function Rueckfrage({daten, teile, aktiv, ruhig}) {
	const {frage, knoepfe} = daten;
	const R = RUECKFRAGE;
	const [fach, erstes, luecke] = useLuecke();
	return (
		<div className={wurzel('sg-rueckfrage', aktiv, ruhig)}>
			{/* Oben steht, was zu tun ist; dort erscheint die Frage, wie auf der Reiseseite. Das Fach ist so hoch wie die Frage. */}
			<div className="sg-fach" ref={fach}>
				<div ref={erstes} style={{transform: `translateY(${luecke / 2}px)`}}><div className="sg-geht" style={bei(R.satz, R.weg)}>{teile.rat}</div></div>
				<div className="sg-frage" style={bei(R.frage)}>
					{teile.frage}
					{frage.kontext && <p className="leise">{frage.kontext}</p>}
					<div className="antworten">
						<span className="knopf sg-druck" style={bei(R.tipp + R.druck)}>{knoepfe.ja}<Haken ein={R.haken} /><Tipp ein={R.tipp} /></span>
						<span className="knopf zweit sg-leiser" style={bei(R.haken)}>{knoepfe.nein}</span>
					</div>
					<span className="textknopf sg-leiser" style={bei(R.haken)}>{knoepfe.anders}</span>
				</div>
			</div>
			<div className="sg-rutscht" style={{'--von': `${-luecke / 2}px`, ...bei(R.platz)}}>
				<div className="sg-hinein" style={bei(R.strecke)}>
					<Wechsel als="div" art="folge" zeiten={[0, R.umschalten, R.antwort]} werte={[0, 1, 2]} zeige={(i) => teile.strecken[i]} />
				</div>
			</div>
		</div>
	);
}

// ---------- 6 Rückblick ----------

// Die gefahrene Strecke baut sich Zeile für Zeile auf (ab strecke, je abstand); dann kommt das Ergebnis, und die Differenz
// zählt hoch (zaehlen, Bilder in stil.css).
const RUECKBLICK = {strecke: 150, abstand: 380, ergebnis: 2900, zaehlen: 150};

function Rueckblick({daten, teile, aktiv, ruhig}) {
	const {zaehler} = daten;
	const R = RUECKBLICK;
	return (
		<div className={wurzel('sg-rueckblick', aktiv, ruhig)}>
			<Reihen ein={R.strecke} abstand={R.abstand}>{teile.strecke}</Reihen>
			{/* Der Satz steht, nur die Zahl darin zählt in Bildern hoch. */}
			<p className="satz sg-hinein" style={bei(R.ergebnis)}>
				{zaehler.vor}<span className="sg-zaehler"><span className="sg-zaehler-band" style={bei(R.ergebnis + R.zaehlen)}>{zaehler.zahlen.map((n) => <span key={n}>{n}</span>)}</span></span>{zaehler.nach}
			</p>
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
