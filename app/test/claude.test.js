import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ausAntwort} from '../lib/claude.js';

const zug = (mehr = {}) => ({zug: 'ICE 100', von: 'Astadt Hbf', datumAb: '2027-03-01', zeitAb: '23:10', gleisAb: '4',
	nach: 'Bdorf', datumAn: '2027-03-02', zeitAn: '00:40', gleisAn: null, ...mehr});

test('Antwort wird in die Form des Parsers gebracht', () => {
	const r = ausAntwort({lesbar: true, abschnitte: [zug()]});
	assert.equal(r.start, 'Astadt Hbf');
	assert.equal(r.ziel, 'Bdorf');
	assert.equal(r.abschnitte[0].planAb, '2027-03-01T22:10:00.000Z');
	assert.equal(r.abschnitte[0].planAn, '2027-03-01T23:40:00.000Z');
	assert.equal(r.abschnitte[0].fern, true);
	assert.equal(r.abschnitte[0].gleisAn, null);
});

test('unlesbar, kaputte Zeit und Ankunft vor Abfahrt werden abgelehnt', () => {
	assert.throws(() => ausAntwort({lesbar: false, abschnitte: []}), /keine Zugverbindung/);
	assert.throws(() => ausAntwort({lesbar: true, abschnitte: [zug({zeitAb: 'abends'})]}), /unklar/);
	assert.throws(() => ausAntwort({lesbar: true, abschnitte: [zug({datumAn: '2027-03-01'})]}), /passen nicht/);
});
