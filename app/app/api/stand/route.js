// Übersicht über das, was abgelegt ist: Runden je Reise, Taktabstand, Größe, Suchen heute.
import {stand} from '../../../lib/speicher.js';
import {person} from '../../../lib/zugang.js';

export const dynamic = 'force-dynamic';

export async function GET() {
	if (!(await person())) return Response.json({fehler: 'kein Zugang'}, {status: 401});
	try {
		return Response.json(await stand());
	} catch (e) {
		return Response.json({fehler: String(e?.message || e)}, {status: 500});
	}
}
