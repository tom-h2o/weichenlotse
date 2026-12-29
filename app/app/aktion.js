'use client';
// Rahmen für alles, was eine Server-Aktion auslöst: erneuert einen abgelaufenen Zugang still, wiederholt einmal und
// lässt bei einem Fehler die Seite mit allen Eingaben stehen, statt sie durch eine Fehlerseite zu ersetzen.
import {useEffect, useState, useTransition} from 'react';
import {unstable_rethrow} from 'next/navigation';
import {ausfuehren, frischHalten} from '../lib/zugang-browser.js';

const TEXT = {
	abgemeldet: 'Nicht gespeichert: Du bist nicht mehr angemeldet. Kopiere, was du getippt hast, bevor du dich neu anmeldest.',
	gesperrt: 'Nicht gespeichert: Dein Konto ist für diese App nicht freigeschaltet.',
	unklar: 'Nicht gespeichert: Die Anmeldung lässt sich gerade nicht prüfen. Bitte gleich noch einmal versuchen.',
	fehler: 'Das hat nicht geklappt. Bitte noch einmal versuchen.',
};

// Neu laden führt zur Anmeldung und danach zurück auf dieselbe Seite. Nur auf Tippen, nie von selbst.
export const NeuAnmelden = () => <button type="button" className="zweit klein" onClick={() => window.location.reload()}>Anmelden</button>;

// tun(fn) führt fn aus; darin die Aktionen mit ausfuehren aufrufen. hinweis gehört in die Ausgabe.
export function useAktion() {
	const [laeuft, starten] = useTransition();
	const [problem, setProblem] = useState(null);
	const tun = (fn) => starten(async () => {
		try {
			await fn();
			setProblem(null);
		} catch (e) {
			unstable_rethrow(e);   // Umleitungen der Aktion
			setProblem(e?.grund ?? 'fehler');
		}
	});
	const hinweis = problem && (
		<div className="karte fehler" role="alert">
			<p>{TEXT[problem]}</p>
			{problem === 'abgemeldet' && <p><NeuAnmelden /></p>}
		</div>
	);
	return {laeuft, tun, hinweis};
}

// Formular mit Server-Aktion. fertig(ergebnis): wenn die Aktion etwas zurückgibt, statt umzuleiten.
// Anders als <form action> leert es sich danach nicht.
export function Formular({action, fertig, onSubmit, children, ...rest}) {
	const {laeuft, tun, hinweis} = useAktion();
	const absenden = (e) => {
		onSubmit?.(e);
		if (e.defaultPrevented) return;
		e.preventDefault();
		if (laeuft) return;
		const daten = new FormData(e.currentTarget, e.nativeEvent.submitter);
		tun(async () => {
			const ergebnis = await ausfuehren(action, daten);
			fertig?.(ergebnis);
		});
	};
	return <form {...rest} action={action} onSubmit={absenden}>{children}{hinweis}</form>;
}

export function FrischHalten() {
	useEffect(() => frischHalten(), []);
	return null;
}
