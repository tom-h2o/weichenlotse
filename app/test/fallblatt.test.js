// Das Fallblatt an der großen Ankunftszeit: welche Blätter fallen, in welcher Reihenfolge, wie lange.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BLATT_MS, VERSATZ_MS, istUhrzeit, blattFolge, blattPlan, fallblattDauer} from '../lib/fallblatt.js';

test('blattFolge: Ein Fallblatt blättert nur vorwärts, über die Null hinweg', () => {
	assert.deepEqual(blattFolge('2', '5'), ['3', '4', '5']);
	assert.deepEqual(blattFolge('7', '2'), ['8', '9', '0', '1', '2']);
	assert.deepEqual(blattFolge('9', '0'), ['0']);
	// Der längste Weg: eine Ziffer zurück sind neun Blätter.
	assert.deepEqual(blattFolge('1', '0'), ['2', '3', '4', '5', '6', '7', '8', '9', '0']);
	// Steht die Ziffer schon da, fällt nichts.
	assert.deepEqual(blattFolge('4', '4'), []);
	// Was keine Ziffer ist, wird getauscht statt geblättert, und nichts läuft endlos.
	assert.deepEqual(blattFolge('x', '3'), ['3']);
	assert.deepEqual(blattFolge('3', undefined), []);
});

test('blattPlan: nur geänderte Ziffern blättern, eine nach der anderen versetzt', () => {
	const plan = (alt, neu) => blattPlan(alt, neu).map(({zeichen, verzug}) => [zeichen, verzug]);
	// 18:27 → 18:57: nur die Zehnerminute.
	assert.deepEqual(plan('18:27', '18:57'), [['1', 0], ['8', 0], [':', 0], ['5', 0], ['7', 0]]);
	// 18:27 → 20:00: alle vier, von links nach rechts versetzt.
	assert.deepEqual(plan('18:27', '20:00'), [['2', 0], ['0', VERSATZ_MS], [':', 0], ['0', 2 * VERSATZ_MS], ['0', 3 * VERSATZ_MS]]);
	// Beim ersten Bild (alt gleich neu) blättert nichts.
	assert.deepEqual(plan('18:27', '18:27').map(([, v]) => v), [0, 0, 0, 0, 0]);
});

test('Tempo: ein Blatt 0,24 s, der längste Wechsel bleibt unter drei Sekunden', () => {
	assert.deepEqual([BLATT_MS, VERSATZ_MS], [240, 140]);
	assert.equal(fallblattDauer('18:27', '18:57'), 3 * BLATT_MS);
	assert.equal(fallblattDauer('18:27', '18:27'), 0);
	// Jede Stelle neun Blätter, die letzte beginnt dreimal versetzt.
	assert.equal(fallblattDauer('11:11', '00:00'), 9 * BLATT_MS + 3 * VERSATZ_MS);
	assert.ok(fallblattDauer('11:11', '00:00') < 3000);
});

test('istUhrzeit: Blätter gibt es nur für eine Uhrzeit, nicht für „offen“', () => {
	assert.deepEqual(['18:27', '00:00', 'offen', '', null, undefined, '8:27', '18:27 Uhr'].map(istUhrzeit), [true, true, false, false, false, false, false, false]);
});
