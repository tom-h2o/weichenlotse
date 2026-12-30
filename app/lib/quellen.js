// Die Datenquellen hinter einer dünnen Schicht:
//   Transitous: "gib mir den Zug", "gib mir Verbindungen", "finde diesen Bahnhof"
//   OpenBoards: "gib mir die Tafel dieses Bahnhofs" (Prognose der Bahn)
// Fällt eine Quelle weg, wird nur diese Datei getauscht.

import {artAus, nameMitArt, STADT_MODES} from './verkehr.js';

// Transitous verlangt Name, Version und einen Kontakt in jeder Abfrage.
const KENNUNG_TRANSITOUS = 'weichenlotse/0.1 (+https://github.com/tom-h2o/weichenlotse)';
const KENNUNG_NEUTRAL = 'bahn-fahrtbeobachter (privates Hobbyprojekt)';
const TRANSITOUS = 'https://api.transitous.org/api';
const OPENBOARDS = 'https://apis.deutschebahn.com/db-api-marketplace/apis/open-boards/v1';
const ZEITLIMIT_MS = 20_000;
const FERN_ARTEN = new Set(['HIGHSPEED_RAIL', 'LONG_DISTANCE', 'NIGHT_RAIL']);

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

export const zugnummer = (name) => (name || '').match(/\d+/)?.[0] ?? null;
// Alle Zahlen eines Zugnamens: "MEX16 (19149)" trägt Linie und Zugnummer.
export const zugnummern = (name) => (name || '').match(/\d+/g) ?? [];
export const gleicherZug = (a, b) => zugnummern(a).some((n) => zugnummern(b).includes(n));

// Bundesweite Haltestellen-ID (DHID) aus einer Halt-ID von Transitous, etwa
// "…_de:08111:6115:1:1" → "de:08111:6115". Damit fragt OpenBoards denselben Bahnhof ab.
export function dhid(haltId) {
	const teile = String(haltId || '').replace(/^[^_]*_/, '').split(':');
	if (teile.length < 3 || !/^[a-z]{2}$/.test(teile[0])) return null;
	// Transitous hängt manchmal etwas an (Frankfurt Hbf: "de:06412:10_G"); die Bahn kennt ihn nicht.
	const nummer = teile[2].replace(/_.*$/, '');
	return nummer ? [teile[0], teile[1], nummer].join(':') : null;
}

const glatt = (name) => String(name || '').toLowerCase().replace(/hauptbahnhof/g, 'hbf').replace(/[^a-z0-9äöüß]/g, '');

// Namen, die fast jede Stadt hat: Die Auskunft nennt manche Bahnhöfe nur „Hauptbahnhof“ (Stuttgart).
const ALLERWELTSNAME = /^(hbf|bahnhof|bf|bhf|zob|busbahnhof)(tief|oben|unten)?$/;
const kreis = (id) => id.split(':').slice(0, 2).join(':');

// Zwei Angaben meinen denselben Bahnhof: gleiche DHID oder gleicher Name. Ein Bahnhof kann mehrere DHIDs haben
// (Leipzig Hbf), deshalb zählt der Name auch bei verschiedenen. Ein Allerweltsname zählt nur im selben Kreis.
export function gleicherHalt(a, b) {
	if (!a || !b) return false;
	const [da, db] = [dhid(a.id), dhid(b.id)];
	if (da && db && da === db) return true;
	if (!a.name || !b.name || glatt(a.name) !== glatt(b.name)) return false;
	return !(da && db && ALLERWELTSNAME.test(glatt(a.name))) || kreis(da) === kreis(db);
}

// ---------- Transitous ----------

// Wie oft die App Zugläufe und Tafeln abgefragt hat, seit die letzte Runde es in die Datenbank schrieb. Verbindungssuchen
// zählt die Runde selbst, denn davon hängt das Tageskontingent ab.
const abrufe = {laeufe: 0, tafeln: 0};
export function abrufeNehmen() {
	const n = {...abrufe};
	abrufe.laeufe = 0; abrufe.tafeln = 0;
	return n;
}

async function transitous(pfad, parameter, signal) {
	if (pfad === 'v5/trip') abrufe.laeufe += 1;
	const antwort = await fetch(`${TRANSITOUS}/${pfad}?${new URLSearchParams(parameter)}`, {headers: {'User-Agent': KENNUNG_TRANSITOUS}, signal});
	if (!antwort.ok) throw await fehlerAus(antwort);
	// Die Streckengeometrie macht jede Antwort riesig und wird nicht gebraucht.
	return JSON.parse(await antwort.text(), (schluessel, wert) => schluessel === 'legGeometry' ? undefined : wert);
}

export function echtzeitAmHalt(p) {
	const grund = p.departureTimestampReason ?? p.arrivalTimestampReason;
	if (!grund) return undefined;
	return !/NO_RT_DATA|SCHEDULED/.test(grund);
}

const halt = (p) => ({
	id: p.stopId ?? null,
	name: p.name ?? null,
	planAn: p.scheduledArrival ?? null,
	an: p.arrival ?? null,
	planAb: p.scheduledDeparture ?? null,
	ab: p.departure ?? null,
	gleis: p.track ?? null,
	ausfall: Boolean(p.cancelled),
	// Ohne Angabe gilt, was der Zug als Ganzes hat; NO_RT_DATA heißt: an diesem Halt nur Fahrplan.
	echtzeit: echtzeitAmHalt(p),
	ort: ortVon(p),
});

const ortVon = (p) => p.lat != null && p.lon != null ? `${p.lat},${p.lon}` : null;

// Name und Art einer Fahrt. Die Art steht nur an Bus, Straßenbahn und U-Bahn.
const nameUndArt = (l) => {
	const art = artAus(l?.mode);
	return {zug: nameMitArt(l?.displayName ?? l?.routeShortName ?? null, art), ...(art ? {art} : {})};
};

const abschnitt = (l) => ({
	...nameUndArt(l),
	tripId: l.tripId,
	fern: FERN_ARTEN.has(l.mode),
	von: l.from.name, vonId: l.from.stopId ?? null, vonOrt: ortVon(l.from),
	nach: l.to.name, nachId: l.to.stopId ?? null, nachOrt: ortVon(l.to),
	planAb: l.from.scheduledDeparture, ab: l.from.departure,
	planAn: l.to.scheduledArrival, an: l.to.arrival,
	ausfall: Boolean(l.cancelled),
	echtzeit: Boolean(l.realTime),
	richtung: l.headsign ?? null,
	// Alle Halte des Abschnitts für den Laufweg einer Alternative, ohne Koordinaten: Sie liegen in jeder gespeicherten Lage.
	halte: [l.from, ...(l.intermediateStops ?? []), l.to].map((p) => {
		const {ort, ...h} = halt(p);
		return h;
	}),
});

const ALLE_ZUEGE = 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN';
const NAHVERKEHR = 'REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN';

// Die Abfrage für v5/plan. ankunft: zeit ist die späteste Ankunft statt der frühesten Abfahrt. mitBus: auch Bus,
// Straßenbahn und U-Bahn (nur für die letzte Meile, meile.js); nurStadt: nur diese.
export function planParameter(von, nach, zeit, anzahl, {ankunft = false, nurNah = false, mitBus = false, nurStadt = false} = {}) {
	const zuege = nurNah ? NAHVERKEHR : ALLE_ZUEGE;
	return {
		fromPlace: von, toPlace: nach,
		time: new Date(zeit).toISOString(),
		transitModes: nurStadt ? STADT_MODES : mitBus ? `${zuege},${STADT_MODES}` : zuege,
		directModes: 'WALK',
		numItineraries: String(anzahl),
		...(ankunft ? {arriveBy: 'true'} : {}),
	};
}

// Die Fahrten einer Verbindung mit ihren Fußwegen: fussMin davor, fussDanachMin nach der letzten. Ein Weg vor einem Zug
// zählt nur, wenn er zu einem anderen Bahnhof führt: Den Weg zwischen zwei Gleisen nennt die App auch sonst nicht.
// start: der Halt, an dem man steht, wenn mit Koordinaten gesucht wurde. ziel: Hält die letzte Fahrt dort, gibt es
// danach keinen Weg mehr (dieselbe Haltestelle hat bei Transitous teils zwei IDs).
function mitFusswegen(legs, start, ziel) {
	const abschnitte = [];
	let fuss = 0, davor = start;
	for (const l of legs) {
		if (!l.tripId) { fuss += Math.round((l.duration ?? 0) / 60); continue; }
		const a = abschnitt(l);
		const anderswo = davor && !gleicherHalt(davor, {id: a.vonId, name: a.von});
		if (fuss > 0 && (a.art || anderswo)) a.fussMin = fuss;
		abschnitte.push(a);
		fuss = 0; davor = {id: a.nachId, name: a.nach};
	}
	if (fuss > 0 && abschnitte.length && !(ziel && gleicherHalt(davor, ziel))) abschnitte.at(-1).fussDanachMin = fuss;
	return abschnitte;
}

// von und nach: Koordinaten "lat,lon" oder eine Halt-ID von Transitous. Mit mitBus, nurStadt oder wege tragen die
// Abschnitte Fußwege; sonst fallen sie weg.
export async function verbindungen(von, nach, zeit, anzahl, signal, optionen = {}) {
	const roh = await transitous('v5/plan', planParameter(von, nach, zeit, anzahl, optionen), signal);
	const mitWegen = optionen.mitBus || optionen.nurStadt || optionen.wege;
	return (roh.itineraries || []).map((i) => ({abschnitte: mitWegen ? mitFusswegen(i.legs, optionen.start ?? null, optionen.ziel ?? null) : i.legs.filter((l) => l.tripId).map(abschnitt)}));
}

export async function zuglauf(tripId, signal) {
	const roh = await transitous('v5/trip', {tripId}, signal);
	const l = (roh.legs || []).find((x) => x.tripId) || roh.legs?.[0];
	const halte = l ? [l.from, ...(l.intermediateStops || []), l.to].map(halt) : [];
	return {...nameUndArt(l), fern: FERN_ARTEN.has(l?.mode), halte, ausfall: Boolean(l?.cancelled), echtzeit: Boolean(l?.realTime)};
}

// Ein Eintrag aus v5/stoptimes. Der Zugname trägt bei Regionalzügen die Zugnummer: "MEX16 (19185)";
// tripShortName ist "019185", bei Fernzügen "ICE 562".
export function abfahrtEintrag(s) {
	const nummer = zugnummern(s.tripShortName).at(-1);
	return {
		...nameUndArt(s),
		// Bei Bussen ist es eine interne Nummer, die niemand kennt.
		nummer: nummer && !artAus(s.mode) ? String(Number(nummer)) : null,
		tripId: s.tripId,
		richtung: s.headsign ?? s.tripTo?.name ?? null,
		ab: s.place.departure ?? null,
		planAb: s.place.scheduledDeparture ?? null,
		ausfall: Boolean(s.cancelled || s.tripCancelled),
		ort: ortVon(s.place),
	};
}

// So weit über „jetzt“ hinaus reicht die Abfrage der Abfahrten.
const ABFAHRTEN_BIS_MIN = 10;

// Die Zugabfahrten an einem Halt von ab (Zeitpunkt) bis jetzt + 10 min. Geprüft am 23.12.2026: time ist der Anfang
// der Liste, auch in der Vergangenheit; window (Sekunden) liefert alles darin, n nur die Mindestzahl. Liste und
// Fenster richten sich nach der Echtzeit. Die Liste kann über das Fenster hinausgehen.
// mitBus: auch Bus, Straßenbahn und U-Bahn.
export async function abfahrten(haltId, ab, signal, {mitBus = false} = {}) {
	const start = new Date(ab);
	const sekunden = Math.ceil((Date.now() + ABFAHRTEN_BIS_MIN * 60000 - start.getTime()) / 1000);
	const roh = await transitous('v5/stoptimes', {
		stopId: haltId, time: start.toISOString(), window: String(Math.max(sekunden, 60)), n: '1', mode: mitBus ? `${ALLE_ZUEGE},${STADT_MODES}` : ALLE_ZUEGE,
	}, signal);
	return (roh.stopTimes || []).map(abfahrtEintrag);
}

// Sucht zu einem Bahnhofsnamen aus dem geteilten Text den Halt bei Transitous.
export async function haltSuchen(name, signal) {
	const roh = await transitous('v1/geocode', {text: name, type: 'STOP'}, signal);
	const halte = roh.filter((t) => t.type === 'STOP');
	const bahn = halte.filter((t) => (t.modes || []).some((m) => /RAIL|SUBURBAN/.test(m)));
	const t = bahn.find((x) => glatt(x.name) === glatt(name)) ?? halte.find((x) => glatt(x.name) === glatt(name)) ?? bahn[0] ?? halte[0];
	// land: Bei internationalen Tickets fällt die Zugbindung später (zugbindungAb in ticket.js).
	return t ? {id: t.id, name: t.name, ort: `${t.lat},${t.lon}`, ...(t.country ? {land: t.country} : {})} : null;
}

// Vorschläge beim Tippen eines Bahnhofs oder einer Haltestelle: bis zu sechs Treffer, Bahnhöfe mit Zügen zuerst, Halte
// ohne Fahrten zuletzt, davor aber, was zum Getippten passt. Dieselbe Haltestelle steht nur einmal da, unter der ID, unter
// der Transitous fährt (de-DELFI): Mit einer anderen als Ziel endete jede Verbindung mit einem Fußweg dorthin.
export async function halteSuchen(text, signal) {
	const roh = await transitous('v1/geocode', {text, type: 'STOP'}, signal);
	const rang = (t) => (t.modes || []).some((m) => /RAIL|SUBURBAN/.test(m)) ? 0 : t.modes && !t.modes.length ? 2 : 1;
	const delfi = (t) => /^de-DELFI_/.test(t.id ?? '');
	const besser = (a, b) => rang(a) - rang(b) || Number(delfi(b)) - Number(delfi(a));
	const einmal = new Map();
	for (const t of roh.filter((x) => x.type === 'STOP')) {
		const schluessel = dhid(t.id) ?? t.id;
		const da = einmal.get(schluessel);
		if (!da || besser(t, da) < 0) einmal.set(schluessel, t);
	}
	// Zuerst, was jedes getippte Wort im Namen oder in der Stadt trägt: Sonst stünden ähnlich klingende Bahnhöfe vor der
	// Haltestelle („Mundsburg“).
	const worte = text.split(/[\s,]+/).map(glatt).filter(Boolean);
	// Ein Bahnhof heißt oft nur wie die Stadt oder „Hbf“: „Göppingen Bahnhof“ und „Stuttgart Haupt“ meinen ihn auch.
	const passt = (t) => { const ganz = glatt(`${t.name} ${stadtVon(t) ?? ''}`) + (rang(t) ? '' : ' hbf bahnhof bf bhf haupt'); return worte.every((w) => ganz.includes(w)) ? 0 : 1; };
	return [...einmal.values()].sort((a, b) => passt(a) - passt(b) || rang(a) - rang(b)).slice(0, 6)
		.map((t) => ({id: t.id, name: t.name, ort: `${t.lat},${t.lon}`, ...ortschaft(t, rang(t) > 0)}));
}

// „Marktplatz“ gibt es in vielen Städten: An einer Haltestelle steht die Stadt dabei, wenn der Name sie nicht nennt.
const stadtVon = (t) => (t.areas || []).find((a) => a.default)?.name ?? null;
function ortschaft(t, haltestelle) {
	const stadt = haltestelle && stadtVon(t);
	return stadt && !glatt(t.name).includes(glatt(stadt)) ? {stadt} : {};
}

// ---------- OpenBoards ----------

export const hatBahnZugang = () => Boolean(process.env.DB_CLIENT_ID && process.env.DB_API_KEY);

export const tafelEintrag = (a) => ({
	zug: `${a.transport?.category ?? ''} ${a.transport?.journeyNumber ?? ''}`.trim(),
	nummer: a.transport?.journeyNumber != null ? String(a.transport.journeyNumber) : null,
	plan: a.timeSchedule ?? null,
	zeit: a.time ?? null,
	gleisPlan: a.platformSchedule?.name ?? null,
	gleis: a.platform?.name ?? null,
	// SCHEDULE: nur Fahrplan, PREVIEW: Prognose (gesehen am 19.12.2026).
	zeitArt: a.timeType ?? null,
	// Geprüft am 19.12.2026 (RE8 19087, Würzburg, Halt entfällt): "cancelled": true.
	ausfall: Boolean(a.cancelled ?? a.canceled ?? false) || /CANCEL/i.test(a.journeyInfo?.type ?? ''),
});

// Die Tafel eines Bahnhofs für die 30 Minuten ab einem Zeitpunkt. art: 'arrivals' oder 'departures'.
// mitRoh: jeder Eintrag behält die Antwort der Bahn unter roh, zum Prüfen ihrer Feldnamen.
export async function tafel(art, bahnhofDhid, ab, signal, {mitRoh = false} = {}) {
	abrufe.tafeln += 1;
	const antwort = await fetch(`${OPENBOARDS}/${art}`, {
		method: 'POST',
		headers: {
			'DB-Client-Id': process.env.DB_CLIENT_ID,
			'DB-Api-Key': process.env.DB_API_KEY,
			'Content-Type': 'application/json',
			'accept': 'application/json',
			'User-Agent': KENNUNG_NEUTRAL,
		},
		body: JSON.stringify({
			stopPlaceOrStation: {dhids: [bahnhofDhid]},
			timeWindow: {timeStart: new Date(ab).toISOString()},
			maxViaStops: 0,
			maxEntriesPerTransportType: 50,
			languages: ['deu'],
		}),
		signal,
	});
	if (!antwort.ok) throw await fehlerAus(antwort);
	const roh = await antwort.json();
	return (roh[art] || []).map((a) => mitRoh ? {...tafelEintrag(a), roh: a} : tafelEintrag(a));
}
