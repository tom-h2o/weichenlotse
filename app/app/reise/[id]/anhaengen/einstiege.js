// Unter dem Plan: Züge davor oder danach anhängen und angehängte Stücke wieder abnehmen.
import Link from 'next/link';
import {darf} from '../../../../lib/anhaengen.js';
import {entfernenAktion} from '../../../aktionen.js';
import {PlusSymbol} from '../../../rahmen.js';
import {Wartet} from '../../../wartet.js';

export function Einstiege({reise}) {
	const d = darf(reise);
	if (!d.danach) return null;
	return (
		<div className="einstiege">
			{d.davor && <Link className="knopf zweit klein" href={`/reise/${reise.id}/anhaengen?seite=davor`}><PlusSymbol />Davor anhängen<Wartet /></Link>}
			<Link className="knopf zweit klein" href={`/reise/${reise.id}/anhaengen?seite=danach`}><PlusSymbol />Danach anhängen<Wartet /></Link>
			{d.entfernenDavor && <form action={entfernenAktion.bind(null, reise.id, 'davor')}><button className="zweit klein">Angehängtes vorn entfernen</button></form>}
			{d.entfernenDanach && <form action={entfernenAktion.bind(null, reise.id, 'danach')}><button className="zweit klein">Angehängtes hinten entfernen</button></form>}
		</div>
	);
}

// Etiketten an einem angehängten Zug.
export function Angehaengt({dticket, ticketseite = false}) {
	return (
		<>
			{' '}<span className="plakette">{ticketseite ? 'angehängt, eigener Fahrschein' : 'angehängt'}</span>
			{dticket && <>{' '}<span className="plakette">Deutschlandticket</span></>}
		</>
	);
}
