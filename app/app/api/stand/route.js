// Übersicht über das, was abgelegt ist: Runden je Reise, Taktabstand, Größe, Suchen heute.
import {stand} from '../../../lib/speicher.js';
import {person} from '../../../lib/zugang.js';
import {istAdmin} from '../../../lib/admin.js';

export const dynamic = 'force-dynamic';

export async function GET() {
	const wer = await person();
	if (!wer) return Response.json({fehler: 'kein Zugang'}, {status: 401});
	if (!istAdmin(wer)) return Response.json({fehler: 'nur für Admins'}, {status: 403});
	try {
		return Response.json(await stand());
	} catch (e) {
		return Response.json({fehler: String(e?.message || e)}, {status: 500});
	}
}
