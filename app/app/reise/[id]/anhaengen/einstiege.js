// Unter dem Plan: Züge davor oder danach anhängen, angehängte Stücke ändern.
import Link from 'next/link';
import {darf, etiketten} from '../../../../lib/anhaengen.js';
import {PlusSymbol} from '../../../rahmen.js';
import {Wartet} from '../../../wartet.js';

export function Einstiege({reise}) {
	const d = darf(reise);
	if (!d.danach) return null;
	const knopf = (seite, aendern, text) => (
		<Link className="knopf zweit klein" href={`/reise/${reise.id}/anhaengen?seite=${seite}${aendern ? '&aendern=1' : ''}`}>
			{!aendern && <PlusSymbol />}{text}<Wartet />
		</Link>
	);
	// Pro Ende ein Knopf: anhängen, oder ändern, solange das angehängte Stück noch nicht fährt.
	return (
		<div className="einstiege">
			{d.aendernDavor ? knopf('davor', true, 'Vorn ändern') : d.davor && knopf('davor', false, 'Davor anhängen')}
			{d.aendernDanach ? knopf('danach', true, 'Hinten ändern') : knopf('danach', false, 'Danach anhängen')}
		</div>
	);
}

// Etiketten an einem angehängten Zug.
export function Angehaengt({zug, dticket, ticketseite = false}) {
	return etiketten(zug, {dticket, ticketseite}).map((t) => <span key={t}>{' '}<span className="plakette">{t}</span></span>);
}
