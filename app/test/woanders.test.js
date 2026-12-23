import {test} from 'node:test';
import assert from 'node:assert/strict';
import {abfahrten, abfahrtEintrag, zuglauf} from '../lib/quellen.js';
import {abstandKm, seitAm, vorbelegterHalt, kandidaten, inRichtung, korrekturPlan, zurueckAnbieten, FENSTER_ZURUECK_MIN, FENSTER_MAX_ZURUECK_MIN, FENSTER_VOR_MIN} from '../lib/woanders.js';
import {berechne} from '../lib/lage.js';
import {z, H, reise, laeufe} from './fixtures.js';

const MIN = 60000;
const jetzt = new Date(z(0)).getTime();

// Antwort von v5/stoptimes, gekürzt nach einem Abruf vom 23.12.2026.
const stopTime = (mehr = {}, place = {}) => ({
	displayName: 'ICE 562', tripShortName: 'ICE 562', tripId: 't1', mode: 'HIGHSPEED_RAIL', headsign: 'Saarbrücken Hbf',
	tripTo: {name: 'Saarbrücken Hauptbahnhof'}, cancelled: false, tripCancelled: false,
	place: {departure: z(10), scheduledDeparture: z(0), lat: 48.785, lon: 9.183, ...place}, ...mehr,
});

test('abfahrtEintrag: Form der Antwort', () => {
	assert.deepEqual(abfahrtEintrag(stopTime()), {zug: 'ICE 562', nummer: '562', tripId: 't1', richtung: 'Saarbrücken Hbf',
		ab: z(10), planAb: z(0), ausfall: false, ort: '48.785,9.183'});
	const re = abfahrtEintrag(stopTime({displayName: 'MEX16 (19185)', tripShortName: '019185', headsign: undefined}, {lat: undefined, lon: undefined}));
	assert.deepEqual([re.nummer, re.richtung, re.ort], ['19185', 'Saarbrücken Hauptbahnhof', null]);
	assert.equal(abfahrtEintrag(stopTime({tripShortName: undefined})).nummer, null);
	assert.equal(abfahrtEintrag(stopTime({cancelled: true})).ausfall, true);
	assert.equal(abfahrtEintrag(stopTime({tripCancelled: true})).ausfall, true);
});

function antwortet(t, daten) {
	const urls = [];
	t.mock.method(globalThis, 'fetch', async (url) => { urls.push(new URL(url)); return new Response(JSON.stringify(daten)); });
	return urls;
}

test('abfahrten: fragt Züge ab dem Zeitpunkt bis jetzt + 10 min', async (t) => {
	t.mock.timers.enable({apis: ['Date'], now: jetzt});
	const urls = antwortet(t, {stopTimes: [stopTime()]});
	const e = await abfahrten('halt1', jetzt - 90 * MIN);
	assert.equal(e[0].tripId, 't1');
	const p = urls[0].searchParams;
	assert.equal(urls[0].pathname, '/api/v5/stoptimes');
	assert.deepEqual([p.get('stopId'), p.get('time'), p.get('window'), p.get('n')], ['halt1', z(-90), String(100 * 60), '1']);
	assert.equal(p.get('mode'), 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN');
});

test('zuglauf: je Halt der Ort', async (t) => {
	antwortet(t, {legs: [{tripId: 't', from: {name: 'A', lat: 48.78, lon: 9.18}, to: {name: 'B'}}]});
	const {halte} = await zuglauf('t');
	assert.deepEqual(halte.map((h) => [h.name, h.ort]), [['A', '48.78,9.18'], ['B', null]]);
});

test('abstandKm: Luftlinie Stuttgart–Ulm', () => {
	const km = abstandKm('48.78,9.18', '48.40,9.98');
	assert.ok(km > 70 && km < 75, String(km));
	assert.equal(abstandKm('48.4,9.98', '48.4,9.98'), 0);
});

test('seitAm: der frühere von bekannter Ankunft und jetzt − 90 min', () => {
	const lage = (an) => ({plan: [{nach: H('B'), an: z(an)}]});
	assert.equal(FENSTER_ZURUECK_MIN, 90);
	// Laut Regel zählt der frühere: Eine Ankunft vor 30 min liegt nach jetzt − 90 min.
	assert.equal(seitAm(lage(-30), H('B'), jetzt), jetzt - 90 * MIN);
	assert.equal(seitAm(lage(-180), H('B'), jetzt), jetzt - 180 * MIN);
	assert.equal(seitAm(lage(20), H('B'), jetzt), jetzt - 90 * MIN);
	assert.equal(seitAm(lage(-180), H('C'), jetzt), jetzt - 90 * MIN);
	// Höchstens 3 h zurück.
	assert.equal(FENSTER_MAX_ZURUECK_MIN, 180);
	assert.equal(seitAm(lage(-480), H('B'), jetzt), jetzt - 180 * MIN);
});

test('vorbelegterHalt: unterwegs der Abfahrtsbahnhof, am Umstieg der Ankunftsbahnhof', () => {
	const plan = [{von: H('A'), nach: H('B'), status: 'läuft'}, {von: H('B'), nach: H('C'), status: 'kommt'}];
	assert.deepEqual(vorbelegterHalt({}, {plan, aktuell: 0}), H('A'));
	assert.deepEqual(vorbelegterHalt({}, {plan, aktuell: 1}), H('B'));
	assert.deepEqual(vorbelegterHalt({}, {plan: [{...plan[0], status: 'fertig'}], aktuell: 0}), H('B'));
	assert.equal(vorbelegterHalt({}, {plan: [], aktuell: 0}), null);
	assert.equal(vorbelegterHalt({}, null), null);
});

const eintrag = (zug, nummer, ab, mehr = {}) => ({zug, nummer, tripId: `${zug}@${ab}`, ab: z(ab), planAb: z(ab), ausfall: false, ...mehr});
const tafel = [
	eintrag('RE 4', '4711', 25),
	eintrag('RE 4', '4705', 5, {planAb: z(-3)}),
	eintrag('RE 4', '4701', -120),
	eintrag('RE 4', '4703', -20),
	eintrag('ICE 578', '578', -10),
	eintrag('RE 4', '4702', -15, {ausfall: true}),
];
const fenster = {seit: jetzt - 90 * MIN, jetzt};

test('kandidaten: Name, Fenster, kein Ausfall, nach Abfahrt sortiert', () => {
	assert.equal(FENSTER_VOR_MIN, 10);
	const finde = (eingabe) => kandidaten(tafel, eingabe, fenster).map((e) => e.nummer);
	assert.deepEqual(finde('RE 4'), ['4703', '4705']);
	assert.deepEqual(finde('ice578'), ['578']);
	assert.deepEqual(finde('578'), ['578']);
	assert.deepEqual(finde('RE 9'), []);
	assert.deepEqual(finde(''), []);
});

test('kandidaten: Echtzeit vor Plan, Zugnummer in der Klammer, nur Planzeit', () => {
	const liste = [eintrag('RE14b (17697)', '17697', 0, {ab: null}), eintrag('RE 4', '1', -5, {ab: z(40)})];
	assert.equal(kandidaten(liste, 're14b', fenster).length, 1);
	assert.equal(kandidaten(liste, '17697', fenster).length, 1);
	assert.equal(kandidaten(liste, 're 4', fenster).length, 0);
});

const STUTTGART = '48.784,9.182', ULM = '48.399,9.983', HEILBRONN = '49.143,9.208', FRIEDRICHSHAFEN = '47.653,9.473';
const lauf = (...halte) => ({halte: halte.map(([ort, ab]) => ({ort, planAb: z(ab)}))});

test('inRichtung: der nächste Halt liegt näher am Ziel', () => {
	const k = {ort: STUTTGART, planAb: z(0)};
	assert.equal(inRichtung(k, lauf([STUTTGART, 0], [ULM, 60]), STUTTGART, FRIEDRICHSHAFEN), true);
	assert.equal(inRichtung(k, lauf([STUTTGART, 0], [HEILBRONN, 60]), STUTTGART, FRIEDRICHSHAFEN), false);
	// Der Zug kam aus Heilbronn und fährt weiter nach Ulm: Es zählt der Halt danach.
	assert.equal(inRichtung(k, lauf([HEILBRONN, -60], [STUTTGART, 0], [ULM, 60]), STUTTGART, FRIEDRICHSHAFEN), true);
	// Endet der Zug am Einstieg, fährt er nirgends hin.
	assert.equal(inRichtung(k, lauf([ULM, -60], [STUTTGART, 0]), STUTTGART, FRIEDRICHSHAFEN), false);
});

test('inRichtung: ohne Koordinaten gilt true', () => {
	const k = {ort: STUTTGART, planAb: z(0)};
	const hin = lauf([STUTTGART, 0], [HEILBRONN, 60]);
	assert.equal(inRichtung(k, lauf([undefined, 0], [undefined, 60]), STUTTGART, FRIEDRICHSHAFEN), true);
	assert.equal(inRichtung(k, hin, null, FRIEDRICHSHAFEN), true);
	assert.equal(inRichtung(k, hin, STUTTGART, null), true);
	assert.equal(inRichtung(k, {halte: []}, STUTTGART, FRIEDRICHSHAFEN), true);
});

test('inRichtung: weicht die Planabfahrt ab, zählt der nächstgelegene Halt', () => {
	const k = {ort: STUTTGART, planAb: z(0)};
	assert.equal(inRichtung(k, lauf([HEILBRONN, -60], [STUTTGART, 3], [ULM, 60]), STUTTGART, FRIEDRICHSHAFEN), true);
	// Zur selben Minute fährt laut Zuglauf ein anderer, ferner Halt ab: Er ist nicht der Einstieg.
	assert.equal(inRichtung(k, lauf([HEILBRONN, 0], [STUTTGART, 3], [ULM, 60]), STUTTGART, FRIEDRICHSHAFEN), true);
});

test('inRichtung: zwei Nachbarhalte mit derselben Planminute', () => {
	const k = {ort: STUTTGART, planAb: z(0)};
	const NORD = '48.791,9.181'; // knapp 1 km vor dem Einstieg
	assert.equal(inRichtung(k, lauf([NORD, 0], [STUTTGART, 0], [ULM, 60]), STUTTGART, FRIEDRICHSHAFEN), true);
});

// Neue Abschnitte im Format von uebernehmen.
const neu = (zug, tripId, von, ab, nach, an) => ({zug, fern: false, tripId, von: H(von), nach: H(nach),
	planAb: z(ab), planAn: z(an), gleisAb: null, gleisAn: null, aufTicket: false, gewaehlt: true});
const lageUm = (r, minute) => berechne({reise: r, laeufe: laeufe(0), suchen: [], bahn: {}, verlauf: [], jetzt: new Date(z(minute)).getTime()});

test('korrekturPlan: am Umstieg bleibt der fertige Zug, danach die neue Verbindung', () => {
	const r = reise();
	const l = lageUm(r, 125);
	assert.deepEqual(l.plan.map((p) => p.status), ['fertig', 'kommt']);
	const plan = korrekturPlan(r, l, [neu('RE 7', 't7', 'D', 130, 'E', 175)]);
	assert.deepEqual(plan[0], r.abschnitte[0]);
	assert.deepEqual(plan.slice(1), [{...neu('RE 7', 't7', 'D', 130, 'E', 175), korrektur: true, gewaehlt: true}]);
});

test('korrekturPlan: mitten in der Fahrt im falschen Zug fällt der aktuelle weg', () => {
	const r = reise();
	const l = lageUm(r, 30);
	assert.equal(l.plan[0].status, 'läuft');
	const neue = [neu('RE 9', 't9', 'A', 10, 'D', 70), neu('RB 3', 't3', 'D', 80, 'E', 150)];
	const plan = korrekturPlan(r, l, neue);
	assert.deepEqual(plan.map((a) => [a.zug, a.von.name, a.nach.name, Boolean(a.korrektur)]),
		[['RE 9', 'Bahnhof A', 'Bahnhof D', true], ['RB 3', 'Bahnhof D', 'Bahnhof E', false]]);
	assert.equal(plan[0].gewaehlt, true);
});

test('korrekturPlan: ist die gewählte Fahrt die aktuelle, bleibt sie mit Ticket und Gleis', () => {
	const r = reise();
	r.abschnitte[0] = {...r.abschnitte[0], gleisAb: '5', gleisAn: '7'};
	const l = lageUm(r, 30);
	const neue = [neu('ICE 1', 't1', 'A', 2, 'B', 60), neu('RB 3', 't3', 'B', 70, 'E', 150)];
	const plan = korrekturPlan(r, l, neue);
	assert.equal(plan.length, 2);
	assert.deepEqual(plan[0], {...r.abschnitte[0], nach: H('B'), planAn: z(60), gleisAn: null, korrektur: true, gewaehlt: true});
	assert.deepEqual(plan[1], neue[1]);
	// Bis zum selben Ausstieg: Das Gleis dort bleibt.
	const ganz = korrekturPlan(r, l, [neu('ICE 1', 't1', 'A', 2, 'C', 120), neu('RB 3', 't3', 'C', 130, 'E', 170)]);
	assert.equal(ganz[0].gleisAn, '7');
	assert.equal(ganz[0].aufTicket, true);
});

test('zurueckAnbieten: ohne Korrektur wie bisher', () => {
	const r = {...reise(), planUrsprung: reise().abschnitte};
	r.abschnitte = [r.abschnitte[0], neu('RE 7', 't7', 'C', 140, 'E', 185)];
	assert.equal(zurueckAnbieten(r, {}), true);
	assert.equal(zurueckAnbieten(reise(), {}), true);
});

test('zurueckAnbieten: nach einer Korrektur nur, wenn der gebuchte Zug dort abfährt, wo man jetzt ist', () => {
	const gebucht = reise().abschnitte;
	const korrigiert = (a) => ({...reise(), planUrsprung: gebucht, abschnitte: [gebucht[0], {...a, korrektur: true}]});
	// Am Bahnhof C: Der gebuchte RE 2 fährt dort ab.
	assert.equal(zurueckAnbieten(korrigiert(neu('RE 7', 't7', 'C', 140, 'E', 185)), {}), true);
	// Am Bahnhof D: Der gebuchte RE 2 fährt in C ab, dort ist man nicht.
	assert.equal(zurueckAnbieten(korrigiert(neu('RE 7', 't7', 'D', 140, 'E', 185)), {}), false);
	// Im falschen Zug ab A statt im ICE 1: Der gebuchte ICE 1 fährt in A ab.
	const imZug = {...reise(), planUrsprung: gebucht, abschnitte: [{...neu('RE 9', 't9', 'A', 10, 'E', 170), korrektur: true}]};
	assert.equal(zurueckAnbieten(imZug, {}), true);
});
