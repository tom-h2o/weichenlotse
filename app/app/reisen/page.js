import Link from 'next/link';
import {redirect} from 'next/navigation';
import {verlangt} from '../../lib/zugang.js';
import {reisenVon, letzteLagen, ersteErklaerung} from '../../lib/speicher.js';
import {startseite, zuLaden} from '../../lib/start.js';
import {Logo, LogoGleis} from '../logo.js';
import {Reiseflaeche, Reisezeile} from '../start.js';
import Auffrischen from '../auffrischen.js';
import Ziehen from '../ziehen.js';
import {Kopf, Leiste, PlusSymbol} from '../rahmen.js';

export const dynamic = 'force-dynamic';

// Die Übersicht. Beim Öffnen der App kommt man nur hierher, wenn keine Reise läuft oder nicht klar ist, welche (route.js).
export default async function Uebersicht() {
	const person = await verlangt();
	const reisen = await reisenVon(person);
	// Wer neu ist, sieht einmal „So funktioniert’s“. Schließen führt in die Einstellungen, wo Push eingerichtet wird.
	if (!reisen.length && await ersteErklaerung(person).catch(() => false)) redirect(`/so-gehts?zurueck=${encodeURIComponent('/zugang')}`);
	const jetzt = Date.now();
	const lagen = Object.fromEntries(await Promise.all(zuLaden(reisen, jetzt).map(async (id) => [id, (await letzteLagen(id, 1))[0] ?? null])));
	const {laufend, geplant, gefahren} = startseite(reisen, lagen, jetzt);
	return (
		<>
			<Ziehen />
			<Kopf titel={<><Logo />Weichenlotse</>} gross />
			{!reisen.length && (
				<div className="start-leer">
					<LogoGleis />
					<h2>Noch keine Reise</h2>
					<p>Teile im DB Navigator eine Verbindung und füge den Text hier ein.</p>
					<Link className="knopf" href="/neu"><PlusSymbol />Erste Reise anlegen</Link>
				</div>
			)}
			{laufend.map((f) => <Reiseflaeche key={f.id} f={f} />)}
			{geplant.length > 0 && <h2>Geplant</h2>}
			{geplant.map((z) => <Reisezeile key={z.id} z={z} />)}
			{gefahren.length > 0 && <h2>Gefahren</h2>}
			{gefahren.map((z) => <Reisezeile key={z.id} z={z} />)}
			{/* Ankunft, Anschluss und „morgen“ stimmen nur, solange sie frisch sind. Gerechnet wird dabei nichts. */}
			{laufend.length + geplant.length > 0 && <Auffrischen sekunden={laufend.length ? 60 : 600} />}
			<Leiste aktiv="reisen" gefuellt ohneNeu={!reisen.length} />
		</>
	);
}
