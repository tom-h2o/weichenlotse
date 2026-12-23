'use client';
// Ein Blatt von unten über der Seite, als natives <dialog> (Fokus bleibt drin, die Seite darunter ist inert).
// Schließen heißt zurück: Escape, Tipp auf den dunklen Rand, Knopf „Schließen“ und Wischen nach unten rufen router.back().
import {useEffect, useRef} from 'react';
import {useRouter} from 'next/navigation';
import {SchliessenSymbol} from './rahmen.js';

// Weggewischt ist das Blatt nach einem Viertel seiner Höhe oder mit einem schnellen Wisch (px/ms).
const ANTEIL = 0.25;
const SCHNELL = 0.5;
const SCHNELL_MIN_PX = 24;
// Erst ab so viel Weg steht fest, wohin der Finger will. Vorher bleibt die Geste beim Browser.
const ENTSCHEIDEN_PX = 8;

// auffrischen false: Die Seite darunter frischt nicht auf, solange das Blatt offen ist (siehe Auffrischen).
export default function Blatt({titelId, auffrischen = true, children}) {
	const router = useRouter();
	const dialog = useRef(null);
	const inhalt = useRef(null);
	const zu = useRef(false);
	const gezogen = useRef(false);
	const weg = useRef(null);

	// wegschieben: Nach einem Wisch fährt das Blatt erst ganz hinunter.
	const schliessen = (wegschieben = false) => {
		if (zu.current) return;
		zu.current = true;
		const d = dialog.current;
		if (wegschieben && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
			d.style.transform = 'translateY(100%)';
			weg.current = setTimeout(() => router.back(), 200);
		} else router.back();
	};

	useEffect(() => {
		const d = dialog.current;
		zu.current = false;
		if (!d.open) d.showModal();
		// Erst als geschlossen merken, dann schließen: Das close-Ereignis beim Aushängen (etwa nach Zurück im Browser)
		// darf nicht noch einmal zurück gehen.
		return () => { zu.current = true; clearTimeout(weg.current); d.close(); };
	}, []);

	// Wischen. Touch-Ereignisse statt Pointer-Ereignissen: Bei einem Touch-Zug übernimmt der Browser sonst das
	// Scrollen und bricht die Pointer-Folge ab. Die Maus zieht nur am Griff.
	useEffect(() => {
		const d = dialog.current, box = inhalt.current;
		let zug = null;
		const setzen = (dy) => { d.style.transform = dy > 0 ? `translateY(${dy}px)` : ''; };
		const beginn = (x, y, ziel) => {
			if (zu.current) return;
			// Steht der Inhalt nicht ganz oben, scrollt dieser Zug nur und schließt nie.
			if (box.contains(ziel) && box.scrollTop > 0) { zug = null; return; }
			zug = {x0: x, y0: y, dy: 0, aktiv: false, spur: [[y, performance.now()]]};
			gezogen.current = false;
		};
		// true: Der Zug bewegt das Blatt, der Browser soll nicht scrollen.
		const bewegen = (x, y) => {
			if (!zug) return false;
			if (!zug.aktiv) {
				const quer = Math.abs(x - zug.x0), runter = y - zug.y0;
				// Nach oben oder zur Seite: Diese Geste gehört bis zum Loslassen nicht dem Blatt.
				if (runter < 0 || (quer >= ENTSCHEIDEN_PX && quer >= runter)) { zug = null; return false; }
				if (runter < ENTSCHEIDEN_PX || runter <= quer) return false;
				zug.aktiv = true;
				d.classList.add('zieht');
			}
			zug.dy = Math.max(0, y - zug.y0);
			if (zug.dy > 4) gezogen.current = true;
			const jetzt = performance.now();
			zug.spur.push([y, jetzt]);
			while (zug.spur.length > 2 && jetzt - zug.spur[0][1] > 100) zug.spur.shift();
			setzen(zug.dy);
			return true;
		};
		const ende = () => {
			const z = zug;
			zug = null;
			if (!z?.aktiv) return;
			d.classList.remove('zieht');
			const [[y0, t0], [y1, t1]] = [z.spur[0], z.spur[z.spur.length - 1]];
			const tempo = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;
			if (z.dy > d.offsetHeight * ANTEIL || (tempo > SCHNELL && z.dy > SCHNELL_MIN_PX)) schliessen(true);
			else setzen(0);
		};

		const tStart = (e) => { if (e.touches.length === 1) beginn(e.touches[0].clientX, e.touches[0].clientY, e.target); else zug = null; };
		const tZug = (e) => { if (zug && bewegen(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault(); };
		const pStart = (e) => {
			if (e.pointerType === 'touch' || e.button !== 0 || !e.target.closest('.blatt-leiste') || e.target.closest('button')) return;
			beginn(e.clientX, e.clientY, e.target);
			window.addEventListener('pointermove', pZug);
			window.addEventListener('pointerup', pEnde);
			window.addEventListener('pointercancel', pEnde);
		};
		const pZug = (e) => { if (bewegen(e.clientX, e.clientY)) e.preventDefault(); };
		const pEnde = () => {
			window.removeEventListener('pointermove', pZug);
			window.removeEventListener('pointerup', pEnde);
			window.removeEventListener('pointercancel', pEnde);
			ende();
		};
		d.addEventListener('touchstart', tStart, {passive: true});
		d.addEventListener('touchmove', tZug, {passive: false});
		d.addEventListener('touchend', ende);
		d.addEventListener('touchcancel', ende);
		d.addEventListener('pointerdown', pStart);
		return () => {
			d.removeEventListener('touchstart', tStart);
			d.removeEventListener('touchmove', tZug);
			d.removeEventListener('touchend', ende);
			d.removeEventListener('touchcancel', ende);
			d.removeEventListener('pointerdown', pStart);
			pEnde();
		};
	// Einmal: schliessen hängt nur an Refs und dem Router, und der bleibt derselbe.
	}, []);

	return (
		<dialog ref={dialog} className="blatt" aria-labelledby={titelId} data-ohne-auffrischen={auffrischen ? undefined : ''}
			onCancel={(e) => { e.preventDefault(); schliessen(); }}
			// Der Browser kann das <dialog> auch ohne cancel schließen (Zurück-Geste unter Android ohne vorherigen Tipp).
			// Dann ebenfalls zurück, sonst bliebe die Adresse beim Halt und das Blatt unsichtbar eingehängt.
			// Steht es schon wieder offen (Effekt doppelt im Strict Mode), gilt das verspätete close nicht.
			onClose={(e) => { if (!zu.current && !e.currentTarget.open) schliessen(); }}
			// Ein Tipp auf den dunklen Rand trifft das <dialog> selbst. Nach einem Zug am Blatt zählt er nicht.
			onClick={(e) => { if (e.target === e.currentTarget && !gezogen.current) schliessen(); gezogen.current = false; }}>
			<div className="blatt-leiste">
				<span className="blatt-griff" aria-hidden="true" />
				<button type="button" className="rund glas blatt-zu" aria-label="Schließen" onClick={() => schliessen()}><SchliessenSymbol /></button>
			</div>
			<div className="blatt-inhalt" ref={inhalt}>{children}</div>
		</dialog>
	);
}
