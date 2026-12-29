// Wer ist angemeldet? Der Pfad ist von pforte-auth vorgegeben.
import {createMeHandler} from 'pforte-auth/server';
import {APP, testnutzerVerboten} from '../../../lib/pforte.js';

export const dynamic = 'force-dynamic';

const ich = createMeHandler({app: APP});

export async function GET(anfrage) {
	if (testnutzerVerboten()) return Response.json({error: 'misconfigured', pforteUrl: null}, {status: 500, headers: {'Cache-Control': 'no-store'}});
	return ich.fetch(anfrage);
}
