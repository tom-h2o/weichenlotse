import {test} from 'node:test';
import assert from 'node:assert/strict';
import {haltVerlauf, haltTendenzen, fortschritt} from '../lib/halt.js';

const z = (min) => new Date(Date.UTC(2026, 11, 19, 20, 0) + min * 60000).toISOString();
// Eine Runde: zu Minute min erwartet die App den Halt (Plan Minute 120) mit versp Minuten.
const r = (min, versp, quelle = 'db', mehr = {}) => ({zeit: z(min), plan: z(120), erwartet: z(120 + versp), quelle, ausfall: false, ...mehr});

test('Halt: Werte je Runde, nur Änderungen, Fahrplan nicht in der Kurve', () => {
	const v = haltVerlauf([r(0, 0, 'fahrplan'), r(5, 4, 'transitous'), r(10, 4, 'transitous'), r(15, 4, 'db'), r(20, 9, 'db'), r(25, 9, 'db')], Date.parse(z(25)));
	assert.equal(v.runden, 6);
	assert.deepEqual(v.zeilen.map((x) => [x.wert, x.quelle, x.wechsel]), [
		[0, 'fahrplan', true], [4, 'transitous', true], [4, 'transitous', false], [4, 'db', true], [9, 'db', true], [9, 'db', false]]);
	assert.equal(v.aenderungen, 4);
	assert.deepEqual(v.punkte.map((p) => p.wert), [4, 4, 4, 9, 9]);
	assert.equal(v.vorbei, false);
	assert.equal(v.jetzt.wert, 9);
	assert.equal(v.tendenz, 'steigt');
});

test('Halt: Vergleich mit dem Stand vor rund 30 Minuten', () => {
	const runden = [r(0, 12), r(10, 15), r(20, 20), r(30, 40), r(40, 51)];
	const v = haltVerlauf(runden, Date.parse(z(40)));
	assert.equal(v.vorher.wert, 15, 'Runde 10 liegt 30 min zurück');
	assert.equal(v.vorher.vorMin, 30);
	assert.equal(v.tendenz, 'steigt');
	const sinkt = haltVerlauf([r(0, 20), r(30, 12)], Date.parse(z(30)));
	assert.equal(sinkt.tendenz, 'sinkt');
	const gleich = haltVerlauf([r(0, 20), r(30, 21)], Date.parse(z(30)));
	assert.equal(gleich.tendenz, 'gleich');
	const kurz = haltVerlauf([r(28, 20), r(30, 25)], Date.parse(z(30)));
	assert.equal(kurz.vorher, null, 'zu kurz zurück für einen Vergleich');
});

test('Halt: Ist der Zug durch, endet der Verlauf mit dem tatsächlichen Wert', () => {
	// Plan 120, +10 erwartet: Runde 130 ist die erste danach.
	const v = haltVerlauf([r(100, 8), r(125, 10), r(130, 10), r(135, 10), r(140, 11)], Date.parse(z(140)));
	assert.equal(v.vorbei, true);
	assert.deepEqual(v.zeilen.map((x) => x.wert), [8, 10, 10]);
	assert.equal(v.jetzt.wert, 10);
});

test('Halt: entfallener Halt hat keinen Wert', () => {
	const v = haltVerlauf([r(0, 5), r(5, 5, 'db', {ausfall: true})], Date.parse(z(5)));
	assert.deepEqual(v.zeilen.map((x) => [x.wert, x.ausfall, x.wechsel]), [[5, false, true], [null, true, true]]);
	assert.equal(v.punkte.length, 1);
	assert.equal(v.ausfall, true);
});

test('Tendenz an den Halten: ab 3 Minuten Änderung gegenüber rund 15 Minuten zuvor', () => {
	const jetzt = Date.parse(z(60));
	const alt = [
		{zeit: z(40), trip: 't', name: 'Wuppertal', plan: z(100), erwartet: z(104), quelle: 'db'},
		{zeit: z(45), trip: 't', name: 'Wuppertal', plan: z(100), erwartet: z(105), quelle: 'db'},
		{zeit: z(45), trip: 't', name: 'Hagen', plan: z(110), erwartet: z(120), quelle: 'transitous'},
		{zeit: z(45), trip: 't', name: 'Dortmund', plan: z(130), erwartet: z(130), quelle: 'fahrplan'},
		{zeit: z(45), trip: 't', name: 'Hamm', plan: z(150), erwartet: z(150), quelle: 'db'},
	];
	const halte = [
		{name: 'Wuppertal', plan: z(100), zeit: z(110), quelle: 'db'},
		{name: 'Hagen', plan: z(110), zeit: z(116), quelle: 'db'},
		{name: 'Dortmund', plan: z(130), zeit: z(140), quelle: 'db'},
		{name: 'Hamm', plan: z(150), zeit: z(152), quelle: 'db'},
	];
	assert.deepEqual(haltTendenzen(alt, 't', halte, jetzt), ['steigt', 'sinkt', null, null]);
	assert.deepEqual(haltTendenzen(alt, 'anderer', halte, jetzt), [null, null, null, null]);
});

test('Fortschritt: Punkt zwischen den Halten nach erwarteten Zeiten, nächster Halt', () => {
	const halte = [
		{name: 'Köln', plan: z(0), zeit: z(0)},
		{name: 'Wuppertal', plan: z(30), zeit: z(40)},
		{name: 'Hagen', plan: z(45), zeit: z(55), ausfall: true},
		{name: 'Dortmund', plan: z(70), zeit: z(80)},
	];
	const f = fortschritt(halte, Date.parse(z(60)));
	assert.equal(f.anteil, 0.75);
	assert.deepEqual(f.striche.map((s) => [s.name, s.anteil, s.vorbei]), [['Köln', 0, true], ['Wuppertal', 0.5, true], ['Dortmund', 1, false]]);
	assert.deepEqual(f.naechster, {name: 'Dortmund', zeit: z(80)});
	assert.equal(fortschritt(halte, Date.parse(z(-5))).anteil, 0);
	assert.equal(fortschritt(halte, Date.parse(z(99))).anteil, 1);
	assert.equal(fortschritt(halte.slice(0, 1), Date.parse(z(5))), null);
});

test('Fortschritt: nächster Halt nennt die Ankunft', () => {
	const halte = [
		{name: 'Köln', zeit: z(0), an: z(0)},
		{name: 'Wuppertal', zeit: z(33), an: z(30)},
		{name: 'Dortmund', zeit: z(70), an: z(70)},
	];
	assert.deepEqual(fortschritt(halte, Date.parse(z(10))).naechster, {name: 'Wuppertal', zeit: z(30)});
	// Angekommen, noch nicht abgefahren: der nächste Halt ist der danach.
	assert.deepEqual(fortschritt(halte, Date.parse(z(31))).naechster, {name: 'Dortmund', zeit: z(70)});
	// Alte Lage ohne Ankunft: wie bisher die Zeit am Halt.
	const alt = halte.map(({an, ...h}) => h);
	assert.deepEqual(fortschritt(alt, Date.parse(z(31))).naechster, {name: 'Wuppertal', zeit: z(33)});
});
