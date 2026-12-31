// Die Startseite: was sie über laufende, geplante und gefahrene Reisen sagt. Dieselben erfundenen Reisen wie auf der Reiseseite.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {z} from './fixtures.js';
import {ZUSTAENDE, zustand, DREI, rechnen, grundDrei, laeufeDrei, suche, fahrt} from './zustaende.js';
import {GEFAHRENE, gefahrene} from './gefahrene.js';
import {ankunftZeilen, empfehlung, zusammen, umstiegBild} from '../lib/deutung.js';
import {istAngenommen} from '../lib/rueckfrage.js';
import {tagWort} from '../lib/zeit.js';
import {startseite, zuLaden} from '../lib/start.js';

const iso = (ms) => new Date(ms).toISOString();
const MIN = 60000;
function eine(name, {status = 'bereit', reise = {}, lage, jetzt, alt = 0} = {}) {
	const x = zustand(name), l = lage === undefined ? x.lage : lage, nun = jetzt ?? x.jetzt;
	return startseite([{...x.reise, id: 'x', status, ...reise}], {x: l && {zeit: iso(nun - alt * MIN), lage: l}}, nun);
}

test('Fläche: knapp, ohne Satz, denn das Schild sagt es schon', () => {
	const [f] = eine('knapp').laufend;
	assert.deepEqual({...f, gleis: {...f.gleis, hier: null}}, {
		id: 'x', href: '/reise/x', ab: 'ab 13:02 Köln Hbf', ziel: 'Tübingen Hbf', ankunft: {oben: 'pünktlich', zeit: '16:00'}, stand: null, satz: null,
		gleis: {vorbei: 0, zug: 'ICE 1', hier: null, vor: 0, schild: {ort: 'Stuttgart Hbf', text: 'knapp, 5 min', zeichen: 'gelb'}, weiche: null, danach: 'RE 2', nach: 0},
		sprich: 'Umstieg in Stuttgart Hbf: 5 Minuten, knapp',
	});
	assert.ok(f.gleis.hier > .2 && f.gleis.hier < .3);
});

// Name: [Schild, Zeichen, Weiche, Zug, danach, vor, nach]
const GLEISE = {
	nicht_erreichbar: ['Stuttgart Hbf: 8 min zu spät', 'kreuz', 'hinter', 'ICE 1', 'RE 4', 0, 0],
	verpasst_nein: ['Stuttgart Hbf: verpasst', 'kreuz', 'hinter', 'ICE 1', 'RE 4', 0, 0],
	rueckfrage: ['Stuttgart Hbf: Frage offen', null, null, 'ICE 1', 'RE 2', 0, 0],
	weiter_frage: ['Stuttgart Hbf: 10 min zu spät', 'kreuz', null, 'ICE 1', null, 0, 0],
	ausfall_start: ['Göttingen: RE 5 fällt aus', 'kreuz', 'hinter', null, 'RE 7', 0, 1],
	ausfall_anschluss: ['Stuttgart Hbf: fällt aus', 'kreuz', 'hinter', 'ICE 1', 'RE 4', 0, 0],
	halt_fehlt: ['Stuttgart Hbf: nicht erreichbar', 'kreuz', 'vor', 'ICE 1', 'RE 9', 0, 0],
	vorher: ['Hannover Hbf: 12 min zu spät', 'kreuz', 'vor', null, 'RE 7', 0, 1],
	vorher_halt: ['Stuttgart Hbf: 8 min zu spät', 'kreuz', 'vor', 'ICE 1', 'RE 9', 0, 0],
	keine_weiterfahrt: ['Stuttgart Hbf: 8 min zu spät', 'kreuz', 'hinter', 'ICE 1', null, 0, 0],
	drei_umstiege: ['Hamburg Hbf: sicher, 20 min', 'gruen', null, 'RE 10', 'ICE 5', 0, 2],
	spaeterer_riss: ['Leipzig Hbf: 8 min zu spät', 'kreuz', 'hinter', 'RE 10', 'RB 12', 2, 0],
	zwei_gefaehrdet: ['Hamburg Hbf: gefährdet, 3 min', 'rot', null, 'RE 10', 'ICE 5', 0, 2],
	woanders: ['Berlin Hbf: sicher, 10 min', 'gruen', null, 'RE 77', 'ICE 7', 0, 1],
};
test('Gleis: Schild, Weiche und Züge je Zustand', () => {
	for (const [name, erwartet] of Object.entries(GLEISE)) {
		const {schild: s, weiche, zug, danach, vor, nach} = eine(name).laufend[0].gleis;
		assert.deepEqual([`${s.ort}: ${s.text}`, s.zeichen, weiche, zug, danach, vor, nach], erwartet, name);
	}
	assert.equal(eine('ausfall_start').laufend[0].sprich, 'RE 5 fällt aus');
	assert.equal(eine('nicht_erreichbar').laufend[0].sprich, 'Umstieg in Stuttgart Hbf: 8 Minuten zu spät, voraussichtlich nicht erreichbar');
});

test('Gleis: Reißt es erst später, stehen vor der Weiche nur die Umstiege, die man noch nutzt', () => {
	const spaeter = (von, ab, minute) => {
		const x = rechnen(DREI, {reise: {...grundDrei(), ticket: {art: 'flexpreis'}}, laeufe: laeufeDrei(20), minute, suchen: [suche(von, minute, fahrt('RE 99', 'v9', false, von, ab, 'E', 400))]});
		const {gleis: g} = startseite([{...x.reise, id: 'x', status: 'bereit'}], {x: {zeit: iso(x.jetzt), lage: x.lage}}, x.jetzt).laufend[0];
		return [g.schild.ort, g.weiche, g.vor, g.danach, g.nach, g.zug];
	};
	assert.deepEqual(spaeter('C', 230, 60), ['Leipzig Hbf', 'vor', 1, 'RE 99', 0, 'ICE 5'], 'in Berlin umsteigen, das liegt noch vor einem');
	assert.deepEqual(spaeter('B', 90, 60), ['Leipzig Hbf', 'vor', 0, 'RE 99', 0, null], 'gleich hier in Hamburg');
	assert.deepEqual(spaeter('A', 10, -20), ['Leipzig Hbf', 'vor', 0, 'RE 99', 0, null], 'gar nicht erst einsteigen');
});

test('Satz und Ankunft: dieselben Worte wie auf der Reiseseite', () => {
	for (const {name, lage} of ZUSTAENDE.filter((x) => x.lage)) {
		const rat = empfehlung(lage), [f] = eine(name).laufend;
		assert.equal(f.satz, ['sicher', 'knapp'].includes(rat.anlass) ? null : zusammen(rat.text), name);
		assert.equal(f.ankunft.zeit, ankunftZeilen(lage).zeit, name);
		assert.ok(f.ankunft.oben, name);
	}
	const ankunft = (name) => Object.values(eine(name).laufend[0].ankunft);
	assert.deepEqual(ankunft('nicht_erreichbar'), ['geplant 16:00, voraussichtlich', '16:30']);
	assert.deepEqual(ankunft('ausfall_start'), ['frühestens', '16:00']);
	assert.deepEqual(ankunft('keine_weiterfahrt'), ['geplant 16:00', 'offen']);
});

test('Start: Fährt schon der erste Zug nicht mehr mit, steht keine Abfahrt da', () => {
	assert.equal(eine('ausfall_start').laufend[0].ab, 'ab Göttingen');
	assert.equal(eine('vorher').laufend[0].ab, 'ab Göttingen');
});

test('Standort: im Zug, vor der Abfahrt, am Umstieg im Schild', () => {
	const hier = (name) => eine(name).laufend[0].gleis.hier;
	assert.deepEqual(['abfahrt', 'wartet', 'rueckfrage', 'verpasst_nein', 'woanders', 'ausfall_start', 'vorher'].map(hier), [0, null, null, null, 0, null, 0]);
	assert.ok(hier('drei_umstiege') > .4 && hier('drei_umstiege') < .6);
});

test('Rückfrage: Das Schild sagt „Frage offen“, nicht nur „offen“', () => {
	assert.equal(eine('rueckfrage').laufend[0].gleis.schild.text, 'Frage offen');
	assert.equal(eine('knapp').laufend[0].gleis.schild.text, 'knapp, 5 min');
	// Auf der Reiseseite bleibt es beim Wort „offen“, dort steht „Rückfrage oben“ daneben.
	assert.equal(umstiegBild(zustand('rueckfrage').lage, 0).wort, 'offen');
});

test('Rückfrage: Eine gerade beantwortete Frage steht nicht mehr da', () => {
	const {reise, lage} = zustand('rueckfrage');
	const [f] = eine('rueckfrage', {reise: {zustand: {...reise.zustand, antworten: {[lage.frage.schluessel]: 'ja'}}}}).laufend;
	assert.doesNotMatch(f.gleis.schild?.text ?? '', /offen/);
	assert.doesNotMatch(f.satz ?? '', /Sitzt du/);
});

test('angekommen, aber noch nicht abgeschlossen: Fläche ohne Satz, der Punkt am Ende', () => {
	const g = gefahrene('gehalten');
	const {eigeneReiseFertig, ...rest} = g.reise.zustand;
	const {laufend: [f], gefahren} = startseite([{...g.reise, id: 'x', status: 'bereit', zustand: rest}], {x: {zeit: iso(g.jetzt), lage: g.lage}}, g.jetzt);
	assert.deepEqual([f.satz, f.gleis.hier, f.gleis.schild, f.gleis.vorbei, f.gleis.zug, f.ankunft.zeit], [null, 1, null, 1, 'RE 2', '16:00']);
	assert.deepEqual(gefahren, []);
});

test('ohne Umstieg: ein Gleis ohne Schild', () => {
	const {lage, reise} = zustand('sicher');
	const direkt = {...lage, plan: [{...lage.plan[0], umstieg: null}], reiseziel: 'Stuttgart Hbf'};
	const [f] = eine('sicher', {lage: direkt, reise: {...reise, ziel: 'Stuttgart Hbf', abschnitte: reise.abschnitte.slice(0, 1)}}).laufend;
	assert.deepEqual([f.gleis.schild, f.gleis.danach, f.gleis.nach, f.sprich, f.gleis.zug], [null, null, 0, null, 'ICE 1']);
});

test('alter Stand: ab 8 Minuten mit Uhrzeit', () => {
	assert.equal(eine('knapp', {alt: 7}).laufend[0].stand, null);
	assert.equal(eine('knapp', {alt: 8}).laufend[0].stand, 'Stand 13:22');
});

test('noch keine Lage: Die Reise steht unter „Geplant“ und fehlt nicht', () => {
	const {laufend, geplant: [r]} = eine('abfahrt', {lage: null});
	assert.deepEqual([laufend, r.vermerk, r.href], [[], 'wird gleich beobachtet', '/reise/x']);
	// Eine Lage von vor der Beobachtung zählt nicht: Wer Tage vorher etwas ändert, löst eine Runde aus.
	const frueh = eine('abfahrt', {jetzt: Date.parse(z(-600))});
	assert.deepEqual([frueh.laufend, frueh.geplant[0].vermerk], [[], 'Beobachtung ab 11:02']);
});

test('Geplant: Tag, Route, Umstiege und Vermerk', () => {
	const morgens = {jetzt: Date.parse(z(-300))}, amVorabend = {jetzt: Date.parse(z(-1000))};
	assert.deepEqual(eine('vor_beobachtung', morgens).geplant, [{id: 'x', href: '/reise/x', tag: 'heute', zeit: '13:02', route: 'Köln Hbf – Tübingen Hbf',
		ueber: 'über Stuttgart Hbf', an: null, vermerk: 'Beobachtung ab 11:02', stoerung: null}]);
	assert.equal(eine('vor_beobachtung', amVorabend).geplant[0].tag, 'morgen');
	const [problem] = eine('vor_beobachtung_problem').geplant;
	assert.deepEqual([problem.stoerung, problem.vermerk], ['RE 2 fällt aus', null]);
	const [entwurf] = eine('vor_beobachtung', {status: 'entwurf'}).geplant;
	assert.deepEqual([entwurf.vermerk, entwurf.href], ['Ticket zuordnen', '/reise/x/ticket']);
	assert.equal(eine('drei_umstiege', {lage: null}).geplant[0].ueber, 'über Hamburg Hbf, Berlin Hbf und Leipzig Hbf');
});

test('Gefahren: Ankunft gegen den Plan, angenommen und unbekannt', () => {
	const {gefahren} = startseite(GEFAHRENE.map((g) => ({...g.reise, id: g.name})), {}, gefahrene('gehalten').jetzt + 24 * 60 * MIN);
	const an = (name) => gefahren.find((r) => r.id === name).an;
	assert.deepEqual([gefahren[0].tag, gefahren[0].href, gefahren.length], ['gestern', '/reise/gehalten/rueckblick', GEFAHRENE.length]);
	assert.deepEqual(['gehalten', 'gehalten_spaet', 'riss_gewechselt', 'frueher_abgewichen', 'angenommen', 'ohne_ankunft'].map(an),
		['an 16:00, pünktlich', 'an 16:24, 24 min später', 'an 16:09, 9 min später', 'an 15:30, 30 min früher', 'vermutlich an 16:30, 30 min später', 'Ankunft unbekannt']);
	assert.equal(gefahren[0].ueber, null, 'Hier zählt, wann man ankam');
	for (const {name, reise, protokoll} of GEFAHRENE) {
		assert.equal(istAngenommen(reise.zustand), Boolean(protokoll.find((p) => p.art === 'angekommen')?.daten.angenommen), name);
	}
});

test('Reihenfolge und Laden: das Nächste zuerst, geladen wird nur, was beobachtet wird', () => {
	const {reise, lage, jetzt} = zustand('sicher');
	const r = (id, minute, mehr) => ({...reise, id, status: 'bereit', abfahrt: z(minute), ...mehr});
	const reisen = [r('spaet', 900), r('b', 10), r('a', 2), r('frueh', 300), r('neu', 20, {status: 'entwurf'}), r('fertig', -300, {status: 'beendet'}), r('fertig2', -900, {status: 'beendet'})];
	assert.deepEqual(zuLaden(reisen, jetzt), ['b', 'a']);
	const s = startseite(reisen, {a: {zeit: iso(jetzt), lage}, b: {zeit: iso(jetzt), lage}}, jetzt);
	assert.deepEqual([s.laufend, s.geplant, s.gefahren].map((l) => l.map((x) => x.id)), [['a', 'b'], ['neu', 'frueh', 'spaet'], ['fertig', 'fertig2']]);
});

test('tagWort: nach deutschem Kalendertag, auch über Mitternacht', () => {
	const nachts = Date.parse('2027-02-03T23:10:00Z');
	assert.equal(tagWort('2027-02-03T22:50:00Z', nachts), 'gestern');
	assert.equal(tagWort('2027-02-04T10:00:00Z', nachts), 'heute');
	assert.equal(tagWort('2027-02-05T10:00:00Z', nachts), 'morgen');
	assert.equal(tagWort('2027-02-02T22:50:00Z', nachts), 'Di., 02.02.');
	// Der Tag der Zeitumstellung hat 23 Stunden.
	assert.equal(tagWort('2027-03-27T23:30:00Z', Date.parse('2027-03-28T22:30:00Z')), 'gestern');
});
