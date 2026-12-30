// Die gefahrenen Reisen müssen zeigen, wonach sie heißen: Auf ihnen stehen die Tests des Rückblicks und die Bilder.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {uhr} from '../lib/zeit.js';
import {GEFAHRENE, gefahrene} from './gefahrene.js';

// Name: [Ankunft, Abweichung des Plans vom gebuchten, Stelle und Art des Bruchs der gebuchten Fahrt]
const ERWARTET = {
	gehalten: ['16:00', -1], gehalten_spaet: ['16:24', -1],
	riss_gewechselt: ['16:09', 1, 1, 'umstieg'], riss_gleich: ['16:30', 1, 1, 'umstieg'], ausfall_gewechselt: ['16:30', 1, 1, 'ausfall'],
	frueher_abgewichen: ['15:30', 0], spaeter_gerissen: ['15:30', 0, 1, 'umstieg'], zwei_weichen: ['16:00', 0, 1, 'umstieg'], umweg: ['18:50', 1],
	anderer_zug: ['16:30', -1], angenommen: ['16:30', -1, 1, 'umstieg'], angenommen_ohne_zuege: ['16:30', -1, 1, 'umstieg'],
	ohne_ankunft: [null, -1, 1, 'ausfall'],
};
const OHNE_GEBUCHTE = {ohne_lage: null, alt: '16:30'};

test('Gefahrene Reisen: vollständig, und jede ist gefahren, wonach sie heißt', () => {
	assert.deepEqual(GEFAHRENE.map((g) => g.name).sort(), [...Object.keys(ERWARTET), ...Object.keys(OHNE_GEBUCHTE)].sort());
	for (const [name, [ankunft, abweichung, index, art]] of Object.entries(ERWARTET)) {
		const {reise, lage, runden, protokoll} = gefahrene(name);
		const g = reise.zustand.gebuchtFahrt;
		assert.equal(reise.status, 'beendet', name);
		assert.deepEqual([reise.zustand.ankunft && uhr(reise.zustand.ankunft), g.abweichung, g.bruch?.index, g.bruch?.art], [ankunft, abweichung, index, art], name);
		assert.equal(g.fertig, true, name);
		assert.ok(runden.length > 3 && runden.at(-1) === lage, name);
		assert.equal(protokoll.at(-1).art, ankunft ? 'angekommen' : 'ohne-ankunft', name);
	}
	for (const [name, ankunft] of Object.entries(OHNE_GEBUCHTE)) {
		const {reise} = gefahrene(name);
		assert.deepEqual([reise.zustand.ankunft && uhr(reise.zustand.ankunft), reise.zustand.gebuchtFahrt], [ankunft, undefined], name);
	}
	assert.deepEqual([gefahrene('ohne_lage').lage, gefahrene('ohne_lage').runden], [null, []]);
	assert.doesNotMatch(JSON.stringify(GEFAHRENE), /Bahnhof [A-Z]\b/);
	assert.throws(() => gefahrene('gibt es nicht'), /gibt es nicht/);
});

test('angenommen: der verpasste Zug steht in der letzten Lage als fertig', () => {
	const {lage, reise, protokoll} = gefahrene('angenommen');
	assert.deepEqual(lage.plan.map((p) => [p.zug, p.status]), [['ICE 1', 'fertig'], ['RE 2', 'fertig']]);
	assert.equal(Object.values(reise.zustand.fragen).find((f) => f.art === 'weiter').wahl.abschnitte[0].zug, 'RE 4');
	assert.equal(protokoll.at(-1).daten.angenommen, true);
	assert.equal(Object.values(gefahrene('angenommen_ohne_zuege').reise.zustand.fragen).find((f) => f.art === 'weiter').wahl, null);
});

test('anderer Zug: Antwort im Protokoll, der Plan bleibt', () => {
	const {reise, protokoll} = gefahrene('anderer_zug');
	assert.deepEqual(protokoll.filter((p) => p.art === 'antwort').map((p) => [p.daten.zug, p.daten.antwort, p.daten.anders]), [['RE 2', 'nein', true]]);
	assert.deepEqual(reise.abschnitte.map((a) => a.zug), ['ICE 1', 'RE 2']);
});
