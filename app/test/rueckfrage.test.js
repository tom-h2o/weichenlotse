import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne} from '../lib/lage.js';
import {frageSchluessel, fragenMerken, offeneFrage, angenommeneAnkunft, annahme} from '../lib/rueckfrage.js';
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

const nein = () => lageZu(12, nach, {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}});
const kWeiter = (l) => frageSchluessel(l.ankunft.weiter.erster.zug, l.ankunft.weiter.erster.planAb);

test('offeneFrage: Weiterfahrt nach ihrer Abfahrt offen, nach ihrer Ankunft nicht mehr', () => {
	const l = nein();
	const fragen = fragenMerken({}, l, nach);
	const w = l.ankunft.weiter;
	assert.equal(offeneFrage({fragen, antworten: {}, plan: l.plan}, new Date(w.erster.ab).getTime() - 60000), null);
	assert.equal(offeneFrage({fragen, antworten: {}, plan: l.plan}, new Date(w.erster.ab).getTime()).art, 'weiter');
	assert.equal(offeneFrage({fragen, antworten: {}, plan: l.plan}, new Date(w.ankunft).getTime()), null);
});

test('fragenMerken speichert den Bahnhof der Weiterfahrt als Namen', () => {
	const l = nein();
	assert.equal(typeof l.ankunft.weiter.bahnhof, 'object');
	const f = fragenMerken({}, l, nach)[kWeiter(l)];
	assert.equal(f.bahnhof, l.ankunft.weiter.bahnhof.name);
	assert.equal(typeof f.bahnhof, 'string');
});

test('fragenMerken lässt überholte und nicht mehr aktuelle Weiterfahrten fallen', () => {
	const l = nein();
	const alt = {art: 'weiter', option: 'x', zug: 'ICE 7', bahnhof: 'Bahnhof C', ab: z(100), ankunft: z(150)};
	const f = fragenMerken({[frageSchluessel('ICE 7', z(100))]: alt}, l, nach);
	assert.deepEqual(Object.keys(f).filter((k) => f[k].art === 'weiter'), [kWeiter(l)]);
	// Beantwortete bleiben.
	const b = fragenMerken({[frageSchluessel('ICE 7', z(100))]: alt}, l, nach, {[frageSchluessel('ICE 7', z(100))]: 'nein'});
	assert.equal(Object.keys(b).filter((k) => b[k].art === 'weiter').length, 2);
	// Ohne verpassten Anschluss entfällt die unbeantwortete Weiterfahrt.
	const ohne = fragenMerken(fragenMerken({}, l, nach), lageZu(0), nach);
	assert.equal(Object.values(ohne).some((x) => x.art === 'weiter'), false);
});

test('annahme: beendet die Reise mit der Ankunft der Weiterfahrt, nur einmal vermerken', () => {
	const l = nein();
	const fragen = fragenMerken({}, l, nach);
	const an = new Date(l.ankunft.weiter.ankunft).getTime();
	assert.equal(annahme({fragen}, l, z(180), an + 4 * 60000), null);
	const a = annahme({fragen}, l, z(180), an + 5 * 60000);
	assert.equal(a.neu, true);
	assert.equal(a.vermerk.angenommen, true);
	assert.equal(a.vermerk.ankunft, l.ankunft.weiter.ankunft);
	assert.equal(typeof a.vermerk.abweichungMin, 'number');
	assert.equal(annahme({fragen, ankunft: a.ankunft}, l, z(180), an + 5 * 60000).neu, false);
});
