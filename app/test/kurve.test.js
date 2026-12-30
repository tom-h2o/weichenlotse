import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verspaetungsKurve} from '../lib/kurve.js';

const z = (min) => new Date(Date.UTC(2026, 11, 19, 20, 0) + min * 60000).toISOString();
const runde = (min, abw, plan = z(300), mehr = {}) => ({zeit: z(min), ankunft: {abweichungMin: abw, erwartet: new Date(Date.parse(plan) + abw * 60000).toISOString(), plan, offen: false}, ticket: {art: 'sparpreis'}, ...mehr});
const abschnitte = [{zug: 'ICE 885', tripId: 'a'}, {zug: 'ICE 552', tripId: 'b'}];
const h = (name, min, versp, mehr = {}) => ({name, plan: z(min), zeit: z(min + versp), quelle: 'transitous', ...mehr});

test('Kurve: Ziel je Runde, Zug an den passierten Halten, Linie reißt beim Zugwechsel', () => {
	const k = verspaetungsKurve({
		lagen: [runde(0, 0), runde(5, 4), runde(10, 12)],
		zuege: [
			{trip: 'a', zug: 'ICE 885', zeit: z(10), halte: [h('Hamburg', 0, 0), h('Hannover', 6, 3)]},
			// ICE 552: Abfahrt passiert, Bielefeld noch nicht (nach der Runde).
			{trip: 'b', zug: 'ICE 552', zeit: z(10), halte: [h('Hannover', 9, 1, {quelle: 'db'}), h('Bielefeld', 40, 12), h('Köln', 120, 12)]},
		],
		abschnitte,
	});
	assert.deepEqual(k.ziel.map((s) => s.map((p) => p.ziel)), [[0, 4, 12]]);
	assert.deepEqual(k.halte.map((p) => [p.name, p.wert, p.rand]), [['Hamburg', 0, 'start'], ['Hannover', 3, null], ['Hannover', 1, 'umstieg']]);
	assert.equal(k.zug.length, 2, 'eine Linie je Zug');
	assert.equal(k.schwelle, 20);
	assert.equal(k.von, z(0));
	assert.equal(k.bis, z(10));
});

test('Kurve: Ziel reißt, wenn offen oder etwas angehängt wurde; Fahrplan-Halte und ausgefallene zählen nicht', () => {
	const k = verspaetungsKurve({
		lagen: [runde(0, 2), {...runde(5, null), ankunft: {offen: true, plan: z(300)}}, runde(10, 30), runde(15, 25, z(400))],
		zuege: [{trip: 'a', zug: 'ICE 885', zeit: z(20), halte: [h('A', 0, 2), h('B', 5, 0, {quelle: 'fahrplan'}), h('C', 8, 0, {ausfall: true})]}],
		protokoll: [{zeit: z(14), art: 'angehaengt', daten: {seite: 'danach', zuege: ['RB 48']}}, {zeit: z(6), art: 'ticket', daten: {zu: 'gilt'}}],
		abschnitte,
	});
	assert.deepEqual(k.ziel.map((s) => s.map((p) => p.ziel)), [[2], [30], [25]]);
	assert.deepEqual(k.halte.map((p) => p.name), ['A']);
	assert.deepEqual(k.ereignisse.map((e) => e.text), ['Angehängt: RB 48']);
});

test('Kurve: Flexpreis ohne Schwelle, ohne Daten leer', () => {
	assert.equal(verspaetungsKurve({lagen: [{...runde(0, 1), ticket: {art: 'flexpreis'}}]}).schwelle, null);
	assert.equal(verspaetungsKurve({}).leer, true);
});

test('Kurve: Schwelle nur, wenn das Ticket bis zum Reiseziel reicht', () => {
	const mit = (ticketZiel) => verspaetungsKurve({lagen: [{...runde(0, 25), ticket: {art: 'sparpreis', ziel: ticketZiel}}], ziel: 'Bonn Hbf'});
	assert.equal(mit('Bonn Hbf').schwelle, 20);
	assert.equal(mit('Köln Hbf').schwelle, null, 'Ticket endet in Köln: die Ziel-Reihe misst Bonn');
});

// ---------- Umstiege, Züge, Sprünge ----------
const zugA = {trip: 'a', zug: 'ICE 885', zeit: z(60), halte: [h('Hamburg Hbf', 0, 0), h('Hannover Hbf', 20, 5)]};
const zugB = {trip: 'b', zug: 'ICE 552', zeit: z(60), halte: [h('Hannover Hbf', 40, 1), h('Bielefeld', 50, 2), h('Köln Hbf', 120, 2)]};
const kurveMit = (zuege, bis = 60, mehr = {}) => verspaetungsKurve({lagen: [runde(0, 0), runde(bis, 0)], zuege, abschnitte, ...mehr});

test('Umstieg: von der Ankunft bis zur Abfahrt, mit Minuten', () => {
	assert.deepEqual(kurveMit([zugA, zugB]).umstiege, [{bahnhof: 'Hannover Hbf', von: z(25), bis: z(41), min: 16, laeuft: false}]);
});

test('Umstieg läuft noch: Band bis zur letzten Runde, ohne Minuten', () => {
	const wartet = {...zugB, zeit: z(30), halte: zugB.halte};
	assert.deepEqual(kurveMit([{...zugA, zeit: z(30)}, wartet], 30).umstiege, [{bahnhof: 'Hannover Hbf', von: z(25), bis: z(30), min: null, laeuft: true}]);
});

test('Ereignis: Eine angenommene Ankunft klingt nicht bestätigt', () => {
	const text = (daten) => verspaetungsKurve({lagen: [runde(0, 0)], zuege: [], abschnitte, protokoll: [{zeit: z(5), art: 'angekommen', daten}]}).ereignisse.map((e) => e.text);
	assert.deepEqual(text({ankunft: z(4)}), ['Angekommen']);
	assert.deepEqual(text({ankunft: z(4), angenommen: true}), ['Ankunft angenommen, nicht bestätigt']);
});

test('Umstieg: noch nicht angekommen heißt kein Band', () => {
	assert.deepEqual(kurveMit([{...zugA, zeit: z(10)}, {...zugB, zeit: z(10)}], 10).umstiege, []);
});

test('Umstieg gibt es auch, wenn am Bahnhof nur Fahrplanzeiten vorliegen', () => {
	const plan = {...zugB, halte: [h('Hannover Hbf', 40, 0, {quelle: 'fahrplan'}), ...zugB.halte.slice(1)]};
	assert.equal(kurveMit([zugA, plan]).umstiege[0].min, 15);
});

test('Züge: Balken von der Abfahrt bis zur Ankunft, der laufende bis zur letzten Runde', () => {
	assert.deepEqual(kurveMit([zugA, zugB]).zuege, [{zug: 'ICE 885', von: z(0), bis: z(25)}, {zug: 'ICE 552', von: z(41), bis: z(60)}]);
});

const umstieg = (stufe, mehr = {}) => ({bahnhof: {name: 'Hannover Hbf'}, pufferMin: 0, stufe, ausfall: false, ...mehr});
const lage = (min, abw, geplatzt, mehr = {}, trips = ['a', 'b']) => ({
	zeit: z(min), aktuell: 0, beendet: false, verpasst: null, ticket: {art: 'sparpreis'},
	ankunft: {abweichungMin: abw, erwartet: abw == null ? null : z(300 + abw), plan: z(300), offen: abw == null, geplatzt},
	plan: [{zug: 'ICE 885', tripId: trips[0], umstieg: umstieg(geplatzt ? 'nicht_erreichbar' : 'knapp')}, {zug: 'ICE 552', tripId: trips[1], umstieg: null}], ...mehr,
});
const spruenge = (lagen) => verspaetungsKurve({lagen, abschnitte}).spruenge;
const GRUND = 'Anschluss in Hannover Hbf voraussichtlich nicht erreichbar';

test('Sprung: der Anschluss reißt laut Prognose, lange vor dem Umstieg', () => {
	assert.deepEqual(spruenge([lage(0, 0, false), lage(5, 60, true), lage(10, 60, true)]), [{zeit: z(5), text: GRUND, von: 0, auf: 60}]);
});

test('Sprung ins Offene: keine Weiterfahrt gefunden', () => {
	assert.deepEqual(spruenge([lage(0, 2, false), lage(5, null, true)]), [{zeit: z(5), text: GRUND, von: 2, auf: null}]);
});

test('Kein Sprung: verpasst nach „nicht erreichbar“ ohne neue Ankunft, kleine Änderung, bloß mehr Verspätung', () => {
	assert.equal(spruenge([lage(0, 0, false), lage(5, 60, true), lage(10, 61, true, {verpasst: {bahnhof: 'Hannover Hbf'}})]).length, 1);
	assert.deepEqual(spruenge([lage(0, 0, false), lage(5, 3, true)]), []);
	assert.deepEqual(spruenge([lage(0, 0, false), lage(5, 25, false)]), []);
});

test('Sprung zurück: wieder erreichbar, aber nicht, wenn eine Alternative gewählt wurde', () => {
	assert.deepEqual(spruenge([lage(0, 0, false), lage(5, 60, true), lage(10, 0, false)])[1],
		{zeit: z(10), text: 'Anschluss in Hannover Hbf wieder erreichbar', von: 60, auf: 0});
	assert.equal(spruenge([lage(0, 0, false), lage(5, 60, true), lage(10, 40, false, {}, ['a', 'x'])]).length, 1);
});

test('Sprung: keine Aussage über den Abstand, wenn sich das Ziel geändert hat', () => {
	const neu = lage(5, 60, true);
	Object.assign(neu.ankunft, {plan: z(400), erwartet: z(460)});
	assert.deepEqual(spruenge([lage(0, 0, false), neu]), [{zeit: z(5), text: GRUND, von: null, auf: 60}]);
});

test('Ereignisse: gleichzeitige stehen in einer Zeile, die Wahl nennt ihre Züge', () => {
	const k = verspaetungsKurve({lagen: [runde(0, 0)], protokoll: [
		{zeit: z(6), art: 'ticket', daten: {zu: 'aufgehoben'}}, {zeit: new Date(Date.parse(z(6)) + 400).toISOString(), art: 'verpasst', daten: {bahnhof: 'Hannover Hbf'}},
		{zeit: z(8), art: 'gewählt', daten: {ausstieg: 'Hannover Hbf', zuege: ['ICE 545', 'RE 5']}}]});
	assert.deepEqual(k.ereignisse, [{zeit: z(6), text: 'Zugbindung aufgehoben, Anschluss verpasst in Hannover Hbf'}, {zeit: z(8), text: 'Weiterfahrt gewählt: ICE 545, RE 5'}]);
});

test('Anschluss verpasst, nichts gewählt: der weggefahrene Zug ist nicht „dein Zug“, das Warten ist der Umstieg', () => {
	const weg = {...zugB, halte: [h('Hannover Hbf', 22, 0), h('Bielefeld', 50, 0)]};
	const k = verspaetungsKurve({lagen: [runde(0, 0), lage(60, null, true, {verpasst: {bahnhof: 'Hannover Hbf'}})], zuege: [zugA, weg], abschnitte});
	assert.deepEqual(k.halte.map((p) => p.name), ['Hamburg Hbf', 'Hannover Hbf']);
	assert.deepEqual(k.zuege.map((x) => x.zug), ['ICE 885']);
	assert.deepEqual(k.umstiege, [{bahnhof: 'Hannover Hbf', von: z(25), bis: z(60), min: null, laeuft: true}]);
});

test('Kurve: eine Korrektur des Standorts ist ein Ereignis', () => {
	const k = verspaetungsKurve({
		lagen: [runde(0, 0), runde(10, 5)],
		protokoll: [{zeit: z(4), art: 'korrigiert', daten: {art: 'zug', zug: 'RE 4', halt: 'Stuttgart Hbf'}}, {zeit: z(8), art: 'korrigiert', daten: {art: 'bahnhof', halt: 'Ulm Hbf'}}],
		abschnitte,
	});
	assert.deepEqual(k.ereignisse.map((e) => e.text), ['Korrigiert: im RE 4 ab Stuttgart Hbf', 'Korrigiert: am Bahnhof Ulm Hbf']);
});

// Hamburg → Göppingen am 24.12.2026: drei Tage vorher angehängt, die Kurve bestand fast nur aus leerer Achse.
test('Kurve: Was vor der Beobachtung geschah, zieht die Zeitachse nicht auf', () => {
	const mitZeit = [{...abschnitte[0], planAb: z(120)}, abschnitte[1]];
	const k = verspaetungsKurve({
		lagen: [runde(-3 * 1440, 0), runde(0, 0), runde(60, 0)], abschnitte: mitZeit,
		protokoll: [{zeit: z(-3 * 1440), art: 'angehaengt', daten: {zuege: ['MEX16']}}],
	});
	assert.equal(k.von, z(0));
	assert.deepEqual(k.ziel.flat().map((p) => p.zeit), [z(0), z(60)]);
	assert.deepEqual(k.ereignisse.map((e) => e.zeit), [z(-3 * 1440)], 'in der Liste bleibt es');
});

test('Kurve: Ein- und Ausstieg heißen wie im Plan, nicht „Hauptbahnhof“', () => {
	const S = 'Stuttgart Hbf';
	const plan = [{zug: 'ICE 885', tripId: 'a', von: {name: 'Hamburg Hbf'}, nach: {name: S}}, {zug: 'ICE 552', tripId: 'b', von: {name: S}, nach: {name: 'Göppingen'}}];
	const k = verspaetungsKurve({
		lagen: [runde(0, 0), runde(60, 0)], abschnitte: plan,
		zuege: [{...zugA, halte: [h('Hamburg Hbf', 0, 0), h('Hauptbahnhof', 20, 5)]}, {...zugB, halte: [h('Hauptbahnhof', 40, 1), h('Göppingen', 50, 2)]}],
	});
	assert.equal(k.umstiege[0].bahnhof, S);
	assert.deepEqual(k.halte.map((x) => x.name), ['Hamburg Hbf', S, S, 'Göppingen']);
});

test('Kurve: alte Lagen mit auf Sekunden gerundeter Abweichung zeigen die Minuten der Uhr', () => {
	const alt = {...runde(0, 27), ankunft: {abweichungMin: 27, erwartet: new Date(Date.parse(z(326)) + 50_000).toISOString(), plan: z(300), offen: false}};
	assert.equal(verspaetungsKurve({lagen: [alt]}).ziel[0][0].ziel, 26);
});
