'use client';
// Handschalter als echter Schalter: springt sofort um, gerechnet wird im Hintergrund.
import {useOptimistic, useTransition} from 'react';
import {handschalterAktion} from './aktionen.js';

export function Handschalter({id, an, bitte = 'Einschalten, wenn die Bahn es durchsagt oder in ihrer App meldet.'}) {
	const [zeigen, setZeigen] = useOptimistic(an);
	const [laeuft, starten] = useTransition();
	const umlegen = () => starten(async () => {
		setZeigen(!zeigen);
		await handschalterAktion(id, !zeigen);
	});
	return (
		<button type="button" role="switch" aria-checked={zeigen} aria-busy={laeuft} className="schalter-zeile" onClick={umlegen}>
			<span>
				<strong>Bahn hat Zugbindung aufgehoben</strong>
				<span className="leise">
					{laeuft ? 'Wird neu berechnet …' : zeigen ? 'Ausschalten, falls es doch nicht stimmt.' : bitte}
				</span>
			</span>
			<span className="schalter" aria-hidden="true" />
		</button>
	);
}
