import {test} from 'node:test';
import assert from 'node:assert/strict';
import {taktUrteil, mitFrist} from '../lib/status.js';

const jetzt = Date.parse('2027-01-01T12:00:00Z');
const vor = (min) => new Date(jetzt - min * 60_000).toISOString();

test('Takt: nie gelaufen bei aktiver Reise ist ein Fehler', () => {
	const u = taktUrteil(null, 1, jetzt);
	assert.equal(u.ok, false);
	assert.match(u.text, /noch nie/);
});

test('Takt: frisch ist gut, alt nur dann schlecht, wenn eine Reise läuft', () => {
	assert.equal(taktUrteil(vor(3), 1, jetzt).ok, true);
	assert.equal(taktUrteil(vor(10), 1, jetzt).ok, true);
	assert.equal(taktUrteil(vor(20), 1, jetzt).ok, false);
	assert.equal(taktUrteil(vor(20), 0, jetzt).ok, true);
	assert.equal(taktUrteil(null, 0, jetzt).ok, true);
});

test('mitFrist: hängende Prüfung wird nach der Frist rot, die anderen laufen weiter', async () => {
	const haengt = await mitFrist('Quelle', () => new Promise(() => {}), 50);
	assert.equal(haengt.ok, false);
	assert.match(haengt.text, /keine Antwort nach/);
	const gut = await mitFrist('Quelle', async () => 'antwortet', 50);
	assert.deepEqual([gut.name, gut.ok, gut.text], ['Quelle', true, 'antwortet']);
	const kaputt = await mitFrist('Quelle', async () => { throw new Error('HTTP 503'); }, 50);
	assert.deepEqual([kaputt.ok, kaputt.text], [false, 'HTTP 503']);
});
