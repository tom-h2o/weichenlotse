import {test} from 'node:test';
import assert from 'node:assert/strict';
import {meldungen} from '../lib/melden.js';

const lage = (mehr = {}) => ({
	beendet: false,
	ankunft: {erwartet: '2027-03-01T12:00:00.000Z', hinweis: null},
	ticket: {zustand: 'gilt', grund: null, handschalter: false},
	alternativen: [], ...mehr,
});
const option = (mehr = {}) => ({erlaubt: true, gewinnMin: 20, ampel: 'sicher', ankunft: '2027-03-01T11:40:00.000Z',
	ausstieg: {name: 'Cstadt'}, abschnitte: [{zug: 'ICE 200'}], ...mehr});

test('ruhige Lage meldet nichts', () => {
	assert.deepEqual(meldungen(lage()).neu, []);
});

test('geplatzter Anschluss wird einmal gemeldet, auch wenn die Weiterfahrt wechselt', () => {
	const a = meldungen(lage({ankunft: {erwartet: '2027-03-01T12:30:00.000Z', hinweis: 'Anschluss in Cstadt nicht erreichbar, weiter mit RE 5'}}));
	assert.equal(a.neu.length, 1);
	assert.equal(a.neu[0].titel, 'Anschluss in Cstadt nicht erreichbar');
	const b = meldungen(lage({ankunft: {erwartet: '2027-03-01T12:50:00.000Z', hinweis: 'Anschluss in Cstadt nicht erreichbar, weiter mit RE 7'}}), a.gemeldet);
	assert.equal(b.neu.length, 0);
});

test('Zugbindung: kurz davor, eigene Rechnung, aufgehoben; Handschalter meldet nicht', () => {
	const kurz = meldungen(lage({ticket: {zustand: 'gilt', grund: 'Kurz davor: +17 Minuten, ab 20 fällt die Zugbindung'}}));
	assert.equal(kurz.neu[0].schluessel, 'ticket:kurz');
	const eigene = meldungen(lage({ticket: {zustand: 'eigene', grund: 'Erwartete Verspätung +22 Minuten'}}), kurz.gemeldet);
	assert.equal(eigene.neu[0].schluessel, 'ticket:eigene');
	const auf = meldungen(lage({ticket: {zustand: 'aufgehoben', grund: 'ICE 100 fällt aus'}}), eigene.gemeldet);
	assert.equal(auf.neu[0].schluessel, 'ticket:aufgehoben');
	assert.equal(meldungen(lage({ticket: {zustand: 'aufgehoben', grund: 'von Hand', handschalter: true}})).neu.length, 0);
});

test('schnellere Verbindung nur erlaubt, ab 15 Minuten und mindestens knapp', () => {
	assert.equal(meldungen(lage({alternativen: [option()]})).neu.length, 1);
	for (const o of [option({erlaubt: false}), option({gewinnMin: 14}), option({ampel: 'unwahrscheinlich'})]) {
		assert.equal(meldungen(lage({alternativen: [o]})).neu.length, 0);
	}
	const r = meldungen(lage({alternativen: [option(), option({gewinnMin: 35, abschnitte: [{zug: 'ICE 300'}]})]}));
	assert.equal(r.neu.length, 1);
	assert.match(r.neu[0].titel, /35 Minuten/);
});

test('beendete Reise meldet nichts', () => {
	assert.equal(meldungen(lage({beendet: true, alternativen: [option()]})).neu.length, 0);
});
