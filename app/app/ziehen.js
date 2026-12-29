'use client';
// Nach unten ziehen zum Aktualisieren. Als App vom Home-Bildschirm hat iOS das nicht von selbst.
// Mit id (Reiseseite) wird eine echte Runde gerechnet, sonst nur die Anzeige neu geladen.
import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {auffrischenAktion} from './aktionen.js';
import {ausfuehren, zugangStand} from '../lib/zugang-browser.js';

const SCHWELLE = 70;
const HOECHSTENS = 110;
// Gescrollt wird in der App-Schale, nicht im Fenster.
const oben = () => (document.getElementById('schale')?.scrollTop ?? window.scrollY) <= 0;
const uhr = (t) => new Date(t).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'});

export default function Ziehen({id = null}) {
	const router = useRouter();
	const [zug, setZug] = useState(0);
	const [laedt, setLaedt] = useState(false);
	const [meldung, setMeldung] = useState(null);
	const start = useRef(null);
	const zugRef = useRef(0);
	const laedtRef = useRef(false);

	useEffect(() => {
		let weg;
		const fertig = (text) => {
			setMeldung(text);
			clearTimeout(weg);
			weg = setTimeout(() => setMeldung(null), 2500);
		};
		const laden = async () => {
			laedtRef.current = true; setLaedt(true);
			let text = `Aktualisiert ${uhr(Date.now())}`;
			try {
				if (id) {
					const r = await ausfuehren(auffrischenAktion, id);
					if (r.fehler) text = r.stand ? `Keine neuen Daten, Stand ${uhr(r.stand)}` : 'Keine neuen Daten';
					else if (r.gesperrt) text = `Gerade erst aktualisiert, Stand ${uhr(r.stand)}`;
				}
				const zugang = id ? 'ok' : await zugangStand();
				// Ohne Zugang ersetzte Next die Seite durch die Anmeldung. So bleibt der letzte Stand stehen.
				if (zugang === 'ok') router.refresh();
				else text = zugang === 'abgemeldet' ? 'Du bist nicht mehr angemeldet' : 'Keine neuen Daten';
			} catch (e) {
				text = e?.grund === 'abgemeldet' ? 'Du bist nicht mehr angemeldet' : 'Keine neuen Daten';
			}
			laedtRef.current = false; setLaedt(false); setZug(0); zugRef.current = 0;
			fertig(text);
		};
		// Züge in einem Blatt (<dialog>) gehören dem Blatt, nicht der Seite darunter.
		const beginn = (e) => {
			start.current = !laedtRef.current && oben() && e.touches.length === 1 && !e.target.closest?.('dialog') ? e.touches[0].clientY : null;
		};
		const bewegen = (e) => {
			if (start.current == null) return;
			const dy = e.touches[0].clientY - start.current;
			if (dy <= 0 || !oben()) { zugRef.current = 0; setZug(0); return; }
			zugRef.current = Math.min(HOECHSTENS, dy * 0.5);
			setZug(zugRef.current);
		};
		const ende = () => {
			if (start.current == null) return;
			start.current = null;
			if (zugRef.current >= SCHWELLE) laden();
			else { zugRef.current = 0; setZug(0); }
		};
		window.addEventListener('touchstart', beginn, {passive: true});
		window.addEventListener('touchmove', bewegen, {passive: true});
		window.addEventListener('touchend', ende);
		window.addEventListener('touchcancel', ende);
		return () => {
			clearTimeout(weg);
			window.removeEventListener('touchstart', beginn);
			window.removeEventListener('touchmove', bewegen);
			window.removeEventListener('touchend', ende);
			window.removeEventListener('touchcancel', ende);
		};
	}, [id, router]);

	const sichtbar = laedt || zug > 4;
	const weit = laedt ? SCHWELLE : zug;
	return (
		<>
			<div className={`ziehen ${laedt ? 'laedt' : ''} ${zug >= SCHWELLE ? 'bereit' : ''}`} aria-hidden={!sichtbar}
				style={{transform: `translate(-50%, ${sichtbar ? weit * 0.8 : -60}px)`, opacity: sichtbar ? Math.min(1, weit / SCHWELLE) : 0}}>
				<svg viewBox="0 0 24 24" width="22" height="22" style={{transform: laedt ? undefined : `rotate(${zug * 4}deg)`}}>
					<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
						strokeDasharray="56.5" strokeDashoffset={laedt ? 14 : 56.5 * (1 - Math.min(1, zug / SCHWELLE) * 0.8)} />
				</svg>
			</div>
			{meldung && <div className="ziehen-meldung" role="status">{meldung}</div>}
		</>
	);
}
