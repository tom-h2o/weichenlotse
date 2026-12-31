'use client';
// Erneuert den Zugang still, führt zur Pforte oder zeigt „Kein Zugang“. Steht der Zugang, geht es zur gewünschten Seite.
// Solange geprüft wird, steht der Ladebildschirm der App da, nicht die schlichte Warteseite des Pakets (stil.css, .tor).
import {useEffect, useState} from 'react';
import {PforteProvider} from 'pforte-auth/react';
import {Laden} from '../laden.js';
import {NAME} from '../namemerken.js';
import {WARTE_TEXT} from '../../lib/fallblatt.js';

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
	// Der Server kennt die Person hier nicht. Das Gerät hat sich den Namen beim letzten Besuch gemerkt.
	const [name, setName] = useState(null);
	useEffect(() => {
		langesZielMerken();
		try { setName(localStorage.getItem(NAME)); } catch { /* dann ohne Namen */ }
		setBereit(true);
	}, []);
	return (
		<div className="tor">
			<Laden name={name} text={WARTE_TEXT.anmelden} />
			{bereit && <PforteProvider><Weiter /></PforteProvider>}
		</div>
	);
}
