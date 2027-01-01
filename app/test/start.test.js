// Die Startseite: was sie über laufende, geplante und gefahrene Reisen sagt. Dieselben erfundenen Reisen wie auf der Reiseseite.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {z} from './fixtures.js';
import {ZUSTAENDE, zustand, DREI, rechnen, grundDrei, laeufeDrei, suche, fahrt} from './zustaende.js';
import {GEFAHRENE, gefahrene} from './gefahrene.js';
import {ankunftZeilen, empfehlung, zusammen} from '../lib/deutung.js';
import {istAngenommen} from '../lib/rueckfrage.js';
import {tagWort} from '../lib/zeit.js';
import {beimOeffnen, startseite, zuLaden} from '../lib/start.js';

const iso = (ms) => new Date(ms).toISOString();
const MIN = 60000;
function eine(name, {status = 'bereit', reise = {}, lage, jetzt, alt = 0} = {}) {
	const x = zustand(name), l = lage === undefined ? x.lage : lage, nun = jetzt ?? x.jetzt;
	return startseite([{...x.reise, id: 'x', status, ...reise}], {x: l && {zeit: iso(nun - alt * MIN), lage: l}}, nun);
}

test('Laufende Reise: Start, Ziel, Ankunft und der nächste Umstieg, mehr nicht', () => {
	assert.deepEqual(eine('sicher').laufend, [{
		id: 'x', href: '/reise/x', ab: 'ab 13:02 Köln Hbf', ziel: 'Tübingen Hbf', ankunft: {oben: 'pünktlich', zeit: '16:00'},
		umstieg: 'Nächster Umstieg 15:00 Stuttgart Hbf, sicher', satz: null, stand: null,
	}]);
});

// Was unter der Ankunft steht, je Zustand: der nächste Umstieg, solange nichts zu tun ist, sonst der Satz der Reiseseite.
const ZEILEN = {
	knapp: ['Nächster Umstieg 15:10 Stuttgart Hbf, knapp, 5\u00a0min', null],
	drei_umstiege: ['Nächster Umstieg 14:00 Hamburg Hbf, sicher', null],
	gewaehlt_gerissen: ['Nächster Umstieg 15:23 Stuttgart Hbf, sicher', null],
	abfahrt: [null, 'Um 13:02 in ICE 1 einsteigen, Gleis 1.'],
	wartet: [null, 'In Stuttgart Hbf auf RE 2 warten, Gleis 8, ab 15:15.'],
	gefaehrdet: [null, 'In Stuttgart Hbf zügig zum RE 2, Gleis 8. 3 min zum Umsteigen.'],
	nicht_erreichbar: [null, 'In Stuttgart Hbf zum RE 2 gehen, Gleis 8. Ist er weg: RE 4 um 15:45.'],
	rueckfrage: [null, 'Sitzt du im RE 2?'],
	ausfall_start: [null, 'RE 5 fällt aus. Nimm RE 7 um 13:35 ab Göttingen.'],
};
test('Laufende Reise: der nächste Umstieg oder der Satz, nie beides', () => {
	for (const [name, erwartet] of Object.entries(ZEILEN)) {
		const [f] = eine(name).laufend;
		assert.deepEqual([f.umstieg, f.satz?.replaceAll('\u00a0', ' ') ?? null], erwartet, name);
	}
});

test('Satz und Ankunft: dieselben Worte wie auf der Reiseseite', () => {
	for (const {name, lage} of ZUSTAENDE.filter((x) => x.lage)) {
		const rat = empfehlung(lage), [f] = eine(name).laufend;
		if (f.umstieg) assert.ok(['sicher', 'knapp'].includes(rat.anlass) && f.satz === null, name);
		else assert.equal(f.satz, zusammen(rat.text), name);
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

test('Rückfrage: Eine gerade beantwortete Frage steht nicht mehr da', () => {
	const {reise, lage} = zustand('rueckfrage');
	const [f] = eine('rueckfrage', {reise: {zustand: {...reise.zustand, antworten: {[lage.frage.schluessel]: 'ja'}}}}).laufend;
	assert.doesNotMatch(f.satz ?? '', /Sitzt du/);
});

test('angekommen, aber noch nicht abgeschlossen: weder Umstieg noch Satz', () => {
	const g = gefahrene('gehalten');
	const {eigeneReiseFertig, ...rest} = g.reise.zustand;
	const {laufend: [f], gefahren} = startseite([{...g.reise, id: 'x', status: 'bereit', zustand: rest}], {x: {zeit: iso(g.jetzt), lage: g.lage}}, g.jetzt);
	assert.deepEqual([f.satz, f.umstieg, f.ankunft.zeit], [null, null, '16:00']);
	assert.deepEqual(gefahren, []);
});

test('ohne Umstieg: der Satz der Reiseseite', () => {
	const {lage, reise} = zustand('sicher');
	const direkt = {...lage, plan: [{...lage.plan[0], umstieg: null}], reiseziel: 'Stuttgart Hbf'};
	const [f] = eine('sicher', {lage: direkt, reise: {...reise, ziel: 'Stuttgart Hbf', abschnitte: reise.abschnitte.slice(0, 1)}}).laufend;
	assert.deepEqual([f.umstieg, f.satz], [null, zusammen(empfehlung(direkt).text)]);
	assert.ok(f.satz);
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

test('Geplant: Route, Tag, Umstiege und Vermerk', () => {
	const morgens = {jetzt: Date.parse(z(-300))}, amVorabend = {jetzt: Date.parse(z(-1000))};
	assert.deepEqual(eine('vor_beobachtung', morgens).geplant, [{id: 'x', href: '/reise/x', route: 'Köln – Tübingen',
		zeile: 'heute 13:02, über Stuttgart', vermerk: 'Beobachtung ab 11:02', stoerung: null}]);
	assert.equal(eine('vor_beobachtung', amVorabend).geplant[0].zeile, 'morgen 13:02, über Stuttgart');
	const [problem] = eine('vor_beobachtung_problem').geplant;
	assert.deepEqual([problem.stoerung, problem.vermerk], ['RE 2 fällt aus', null]);
	const [entwurf] = eine('vor_beobachtung', {status: 'entwurf'}).geplant;
	assert.deepEqual([entwurf.vermerk, entwurf.href], ['Ticket zuordnen', '/reise/x/ticket']);
	assert.match(eine('drei_umstiege', {lage: null}).geplant[0].zeile, /, über Hamburg, Berlin und Leipzig$/);
});

test('Namen in den Zeilen: ohne „Hbf“ und Klammer davor, andere Bahnhöfe bleiben ganz', () => {
	const route = (start, ziel) => eine('vor_beobachtung', {reise: {start, ziel}}).geplant[0].route;
	assert.equal(route('Münster(Westf)Hbf', 'Bonn Hbf'), 'Münster – Bonn');
	assert.equal(route('Frankfurt(Main)Hbf', 'Halle (Saale) Hbf'), 'Frankfurt – Halle');
	assert.equal(route('Hamburg-Altona', 'Frankfurt(Main) Flughafen Fernbf'), 'Hamburg-Altona – Frankfurt(Main) Flughafen Fernbf');
	assert.equal(route('Brückenweg, Gruibingen', 'Frankfurt(Oder)'), 'Brückenweg, Gruibingen – Frankfurt(Oder)');
});

test('Gefahren: Ankunft gegen den Plan, angenommen und unbekannt', () => {
	const {gefahren} = startseite(GEFAHRENE.map((g) => ({...g.reise, id: g.name})), {}, gefahrene('gehalten').jetzt + 24 * 60 * MIN);
	const zeile = (name) => gefahren.find((r) => r.id === name).zeile;
	assert.deepEqual([gefahren[0].href, gefahren[0].vermerk, gefahren.length], ['/reise/gehalten/rueckblick', null, GEFAHRENE.length]);
	assert.deepEqual(['gehalten', 'gehalten_spaet', 'riss_gewechselt', 'frueher_abgewichen', 'angenommen', 'ohne_ankunft'].map(zeile),
		['gestern, an 16:00, pünktlich', 'gestern, an 16:24, 24 min später', 'gestern, an 16:09, 9 min später', 'gestern, an 15:30, 30 min früher',
			'gestern, vermutlich an 16:30, 30 min später', 'gestern, Ankunft unbekannt']);
	// Mehr als eine Stunde muss niemand umrechnen.
	const g = gefahrene('gehalten');
	const spaet = (min) => startseite([{...g.reise, id: 'x', zustand: {...g.reise.zustand, ankunft: iso(Date.parse(g.reise.ankunft) + min * MIN)}}], {}, g.jetzt).gefahren[0].zeile;
	assert.match(spaet(245), /, 4 h 5 min später$/);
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

// Beim Öffnen: Wer unterwegs ist, landet gleich in seiner Reise.
test('Beim Öffnen: eine laufende Reise, die zuletzt geöffnete von mehreren, sonst die Übersicht', () => {
	const {reise, lage, jetzt} = zustand('sicher');
	const r = (id, minute, mehr) => ({...reise, id, status: 'bereit', abfahrt: z(minute), ...mehr});
	const a = r('a', 2), b = r('b', 10), spaet = r('spaet', 900), fertig = r('fertig', -300, {status: 'beendet'});
	const auf = (reisen, zuletzt = null, lagen = {}) => beimOeffnen(reisen, lagen, zuletzt, jetzt);
	assert.equal(auf([a]), '/reise/a', 'auch ohne gespeicherte Lage: Die Reiseseite rechnet selbst');
	assert.equal(auf([a, spaet, fertig]), '/reise/a', 'geplante und gefahrene zählen nicht');
	assert.equal(auf([a, spaet, fertig], 'fertig'), '/reise/a', 'die zuletzt geöffnete ist vorbei');
	assert.equal(auf([a, b], 'b'), '/reise/b');
	assert.equal(auf([a, b]), '/reisen', 'welche gemeint ist, weiß die App nicht');
	assert.equal(auf([a, b], 'fertig'), '/reisen');
	assert.equal(auf([a, b], 'fremd'), '/reisen');
	assert.equal(auf([spaet, fertig], 'spaet'), '/reisen');
	assert.equal(auf([]), '/reisen');
	assert.equal(auf([r('e', 2, {status: 'entwurf'})], 'e'), '/reisen', 'ein Entwurf wird nicht beobachtet');
	// Angekommen, aber noch nicht abgeschlossen: kein Sprung mehr.
	const da = {zeit: iso(jetzt), lage: {...lage, beendet: true}};
	assert.equal(auf([a], 'a', {a: da}), '/reisen');
	assert.equal(auf([a, b], 'a', {a: da}), '/reise/b', 'dann ist nur noch b aktiv');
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
