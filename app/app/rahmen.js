// Rahmen der Bildschirme: Kopfleiste oben und Glasleiste unten.
import Link from 'next/link';
import {Wartet} from './wartet.js';

const Symbol = ({children, dick = 1.8}) => (
	<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={dick} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const ZugSymbol = () => <Symbol><rect x="5" y="3" width="14" height="14" rx="4" /><path d="M5 10h14M9 21l1.5-4M15 21l-1.5-4" /><circle cx="9" cy="13.5" r=".7" fill="currentColor" /><circle cx="15" cy="13.5" r=".7" fill="currentColor" /></Symbol>;
export const ReglerSymbol = () => <Symbol><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></Symbol>;
export const PlusSymbol = () => <Symbol dick={2.4}><path d="M12 5v14M5 12h14" /></Symbol>;
export const ZurueckSymbol = () => <Symbol dick={2.2}><path d="M15 5l-7 7 7 7" /></Symbol>;
export const WeiterSymbol = () => <Symbol dick={2}><path d="M9 5l7 7-7 7" /></Symbol>;
export const SchliessenSymbol = () => <Symbol dick={2.2}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></Symbol>;
export const SchluesselSymbol = () => <Symbol><circle cx="8" cy="15" r="4" /><path d="M11 12l8-8M16 7l2 2M14 9l2 2" /></Symbol>;

// Bleibt beim Scrollen oben stehen; der Inhalt verschwimmt darunter, die Schrift der Leiste nicht.
export function Kopf({titel, zurueck, gross = false, children}) {
	return (
		<header className={`kopf${gross ? ' gross' : ''}`}>
			{zurueck && <Link className="rund glas" href={zurueck.href} aria-label={zurueck.label}><ZurueckSymbol /><Wartet /></Link>}
			<h1>{titel}</h1>
			{children}
		</header>
	);
}

// Schwebt unten: Reisen und Einstellungen links, die wichtigste Aktion rechts.
// leise: Auf der Reiseseite steht die wichtigste Aktion oben, „Neue Reise“ ist dann nur ein rundes „+“.
export function Leiste({aktiv, leise = false}) {
	const tab = (name, href, Bild, text) => (
		<Link href={href} className="tab" aria-current={aktiv === name ? 'page' : undefined}><Bild /><span>{text}</span><Wartet /></Link>
	);
	return (
		<nav className="leiste" aria-label="Hauptnavigation">
			<div className="tabs glas">
				{tab('reisen', '/', ZugSymbol, 'Reisen')}
				{tab('einstellungen', '/zugang', ReglerSymbol, 'Einstellungen')}
			</div>
			{leise
				? <Link href="/neu" className="rund glas" aria-label="Neue Reise"><PlusSymbol /><Wartet /></Link>
				: <Link href="/neu" className="plus" aria-current={aktiv === 'neu' ? 'page' : undefined}><PlusSymbol /><span>Neue Reise</span><Wartet /></Link>}
		</nav>
	);
}
