// Die beiden Datenquellen des Machbarkeitstests hinter derselben dünnen Schicht:
// "gib mir Verbindungen" und "gib mir den Zug".
import {createClient} from 'db-vendo-client';
import {profile as dbnav} from 'db-vendo-client/p/dbnav/index.js';
import {profile as db} from 'db-vendo-client/p/db/index.js';
import {profile as dbweb} from 'db-vendo-client/p/dbweb/index.js';

const USER_AGENT = process.env.USER_AGENT || 'bahn-machbarkeitstest (privates Hobbyprojekt)';
const TRANSITOUS = 'https://api.transitous.org/api/v5';
const ZEITLIMIT_MS = 25_000;

const profile = {dbnav, db, dbweb};
export const BAHN_PROFIL = process.env.BAHN_PROFIL || 'dbnav';
if (!profile[BAHN_PROFIL]) throw new Error(`Unbekanntes BAHN_PROFIL "${BAHN_PROFIL}". Bekannt: ${Object.keys(profile).join(', ')}`);
const bahnClient = createClient(profile[BAHN_PROFIL], USER_AGENT);

// Führt eine Abfrage aus und hält fest, ob und wie schnell sie geantwortet hat.
export async function messen(fn) {
	const start = Date.now();
	let wecker;
	try {
		const daten = await Promise.race([
			fn(),
			new Promise((_, nein) => { wecker = setTimeout(() => nein(new Error('Zeitlimit')), ZEITLIMIT_MS); }),
		]);
		return {ok: true, ms: Date.now() - start, daten};
	} catch (e) {
		return {
			ok: false,
			ms: Date.now() - start,
			fehler: String(e?.message || e).slice(0, 500),
			status: e?.statusCode ?? e?.status ?? e?.response?.status ?? null,
		};
	} finally {
		// Sonst hält der offene Wecker das Programm nach der letzten Abfrage noch 25 Sekunden am Leben.
		clearTimeout(wecker);
	}
}

const minuten = (ist, plan) => ist && plan ? Math.round((new Date(ist) - new Date(plan)) / 60000) : null;

// ---------- bahn.de über den Community-Client ----------

const bahnHalt = (s) => ({
	id: s.stop?.id ?? null,
	name: s.stop?.name ?? null,
	planAn: s.plannedArrival ?? null,
	an: s.arrival ?? null,
	planAb: s.plannedDeparture ?? null,
	ab: s.departure ?? null,
	anVersp: s.arrivalDelay != null ? Math.round(s.arrivalDelay / 60) : minuten(s.arrival, s.plannedArrival),
	abVersp: s.departureDelay != null ? Math.round(s.departureDelay / 60) : minuten(s.departure, s.plannedDeparture),
	ausfall: Boolean(s.cancelled),
});

const bahnVerbindung = (j) => ({
	abschnitte: j.legs.filter((l) => !l.walking).map((l) => ({
		zug: l.line?.name ?? null,
		tripId: l.tripId ?? null,
		von: l.origin?.name, vonId: l.origin?.id,
		nach: l.destination?.name, nachId: l.destination?.id,
		planAb: l.plannedDeparture, ab: l.departure,
		planAn: l.plannedArrival, an: l.arrival,
		ausfall: Boolean(l.cancelled),
	})),
});

export const bahn = {
	name: `bahn (${BAHN_PROFIL})`,
	async verbindungen(vonId, nachId, abfahrt, anzahl = 4) {
		const r = await bahnClient.journeys(vonId, nachId, {departure: new Date(abfahrt), results: anzahl, stopovers: false});
		return {roh: r, verbindungen: (r.journeys || []).map(bahnVerbindung)};
	},
	async zug(tripId) {
		const r = await bahnClient.trip(tripId, {stopovers: true});
		const t = r.trip || r;
		return {roh: r, zug: t.line?.name ?? null, halte: (t.stopovers || []).map(bahnHalt), ausfall: Boolean(t.cancelled)};
	},
};

// ---------- Transitous (MOTIS) ----------

async function transitous(pfad, parameter) {
	const url = `${TRANSITOUS}/${pfad}?${new URLSearchParams(parameter)}`;
	const antwort = await fetch(url, {headers: {'User-Agent': USER_AGENT}});
	if (!antwort.ok) {
		const e = new Error(`HTTP ${antwort.status}: ${(await antwort.text()).slice(0, 200)}`);
		e.status = antwort.status;
		throw e;
	}
	// Die Streckengeometrie macht jede Antwort riesig und wird nicht gebraucht.
	return JSON.parse(await antwort.text(), (schluessel, wert) => schluessel === 'legGeometry' ? undefined : wert);
}

const trHalt = (p) => ({
	id: p.stopId ?? null,
	name: p.name ?? null,
	planAn: p.scheduledArrival ?? null,
	an: p.arrival ?? null,
	planAb: p.scheduledDeparture ?? null,
	ab: p.departure ?? null,
	anVersp: minuten(p.arrival, p.scheduledArrival),
	abVersp: minuten(p.departure, p.scheduledDeparture),
	ausfall: Boolean(p.cancelled),
	// Sagt, ob die Zeit echt gemessen, prognostiziert oder nur Fahrplan ist.
	grund: p.arrivalTimestampReason ?? p.departureTimestampReason ?? null,
});

const trAbschnitte = (itinerary) => itinerary.legs.filter((l) => l.tripId).map((l) => ({
	zug: l.displayName ?? l.routeShortName ?? null,
	tripId: l.tripId,
	von: l.from.name, vonId: l.from.stopId,
	nach: l.to.name, nachId: l.to.stopId,
	planAb: l.from.scheduledDeparture, ab: l.from.departure,
	planAn: l.to.scheduledArrival, an: l.to.arrival,
	ausfall: Boolean(l.cancelled),
	echtzeit: Boolean(l.realTime),
}));

export const transitousQuelle = {
	name: 'transitous',
	async verbindungen(von, nach, abfahrt, anzahl = 4) {
		const r = await transitous('plan', {
			fromPlace: von, toPlace: nach,
			time: new Date(abfahrt).toISOString(),
			transitModes: 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN',
			directModes: 'WALK',
			numItineraries: String(anzahl),
		});
		return {roh: r, verbindungen: (r.itineraries || []).map((i) => ({abschnitte: trAbschnitte(i)}))};
	},
	async zug(tripId) {
		const r = await transitous('trip', {tripId});
		const l = (r.legs || []).find((x) => x.tripId) || r.legs?.[0];
		const halte = l ? [l.from, ...(l.intermediateStops || []), l.to].map(trHalt) : [];
		return {roh: r, zug: l?.displayName ?? null, halte, ausfall: Boolean(l?.cancelled), echtzeit: Boolean(l?.realTime)};
	},
};

export const QUELLEN = {bahn, transitous: transitousQuelle};

// Strecke des Tests. Die Bahn kennt Bahnhöfe über ihre Nummer, Transitous über Koordinaten.
export const STRECKEN = {
	'muenchen-hamburg': {
		bahn: {von: '8000261', nach: '8002549'},
		transitous: {von: '48.1403,11.5583', nach: '53.5528,10.0067'},
	},
	'hamburg-goeppingen': {
		bahn: {von: '8002549', nach: '8000127'},
		transitous: {von: '53.5528,10.0067', nach: '48.7000,9.6520'},
	},
};
