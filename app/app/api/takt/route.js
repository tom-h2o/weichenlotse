// Wird alle 5 Minuten vom Zeitgeber aufgerufen und rechnet für jede aktive Reise eine Runde.
// Ohne aktive Reise passiert nichts, und es wird keine Quelle abgefragt.
import {after} from 'next/server';
import {aktiveReisen, verwaisteReisen, reiseBeenden, vermerken, einstellungSchreiben} from '../../../lib/speicher.js';
import {runde} from '../../../lib/runde.js';
import {istZeitgeber, person} from '../../../lib/zugang.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

async function takt() {
	const zeitgeber = await istZeitgeber();
	if (!zeitgeber && !(await person())) return Response.json({fehler: 'kein Zugang'}, {status: 401});
	// Nur der echte Zeitgeber zählt für die Statusseite, ein Aufruf von Hand soll einen toten Takt nicht verdecken.
	if (zeitgeber) await einstellungSchreiben('takt', new Date().toISOString()).catch(() => null);
	// Reisen, die ohne Ankunft offen blieben, enden hier. Sonst stünden sie für immer unter den laufenden.
	for (const r of await verwaisteReisen()) {
		const zu = await reiseBeenden(r.id, r.fassung);
		if (zu != null && !r.zustand.ankunft) await vermerken(r.id, 'ohne-ankunft', null);
	}
	const reisen = await aktiveReisen();
	console.log(`takt: ${reisen.length} aktive Reise(n)`);
	if (!reisen.length) return Response.json({aktiv: 0});
	// Der Zeitgeber wartet nur kurz auf eine Antwort; die Runden laufen danach zu Ende.
	after(async () => {
		// Nur der Takt sucht an der Bruchstelle der gebuchten Fahrt: Sie liegt in der Vergangenheit, und Runden von Hand
		// bleiben so in ihrer Zeit.
		for (const reise of reisen) await runde(reise, {gebuchtSuchen: true}).catch((e) => console.error(`Runde ${reise.id} fehlgeschlagen`, e));
	});
	return Response.json({aktiv: reisen.length}, {status: 202});
}

export const GET = takt;
export const POST = takt;
