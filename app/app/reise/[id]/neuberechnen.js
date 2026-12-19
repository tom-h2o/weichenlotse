'use client';
import {useState, useTransition} from 'react';
import {neuBerechnenAktion} from '../../aktionen.js';

export default function NeuBerechnen({id}) {
	const [laeuft, starten] = useTransition();
	const [meldung, setMeldung] = useState(null);
	const los = () => starten(async () => {
		const r = await neuBerechnenAktion(id);
		setMeldung(r.ok ? 'Neu berechnet, Alternativen frisch gesucht.' : r.warten ? `Gerade erst berechnet. In ${r.warten} Sekunden wieder möglich.` : r.fehler);
	});
	return (
		<div style={{marginTop: '1.5rem'}}>
			<button type="button" className="zweit" disabled={laeuft} onClick={los}>{laeuft ? 'Rechnet …' : 'Jetzt neu berechnen'}</button>
			{meldung && !laeuft && <p className="leise" role="status">{meldung}</p>}
		</div>
	);
}
