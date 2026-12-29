// Nimmt den geteilten Text aus dem Kurzbefehl entgegen und legt daraus eine Reise an.
//   POST /api/reise   Authorization: Bearer <Code aus den Einstellungen>   Body: der Text (oder JSON {"text": "..."})
import {personMitCode} from '../../../lib/zugang.js';
import {anlegen} from '../../../lib/anlegen.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(anfrage) {
	const wer = await personMitCode();
	if (!wer) return Response.json({fehler: 'kein Zugang'}, {status: 401});
	const roh = await anfrage.text();
	let text = roh;
	try { text = JSON.parse(roh).text ?? roh; } catch { /* reiner Text */ }
	try {
		const id = await anlegen(wer, String(text));
		const adresse = new URL(`/reise/${id}/ticket`, anfrage.url).toString();
		return Response.json({ok: true, id, adresse});
	} catch (e) {
		return Response.json({ok: false, fehler: String(e?.message || e)}, {status: 422});
	}
}
