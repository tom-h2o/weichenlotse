'use client';
// Schalter „Ich habe ein Deutschland-Ticket“: springt sofort um, gespeichert wird im Hintergrund.
import {useOptimistic} from 'react';
import {ausfuehren} from '../../lib/zugang-browser.js';
import {useAktion} from '../aktion.js';
import {deutschlandticketAktion} from '../aktionen.js';

export function DeutschlandticketSchalter({an}) {
	const [zeigen, setZeigen] = useOptimistic(an);
	const {laeuft, tun, hinweis} = useAktion();
	const umlegen = () => tun(async () => {
		setZeigen(!zeigen);
		await ausfuehren(deutschlandticketAktion, !zeigen);
	});
	return (
		<>
		<button type="button" role="switch" aria-checked={zeigen} aria-busy={laeuft} className="schalter-zeile" onClick={umlegen}>
			<span>
				<strong>Ich habe ein Deutschland-Ticket</strong>
				<span className="leise">Ist er an, sucht die App beim Anhängen zuerst nur Nahverkehr und schlägt bei Reisen ohne Fernzug das Ticket „Nur Nahverkehr“ vor.</span>
			</span>
			<span className="schalter" aria-hidden="true" />
		</button>
		{hinweis}
		</>
	);
}
