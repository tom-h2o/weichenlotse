import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verspaetungsKurve} from '../lib/kurve.js';

const z = (min) => new Date(Date.UTC(2026, 11, 19, 20, 0) + min * 60000).toISOString();
const runde = (min, abw, plan = z(300), mehr = {}) => ({zeit: z(min), ankunft: {abweichungMin: abw, erwartet: z(300 + abw), plan, offen: false}, ticket: {art: 'sparpreis'}, ...mehr});
const abschnitte = [{zug: 'ICE 885', tripId: 'a'}, {zug: 'ICE 552', tripId: 'b'}];
const h = (name, min, versp, mehr = {}) => ({name, plan: z(min), zeit: z(min + versp), quelle: 'transitous', ...mehr});

test('Kurve: Ziel je Runde, Zug an den passierten Halten, Linie reißt beim Zugwechsel', () => {
	const k = verspaetungsKurve({
		lagen: [runde(0, 0), runde(5, 4), runde(10, 12)],
		zuege: [
			{trip: 'a', zug: 'ICE 885', zeit: z(10), halte: [h('Hamburg', 0, 0), h('Hannover', 6, 3)]},
			// ICE 552: Abfahrt passiert, Bielefeld noch nicht (nach der Runde).
			{trip: 'b', zug: 'ICE 552', zeit: z(10), halte: [h('Hannover', 9, 1, {quelle: 'db'}), h('Bielefeld', 40, 12), h('Köln', 120, 12)]},
		],
		abschnitte,
	});
	assert.deepEqual(k.ziel.map((s) => s.map((p) => p.ziel)), [[0, 4, 12]]);
	assert.deepEqual(k.halte.map((p) => [p.name, p.wert, p.rand]), [['Hamburg', 0, 'start'], ['Hannover', 3, null], ['Hannover', 1, 'umstieg']]);
	assert.equal(k.zug.length, 2, 'eine Linie je Zug');
	assert.equal(k.schwelle, 20);
	assert.equal(k.von, z(0));
	assert.equal(k.bis, z(10));
});

test('Kurve: Ziel reißt, wenn offen oder etwas angehängt wurde; Fahrplan-Halte und ausgefallene zählen nicht', () => {
	const k = verspaetungsKurve({
		lagen: [runde(0, 2), {...runde(5, null), ankunft: {offen: true, plan: z(300)}}, runde(10, 30), runde(15, 25, z(400))],
		zuege: [{trip: 'a', zug: 'ICE 885', zeit: z(20), halte: [h('A', 0, 2), h('B', 5, 0, {quelle: 'fahrplan'}), h('C', 8, 0, {ausfall: true})]}],
		protokoll: [{zeit: z(14), art: 'angehaengt', daten: {seite: 'danach', zuege: ['RB 48']}}, {zeit: z(6), art: 'ticket', daten: {zu: 'gilt'}}],
		abschnitte,
	});
	assert.deepEqual(k.ziel.map((s) => s.map((p) => p.ziel)), [[2], [30], [25]]);
	assert.deepEqual(k.halte.map((p) => p.name), ['A']);
	assert.deepEqual(k.ereignisse.map((e) => e.text), ['Angehängt: RB 48']);
});

test('Kurve: Flexpreis ohne Schwelle, ohne Daten leer', () => {
	assert.equal(verspaetungsKurve({lagen: [{...runde(0, 1), ticket: {art: 'flexpreis'}}]}).schwelle, null);
	assert.equal(verspaetungsKurve({}).leer, true);
});

test('Kurve: Schwelle nur, wenn das Ticket bis zum Reiseziel reicht', () => {
	const mit = (ticketZiel) => verspaetungsKurve({lagen: [{...runde(0, 25), ticket: {art: 'sparpreis', ziel: ticketZiel}}], ziel: 'Bonn Hbf'});
	assert.equal(mit('Bonn Hbf').schwelle, 20);
	assert.equal(mit('Köln Hbf').schwelle, null, 'Ticket endet in Köln: die Ziel-Reihe misst Bonn');
});
