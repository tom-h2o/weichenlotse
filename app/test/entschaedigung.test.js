import {test} from 'node:test';
import assert from 'node:assert/strict';
import {entschaedigung, entschaedigungZeile} from '../lib/entschaedigung.js';

const z = (min) => new Date(Date.UTC(2026, 11, 19, 20, 0) + min * 60000).toISOString();
const H = (name) => ({name, id: null});
const zug = (name, von, nach, planAb, planAn, versp, mehr = {}) => ({
	zug: name, von: H(von), nach: H(nach), planAb: z(planAb), ab: z(planAb + versp), planAn: z(planAn), an: z(planAn + versp), fern: true, angehaengt: false, ...mehr});
const reise = (mehr = {}) => ({
	start: 'Hamburg Hbf', ziel: 'Köln Hbf', abfahrt: z(0), ankunft: z(240), zielHalt: H('Köln Hbf'),
	ticket: {art: 'sparpreis', ziel: null, planAn: z(240)}, ...mehr});

test('Entschädigung: Stufen am Ticketziel', () => {
	const plan = [zug('ICE 885', 'Hamburg Hbf', 'Hannover Hbf', 0, 90, 0), zug('ICE 552', 'Hannover Hbf', 'Köln Hbf', 100, 240, 63)];
	const e = entschaedigung({reise: reise(), plan, ankunft: z(303)});
	assert.equal(e.ticket.verspMin, 63);
	assert.equal(e.ticket.prozent, 25);
	assert.equal(e.ticket.ziel, 'Köln Hbf');
	assert.equal(entschaedigung({reise: reise(), plan, ankunft: z(360)}).ticket.prozent, 50);
	const wenig = entschaedigung({reise: reise(), plan, ankunft: z(282)});
	assert.equal(wenig.ticket.prozent, 0);
	assert.equal(wenig.ticket.verspMin, 42);
	assert.deepEqual(e.formular, {
		datum: '19.12.2026', start: 'Hamburg Hbf', ziel: 'Köln Hbf', zuege: ['ICE 885', 'ICE 552'], planAn: z(240), istAn: z(303)});
	assert.equal(entschaedigung({reise: reise(), plan, ankunft: null}), null, 'erst nach der Ankunft');
});

test('Entschädigung: Ticket endet vor dem Reiseziel, dahinter Deutschlandticket', () => {
	const plan = [
		zug('ICE 552', 'Hannover Hbf', 'Köln Hbf', 0, 150, 70),
		zug('RE 5', 'Köln Hbf', 'Bonn Hbf', 160, 190, 65, {fern: false, angehaengt: true}),
	];
	const r = reise({ziel: 'Bonn Hbf', ankunft: z(190), zielHalt: H('Bonn Hbf'), ticket: {art: 'sparpreis', ziel: H('Köln Hbf'), planAn: z(150)}});
	const e = entschaedigung({reise: r, plan, ankunft: z(255), dticket: true});
	assert.equal(e.ticket.ziel, 'Köln Hbf');
	assert.equal(e.ticket.verspMin, 70);
	assert.deepEqual(e.formular.zuege, ['ICE 552']);
	assert.equal(e.formular.ziel, 'Köln Hbf');
	assert.deepEqual(e.dticket.map((f) => [f.zuege.join(), f.ziel, f.verspMin, f.anspruch]), [['RE 5', 'Bonn Hbf', 65, true]]);
	assert.equal(entschaedigung({reise: r, plan, ankunft: z(255), dticket: false}).dticket.length, 0, 'ohne Deutschlandticket kein Fall');
});

test('Entschädigung: Davor angehängt, Ticket beginnt später', () => {
	const plan = [
		zug('RB 48', 'Wuppertal Hbf', 'Köln Hbf', 0, 30, 10, {fern: false, angehaengt: true}),
		zug('ICE 10', 'Köln Hbf', 'Berlin Hbf', 40, 300, 125),
	];
	const r = reise({start: 'Wuppertal Hbf', ziel: 'Berlin Hbf', ankunft: z(300), zielHalt: H('Berlin Hbf'), ticket: {art: 'flexpreis', start: H('Köln Hbf'), ziel: null, planAn: z(300)}});
	const e = entschaedigung({reise: r, plan, ankunft: z(425), dticket: true});
	assert.equal(e.ticket.prozent, 50, 'Flexpreis bekommt auch Entschädigung');
	assert.equal(e.formular.start, 'Köln Hbf');
	assert.deepEqual(e.dticket.map((f) => [f.ziel, f.verspMin, f.anspruch]), [['Köln Hbf', 10, false]]);
});

test('Ticketziel nicht mehr auf dem Weg, Zug hält dort', () => {
	const halte = [{name: 'Hamburg Hbf', zeit: z(0), plan: z(0)}, {name: 'Hannover Hbf', zeit: z(95), plan: z(90)}, {name: 'Köln Hbf', zeit: z(240), plan: z(240)}];
	const plan = [zug('ICE 885', 'Hamburg Hbf', 'Köln Hbf', 0, 240, 0, {halte})];
	const r = reise({ticket: {art: 'sparpreis', ziel: H('Hannover Hbf'), planAn: z(90)}});
	const e = entschaedigung({reise: r, plan, ankunft: z(240)});
	assert.equal(e.ticket.verspMin, 5);
	assert.equal(e.ticket.hinweis, 'Gerechnet mit der Zeit von ICE 885 in Hannover Hbf.');
});

test('Ticketziel nicht mehr auf dem Weg, Zug hält dort nicht', () => {
	const halte = [{name: 'Hamburg Hbf', zeit: z(0), plan: z(0)}, {name: 'Köln Hbf', zeit: z(250), plan: z(240)}];
	const plan = [zug('ICE 885', 'Hamburg Hbf', 'Köln Hbf', 0, 240, 10, {halte})];
	const r = reise({ticket: {art: 'sparpreis', ziel: H('Hannover Hbf'), planAn: z(90)}});
	const e = entschaedigung({reise: r, plan, ankunft: z(250)});
	assert.equal(e.ticket.istAn, z(250));
	assert.equal(e.ticket.planAn, r.ankunft);
	assert.equal(e.ticket.verspMin, 10);
	assert.equal(e.ticket.hinweis, 'Gerechnet bis zum Reiseziel, das Ticketziel lag nicht mehr auf dem Weg.');
});

test('Bestehender Fall ohne Hinweis', () => {
	const plan = [zug('ICE 885', 'Hamburg Hbf', 'Köln Hbf', 0, 240, 0)];
	assert.equal(entschaedigung({reise: reise(), plan, ankunft: z(240)}).ticket.hinweis, null);
});

test('entschaedigungZeile: offen nur mit Anspruch', () => {
	const e = (mehr) => ({ticket: {prozent: 0, verspMin: 24}, dticket: [], nurDticket: false, ...mehr});
	assert.deepEqual(entschaedigungZeile(e({ticket: {prozent: 25, verspMin: 63}})), {offen: true, wort: null});
	assert.deepEqual(entschaedigungZeile(e({dticket: [{anspruch: true, verspMin: 70}]})), {offen: true, wort: null});
	assert.deepEqual(entschaedigungZeile(e({})), {offen: false, wort: 'kein Anspruch'});
	assert.deepEqual(entschaedigungZeile(e({ticket: {prozent: 0, verspMin: null}})), {offen: false, wort: null});
	assert.deepEqual(entschaedigungZeile(e({ticket: {prozent: 0, verspMin: null}, nurDticket: true})), {offen: false, wort: 'kein Anspruch'});
});
