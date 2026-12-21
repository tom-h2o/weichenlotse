import {test} from 'node:test';
import assert from 'node:assert/strict';
import {meldungen} from '../lib/melden.js';
import {PRUEFEN_TEXT} from '../lib/lage.js';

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

test('Zugbindung: kurz davor, aufgehoben; Handschalter meldet nicht', () => {
	const kurz = meldungen(lage({ticket: {zustand: 'gilt', grund: 'Kurz davor: +17 Minuten, ab 20 fällt die Zugbindung'}}));
	assert.equal(kurz.neu[0].schluessel, 'ticket:kurz');
	const auf = meldungen(lage({ticket: {zustand: 'aufgehoben', grund: 'ICE 100 fällt aus'}}), kurz.gemeldet);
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

test('Anschluss laut Bahn nicht erreichbar: eine Meldung „Zugbindung prüfen“, einmal je Bahnhof', () => {
	const pruefen = (bahnhof, erwartet = '2027-03-01T13:05:00.000Z') => lage({
		ankunft: {erwartet, hinweis: `Anschluss in ${bahnhof} nicht erreichbar, schnellste Alternative: RB 8`,
			fallsFrei: {zuege: 'IC 60', ankunft: '2027-03-01T12:13:00.000Z'}},
		ticket: {zustand: 'pruefen', grund: `Anschluss in ${bahnhof} laut Bahn nicht erreichbar. Im DB Navigator nachsehen und unten bestätigen, wenn die Zugbindung dort aufgehoben ist.`, bahnhof, handschalter: false},
	});
	const neuerText = meldungen(lage({
		ankunft: {erwartet: '2027-03-01T13:05:00.000Z', hinweis: 'Anschluss in Köln Hbf voraussichtlich nicht erreichbar, schnellste Alternative: IC 60'},
		ticket: {zustand: 'pruefen', grund: 'Anschluss in Köln Hbf voraussichtlich nicht erreichbar. ' + PRUEFEN_TEXT, bahnhof: 'Köln Hbf', handschalter: false},
	}));
	assert.match(neuerText.neu.find((m) => m.schluessel === 'ticket:pruefen:Köln Hbf').text, /^Anschluss in Köln Hbf voraussichtlich nicht erreichbar\. Im DB Navigator nachsehen, ob die Zugbindung aufgehoben ist\./);
	const a = meldungen(pruefen('Köln Hbf'));
	assert.equal(a.neu.length, 1);
	assert.equal(a.neu[0].schluessel, 'ticket:pruefen:Köln Hbf');
	assert.equal(a.neu[0].titel, 'Zugbindung prüfen');
	assert.match(a.neu[0].text, /^Anschluss in Köln Hbf laut Bahn nicht erreichbar\. Im DB Navigator nachsehen, ob die Zugbindung aufgehoben ist\. Ankunft jetzt 14:05\. Falls aufgehoben: IC 60, an 13:13\.$/);
	assert.equal(meldungen(pruefen('Köln Hbf'), a.gemeldet).neu.length, 0);
	assert.equal(meldungen(pruefen('Bonn Hbf'), a.gemeldet).neu[0].schluessel, 'ticket:pruefen:Bonn Hbf');
});

test('Halt fehlt laut Bahn: die Prüf-Meldung nennt den Grund', () => {
	const a = meldungen(lage({
		ankunft: {erwartet: '2027-03-01T13:05:00.000Z', hinweis: 'ICE 552 hält laut Bahn nicht in Bonn Hbf, schnellste Alternative: RB 48'},
		ticket: {zustand: 'pruefen', grund: 'ICE 552 hält laut Bahn nicht in Bonn Hbf. Im DB Navigator nachsehen und unten bestätigen, wenn die Zugbindung dort aufgehoben ist.', bahnhof: 'Köln Hbf', handschalter: false},
	}));
	assert.match(a.neu[0].text, /^ICE 552 hält laut Bahn nicht in Bonn Hbf\. Im DB Navigator nachsehen/);
});

test('ohne Weiterfahrt: „Ankunft noch offen“ statt einer Uhrzeit', () => {
	const a = meldungen(lage({ankunft: {erwartet: null, hinweis: 'Anschluss in Cstadt nicht erreichbar, noch keine Weiterfahrt gefunden'}}));
	assert.equal(a.neu[0].text, 'noch keine Weiterfahrt gefunden. Ankunft noch offen.');
});
