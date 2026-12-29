'use client';
// Erneuert den Zugang still, führt zur Pforte oder zeigt „Kein Zugang“. Steht der Zugang, geht es zur gewünschten Seite.
import {useEffect, useState} from 'react';
import {PforteProvider} from 'pforte-auth/react';

// Der Kurzbefehl übergibt einen ganzen Text in der Adresse. Die Pforte merkt sich höchstens 2048 Zeichen; eine längere
// Adresse wartet deshalb in diesem Tab, und zurück geht es über /anmelden.
const HOECHSTENS = 2000;
const ZIEL = 'weichenlotse:ziel';

function langesZielMerken() {
	if (location.href.length <= HOECHSTENS) return;
	try {
		sessionStorage.setItem(ZIEL, location.pathname + location.search);
		history.replaceState(null, '', '/anmelden');
	} catch { /* ohne Speicher bleibt nur die lange Adresse */ }
}

function Weiter() {
	useEffect(() => {
		if (location.pathname !== '/anmelden') return location.reload();
		let ziel = null;
		try {
			ziel = sessionStorage.getItem(ZIEL);
			sessionStorage.removeItem(ZIEL);
		} catch { /* dann zur Startseite */ }
		location.replace(ziel ?? '/');
	}, []);
	return null;
}

export function Tor() {
	// Erst die Adresse kürzen, dann den PforteProvider starten: Er schickt die Adresse an die Pforte.
	const [bereit, setBereit] = useState(false);
	useEffect(() => { langesZielMerken(); setBereit(true); }, []);
	return bereit && <PforteProvider><Weiter /></PforteProvider>;
}
