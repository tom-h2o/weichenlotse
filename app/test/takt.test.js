import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alleRechnen} from '../lib/takt.js';
import {vermerkText} from '../lib/vermerke.js';

test('Scheitert eine Reise, laufen die anderen weiter', async (t) => {
	const fehler = t.mock.method(console, 'error', () => {});
	const fertig = [];
	await alleRechnen([1, 2, 3, 4, 5].map((id) => ({id})), async ({id}) => { if (id === 2) throw new Error('kaputt'); fertig.push(id); }, {zugleich: 2});
	assert.deepEqual(fertig.sort(), [1, 3, 4, 5]);
	assert.equal(fehler.mock.callCount(), 1);
	await alleRechnen([], async () => assert.fail('nichts zu rechnen'));
});

test('Vermerke: Ändern und Entfernen haben einen Satz, eine Meldung sagt, ob sie ankam', () => {
	const text = (art, daten) => vermerkText({art, daten});
	assert.equal(text('geaendert', {seite: 'davor', zuege: ['RE 1', 'S 2']}), 'Vorn geändert: RE 1, S 2');
	assert.equal(text('geaendert', {seite: 'danach', zuege: ['RE 1']}), 'Hinten geändert: RE 1');
	assert.equal(text('entfernt', {seite: 'danach'}), 'Angehängtes Stück hinten entfernt');
	assert.equal(text('gemeldet', {titel: 'x', geraete: 1}), 'Push-Meldung verschickt');
	assert.equal(text('gemeldet', {titel: 'x', geraete: 0}), 'Push-Meldung nicht zugestellt');
	assert.equal(text('ohne-ankunft', null), 'Beobachtung beendet, ohne Ankunft laut Daten');
	assert.equal(text('unbekannt', null), 'unbekannt');
});
