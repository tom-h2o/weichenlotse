// Erzeugt eine Einladung ohne Bildschirm, für die erste Person:
//   POST /api/einladung   Authorization: Bearer <Zugangscode>   Body: {"name": "..."}
import {person, einladen, personName} from '../../../lib/zugang.js';

export const dynamic = 'force-dynamic';

export async function POST(anfrage) {
	const wer = await person();
	if (!wer) return Response.json({fehler: 'kein Zugang'}, {status: 401});
	const fuer = personName((await anfrage.json().catch(() => ({}))).name);
	if (!fuer) return Response.json({fehler: 'Name fehlt oder ist ungültig'}, {status: 422});
	const token = await einladen(wer, fuer);
	return Response.json({ok: true, fuer, adresse: new URL(`/einladung/${token}`, anfrage.url).toString()});
}
