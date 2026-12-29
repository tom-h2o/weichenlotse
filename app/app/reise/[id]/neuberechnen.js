'use client';
// „Jetzt neu berechnen“ mit dem Stand der Daten daneben.
import {useState} from 'react';
import {ausfuehren} from '../../../lib/zugang-browser.js';
import {useAktion} from '../../aktion.js';
import {neuBerechnenAktion} from '../../aktionen.js';

export default function NeuBerechnen({id, stand}) {
	const {laeuft, tun, hinweis} = useAktion();
	const [meldung, setMeldung] = useState(null);
	const los = () => tun(async () => {
		setMeldung(null);
		const r = await ausfuehren(neuBerechnenAktion, id);
		setMeldung(r.ok ? 'Neu berechnet, Alternativen frisch gesucht.' : r.warten ? `Gerade erst berechnet. In ${r.warten} Sekunden wieder möglich.` : r.fehler);
	});
	return (
		<div className="neu-rechnen">
			<div className="zeile">
				<span className="leise">Stand {stand}</span>
				<button type="button" className="zweit klein" disabled={laeuft} onClick={los}>{laeuft ? 'Rechnet …' : 'Jetzt neu berechnen'}</button>
			</div>
			{meldung && !laeuft && <p className="leise" role="status">{meldung}</p>}
			{!laeuft && hinweis}
		</div>
	);
}
