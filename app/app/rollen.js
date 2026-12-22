'use client';
// Scrollstand der App-Schale bei Seitenwechseln. Das Dokument scrollt nicht (siehe layout.js), deshalb
// greift das eingebaute Verhalten des Routers nicht: Neue Seite oben beginnen, mit Zurück den alten Stand.
import {usePathname} from 'next/navigation';
import {useEffect, useRef} from 'react';

const stand = new Map();
const BLATT = /^\/reise\/[^/]+\/halt\//;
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
	// Ein Weg von der Reise zu einem ihrer Halte öffnet ihn als Blatt (Abfangroute @blatt). Dann bleibt die Reise
	// darunter stehen: beim Öffnen, beim Wechsel im Blatt und beim Schließen.
	// Am Pfad entschieden, nicht am <dialog>: Das kommt oft erst mit einem späteren Rendern dazu.
	// unter: Pfad der Seite unter dem offenen Blatt.
	const unter = useRef(null);
	useEffect(() => {
		if (bisher.current === pfad) return;
		const vorher = bisher.current;
		bisher.current = pfad;
		const blatt = unter.current !== null
			? pfad === unter.current || BLATT.test(pfad)
			: BLATT.test(pfad) && pfad.startsWith(`${vorher}/`);
		unter.current = blatt && pfad !== unter.current ? unter.current ?? vorher : null;
		if (!blatt) document.getElementById('schale')?.scrollTo(0, zurueck ? stand.get(pfad) ?? 0 : 0);
		zurueck = false;
	}, [pfad]);
	return null;
}
