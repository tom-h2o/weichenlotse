import {test} from 'node:test';
import assert from 'node:assert/strict';
import {abfahrten, abfahrtEintrag, zuglauf} from '../lib/quellen.js';
import {abstandKm, seitAm, vorbelegterHalt, kandidaten, inRichtung, korrekturPlan, zurueckAnbieten, FENSTER_ZURUECK_MIN, FENSTER_MAX_ZURUECK_MIN, FENSTER_VOR_MIN,
	weiterAb, ueberZuglauf, einstiegIm, erlaubtFuer, neuerAbschnitt, fahrtenSuchen, weiterMitFahrt, korrekturQuelle, QuelleFehler, korrekturAntwort,
	bahnhofVerbindungen, verbindungKennung, haltEingabe, ZUGLAEUFE_MAX, UEBER_ZUGLAUF_MAX, KORREKTUR_ABRUFE_MAX,
	imFenster, fahrtAmHalt, fahrtHinweis, KORREKTUR_FRIST_MS, bahnhofSuche, bahnhofZeilen, woandersVorbelegung,
	korrekturZeit, mitFrist, KORREKTUR_GESAMT_MS, KORREKTUR_RUNDE_MS, KORREKTUR_NACHRUNDE_MS, woandersAdresse, optionHalt,
	KORREKTUR_SEITE_FRIST_MS, KORREKTUR_SEITE_RAND_MS, bahnhofAdresse, zurueckAdresse, woandersSuche} from '../lib/woanders.js';
import {berechne, planLage, uebernehmen} from '../lib/lage.js';
import {z, H, halt, reise, laeufe, leg} from './fixtures.js';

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

// Review: Der verpasste Anschluss ist inzwischen angekommen und gilt als „fertig“, gefahren ist ihn niemand.
test('korrekturPlan: geschnitten wird an der aktuellen Stelle, ein verpasster Anschluss fällt weg', () => {
	const r = reise();
	const t = new Date(z(190)).getTime();
	const l = berechne({reise: r, laeufe: laeufe(30), suchen: [], bahn: {}, verlauf: [], jetzt: t});
	assert.deepEqual([l.plan.map((p) => p.status), l.aktuell, l.verpasst], [['fertig', 'fertig'], 0, {bahnhof: 'Bahnhof C'}]);
	const plan = korrekturPlan(r, l, [neu('RE 4', 't4', 'C', 165, 'E', 210)]);
	assert.deepEqual(plan.map((a) => [a.zug, Boolean(a.korrektur)]), [['ICE 1', false], ['RE 4', true]]);
	const l4 = {halte: [halt('C', 163, 30), halt('E', 210, 30)], ausfall: false, echtzeit: true};
	const nach = berechne({reise: {...r, abschnitte: plan}, laeufe: [laeufe(30)[0], l4], suchen: [], bahn: {}, verlauf: [], jetzt: t});
	assert.equal(nach.verpasst, null);
	assert.equal(nach.ankunft.geplatzt, false);
	assert.equal(nach.aktuell, 1);
	assert.equal(nach.plan[1].zug, 'RE 4');
});

test('korrekturPlan: sitzt man in einem späteren Zug des Plans, bleibt dieser mit Ticket', () => {
	const r = reise();
	r.abschnitte[1] = {...r.abschnitte[1], aufTicket: true, gleisAb: '3', gleisAn: '4'};
	// Laut Daten verpasst: Der ICE kommt erst um 150 in C an, RE 2 fuhr um 135. Man sitzt aber im RE 2.
	const l = berechne({reise: r, laeufe: laeufe(30), suchen: [], bahn: {}, verlauf: [], jetzt: new Date(z(140)).getTime()});
	assert.deepEqual([l.aktuell, l.plan[0].status, l.verpasst], [0, 'läuft', {bahnhof: 'Bahnhof C'}]);
	const plan = korrekturPlan(r, l, [neu('RE 2', 't2', 'C', 135, 'E', 180)]);
	assert.deepEqual(plan, [{...r.abschnitte[1], korrektur: true, gewaehlt: true}]);
});

test('Korrektur am Bahnhof: keine Ankunft dort von einem anderen Bahnhof', () => {
	const r = {...reise(), abschnitte: [reise().abschnitte[0], {...neu('RE 7', 't7', 'D', 150, 'E', 195), korrektur: true}]};
	const t = new Date(z(125)).getTime();
	const l7 = {halte: [halt('D', 148), halt('E', 195)], ausfall: false, echtzeit: true};
	const ort = planLage(r, [laeufe(0)[0], l7], t).orte.find((o) => o.steht);
	assert.equal(ort.halt.name, 'Bahnhof D');
	assert.equal(ort.seit, null);
	const suchen = [{halt: H('D'), zeit: z(125), verbindungen: [{abschnitte: [leg('RB 8', 't8', false, 'D', 140, 'E', 170)]}]}];
	const l = berechne({reise: r, laeufe: [laeufe(0)[0], l7], suchen, bahn: {}, verlauf: [], jetzt: t});
	const rb = [...l.alternativen, ...l.weitere].find((o) => o.abschnitte[0].zug === 'RB 8');
	assert.equal(rb.seit, null);
	// Ohne Markierung bleibt die Ankunft in C wie bisher.
	const ohne = {...r, abschnitte: [r.abschnitte[0], {...r.abschnitte[1], korrektur: undefined}]};
	assert.equal(planLage(ohne, [laeufe(0)[0], l7], t).orte.find((o) => o.steht).seit, z(120));
});

test('Korrektur am Bahnhof, dann „die nehme ich“ von dort: weiterhin kein Umstieg dorthin', () => {
	const t = new Date(z(125)).getTime();
	const r = {...reise(), abschnitte: [reise().abschnitte[0], {...neu('RE 7', 't7', 'D', 150, 'E', 195), korrektur: true}]};
	const l7 = {halte: [halt('D', 148), halt('E', 195)], ausfall: false, echtzeit: true};
	const suchen = [{halt: H('D'), zeit: z(125), verbindungen: [{abschnitte: [leg('RB 8', 't8', false, 'D', 126, 'E', 170)]}]}];
	const l = berechne({reise: r, laeufe: [laeufe(0)[0], l7], suchen, bahn: {}, verlauf: [], jetzt: t});
	const rb = [...l.alternativen, ...l.weitere].find((o) => o.abschnitte[0].zug === 'RB 8');
	const plan = uebernehmen(r, l, rb);
	assert.deepEqual(plan.map((a) => [a.zug, a.von.name, Boolean(a.korrektur)]), [['ICE 1', 'Bahnhof A', false], ['RB 8', 'Bahnhof D', true]]);
	const l8 = {halte: [halt('D', 124), halt('E', 170)], ausfall: false, echtzeit: true};
	const nach = berechne({reise: {...r, abschnitte: plan}, laeufe: [laeufe(0)[0], l8], suchen: [], bahn: {}, verlauf: [], jetzt: t});
	assert.equal(nach.plan[0].umstieg, null);
	assert.equal(nach.inGefahr, false);
	assert.equal(nach.ankunft.ampel, 'sicher');
	// Ohne Korrektur trägt „die nehme ich“ keine Markierung.
	const l0 = berechne({reise: reise(), laeufe: laeufe(0), suchen: [{halt: H('C'), zeit: z(125), verbindungen: [{abschnitte: [leg('RB 8', 't8', false, 'C', 140, 'E', 170)]}]}], bahn: {}, verlauf: [], jetzt: t});
	const rbC = [...l0.alternativen, ...l0.weitere].find((o) => o.abschnitte[0].zug === 'RB 8');
	assert.ok(uebernehmen(reise(), l0, rbC).every((a) => !('korrektur' in a)));
});

// ---------- Task 3: Weiterfahrt, Fahrten suchen, Abrufe ----------

// Eine Verbindung aus verbindungen(): Abschnitte [zug, tripId, fern, von, ab, nach, an].
const vb = (...abschnitte) => ({abschnitte: abschnitte.map((a) => leg(...a))});
const ankunftMin = (v) => (new Date(v.abschnitte.at(-1).an) - new Date(z(0))) / MIN;

test('weiterAb: die früheste erlaubte Verbindung mit der Fahrt als erstem Zug', () => {
	const schnellGesperrt = vb(['RE 4', 't4', false, 'A', 10, 'B', 40], ['ICE 9', 't9', true, 'B', 45, 'E', 90]);
	const langsamErlaubt = vb(['RE 4', 't4', false, 'A', 10, 'B', 40], ['RB 3', 't3', false, 'B', 50, 'E', 130]);
	const andereFahrt = vb(['RE 5', 't5', false, 'A', 12, 'E', 60]);
	const erlaubt = (v) => !v.abschnitte.some((a) => a.fern);
	assert.equal(weiterAb([schnellGesperrt, andereFahrt, langsamErlaubt], 't4', erlaubt), langsamErlaubt);
	// Keine erlaubte: die schnellste überhaupt.
	assert.equal(weiterAb([langsamErlaubt, schnellGesperrt], 't4', () => false), schnellGesperrt);
	// Keine mit der Fahrt als erstem Zug.
	assert.equal(weiterAb([andereFahrt], 't4', erlaubt), null);
	assert.equal(weiterAb([], 't4', erlaubt), null);
	// Mit ausgefallenem Abschnitt zählt sie nicht.
	const ausfall = vb(['RE 4', 't4', false, 'A', 10, 'E', 50]);
	ausfall.abschnitte[0].ausfall = true;
	assert.equal(weiterAb([ausfall, langsamErlaubt], 't4', erlaubt), langsamErlaubt);
});

// Zuglauf A (Einstieg) – B – C – D – E, Ankunft je 30 min später.
const laufAE = (mehr = {}) => ({tripId: 't4', zug: 'RE 4', fern: false, ...mehr,
	halte: ['A', 'B', 'C', 'D', 'E'].map((k, i) => ({...H(k), planAn: z(i * 30), an: z(i * 30), planAb: z(i * 30 + 1), ab: z(i * 30 + 1), ausfall: false}))});

test('ueberZuglauf: unter den nächsten Halten der mit der frühesten Ankunft am Ziel', async () => {
	const gefragt = [];
	const suchen = async (h, j) => {
		gefragt.push(h.name);
		if (h.name === 'Bahnhof B') return [vb(['ICE 9', 't9', true, 'B', 35, 'Z', 100])];
		if (h.name === 'Bahnhof C') return [vb(['IC 2', 't2', true, 'C', 65, 'Z', 90]), vb(['RB 1', 'r1', false, 'C', 50, 'Z', 80])];
		return [];
	};
	const r = await ueberZuglauf(laufAE(), 0, suchen);
	assert.equal(UEBER_ZUGLAUF_MAX, 2);
	assert.deepEqual(gefragt, ['Bahnhof B', 'Bahnhof C']);
	// Ab C fährt der RB 1 vor der Ankunft des Zugs dort ab (an C: 60): Er zählt nicht.
	assert.equal(r.bisIndex, 2);
	assert.equal(ankunftMin(r.verbindung), 90);
});

test('ueberZuglauf: bleibt man in der Fahrt sitzen, zählt die Verbindung auch vor ihrer Ankunft', async () => {
	const r = await ueberZuglauf(laufAE(), 0, async (h) => h.name === 'Bahnhof B'
		? [vb(['RE 4', 't4', false, 'B', 31, 'D', 90], ['RB 1', 'r1', false, 'D', 95, 'Z', 120])] : []);
	assert.equal(r.bisIndex, 1);
	assert.equal(r.verbindung.abschnitte[0].tripId, 't4');
});

test('ueberZuglauf: ohne Ergebnis bis zum Endhalt, höchstens max Suchen, ohne Halt danach null', async () => {
	let n = 0;
	const leer = async () => { n += 1; return []; };
	assert.deepEqual(await ueberZuglauf(laufAE(), 1, leer), {bisIndex: 4, verbindung: null});
	assert.equal(n, 2);
	n = 0;
	assert.deepEqual(await ueberZuglauf(laufAE(), 0, leer, 1), {bisIndex: 4, verbindung: null});
	assert.equal(n, 1);
	// Ausgefallene Halte werden nicht abgesucht; der Endhalt ist der letzte, der nicht ausfällt.
	const l = laufAE();
	l.halte[1].ausfall = true;
	l.halte[4].ausfall = true;
	const gefragt = [];
	assert.deepEqual(await ueberZuglauf(l, 0, async (h) => { gefragt.push(h.name); return []; }), {bisIndex: 3, verbindung: null});
	assert.deepEqual(gefragt, ['Bahnhof C', 'Bahnhof D']);
	assert.equal(await ueberZuglauf(laufAE(), 4, leer), null);
	assert.equal(await ueberZuglauf(laufAE(), -1, leer), null);
});

test('einstiegIm: nach Ort und Planabfahrt, sonst nach dem Halt', () => {
	const k = {ort: ULM, planAb: z(60)};
	assert.equal(einstiegIm(lauf([STUTTGART, 0], [ULM, 60], [FRIEDRICHSHAFEN, 120]), k, ULM), 1);
	// Ohne Koordinaten: über die Halt-Kennung.
	assert.equal(einstiegIm(laufAE(), {planAb: z(99)}, null, H('C')), 2);
	assert.equal(einstiegIm(laufAE(), {planAb: z(99)}, null, null), -1);
});

test('erlaubtFuer: dieselbe Ticketprüfung wie die Alternativen der Lage', () => {
	const r = reise();
	const l = lageUm(r, 125);
	const fern = vb(['ICE 9', 't9', true, 'C', 130, 'E', 170]);
	const nah = vb(['RE 7', 't7', false, 'C', 130, 'E', 175]);
	// Sparpreis bis C, man ist in C: hinter dem Ticketziel, ein Fernzug ist ohne Ticket.
	assert.deepEqual(erlaubtFuer(r, l)(fern), {erlaubt: false, vermerk: 'Fernzug, dein Ticket gilt nur bis Bahnhof C'});
	assert.deepEqual(erlaubtFuer(r, l)(nah), {erlaubt: true, vermerk: null});
	// Ticket bis zum Ziel, Zugbindung gilt.
	const bisE = reise(false);
	assert.equal(erlaubtFuer(bisE, lageUm(bisE, 30))(vb(['ICE 9', 't9', true, 'B', 70, 'E', 150])).erlaubt, false);
	// Flexpreis: frei.
	const flex = reise(false, 'flexpreis');
	assert.equal(erlaubtFuer(flex, lageUm(flex, 30))(vb(['ICE 9', 't9', true, 'B', 70, 'E', 150])).erlaubt, true);
});

test('neuerAbschnitt: Format von uebernehmen, aus der Suche und aus einer Option', () => {
	const erwartet = {zug: 'RE 7', fern: false, tripId: 't7', von: H('C'), nach: H('E'), planAb: z(130), planAn: z(175),
		gleisAb: null, gleisAn: null, aufTicket: false, gewaehlt: true};
	assert.deepEqual(neuerAbschnitt(leg('RE 7', 't7', false, 'C', 130, 'E', 175)), erwartet);
	assert.deepEqual(neuerAbschnitt({zug: 'RE 7', fern: false, tripId: 't7', von: H('C'), nach: H('E'), planAb: z(130), ab: z(131), planAn: z(175), an: z(176)}), erwartet);
});

// Eine Quelle zum Zählen: Antworten je Art, jede Abfrage wird gemerkt.
function quelle({eintraege = [], laeufe: laeufeJe = {}, halt = null, suchen = () => []} = {}) {
	const abrufe = [];
	return {
		abrufe,
		abfahrten: async (haltId, ab) => { abrufe.push(['abfahrten', haltId]); return eintraege; },
		zuglauf: async (tripId) => { abrufe.push(['zuglauf', tripId]); return laeufeJe[tripId]; },
		haltSuchen: async (name) => { abrufe.push(['haltSuchen', name]); return halt; },
		verbindungen: async (vonId, zeit) => { abrufe.push(['verbindungen', vonId]); return suchen(vonId, zeit); },
	};
}
const SZ = {id: 'x_de:08111:6115', name: 'Stuttgart Hbf'};
const FN = {id: 'x_de:08435:7', name: 'Friedrichshafen Stadt'};
const abfahrt = (tripId, ab, richtung, zug = 'RE 4') => ({zug, nummer: null, tripId, richtung, ab: z(ab), planAb: z(ab), ausfall: false, ort: STUTTGART});
// Zuglauf über Stuttgart (Planabfahrt dort ab) zu den weiteren Orten.
const laufUeber = (ab, ...weiter) => ({zug: 'RE 4', fern: false, ausfall: false,
	halte: [{...SZ, ort: STUTTGART, planAb: z(ab), ab: z(ab)}, ...weiter.map(([name, ort], i) => ({id: null, name, ort, planAn: z(ab + 60 * (i + 1)), an: z(ab + 60 * (i + 1))}))]});
const zurFN = (ab) => laufUeber(ab, ['Ulm Hbf', ULM], ['Friedrichshafen Stadt', FRIEDRICHSHAFEN]);
const zurueck = (ab) => laufUeber(ab, ['Heilbronn Hbf', HEILBRONN]);

test('fahrtenSuchen: RE 4 im Takt – nur die Fahrt im Fenster in Richtung Ziel', async () => {
	const q = quelle({
		// Vor 150 min Richtung Ziel (längst hinter Ulm), vor 20 min Richtung Ziel, vor 5 min in Gegenrichtung.
		eintraege: [abfahrt('alt', -150, 'Friedrichshafen Stadt'), abfahrt('hin', -20, 'Friedrichshafen Stadt'), abfahrt('her', -5, 'Heilbronn Hbf')],
		laeufe: {hin: zurFN(-20), her: zurueck(-5)},
	});
	const f = await fahrtenSuchen(q, {eingabe: 're4', halt: SZ, ziel: {...FN, ort: FRIEDRICHSHAFEN}, seit: jetzt - 90 * MIN, jetzt});
	assert.deepEqual(f.map((k) => [k.tripId, k.geprueft]), [['hin', true]]);
	assert.ok(f[0].lauf.halte.length);
	assert.equal(ZUGLAEUFE_MAX, 2);
	assert.deepEqual(q.abrufe.map((a) => a[0]), ['abfahrten', 'zuglauf', 'zuglauf']);
});

test('fahrtenSuchen: gleiche Richtung teilt den Zuglauf, mehr als zwei werden nicht geholt', async () => {
	const q = quelle({
		eintraege: [abfahrt('a', -80, 'Friedrichshafen Stadt'), abfahrt('b', -20, 'Friedrichshafen Stadt'), abfahrt('c', -10, 'Heilbronn Hbf'),
			abfahrt('d', -30, 'Ulm Hbf'), abfahrt('e', -85, 'Tübingen Hbf')],
		laeufe: {b: zurFN(-20), c: zurueck(-10)},
	});
	const f = await fahrtenSuchen(q, {eingabe: 'RE 4', halt: SZ, ziel: {...FN, ort: FRIEDRICHSHAFEN}, seit: jetzt - 90 * MIN, jetzt});
	// Geholt wird für die Fahrten nahe an jetzt: c (Gegenrichtung) und b. a fährt wie b (gleiche Richtung), d endet an einem
	// späteren Halt von b. e lässt sich nicht mehr prüfen und bleibt zur Wahl.
	assert.deepEqual(f.map((k) => [k.tripId, k.geprueft]), [['e', false], ['a', true], ['d', true], ['b', true]]);
	assert.deepEqual(q.abrufe.filter((a) => a[0] === 'zuglauf').map((a) => a[1]), ['c', 'b']);
	assert.ok(f.find((k) => k.tripId === 'b').lauf.halte.length);
	assert.equal(f.find((k) => k.tripId === 'a').lauf, null);
});

test('fahrtenSuchen: Ort des Ziels aus dem Zuglauf, sonst einmal über den Namen', async () => {
	const eintraege = [abfahrt('hin', -20, 'Friedrichshafen Stadt')];
	// Das Ziel steht im Zuglauf: keine Suche nach dem Namen.
	let q = quelle({eintraege, laeufe: {hin: zurFN(-20)}});
	assert.equal((await fahrtenSuchen(q, {eingabe: 'RE 4', halt: SZ, ziel: FN, seit: jetzt - 90 * MIN, jetzt})).length, 1);
	assert.deepEqual(q.abrufe.map((a) => a[0]), ['abfahrten', 'zuglauf']);
	// Nicht im Zuglauf: einmal haltSuchen. Die Gegenrichtung fällt dann heraus.
	q = quelle({eintraege: [abfahrt('her', -5, 'Heilbronn Hbf')], laeufe: {her: zurueck(-5)}, halt: {...FN, ort: FRIEDRICHSHAFEN}});
	assert.deepEqual(await fahrtenSuchen(q, {eingabe: 'RE 4', halt: SZ, ziel: FN, seit: jetzt - 90 * MIN, jetzt}), []);
	assert.deepEqual(q.abrufe.map((a) => a[0]), ['abfahrten', 'zuglauf', 'haltSuchen']);
	// Kein Treffer an der Tafel: kein Zuglauf.
	q = quelle({eintraege});
	assert.deepEqual(await fahrtenSuchen(q, {eingabe: 'ICE 5', halt: SZ, ziel: FN, seit: jetzt - 90 * MIN, jetzt}), []);
	assert.deepEqual(q.abrufe.map((a) => a[0]), ['abfahrten']);
});

const fahrt = {zug: 'RE 4', tripId: 't4', planAb: z(1), ab: z(3), ort: null};
const erlaubtAlle = () => ({erlaubt: true});

test('weiterMitFahrt: die Suche ab dem Halt liefert die Fahrt als ersten Zug', async () => {
	const q = quelle({suchen: () => [vb(['RE 4', 't4', false, 'A', 1, 'C', 60], ['RB 1', 'r1', false, 'C', 70, 'Z', 100])]});
	const neue = await weiterMitFahrt(q, {fahrt, halt: H('A'), lauf: null, erlaubt: erlaubtAlle});
	assert.deepEqual(neue.map((a) => [a.zug, a.von.name, a.nach.name]), [['RE 4', 'Bahnhof A', 'Bahnhof C'], ['RB 1', 'Bahnhof C', 'Bahnhof Z']]);
	assert.deepEqual(q.abrufe.map((a) => a[0]), ['verbindungen']);
});

test('weiterMitFahrt: sonst über den Zuglauf, bis zum Halt mit der frühesten Ankunft', async () => {
	const q = quelle({laeufe: {t4: laufAE()}, suchen: (von) => von === H('A').id ? [vb(['ICE 9', 't9', true, 'A', 20, 'Z', 80])]
		: von === H('B').id ? [vb(['RE 4', 't4', false, 'B', 31, 'C', 60], ['IC 2', 'i2', true, 'C', 65, 'Z', 95])]
		: [vb(['RB 1', 'r1', false, 'C', 70, 'Z', 120])]});
	const neue = await weiterMitFahrt(q, {fahrt, halt: H('A'), lauf: null, erlaubt: erlaubtAlle});
	// Ab B bleibt man im RE 4 bis C: ein Abschnitt RE 4 von A bis C, dann der IC.
	assert.deepEqual(neue.map((a) => [a.zug, a.von.name, a.nach.name, a.planAb, a.planAn]),
		[['RE 4', 'Bahnhof A', 'Bahnhof C', z(1), z(60)], ['IC 2', 'Bahnhof C', 'Bahnhof Z', z(65), z(95)]]);
	assert.deepEqual(q.abrufe.map((a) => a[0]), ['verbindungen', 'zuglauf', 'verbindungen', 'verbindungen']);
	// Ohne Ergebnis: die Fahrt bis zu ihrem Endhalt.
	const leer = quelle({laeufe: {t4: laufAE()}});
	const bisEnde = await weiterMitFahrt(leer, {fahrt, halt: H('A'), lauf: laufAE(), erlaubt: erlaubtAlle});
	assert.deepEqual(bisEnde.map((a) => [a.zug, a.tripId, a.von.name, a.nach.name, a.planAn]), [['RE 4', 't4', 'Bahnhof A', 'Bahnhof E', z(120)]]);
	assert.deepEqual(leer.abrufe.map((a) => a[0]), ['verbindungen', 'verbindungen', 'verbindungen']);
	// Einstieg nicht im Zuglauf: null, kein leerer Plan.
	assert.equal(await weiterMitFahrt(quelle(), {fahrt: {...fahrt, planAb: z(99), ab: z(99)}, halt: H('Q'), lauf: laufAE(), erlaubt: erlaubtAlle}), null);
});

function messenFake(antworten = {}) {
	const gemessen = [];
	return {gemessen, messen: async (fn) => {
		gemessen.push(fn);
		try { return {ok: true, ms: 1, daten: await fn(new AbortController().signal)}; } catch (e) { return {ok: false, ms: 1, fehler: e.message, status: 503}; }
	}};
}

test('korrekturQuelle: alles über messen, Suchen aufs Tagesbudget, Fehler werfen', async () => {
	const {gemessen, messen} = messenFake();
	let gezaehlt = 0;
	const aufrufe = [];
	const q = korrekturQuelle({
		messen, suchenZaehlen: async (n) => { gezaehlt += n; },
		abfahrten: async (h, ab, s) => { aufrufe.push(['abfahrten', h, ab, s]); return []; },
		zuglauf: async (t, s) => { aufrufe.push(['zuglauf', t, s]); return {halte: []}; },
		haltSuchen: async (n, s) => { aufrufe.push(['haltSuchen', n, s]); return null; },
		verbindungen: async (von, nach, zeit, anzahl, s) => { aufrufe.push(['verbindungen', von, nach, zeit, anzahl, s]); throw new Error('HTTP 503'); },
	}, H('E'));
	assert.equal(q.rest, KORREKTUR_ABRUFE_MAX);
	assert.equal(KORREKTUR_ABRUFE_MAX, 6);
	await q.abfahrten('h', 5);
	await q.zuglauf('t');
	await q.haltSuchen('n');
	await assert.rejects(q.verbindungen('v', 7), QuelleFehler);
	assert.deepEqual(aufrufe.map((a) => a.map((x) => x instanceof AbortSignal ? 'signal' : x)), [['abfahrten', 'h', 5, 'signal'], ['zuglauf', 't', 'signal'], ['haltSuchen', 'n', 'signal'],
		['verbindungen', 'v', H('E').id, 7, 6, 'signal']]);
	assert.equal(gemessen.length, 4);
	assert.equal(gezaehlt, 1);
	assert.equal(q.rest, 2);
	await q.zuglauf('t');
	await q.zuglauf('t');
	// Mehr als erlaubt: kein Abruf mehr.
	await assert.rejects(q.zuglauf('t'), QuelleFehler);
	assert.equal(gemessen.length, 6);
});

test('Abrufe je Korrektur: höchstens 6, auch im ungünstigsten Fall', async () => {
	const {gemessen, messen} = messenFake();
	const roh = quelle({
		eintraege: [abfahrt('hin', -20, 'Friedrichshafen Stadt'), abfahrt('her', -5, 'Heilbronn Hbf')],
		// Das Ziel steht in keinem Zuglauf, die Suche ab dem Einstieg kennt die Fahrt nicht.
		laeufe: {hin: laufUeber(-20, ['Ulm Hbf', ULM], ['Ravensburg', '47.78,9.61']), her: zurueck(-5)},
		halt: {...FN, ort: FRIEDRICHSHAFEN},
	});
	const q = korrekturQuelle({messen, suchenZaehlen: async () => {}, abfahrten: roh.abfahrten, zuglauf: roh.zuglauf, haltSuchen: roh.haltSuchen,
		verbindungen: async (von) => roh.verbindungen(von)}, FN);
	const f = await fahrtenSuchen(q, {eingabe: 'RE 4', halt: SZ, ziel: FN, seit: jetzt - 90 * MIN, jetzt});
	assert.deepEqual(f.map((k) => k.tripId), ['hin']);
	const neue = await weiterMitFahrt(q, {fahrt: f[0], halt: SZ, lauf: f[0].lauf, erlaubt: erlaubtAlle});
	assert.deepEqual(neue.map((a) => [a.zug, a.nach.name]), [['RE 4', 'Ravensburg']]);
	assert.equal(gemessen.length, 6);
	assert.deepEqual(roh.abrufe.map((a) => a[0]), ['abfahrten', 'zuglauf', 'zuglauf', 'haltSuchen', 'verbindungen', 'verbindungen']);
});

test('korrekturAntwort: „ja“ nur, wenn die Korrektur genau den gefragten Zug nennt', () => {
	const plan = [{zug: 'ICE 1', planAb: z(2), tripId: 't1'}, {zug: 'RE 2', planAb: z(135), tripId: 't2'}];
	const frage = {schluessel: `RE 2@${z(135)}`, art: 'umstieg', zug: 'RE 2'};
	assert.equal(korrekturAntwort(frage, {plan}, {zug: 'RE 2', planAb: z(135), tripId: 't2'}), 'ja');
	// Gleiche Fahrt unter anderem Namen (Suche: Zugnummer in Klammern).
	assert.equal(korrekturAntwort(frage, {plan}, {zug: 'RE2 (4711)', planAb: z(135), tripId: 't2'}), 'ja');
	// Derselbe Zugname eine Stunde später: nein.
	assert.equal(korrekturAntwort(frage, {plan}, {zug: 'RE 2', planAb: z(195), tripId: 't2b'}), 'nein');
	assert.equal(korrekturAntwort(frage, {plan}, {zug: 'RE 7', planAb: z(140), tripId: 't7'}), 'nein');
	// Frage nach der Weiterfahrt: deren Zug steht in der gemerkten Wahl.
	const weiter = {schluessel: `IC 5@${z(150)}`, art: 'weiter', zug: 'IC 5'};
	const fragen = {[weiter.schluessel]: {art: 'weiter', zug: 'IC 5', wahl: {abschnitte: [{zug: 'IC 5', tripId: 'i5'}]}}};
	assert.equal(korrekturAntwort(weiter, {plan, fragen}, {zug: 'IC 5', planAb: z(151), tripId: 'i5'}), 'ja');
	assert.equal(korrekturAntwort(weiter, {plan, fragen}, {zug: 'IC 6', planAb: z(150), tripId: 'i6'}), 'nein');
	assert.equal(korrekturAntwort(null, {plan}, {zug: 'RE 2'}), null);
});

test('bahnhofVerbindungen: ohne Ausfall, Flix und schon Abgefahrenes; Kennung je Zugfolge', () => {
	const ok = vb(['RE 7', 't7', false, 'C', 40, 'E', 90]);
	const weg = vb(['RE 8', 't8', false, 'C', -10, 'E', 70]);
	const flix = vb(['FLX 10', 'f1', true, 'C', 45, 'E', 80]);
	const aus = vb(['RE 9', 't9', false, 'C', 50, 'E', 95]);
	aus.abschnitte[0].ausfall = true;
	assert.deepEqual(bahnhofVerbindungen([weg, ok, flix, aus, {abschnitte: []}], jetzt), [ok]);
	assert.equal(verbindungKennung(vb(['RE 7', 't7', false, 'C', 40, 'D', 60], ['RB 1', 'r1', false, 'D', 65, 'E', 90])), `t7+r1@${z(40)}`);
});

test('haltEingabe: gekürzt, ohne Id kein Halt', () => {
	assert.deepEqual(haltEingabe('  x_de:1:2 ', ' Ulm Hbf '), {id: 'x_de:1:2', name: 'Ulm Hbf'});
	assert.equal(haltEingabe('', 'Ulm'), null);
	assert.equal(haltEingabe(null, null), null);
	assert.equal(haltEingabe('a'.repeat(500), 'b'.repeat(500)).id.length, 200);
	assert.equal([...haltEingabe('x', 'ü'.repeat(500)).name].length, 80);
});

// ---------- Nach dem Review ----------

test('inRichtung: die nächste Annäherung ans Ziel nach dem Einstieg entscheidet', () => {
	const HBF = '48.7848,9.1832', STADTMITTE = '48.7766,9.1717', FEUERSEE = '48.7735,9.1640', SCHWAB = '48.7730,9.1620',
		UNI = '48.7458,9.1063', VAIHINGEN = '48.7254,9.1074', NAH = '48.7770,9.1900', NORDBF = '48.7990,9.1920', FEUERBACH = '48.8130,9.1690';
	const k = {ort: HBF, planAb: z(0)};
	const sbahn = lauf([HBF, 0], [STADTMITTE, 2], [FEUERSEE, 4], [SCHWAB, 5], [UNI, 10], [VAIHINGEN, 13]);
	// Ziel 2 km entfernt an der Strecke: Der Zug kommt hin, auch wenn er danach weiterfährt.
	assert.equal(inRichtung(k, sbahn, HBF, SCHWAB), true);
	// Gegenrichtung zum nahen Ziel.
	assert.equal(inRichtung(k, lauf([HBF, 0], [NORDBF, 3], [FEUERBACH, 6]), HBF, SCHWAB), false);
	// Kurzer Sprung knapp 1 km näher an ein 70 km fernes Ziel, die Strecke führt aber weg: nicht in Richtung.
	assert.ok(abstandKm(NAH, ULM) < abstandKm(HBF, ULM));
	assert.equal(inRichtung(k, lauf([HBF, 0], [NAH, 2], [SCHWAB, 4], [VAIHINGEN, 12]), HBF, ULM), false);
	// RE Stuttgart → Ulm mit Ziel Friedrichshafen.
	assert.equal(inRichtung({ort: STUTTGART, planAb: z(0)}, lauf([STUTTGART, 0], [ULM, 60]), STUTTGART, FRIEDRICHSHAFEN), true);
	// Erst über 5 km weg vom Ziel, dann an ihm vorbei.
	assert.ok(abstandKm(VAIHINGEN, HBF) > 5 && abstandKm(VAIHINGEN, ULM) > abstandKm(HBF, ULM));
	assert.equal(inRichtung(k, lauf([HBF, 0], [VAIHINGEN, 12], [STUTTGART, 30], [ULM, 90]), HBF, ULM), true);
	// Ohne Ort an den folgenden Halten: true; endet der Zug am Einstieg: false.
	assert.equal(inRichtung(k, lauf([HBF, 0], [undefined, 5]), HBF, ULM), true);
	assert.equal(inRichtung(k, lauf([HBF, 0]), HBF, ULM), false);
});

test('imFenster: Abfahrt (Echtzeit vor Plan) zwischen seit und jetzt + 10 min', () => {
	const seit = jetzt - 90 * MIN;
	assert.equal(imFenster({ab: z(-20), planAb: z(-25)}, {seit, jetzt}), true);
	assert.equal(imFenster({ab: null, planAb: z(10)}, {seit, jetzt}), true);
	assert.equal(imFenster({ab: z(11), planAb: z(5)}, {seit, jetzt}), false);
	assert.equal(imFenster({ab: z(-91)}, {seit, jetzt}), false);
	assert.equal(imFenster({}, {seit, jetzt}), false);
	assert.equal(imFenster(null, {seit, jetzt}), false);
});

test('fahrtAmHalt: die Fahrt aus der Auswahl, nur im Fenster und in Richtung Ziel', () => {
	const seit = jetzt - 90 * MIN;
	const l = zurFN(-20);
	const f = fahrtAmHalt(l, SZ, {seit, jetzt, ziel: FN, tripId: 'hin'});
	assert.deepEqual(f, {zug: 'RE 4', tripId: 'hin', planAb: z(-20), ab: z(-20), ort: STUTTGART});
	// Außerhalb des Fensters, Gegenrichtung (Ziel im Zuglauf nicht, aber mit Ort), Halt nicht im Lauf, ausgefallen.
	assert.equal(fahrtAmHalt(zurFN(-150), SZ, {seit, jetzt, ziel: FN, tripId: 'x'}), null);
	assert.equal(fahrtAmHalt(zurueck(-5), SZ, {seit, jetzt, ziel: {...FN, ort: FRIEDRICHSHAFEN}, tripId: 'x'}), null);
	assert.equal(fahrtAmHalt(l, {id: 'x_de:09162:100', name: 'München Hbf'}, {seit, jetzt, ziel: FN, tripId: 'x'}), null);
	const aus = zurFN(-20);
	aus.halte[0].ausfall = true;
	assert.equal(fahrtAmHalt(aus, SZ, {seit, jetzt, ziel: FN, tripId: 'x'}), null);
	// Die ganze Fahrt fällt aus, auch wenn der Halt selbst nicht so markiert ist.
	assert.equal(fahrtAmHalt({...zurFN(-20), ausfall: true}, SZ, {seit, jetzt, ziel: FN, tripId: 'x'}), null);
	// Ohne Ort des Ziels lässt sich die Richtung nicht prüfen: Sie gilt.
	assert.equal(fahrtAmHalt(zurueck(-5), SZ, {seit, jetzt, ziel: FN, tripId: 'x'})?.tripId, 'x');
});

test('fahrtAmHalt: hält der Zug unter anderer Id und anderem Namen, finden ihn Planabfahrt und Ort der Auswahl', () => {
	const seit = jetzt - 90 * MIN;
	const l = zurFN(-20);
	Object.assign(l.halte[0], {id: 'x_de:08111:6118:1:102', name: 'Hauptbahnhof (tief)'});
	const wie = {seit, jetzt, ziel: FN, tripId: 'hin'};
	assert.equal(fahrtAmHalt(l, SZ, wie), null);
	const f = fahrtAmHalt(l, SZ, {...wie, planAb: z(-20), ort: STUTTGART});
	assert.deepEqual(f, {zug: 'RE 4', tripId: 'hin', planAb: z(-20), ab: z(-20), ort: STUTTGART});
	// Ein Ort fern von jedem Halt: nichts, auch wenn Id oder Name passten.
	assert.equal(fahrtAmHalt(zurFN(-20), SZ, {...wie, planAb: z(-20), ort: '52.5,13.4'}), null);
	// Fenster und Richtung gelten auch für den so gefundenen Halt.
	assert.equal(fahrtAmHalt(l, SZ, {...wie, seit: jetzt - 10 * MIN, planAb: z(-20), ort: STUTTGART}), null);
	const rueck = zurueck(-5);
	Object.assign(rueck.halte[0], {id: 'x_de:08111:6118:1:102', name: 'Hauptbahnhof (tief)'});
	assert.equal(fahrtAmHalt(rueck, SZ, {...wie, ziel: {...FN, ort: FRIEDRICHSHAFEN}, planAb: z(-5), ort: rueck.halte[0].ort}), null);
});

test('fahrtHinweis: Planabfahrt und Ort aus dem Formular nur, wenn sie so aussehen', () => {
	assert.deepEqual(fahrtHinweis('2026-12-23T01:35:00Z', '48.785,9.183'), {planAb: '2026-12-23T01:35:00Z', ort: '48.785,9.183'});
	assert.equal(fahrtHinweis('2026-12-23T02:35:00+01:00', '-3,-70.5').planAb, '2026-12-23T02:35:00+01:00');
	for (const t of [null, '', 'morgen', '2026', '2026-13-45T99:99:00Z', '2026-12-23T01:35:00Z<x>']) assert.equal(fahrtHinweis(t, null).planAb, null, String(t));
	for (const o of [null, '', '48.785', 'a,b', '48,9,1', '91,9', '48,181', ' 48,9', '1e1,9']) assert.equal(fahrtHinweis(null, o).ort, null, String(o));
});

test('weiterMitFahrt: ohne Abfahrtszeit kein Plan und keine Suche; Halte ohne Zeit werden nicht abgesucht', async () => {
	const q = quelle();
	assert.equal(await weiterMitFahrt(q, {fahrt: {...fahrt, ab: null, planAb: null}, halt: H('A'), lauf: laufAE(), erlaubt: erlaubtAlle}), null);
	assert.deepEqual(q.abrufe, []);
	const l = laufAE();
	for (const k of ['an', 'planAn', 'ab', 'planAb']) l.halte[1][k] = null;
	const gefragt = [];
	await ueberZuglauf(l, 0, async (h) => { gefragt.push(h.name); return []; });
	assert.deepEqual(gefragt, ['Bahnhof C', 'Bahnhof D']);
});

test('korrekturQuelle: ein Zeitbudget für alle Abrufe, danach wirft sie', async () => {
	assert.equal(KORREKTUR_FRIST_MS, 25_000);
	const {messen} = messenFake();
	let gezaehlt = 0, signale = [];
	// Eine langsame Quelle, die das Signal nicht beachtet.
	const langsam = (ms, wert) => new Promise((ja) => setTimeout(() => ja(wert), ms));
	const q = korrekturQuelle({
		messen, suchenZaehlen: async (n) => { gezaehlt += n; },
		abfahrten: async (h, ab, s) => { signale.push(s); return langsam(10, []); },
		zuglauf: async (t, s) => { signale.push(s); return langsam(200, {halte: []}); },
		haltSuchen: async () => null,
		verbindungen: async (v, n, z, a, s) => langsam(200, []),
	}, H('E'), {fristMs: 60});
	assert.deepEqual(await q.abfahrten('h', 1), []);
	const start = Date.now();
	await assert.rejects(q.zuglauf('t'), QuelleFehler);
	assert.ok(Date.now() - start < 150, 'wartet nicht auf die langsame Quelle');
	// Das Signal der Quelle trägt die Frist mit.
	assert.ok(signale.every((s) => s instanceof AbortSignal));
	// Nach Ablauf beginnt kein Abruf mehr, auch keine Suche, und es wird nichts gezählt.
	await assert.rejects(q.verbindungen('v', 1), QuelleFehler);
	assert.equal(gezaehlt, 0);
});

test('korrekturQuelle: eine begonnene Suche, die die Frist abbricht, zählt aufs Tagesbudget', async () => {
	const {messen} = messenFake();
	let gezaehlt = 0;
	const q = korrekturQuelle({
		messen, suchenZaehlen: async (n) => { await new Promise((ja) => setTimeout(ja, 5)); gezaehlt += n; },
		abfahrten: async () => [], zuglauf: async () => ({halte: []}), haltSuchen: async () => null,
		verbindungen: async () => new Promise((ja) => setTimeout(() => ja([]), 300)),
	}, H('E'), {fristMs: 40});
	const start = Date.now();
	await assert.rejects(q.verbindungen('v', 1), QuelleFehler);
	assert.ok(Date.now() - start < 200);
	assert.equal(gezaehlt, 1);
	assert.equal(q.rest, KORREKTUR_ABRUFE_MAX - 1);
});

test('bahnhofSuche: eine Suche ab dem Bahnhof, gefiltert wie bahnhofVerbindungen (Seite und Aktion teilen sie)', async () => {
	const ok = vb(['RE 7', 't7', false, 'C', 40, 'E', 90]);
	const weg = vb(['RE 8', 't8', false, 'C', -10, 'E', 70]);
	const aufrufe = [];
	const quelle = {verbindungen: async (id, zeit) => { aufrufe.push([id, zeit]); return [weg, ok]; }};
	assert.deepEqual(await bahnhofSuche(quelle, {id: 'x_de:C'}, jetzt), [ok]);
	assert.deepEqual(aufrufe, [['x_de:C', jetzt]]);
});

test('bahnhofZeilen: erlaubte und gesperrte getrennt, je mit ihrer Stelle in der Liste; ohne Lage alle erlaubt', () => {
	const a = vb(['RE 7', 't7', false, 'C', 40, 'E', 90]);
	const b = vb(['ICE 5', 'i5', true, 'C', 45, 'E', 80]);
	const c = vb(['RE 9', 't9', false, 'C', 50, 'E', 95]);
	const pruefen = (v) => v.abschnitte[0].fern ? {erlaubt: false, vermerk: 'Zugbindung gilt'} : {erlaubt: true, vermerk: null};
	assert.deepEqual(bahnhofZeilen([a, b, c], pruefen), {
		erlaubt: [{v: a, i: 0, e: {erlaubt: true, vermerk: null}}, {v: c, i: 2, e: {erlaubt: true, vermerk: null}}],
		gesperrt: [{v: b, i: 1, e: {erlaubt: false, vermerk: 'Zugbindung gilt'}}],
	});
	assert.deepEqual(bahnhofZeilen([a, b], null), {
		erlaubt: [{v: a, i: 0, e: {erlaubt: true, vermerk: null}}, {v: b, i: 1, e: {erlaubt: true, vermerk: null}}], gesperrt: [],
	});
	assert.deepEqual(bahnhofZeilen([], pruefen), {erlaubt: [], gesperrt: []});
});

test('woandersVorbelegung: Einstieg aus der Adresse vor der Vermutung; am Bahnhof gewählter Bahnhof, dann Einstieg, dann Vermutung', () => {
	const B = {id: 'b', name: 'Ulm'}, E = {id: 'e', name: 'Stuttgart'}, V = {id: 'v', name: 'Plochingen'};
	assert.deepEqual(woandersVorbelegung({bahnhof: B, halt: E, vermutet: V}), {einstieg: E, amBahnhof: B});
	assert.deepEqual(woandersVorbelegung({bahnhof: null, halt: E, vermutet: V}), {einstieg: E, amBahnhof: E});
	assert.deepEqual(woandersVorbelegung({bahnhof: B, halt: null, vermutet: V}), {einstieg: V, amBahnhof: B});
	assert.deepEqual(woandersVorbelegung({bahnhof: null, halt: null, vermutet: V}), {einstieg: V, amBahnhof: V});
	assert.deepEqual(woandersVorbelegung({bahnhof: null, halt: null, vermutet: null}), {einstieg: null, amBahnhof: null});
});

test('korrekturQuelle: lässt sich die Suche nicht zählen, gilt die Antwort trotzdem', async (t) => {
	const {messen} = messenFake();
	const fehler = t.mock.method(console, 'error', () => {});
	const v = [{abschnitte: []}];
	const q = korrekturQuelle({
		messen, suchenZaehlen: async () => { throw new Error('Datenbank weg'); },
		abfahrten: async () => [], zuglauf: async () => ({halte: []}), haltSuchen: async () => null,
		verbindungen: async () => v,
	}, H('E'));
	assert.equal(await q.verbindungen('v', 1), v);
	// Auch ein Fehler beim Aufruf selbst (nicht erst im Versprechen) bleibt drinnen.
	const q2 = korrekturQuelle({
		messen, suchenZaehlen: () => { throw new Error('sofort'); },
		abfahrten: async () => [], zuglauf: async () => ({halte: []}), haltSuchen: async () => null,
		verbindungen: async () => v,
	}, H('E'));
	assert.equal(await q2.verbindungen('v', 1), v);
	assert.equal(fehler.mock.callCount(), 2);
});

test('korrekturZeit: Runde, Abrufe und zweite Runde passen zusammen in den Zeitrahmen', () => {
	assert.equal(KORREKTUR_GESAMT_MS, 55_000);
	assert.equal(KORREKTUR_RUNDE_MS, 20_000);
	assert.equal(KORREKTUR_NACHRUNDE_MS, 20_000);
	// Längste Runde, längste Abrufe, Reserve für die zweite Runde: höchstens der Zeitrahmen, unter maxDuration 60.
	assert.ok(KORREKTUR_RUNDE_MS + KORREKTUR_FRIST_MS + KORREKTUR_NACHRUNDE_MS >= KORREKTUR_GESAMT_MS);
	assert.ok(KORREKTUR_GESAMT_MS <= 55_000);
	const start = 1_000_000;
	// Gleich am Anfang: volle Runde, volle Frist.
	assert.deepEqual(korrekturZeit({start, jetzt: start}), {rundeMs: 20_000, fristMs: 25_000, speichernErlaubt: true, seiteErlaubt: true});
	// Nach einer langen Runde: Die Frist ist kürzer, damit die zweite Runde noch Platz hat.
	assert.deepEqual(korrekturZeit({start, jetzt: start + 20_000}), {rundeMs: 15_000, fristMs: 15_000, speichernErlaubt: true, seiteErlaubt: true});
	// Nach den Abrufen (Frist voll ausgeschöpft): Speichern geht noch.
	assert.equal(korrekturZeit({start, jetzt: start + 35_000}).speichernErlaubt, true);
	// Mehr verbraucht, als für die zweite Runde übrig bliebe: nicht speichern, keine Abrufe mehr.
	assert.deepEqual(korrekturZeit({start, jetzt: start + 36_000}), {rundeMs: 0, fristMs: 0, speichernErlaubt: false, seiteErlaubt: false});
	// Die Summe bleibt im Rahmen, wann immer gemessen wird.
	for (const t of [0, 5_000, 20_000, 30_000, 34_999]) {
		const z = korrekturZeit({start, jetzt: start + t});
		assert.ok(t + z.fristMs + KORREKTUR_NACHRUNDE_MS <= KORREKTUR_GESAMT_MS, String(t));
	}
	// Eine Uhr, die rückwärts geht, gibt nicht mehr als den Rahmen.
	assert.deepEqual(korrekturZeit({start, jetzt: start - 5_000}), {rundeMs: 20_000, fristMs: 25_000, speichernErlaubt: true, seiteErlaubt: true});
});

test('mitFrist: Eine langsame Runde ergibt nach der Frist den Ersatzwert (die Aktion zeigt dann den Fehlersatz)', async () => {
	let fertig = false;
	const langsam = new Promise((ja) => setTimeout(() => { fertig = true; ja({lage: 1}); }, 300));
	const start = Date.now();
	assert.equal(await mitFrist(langsam, 20, null), null);
	assert.ok(Date.now() - start < 200);
	assert.equal(fertig, false);
	assert.deepEqual(await mitFrist(Promise.resolve({lage: 2}), 1000, null), {lage: 2});
	await assert.rejects(mitFrist(Promise.reject(new Error('kaputt')), 1000, null), /kaputt/);
	// Ohne Zeit: sofort der Ersatzwert.
	assert.equal(await mitFrist(new Promise(() => {}), 0, 'zeit'), 'zeit');
	await langsam;
});

test('woandersAdresse: das Blatt mit Zug, Halt und Zustand, nie „null“ in der Adresse', () => {
	assert.equal(woandersAdresse('r1', {}, null), '/reise/r1/woanders');
	assert.equal(woandersAdresse('r1', {zug: 'RE 4', halt: {id: 'x_de:1', name: 'Ulm Hbf'}}, 'wahl'), '/reise/r1/woanders?zug=RE+4&halt=x_de%3A1&name=Ulm+Hbf&wahl=1');
	assert.equal(woandersAdresse('r1', {zug: 'RE 4', halt: {id: 'x_de:1', name: null}}, 'fehler'), '/reise/r1/woanders?zug=RE+4&halt=x_de%3A1&fehler=1');
	// Ohne Id kein Halt; die Auswahl braucht ihn, also steht dann nur der Zug da (die Seite bittet um den Bahnhof).
	const ohneId = woandersAdresse('r1', {zug: 'RE 4', halt: {id: null, name: 'Ulm Hbf'}}, 'wahl');
	assert.equal(ohneId, '/reise/r1/woanders?zug=RE+4');
	assert.ok(!ohneId.includes('null'));
	assert.equal(woandersAdresse('r1', {zug: 'RE 4', halt: null}, 'fehler'), '/reise/r1/woanders?zug=RE+4&fehler=1');
	assert.equal(woandersAdresse('r1', {zug: 'RE 4', halt: {id: 'x_de:1', name: 'Ulm Hbf'}}, 'geaendert'), '/reise/r1/woanders?zug=RE+4&halt=x_de%3A1&name=Ulm+Hbf&geaendert=1');
});

test('optionHalt: der Bahnhof einer Option für die Auswahl, mit Id', () => {
	const von = {id: 'x_de:2', name: 'Ulm Hbf'};
	assert.deepEqual(optionHalt({ausstieg: {id: 'x_de:1', name: 'Ulm'}, abschnitte: [{von}]}), {id: 'x_de:1', name: 'Ulm'});
	assert.deepEqual(optionHalt({ausstieg: {id: null, name: 'Ulm'}, abschnitte: [{von}]}), von);
	assert.equal(optionHalt({ausstieg: {id: null, name: 'Ulm'}, abschnitte: [{von: {name: 'Ulm Hbf'}}]}), null);
	assert.equal(optionHalt(null), null);
});

test('korrekturZeit: zu einer Seite, die live sucht, nur, wenn ihre Frist und das Laden noch in den Zeitrahmen passen', () => {
	assert.equal(KORREKTUR_SEITE_FRIST_MS, 15_000);
	assert.equal(KORREKTUR_SEITE_RAND_MS, 5_000);
	// Die Seite sucht kürzer als die Aktion.
	assert.ok(KORREKTUR_SEITE_FRIST_MS < KORREKTUR_FRIST_MS);
	const start = 1_000_000;
	// Gleich nach der Runde (bekannter Zug, mehrere): Platz für die Seite.
	assert.equal(korrekturZeit({start, jetzt: start + KORREKTUR_RUNDE_MS}).seiteErlaubt, true);
	// Längste Runde, dann die Abrufe bis zu ihrer Frist (die Aktion bekommt 15 s): gerade noch Platz.
	const nachAbrufen = KORREKTUR_RUNDE_MS + korrekturZeit({start, jetzt: start + KORREKTUR_RUNDE_MS}).fristMs;
	assert.equal(nachAbrufen, 35_000);
	assert.equal(korrekturZeit({start, jetzt: start + nachAbrufen}).seiteErlaubt, true);
	// Eine Millisekunde mehr: kein Platz, die Aktion leitet zur Seite mit fehler.
	assert.equal(korrekturZeit({start, jetzt: start + nachAbrufen + 1}).seiteErlaubt, false);
	assert.equal(korrekturZeit({start, jetzt: start + 50_000}).seiteErlaubt, false);
	// Wann immer erlaubt: bisher + Laden der Seite + ihre Frist höchstens der Zeitrahmen.
	for (const t of [0, 10_000, 20_000, 30_000, 35_000, 35_001, 40_000]) {
		if (korrekturZeit({start, jetzt: start + t}).seiteErlaubt) assert.ok(t + KORREKTUR_SEITE_RAND_MS + KORREKTUR_SEITE_FRIST_MS <= KORREKTUR_GESAMT_MS, String(t));
	}
});

test('bahnhofAdresse: „Am Bahnhof“ mit Bahnhof und Name, auf Wunsch mit Zustand', () => {
	assert.equal(bahnhofAdresse('r1', {id: 'x_de:1', name: 'Ulm Hbf'}), '/reise/r1/woanders?bahnhof=x_de%3A1&name=Ulm+Hbf');
	assert.equal(bahnhofAdresse('r1', {id: 'x_de:1', name: null}, 'fehler'), '/reise/r1/woanders?bahnhof=x_de%3A1&fehler=1');
	assert.equal(bahnhofAdresse('r1', {id: 'x_de:1', name: 'Ulm Hbf'}, 'geaendert'), '/reise/r1/woanders?bahnhof=x_de%3A1&name=Ulm+Hbf&geaendert=1');
});

test('woandersAdresse: Auswahl und fehler zusammen, die Auswahl nur mit Halt', () => {
	const ulm = {id: 'x_de:1', name: 'Ulm Hbf'};
	assert.equal(woandersAdresse('r1', {zug: 'RE 4', halt: ulm}, ['wahl', 'fehler']), '/reise/r1/woanders?zug=RE+4&halt=x_de%3A1&name=Ulm+Hbf&wahl=1&fehler=1');
	assert.equal(woandersAdresse('r1', {zug: 'RE 4', halt: null}, ['wahl', 'fehler']), '/reise/r1/woanders?zug=RE+4&fehler=1');
});

test('zurueckAdresse: Reicht die Zeit nicht für die Suche der Seite, steht dort fehler statt der Suche', () => {
	const ulm = {id: 'x_de:1', name: 'Ulm Hbf'};
	const mit = {seiteErlaubt: true};
	const ohne = {seiteErlaubt: false};
	// Auswahl (sucht live).
	assert.equal(zurueckAdresse('r1', {zug: 'RE 4', halt: ulm}, 'wahl', mit), woandersAdresse('r1', {zug: 'RE 4', halt: ulm}, 'wahl'));
	assert.equal(zurueckAdresse('r1', {zug: 'RE 4', halt: ulm}, 'wahl', ohne), woandersAdresse('r1', {zug: 'RE 4', halt: ulm}, ['wahl', 'fehler']));
	// Ohne Halt keine Auswahl, also auch keine Suche: wie woandersAdresse.
	assert.equal(zurueckAdresse('r1', {zug: 'RE 4', halt: null}, 'wahl', ohne), '/reise/r1/woanders?zug=RE+4');
	// Was nicht sucht, bleibt.
	for (const z of ['kein', 'fehler', 'geaendert', null]) {
		assert.equal(zurueckAdresse('r1', {zug: 'RE 4', halt: ulm}, z, ohne), woandersAdresse('r1', {zug: 'RE 4', halt: ulm}, z), String(z));
	}
	// „Am Bahnhof“: Die Liste (auch nach geaendert) sucht live.
	assert.equal(zurueckAdresse('r1', {bahnhof: ulm}, null, mit), bahnhofAdresse('r1', ulm));
	assert.equal(zurueckAdresse('r1', {bahnhof: ulm}, 'geaendert', mit), bahnhofAdresse('r1', ulm, 'geaendert'));
	assert.equal(zurueckAdresse('r1', {bahnhof: ulm}, null, ohne), bahnhofAdresse('r1', ulm, 'fehler'));
	assert.equal(zurueckAdresse('r1', {bahnhof: ulm}, 'geaendert', ohne), bahnhofAdresse('r1', ulm, 'fehler'));
	assert.equal(zurueckAdresse('r1', {bahnhof: ulm}, 'fehler', mit), bahnhofAdresse('r1', ulm, 'fehler'));
});

test('woandersSuche: Nach einem Fehler sucht die Seite nichts live und bietet „Nochmal versuchen“ an', () => {
	const ulm = {id: 'x_de:1', name: 'Ulm Hbf'};
	const a = (mehr) => ({zug: null, halt: null, bahnhof: null, text: '', wahl: false, kein: false, fehler: false, geaendert: false, ...mehr});
	// Ohne Fehler: sucht, was die Adresse verlangt.
	assert.deepEqual(woandersSuche('r1', a({bahnhof: ulm})), {live: true, auswahl: false, nochmal: null});
	assert.deepEqual(woandersSuche('r1', a({zug: 'RE 4', halt: ulm, wahl: true})), {live: true, auswahl: true, nochmal: null});
	assert.deepEqual(woandersSuche('r1', a({zug: 'RE 4', wahl: true})), {live: true, auswahl: false, nochmal: null});
	// Mit fehler: nichts live; Nochmal führt zu derselben Adresse ohne fehler.
	assert.deepEqual(woandersSuche('r1', a({bahnhof: ulm, fehler: true})), {live: false, auswahl: false, nochmal: bahnhofAdresse('r1', ulm)});
	assert.deepEqual(woandersSuche('r1', a({bahnhof: ulm, text: 'Ulm', fehler: true})), {live: false, auswahl: false, nochmal: bahnhofAdresse('r1', ulm)});
	assert.deepEqual(woandersSuche('r1', a({zug: 'RE 4', halt: ulm, wahl: true, fehler: true})),
		{live: false, auswahl: false, nochmal: woandersAdresse('r1', {zug: 'RE 4', halt: ulm}, 'wahl')});
	// Fehler einer Korrektur „Im Zug“ ohne Auswahl: Nochmal wäre dieselbe Seite; das Formular darunter ist der neue Versuch.
	assert.deepEqual(woandersSuche('r1', a({zug: 'RE 4', halt: ulm, fehler: true})), {live: false, auswahl: false, nochmal: null});
	// Getippter Name ohne Vorschlag, mit fehler: auch keine Bahnhofssuche.
	assert.deepEqual(woandersSuche('r1', a({text: 'Ulm', fehler: true})), {live: false, auswahl: false, nochmal: null});
});
