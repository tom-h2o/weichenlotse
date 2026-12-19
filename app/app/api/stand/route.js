// Übersicht über das, was der Sammler abgelegt hat. Liegt wie alles hinter dem Zugriffsschutz.
import {stand} from '../../../lib/speicher.js';

export const dynamic = 'force-dynamic';

export async function GET() {
	try {
		const fahrten = await stand();
		return Response.json(fahrten ? {speicher: true, fahrten} : {speicher: false});
	} catch (e) {
		return Response.json({speicher: true, fehler: String(e?.message || e)}, {status: 500});
	}
}
