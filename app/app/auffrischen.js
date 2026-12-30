'use client';
// Lädt den Bildschirm jede Minute neu und sobald die App wieder in den Vordergrund kommt.
// Vorher wird der Zugang geprüft: Ohne ihn ersetzte Next die Seite durch die Anmeldung oder eine Fehlerseite. Unterwegs
// bleibt so der letzte Stand stehen, mit einem Satz, warum er nicht neuer wird.
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {zugangStand} from '../lib/zugang-browser.js';
import {NeuAnmelden} from './aktion.js';

const TEXT = {
	abgemeldet: 'Du bist nicht mehr angemeldet. Hier steht der letzte Stand.',
	gesperrt: 'Dein Konto ist für diese App nicht mehr freigeschaltet. Hier steht der letzte Stand.',
	unklar: 'Gerade keine Verbindung. Hier steht der letzte Stand, die App versucht es weiter.',
};

// Steht ein Blatt mit data-ohne-auffrischen offen (etwa „Ich bin woanders“, das beim Laden live sucht), wartet es.
export default function Auffrischen({sekunden = 60}) {
	const router = useRouter();
	const [stand, setStand] = useState('ok');
	useEffect(() => {
		let weg = false;
		const darf = () => !weg && document.visibilityState === 'visible' && !document.querySelector('dialog[data-ohne-auffrischen]');
		const laden = async () => {
			if (!darf()) return;
			const zugang = await zugangStand();
			if (!darf()) return;
			setStand(zugang);
			if (zugang === 'ok') router.refresh();
		};
		const takt = setInterval(laden, sekunden * 1000);
		document.addEventListener('visibilitychange', laden);
		return () => { weg = true; clearInterval(takt); document.removeEventListener('visibilitychange', laden); };
	}, [router, sekunden]);
	if (stand === 'ok') return null;
	return (
		<div className="hinweis-kasten" role="status">
			<p>{TEXT[stand]}</p>
			{stand === 'abgemeldet' && <p><NeuAnmelden /></p>}
		</div>
	);
}
