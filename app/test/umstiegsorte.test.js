// Fahrt Münster → Bonn, 30.12.2026: Flexpreis, und der ICE 1021 passt in Düsseldorf wie in Köln.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {z, H, halt, leg, jetzt} from './fixtures.js';
import {berechne, uebernehmen} from '../lib/lage.js';
import {optionInLage, zugFinden} from '../lib/rueckfrage.js';
import {weiterverfolgen} from '../lib/runde.js';
import {alternativeZeilen, ausstiegZeit, gesperrtTitel, handlung} from '../lib/deutung.js';
import {uhr} from '../lib/zeit.js';

// IC 1 A → B (60) → C (100) → D (120), Umstieg in D, RE 2 D → E (ab 130, an 180).
const reise = (ticket = {art: 'flexpreis', ziel: null, planAn: z(180)}) => ({
	abschnitte: [
		{zug: 'IC 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('D'), planAb: z(2), planAn: z(120)},
		{zug: 'RE 2', fern: false, aufTicket: true, tripId: 't2', von: H('D'), nach: H('E'), planAb: z(130), planAn: z(180)},
	],
	startHalt: H('A'), zielHalt: H('E'), ankunft: z(180), ticket, zustand: {},
});
const laeufe = (versp) => [
	{halte: [halt('A', 0), halt('B', 60, versp), halt('C', 100, versp), halt('D', 120, versp)], ausfall: false, echtzeit: true},
	{halte: [halt('D', 128), halt('E', 180)], ausfall: false, echtzeit: true},
];
// ICE 9 ab B, hält in C und D. an/ab je Halt in Minuten.
const ice9 = (inC = [115, 117], inD = [148, 150], mehr = {}) => {
	const h = (k, an, ab) => ({...H(k), planAn: an == null ? null : z(an), an: an == null ? null : z(an), planAb: ab == null ? null : z(ab), ab: ab == null ? null : z(ab), gleis: '7', ausfall: false, ...mehr[k]});
	return {abschnitte: [{...leg('ICE 9', 't9', true, 'B', 90, 'E', 170), echtzeit: true, halte: [h('B', null, 90), h('C', ...inC), h('D', ...inD), h('E', 170, null)]}]};
};
const lage = ({versp = 12, r = reise(), verbindungen = [ice9()], weitere = []} = {}) =>
	berechne({reise: r, laeufe: laeufe(versp), suchen: [{halt: H('B'), zeit: z(30), verbindungen}, ...weitere], bahn: {}, verlauf: [], jetzt});
const alle = (l) => [...l.alternativen, ...l.weitere].filter((o) => o.abschnitte[0].zug === 'ICE 9');

test('Ein Zug, mehrere Umstiege: eine Karte, die anderen Bahnhöfe stehen dabei, auch ohne eigenen Treffer der Suche', () => {
	const l = lage();
	const [o, ...rest] = alle(l);
	assert.equal(rest.length, 0);
	// B: an 72, ab 90 → 18. C: an 112, ab 117 → 5. D: an 132, ab 150 → 18.
	assert.deepEqual([o.ausstieg.name, o.pufferMin], ['Bahnhof B', 18]);
	assert.deepEqual(o.auch.map((x) => [x.ausstieg.name, x.eigenAn, x.pufferMin, x.stufe]), [['Bahnhof C', z(112), 5, 'knapp'], ['Bahnhof D', z(132), 18, 'sicher']]);
	assert.ok(o.auch.every((x) => x.erlaubt && x.ankunft === o.ankunft && !x.abschnitte.some((a) => a.halte)));
});

test('Ein Bahnhof, an dem es nicht reicht, der entfällt oder an dem man nicht zusteigen kann, steht nicht dabei', () => {
	const namen = (v) => (alle(lage({verbindungen: [v]}))[0].auch ?? []).map((x) => x.ausstieg.name);
	assert.deepEqual(namen(ice9([100, 105])), ['Bahnhof D']);
	assert.deepEqual(namen(ice9(undefined, undefined, {C: {ausfall: true}})), ['Bahnhof D']);
	assert.deepEqual(namen(ice9([115, null])), ['Bahnhof D']);
});

test('Findet die Suche den Zug dort selbst, gilt ihr Treffer, nichts steht doppelt', () => {
	const l = lage({weitere: [{halt: H('D'), zeit: z(30), verbindungen: [{abschnitte: [leg('ICE 9', 't9', true, 'D', 149, 'E', 170)]}]}]});
	assert.deepEqual(alle(l)[0].auch.map((x) => [x.ausstieg.name, x.pufferMin]), [['Bahnhof C', 5], ['Bahnhof D', 17]]);
});

test('Der gewählte Bahnhof wird übernommen', () => {
	const l = lage(), o = alle(l)[0].auch.find((x) => x.ausstieg.name === 'Bahnhof D');
	assert.equal(optionInLage(l, o.id), o);
	assert.deepEqual(uebernehmen(reise(), l, o).map((a) => [a.zug, a.von.name, a.nach.name, a.planAb]), [['IC 1', 'Bahnhof A', 'Bahnhof D', z(2)], ['ICE 9', 'Bahnhof D', 'Bahnhof E', z(150)]]);
});

test('Der gewählte Zug wird für den Rückblick nicht als nicht genommen verfolgt, egal an welchem Bahnhof', () => {
	const l = lage();
	assert.deepEqual(weiterverfolgen(reise(), l, 'andere').map((e) => e.zuege), [['ICE 9']]);
	for (const id of ['t9@Bahnhof B', 't9@Bahnhof D']) assert.deepEqual(weiterverfolgen(reise(), l, id), []);
});

test('Ein eingetippter Zug wird an dem Bahnhof gefunden, an dem man steht', () => {
	assert.equal(zugFinden(lage(), 'ICE 9', jetzt, {bahnhof: 'Bahnhof D'}).id, 't9@Bahnhof D');
	assert.equal(zugFinden(lage(), 'ICE 9', jetzt).id, 't9@Bahnhof B');
});

test('Reißt der Plan, nennt die Empfehlung den Zug am geplanten Umstieg, mit Knopf', () => {
	const l = lage({versp: 15});
	assert.deepEqual([l.ankunft.geplatzt, l.ankunft.weiter.bahnhof.name, l.ankunft.weiter.zuege], [true, 'Bahnhof D', ['ICE 9']]);
	assert.equal(handlung(l).optionId, 't9@Bahnhof D');
	assert.ok(optionInLage(l, handlung(l).optionId));
});

test('Karte: eigene Ankunft und die anderen Bahnhöfe', () => {
	const l = lage(), o = alle(l)[0], x = alternativeZeilen(o, l);
	assert.equal(ausstiegZeit(o), `an ${uhr(z(72))}`);
	assert.equal(ausstiegZeit({...o, seit: z(20)}), `seit ${uhr(z(20))}`);
	assert.equal(ausstiegZeit({...o, hier: true}), null);
	assert.equal(x.eigen, `Du bist um ${uhr(z(72))} in Bahnhof B`);
	assert.deepEqual(x.auch, [
		{id: 't9@Bahnhof C', text: `Auch in Bahnhof C möglich: an ${uhr(z(112))}, 5 min Puffer (knapp)`, knopf: 'Erst in Bahnhof C umsteigen'},
		{id: 't9@Bahnhof D', text: `Auch in Bahnhof D möglich: an ${uhr(z(132))}, 18 min Puffer`, knopf: 'Erst in Bahnhof D umsteigen'},
	]);
	// Lagen von vor dieser Fassung.
	const {auch, ...alt} = o;
	assert.deepEqual(alternativeZeilen(alt, l).auch, []);
});

test('Flexpreis: Gilt das Ticket bis zum Ziel, ist nichts gesperrt; sonst sagt die Karte, bis wohin es gilt', () => {
	const zwei = {abschnitte: [leg('ICE 5', 't5', true, 'B', 80, 'D', 125), leg('IC 7', 't7', true, 'D', 135, 'E', 160)]};
	const ganz = lage({verbindungen: [zwei]});
	assert.ok([...ganz.alternativen, ...ganz.weitere].every((o) => o.erlaubt));
	const halb = lage({r: reise({art: 'flexpreis', ziel: H('D'), planAn: z(120)}), verbindungen: [zwei]});
	const o = [...halb.alternativen, ...halb.weitere].find((x) => !x.erlaubt);
	assert.equal(o.vermerk, 'Fernzug, dein Ticket gilt nur bis Bahnhof D');
	assert.equal(gesperrtTitel({art: 'flexpreis'}), 'Mit deinem Ticket nicht erlaubt');
	assert.equal(gesperrtTitel({art: 'sparpreis'}), 'Nur ohne Zugbindung');
});

// Regionalzüge sind mit einem Fernverkehrsticket frei wählbar, auch beim Sparpreis.
const spar = {art: 'sparpreis', ziel: null, planAn: z(180)};
const mitRe4 = (r = reise(spar)) => ({...r, planUrsprung: r.abschnitte, abschnitte: [r.abschnitte[0],
	{...r.abschnitte[1], zug: 'RE 4', tripId: 't4', aufTicket: false, gewaehlt: true, planAb: z(160), planAn: z(210)}]});
const stand = (versp, re4Versp = 0) => berechne({reise: mitRe4(), laeufe: [laeufe(versp)[0], {halte: [halt('D', 158, re4Versp), halt('E', 210, re4Versp)], ausfall: false, echtzeit: true}],
	suchen: [{halt: H('B'), zeit: z(30), verbindungen: [ice9(), {abschnitte: [leg('RE 7', 't7', false, 'B', 90, 'E', 200)]}]}], bahn: {}, verlauf: [], jetzt});

test('Sparpreis: Regionalzüge sind frei, nur Fernzüge gesperrt', () => {
	const l = stand(0);
	assert.deepEqual([...l.alternativen, ...l.weitere].map((o) => [o.abschnitte[0].zug, o.erlaubt]).sort(), [['ICE 9', false], ['RE 7', true]]);
});

test('Sparpreis: Wer selbst einen späteren Regionalzug nimmt, hat keine Verspätung für die Zugbindung', () => {
	const l = stand(0);
	assert.deepEqual([l.ankunft.abweichungMin, l.ticket.zustand, l.ticket.eigeneVersp, l.ticket.grund], [30, 'gilt', 0, null]);
	// Der gewählte Zug selbst ist zu spät: Das zählt.
	assert.deepEqual([stand(0, 25).ticket.zustand, stand(0, 25).ticket.eigeneVersp], ['pruefen', 25]);
	// Den gebuchten Anschluss (10 min) hätte man verpasst: Die ganze Verspätung zählt.
	assert.deepEqual([stand(15).ticket.zustand, stand(15).ticket.eigeneVersp], ['pruefen', 30]);
});
