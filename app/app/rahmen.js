// Rahmen der Bildschirme: Kopfleiste oben, Leiste unten, dazu die gezeichneten Symbole.
import Link from 'next/link';
import {Wartet} from './wartet.js';

const Symbol = ({children, dick = 1.8}) => (
	<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={dick} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const PlusSymbol = () => <Symbol dick={2.4}><path d="M12 5v14M5 12h14" /></Symbol>;
export const ZurueckSymbol = () => <Symbol dick={2.2}><path d="M15 5l-7 7 7 7" /></Symbol>;
export const WeiterSymbol = () => <Symbol dick={2}><path d="M9 5l7 7-7 7" /></Symbol>;
export const KreuzSymbol = () => <Symbol dick={2.2}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></Symbol>;
export const SchliessenSymbol = KreuzSymbol;
export const HakenSymbol = () => <Symbol dick={2.4}><path d="M5 12.5l4.5 4.5L19 7.5" /></Symbol>;
// Pfeile sind gezeichnet: Die Schrift enthält keine.
const PFEILE = {rechts: 'M4 12h15M13 6l6 6-6 6', hoch: 'M12 20V5M6 11l6-6 6 6', runter: 'M12 4v15M6 13l6 6 6-6'};
export const PfeilSymbol = ({richtung = 'rechts'}) => <Symbol dick={2.2}><path d={PFEILE[richtung]} /></Symbol>;
// Umsteigen: zwei Pfeile gegeneinander. Steht vor den Minuten eines Umstiegs und sagt, was die Zahl ist.
export const UmstiegSymbol = () => <Symbol dick={2.2}><path d="M4 8h16M15.5 4 20 8l-4.5 4M20 16H4M8.5 12 4 16l4.5 4" /></Symbol>;

// Bleibt beim Scrollen oben stehen, auf deckendem Grund. Die Linie darunter macht das Stylesheet.
// stand: {text, alt}, von wann die Daten sind; alte fallen auf.
export function Kopf({titel, zurueck, gross = false, stand = null, children}) {
	return (
		<header className={`kopf${gross ? ' gross' : ''}`}>
			{zurueck && <Link className="rund" href={zurueck.href} aria-label={zurueck.label}><ZurueckSymbol /><Wartet /></Link>}
			<h1>{titel}</h1>
			{stand && <span className={stand.alt ? 'kopf-stand stoerung' : 'kopf-stand'}>{stand.text}</span>}
			{children}
		</header>
	);
}

// Liegt unten: Reisen und Einstellungen links, „Neue Reise“ rechts.
// gefuellt: nur in der Übersicht. Überall sonst steht die wichtigste Aktion im Inhalt, dann reicht ein „+“ im Umriss.
// ohneNeu: In der leeren Übersicht steht „Erste Reise anlegen“ schon groß im Inhalt, derselbe Knopf zweimal wäre einer zu viel.
export function Leiste({aktiv, gefuellt = false, ohneNeu = false}) {
	const tab = (name, href, text) => <Link href={href} className="tab" aria-current={aktiv === name ? 'page' : undefined}>{text}<Wartet /></Link>;
	const neu = aktiv === 'neu' ? 'page' : undefined;
	return (
		<nav className="leiste" aria-label="Hauptnavigation">
			<div>
				{tab('reisen', '/reisen', 'Reisen')}
				{tab('einstellungen', '/zugang', 'Einstellungen')}
				{ohneNeu ? null : gefuellt
					? <Link href="/neu" className="knopf plus gefuellt" aria-current={neu}>Neue Reise<Wartet /></Link>
					: <Link href="/neu" className="knopf plus" aria-current={neu} aria-label="Neue Reise"><PlusSymbol /><Wartet /></Link>}
			</div>
		</nav>
	);
}
