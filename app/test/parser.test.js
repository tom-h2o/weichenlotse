import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lesen, ohneLink, Lesefehler} from '../lib/parser.js';

const EINFACH = `Kiel Hbf → Mannheim Hbf
03.02.2027  

ICE 73
Nach Zürich HB
Ab 5:29 Kiel Hbf, Gleis 4
An 10:38 Mannheim Hbf, Gleis 5

Verbindung ansehen:
https://www.bahn.de/buchung/start?vbid=00000000`;

const MIT_UMSTIEG = `Kiel Hbf → Esslingen(Neckar)
30.03.2027

ICE 73
Nach Zürich HB
Ab 21:10 Kiel Hbf, Gleis 4
An 23:50 Hannover Hbf, Gleis 7

RE 5
Nach Esslingen(Neckar)
Ab 0:20 Hannover Hbf
An 1:05 Esslingen(Neckar), Gleis 1a`;

test('eine Direktverbindung', () => {
	const r = lesen(EINFACH);
	assert.equal(r.start, 'Kiel Hbf');
	assert.equal(r.ziel, 'Mannheim Hbf');
	assert.equal(r.abschnitte.length, 1);
	assert.deepEqual(r.abschnitte[0], {
		zug: 'ICE 73', richtung: 'Zürich HB', von: 'Kiel Hbf', planAb: '2027-02-03T04:29:00.000Z', gleisAb: '4',
		nach: 'Mannheim Hbf', planAn: '2027-02-03T09:38:00.000Z', gleisAn: '5', fern: true,
	});
});

test('Umstieg über Mitternacht, Sommerzeit, fehlendes Gleis', () => {
	const r = lesen(MIT_UMSTIEG);
	assert.equal(r.abschnitte.length, 2);
	assert.equal(r.abschnitte[0].planAb, '2027-03-30T19:10:00.000Z');
	assert.equal(r.abschnitte[1].planAb, '2027-03-30T22:20:00.000Z');
	assert.equal(r.abschnitte[1].planAn, '2027-03-30T23:05:00.000Z');
	assert.equal(r.abschnitte[1].gleisAb, null);
	assert.equal(r.abschnitte[1].gleisAn, '1a');
	assert.equal(r.abschnitte[1].fern, false);
	assert.equal(r.abschnitte[1].nach, 'Esslingen(Neckar)');
});

test('unbekanntes Format meldet einen Fehler', () => {
	assert.throws(() => lesen('Hallo, ich fahre morgen nach Köln.'), Lesefehler);
	assert.throws(() => lesen('A → B\n01.01.2027\n\nICE 1\nAb 5:00 A'), Lesefehler);
});

test('der Link wird nicht gespeichert', () => {
	assert.ok(!ohneLink(EINFACH).includes('http'));
	assert.ok(ohneLink(EINFACH).includes('ICE 73'));
});
