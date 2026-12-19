import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, uebernehmen, ampel} from '../lib/lage.js';

// Ein kleiner erfundener Fahrplan. Zeiten als Minuten nach 12:00 UTC.
const z = (min) => new Date(Date.UTC(2027, 1, 3, 12, 0) + min * 60000).toISOString();
const H = (k) => ({id: `x_de:01:${k}`, name: `Bahnhof ${k}`});
const halt = (k, plan, versp = 0) => ({...H(k), planAn: z(plan), an: z(plan + versp), planAb: z(plan + 2), ab: z(plan + 2 + versp), gleis: null, ausfall: false});

// Reise A → C mit Fernzug, Umstieg in C (plan an 120), weiter mit Regionalzug C → E (ab 135, an 180).
const reise = (ticketBisC = true, art = 'sparpreis') => ({
	abschnitte: [
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('C'), planAb: z(2), planAn: z(120)},
		{zug: 'RE 2', fern: false, aufTicket: false, tripId: 't2', von: H('C'), nach: H('E'), planAb: z(135), planAn: z(180)},
	],
	startHalt: H('A'), zielHalt: H('E'), ankunft: z(180),
	ticket: {art, ziel: ticketBisC ? H('C') : null, planAn: z(120)}, zustand: {},
});
const laeufe = (versp, anschlussVersp = 0) => [
	{halte: [halt('A', 0, 0), halt('B', 60, versp), halt('C', 120, versp)], ausfall: false, echtzeit: true},
	{halte: [halt('C', 133, anschlussVersp), halt('E', 180, anschlussVersp)], ausfall: false, echtzeit: true},
];
const leg = (zug, tripId, fern, von, ab, nach, an) => ({zug, tripId, fern, von: H(von).name, vonId: H(von).id, nach: H(nach).name, nachId: H(nach).id, planAb: z(ab), ab: z(ab), planAn: z(an), an: z(an), ausfall: false});
// Suchen ab B und ab C: der geplante Regionalzug, ein späterer, und ab B ein schnellerer Fernzug.
const suchen = (anC) => [
	{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('ICE 9', 't9', true, 'B', 75, 'E', 150)]}]},
	{halt: H('C'), zeit: z(30), verbindungen: [
		{abschnitte: [leg('RE 2', 't2', false, 'C', 135, 'E', 180)]},
		{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]},
	]},
];
const jetzt = new Date(z(30)).getTime();

test('Ampel aus dem Puffer', () => {
	assert.deepEqual([12, 10, 9, 4, 3, null].map(ampel), ['sicher', 'sicher', 'knapp', 'knapp', 'unwahrscheinlich', 'unbekannt']);
});

test('pünktlich: Plan hält, Zugbindung gilt, Fernzug-Alternative ausgegraut', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ankunft.erwartet, z(180));
	assert.equal(l.ankunft.ampel, 'sicher');
	assert.equal(l.plan[0].umstieg.pufferMin, 15);
	assert.equal(l.ticket.zustand, 'gilt');
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	assert.equal(ice.erlaubt, false);
	assert.equal(ice.gewinnMin, 30);
	assert.ok(!l.alternativen.some((o) => o.abschnitte[0].zug === 'RE 2'), 'der Plan selbst ist keine Alternative');
});

test('Verspätung 14: Anschluss unwahrscheinlich, Ankunft mit nächster Weiterfahrt, Ticket bis C gilt weiter', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(14), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].umstieg.pufferMin, 1);
	assert.equal(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
	assert.equal(l.ankunft.erwartet, z(210));
	assert.equal(l.ankunft.abweichungMin, 30);
	assert.match(l.ankunft.hinweis, /RE 4/);
	// Das Ticket endet in C, dort sind es nur 14 Minuten.
	assert.equal(l.ticket.eigeneVersp, 14);
	assert.equal(l.ticket.zustand, 'gilt');
});

test('Ticket bis zum Ziel: geplatzter Anschluss zählt, laut eigener Rechnung aufgehoben', () => {
	const l = berechne({reise: reise(false), laeufe: laeufe(14), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ticket.eigeneVersp, 30);
	assert.equal(l.ticket.zustand, 'eigene');
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	assert.equal(ice.erlaubt, true);
	assert.match(ice.vermerk, /eigener Rechnung/);
});

test('Prognose der Bahn ab 20 Minuten, Handschalter und Flexpreis geben Fernzüge frei', () => {
	const bahn = {'ICE 1': {plan: z(120), zeit: z(141), ausfall: false}};
	const mitBahn = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn, verlauf: [], jetzt});
	assert.equal(mitBahn.ticket.zustand, 'aufgehoben');
	assert.equal(mitBahn.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9').erlaubt, true);

	const hand = berechne({reise: {...reise(), zustand: {handschalter: true}}, laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(hand.ticket.zustand, 'aufgehoben');
	const flex = berechne({reise: reise(true, 'flexpreis'), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(flex.ticket.zustand, 'flex');
	assert.equal(flex.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9').erlaubt, true);
});

test('der verspätete Anschluss rettet den Umstieg', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(14, 12), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].umstieg.pufferMin, 13);
	assert.equal(l.ankunft.erwartet, z(192));
});

test('wachsende Verspätung zählt vom Puffer ab', () => {
	const verlauf = [{zeit: z(15), lage: {zugVersp: 0, abweichungMin: 0}}];
	const l = berechne({reise: reise(), laeufe: laeufe(6), suchen: suchen(), bahn: {}, verlauf, jetzt});
	assert.equal(l.zugTendenz, 'wächst');
	// Puffer 9 wäre knapp; minus 6 Minuten Zuwachs wird daraus unwahrscheinlich.
	assert.equal(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
});

test('Anschluss abgefahren, bevor der eigene Zug ankam: verpasst, Alternativen ab dem Bahnhof', () => {
	const spaet = new Date(z(140)).getTime();
	const s = [{halt: H('C'), zeit: z(139), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}];
	const l = berechne({reise: reise(), laeufe: laeufe(25), suchen: s, bahn: {}, verlauf: [], jetzt: spaet});
	assert.deepEqual(l.verpasst, {bahnhof: 'Bahnhof C'});
	assert.equal(l.aktuell, 0);
	assert.equal(l.ankunft.erwartet, z(210));
	assert.equal(l.beendet, false);
});

test('"die nehme ich" ersetzt den Rest des Plans', () => {
	const l = berechne({reise: reise(true, 'flexpreis'), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	const neu = uebernehmen(reise(true, 'flexpreis'), l, ice);
	assert.deepEqual(neu.map((a) => [a.zug, a.von.name, a.nach.name]), [['ICE 1', 'Bahnhof A', 'Bahnhof B'], ['ICE 9', 'Bahnhof B', 'Bahnhof E']]);
	assert.equal(neu[0].planAn, z(60));
});

test('FlixTrain wird in jeder Schreibweise erkannt', async () => {
	const {istFlix} = await import('../lib/lage.js');
	for (const n of ['FLX10', 'FlixTrain FLX10', 'FLX 1239', 'Flixtrain']) assert.equal(istFlix(n), true, n);
	for (const n of ['ICE 787', 'RE8', 'MEX16 (19153)', 'FEX 12']) assert.equal(istFlix(n), false, n);
});
