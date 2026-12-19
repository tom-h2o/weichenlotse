// Eine einzelne Probe für Vercel: Antworten Transitous und OpenBoards von dort aus?
// Die Datei steht für sich und braucht keine Pakete. Aufruf: /api/probe
const KENNUNG = 'bahn-machbarkeitstest (privates Hobbyprojekt)';
const TRANSITOUS = 'https://api.transitous.org/api/v5';
const OPENBOARDS = 'https://apis.deutschebahn.com/db-api-marketplace/apis/open-boards/v1';

async function messen(fn) {
	const start = Date.now();
	try {
		return {ok: true, ...(await fn()), ms: Date.now() - start};
	} catch (e) {
		return {ok: false, ms: Date.now() - start, fehler: String(e.message).slice(0, 300)};
	}
}

async function json(url, optionen) {
	const antwort = await fetch(url, {...optionen, signal: AbortSignal.timeout(20000)});
	if (!antwort.ok) throw new Error(`HTTP ${antwort.status}: ${(await antwort.text()).slice(0, 200)}`);
	return antwort.json();
}

export async function GET() {
	const kopf = {'User-Agent': KENNUNG};
	const ergebnis = {zeit: new Date().toISOString(), region: process.env.VERCEL_REGION ?? null};
	let tripId = null;

	// Transitous: Verbindungen München Hbf nach Hamburg Hbf, dann der Lauf des ersten Zugs.
	ergebnis.transitousVerbindungen = await messen(async () => {
		const frage = new URLSearchParams({
			fromPlace: '48.1403,11.5583', toPlace: '53.5528,10.0067', time: new Date().toISOString(),
			transitModes: 'HIGHSPEED_RAIL,LONG_DISTANCE', directModes: 'WALK', numItineraries: '3',
		});
		const d = await json(`${TRANSITOUS}/plan?${frage}`, {headers: kopf});
		const erster = d.itineraries?.[0]?.legs?.find((l) => l.tripId);
		tripId = erster?.tripId ?? null;
		return {anzahl: d.itineraries?.length ?? 0, ersterZug: erster?.displayName ?? null};
	});
	if (tripId) {
		ergebnis.transitousZug = await messen(async () => {
			const d = await json(`${TRANSITOUS}/trip?${new URLSearchParams({tripId})}`, {headers: kopf});
			const l = d.legs?.find((x) => x.tripId);
			return {halte: (l?.intermediateStops?.length ?? 0) + 2, echtzeit: Boolean(l?.realTime)};
		});
	}

	// OpenBoards: Ankunftstafel Hamburg Hbf für die nächsten 30 Minuten.
	if (!process.env.DB_CLIENT_ID || !process.env.DB_API_KEY) {
		ergebnis.openBoards = {ok: false, fehler: 'DB_CLIENT_ID oder DB_API_KEY nicht gesetzt'};
	} else {
		ergebnis.openBoards = await messen(async () => {
			const d = await json(`${OPENBOARDS}/arrivals`, {
				method: 'POST',
				headers: {...kopf, 'DB-Client-Id': process.env.DB_CLIENT_ID, 'DB-Api-Key': process.env.DB_API_KEY, 'Content-Type': 'application/json'},
				body: JSON.stringify({stopPlaceOrStation: {evaNumbers: ['8002549']}, timeWindow: {timeStart: new Date().toISOString()}, maxViaStops: 0, languages: ['deu']}),
			});
			const fern = (d.arrivals || []).filter((a) => a.transport?.type === 'HIGH_SPEED_TRAIN');
			return {ankuenfte: d.arrivals?.length ?? 0, fernzuege: fern.map((a) => `${a.transport.category} ${a.transport.journeyNumber}: Plan ${a.timeSchedule}, aktuell ${a.time}`)};
		});
	}
	return Response.json(ergebnis);
}
