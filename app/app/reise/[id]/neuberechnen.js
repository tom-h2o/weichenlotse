'use client';
// „Jetzt neu berechnen“ mit dem Stand der Daten daneben.
import {useState, useTransition} from 'react';
import {neuBerechnenAktion} from '../../aktionen.js';

export default function NeuBerechnen({id, stand}) {
	const [laeuft, starten] = useTransition();
	const [meldung, setMeldung] = useState(null);
	const los = () => starten(async () => {
		const r = await neuBerechnenAktion(id);
		setMeldung(r.ok ? 'Neu berechnet, Alternativen frisch gesucht.' : r.warten ? `Gerade erst berechnet. In ${r.warten} Sekunden wieder möglich.` : r.fehler);
	});
	return (
		<div className="neu-rechnen">
			<div className="zeile">
				<span className="leise">Stand {stand}</span>
				<button type="button" className="zweit klein" disabled={laeuft} onClick={los}>{laeuft ? 'Rechnet …' : 'Jetzt neu berechnen'}</button>
			</div>
			{meldung && !laeuft && <p className="leise" role="status">{meldung}</p>}
		</div>
	);
}
