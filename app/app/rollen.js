'use client';
// Scrollstand der App-Schale bei Seitenwechseln. Das Dokument scrollt nicht (siehe layout.js), deshalb
// greift das eingebaute Verhalten des Routers nicht: Neue Seite oben beginnen, mit Zurück den alten Stand.
import {usePathname} from 'next/navigation';
import {useEffect, useRef} from 'react';

const stand = new Map();
let zurueck = false;

export default function Rollen() {
	const pfad = usePathname();
	const bisher = useRef(pfad);
	useEffect(() => {
		const schale = document.getElementById('schale');
		// Während des Wechsels kürzt der Browser den Stand auf die neue Seitenhöhe: Das gilt nicht als Stand der alten.
		const merken = () => { if (location.pathname === bisher.current) stand.set(bisher.current, schale.scrollTop); };
		const pop = () => { zurueck = true; };
		schale.addEventListener('scroll', merken, {passive: true});
		window.addEventListener('popstate', pop);
		return () => { schale.removeEventListener('scroll', merken); window.removeEventListener('popstate', pop); };
	}, []);
	useEffect(() => {
		if (bisher.current === pfad) return;
		bisher.current = pfad;
		const schale = document.getElementById('schale');
		schale?.scrollTo(0, zurueck ? stand.get(pfad) ?? 0 : 0);
		zurueck = false;
	}, [pfad]);
	return null;
}
