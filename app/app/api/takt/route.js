// Wird alle 5 Minuten von außen aufgerufen. Ohne eingetragene Fahrt passiert nichts.
//
//   /api/takt            startet eine Runde und antwortet sofort
//   /api/takt?warten=1   wartet auf die Runde und gibt ihre Kurzfassung zurück
//   /api/takt?test=1     beobachtet zur Prüfung den nächsten Zug München–Hamburg
import {after} from 'next/server';
import {aktiveFahrt, testfahrt} from '../../../lib/fahrten.js';
import {runde} from '../../../lib/sammler.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

async function takt(anfrage) {
	const parameter = new URL(anfrage.url).searchParams;
	const fahrt = parameter.has('test') ? testfahrt() : aktiveFahrt();
	// Eine Zeile je Aufruf, damit sich im Protokoll prüfen lässt, ob der Zeitgeber ankommt.
	console.log(`takt: ${fahrt ? fahrt.id : 'keine Fahrt'}`);
	if (!fahrt) return Response.json({aktiv: false, grund: 'keine Fahrt'});

	if (parameter.has('warten')) {
		try {
			return Response.json(await runde(fahrt));
		} catch (e) {
			return Response.json({aktiv: true, fahrt: fahrt.id, fehler: String(e?.message || e)}, {status: 500});
		}
	}
	// Der Zeitgeber wartet nur kurz auf eine Antwort; die Runde läuft danach zu Ende.
	after(() => runde(fahrt).catch((e) => console.error('Runde fehlgeschlagen', e)));
	return Response.json({aktiv: true, fahrt: fahrt.id, gestartet: true}, {status: 202});
}

export const GET = takt;
export const POST = takt;
