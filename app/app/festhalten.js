'use client';
// Safari auf dem iPhone lässt fest positionierte Elemente an der alten Stelle hängen, wenn die Seite
// kürzer wird, während man unten steht (etwa wenn beim Neuladen eine Alternative wegfällt). Dann wird
// die Leiste einmal neu gesetzt: kurz aus dem Layout nehmen und zurück, das zwingt WebKit zur neuen Lage.
import {useEffect} from 'react';

export default function Festhalten() {
	useEffect(() => {
		const leiste = document.querySelector('.leiste');
		if (!leiste) return;
		let hoehe = document.documentElement.scrollHeight;
		let rahmen = 0;
		const neuSetzen = () => {
			cancelAnimationFrame(rahmen);
			rahmen = requestAnimationFrame(() => {
				leiste.style.display = 'none';
				void leiste.offsetHeight;
				leiste.style.display = '';
			});
		};
		const ro = new ResizeObserver(() => {
			const neu = document.documentElement.scrollHeight;
			if (neu < hoehe) neuSetzen();
			hoehe = neu;
		});
		ro.observe(document.body);
		// Auch wenn sich der sichtbare Bereich ändert (Tastatur, Zurückkehren in die App).
		const vv = window.visualViewport;
		vv?.addEventListener('resize', neuSetzen);
		window.addEventListener('pageshow', neuSetzen);
		return () => {
			cancelAnimationFrame(rahmen);
			ro.disconnect();
			vv?.removeEventListener('resize', neuSetzen);
			window.removeEventListener('pageshow', neuSetzen);
		};
	}, []);
	return null;
}
