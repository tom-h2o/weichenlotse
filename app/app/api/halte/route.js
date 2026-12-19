// Bahnhofsvorschläge beim Tippen, für das Anhängen von Zügen.
import {person} from '../../../lib/zugang.js';
import {messen, halteSuchen} from '../../../lib/quellen.js';

export const dynamic = 'force-dynamic';

export async function GET(anfrage) {
	if (!await person()) return Response.json({fehler: 'kein Zugang'}, {status: 401});
	const text = (new URL(anfrage.url).searchParams.get('q') || '').trim().slice(0, 80);
	if (text.length < 2) return Response.json([]);
	const r = await messen((signal) => halteSuchen(text, signal));
	return Response.json(r.ok ? r.daten : []);
}
