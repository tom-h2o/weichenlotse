// Die Strecke der Reise: links das Gleis, rechts Züge, Umstiege und Auswege. Alle Werte kommen fertig aus lib/strecke.js
// und lib/deutung.js. Die Bausteine kennen weder Datenbank noch Sitzung, damit sie auch anderswo gehen.
import Link from 'next/link';
import {artText} from '../lib/verkehr.js';
import {quelleAmHalt, verspaetungAmHalt, zwischenhalteText, zugStoerung, zugOhneDaten, zugVorbei, vorhersageBild, zusammen, EIGENE_RECHNUNG, ZU_SPAET} from '../lib/deutung.js';
import {Abweichung, AmHalt, Zeit, Quelle} from './teile.js';
import {PfeilSymbol, UmstiegSymbol, WeiterSymbol} from './rahmen.js';
import {Signal} from './signal.js';
import Aufklapper from './aufklapper.js';
import Sprung from './sprung.js';

// ---------- Gleis ----------

// Die Mitte der beiden Spuren in der Rinne, wie --x1 und --x2 im Stylesheet.
const X = [26, 50];

// Ein Stück Gleis über die ganze Höhe seiner Zeile. spur null: Hier führt keins weiter.
const Gleis = ({spur, art = ''}) => spur == null ? null : <i className={`gleis spur${spur}${art && ` ${art}`}`} />;

// Der Bahnhof als Punkt auf dem Gleis, in der Zeile seines Namens. Ohne Gleis kein Punkt.
const Knoten = ({spur}) => spur == null ? null : <i className="knoten" />;

// Der Querstrich am Anfang und am Ende der Reise.
const Quer = ({spur}) => spur == null ? null : <i className={`quer spur${spur}`} />;

// Eine Zeile (oder ein Teil davon) mit ihrer Rinne.
const Teil = ({className = '', children}) => <div className={`teil ${className}`}>{children}</div>;

// Die Weiche: Das alte Gleis läuft blass ein Stück weiter, endet am roten Prellbock oder läuft aus; der Weg wechselt die
// Spur. Liegt er schon rechts und bleibt dort, biegt das alte Gleis nach links ab.
function WeicheBild({von, nach, stumpf}) {
	const a = X[von], ende = von === nach ? X[0] : a;
	return (
		<svg className="weiche-bild" viewBox="0 0 76 64" width="76" height="64" aria-hidden="true">
			{stumpf && <path className={`alt ${stumpf}`} d={von === nach ? `M${a} 0C${a} 28 ${ende} 20 ${ende} 50` : `M${a} 0V50`} />}
			{stumpf === 'rot' && <path className="prellbock" d={`M${ende - 10.5} 50h21`} />}
			{nach != null && <path className="weg" d={von === nach ? `M${a} 0V64` : `M${a} 0C${a} 40 ${X[nach]} 22 ${X[nach]} 64`} />}
		</svg>
	);
}

const Weiche = ({w, children}) => (
	<Teil className={`weiche${w.blass ? ' blass' : ''}`}>
		<WeicheBild {...w} />
		<Gleis spur={w.nach} art="darunter" />
		{children}
	</Teil>
);

// Der Plan hält noch, und die Auswege zweigen blass nach rechts ab.
const Abzweig = ({spur, children}) => (
	<Teil className="weiche">
		{spur === 0 && <><svg className="weiche-bild" viewBox="0 0 76 64" width="76" height="64" aria-hidden="true"><path className="alt" d="M26 0C26 40 50 22 50 64" /></svg><Gleis spur={1} art="darunter neben" /></>}
		<Gleis spur={spur} />
		{children}
	</Teil>
);

// ---------- Zug ----------

// Ein Halt als ganze Zeile zum Antippen. scroll={false} an allen Halt-Links: Die Reise bleibt stehen. Sonst bliebe Next
// mit dem Scrollen auf den Inhalt des Blatts hängen (beim Öffnen ist das <dialog> noch zu) und holte es beim nächsten
// Auffrischen nach.
const Halt = ({href, className = '', children}) => href
	? <Link className={`haltzeile ${className}`} href={href} scroll={false}>{children}<WeiterSymbol /></Link>
	: <div className={className}>{children}</div>;
const haltAdresse = (link, halt) => link && halt ? `${link}/${halt.i}/${halt.j}` : null;

const PFEIL = {steigt: ['hoch', 'Prognose steigt'], sinkt: ['runter', 'Prognose sinkt']};
const Pfeil = ({r}) => PFEIL[r] ? <span className={`pfeil ${r}`} title={PFEIL[r][1]} role="img" aria-label={PFEIL[r][1]}><PfeilSymbol richtung={PFEIL[r][0]} /></span> : null;

// Der aufklappbare Laufweg: alle Halte mit Zeit, Quelle und Gleis. link: Adresse der Halte dieses Zugs, tendenzen: Pfeil je
// Halt; beides nur im Plan. faehrt: Man sitzt darin, dann steht der Punkt zwischen dem letzten und dem nächsten Halt.
export function Laufweg({halte, titel, richtung, jetzt, link = null, tendenzen = [], faehrt = false}) {
	const text = titel ?? (halte?.length > 2 ? zwischenhalteText(halte.length - 2, richtung) : null);
	if (!text || !(halte?.length >= 2)) return null;
	const naechster = faehrt ? halte.findIndex((h) => new Date(h.zeit) > jetzt) : -1;
	return (
		<Aufklapper className="laufweg" titel={text}>
			<ol>
				{halte.map((h, i) => {
					const vorbei = new Date(h.zeit) <= jetzt;
					const zeile = (
						<>
							<span>{h.name}{h.ausfall ? ' (Halt entfällt)' : ''}{h.gleis ? <span className="leise"> · Gl. {h.gleis}</span> : null}
								<span className="uhr"><Zeit plan={h.plan} ist={h.zeit} /><AmHalt min={verspaetungAmHalt(h)} />{!vorbei && <Pfeil r={tendenzen[i]} />}<Quelle q={quelleAmHalt(h)} /></span></span>
						</>
					);
					return (
						<li key={i} className={[h.ausfall && 'entfaellt', vorbei && 'vorbei', i === naechster && 'naechster'].filter(Boolean).join(' ')}>
							<i />
							{link ? <Link className="haltzeile" href={`${link}/${i}`} scroll={false}>{zeile}<WeiterSymbol /></Link> : zeile}
						</li>
					);
				})}
			</ol>
		</Aufklapper>
	);
}

// „ab 15:15 Stuttgart Hbf, Gleis 8“, mit Planzeit und Quelle.
const AbAn = ({wort, plan, ist, quelle, ort, gleis, href = null}) => (
	<Halt href={href} className="abzeile"><span>{wort} <Zeit plan={plan} ist={ist} /><Quelle q={quelle} /> {ort}{gleis ? `, Gleis ${gleis}` : ''}</span></Halt>
);

// Ein Zug: Schild, Abweichung, Störung, Laufweg. link: Adresse seiner Halte. zeiten: mit Abfahrt und Ankunft, wo kein
// Umstieg sie schon nennt. fuss: mit dem Weg vom letzten Halt zum Ziel. etikett(p): fertige Vermerke, etwa an angehängten Zügen.
// gemeldet: was die Prüfung am Vorabend an diesem Zug fand, solange es noch keine Echtzeit gibt.
export function Zugzeile({p, laufweg, vermerk = null, jetzt, hier = null, link = null, tendenzen = [], etikett = null, zeiten = false, fuss = false, gemeldet = null}) {
	const haltLink = (j) => link && p.halte?.length >= 2 ? `${link}/${j}` : null;
	const stoerung = gemeldet ?? zugStoerung(p), ohneDaten = zugOhneDaten(p);
	return (
		<div className="zugzeile">
			<div className="zug-kopf">
				<span className="schild">{p.zug}</span>
				{/* Ohne Echtzeit weiß niemand, ob der Zug pünktlich ist: dann nicht „pünktlich“ behaupten. Vor der Beobachtung: nichts. */}
				{p.status && (p.echtzeit || p.status === 'fertig' || p.ausfall
					? <span><Abweichung min={p.status === 'kommt' ? p.verspAb : p.verspAn} />{p.status !== 'fertig' && !p.ausfall && <Quelle q={p.quelle} />}</span>
					: <span className="leise">ohne Echtzeit</span>)}
				{stoerung && <span className="stoerung">{stoerung}</span>}
				{etikett?.(p)}
			</div>
			{vermerk && <p className="leise">{vermerk}</p>}
			{ohneDaten && <p className="leise">{ohneDaten}</p>}
			{zeiten && (
				<>
					<AbAn wort="ab" plan={p.planAb} ist={p.ab} ort={p.von.name} gleis={p.gleisAb} href={haltLink(0)} />
					<AbAn wort="an" plan={p.planAn} ist={p.an} ort={p.nach.name} gleis={p.gleisAn} href={haltLink(p.halte?.length - 1)} />
				</>
			)}
			<Laufweg halte={p.halte} titel={laufweg} richtung={p.richtung} jetzt={jetzt} link={haltLink(0) && link} tendenzen={tendenzen} faehrt={hier != null} />
			{fuss && p.fussDanachMin > 0 && <p className="leise">dann {p.fussDanachMin} min zu Fuß</p>}
		</div>
	);
}

// ---------- Umstieg ----------

// Minuten, Wort und Zeichen. Vorgelesen wird der ganze Satz. Hat die App selbst gerechnet, steht das als Schild unter
// dem Wort, wie „Transitous“ am Zug; VoiceOver liest es mit.
function Stand({bild}) {
	const [zahl, einheit] = bild.minuten?.split(' ') ?? [];
	return (
		<div className="umstieg-stand">
			<span>
				<span aria-hidden="true">{zahl && <b><UmstiegSymbol />{zahl}<small> {einheit}</small></b>}{bild.wort && <em>{bild.wort}</em>}</span>
				<span className="sr-only">{bild.sprich}</span>
				{bild.eigen && <span className="quelle">{EIGENE_RECHNUNG}</span>}
			</span>
			<Signal zeichen={bild.zeichen} />
		</div>
	);
}

// Ein Umstieg außerhalb der Strecke, in der gebuchten Verbindung: derselbe blaue Block, ohne Gleis.
export function Umstieg({u}) {
	const bild = vorhersageBild(u);
	return (
		<div className="umstieg blau">
			<p>Umstieg in <strong>{u.bahnhof.name}</strong>{bild.notiz && <span className="leise">{bild.notiz}</span>}</p>
			<Stand bild={bild} />
		</div>
	);
}

// Ein Gleisschild mit der Zeit darunter; es öffnet den Halt als Blatt.
function Gleisschild({wort, seite, link}) {
	const href = haltAdresse(link, seite.halt);
	const inhalt = <><span className={seite.tafel.unten.length > 3 ? 'tafel lang' : 'tafel'}><small>{seite.tafel.oben} </small><b>{seite.tafel.unten}</b></span> <span>{wort} {seite.zeit}</span></>;
	return href ? <Link className={`gleisschild ${wort}`} href={href} scroll={false}>{inhalt}</Link> : <div className={`gleisschild ${wort}`}>{inhalt}</div>;
}

// Der Anker einer Verbindung in der Liste: Kennungen enthalten Leerzeichen und Zeichen, die in keine Adresse gehören.
const ankerVon = (id) => `v-${String(id).replace(/[^\p{L}\d]+/gu, '-')}`;

const gesperrtVon = (o, zeichen) => !o.erlaubt && !zeichen;

// Eine Verbindung: eine Zeile, die beim Antippen alles Weitere zeigt. knoepfe(o, einzelheiten): fertige Formulare.
// anker: „Sonst …“ springt zu dieser Zeile; nur in der Liste, damit kein Anker doppelt vorkommt.
export function Verbindung({o, zeile, einzelheiten, jetzt, knoepfe = null, anker = false}) {
	const {hell, umriss, gedimmt, zeichen, titel, dann, unter, an, versatz, hinweis} = zeile;
	const klassen = [hell && 'hell', umriss && 'umriss', gedimmt && 'gedimmt', gesperrtVon(o, zeichen) && 'gesperrt'].filter(Boolean);
	const {ausstieg, eigen, details, auch, fuss} = einzelheiten;
	const gesperrt = gesperrtVon(o, zeichen);
	return (
		<details id={anker ? ankerVon(o.id) : undefined} className={['verbindung', ...klassen].join(' ')}>
			<summary>
				<Signal zeichen={zeichen} />
				<span className="verbindung-text">
					<span><strong>{titel}</strong>{dann && <span> {dann}</span>}{!hinweis?.zuerst && <span className="leise">{unter}</span>}</span>
					<span className="verbindung-an"><span className="sr-only">Ankunft </span><strong>{an}</strong> <span className="leise">{versatz}</span></span>
					{/* Unter den erlaubten nennt die Überschrift den Ausstieg, hier die Zeile. */}
					{gesperrt && ausstieg && <span className="ganz leise">{ausstieg}</span>}
					{/* Gilt sie erst unter einer Bedingung, steht die vor Ampelwort und Puffer, in der Farbe des Textes. */}
					{hinweis?.zuerst && <><span className="ganz">{hinweis.text}</span><span className="ganz leise">{unter}</span></>}
					{hinweis && !hinweis.zuerst && <span className="ganz leise">{hinweis.text}</span>}
				</span>
			</summary>
			<div className="verbindung-mehr">
				<p className="stark">{eigen}</p>
				{o.dankVerspaetungMin != null && <p className="stark">Nur dank {o.dankVerspaetungMin} min Verspätung erreichbar, laut Fahrplan schon weg</p>}
				<p className="leise">{details}</p>
				{o.abschnitte.map((a, i) => (
					<div className="zugzeile" key={i}>
						<div className="zug-kopf">
							<span className="schild">{a.zug}</span>
							{/* Wie im Plan: Ohne Echtzeit nicht „pünktlich“ behaupten. Alte Optionen ohne Angabe: leer. */}
							{a.echtzeit === undefined ? null : a.echtzeit
								? <span><Abweichung min={a.verspAb} /><Quelle q={a.quelle.ab} /></span>
								: <span className="leise">ohne Echtzeit</span>}
							{artText(a) && <span className="leise">{artText(a)}</span>}
						</div>
						{/* Alte Optionen ohne Angabe der Quelle: nur die Abfahrt laut Bahn. */}
						<AbAn wort="ab" plan={a.planAb} ist={a.ab} quelle={a.quelle?.ab ?? (a.quelleAb === 'bahn' ? 'db' : null)} ort={a.von.name} gleis={a.halte?.[0]?.gleis} />
						<AbAn wort="an" plan={a.planAn} ist={a.an} quelle={a.quelle?.an} ort={a.nach.name} gleis={a.halte?.at(-1)?.gleis} />
						<Laufweg halte={a.halte} richtung={a.richtung} jetzt={jetzt} />
					</div>
				))}
				{fuss && <p>{fuss.trim()}</p>}
				{auch.map((x) => <p key={x.id}>{x.text}</p>)}
				{knoepfe?.(o, einzelheiten)}
			</div>
		</details>
	);
}

// Die Auswege eines Umstiegs, jeder mit seinem Bogen vom Gleis. weiche: Der Weg führt hier hinüber; ohne sie hält der
// Plan noch, das Gleis läuft auf seiner Spur weiter, und alle Auswege zweigen blass ab.
function Auswege({ausweg, weiche, spur, jetzt, knoepfe}) {
	return ausweg.verbindungen.map((v, i) => {
		const letzte = i === ausweg.verbindungen.length - 1;
		return (
			<Teil key={v.o.id} className={`ausweg${weiche?.blass ? ' blass' : ''}`}>
				{(!weiche || weiche.nach != null) && <>
					{/* Zuerst der Bogen: Ein blasser liegt unter der Schiene, von der er abzweigt. */}
					<i className={`bogen${weiche && v.zeile.hell ? '' : ' neben'}`} />
					{!weiche && spur === 0 && !letzte && <Gleis spur={1} art="neben" />}
					<Gleis spur={weiche ? weiche.nach : spur} />
				</>}
				<Verbindung {...v} jetzt={jetzt} knoepfe={knoepfe} />
			</Teil>
		);
	});
}

// Der untere Teil eines blauen Blocks: Weiche oder Abzweig mit Überschrift, dann die Auswege oder der Satz, dass es keine gibt.
function Darunter({z, jetzt, knoepfe}) {
	const {ausweg, weiche, leer, spur} = z;
	const wort = <p className="leise">{ausweg?.titel ?? leer ?? weiche?.text}</p>;
	return (
		<>
			{weiche ? <Weiche w={weiche}>{wort}</Weiche> : ausweg && <Abzweig spur={spur}>{wort}</Abzweig>}
			{ausweg && <Auswege ausweg={ausweg} weiche={weiche} spur={spur} jetzt={jetzt} knoepfe={knoepfe} />}
		</>
	);
}

const Grund = ({text, spur}) => text ? <Teil className="grund"><Gleis spur={spur} /><Signal zeichen="kreuz" /><p>{zusammen(text)}</p></Teil> : null;

function UmstiegGross({z, link, jetzt, knoepfe}) {
	const {an, ab, spur} = z;
	return (
		<li className="blau">
			<Teil className="umstieg-kopf"><Gleis spur={spur} /><h2><span>Umsteigen in </span><span className="ort"><Knoten spur={spur} />{z.ort}</span></h2></Teil>
			<Teil className="umstieg-weg">
				<Gleis spur={spur} art="fussweg" />
				{z.schilder
					? <div className="gleisschilder"><Gleisschild wort="an" seite={an} link={link} /><PfeilSymbol /><Gleisschild wort="ab" seite={ab} link={link} /></div>
					: <p>an {an.zeit}, ab {ab.zeit}</p>}
				<Stand bild={z.bild} />
				{z.notiz && <p className="leise">{z.notiz}</p>}
			</Teil>
			<Grund text={z.grund} spur={spur} />
			{z.sonst && <Teil className="sonst"><Gleis spur={spur} /><Sprung ziel={z.sonstZiel ? ankerVon(z.sonstZiel) : 'alternativen'}>{z.sonst}<WeiterSymbol /></Sprung></Teil>}
			<Darunter z={z} jetzt={jetzt} knoepfe={knoepfe} />
			{!z.weiche && !z.ausweg && !z.sonst && <Teil className="ende"><Gleis spur={spur} /></Teil>}
		</li>
	);
}

// Kompakt: eine Fläche, die den Halt der Abfahrt öffnet. Die Ankunft steht im Laufweg des Zugs davor.
function UmstiegKompakt({z, link, jetzt, knoepfe}) {
	const {an, ab} = z;
	const href = haltAdresse(link, ab.halt);
	const inhalt = (
		<>
			<Gleis spur={z.spur} art="oben" />
			<svg className={`gleis spur${z.spur} punkte`} viewBox="0 0 9 40" aria-hidden="true">{[7, 20, 33].map((y) => <circle key={y} cx="4.5" cy={y} r="3.2" />)}</svg>
			<Gleis spur={z.spur} art="unten" />
			<div>
				<h2><span className="sr-only">Umsteigen in </span><span className="ort"><Knoten spur={z.spur} />{z.ort}</span></h2>
				<p>an {an.zeit}{an.gleis && ` Gleis ${an.gleis}`}</p>
				<p>ab {ab.zeit}{ab.gleis && ` Gleis ${ab.gleis}`}</p>
				{z.notiz && <p className="leise">{z.notiz}</p>}
			</div>
			<Stand bild={z.bild} />
		</>
	);
	return (
		<li className="blau">
			{href ? <Link className="teil kompakt" href={href} scroll={false}>{inhalt}</Link> : <Teil className="kompakt">{inhalt}</Teil>}
			<Darunter z={z} jetzt={jetzt} knoepfe={knoepfe} />
		</li>
	);
}

// ---------- Rückblick ----------

// Ein Zug im Block „Umgestiegen in“: Zeichen, Zug mit Wort, Minuten. Ohne Zeichen bleibt dessen Platz leer.
// spaet: Um so viele Minuten war der Zug schon weg. Dann steht „zu spät“ unter der Zahl, wie am Umstieg der Reiseseite.
const WechselZug = ({text, wort, zeichen, minuten, spaet}) => {
	const [zahl, einheit] = minuten?.split(' ') ?? [];
	return (
		<>
			<span className="wechsel-zeichen"><Signal zeichen={zeichen} /></span>
			<p><strong>{text}</strong> <span className="leise">{wort}</span></p>
			{zahl && <b><UmstiegSymbol />{zahl}<small aria-hidden="true"> {einheit}</small><span className="sr-only"> {zahl === '1' ? 'Minute' : 'Minuten'} </span>{spaet && <em>{ZU_SPAET}</em>}</b>}
		</>
	);
};

// Wo man von der gebuchten Fahrt abwich: oben der gebuchte Zug, die Weiche führt zum genommenen.
const Wechsel = ({z}) => (
	<li className="blau">
		<Teil className="umstieg-kopf"><Gleis spur={z.spur} /><h2><span>{z.ueberschrift} </span><span className="ort"><Knoten spur={z.spur} />{z.ort}</span></h2></Teil>
		{z.gebucht && <Teil className="wechsel-zug"><Gleis spur={z.spur} /><WechselZug {...z.gebucht} /></Teil>}
		<Teil className={`wechsel-zug${z.weiche.blass ? ' blass' : ''}`}>
			<WeicheBild {...z.weiche} />
			<Gleis spur={z.weiche.nach} art="darunter" />
			{z.genommen && <WechselZug {...z.genommen} />}
		</Teil>
	</li>
);

// ---------- Strecke ----------

const zeileBlass = (z, mehr = '') => `teil ${mehr}${z.blass ? ' blass' : ''}`;

const AbfahrtHalt = ({z, link}) => <Halt href={haltAdresse(link, z.halt)}><span>ab {z.zeit} <strong>{z.ort}</strong>{z.gleis && `, Gleis ${z.gleis}`}</span></Halt>;

const ZEILEN = {
	// Ohne Abfahrt folgt gleich der Block „Ab Göttingen“: Dann steht hier nur das Ende des Gleises.
	start: ({z, link}) => z.zeit == null ? <li className="teil start kurz" aria-hidden="true"><Gleis spur={z.spur} /><Quer spur={z.spur} /></li> : (
		<li className={zeileBlass(z, 'start')}>
			<Gleis spur={z.spur} /><Quer spur={z.spur} />
			<AbfahrtHalt z={z} link={link} />
		</li>
	),
	ab: ({z, link}) => (
		<li className={zeileBlass(z, 'abfahrt')}>
			<Gleis spur={z.spur} />
			<AbfahrtHalt z={z} link={link} />
		</li>
	),
	zug: ({z, link, jetzt, tendenzen, etikett}) => (
		<li className={zeileBlass(z, 'zug-teil')} style={z.hier == null ? undefined : {'--hier': `${(z.hier * 100).toFixed(1)}%`}}>
			<Gleis spur={z.spur} />
			{z.hier != null && <><Gleis spur={z.spur} art="gefahren" /><i className={`hier spur${z.spur}`} /></>}
			{z.vergangen
				? z.laufweg ? <Laufweg halte={z.p.halte} titel={zugVorbei(z.p)} jetzt={jetzt} link={link && `${link}/${z.i}`} /> : <p className="leise">{zugVorbei(z.p)}</p>
				: <Zugzeile p={z.p} laufweg={z.laufweg} vermerk={z.vermerk} gemeldet={z.stoerung} hier={z.hier} jetzt={jetzt} link={link && `${link}/${z.i}`} tendenzen={tendenzen[z.i]} etikett={etikett} />}
		</li>
	),
	umstieg: (props) => {
		const {z} = props;
		if (z.groesse === 'gross') return <UmstiegGross {...props} />;
		if (z.groesse === 'kompakt') return <UmstiegKompakt {...props} />;
		return (
			<li className="teil blass vorbei">
				<Gleis spur={z.spur} />
				<h2 className="leise"><span className="sr-only">Umstieg in </span>{[z.ort, z.bild.wort, z.bild.notiz].filter(Boolean).join(', ')}</h2>
			</li>
		);
	},
	block: ({z, jetzt, knoepfe}) => (
		<li className="blau">
			<Teil className="umstieg-kopf"><Gleis spur={z.spur} /><h2><span>{z.ueberschrift} </span><span className="ort"><Knoten spur={z.spur} />{z.ort}</span></h2></Teil>
			<Grund text={z.grund} spur={z.spur} />
			<Darunter z={z} jetzt={jetzt} knoepfe={knoepfe} />
		</li>
	),
	wechsel: Wechsel,
	weiche: ({z}) => <li><Weiche w={z.weiche}><p className="leise">{z.weiche.text}</p></Weiche></li>,
	danach: ({z, link, jetzt, etikett}) => (
		<li className={zeileBlass(z, 'danach')}>
			<Gleis spur={z.spur} />
			<details>
				<summary className="zeile-auf"><span><strong>{z.titel}</strong> {zusammen(z.zuege.join(', '))}<span className="leise">{z.vermerk}</span></span></summary>
				{z.abschnitte.map((p, k) => <Zugzeile key={k} p={p} jetzt={jetzt} link={link && `${link}/${z.i + k}`} etikett={etikett} zeiten fuss />)}
			</details>
		</li>
	),
	ziel: ({z, link}) => (
		<li className={zeileBlass(z, 'ziel')}>
			<Gleis spur={z.spur} /><Quer spur={z.spur} />
			<Halt href={haltAdresse(link, z.halt)}>
				<span className="ziel-text">
					<span>{z.davor && <small>{z.davor} </small>}<strong>{z.zeit}</strong> {z.ort}</span>
					{z.gleis && <span className="tafel klein-tafel"><small>Gleis </small><b>{z.gleis}</b></span>}
					{z.fuss && <span className="leise ganz">{z.fuss}</span>}
				</span>
			</Halt>
		</li>
	),
};

// zeilen: aus strecke() oder streckeGeplant(); titel: Name der Liste; link: Adresse der Halte dieser Reise oder null.
export function Strecke({zeilen, titel, jetzt, link = null, tendenzen = [], etikett = null, knoepfe = null}) {
	return (
		// role="list": Ohne Aufzählungszeichen läse VoiceOver die Liste sonst nicht als solche vor.
		<ol className="strecke" role="list" aria-label={titel}>
			{zeilen.map((z) => {
				const Zeile = ZEILEN[z.art];
				return <Zeile key={`${z.art} ${z.i ?? ''} ${z.p?.zug ?? z.ort ?? ''}`} z={z} link={link} jetzt={jetzt} tendenzen={tendenzen} etikett={etikett} knoepfe={knoepfe} />;
			})}
		</ol>
	);
}
