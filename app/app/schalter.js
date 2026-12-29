'use client';
// Handschalter als echter Schalter: springt sofort um, gerechnet wird im Hintergrund.
import {useOptimistic} from 'react';
import {ausfuehren} from '../lib/zugang-browser.js';
import {useAktion} from './aktion.js';
import {handschalterAktion} from './aktionen.js';

export function Handschalter({id, an, bitte = 'Einschalten, wenn die Bahn es durchsagt oder in ihrer App meldet.'}) {
	const [zeigen, setZeigen] = useOptimistic(an);
	const {laeuft, tun, hinweis} = useAktion();
	const umlegen = () => tun(async () => {
		setZeigen(!zeigen);
		await ausfuehren(handschalterAktion, id, !zeigen);
	});
	return (
		<>
		<button type="button" role="switch" aria-checked={zeigen} aria-busy={laeuft} className="schalter-zeile" onClick={umlegen}>
			<span>
				<strong>Bahn hat Zugbindung aufgehoben</strong>
				<span className="leise">
					{laeuft ? 'Wird neu berechnet …' : zeigen ? 'Ausschalten, falls es doch nicht stimmt.' : bitte}
				</span>
			</span>
			<span className="schalter" aria-hidden="true" />
		</button>
		{hinweis}
		</>
	);
}
