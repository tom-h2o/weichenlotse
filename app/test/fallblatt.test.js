// Das Fallblatt an der großen Ankunftszeit: welche Blätter fallen, in welcher Reihenfolge, wie lange.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BLATT_MS, VERSATZ_MS, istUhrzeit, blattFolge, blattPlan, fallblattDauer,
	BUCHSTABE_MS, BUCHSTABE_VERSATZ_MS, GRUSS_VORLAUF_MS, GRUSS_HOECHSTENS, WARTE_TEXT, gruss, grussText, buchstabenFolge, grussPlan, grussDauer} from '../lib/fallblatt.js';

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

// ---------- Der Gruß auf dem Ladebildschirm ----------

test('gruss: „HALLO“ und der Vorname, in Großbuchstaben wie auf der Tafel', () => {
	assert.deepEqual(gruss('Thomas Huber'), ['HALLO', 'THOMAS']);
	assert.deepEqual(gruss('  jörg '), ['HALLO', 'JÖRG']);
	assert.deepEqual(gruss('Hans-Peter Müller'), ['HALLO', 'HANS-PETER']);
	// Ohne Namen, etwa beim allerersten Start, steht nur der Gruß da.
	for (const ohne of [null, undefined, '', '   ']) assert.deepEqual(gruss(ohne), ['HALLO']);
	// Die Tafel hat elf Blätter je Reihe. Ein längerer Vorname bleibt weg, statt abgeschnitten zu werden.
	assert.equal(GRUSS_HOECHSTENS, 11);
	assert.deepEqual(gruss('Maximiliane Muster'), ['HALLO', 'MAXIMILIANE']);
	assert.deepEqual(gruss('Maximilianus Muster'), ['HALLO']);
});

test('grussText: was VoiceOver liest, in normaler Schreibweise', () => {
	assert.equal(grussText('Thomas Huber'), 'Hallo Thomas');
	assert.equal(grussText(null), 'Hallo');
	assert.equal(grussText('Maximilianus Muster'), 'Hallo');
});

test('buchstabenFolge: höchstens vier Blätter, in der Reihenfolge der Tafel', () => {
	assert.deepEqual(buchstabenFolge('T'), ['Q', 'R', 'S', 'T']);
	assert.deepEqual(buchstabenFolge('B'), ['A', 'B']);
	assert.deepEqual(buchstabenFolge('A'), ['A']);
	assert.deepEqual(buchstabenFolge('Ä'), ['X', 'Y', 'Z', 'Ä']);
	// Was kein Buchstabe der Tafel ist, fällt mit einem Blatt.
	assert.deepEqual(buchstabenFolge('-'), ['-']);
});

test('grussPlan: Blatt für Blatt von links nach rechts, die zweite Reihe schließt an', () => {
	const plan = grussPlan(['HALLO', 'TOM']);
	assert.deepEqual(plan.map((reihe) => reihe.map((b) => b.zeichen).join('')), ['HALLO', 'TOM']);
	assert.deepEqual(plan.flat().map((b) => b.verzug), [0, 1, 2, 3, 4, 5, 6, 7].map((n) => GRUSS_VORLAUF_MS + n * BUCHSTABE_VERSATZ_MS));
	assert.deepEqual(plan[1][0].folge, ['Q', 'R', 'S', 'T']);
});

test('Gruß: flott, „HALLO THOMAS“ steht in unter einer Sekunde', () => {
	assert.deepEqual([BUCHSTABE_MS, BUCHSTABE_VERSATZ_MS, GRUSS_VORLAUF_MS], [90, 45, 100]);
	assert.equal(grussDauer(['HALLO', 'THOMAS']), 100 + 10 * 45 + 4 * 90);
	assert.ok(grussDauer(['HALLO', 'THOMAS']) < 1000);
	assert.equal(grussDauer(['HALLO']), 100 + 4 * 45 + 4 * 90);
});

test('Wartetexte: beim Laden und beim Prüfen der Anmeldung', () => {
	assert.deepEqual(WARTE_TEXT, {laden: 'Verbindungen werden geprüft …', anmelden: 'Anmeldung wird geprüft …'});
});
