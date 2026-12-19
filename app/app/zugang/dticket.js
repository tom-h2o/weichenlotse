'use client';
// Schalter „Ich habe ein Deutschland-Ticket“: springt sofort um, gespeichert wird im Hintergrund.
import {useOptimistic, useTransition} from 'react';
import {deutschlandticketAktion} from '../aktionen.js';

export function DeutschlandticketSchalter({an}) {
	const [zeigen, setZeigen] = useOptimistic(an);
	const [laeuft, starten] = useTransition();
	const umlegen = () => starten(async () => {
		setZeigen(!zeigen);
		await deutschlandticketAktion(!zeigen);
	});
	return (
		<button type="button" role="switch" aria-checked={zeigen} aria-busy={laeuft} className="schalter-zeile" onClick={umlegen}>
			<span>
				<strong>Ich habe ein Deutschland-Ticket</strong>
				<span className="leise">Ist er an, sucht die App beim Anhängen zuerst nur Nahverkehr.</span>
			</span>
			<span className="schalter" aria-hidden="true" />
		</button>
	);
}
