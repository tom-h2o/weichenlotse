// Bausteine der Übersicht. Alle Werte kommen fertig aus lib/start.js; Datenbank und Sitzung kennt hier nichts.
import Link from 'next/link';
import {WeiterSymbol} from './rahmen.js';
import {Wartet} from './wartet.js';

// Eine laufende Reise: eine Fläche zum Antippen.
export function Reiseflaeche({f}) {
	return (
		<Link className="reiseflaeche" href={f.href}>
			<span className="reise-text">
				<span className="reise-oben">
					<small>{f.ab}</small> <strong>{f.ziel}</strong> <small className="reise-an">{f.ankunft.oben}</small> <strong className="reise-an">{f.ankunft.zeit}</strong>
				</span>
				{f.umstieg && <span className="reise-umstieg">{f.umstieg}</span>}
				{f.satz && <span className="reise-satz">{f.satz}</span>}
				{f.stand && <span className="reise-stand stoerung">{f.stand}</span>}
			</span>
			<WeiterSymbol />
			<Wartet />
		</Link>
	);
}

// Eine geplante oder gefahrene Reise.
export function Reisezeile({z}) {
	return (
		<Link className="reisezeile" href={z.href}>
			<span>
				<strong>{z.route}</strong>
				<span className="leise">{z.zeile}</span>
				{z.vermerk && <span className="leise">{z.vermerk}</span>}
				{z.stoerung && <span className="stoerung">{z.stoerung}</span>}
			</span>
			<WeiterSymbol />
			<Wartet />
		</Link>
	);
}
