'use client';
// „Am Bahnhof“: Bahnhof wählen und die Verbindungen von dort zeigen (GET auf dieselbe Seite). Der Knopf ist gesperrt und
// zeigt den Wartetext, bis die Liste da ist: Jede Suche zählt aufs Tagesbudget, ein zweiter Tipp sucht nicht noch einmal.
// Im Blatt bleibt die Suche im Blatt (router.replace in einer Transition, ohne neuen Verlaufseintrag). Auf der vollen Seite
// lädt das Formular die Seite neu: Eine Navigation der App würde von dort aus abgefangen und das Blatt über der Seite öffnen.
import {useEffect, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';

export function BahnhofSuche({action, imBlatt, className, knopf, warten, children}) {
	const router = useRouter();
	const [laeuft, starten] = useTransition();
	const [gesendet, setGesendet] = useState(false);
	// Zurück aus dem Cache des Browsers (volle Seite): wieder frei.
	useEffect(() => {
		const zurueck = (e) => { if (e.persisted) setGesendet(false); };
		window.addEventListener('pageshow', zurueck);
		return () => window.removeEventListener('pageshow', zurueck);
	}, []);
	const wartet = laeuft || gesendet;

	const absenden = (e) => {
		if (wartet) { e.preventDefault(); return; }
		if (!imBlatt) { setGesendet(true); return; }
		e.preventDefault();
		const felder = [...new FormData(e.currentTarget)].filter(([, v]) => typeof v === 'string');
		starten(() => router.replace(`${action}?${new URLSearchParams(felder)}`, {scroll: false}));
	};

	return (
		<form method="get" action={action} className={className} onSubmit={absenden}>
			{children}
			<button className="breit zweit" disabled={wartet} aria-busy={wartet || undefined}>{wartet ? warten : knopf}</button>
		</form>
	);
}
