// Eine ganze Runde mit nachgestellten Quellen: Transitous und die Tafeln der Bahn, Datenbank im Arbeitsspeicher.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
process.env.DB_CLIENT_ID = 'test';
process.env.DB_API_KEY = 'test';
const {test} = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const s = await import('../lib/speicher.js');
const {runde, weiterverfolgen, gebuchtAntworten, TAGESBUDGET} = await import('../lib/runde.js');
const {gebuchtAnkunft, SUCHEN_HOECHSTENS, fuerDichBeendet} = await import('../lib/gebucht.js');
const {frageSchluessel} = await import('../lib/rueckfrage.js');
console.log = () => {};

const HAMBURG = {id: 'de-DELFI_de:02000:10950', name: 'Hamburg Hbf'};
const KOELN = {id: 'de-DELFI_de:05315:11201', name: 'Köln Hbf'};
const BONN = {id: 'de-DELFI_de:05314:61101', name: 'Bonn Hbf'};
const plus = (iso, min) => new Date(Date.parse(iso) + min * 60000).toISOString();
const antwort = (daten) => new Response(JSON.stringify(daten), {status: 200});

// tafeln: {DHID: [{nummer, plan, zeit}]}. Wie bei der Bahn: Einträge der 30 Minuten ab timeStart, nach tatsächlicher Zeit.
function quellen(tafeln) {
	globalThis.fetch = async (url, optionen) => {
		if (String(url).includes('/v5/trip')) {
			const halt = (h, an, ab) => ({stopId: h.id, name: h.name, scheduledArrival: an, arrival: an, scheduledDeparture: ab, departure: ab});
			return antwort({legs: [{tripId: 't921', displayName: 'ICE 921', mode: 'HIGHSPEED_RAIL', realTime: true,
				from: halt(HAMBURG, null, '2026-12-21T21:46:00Z'), intermediateStops: [halt(KOELN, '2026-12-22T02:02:00Z', '2026-12-22T02:49:00Z')],
				to: halt(BONN, '2026-12-22T03:11:00Z', null)}]});
		}
		if (String(url).includes('/v5/plan')) return antwort({itineraries: []});
		const art = String(url).split('/').at(-1);
		const {stopPlaceOrStation, timeWindow} = JSON.parse(optionen.body);
		const start = Date.parse(timeWindow.timeStart);
		const liste = (tafeln[`${art} ${stopPlaceOrStation.dhids[0]}`] ?? []).filter((e) => Date.parse(e.zeit) >= start && Date.parse(e.zeit) < start + 30 * 60000);
		return antwort({[art]: liste.map((e) => ({transport: {category: 'ICE', journeyNumber: e.nummer}, timeSchedule: e.plan, time: e.zeit, timeType: 'PREVIEW'}))});
	};
}
// Andere Züge alle 10 Minuten: Eine leere Tafel hieße für die Runde, dass dort nichts los ist.
const andere = (ab) => Array.from({length: 30}, (_, k) => ({nummer: 1000 + k, plan: plus(ab, k * 10 - 60), zeit: plus(ab, k * 10 - 60)}));
const PLAN_AB = '2026-12-21T21:46:00Z', PLAN_AN = '2026-12-22T03:11:00Z';
const ice = (plan, min) => ({nummer: 921, plan, zeit: plus(plan, min)});
const abfahrt = (min) => ({'departures de:02000:10950': [ice(PLAN_AB, min), ...andere(PLAN_AB)]});
const ankunft = (min) => ({'arrivals de:05314:61101': [...(min == null ? [] : [ice(PLAN_AN, min)]), ...andere(PLAN_AN)]});

async function rechne(tafeln) {
	quellen(tafeln);
	const abschnitt = {zug: 'ICE 921', fern: true, aufTicket: true, tripId: 't921', von: HAMBURG, nach: BONN, planAb: '2026-12-21T21:46:00Z', planAn: '2026-12-22T03:11:00Z'};
	const id = await s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: HAMBURG.name, ziel: BONN.name, abfahrt: abschnitt.planAb, ankunft: abschnitt.planAn,
		daten: {abschnitte: [abschnitt], startHalt: HAMBURG, zielHalt: BONN, ticket: {art: 'sparpreis', ziel: null, planAn: abschnitt.planAn}, planUrsprung: [abschnitt]}});
	return (await runde(await s.reiseLaden(id), {jetzt: Date.parse('2026-12-21T21:51:00Z')})).lage;
}

// ICE 921, 21.12.2026: Hamburg +20, in Köln lange Standzeit, Bonn wieder pünktlich.
test('Zug holt die Verspätung auf: Der Ausstieg wird auf der Tafel gefunden und gilt nicht als fehlend', async () => {
	const lage = await rechne({...abfahrt(20), ...ankunft(0)});
	assert.equal(lage.plan[0].haltFehlt, false);
	assert.equal(lage.plan[0].quelleAn, 'db');
	assert.equal(lage.ankunft.abweichungMin, 0);
	assert.equal(lage.ticket.zustand, 'gilt');
});

test('Zug holt eine große Verspätung ganz oder teilweise auf: auch dann gefunden', async () => {
	for (const an of [0, 25, 45, 70]) {
		const lage = await rechne({...abfahrt(75), ...ankunft(an)});
		assert.equal(lage.plan[0].haltFehlt, false, `+${an}`);
		assert.equal(lage.ankunft.abweichungMin, an);
	}
});

test('Verspätung bleibt oder wächst: weiter gefunden', async () => {
	for (const an of [20, 60, 100]) {
		const lage = await rechne({...abfahrt(20), ...ankunft(an)});
		assert.equal(lage.ankunft.abweichungMin, an);
	}
});

test('Zug steht wirklich nicht auf der Tafel: Halt fehlt', async () => {
	const lage = await rechne({...abfahrt(20), ...ankunft(null)});
	assert.equal(lage.plan[0].haltFehlt, true);
});

test('Nachts steht nach dem aufgeholten Zug nichts mehr auf der Tafel: trotzdem gefunden', async () => {
	const lage = await rechne({...abfahrt(20), 'arrivals de:05314:61101': [ice(PLAN_AN, 0)]});
	assert.equal(lage.plan[0].quelleAn, 'db');
});

// ---------- Die gebuchte Fahrt in der Runde (gebucht.js) ----------

// Gebucht: ICE 1 Hamburg → Köln (10:00–11:00), Umstieg 10 min, RE 2 Köln → Bonn (11:10–12:00).
// Gewechselt in Hamburg auf ICE 7 Hamburg → Bonn (10:05–11:50).
const T = (h, m) => new Date(Date.UTC(2026, 11, 22, h, m)).toISOString();
const G1 = {zug: 'ICE 1', fern: true, aufTicket: true, tripId: 'g1', von: HAMBURG, nach: KOELN, planAb: T(10, 0), planAn: T(11, 0)};
const G2 = {zug: 'RE 2', fern: false, aufTicket: true, tripId: 'g2', von: KOELN, nach: BONN, planAb: T(11, 10), planAn: T(12, 0)};
const X7 = {zug: 'ICE 7', fern: true, tripId: 'x7', von: HAMBURG, nach: BONN, planAb: T(10, 5), planAn: T(11, 50), gewaehlt: true};

// Ein Zug bei Transitous (v5/trip und v5/plan), mit Echtzeit. ab/an: Verspätung in Minuten.
const H = (h, plan, zeit, an) => ({stopId: h.id, name: h.name,
	...(an ? {scheduledArrival: plan, arrival: zeit} : {scheduledDeparture: plan, departure: zeit})});
const leg = (tripId, zug, von, nach, planAb, planAn, {ab = 0, an = 0, cancelled = false} = {}) => ({
	tripId, displayName: zug, mode: 'REGIONAL_RAIL', realTime: true, cancelled,
	from: H(von, planAb, plus(planAb, ab), false), intermediateStops: [], to: H(nach, planAn, plus(planAn, an), true),
});
const RE4 = [{legs: [leg('w4', 'RE 4', KOELN, BONN, T(11, 40), T(12, 30))]}];

// Transitous nachgestellt: laeufe {tripId: leg} (fehlt einer, antwortet die Quelle mit 500), plan {Halt-ID: Verbindungen
// oder eine Funktion (Ziel-ID), die sie je Anfrage liefert; null: 500}. Die Tafeln der Bahn sind leer. Zählt die Anfragen.
function netz(laeufe, plan = {}) {
	const anfragen = {trip: [], plan: [], ziele: []};
	globalThis.fetch = async (url) => {
		const u = new URL(String(url));
		if (u.pathname.endsWith('/v5/trip')) {
			const id = u.searchParams.get('tripId');
			anfragen.trip.push(id);
			// 404: Transitous kennt die Fahrt nicht mehr (neuer Fahrplanstand, andere Fahrt-ID).
			if (laeufe[id] === 404) return new Response(JSON.stringify({error: `trip not found: tripId=${id}`}), {status: 404});
			return laeufe[id] ? antwort({legs: [laeufe[id]]}) : new Response('weg', {status: 500});
		}
		if (u.pathname.endsWith('/v5/plan')) {
			const von = u.searchParams.get('fromPlace'), nach = u.searchParams.get('toPlace');
			anfragen.plan.push({von, zeit: u.searchParams.get('time')});
			anfragen.ziele.push(nach);
			const p = typeof plan[von] === 'function' ? plan[von](nach) : plan[von];
			return p === null ? new Response('weg', {status: 500}) : antwort({itineraries: p ?? []});
		}
		const art = String(url).split('/').at(-1);
		return antwort({[art]: []});
	};
	return {...anfragen, ab: (halt) => anfragen.plan.filter((a) => a.von === halt.id)};
}
const laeufeWechsel = (mehr = {}) => ({
	g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0), {an: 30}),
	g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0)),
	x7: leg('x7', 'ICE 7', HAMBURG, BONN, T(10, 5), T(11, 50)),
	...mehr,
});

async function reiseMit(abschnitte, zustand = null) {
	const id = await s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: HAMBURG.name, ziel: BONN.name, abfahrt: G1.planAb, ankunft: G2.planAn,
		daten: {abschnitte, startHalt: HAMBURG, zielHalt: BONN, ticket: {art: 'sparpreis', ziel: null, planAn: G2.planAn}, planUrsprung: [G1, G2]}});
	if (zustand) await s.reiseAendern(id, {zustand});
	return id;
}
// Wie der Takt (Zeitgeber): nur er sucht an der Bruchstelle der gebuchten Fahrt. vonHand: eine Runde, die die Person
// auslöst (Seite, Korrektur, Antwort, Auffrischen).
const rundeUm = async (id, jetzt) => runde(await s.reiseLaden(id), {jetzt: Date.parse(jetzt), gebuchtSuchen: true});
const vonHand = async (id, jetzt) => runde(await s.reiseLaden(id), {jetzt: Date.parse(jetzt)});
const eintrag = async (id) => (await s.reiseLaden(id)).zustand.gebuchtFahrt;

test('ohne Wechsel: Runde legt zustand.gebuchtFahrt an, keine Suche', async () => {
	const netzwerk = netz({g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0)), g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0))});
	const id = await reiseMit([G1, G2]);
	await rundeUm(id, T(11, 20));
	const e = await eintrag(id);
	assert.deepEqual(e.zuege.map((z) => z.zug), ['ICE 1', 'RE 2']);
	assert.equal(e.abweichung, -1);
	assert.equal(e.bruch, null);
	assert.equal(e.suchen, 0);
	assert.equal(e.weiter, null);
	assert.equal(netzwerk.ab(KOELN).length, 0);
	// Angekommen und alles fest: Die Reise endet, der Eintrag ist abgeschlossen. Gesucht wurde nichts.
	const r = await rundeUm(id, T(12, 10));
	assert.equal(r.beendet, true);
	assert.equal((await eintrag(id)).fertig, true);
	assert.equal((await s.reiseLaden(id)).status, 'beendet');
	assert.equal((await eintrag(id)).suchen, 0);
});

test('feste Bruchstelle nach Wechsel: genau eine Suche (zählt aufs Budget), weiter gesetzt', async () => {
	const netzwerk = netz({...laeufeWechsel(), w4: RE4[0].legs[0]}, {[KOELN.id]: RE4});
	const id = await reiseMit([X7]);
	const vorher = await s.suchenHeute();
	const r = await rundeUm(id, T(11, 35));
	let e = await eintrag(id);
	assert.deepEqual(e.bruch, {index: 1, art: 'umstieg', bahnhof: {id: KOELN.id, name: KOELN.name}, ab: T(11, 30), offen: false});
	assert.deepEqual(netzwerk.ab(KOELN), [{von: KOELN.id, zeit: T(11, 30)}]);
	assert.equal(await s.suchenHeute() - vorher, netzwerk.plan.length);
	assert.equal(r.lage.quellen.gebuchtSuche.ok, true);
	assert.equal(e.suchen, 1);
	assert.deepEqual(e.weiter.abschnitte.map((a) => a.zug), ['RE 4']);
	assert.equal(e.weiter.ankunft, T(12, 30));
	assert.equal(gebuchtAnkunft(e).offen, true);
	// Die Suchen ab den kommenden Halten bleiben davon unberührt.
	assert.equal(Object.values((await s.reiseLaden(id)).zustand.suchen).some((x) => x.halt.id === KOELN.id), false);

	// Nächste Runde: keine weitere Suche; der Zuglauf des Weiterkommens wird geholt, seine Abfahrt steht fest.
	const zuege = netzwerk.trip.length;
	await rundeUm(id, T(11, 45));
	e = await eintrag(id);
	assert.equal(netzwerk.ab(KOELN).length, 1);
	assert.equal(e.suchen, 1);
	assert.equal(netzwerk.trip.slice(zuege).filter((t) => t === 'w4').length, 1);
	assert.equal(e.weiter.abschnitte[0].abFest, true);
});

test('Suche scheitert: nächste Runde versucht einmal erneut, danach keine weitere', async () => {
	const netzwerk = netz(laeufeWechsel(), {[KOELN.id]: null});
	const id = await reiseMit([X7]);
	const vorher = await s.suchenHeute();
	await rundeUm(id, T(11, 35));
	assert.equal((await eintrag(id)).suchen, 1);
	assert.equal((await eintrag(id)).weiter, null);
	assert.equal(gebuchtAnkunft(await eintrag(id)).offen, true);
	await rundeUm(id, T(11, 40));
	await rundeUm(id, T(11, 45));
	assert.equal(netzwerk.ab(KOELN).length, SUCHEN_HOECHSTENS);
	assert.equal(await s.suchenHeute() - vorher, netzwerk.plan.length);
	const e = await eintrag(id);
	assert.equal(e.suchen, 2);
	assert.equal(gebuchtAnkunft(e).unbestimmt, true);

	// Antwortet die Quelle beim zweiten Mal, gilt dieses Ergebnis.
	let n = 0;
	const zweites = netz({...laeufeWechsel()}, {[KOELN.id]: () => (n++ ? RE4 : null)});
	const id2 = await reiseMit([X7]);
	await rundeUm(id2, T(11, 35));
	await rundeUm(id2, T(11, 40));
	assert.equal(zweites.ab(KOELN).length, 2);
	assert.equal((await eintrag(id2)).weiter.ankunft, T(12, 30));
});

test('Suche findet nichts Brauchbares: keine weitere Suche, Ankunft unbestimmt', async () => {
	// Die einzige Verbindung fährt vor der Ankunft des ICE 1 in Köln.
	const frueh = [{legs: [leg('w3', 'RE 3', KOELN, BONN, T(11, 20), T(12, 10))]}];
	const netzwerk = netz(laeufeWechsel(), {[KOELN.id]: frueh});
	const id = await reiseMit([X7]);
	await rundeUm(id, T(11, 35));
	await rundeUm(id, T(11, 40));
	const e = await eintrag(id);
	assert.equal(netzwerk.ab(KOELN).length, 1);
	assert.equal(e.ohneSuche, true);
	assert.equal(gebuchtAnkunft(e).unbestimmt, true);
});

test('Budget aufgebraucht: keine Suche, Ankunft unbestimmt', async () => {
	const netzwerk = netz(laeufeWechsel(), {[KOELN.id]: RE4});
	const id = await reiseMit([X7]);
	const vorher = await s.suchenHeute();
	await s.suchenHeuteSetzen(TAGESBUDGET);
	try {
		await rundeUm(id, T(11, 35));
	} finally {
		await s.suchenHeuteSetzen(vorher);
	}
	const e = await eintrag(id);
	assert.equal(netzwerk.ab(KOELN).length, 0);
	assert.equal(e.suchen, 0);
	assert.equal(e.ohneSuche, true);
	assert.equal(gebuchtAnkunft(e).unbestimmt, true);
});

test('Ausfall: keine Suche, bevor die Ankunft des Zugs davor feststeht', async () => {
	const laeufe = laeufeWechsel({g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0), {cancelled: true})});
	const netzwerk = netz(laeufe, {[KOELN.id]: RE4});
	const id = await reiseMit([X7]);
	await rundeUm(id, T(11, 20));
	assert.equal((await eintrag(id)).bruch.offen, true);
	// Der Zuglauf des ICE 1 fehlt: Seine Ankunft um 11:30 war nur angekündigt. Die Bruchstelle ist fest, gesucht wird nicht.
	const g1 = laeufe.g1;
	delete laeufe.g1;
	await rundeUm(id, T(11, 35));
	let e = await eintrag(id);
	assert.equal(e.bruch.offen, false);
	assert.equal(e.zuege[0].fest, false);
	assert.equal(netzwerk.ab(KOELN).length, 0);
	assert.equal(e.suchen, 0);
	// Jetzt bestätigt: gesucht ab Köln zur Ankunft des ICE 1.
	laeufe.g1 = g1;
	await rundeUm(id, T(11, 40));
	e = await eintrag(id);
	assert.deepEqual(netzwerk.ab(KOELN), [{von: KOELN.id, zeit: T(11, 30)}]);
	assert.equal(e.weiter.ankunft, T(12, 30));
});

test('Weiterkommen für eine andere Stelle gilt nicht: verworfen, gesucht wird nur im Rahmen', async () => {
	const alt = {fuer: {index: 1, halt: KOELN.id, ab: T(11, 0)}, abschnitte: [], umstiege: [], ankunft: T(12, 10), unbestimmt: false, angekommen: false};
	const netzwerk = netz(laeufeWechsel(), {[KOELN.id]: RE4});
	const id = await reiseMit([X7], {gebuchtFahrt: {weiter: alt, suchen: 1}});
	await rundeUm(id, T(11, 35));
	let e = await eintrag(id);
	assert.equal(netzwerk.ab(KOELN).length, 1);
	assert.equal(e.suchen, 2);
	assert.deepEqual(e.weiter.fuer, {index: 1, halt: KOELN.id, ab: T(11, 30), ziel: {id: BONN.id, name: BONN.name}});
	// Keine Suche mehr übrig: Das alte Weiterkommen fällt weg, die Ankunft ist unbestimmt.
	const id2 = await reiseMit([X7], {gebuchtFahrt: {weiter: alt, suchen: 2}});
	await rundeUm(id2, T(11, 35));
	e = await eintrag(id2);
	assert.equal(netzwerk.ab(KOELN).length, 1);
	assert.equal(e.weiter, null);
	assert.equal(gebuchtAnkunft(e).unbestimmt, true);
});

test('Reise bleibt offen, bis gebuchtFahrt.fertig; endet spätestens bei schluss', async () => {
	const laeufe = {...laeufeWechsel(), w4: leg('w4', 'RE 4', KOELN, BONN, T(11, 40), T(12, 30))};
	netz(laeufe, {[KOELN.id]: RE4});
	const id = await reiseMit([X7]);
	// Mit ICE 7 um 11:50 angekommen, das Weiterkommen der gebuchten Fahrt kommt erst um 12:30. Für die Person ist die
	// Reise zu Ende (Startseite, Weiterleitung zum Rückblick), im Hintergrund läuft sie weiter.
	let r = await rundeUm(id, T(12, 0));
	assert.equal(r.beendet, true);
	let reise = await s.reiseLaden(id);
	assert.notEqual(reise.status, 'beendet');
	assert.equal(reise.zustand.eigeneReiseFertig, true);
	assert.equal(fuerDichBeendet(reise), true);
	assert.equal(reise.zustand.ankunft, T(11, 50));
	assert.equal((await eintrag(id)).fertig, false);
	const lagen = (await s.letzteLagen(id, 10)).length;
	r = await rundeUm(id, T(12, 40));
	assert.equal(r.beendet, true);
	reise = await s.reiseLaden(id);
	assert.equal(reise.status, 'beendet');
	assert.equal(fuerDichBeendet(reise), true);
	// Die Runde im Hintergrund speichert keine Lage mehr: Der Rückblick zeigt, was die Person gesehen hat.
	assert.equal((await s.letzteLagen(id, 10)).length, lagen);
	assert.equal((await eintrag(id)).fertig, true);
	assert.equal(gebuchtAnkunft(await eintrag(id)).zeit, T(12, 30));

	// Das Weiterkommen fährt erst am Abend: Bei schluss (8 Stunden nach 12:00) endet die Reise trotzdem, mit dem Bekannten.
	const abend = [{legs: [leg('w9', 'RE 9', KOELN, BONN, T(21, 0), T(22, 0))]}];
	netz({...laeufeWechsel(), w9: abend[0].legs[0]}, {[KOELN.id]: abend});
	const id2 = await reiseMit([X7]);
	await rundeUm(id2, T(12, 0));
	await rundeUm(id2, T(19, 50));
	assert.notEqual((await s.reiseLaden(id2)).status, 'beendet');
	await rundeUm(id2, T(20, 30));
	assert.equal((await s.reiseLaden(id2)).status, 'beendet');
	const e = await eintrag(id2);
	assert.equal(e.fertig, true);
	assert.deepEqual(gebuchtAnkunft(e), {zeit: T(22, 0), quelle: 'transitous', unbestimmt: false, offen: false, eigenerWeg: false});
});

const TROISDORF = {id: 'de-DELFI_de:05382:58000', name: 'Troisdorf'};
const SIEGBURG = {id: 'de-DELFI_de:05382:58800', name: 'Siegburg/Bonn'};

test('Ausfall unterwegs: keine Suche, bevor der Ausfall dort feststeht', async () => {
	// RE 2 fährt, endet aber in Troisdorf (11:40) statt in Bonn. ICE 1 ist pünktlich.
	const re2 = leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0));
	const g2 = {...re2, intermediateStops: [{stopId: TROISDORF.id, name: TROISDORF.name, scheduledArrival: T(11, 40), arrival: T(11, 40), scheduledDeparture: T(11, 41), departure: T(11, 41)}],
		to: {...re2.to, cancelled: true}};
	const laeufe = laeufeWechsel({g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0)), g2});
	const netzwerk = netz(laeufe, {[TROISDORF.id]: [{legs: [leg('w5', 'S 19', TROISDORF, BONN, T(11, 50), T(12, 5))]}]});
	const id = await reiseMit([X7]);
	await rundeUm(id, T(11, 30));
	assert.equal((await eintrag(id)).bruch.offen, true);
	// Der Zuglauf des RE 2 fehlt: Sein Ende in Troisdorf war nur angekündigt. Der ICE 1 davor steht fest, gesucht wird nicht.
	delete laeufe.g2;
	await rundeUm(id, T(11, 45));
	let e = await eintrag(id);
	assert.deepEqual([e.bruch.art, e.bruch.offen, e.zuege[0].fest, e.zuege[1].fest], ['ausfall', false, true, false]);
	assert.equal(netzwerk.ab(TROISDORF).length, 0);
	laeufe.g2 = g2;
	await rundeUm(id, T(11, 50));
	e = await eintrag(id);
	assert.deepEqual(netzwerk.ab(TROISDORF), [{von: TROISDORF.id, zeit: T(11, 40)}]);
	assert.equal(e.weiter.ankunft, T(12, 5));
});

test('Anderes Ziel (Anhängen): Das Weiterkommen zum alten Ziel fällt weg, gesucht wird zum neuen', async () => {
	const RE4S = [{legs: [leg('w4', 'RE 4', KOELN, BONN, T(11, 40), T(12, 30)), leg('s12', 'S 12', BONN, SIEGBURG, T(12, 40), T(12, 55))]}];
	const netzwerk = netz(laeufeWechsel(), {[KOELN.id]: (nach) => (nach === SIEGBURG.id ? RE4S : RE4)});
	const id = await reiseMit([X7]);
	await rundeUm(id, T(11, 35));
	assert.equal((await eintrag(id)).weiter.ankunft, T(12, 30));
	const reise = await s.reiseLaden(id);
	const S12 = {zug: 'S 12', tripId: 'a12', von: BONN, nach: SIEGBURG, planAb: T(12, 10), planAn: T(12, 25), angehaengt: true};
	await s.reiseAendern(id, {daten: {abschnitte: [X7, S12], startHalt: HAMBURG, zielHalt: SIEGBURG, ticket: reise.ticket, planUrsprung: reise.planUrsprung}});
	await rundeUm(id, T(11, 40));
	const e = await eintrag(id);
	assert.deepEqual(netzwerk.ziele.filter((_, i) => netzwerk.plan[i].von === KOELN.id), [BONN.id, SIEGBURG.id]);
	assert.equal(e.suchen, 2);
	assert.equal(e.weiter.ankunft, T(12, 55));
});

test('Verwaiste Reise beenden: Der Eintrag der gebuchten Fahrt gilt dann als abgeschlossen', async () => {
	const mit = await reiseMit([X7], {ankunft: T(11, 50), gebuchtFahrt: {zuege: [], fertig: false, suchen: 1}});
	const ohne = await reiseMit([X7], {ankunft: T(11, 50)});
	for (const id of [mit, ohne]) await s.reiseAendern(id, {status: 'bereit'});
	const spaeter = new Date(T(21, 0));
	const verwaist = (await s.verwaisteReisen(spaeter)).filter((r) => [mit, ohne].includes(r.id));
	assert.equal(verwaist.length, 2);
	// Eine andere Fassung (die Reise wurde inzwischen geändert): nichts geschieht.
	assert.equal(await s.reiseBeenden(mit, verwaist[0].fassung + 99), null);
	for (const r of verwaist) assert.notEqual(await s.reiseBeenden(r.id, r.fassung), null);
	const a = await s.reiseLaden(mit), b = await s.reiseLaden(ohne);
	assert.equal(a.status, 'beendet');
	assert.deepEqual(a.zustand, {ankunft: T(11, 50), gebuchtFahrt: {zuege: [], fertig: true, suchen: 1}});
	assert.equal(b.status, 'beendet');
	assert.deepEqual(b.zustand, {ankunft: T(11, 50)});
});

test('Reise für die Person zu Ende: keine Meldungen, keine Vermerke, keine Lage mehr', async () => {
	// ICE 1 fällt aus: Das wäre eine Meldung.
	netz({g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0), {cancelled: true}), g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0))});
	const laufend = await reiseMit([G1, G2]);
	const fertig = await reiseMit([G1, G2], {eigeneReiseFertig: true});
	await rundeUm(laufend, T(10, 30));
	const r = await rundeUm(fertig, T(10, 30));
	const arten = async (id) => (await s.protokollVon(id)).map((v) => v.art);
	assert.equal((await arten(laufend)).includes('gemeldet'), true);
	assert.equal((await s.letzteLagen(laufend, 1)).length, 1);
	assert.deepEqual(await arten(fertig), []);
	assert.equal((await s.letzteLagen(fertig, 1)).length, 0);
	assert.equal(r.beendet, true);
});

test('„Anderer Zug“: Die Antwort „nein“ zählt für die gebuchte Fahrt als „anders“, die Daten entscheiden', async () => {
	netz({g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0)), g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0))});
	const k = frageSchluessel('RE 2', T(11, 10));
	const nein = await reiseMit([G1, G2]);
	await s.antwortSetzen(nein, k, 'nein');
	await s.vermerken(nein, 'antwort', {schluessel: k, zug: 'RE 2', antwort: 'nein'});
	await rundeUm(nein, T(11, 20));
	assert.equal((await eintrag(nein)).bruch?.art, 'umstieg');
	const anders = await reiseMit([G1, G2]);
	await s.antwortSetzen(anders, k, 'nein');
	await s.vermerken(anders, 'antwort', {schluessel: k, zug: 'RE 2', antwort: 'nein', anders: true});
	await rundeUm(anders, T(11, 20));
	assert.equal((await eintrag(anders)).bruch, null);
});

test('gebuchtAntworten: der letzte Vermerk je Frage entscheidet, nur „nein“ wird zu „anders“', () => {
	const v = (schluessel, mehr = {}) => ({art: 'antwort', daten: {schluessel, antwort: 'nein', ...mehr}});
	const protokoll = [v('a', {anders: true}), v('a'), v('b'), v('b', {anders: true}), {art: 'gemeldet', daten: null}, v('c', {anders: true})];
	assert.deepEqual(gebuchtAntworten({a: 'nein', b: 'nein', c: 'ja', d: 'nein'}, protokoll), {a: 'nein', b: 'anders', c: 'ja', d: 'nein'});
	assert.deepEqual(gebuchtAntworten(undefined, protokoll), {});
});

test('weiterverfolgen legt keinen Eintrag „bisheriger Plan“ mehr an', () => {
	const option = (id, halt, tripId) => ({id, ausstieg: halt, abschnitte: [{zug: 'RE 9', tripId}], ankunft: T(12, 20)});
	const reise = {abschnitte: [G1, G2], zielHalt: BONN, zustand: {verfolgt: [{name: 'ab Hannover Hbf', tripId: 'h1'}]}};
	const lage = {aktuell: 0, ankunft: {erwartet: T(12, 5)}, alternativen: [option('o1', KOELN, 'k1'), option('o2', HAMBURG, 'k2')]};
	const v = weiterverfolgen(reise, lage, 'o1');
	assert.deepEqual(v.map((e) => e.name), ['ab Hannover Hbf', 'ab Hamburg Hbf']);
	assert.equal(v.some((e) => e.name === 'bisheriger Plan'), false);
	assert.deepEqual(v[1], {name: 'ab Hamburg Hbf', zuege: ['RE 9'], tripId: 'k2', ziel: BONN, ankunft: T(12, 20), beiWahl: T(12, 20), angekommen: false});
});

test('Nur der Takt sucht an der Bruchstelle: eine Runde von Hand führt die gebuchte Fahrt nur weiter', async () => {
	const netzwerk = netz({...laeufeWechsel(), w4: RE4[0].legs[0]}, {[KOELN.id]: RE4});
	const id = await reiseMit([X7]);
	await vonHand(id, T(11, 35));
	let e = await eintrag(id);
	assert.equal(e.bruch.offen, false);
	assert.equal(netzwerk.ab(KOELN).length, 0);
	assert.equal(e.suchen, 0);
	assert.equal(e.weiter, null);
	assert.equal(e.ohneSuche, undefined);
	assert.equal(gebuchtAnkunft(e).offen, true);
	// Die nächste Runde des Takts sucht.
	await rundeUm(id, T(11, 36));
	e = await eintrag(id);
	assert.deepEqual(netzwerk.ab(KOELN), [{von: KOELN.id, zeit: T(11, 30)}]);
	assert.equal(e.suchen, 1);
	assert.equal(e.weiter.ankunft, T(12, 30));
	// Danach führt auch eine Runde von Hand das Weiterkommen weiter: Sein Zuglauf wird geholt.
	const zuege = netzwerk.trip.length;
	await vonHand(id, T(11, 45));
	e = await eintrag(id);
	assert.equal(netzwerk.ab(KOELN).length, 1);
	assert.equal(netzwerk.trip.slice(zuege).filter((t) => t === 'w4').length, 1);
	assert.equal(e.weiter.abschnitte[0].abFest, true);
});

const BEUEL = {id: 'de-DELFI_de:05314:61200', name: 'Bonn-Beuel'};

test('Weiterkommen endet an einem Halt neben dem Ziel (Fußweg fällt weg): Es bleibt, keine zweite Suche', async () => {
	const w4 = leg('w4', 'RE 4', KOELN, BEUEL, T(11, 40), T(12, 25));
	const netzwerk = netz({...laeufeWechsel(), w4}, {[KOELN.id]: [{legs: [w4]}]});
	const id = await reiseMit([X7]);
	await rundeUm(id, T(11, 35));
	assert.equal((await eintrag(id)).weiter.abschnitte.at(-1).nach.name, BEUEL.name);
	await rundeUm(id, T(11, 40));
	await rundeUm(id, T(11, 45));
	const e = await eintrag(id);
	assert.equal(netzwerk.ab(KOELN).length, 1);
	assert.equal(e.suchen, 1);
	assert.equal(e.weiter.ankunft, T(12, 25));
	assert.equal(gebuchtAnkunft(e).unbestimmt, false);
});

test('Weiterkommen von vor der Änderung (ohne gesuchtes Ziel) gilt weiter', async () => {
	const w4 = RE4[0].legs[0];
	const netzwerk = netz({...laeufeWechsel(), w4}, {[KOELN.id]: RE4});
	const id = await reiseMit([X7]);
	await rundeUm(id, T(11, 35));
	const {ziel, ...fuer} = (await eintrag(id)).weiter.fuer;
	assert.deepEqual(ziel, {id: BONN.id, name: BONN.name});
	const reise = await s.reiseLaden(id);
	const gebuchtFahrt = {...reise.zustand.gebuchtFahrt, weiter: {...reise.zustand.gebuchtFahrt.weiter, fuer}};
	await s.reiseAendern(id, {zustand: {...reise.zustand, gebuchtFahrt}});
	await rundeUm(id, T(11, 40));
	const e = await eintrag(id);
	assert.equal(netzwerk.ab(KOELN).length, 1);
	assert.equal(e.suchen, 1);
	assert.deepEqual(e.weiter.fuer, fuer);
	assert.equal(e.weiter.ankunft, T(12, 30));
});

// ICE 1173, 24.12.2026: Nach einem neuen Fahrplanstand bei Transitous trägt die Fahrt eine andere ID. Die alte antwortet
// mit 404, die Runde fände sonst keinen Zuglauf mehr: „Keine Live-Daten“, die Prognose der Bahn verworfen, und derselbe
// Zug stünde als Alternative mit Zugbindung da.
test('Fahrt-ID veraltet (404): Runde findet die Fahrt neu, nimmt den Zuglauf und schreibt die neue ID in Plan und Ursprung', async () => {
	const alt = {...G1, tripId: 'alt1'};
	const netzwerk = netz({alt1: 404, g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0), {ab: 2}), g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0))},
		{[HAMBURG.id]: (ziel) => ziel === KOELN.id ? [{legs: [leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0), {ab: 2})]}] : []});
	const id = await s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: HAMBURG.name, ziel: BONN.name, abfahrt: G1.planAb, ankunft: G2.planAn,
		daten: {abschnitte: [alt, G2], startHalt: HAMBURG, zielHalt: BONN, ticket: {art: 'sparpreis', ziel: null, planAn: G2.planAn}, planUrsprung: [alt, G2]}});
	const r = await vonHand(id, T(9, 40));
	assert.equal(r.lage.plan[0].gefunden, true);
	assert.equal(r.lage.plan[0].echtzeit, true);
	assert.equal(r.lage.plan[0].verspAb, 2);
	const reise = await s.reiseLaden(id);
	assert.deepEqual(reise.abschnitte.map((a) => a.tripId), ['g1', 'g2']);
	assert.deepEqual(reise.planUrsprung.map((a) => a.tripId), ['g1', 'g2']);
	assert.ok(netzwerk.trip.includes('g1'));
	// Die nächste Runde fragt gleich die neue Fahrt.
	netzwerk.trip.length = 0;
	await vonHand(id, T(9, 45));
	assert.equal(netzwerk.trip.includes('alt1'), false);
});

test('Fahrt-ID veraltet und nicht wiederzufinden: höchstens eine Suche je halbe Stunde, Plan bleibt', async () => {
	const alt = {...G1, tripId: 'alt1'};
	const netzwerk = netz({alt1: 404, g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0))}, {[HAMBURG.id]: []});
	const id = await reiseMit([alt, G2]);
	await vonHand(id, T(9, 0));
	await vonHand(id, T(9, 10));
	await vonHand(id, T(9, 20));
	const nachKoeln = () => netzwerk.ziele.filter((z) => z === KOELN.id).length;
	assert.equal(nachKoeln(), 1);
	assert.equal((await s.reiseLaden(id)).abschnitte[0].tripId, 'alt1');
	await vonHand(id, T(9, 31));
	assert.equal(nachKoeln(), 2);
});

test('Zuglauf mit anderem Fehler (500): keine neue Suche nach der Fahrt', async () => {
	const netzwerk = netz({g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0))}, {[HAMBURG.id]: []});
	const id = await reiseMit([G1, G2]);
	await vonHand(id, T(9, 0));
	assert.equal(netzwerk.ziele.filter((z) => z === KOELN.id).length, 0);
});

test('Weiterkommen mit demselben Zug wie im Plan: Es gilt der Zuglauf des Plans, mit den Werten der Bahn', async () => {
	const W4 = {zug: 'RE 4', fern: false, tripId: 'w4', von: KOELN, nach: BONN, planAb: T(11, 40), planAn: T(12, 30), gewaehlt: true};
	netz({...laeufeWechsel(), w4: RE4[0].legs[0]}, {[KOELN.id]: RE4});
	const id = await reiseMit([G1, W4]);
	await rundeUm(id, T(11, 35));
	assert.deepEqual((await eintrag(id)).weiter.abschnitte.map((a) => a.zug), ['RE 4']);
	// Die eigene Abfrage des Weiterkommens (die zweite nach w4) bekäme andere Zeiten als der Plan.
	const echt = globalThis.fetch;
	let w4 = 0;
	globalThis.fetch = async (url) => String(url).includes('tripId=w4')
		? antwort({legs: [leg('w4', 'RE 4', KOELN, BONN, T(11, 40), T(12, 30), {ab: ++w4 === 1 ? 0 : 5})]}) : echt(url);
	const r = await rundeUm(id, T(11, 50));
	const imPlan = r.lage.plan.find((p) => p.zug === 'RE 4');
	assert.equal(w4, 2);
	assert.equal((await eintrag(id)).weiter.abschnitte[0].ab, imPlan.ab);
});

// ---------- Letzte Meile ----------

// ICE 1 Hamburg → Köln (10:00–11:00), 4 min zu Fuß, Bus 932 Köln ZOB → Neumarkt (11:10–11:20).
const ZOB = {id: 'de-DELFI_de:05315:9001:0:1', name: 'Köln ZOB'};
const NEUMARKT = {id: 'de-DELFI_de:05315:2004:0:1', name: 'Neumarkt'};
const KOELN_ORT = {...KOELN, ort: '50.94,6.95'};
const B1 = {zug: 'Bus 932', art: 'bus', fussMin: 4, fern: false, aufTicket: false, angehaengt: true, tripId: 'b1', von: ZOB, nach: NEUMARKT, planAb: T(11, 10), planAn: T(11, 20)};
const busZug = (tripId, linie, ab, an, mehr) => ({...leg(tripId, linie, ZOB, NEUMARKT, ab, an, mehr), mode: 'BUS'});
const zuFuss = (min) => ({mode: 'WALK', duration: min * 60, from: {name: 'START'}, to: H(ZOB, T(11, 0), T(11, 0), false)});
async function reiseMitBus(bus = B1) {
	const abschnitte = [{...G1, nach: KOELN_ORT}, bus];
	return s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: HAMBURG.name, ziel: NEUMARKT.name, abfahrt: G1.planAb, ankunft: B1.planAn,
		daten: {abschnitte, startHalt: HAMBURG, zielHalt: NEUMARKT, ticket: {art: 'sparpreis', ziel: KOELN_ORT, planAn: G1.planAn}, planUrsprung: abschnitte}});
}
// Wie netz(), schreibt aber jede Anfrage mit: Tafeln mit ihrer DHID, Suchen mit Start und Verkehrsarten.
function netzMitTafeln(laeufe, plan) {
	netz(laeufe, plan);
	const innen = globalThis.fetch, log = {tafeln: [], suchen: []};
	globalThis.fetch = async (url, optionen) => {
		const u = new URL(String(url));
		if (u.pathname.endsWith('/v5/plan')) log.suchen.push([u.searchParams.get('fromPlace'), u.searchParams.get('transitModes'), u.searchParams.get('numItineraries')]);
		else if (optionen?.body) log.tafeln.push(...JSON.parse(optionen.body).stopPlaceOrStation.dhids);
		return innen(url, optionen);
	};
	return log;
}

test('eine Runde mit Bus: Anschluss reißt, der nächste Bus steht da, die Bahn wird nach keinem Bus gefragt', async () => {
	const log = netzMitTafeln({
		g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0), {an: 12}), b1: busZug('b1', '932', T(11, 10), T(11, 20)),
	}, {'50.94,6.95': [{legs: [zuFuss(4), busZug('b2', '914', T(11, 25), T(11, 36))]}]});
	const id = await reiseMitBus();
	const {lage} = await rundeUm(id, T(10, 30));
	assert.equal(lage.plan[1].zug, 'Bus 932');
	assert.equal(lage.plan[1].haltFehlt || lage.plan[1].ausfall, false);
	assert.equal(lage.plan[1].echtzeit, true);
	assert.equal(lage.plan[0].umstieg.stufe, 'nicht_erreichbar');
	assert.deepEqual(lage.ankunft.weiter.zuege, ['Bus 914']);
	assert.equal(lage.ankunft.erwartet, T(11, 36));
	assert.equal(lage.alternativen[0].abschnitte[0].fussMin, 4);
	assert.ok(!log.tafeln.some((d) => d.includes(':9001') || d.includes(':2004')), log.tafeln.join());
	const abKoeln = log.suchen.filter(([von]) => von === '50.94,6.95');
	assert.ok(abKoeln.length >= 1);
	assert.ok(log.suchen.every(([, modes]) => modes.endsWith('BUS,TRAM,SUBWAY')));
	assert.ok(!log.suchen.some(([von]) => von === KOELN.id), 'am Übergabebahnhof mit Koordinaten');
});

test('mit dem Bus am Ziel: Die Reise endet, die gebuchte Fahrt hat gehalten', async () => {
	netz({g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0)), b1: busZug('b1', '932', T(11, 10), T(11, 20), {an: 3})});
	const id = await reiseMitBus();
	await rundeUm(id, T(10, 30));
	await rundeUm(id, T(11, 15));
	const r = await rundeUm(id, T(12, 0));
	assert.equal(r.beendet, true);
	assert.equal((await s.reiseLaden(id)).zustand.ankunft, T(11, 23));
	assert.equal((await eintrag(id)).bruch, null);
});

test('Fußweg nach dem letzten Bus: angekommen ist man erst danach', async () => {
	netz({g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0)), b1: busZug('b1', '932', T(11, 10), T(11, 20))});
	const id = await reiseMitBus({...B1, fussDanachMin: 9});
	const {lage} = await rundeUm(id, T(11, 15));
	assert.equal(lage.ankunft.erwartet, T(11, 29));
	await rundeUm(id, T(12, 0));
	assert.equal((await s.reiseLaden(id)).zustand.ankunft, T(11, 29));
});

test('eine Zugreise sucht wie immer: Halt-ID, nur Züge, dieselbe Anzahl', async () => {
	const log = netzMitTafeln({g1: leg('g1', 'ICE 1', HAMBURG, KOELN, T(10, 0), T(11, 0), {an: 30}), g2: leg('g2', 'RE 2', KOELN, BONN, T(11, 10), T(12, 0))}, {[KOELN.id]: RE4});
	const id = await reiseMit([G1, G2]);
	await rundeUm(id, T(10, 30));
	assert.ok(log.suchen.length > 0);
	for (const [von, modes, anzahl] of log.suchen) {
		assert.ok([HAMBURG.id, KOELN.id].includes(von), von);
		assert.equal(modes, 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN');
		assert.equal(anzahl, '6');
	}
});
