// Die beiden Datenquellen: Transitous für Zuglauf und Verbindungen,
// OpenBoards für die Prognose der Bahn an einem Bahnhof.
const USER_AGENT = 'bahn-fahrtbeobachter (privates Hobbyprojekt)';
const TRANSITOUS = 'https://api.transitous.org/api/v5';
const OPENBOARDS = 'https://apis.deutschebahn.com/db-api-marketplace/apis/open-boards/v1';
const ZEITLIMIT_MS = 20_000;

// Führt eine Abfrage aus und hält fest, ob und wie schnell sie geantwortet hat.
export async function messen(fn) {
	const start = Date.now();
	try {
		const daten = await fn(AbortSignal.timeout(ZEITLIMIT_MS));
		return {ok: true, ms: Date.now() - start, daten};
	} catch (e) {
		return {ok: false, ms: Date.now() - start, fehler: String(e?.message || e).slice(0, 500), status: e?.status ?? null};
	}
}

async function fehlerAus(antwort) {
	const e = new Error(`HTTP ${antwort.status}: ${(await antwort.text()).slice(0, 200)}`);
	e.status = antwort.status;
	return e;
}

export const minuten = (ist, plan) => ist && plan ? Math.round((new Date(ist) - new Date(plan)) / 60000) : null;
export const zugnummer = (name) => (name || '').match(/\d+/)?.[0] ?? null;

// ---------- Transitous ----------

async function transitous(pfad, parameter, signal) {
	const antwort = await fetch(`${TRANSITOUS}/${pfad}?${new URLSearchParams(parameter)}`, {headers: {'User-Agent': USER_AGENT}, signal});
	if (!antwort.ok) throw await fehlerAus(antwort);
	// Die Streckengeometrie macht jede Antwort riesig und wird nicht gebraucht.
	return JSON.parse(await antwort.text(), (schluessel, wert) => schluessel === 'legGeometry' ? undefined : wert);
}

const halt = (p) => ({
	id: p.stopId ?? null,
	name: p.name ?? null,
	planAn: p.scheduledArrival ?? null,
	an: p.arrival ?? null,
	planAb: p.scheduledDeparture ?? null,
	ab: p.departure ?? null,
	anVersp: minuten(p.arrival, p.scheduledArrival),
	abVersp: minuten(p.departure, p.scheduledDeparture),
	ausfall: Boolean(p.cancelled),
});

const abschnitte = (verbindung) => verbindung.legs.filter((l) => l.tripId).map((l) => ({
	zug: l.displayName ?? l.routeShortName ?? null,
	tripId: l.tripId,
	von: l.from.name,
	nach: l.to.name,
	planAb: l.from.scheduledDeparture, ab: l.from.departure,
	planAn: l.to.scheduledArrival, an: l.to.arrival,
	ausfall: Boolean(l.cancelled),
	echtzeit: Boolean(l.realTime),
}));

// von und nach: Koordinaten "lat,lon" oder eine Halt-ID von Transitous.
export async function verbindungen(von, nach, abfahrt, anzahl, signal) {
	const roh = await transitous('plan', {
		fromPlace: von, toPlace: nach,
		time: new Date(abfahrt).toISOString(),
		transitModes: 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN',
		directModes: 'WALK',
		numItineraries: String(anzahl),
	}, signal);
	return {roh, verbindungen: (roh.itineraries || []).map((i) => ({abschnitte: abschnitte(i)}))};
}

export async function zuglauf(tripId, signal) {
	const roh = await transitous('trip', {tripId}, signal);
	const l = (roh.legs || []).find((x) => x.tripId) || roh.legs?.[0];
	const halte = l ? [l.from, ...(l.intermediateStops || []), l.to].map(halt) : [];
	return {roh, zug: l?.displayName ?? null, halte, ausfall: Boolean(l?.cancelled), echtzeit: Boolean(l?.realTime)};
}

// ---------- OpenBoards ----------

export const hatBahnZugang = () => Boolean(process.env.DB_CLIENT_ID && process.env.DB_API_KEY);

const tafelEintrag = (a) => ({
	zug: `${a.transport?.category ?? ''} ${a.transport?.journeyNumber ?? ''}`.trim(),
	nummer: a.transport?.journeyNumber != null ? String(a.transport.journeyNumber) : null,
	planAn: a.timeSchedule ?? null,
	an: a.time ?? null,
	verspAn: minuten(a.time, a.timeSchedule),
	zeitArt: a.timeType ?? null,
	gleisPlan: a.platformSchedule?.name ?? null,
	gleis: a.platform?.name ?? null,
	// Bisher fiel in keiner gesehenen Antwort ein Zug aus; der Feldname ist ungeprüft.
	ausfall: Boolean(a.cancelled ?? a.canceled ?? false),
});

// Die Ankunftstafel eines Bahnhofs für die 30 Minuten ab einem Zeitpunkt.
export async function ankunftstafel(eva, ab, signal) {
	const antwort = await fetch(`${OPENBOARDS}/arrivals`, {
		method: 'POST',
		headers: {
			'DB-Client-Id': process.env.DB_CLIENT_ID,
			'DB-Api-Key': process.env.DB_API_KEY,
			'Content-Type': 'application/json',
			'accept': 'application/json',
			'User-Agent': USER_AGENT,
		},
		body: JSON.stringify({
			stopPlaceOrStation: {evaNumbers: [eva]},
			timeWindow: {timeStart: new Date(ab).toISOString()},
			maxViaStops: 0,
			maxEntriesPerTransportType: 50,
			languages: ['deu'],
		}),
		signal,
	});
	if (!antwort.ok) throw await fehlerAus(antwort);
	const roh = await antwort.json();
	return {roh, eintraege: (roh.arrivals || []).map(tafelEintrag)};
}
