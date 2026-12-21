import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne} from '../lib/lage.js';
import {frageSchluessel, fragenMerken, offeneFrage, angenommeneAnkunft} from '../lib/rueckfrage.js';
import {z, reise, laeufe, suchen, jetzt} from './fixtures.js';

const lageZu = (versp, t = jetzt, zustand = {}) =>
	berechne({reise: {...reise(false), zustand}, laeufe: laeufe(versp), suchen: suchen(), bahn: {}, verlauf: [], jetzt: t});
const nach = new Date(z(136)).getTime();

test('Schlüssel aus Zug und Plan-Abfahrt', () => {
	assert.equal(frageSchluessel('RE 2', z(135)), `RE 2@${z(135)}`);
});

test('fragenMerken merkt einen gefährdeten Umstieg, nicht den nur durch den Trend gefährdeten', () => {
	const f = fragenMerken({}, lageZu(12), jetzt);
	assert.deepEqual(Object.keys(f), [frageSchluessel('RE 2', z(135))]);
	assert.equal(f[frageSchluessel('RE 2', z(135))].art, 'umstieg');
	assert.deepEqual(fragenMerken({}, lageZu(9), jetzt), {});
});

test('offeneFrage erst nach der Abfahrt, nicht beantwortet, nicht nach der Ankunft', () => {
	const fragen = fragenMerken({}, lageZu(12), jetzt);
	const k = frageSchluessel('RE 2', z(135));
	const o = (t, antworten = {}, v = 12) => offeneFrage({fragen, antworten, plan: lageZu(v, t).plan}, t);
	assert.equal(o(jetzt), null);
	assert.deepEqual([o(nach).text, o(nach).art, o(nach).schluessel], ['Sitzt du im RE 2?', 'umstieg', k]);
	assert.equal(o(nach, {[k]: 'ja'}), null);
	assert.equal(o(new Date(z(200)).getTime(), {}, 0), null);
});

test('angenommeneAnkunft erst fünf Minuten nach der Ankunft der Weiterfahrt', () => {
	const l = lageZu(12, nach, {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}});
	assert.ok(l.verpasst && l.ankunft.weiter);
	const fragen = fragenMerken({}, l, nach);
	const an = l.ankunft.weiter.ankunft;
	assert.equal(fragen[frageSchluessel(l.ankunft.weiter.erster.zug, l.ankunft.weiter.erster.planAb)].art, 'weiter');
	assert.equal(angenommeneAnkunft({fragen, antworten: {}}, l, new Date(an).getTime() + 4 * 60000), null);
	assert.equal(angenommeneAnkunft({fragen, antworten: {}}, l, new Date(an).getTime() + 5 * 60000), an);
});
