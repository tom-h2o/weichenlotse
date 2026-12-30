// Bausteine der Startseite. Alle Werte kommen fertig aus lib/start.js; Datenbank und Sitzung kennt hier nichts.
import Link from 'next/link';
import {Signal} from './signal.js';
import {WeiterSymbol} from './rahmen.js';
import {Wartet} from './wartet.js';

const mal = (n, f) => Array.from({length: n}, (_, i) => f(i));

// Ein Stück Gleis (teil: wie viel vom freien Platz), der Querstrich an den Enden, ein weiterer Umstieg ohne Text.
const Stueck = ({teil = 1, blass = false}) => <i className={blass ? 'stueck blass' : 'stueck'} style={{flexGrow: teil}} />;
const Ende = ({blass = false}) => <i className={blass ? 'ende-quer blass' : 'ende-quer'} />;
const Rechteck = ({blass = false}) => <i className={blass ? 'rechteck blass' : 'rechteck'} />;

// Vom Anfang bis zum Schild: gefahren ist blass, der Punkt sagt „hier bist du“. Ohne hier steht er am Schild.
function Hin({g}) {
	const anteil = g.hier ?? 1;
	return (
		<span className="hin">
			<Ende blass={g.vorbei > 0 || g.hier !== 0} />
			{mal(g.vorbei, (i) => [<Stueck key={i} teil={.4} blass />, <Rechteck key={`r${i}`} blass />])}
			<Stueck teil={anteil} blass />
			<i className={g.hier == null ? 'standort am-schild' : 'standort'} />
			{g.hier != null && <Stueck teil={1 - anteil} />}
			{mal(g.vor, (i) => [<Rechteck key={`r${i}`} />, <Stueck key={i} teil={.4} />])}
		</span>
	);
}

const Weiter = ({n, className = ''}) => (
	<span className={`weiter ${className}`}>
		<Stueck />
		{mal(n, (i) => [<Rechteck key={`r${i}`} />, <Stueck key={i} />])}
		<Ende />
	</span>
);

// Das alte Gleis läuft blass bis zum roten Prellbock, der Weg schwingt nach oben.
const WeicheHinter = ({weg}) => (
	<svg className="quer-weiche" viewBox="0 0 48 64" width="48" height="64">
		<path className="alt" d="M0 32H36" />
		<path className="prellbock" d="M38 21v22" />
		{weg && <path className="weg" d="M0 32C28 32 18 10 48 10" />}
	</svg>
);

function Querschild({schild}) {
	return (
		<span className="blau querschild">
			<span><strong>{schild.ort}</strong><span>{schild.text}</span></span>
			<Signal zeichen={schild.zeichen} />
		</span>
	);
}

// Das waagerechte Gleis (lib/start.js, gleis). Stumm für VoiceOver: Dafür steht sprich daneben.
export function Quergleis({gleis: g}) {
	// Fällt schon der erste Zug aus, gibt es vor dem Schild kein Gleis: Man steht am Anfang.
	const amAnfang = g.schild && g.hier == null && g.zug == null && !g.vorbei;
	const art = !g.schild ? 'ohne' : g.weiche ?? 'gerade';
	return (
		<span className={`quergleis ${art}${amAnfang ? ' am-anfang' : ''}`} aria-hidden="true">
			{!amAnfang && <Hin g={g} />}
			{art === 'vor' && (
				<>
					<Stueck blass />
					<svg className="quer-weiche" viewBox="0 0 48 100" preserveAspectRatio="none"><path className="weg" d="M0 100C26 100 20 0 48 0" /></svg>
					{g.danach ? <><Weiter n={g.nach} className="oben" /><span className="zugname rechts">{g.danach}</span></> : null}
				</>
			)}
			{g.schild && <Querschild schild={g.schild} />}
			{art === 'gerade' && <Weiter n={g.nach} />}
			{art === 'vor' && <span className="weiter stumpf"><Stueck blass /><i className="prellbock" /></span>}
			{art === 'hinter' && <span className="weiter ab"><WeicheHinter weg={Boolean(g.danach)} />{g.danach && <Weiter n={g.nach} />}</span>}
			{art === 'ohne' && <Ende blass={g.hier === 1} />}
			{(g.zug || (g.danach && art !== 'vor')) && (
				<span className="zugnamen">
					<span className="zugname">{g.zug}</span>
					{art !== 'vor' && <span className="zugname rechts">{g.danach}</span>}
				</span>
			)}
		</span>
	);
}

// Eine laufende Reise: eine Fläche zum Antippen.
export function Reiseflaeche({f}) {
	return (
		<Link className="reiseflaeche" href={f.href}>
			<span className="reise-oben">
				<small>{f.ab}</small> <strong>{f.ziel}</strong> <small className="reise-an">{f.ankunft.oben}</small> <strong className="reise-an">{f.ankunft.zeit}</strong>
			</span>
			<Quergleis gleis={f.gleis} />
			{f.sprich && <span className="sr-only">{f.sprich}</span>}
			{f.satz && <span className="reise-satz">{f.satz}</span>}
			{f.stand && <span className="reise-stand stoerung">{f.stand}</span>}
			<Wartet />
		</Link>
	);
}

// Eine geplante oder gefahrene Reise.
export function Reisezeile({z}) {
	return (
		<Link className="reisezeile" href={z.href}>
			<span className="leise">{z.tag} <span>{z.zeit}</span></span>
			<span>
				<strong>{z.route}</strong>
				{[z.ueber, z.an, z.vermerk].filter(Boolean).map((t) => <span className="leise" key={t}>{t}</span>)}
				{z.stoerung && <span className="stoerung">{z.stoerung}</span>}
			</span>
			<WeiterSymbol />
			<Wartet />
		</Link>
	);
}
