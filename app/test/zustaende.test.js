// Die erfundenen Reisen müssen die Zustände wirklich zeigen, nach denen sie heißen: Auf ihnen stehen die Tests der
// Strecke und die Bilder.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {empfehlung} from '../lib/deutung.js';
import {ZUSTAENDE, zustand, verschieben} from './zustaende.js';

const lage = (name) => zustand(name).lage;
const zuege = (w) => w?.zuege.join(' + ') ?? null;

// Name: [Anlass des Satzes, reißt der Plan]
const ERWARTET = {
	abfahrt: ['abfahrt', false], sicher: ['sicher', false], knapp: ['knapp', false], gefaehrdet: ['gefaehrdet', false],
	nicht_erreichbar: ['nicht_erreichbar', true], verpasst: ['verpasst', true], verpasst_nein: ['verpasst', true],
	rueckfrage: ['frage', false], weiter_frage: ['frage', true], wartet: ['warten', false],
	ausfall_start: ['ausfall', true], ausfall_anschluss: ['ausfall', true], halt_fehlt: ['halt_fehlt', true],
	vorher: ['vorher', true], vorher_halt: ['vorher', true],
	nach_verpassen_frei: ['nicht_erreichbar', true], ersetzt: ['nicht_erreichbar', true], keine_weiterfahrt: ['keine_weiterfahrt', true],
	gewaehlt_gerissen: ['sicher', false], gewaehlt_fahrbar: ['sicher', false], zweiter_riss: ['nicht_erreichbar', true], zurueck_gebucht: ['abfahrt', false],
	bus: ['sicher', false], drei_umstiege: ['sicher', false], spaeterer_riss: ['nicht_erreichbar', true], ohne_gleise: ['knapp', false],
	zwei_gefaehrdet: ['gefaehrdet', false], woanders: ['warten', false],
};
const OHNE_LAGE = ['vor_beobachtung', 'vor_beobachtung_problem'];

test('Zustände: vollständig, und jeder zeigt, wonach er heißt', () => {
	assert.deepEqual(ZUSTAENDE.map((s) => s.name).sort(), [...Object.keys(ERWARTET), ...OHNE_LAGE].sort());
	for (const [name, [anlass, reisst]] of Object.entries(ERWARTET)) {
		assert.equal(empfehlung(lage(name)).anlass, anlass, name);
		assert.equal(Boolean(lage(name).ankunft.geplatzt), reisst, name);
	}
	for (const name of OHNE_LAGE) assert.equal(lage(name), null, name);
	assert.throws(() => zustand('gibt es nicht'), /gibt es nicht/);
});

test('Zustände: Puffer und Weiterfahrt im Einzelnen', () => {
	const puffer = (name, i = 0) => lage(name).plan[i].umstieg.pufferMin;
	assert.deepEqual(['knapp', 'nicht_erreichbar', 'verpasst', 'verpasst_nein', 'bus'].map((n) => puffer(n)), [5, -8, -10, 1, 13]);
	const weiter = (name) => [zuege(lage(name).ankunft.weiter), lage(name).ankunft.weiter?.bahnhof.name];
	assert.equal(zuege(lage('gefaehrdet').ankunft.planB), 'RE 4');
	assert.deepEqual(weiter('nicht_erreichbar'), ['RE 4', 'Stuttgart Hbf']);
	assert.deepEqual(weiter('ausfall_start'), ['RE 7 + ICE 1', 'Göttingen']);
	assert.deepEqual(weiter('ausfall_anschluss'), ['RE 4', 'Stuttgart Hbf']);
	assert.deepEqual(weiter('halt_fehlt'), ['RE 9', 'Frankfurt(Main) Flughafen Fernbf']);
	assert.deepEqual(weiter('vorher'), ['RE 7 + ICE 1', 'Göttingen']);
	assert.deepEqual(weiter('vorher_halt'), ['RE 9', 'Frankfurt(Main) Flughafen Fernbf']);
	assert.deepEqual(weiter('zweiter_riss'), ['RE 6', 'Stuttgart Hbf']);
	assert.deepEqual(weiter('spaeterer_riss'), ['RB 12', 'Leipzig Hbf']);
	assert.equal(lage('nach_verpassen_frei').ankunft.weiter.nachVerpassenFrei, true);
	assert.equal(lage('ersetzt').ankunft.weiter.ersetzt, 'ICE 1');
	assert.equal(lage('keine_weiterfahrt').ankunft.weiter, null);
	assert.deepEqual(['gewaehlt_gerissen', 'gewaehlt_fahrbar', 'zurueck_gebucht'].map((n) => lage(n).gebucht.fahrbar), [false, true, true]);
	assert.equal(lage('wartet').aktuell, 1);
	assert.equal(lage('bus').plan[1].fussDanachMin, 9);
	assert.equal(lage('bus').ankunft.abweichungMin, 0, 'Alle Züge sind pünktlich: Der Fußweg ist keine Verspätung');
	assert.deepEqual([lage('zwei_gefaehrdet').aktuell, puffer('zwei_gefaehrdet', 0), puffer('zwei_gefaehrdet', 1), zuege(lage('zwei_gefaehrdet').ankunft.planB)], [1, 3, 3, 'ICE 71']);
	assert.equal(lage('weiter_frage').frage.zug, 'RE 4');
	assert.deepEqual([lage('woanders').plan[0].umstieg, lage('woanders').plan[1].von.name], [null, 'Hamburg-Altona']);
	assert.equal(lage('drei_umstiege').plan.length, 4);
	assert.equal(zustand('vor_beobachtung_problem').reise.zustand.vorabend.probleme[0].text, 'RE 2 fällt aus');
});

test('Zustände: echte Namen, Gleise überall außer ohne_gleise', () => {
	for (const s of ZUSTAENDE) assert.doesNotMatch(JSON.stringify([s.reise, s.lage]), /Bahnhof [A-Z]\b/, s.name);
	const gleise = (name) => lage(name).plan.flatMap((p) => [p.gleisAb, p.gleisAn]);
	assert.ok(gleise('knapp').every(Boolean));
	assert.ok(gleise('ohne_gleise').every((g) => g == null));
});

test('verschieben: alle Zeiten, auch in Schlüsseln, sonst nichts', () => {
	const w = {ab: '2027-02-03T12:00:00.000Z', n: 3, leer: null, f: {'RE 2@2027-02-03T12:00:00.000Z': 'nein'}};
	assert.deepEqual(verschieben(w, 60000), {ab: '2027-02-03T12:01:00.000Z', n: 3, leer: null, f: {'RE 2@2027-02-03T12:01:00.000Z': 'nein'}});
	assert.equal(w.ab, '2027-02-03T12:00:00.000Z');
});
