// Übersicht über das, was abgelegt ist: Runden je Reise, Taktabstand, Größe, Suchen heute.
import {stand} from '../../../lib/speicher.js';
import {pruefeZugang, absage} from '../../../lib/pforte.js';

export const dynamic = 'force-dynamic';

export async function GET(anfrage) {
	const zugang = await pruefeZugang(anfrage);
	if (!zugang.ok) return absage(zugang);
	if (zugang.user.role !== 'admin') return Response.json({fehler: 'nur für Admins'}, {status: 403});
	try {
		return Response.json(await stand());
	} catch (e) {
		return Response.json({fehler: String(e?.message || e)}, {status: 500});
	}
}
