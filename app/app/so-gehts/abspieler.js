'use client';
// Abspieler von „So funktioniert’s“: sechs Szenen im Story-Stil über den ganzen Bildschirm, danach die Abschlusskarte.
// Welche Szene, Uhr und Pause stehen im reinen Reducer (lib/erklaerung/ablauf.js); hier kommen die Ereignisse her
// (Tippen, Halten, Wischen, Tastatur, Hintergrund, Bewegung reduzieren) und hier wird gezeigt.
// Die Szenen selbst und ihr Vertrag ({daten, teile, aktiv, ruhig}) stehen in ./szenen.js.
import {useEffect, useLayoutEffect, useReducer, useRef, useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ablauf, anfang, fortschritt, SZENEN as ANZAHL} from '../../lib/erklaerung/ablauf.js';
import {ERKLAERUNG_TEXTE} from '../../lib/erklaerung/texte.js';
import {SchliessenSymbol} from '../rahmen.js';
import {Logo} from '../logo.js';
import {SZENEN} from './szenen.js';

const T = ERKLAERUNG_TEXTE;
// Ab so langem Drücken auf die Bühne hält die Szene an, bis zum Loslassen.
const HALTEN_MS = 250;
// So weit nach unten gewischt, schließt die Erklärung.
const WISCHEN_PX = 80;
// Erst ab so viel Weg steht fest, wohin der Finger will (wie im Blatt). Vorher bleibt die Geste beim Browser.
const ENTSCHEIDEN_PX = 8;
const BEWEGUNG_REDUZIEREN = '(prefers-reduced-motion: reduce)';

const Bild = ({children}) => <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">{children}</svg>;
const PauseSymbol = () => <Bild><rect x="6.5" y="5" width="3.6" height="14" rx="1.2" /><rect x="13.9" y="5" width="3.6" height="14" rx="1.2" /></Bild>;
const AbspielenSymbol = () => <Bild><path d="M8 5.7v12.6a1 1 0 0 0 1.53.85l9.9-6.3a1 1 0 0 0 0-1.7l-9.9-6.3A1 1 0 0 0 8 5.7z" /></Bild>;

// teile: je Szene ihre fertigen Bausteine (bausteine.js); zurueck: geprüfter Pfad der App (zurueckPfad), wohin Schließen führt.
export default function Abspieler({szenen, teile, zurueck}) {
	const router = useRouter();
	const [z, senden] = useReducer(ablauf, undefined, anfang);
	// Erst nach dem Einhängen ist „Bewegung reduzieren“ bekannt; bis dahin zeigen die Szenen ihr erstes Bild.
	const [bereit, setBereit] = useState(false);
	const wurzel = useRef(null);
	const buehne = useRef(null);
	const segmente = useRef([]);
	const stand = useRef(z);
	const schliessen = useRef(() => {});
	// Den nächsten Klick auf eine Tipp-Zone überhören: Er gehört zu einem Halten oder Wischen.
	const ueberhoeren = useRef(false);
	// Der letzte Szenenwechsel kam von der Person (Tippen, Taste, Knopf), nicht von der Uhr.
	const vonPerson = useRef(false);
	const vorher = useRef(z.szene);
	const ereignis = (typ, mehr) => {
		if (typ === 'weiter' || typ === 'zurueck' || typ === 'neu') vonPerson.current = true;
		senden({typ, jetzt: performance.now(), ...mehr});
	};

	// Schließen führt auf den geprüften Pfad. wegschieben: Nach einem Wisch fährt die Erklärung erst ganz hinunter.
	useEffect(() => {
		let zu = false, weg = null;
		schliessen.current = (wegschieben = false) => {
			if (zu) return;
			zu = true;
			if (wegschieben && !matchMedia(BEWEGUNG_REDUZIEREN).matches) {
				wurzel.current.classList.remove('zieht');
				wurzel.current.style.transform = 'translateY(100%)';
				weg = setTimeout(() => router.replace(zurueck), 250);
			} else router.replace(zurueck);
		};
		return () => clearTimeout(weg);
	}, [router, zurueck]);

	// Start, Bewegung reduzieren, Hintergrund, Tastatur.
	useEffect(() => {
		const bewegung = matchMedia(BEWEGUNG_REDUZIEREN);
		ereignis('ruhig', {ruhig: bewegung.matches});
		if (document.hidden) ereignis('versteckt');
		setBereit(true);
		const umstellen = (e) => ereignis('ruhig', {ruhig: e.matches});
		const sicht = () => ereignis(document.hidden ? 'versteckt' : 'sichtbar');
		const taste = (e) => {
			if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
			if (e.key === 'ArrowRight') { e.preventDefault(); ereignis('weiter'); }
			else if (e.key === 'ArrowLeft') { e.preventDefault(); ereignis('zurueck'); }
			else if (e.key === 'Escape') { e.preventDefault(); schliessen.current(); }
			else if (e.key === ' ') {
				// Auf Knöpfen und Links (außer den Tipp-Zonen) bleibt die Leertaste beim Browser: Sie drückt den Knopf.
				if (e.target.closest?.('a, button:not(.sg-zone), input, textarea, select')) return;
				e.preventDefault();
				const s = stand.current;
				if (e.repeat || !s.laeuft || s.szene >= ANZAHL) return;
				ereignis(s.pausiert ? 'fort' : 'pause');
			}
		};
		bewegung.addEventListener('change', umstellen);
		document.addEventListener('visibilitychange', sicht);
		window.addEventListener('keydown', taste);
		return () => {
			bewegung.removeEventListener('change', umstellen);
			document.removeEventListener('visibilitychange', sicht);
			window.removeEventListener('keydown', taste);
		};
	}, []);

	// Fortschrittsbalken: läuft die Uhr, schreibt jedes Bild die Füllung direkt (ohne Rendern) und meldet das Ende der
	// Szene als tick. Steht sie, gilt der Stand dieses Renderns.
	useLayoutEffect(() => {
		stand.current = z;
		const schreiben = (f) => f.forEach((x, i) => { if (segmente.current[i]) segmente.current[i].style.transform = `scaleX(${x})`; });
		schreiben(fortschritt(z, performance.now()));
		if (z.seit == null) return;
		let bild;
		const schritt = () => {
			const jetzt = performance.now();
			const f = fortschritt(z, jetzt);
			schreiben(f);
			if (f[z.szene] >= 1) senden({typ: 'tick', jetzt});
			bild = requestAnimationFrame(schritt);
		};
		bild = requestAnimationFrame(schritt);
		return () => cancelAnimationFrame(bild);
	}, [z]);

	// Jede Szene beginnt oben. Der Fokus geht nicht verloren, wenn sein Knopf mit dem Wechsel verschwindet (die rechte
	// Tipp-Zone auf der Abschlusskarte, „Nochmal ansehen“ danach): Hat die Person zur Abschlusskarte gewechselt oder
	// war der Fokus weg, kommt er auf deren ersten Knopf; zurück aus ihr auf „Weiter“.
	useLayoutEffect(() => {
		const von = vorher.current, person = vonPerson.current;
		vorher.current = z.szene;
		vonPerson.current = false;
		if (buehne.current) buehne.current.scrollTop = 0;
		if (von === z.szene) return;
		const weg = !document.activeElement || document.activeElement === document.body;
		const w = wurzel.current;
		if (z.szene === ANZAHL && (person || weg)) w.querySelector('.sg-abschluss a')?.focus();
		else if (von === ANZAHL && weg) w.querySelector('.sg-zone.rechts')?.focus();
	}, [z.szene]);

	// Halten und Wischen. Touch-Ereignisse für den Finger, wie im Blatt: Bei einem Touch-Zug übernimmt der Browser
	// sonst das Scrollen und bricht die Pointer-Folge ab. Pointer-Ereignisse nur für Maus und Stift.
	useEffect(() => {
		const w = wurzel.current, b = buehne.current;
		let g = null, uhr = null;
		const setzen = (dy) => { w.style.transform = dy > 0 ? `translateY(${dy}px)` : ''; };
		const beginn = (x, y, ziel) => {
			clearTimeout(uhr);
			ueberhoeren.current = false;
			// Steht die Bühne nicht ganz oben, scrollt ein Zug nach unten nur und schließt nie.
			g = {x0: x, y0: y, dy: 0, bewegt: false, zieht: false, gehalten: false, angehalten: false,
				wischen: !(b.contains(ziel) && b.scrollTop > 0)};
			if (!ziel.closest?.('.sg-zone')) return;
			const diese = g;
			uhr = setTimeout(() => {
				if (g !== diese || diese.bewegt) return;
				diese.gehalten = true;
				const s = stand.current;
				if (s.laeuft && !s.pausiert && s.szene < ANZAHL) { diese.angehalten = true; ereignis('pause'); }
			}, HALTEN_MS);
		};
		// true: Der Zug bewegt die Erklärung, der Browser soll nicht scrollen.
		const bewegen = (x, y) => {
			if (!g) return false;
			const quer = Math.abs(x - g.x0), runter = y - g.y0;
			if (!g.bewegt && Math.max(quer, Math.abs(runter)) >= ENTSCHEIDEN_PX) { g.bewegt = true; clearTimeout(uhr); }
			if (!g.zieht) {
				if (!g.wischen || !g.bewegt) return false;
				// Nach oben oder zur Seite: Diese Geste gehört bis zum Loslassen nicht der Erklärung.
				if (runter <= quer) { g.wischen = false; return false; }
				g.zieht = true;
				w.classList.add('zieht');
			}
			g.dy = Math.max(0, runter);
			setzen(g.dy);
			return true;
		};
		const ende = () => {
			clearTimeout(uhr);
			const e = g;
			g = null;
			if (!e) return;
			if (e.gehalten || e.bewegt) ueberhoeren.current = true;
			if (e.angehalten) ereignis('fort');
			if (!e.zieht) return;
			w.classList.remove('zieht');
			if (e.dy > WISCHEN_PX) schliessen.current(true);
			else setzen(0);
		};

		const tStart = (e) => { if (e.touches.length === 1) beginn(e.touches[0].clientX, e.touches[0].clientY, e.target); else ende(); };
		const tZug = (e) => { if (g && bewegen(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault(); };
		const pStart = (e) => {
			// Mit der Maus zieht nur die Bühne; ein Zug auf einem Knopf oder Link drückt nur ihn.
			if (e.pointerType === 'touch' || e.button !== 0 || e.target.closest?.('a, button:not(.sg-zone)')) return;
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
		w.addEventListener('touchstart', tStart, {passive: true});
		w.addEventListener('touchmove', tZug, {passive: false});
		w.addEventListener('touchend', ende);
		w.addEventListener('touchcancel', ende);
		w.addEventListener('pointerdown', pStart);
		return () => {
			w.removeEventListener('touchstart', tStart);
			w.removeEventListener('touchmove', tZug);
			w.removeEventListener('touchend', ende);
			w.removeEventListener('touchcancel', ende);
			w.removeEventListener('pointerdown', pStart);
			pEnde();
		};
	}, []);

	// Tipp auf eine Zone. Klicks von Tastatur und VoiceOver (detail 0) zählen immer.
	const tippen = (typ) => (e) => {
		const ueberhoert = ueberhoeren.current && e.detail !== 0;
		ueberhoeren.current = false;
		if (!ueberhoert) ereignis(typ);
	};

	const szene = szenen[z.szene];
	const SzenenBild = szene && SZENEN[szene.id];
	// Angehalten (Halten, Pause, Hintergrund): Die CSS-Animationen der Szene stehen still.
	const steht = bereit && z.laeuft && z.seit == null;
	return (
		<div ref={wurzel} className={`sg${steht ? ' steht' : ''}`} onContextMenu={(e) => e.preventDefault()}>
			<h1 className="sr-only">{T.seite}</h1>
			<div className="sg-oben">
				<div className="sg-balken" aria-hidden="true">
					{fortschritt(z).map((f, i) => <span key={i}><i ref={(el) => { segmente.current[i] = el; }} style={{transform: `scaleX(${f})`}} /></span>)}
				</div>
				<p className="sr-only" aria-live="polite">{szene ? T.steuerung.ansage(z.szene + 1, szene.titel) : T.steuerung.ende}</p>
				<div className="sg-knoepfe">
					{z.laeuft && szene && (
						<button type="button" className="rund" aria-label={T.steuerung.pause} aria-pressed={z.pausiert}
							onClick={() => ereignis(z.pausiert ? 'fort' : 'pause')}>
							{z.pausiert ? <AbspielenSymbol /> : <PauseSymbol />}
						</button>
					)}
					<button type="button" className="rund" aria-label={T.steuerung.schliessen} onClick={() => schliessen.current()}><SchliessenSymbol /></button>
				</div>
			</div>
			<div className="sg-buehne" ref={buehne}>
				<div className="sg-inhalt">
					{szene ? (
						// In der Pause betreten: Endbild (wie ruhig), auch Überschrift und Untertitel stehen gleich da (ende). Geht es
						// weiter, bleibt das Endbild noch kurz stehen, dann kommt die nächste Szene (lib/erklaerung/ablauf.js).
						<section key={z.endbild ? `${szene.id}-ende` : szene.id} className={`sg-szene${z.endbild ? ' ende' : ''}`} aria-labelledby="sg-titel">
							{/* inert: In den Bausteinen stecken Knöpfe und Klappen, die hier nur Bild sind. */}
							<div className="sg-bild" inert><SzenenBild daten={szene} teile={teile[szene.id]} aktiv={bereit} ruhig={!z.laeuft || z.endbild} /></div>
							<div className="sg-text">
								<h2 id="sg-titel">{szene.titel}</h2>
								<p className="sg-untertitel">{szene.untertitel}</p>
								<p className="sr-only">{szene.sprecher}</p>
							</div>
						</section>
					) : (
						// Das Zeichen springt auf, die drei Wege folgen nacheinander (--ein, wie in den Szenen).
						<section className="sg-abschluss" aria-labelledby="sg-ende">
							<div className="sg-abschluss-zeichen" aria-hidden="true"><Logo /></div>
							<h2 id="sg-ende" className="sr-only">{T.steuerung.ende}</h2>
							<Link className="knopf" href={T.abschluss.kurzbefehl.href} style={{'--ein': '180ms'}}>{T.abschluss.kurzbefehl.text}</Link>
							<Link className="knopf zweit" href={T.abschluss.reisen.href} style={{'--ein': '260ms'}}>{T.abschluss.reisen.text}</Link>
							<button type="button" className="zweit" onClick={() => ereignis('neu')} style={{'--ein': '340ms'}}>{T.abschluss.nochmal.text}</button>
						</section>
					)}
					<button type="button" className="sg-zone links" aria-label={T.steuerung.zurueck} onClick={tippen('zurueck')} />
					{szene && <button type="button" className="sg-zone rechts" aria-label={T.steuerung.weiter} onClick={tippen('weiter')} />}
				</div>
			</div>
		</div>
	);
}
