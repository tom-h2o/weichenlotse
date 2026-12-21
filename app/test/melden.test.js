import {test} from 'node:test';
import assert from 'node:assert/strict';
import {meldungen} from '../lib/melden.js';
import {berechne} from '../lib/lage.js';
import {empfehlung} from '../lib/deutung.js';
import {fragenMerken} from '../lib/rueckfrage.js';
import {uhr} from '../lib/zeit.js';
import {reise, laeufe, suchen, jetzt, z, H, halt} from './fixtures.js';

const lageMit = (r, l, mehr = {}) => berechne({reise: r, laeufe: l, suchen: suchen(), bahn: {}, verlauf: [], jetzt, ...mehr});
const ruhig = () => lageMit(reise(), laeufe(0));

test('ruhige Lage meldet nichts', () => {
	assert.deepEqual(meldungen(ruhig()).neu, []);
});

test('gefährdet meldet einmal, Text ist die Empfehlung', () => {
	const l = lageMit(reise(), laeufe(12));
	const a = meldungen(l);
	assert.equal(a.neu.length, 1);
	assert.equal(a.neu[0].schluessel, 'gefaehrdet:Bahnhof C');
	assert.equal(a.neu[0].text, empfehlung(l).text);
	assert.match(a.neu[0].titel, /^Anschluss in Bahnhof C gefährdet/);
	assert.equal(meldungen(l, a.gemeldet).neu.length, 0);
});

test('nicht erreichbar meldet zusätzlich', () => {
	const a = meldungen(lageMit(reise(), laeufe(12)));
	const b = meldungen(lageMit(reise(), laeufe(16)), a.gemeldet);
	const m = b.neu.filter((x) => !x.schluessel.startsWith('ticket:'));
	assert.equal(m.length, 1);
	assert.equal(m[0].schluessel, 'nicht_erreichbar:Bahnhof C');
	assert.match(m[0].titel, /nicht erreichbar/);
});

test('gefährdet nur durch Trend meldet nichts', () => {
	const verlauf = [{zeit: z(15), lage: {zugVersp: 0, abweichungMin: 0}}];
	const l = lageMit(reise(), laeufe(6), {verlauf});
	assert.equal(l.plan[0].umstieg.stufe, 'gefaehrdet');
	assert.equal(l.plan[0].umstieg.stufeOhneTrend, 'knapp');
	assert.deepEqual(meldungen(l).neu, []);
});

test('Ausfall und verpasster Anschluss: eine Meldung je Ereignis, ohne zusätzliche Stufenmeldung', () => {
	const aus = laeufe(0); aus[0].ausfall = true;
	const a = meldungen(lageMit(reise(), aus));
	assert.deepEqual(a.neu.map((m) => m.schluessel).filter((k) => !k.startsWith('ticket:')), ['ausfall:ICE 1']);
	assert.equal(a.neu[0].titel, 'ICE 1 fällt aus');
	const spaet = berechne({reise: reise(), laeufe: laeufe(20), suchen: [{halt: suchen()[1].halt, zeit: z(139), verbindungen: suchen()[1].verbindungen}], bahn: {}, verlauf: [], jetzt: new Date(z(140)).getTime()});
	assert.ok(spaet.verpasst);
	assert.deepEqual(meldungen(spaet).neu.map((m) => m.schluessel).filter((k) => !k.startsWith('ticket:')), [`verpasst:${spaet.verpasst.bahnhof}`]);
});

test('kein „Ankunft jetzt“ und kein „geplatzt“ in einer Meldung', () => {
	for (const l of [lageMit(reise(), laeufe(12)), lageMit(reise(), laeufe(16)), lageMit(reise(), laeufe(30))]) {
		for (const m of meldungen(l).neu) assert.doesNotMatch(`${m.titel} ${m.text}`, /Ankunft jetzt|geplatzt/);
	}
});

test('Zugbindung prüfen, aufgehoben, kurz davor; Handschalter meldet nicht', () => {
	const pruefen = meldungen(lageMit(reise(), laeufe(25)));
	const p = pruefen.neu.find((m) => m.titel === 'Zugbindung prüfen');
	assert.ok(p);
	assert.match(p.schluessel, /^ticket:pruefen:/);
	assert.match(p.text, /Im DB Navigator nachsehen/);
	// Kein „unten“ in einer Push-Meldung.
	assert.equal(p.text, 'Deine Ankunft laut App: +25 Minuten. Zugbindung womöglich aufgehoben. Im DB Navigator nachsehen und in der App bestätigen, wenn sie dort aufgehoben ist.');
	assert.doesNotMatch(p.text, /unten/);
	const kurz = meldungen(lageMit(reise(), laeufe(17)));
	assert.ok(kurz.neu.some((m) => m.schluessel === 'ticket:kurz' && m.titel === 'Zugbindung kurz vor dem Fall'));
	const bahn = {'ICE 1': {plan: z(120), zeit: z(141), ausfall: false}};
	const auf = meldungen(lageMit(reise(), laeufe(0), {bahn}));
	assert.ok(auf.neu.some((m) => m.schluessel === 'ticket:aufgehoben' && m.titel === 'Zugbindung aufgehoben'));
	const hand = meldungen(lageMit({...reise(), zustand: {handschalter: true}}, laeufe(0)));
	assert.ok(!hand.neu.some((m) => m.schluessel === 'ticket:aufgehoben'));
});

test('gespeichertes eigene wird wie prüfen gemeldet', () => {
	const l = ruhig();
	const a = meldungen({...l, ticket: {...l.ticket, zustand: 'eigene', grund: 'Grund', bahnhof: 'Bahnhof C'}});
	assert.equal(a.neu[0].schluessel, 'ticket:pruefen:Bahnhof C');
});

test('schneller ab 15 Minuten, erlaubt und mindestens knapp', () => {
	const l = lageMit(reise(true, 'flexpreis'), laeufe(0));
	const a = meldungen(l);
	assert.equal(a.neu.length, 1);
	assert.match(a.neu[0].titel, /^\d+ Minuten früher am Ziel$/);
	assert.match(a.neu[0].schluessel, /^schneller:ICE 9/);
	assert.equal(a.neu[0].text, empfehlung(l).text);
	// Nicht erlaubt (Sparpreis, Zugbindung gilt): keine Meldung.
	assert.deepEqual(meldungen(ruhig()).neu, []);
	const klein = {...l, alternativen: l.alternativen.map((o) => ({...o, gewinnMin: 14}))};
	assert.deepEqual(meldungen(klein).neu, []);
});

test('beendete Reise meldet nichts', () => {
	assert.equal(meldungen({...lageMit(reise(true, 'flexpreis'), laeufe(16)), beendet: true}).neu.length, 0);
});

test('Rückfrage meldet einmal mit eigenem Schlüssel', () => {
	const l = {...ruhig(), frage: {schluessel: 'RE 2@2026-01-01T10:00:00Z', art: 'umstieg', zug: 'RE 2', bahnhof: 'Bahnhof C', text: 'Sitzt du im RE 2?'}};
	const a = meldungen(l);
	const m = a.neu.filter((x) => x.schluessel.startsWith('frage:'));
	assert.equal(m.length, 1);
	assert.equal(m[0].schluessel, 'frage:RE 2@2026-01-01T10:00:00Z');
	assert.equal(m[0].titel, 'Kurze Frage');
	assert.equal(m[0].text, 'Sitzt du im RE 2?');
	assert.equal(meldungen(l, a.gemeldet).neu.filter((x) => x.schluessel.startsWith('frage:')).length, 0);
});

test('offene Rückfrage: nur sie geht hinaus, das Ereignis folgt nach der Antwort mit der Empfehlung', () => {
	const r = reise(false);
	const zustand = {fragen: {}, antworten: {}, gemeldet: []};
	const runde = (m) => {
		const t = new Date(z(m)).getTime();
		const l = berechne({reise: {...r, zustand}, laeufe: laeufe(20), suchen: suchen(), bahn: {}, verlauf: [], jetzt: t});
		const g = meldungen(l, zustand.gemeldet);
		zustand.gemeldet = g.gemeldet;
		zustand.fragen = fragenMerken(zustand.fragen, l, t, zustand.antworten);
		return {l, neu: g.neu};
	};
	runde(100);
	const frage = runde(136);
	assert.ok(frage.l.frage);
	assert.deepEqual(frage.neu.map((m) => [m.titel, m.text]), [['Kurze Frage', 'Sitzt du im RE 2?']]);
	zustand.antworten[frage.l.frage.schluessel] = 'nein';
	const danach = runde(137);
	const weg = danach.neu.find((m) => m.schluessel.startsWith('verpasst:'));
	assert.ok(weg);
	assert.equal(weg.text, 'RE 2 ist weg. Nimm RE 4 um ' + uhr(z(165)) + ' ab Bahnhof C.');
});

test('zwei gefährdete Umstiege zugleich: eine Meldung', () => {
	const r = {
		abschnitte: [
			{zug: 'R 0', fern: false, aufTicket: true, tripId: 'r0', von: H('A'), nach: H('B'), planAb: z(0), planAn: z(60)},
			{zug: 'ICE 5', fern: true, aufTicket: true, tripId: 'i5', von: H('B'), nach: H('C'), planAb: z(80), planAn: z(200)},
			{zug: 'RB 8', fern: false, aufTicket: true, tripId: 'r8', von: H('C'), nach: H('D'), planAb: z(220), planAn: z(251)},
		],
		startHalt: H('A'), zielHalt: H('D'), ankunft: z(251), ticket: {art: 'sparpreis', ziel: null, planAn: z(251)}, zustand: {},
	};
	const l = [
		{halte: [halt('A', -2), halt('B', 60, 17)], ausfall: false, echtzeit: true},
		{halte: [halt('B', 78), halt('C', 200, 17)], ausfall: false, echtzeit: true},
		{halte: [halt('C', 218), halt('D', 251)], ausfall: false, echtzeit: true},
	];
	const lage = berechne({reise: r, laeufe: l, suchen: [], bahn: {}, verlauf: [], jetzt});
	assert.deepEqual(lage.plan.slice(0, 2).map((p) => p.umstieg.stufe), ['gefaehrdet', 'gefaehrdet']);
	const m = meldungen(lage).neu.filter((x) => !x.schluessel.startsWith('ticket:'));
	assert.deepEqual(m.map((x) => x.schluessel), ['gefaehrdet:Bahnhof B']);
	assert.equal(m[0].text, empfehlung(lage).text);
});
