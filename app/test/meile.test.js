import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mitBus, uebergabe, nurAmEnde, meileErlaubt, wartetIn, suchStart, suchOrt, ankunftAmZiel, planAnkunft, letzterZug, betriebstag} from '../lib/meile.js';
import {z, H, leg, busLeg, reise, reiseBus, C_ORT} from './fixtures.js';

const zug = (von, nach) => leg('RE 1', 'r1', false, von, 10, nach, 20);
const bus = (von, nach, fuss = 4, mehr = {}) => busLeg('Bus 932', 'b1', von, 30, nach, 40, fuss, mehr);

test('letzte Meile: nur mit Bus oder Fußweg am Ende; Übergabe ist der Halt des letzten Zugs', () => {
	assert.equal(mitBus(reise()), false);
	assert.equal(uebergabe(reise()), null);
	assert.equal(mitBus(reiseBus()), true);
	assert.equal(uebergabe(reiseBus()).name, 'Bahnhof C');
	// Nach einer Wahl ohne Bus bleibt die Übergabe die der gebuchten Fahrt.
	assert.equal(uebergabe(reiseBus({abschnitte: reise().abschnitte})).name, 'Bahnhof C');
	const zuFuss = {...reise(), abschnitte: [{...reise().abschnitte[0], fussDanachMin: 6}]};
	assert.equal(mitBus(zuFuss), true);
	assert.equal(uebergabe(zuFuss).name, 'Bahnhof C');
});

test('nur am Ende: kein Zug nach dem Bus, höchstens 15 min zu Fuß', () => {
	assert.equal(nurAmEnde([zug('A', 'C'), bus('K', 'L')]), true);
	assert.equal(nurAmEnde([bus('K', 'L'), zug('L', 'E')]), false);
	assert.equal(nurAmEnde([bus('K', 'M', 4, {fussDanachMin: 15})]), true);
	assert.equal(nurAmEnde([bus('K', 'M', 4, {fussDanachMin: 16})]), false);
});

test('Bus nur ab dem Übergabebahnhof', () => {
	const regel = {start: H('B'), uebergabe: H('C')};
	assert.equal(meileErlaubt([zug('B', 'C'), bus('K', 'L')], regel), true);
	assert.equal(meileErlaubt([zug('B', 'D'), bus('D', 'L')], regel), false, 'S-Bahn bis Plochingen, dann Bus');
	assert.equal(meileErlaubt([bus('K', 'L')], regel), false, 'Bus schon vom früheren Bahnhof');
	assert.equal(meileErlaubt([bus('K', 'L')], {...regel, start: H('C')}), true);
	assert.equal(meileErlaubt([bus('M', 'L')], {...regel, start: H('M'), aufMeile: true}), true);
	assert.equal(meileErlaubt([zug('B', 'E')], regel), true, 'nur Züge gelten immer');
});

test('man wartet am Bahnhof, nicht an der Haltestelle; gesucht wird dort mit Koordinaten', () => {
	const r = reiseBus();
	assert.equal(wartetIn(r.abschnitte, 1).name, 'Bahnhof C');
	assert.equal(wartetIn(reise().abschnitte, 1).name, 'Bahnhof C');
	assert.equal(wartetIn(r.abschnitte, 0).name, 'Bahnhof A');
	assert.equal(suchStart(H('C'), [H('A'), C_ORT]), '48.7,9.6');
	assert.equal(suchStart(H('C'), [H('A')]), H('C').id);
	assert.equal(suchOrt(H('C'), r, []), '48.7,9.6');
	// An anderen Bahnhöfen beginnt die Suche wie bei jeder Zugreise mit der ID.
	assert.equal(suchOrt(H('B'), r, [{halte: [{...H('B'), ort: '1,2'}]}]), H('B').id);
	assert.equal(suchOrt(H('K'), r, [{halte: [{...H('K'), ort: '1,2'}]}]), '1,2');
});

test('Ankunft mit Fußweg am Ende, letzter Zug, Betriebstag', () => {
	const letzter = {planAn: z(150), an: z(155), fussDanachMin: 9};
	assert.equal(ankunftAmZiel(letzter), z(164));
	assert.equal(planAnkunft(letzter), z(159));
	assert.equal(planAnkunft({planAn: z(150)}), z(150));
	assert.equal(letzterZug(reiseBus().abschnitte).zug, 'ICE 1');
	assert.equal(letzterZug([bus('K', 'L')]), null);
	assert.equal(betriebstag('2026-12-24T01:30:00Z'), '2026-12-23');
	assert.equal(betriebstag('2026-12-24T03:30:00Z'), '2026-12-24');
});
