import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planParameter, echtzeitAmHalt, tafelEintrag, dhid, verbindungen, zuglauf, abfahrten, halteSuchen} from '../lib/quellen.js';

test('planParameter: Standard wie bisher, ohne arriveBy', () => {
	const p = planParameter('a', 'b', '2027-01-01T10:00:00Z', 4);
	assert.equal(p.transitModes, 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN');
	assert.equal(p.arriveBy, undefined);
	assert.equal(p.fromPlace, 'a');
	assert.equal(p.toPlace, 'b');
	assert.equal(p.numItineraries, '4');
	assert.equal(p.time, '2027-01-01T10:00:00.000Z');
});

test('planParameter: nur Nahverkehr und Suche nach Ankunft', () => {
	assert.equal(planParameter('a', 'b', 0, 6, {nurNah: true}).transitModes, 'REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN');
	assert.equal(planParameter('a', 'b', 0, 6, {ankunft: true}).arriveBy, 'true');
});

test('echtzeitAmHalt: NO_RT_DATA heißt nur Fahrplan, ohne Angabe zählt der Zug', () => {
	assert.equal(echtzeitAmHalt({departureTimestampReason: 'NO_RT_DATA'}), false);
	assert.equal(echtzeitAmHalt({arrivalTimestampReason: 'PREDICTED'}), true);
	assert.equal(echtzeitAmHalt({departureTimestampReason: 'PROPAGATED'}), true);
	assert.equal(echtzeitAmHalt({}), undefined);
});

test('tafelEintrag: echte Antworten der Bahn (19.12.2026)', () => {
	// RE8 ab Würzburg, Halt entfällt.
	const re8 = tafelEintrag({cancelled: true, time: '2026-12-19T21:37:00+01:00', timeSchedule: '2026-12-19T21:37:00+01:00', timeType: 'SCHEDULE',
		platform: {name: '2'}, platformSchedule: {name: '2'}, transport: {category: 'ARV', journeyNumber: 19087}});
	assert.equal(re8.ausfall, true);
	assert.equal(re8.nummer, '19087');
	assert.equal(re8.zeitArt, 'SCHEDULE');
	// ICE 552 ab Hannover, +26 laut Prognose.
	const ice = tafelEintrag({time: '2026-12-19T21:06:00+01:00', timeSchedule: '2026-12-19T20:40:00+01:00', timeType: 'PREVIEW', transport: {category: 'ICE', journeyNumber: 552}});
	assert.equal(ice.ausfall, false);
	assert.equal(ice.zeit, '2026-12-19T21:06:00+01:00');
	assert.equal(ice.zeitArt, 'PREVIEW');
});

// Gesehen am 19.12.2026: Frankfurt (Main) Hbf heißt bei Transitous "de-DELFI_de:06412:10_G";
// mit dem Anhang "_G" fand die Tafel der Bahn nichts.
test('dhid: Kennungen von Transitous auf die DHID des Bahnhofs kürzen', () => {
	assert.equal(dhid('de-DELFI_de:06412:10_G'), 'de:06412:10');
	assert.equal(dhid('de-DELFI_de:08222:2417:5:5'), 'de:08222:2417');
	assert.equal(dhid('at-Railway-Current-Reference-Data-2026_de:02000:10950:3:254905'), 'de:02000:10950');
	assert.equal(dhid('de-DELFI_de:03351:50'), 'de:03351:50');
	assert.equal(dhid('irgendwas'), null);
	assert.equal(dhid(null), null);
});

test('verbindungen: Halte des Abschnitts mit Zeiten, Gleis und Echtzeit, ohne Koordinaten; Richtung aus headsign', async () => {
	const halt = (id, name, an, ab, extra = {}) => ({stopId: id, name, lat: 53, lon: 10, scheduledArrival: an, arrival: an, scheduledDeparture: ab, departure: ab, track: '5', ...extra});
	const vorher = globalThis.fetch;
	globalThis.fetch = async () => new Response(JSON.stringify({itineraries: [{legs: [
		{mode: 'WALK', from: halt('a', 'A'), to: halt('a', 'A')},
		{tripId: 't1', displayName: 'ICE 1173', mode: 'HIGHSPEED_RAIL', realTime: true, headsign: 'München Hbf',
			from: halt('a', 'A', null, '2026-12-24T04:29:00Z'),
			intermediateStops: [halt('b', 'B', '2026-12-24T04:39:00Z', '2026-12-24T04:41:00Z', {arrivalTimestampReason: 'NO_RT_DATA'}), halt('c', 'C', '2026-12-24T05:05:00Z', '2026-12-24T05:08:00Z', {cancelled: true})],
			to: halt('d', 'D', '2026-12-24T09:38:00Z', null)},
	]}]}), {status: 200});
	try {
		const [v] = await verbindungen('a', 'd', '2026-12-24T04:00:00Z', 1);
		const a = v.abschnitte[0];
		assert.equal(a.richtung, 'München Hbf');
		assert.deepEqual(a.halte.map((h) => h.name), ['A', 'B', 'C', 'D']);
		assert.deepEqual(a.halte[1], {id: 'b', name: 'B', planAn: '2026-12-24T04:39:00Z', an: '2026-12-24T04:39:00Z', planAb: '2026-12-24T04:41:00Z', ab: '2026-12-24T04:41:00Z', gleis: '5', ausfall: false, echtzeit: false});
		assert.equal(a.halte[2].ausfall, true);
		assert.equal(a.halte[3].echtzeit, undefined);
		assert.equal('ort' in a.halte[0], false);
	} finally {
		globalThis.fetch = vorher;
	}
});

// ---------- Bus, Straßenbahn, U-Bahn (letzte Meile) ----------

const mitFetch = async (daten, tun) => {
	const vorher = globalThis.fetch, urls = [];
	globalThis.fetch = async (url) => { urls.push(new URL(String(url))); return new Response(JSON.stringify(daten), {status: 200}); };
	try { return {wert: await tun(), urls}; } finally { globalThis.fetch = vorher; }
};
const ort = (id, name, zeit = '2026-12-28T10:35:00Z') => ({stopId: id, name, lat: 48.7, lon: 9.65, scheduledArrival: zeit, arrival: zeit, scheduledDeparture: zeit, departure: zeit});
const weg = (von, nach, dauer) => ({mode: 'WALK', duration: dauer, from: von, to: nach});
const fahrt = (mode, displayName, tripId, von, nach) => ({mode, displayName, tripId, from: von, to: nach, intermediateStops: []});
const START = {stopId: null, name: 'START', lat: 48.7, lon: 9.65};
const GP = ort('de-DELFI_de:08117:154:23:6', 'Göppingen'), ZOB = ort('de-DELFI_de:08117:9001:0:E', 'Göppingen');
const SCHUBART = ort('de-DELFI_de:08117:7015:0:H1', 'Faurndau Schubartstr.'), LEHLE = ort('de-DELFI_de:08117:2004:0:H1', 'Faurndau Lehlestr.');
const legsMitBus = [weg(START, GP, 120), fahrt('REGIONAL_RAIL', 'RE5 (4213)', 'r', GP, GP), weg(GP, ZOB, 180), fahrt('BUS', '913', 'b', ZOB, SCHUBART), weg(SCHUBART, LEHLE, 540)];

test('planParameter: Busse nur auf Wunsch', () => {
	assert.equal(planParameter('a', 'b', 0, 6, {mitBus: true}).transitModes, 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN,BUS,TRAM,SUBWAY');
	assert.equal(planParameter('a', 'b', 0, 6, {mitBus: true, nurNah: true}).transitModes, 'REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN,BUS,TRAM,SUBWAY');
	assert.equal(planParameter('a', 'b', 0, 6, {nurStadt: true}).transitModes, 'BUS,TRAM,SUBWAY');
});

test('verbindungen mit Bussen: Name, Art und Fußwege; vor dem Zug am selben Bahnhof keiner', async () => {
	const daten = {itineraries: [{legs: legsMitBus}]};
	const {wert: [v]} = await mitFetch(daten, () => verbindungen('48.7,9.65', 'x', 0, 1, undefined, {mitBus: true, start: {id: 'de-DELFI_de:08117:154', name: 'Göppingen'}}));
	const [zug, bus] = v.abschnitte;
	assert.equal('fussMin' in zug, false);
	assert.equal('art' in zug, false);
	assert.deepEqual([bus.zug, bus.art, bus.fern, bus.fussMin, bus.fussDanachMin], ['Bus 913', 'bus', false, 3, 9]);
	assert.equal(bus.vonOrt, '48.7,9.65');
	// Hält der Bus am Ziel (gleiche DHID unter anderer ID), gibt es keinen Weg danach.
	const {wert: [d]} = await mitFetch(daten, () => verbindungen('a', 'x', 0, 1, undefined, {mitBus: true, ziel: {id: 'de-amarillo-bw_de:08117:7015', name: 'x'}}));
	assert.equal('fussDanachMin' in d.abschnitte[1], false);
	// Ohne Busse fallen Wege weg wie immer.
	const {wert: [o]} = await mitFetch(daten, () => verbindungen('a', 'x', 0, 1));
	assert.ok(o.abschnitte.every((a) => !('fussMin' in a) && !('fussDanachMin' in a)));
	const {wert: [w]} = await mitFetch({itineraries: [{legs: [fahrt('REGIONAL_RAIL', 'MEX16', 'm', GP, SCHUBART), weg(SCHUBART, LEHLE, 360)]}]}, () => verbindungen('a', 'x', 0, 1, undefined, {wege: true}));
	assert.equal(w.abschnitte[0].fussDanachMin, 6);
});

test('zuglauf und abfahrten eines Busses: Name mit Art, keine interne Nummer, Busse nur auf Wunsch', async () => {
	const {wert: l} = await mitFetch({legs: [fahrt('BUS', '932', 'b', ZOB, LEHLE)]}, () => zuglauf('b'));
	assert.deepEqual([l.zug, l.art, l.fern], ['Bus 932', 'bus', false]);
	const tafel = {stopTimes: [{mode: 'BUS', displayName: '932', tripShortName: '4711', tripId: 'b', place: ZOB, headsign: 'Rechberghausen'}]};
	const mit = await mitFetch(tafel, () => abfahrten('x', Date.now(), undefined, {mitBus: true}));
	assert.equal(mit.wert[0].zug, 'Bus 932');
	assert.equal(mit.wert[0].nummer, null);
	assert.match(mit.urls[0].searchParams.get('mode'), /BUS,TRAM,SUBWAY$/);
	const ohne = await mitFetch(tafel, () => abfahrten('x', Date.now()));
	assert.doesNotMatch(ohne.urls[0].searchParams.get('mode'), /BUS/);
});

test('halteSuchen: jede Haltestelle einmal unter der ID, die fährt; Bahnhöfe zuerst; die Stadt steht dabei', async () => {
	const t = (id, name, modes, stadt = 'Göppingen') => ({type: 'STOP', id, name, lat: 1, lon: 2, modes, areas: [{name: stadt, default: true}]});
	const {wert} = await mitFetch([
		t('de-amarillo-bw_de:08117:2004', 'Göppingen, Faurndau Lehlestr.', []), t('de-DELFI_de:08117:2004:0:H1', 'Faurndau Lehlestr.', ['BUS']),
		t('de-DELFI_de:08117:154', 'Göppingen Bahnhof', ['REGIONAL_RAIL', 'BUS']), t('de-DELFI_de:06435:13501:1:1', 'Hanau Marktplatz', ['BUS'], 'Hanau'),
	], () => halteSuchen('x'));
	assert.deepEqual(wert.map((h) => h.id), ['de-DELFI_de:08117:154', 'de-DELFI_de:08117:2004:0:H1', 'de-DELFI_de:06435:13501:1:1']);
	assert.deepEqual(wert.map((h) => h.stadt), [undefined, 'Göppingen', undefined]);
});

test('halteSuchen: Was jedes getippte Wort trägt, steht vor ähnlich klingenden Bahnhöfen', async () => {
	const t = (id, name, modes, stadt) => ({type: 'STOP', id, name, lat: 1, lon: 2, modes, areas: [{name: stadt, default: true}]});
	const daten = [t('gb_1', 'Musselburgh', ['REGIONAL_RAIL'], 'Musselburgh'), t('de-DELFI_de:02000:10950', 'Hamburg Hbf', ['REGIONAL_RAIL'], 'Hamburg'), t('de-DELFI_de:02000:70950', 'Mundsburg', ['SUBWAY'], 'Hamburg')];
	for (const text of ['Mundsburg', 'Hamburg Mundsburg', 'Hamburg, Mundsburg']) {
		assert.equal((await mitFetch(daten, () => halteSuchen(text))).wert[0].name, 'Mundsburg', text);
	}
	assert.equal((await mitFetch(daten, () => halteSuchen('Hamburg'))).wert[0].name, 'Hamburg Hbf');
});

test('halteSuchen: Bahnhof und „Haupt“ meinen den Bahnhof der Stadt, nicht eine Haltestelle daneben', async () => {
	const t = (id, name, modes, stadt) => ({type: 'STOP', id, name, lat: 1, lon: 2, modes, areas: [{name: stadt, default: true}]});
	const erster = async (daten, text) => (await mitFetch(daten, () => halteSuchen(text))).wert[0].name;
	const s = [t('de-DELFI_de:08111:1', 'Stuttgart, Hauptfriedhof', ['BUS'], 'Stuttgart'), t('de-DELFI_de:08111:6115', 'Stuttgart Hbf', ['REGIONAL_RAIL'], 'Stuttgart')];
	for (const text of ['Stuttgart Haupt', 'Stuttgart Hauptbahnhof', 'Stuttgart Bf']) assert.equal(await erster(s, text), 'Stuttgart Hbf', text);
	assert.equal(await erster([t('de-DELFI_de:08117:9001', 'Göppingen Bahnhof/ZOB', ['BUS'], 'Göppingen'), t('de-DELFI_de:08117:154', 'Göppingen', ['REGIONAL_RAIL'], 'Göppingen')], 'Göppingen Bahnhof'), 'Göppingen');
});
