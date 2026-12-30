// Befunde aus dem Plausibilitätscheck vom 30.12.2026: gebuchter ICE, gestrichener Halt, Regionalzug statt ICE,
// internationale Tickets, Entschädigung nach freiwilligem Umplanen.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {z, H, halt, leg, jetzt, reiseZubringer, laeufeZubringer} from './fixtures.js';
import {berechne, uebernehmen, bahnEinarbeiten, abschnittLage} from '../lib/lage.js';
import {empfehlung, handlung, kopf, alternativenLeer, alternativeZeilen, gesperrtTitel, schnellsteAlternative, ticketAnsicht, zugbindungZeilen} from '../lib/deutung.js';
import {meldungen} from '../lib/melden.js';
import {erlaubtFuer, weiterAb} from '../lib/woanders.js';
import {meileAb, mitBus} from '../lib/meile.js';
import {artAusName} from '../lib/verkehr.js';
import {lesen} from '../lib/parser.js';
import {ausAntwort} from '../lib/claude.js';
import {zugbindungAb, istGebuchter} from '../lib/ticket.js';
import {entschaedigung} from '../lib/entschaedigung.js';
import {uhr} from '../lib/zeit.js';

// RE 5 A → B (ab 40, an 90), dann der gebuchte ICE 1 B → C (ab 100, an 180). Es ist Minute 30.
const RE5 = {zug: 'RE 5', fern: false, aufTicket: true, tripId: 'r5', von: H('A'), nach: H('B'), planAb: z(40), planAn: z(90)};
const ICE1 = {zug: 'ICE 1', fern: true, aufTicket: true, tripId: 'i1', von: H('B'), nach: H('C'), planAb: z(100), planAn: z(180)};
const reise = (mehr = {}) => ({start: 'Bahnhof A', ziel: 'Bahnhof C', abfahrt: z(40), ankunft: z(180), abschnitte: [RE5, ICE1], planUrsprung: [RE5, ICE1],
	startHalt: H('A'), zielHalt: H('C'), ticket: {art: 'sparpreis', start: null, ziel: null, planAn: z(180)}, zustand: {}, ...mehr});
const laeufe = (re = 0, ice = {}) => [
	{halte: [halt('A', 38, 0), halt('B', 90, re)], ausfall: false, echtzeit: true},
	{halte: [halt('B', 98), halt('M', 140), halt('C', 180)], ausfall: false, echtzeit: true, ...ice},
];
const RE7ICE1 = {abschnitte: [leg('RE 7', 'r7', false, 'A', 35, 'B', 85), leg('ICE 1', 'i1', true, 'B', 100, 'C', 180)]};
const RE9 = {abschnitte: [leg('RE 9', 'r9', false, 'A', 45, 'C', 260)]};
const ICE3 = {abschnitte: [leg('ICE 3', 'i3', true, 'B', 160, 'C', 240)]};
const RE8 = {abschnitte: [leg('RE 8', 'r8', false, 'B', 120, 'C', 290)]};
const abA = (...v) => ({halt: H('A'), zeit: z(30), verbindungen: v});
const abB = (...v) => ({halt: H('B'), zeit: z(30), verbindungen: v});
const lage = ({r = reise(), l = laeufe(), s = [], bahn = {}, um = jetzt, dticket = false} = {}) => berechne({reise: r, laeufe: l, suchen: s, bahn, verlauf: [], dticket, jetzt: um});
const alle = (l) => [...l.alternativen, ...l.weitere];
const mit = (l, ...zuege) => alle(l).find((o) => o.abschnitte.map((a) => a.zug).join() === zuege.join());

// ---------- Der gebuchte Fernzug ----------

test('Sparpreis: ein anderer Regionalzug zum gebuchten ICE ist erlaubt', () => {
	const o = mit(lage({s: [abA(RE7ICE1, RE9)]}), 'RE 7', 'ICE 1');
	assert.equal(o.erlaubt, true);
	assert.equal(o.vermerk, null);
	assert.equal(o.ersetzt, undefined);
	const r = reise();
	assert.deepEqual(erlaubtFuer(r, lage({r}))(RE7ICE1), {erlaubt: true, vermerk: null});
});

test('Der gebuchte ICE ist nur auf der gebuchten Strecke frei, ein anderer gar nicht', () => {
	const r = reise(), prueft = erlaubtFuer(r, lage({r}));
	const ice = (ab, von, an, nach) => ({abschnitte: [leg('ICE 1', 'i1', true, von, ab, nach, an)]});
	assert.equal(prueft(ice(142, 'M', 180, 'C')).erlaubt, true, 'später einsteigen');
	assert.equal(prueft(ice(100, 'B', 240, 'E')).erlaubt, false, 'weiter fahren als gebucht');
	assert.equal(prueft(ICE3).erlaubt, false);
	// Der Fahrplan ändert sich um Minuten: Es bleibt der gebuchte Zug. Derselbe Name am nächsten Tag ist ein anderer.
	assert.equal(istGebuchter({zug: 'ICE 1', planAb: z(98), planAn: z(183)}, ICE1), true);
	assert.equal(istGebuchter({zug: 'ICE 1', planAb: z(100 + 1440), planAn: z(180 + 1440)}, ICE1), false);
});

test('Umstieg voraussichtlich nicht zu erreichen: Die App nennt den früheren Zubringer zum gebuchten ICE', () => {
	const l = lage({l: laeufe(22), s: [abA(RE7ICE1, RE9), abB(ICE3, RE8)]});
	const e = empfehlung(l);
	assert.equal(e.text, `ICE 1 ist in Bahnhof B voraussichtlich nicht zu erreichen. Nimm RE 7 um ${uhr(z(35))} ab Bahnhof A.`);
	assert.equal(e.anlass, 'vorher');
	assert.equal(handlung(l).text, 'RE 7 nehmen');
	assert.equal(l.ankunft.erwartet, z(180));
	assert.ok(meldungen(l, []).neu.some((m) => m.text.includes('Nimm RE 7')), 'Push und Seite sagen dasselbe');
	// Bringt der Weg über einen Halt davor kaum etwas, bleibt es bei der Weiterfahrt am Anschluss.
	const kaum = lage({l: laeufe(22), s: [abA({abschnitte: [leg('RE 9', 'r9', false, 'A', 45, 'C', 235)]}), abB({abschnitte: [leg('RE 8', 'r8', false, 'B', 120, 'C', 240)]})]});
	assert.equal(empfehlung(kaum).anlass, 'nicht_erreichbar');
});

test('Nach der Wahl eines anderen Zubringers steht der gebuchte ICE weiter auf dem Ticket', () => {
	const vorher = lage({s: [abA(RE7ICE1)]});
	const abschnitte = uebernehmen(reise(), vorher, mit(vorher, 'RE 7', 'ICE 1'));
	assert.deepEqual(abschnitte.map((a) => [a.zug, a.aufTicket, a.gewaehlt]), [['RE 7', false, true], ['ICE 1', true, true]]);
	// Fällt er dann aus, sind Fernzüge frei.
	const l = lage({r: reise({abschnitte}), l: [{halte: [halt('A', 33), halt('B', 85)], ausfall: false, echtzeit: true}, {...laeufe()[1], ausfall: true}], s: [abB(ICE3)]});
	assert.equal(l.ticket.zustand, 'aufgehoben');
	assert.equal(mit(l, 'ICE 3').erlaubt, true);
});

test('Anderer Zubringer mit eigenem Fahrschein: Der Anschluss an den ersten Ticketzug bleibt ungeschützt', () => {
	const r = reiseZubringer();
	const vor = berechne({reise: r, laeufe: laeufeZubringer(0), suchen: [{halt: H('Z'), zeit: z(-10), verbindungen: [{abschnitte: [leg('S 5', 's5', false, 'Z', 2, 'A', 21), leg('ICE 1', 't1', true, 'A', 25, 'C', 120)]}]}], bahn: {}, verlauf: [], jetzt: Date.parse(z(-10))});
	const abschnitte = uebernehmen(r, vor, mit(vor, 'S 5', 'ICE 1'));
	const l = berechne({reise: {...r, planUrsprung: r.abschnitte, abschnitte}, laeufe: [{halte: [halt('Z', 0, 20), halt('A', 21, 20)], ausfall: false, echtzeit: true}, laeufeZubringer(0)[1]], suchen: [], bahn: {}, verlauf: [], jetzt: Date.parse(z(5))});
	assert.equal(l.ticket.ungeschuetzt, true);
	assert.equal(l.ticket.zustand, 'gilt');
});

// ---------- Nur der eigene Halt entfällt ----------

const ohneC = {halte: [halt('B', 98), halt('M', 140), {...halt('C', 180), ausfall: true}]};

test('Nur der Ausstieg ist gestrichen: Der Zug fährt, man steigt davor aus, die Zugbindung ist aufgehoben', () => {
	const l = lage({l: laeufe(0, ohneC), s: [{halt: H('M'), zeit: z(30), verbindungen: [{abschnitte: [leg('RE 6', 'r6', false, 'M', 155, 'C', 210)]}]}]});
	assert.equal(l.plan[1].haltFehlt, true);
	assert.equal(l.plan[1].ersatz.name, 'Bahnhof M');
	assert.equal(kopf(l).text, 'ICE 1 hält laut Bahn nicht in Bahnhof C');
	assert.equal(empfehlung(l).text, `ICE 1 hält laut Bahn nicht in Bahnhof C. In Bahnhof M aussteigen, dann RE 6 um ${uhr(z(155))}.`);
	assert.equal(l.ticket.zustand, 'aufgehoben');
	assert.equal(l.ticket.grund, 'ICE 1 hält laut Bahn nicht in Bahnhof C');
	assert.equal(alternativenLeer(l), null);
});

test('Meldet die Bahn den Ausfall nur am Ausstieg, gilt der Zug weiter als ausgefallen', () => {
	const lauf = laeufe()[1];
	const deuten = (tafeln, a = ICE1) => abschnittLage(a, bahnEinarbeiten([a], [lauf], {abfahrten: {}, ankuenfte: {0: {ausfall: true}}, zwischen: {}, ...tafeln})[0], jetzt);
	assert.equal(deuten({}).haltFehlt, false);
	assert.equal(deuten({}).ausfall, true);
	// Steht er am Einstieg oder unterwegs noch auf der Tafel, ist nur der Halt gestrichen.
	assert.equal(deuten({abfahrten: {0: {plan: z(100), zeit: z(100), zeitArt: 'PREVIEW'}}}).haltFehlt, true);
	assert.equal(deuten({zwischen: {0: [{index: 1, eintrag: {plan: z(140), zeit: z(141), zeitArt: 'PREVIEW'}}]}}).haltFehlt, true);
	assert.equal(deuten({ankuenfte: {0: {ausfall: true, faehrt: true}}}).haltFehlt, true);
	// Fällt auch der Einstieg aus, fährt er gar nicht.
	assert.equal(deuten({abfahrten: {0: {ausfall: true}}, ankuenfte: {0: {ausfall: true, faehrt: true}}}).haltFehlt, false);
});

// ---------- Kurz nach Mitternacht ----------

test('Taxi oder Hotel erst, wenn es heute wirklich nicht mehr oder viel später geht', () => {
	// Planmäßig an um 23:50 Uhr (Minute 650). Der Anschluss reißt, die nächste Fahrt kommt nach Mitternacht an.
	const RE1 = {...RE5, zug: 'RE 1', tripId: 'r1', planAb: z(560), planAn: z(600)}, RE2 = {...RE5, zug: 'RE 2', tripId: 'r2', von: H('B'), nach: H('C'), planAb: z(610), planAn: z(650)};
	const nacht = (an) => lage({
		r: reise({abschnitte: [RE1, RE2], planUrsprung: [RE1, RE2], abfahrt: z(560), ankunft: z(650), ticket: {art: 'flexpreis', ziel: null, planAn: z(650)}}),
		l: [{halte: [halt('A', 558), halt('B', 600, 20)], ausfall: false, echtzeit: true}, {halte: [halt('B', 608), halt('C', 650)], ausfall: false, echtzeit: true}],
		s: [{halt: H('B'), zeit: z(570), verbindungen: an ? [{abschnitte: [leg('RE 4', 'r4', false, 'B', 635, 'C', an)]}] : []}], um: Date.parse(z(570)),
	}).hinweise.filter((h) => h.includes('Taxi oder Hotel')).length;
	assert.equal(nacht(675), 0, '0:15 statt 23:50');
	assert.equal(nacht(709), 0, '0:49');
	assert.equal(nacht(710), 1, '0:50, eine Stunde später');
	assert.equal(nacht(null), 1, 'nichts mehr gefunden');
});

// ---------- Busse in geteilten Verbindungen ----------

const TEXT = (davor, danach) => `Bonn → Ulm\n24.12.2026\n\n${davor}\nNach X\nAb 5:29 Bonn\nAn 5:50 Köln\n\n${danach}\nNach Y\nAb 6:10 Köln, Gleis 2\nAn 9:10 Ulm, Gleis 3\n`;

test('Bus, Straßenbahn und U-Bahn im geteilten Text bekommen ihre Art, Züge nicht', () => {
	const [bus, ice] = lesen(TEXT('Bus 66', 'ICE 1')).abschnitte;
	assert.deepEqual([bus.zug, bus.art, bus.fern], ['Bus 66', 'bus', false]);
	assert.equal('art' in ice, false);
	assert.deepEqual(lesen(TEXT('STR 4', 'U 6')).abschnitte.map((a) => [a.zug, a.art]), [['Straßenbahn 4', 'tram'], ['U 6', 'ubahn']]);
	for (const zug of ['ICE 1', 'S 3', 'RE 8', 'RB 26', 'FLX 30', 'FlixBus 12', 'MEX16', 'WB 960', 'Strecke 1']) assert.equal(artAusName(zug), null, zug);
	for (const [name, art] of [['Schnellbus 5', 'bus'], ['bus sb60', 'bus'], ['Tram M10', 'tram'], ['Straßenbahn 4', 'tram'], ['U-Bahn 4', 'ubahn'], ['U66', 'ubahn']]) assert.equal(artAusName(name), art, name);
	const gelesen = ausAntwort({lesbar: true, abschnitte: [{zug: 'Bus 66', von: 'A', datumAb: '2026-12-24', zeitAb: '05:00', gleisAb: null, nach: 'B', datumAn: '2026-12-24', zeitAn: '05:20', gleisAn: null}]});
	assert.equal(gelesen.abschnitte[0].art, 'bus');
});

test('Ein Bus vor dem ersten Zug ist keine letzte Meile', () => {
	const bus = {zug: 'Bus 66', art: 'bus'}, zug = {zug: 'ICE 1'};
	assert.equal(meileAb([bus, zug]), -1);
	assert.equal(meileAb([bus, zug, bus, bus]), 2);
	assert.equal(meileAb([bus]), 0);
	assert.equal(meileAb([]), -1);
	assert.equal(mitBus({abschnitte: [bus, zug], planUrsprung: [bus, zug]}), false);
	assert.equal(mitBus({abschnitte: [zug, bus]}), true);
	// Die Reise rechnet wie eine Zugreise: Ankunft und Alternativen am Ziel der Züge.
	const BUS = {...RE5, zug: 'Bus 66', art: 'bus', tripId: 'b66'};
	const l = lage({r: reise({abschnitte: [BUS, ICE1], planUrsprung: [BUS, ICE1]}), l: laeufe(30), s: [abB(ICE3, RE8)]});
	assert.equal(l.letzteMeile ?? null, null);
	assert.ok(mit(l, 'RE 8'));
});

// ---------- Texte ----------

test('Gibt es am gefährdeten Anschluss einen Plan B, heißt es nicht „keine erlaubte Weiterfahrt“', () => {
	// ICE 2 folgt auf ICE 1 mit 2 Minuten zum Umsteigen; ICE 3 ist frei, sobald er verpasst ist.
	const ICE2 = {...ICE1, zug: 'ICE 2', tripId: 'i2', von: H('C'), nach: H('E'), planAb: z(190), planAn: z(250)};
	const l = lage({r: reise({abschnitte: [ICE1, ICE2], planUrsprung: [ICE1, ICE2], zielHalt: H('E'), ankunft: z(250), ticket: {art: 'sparpreis', ziel: null, planAn: z(250)}}),
		l: [{halte: [halt('B', 98), halt('C', 180, 8)], ausfall: false, echtzeit: true}, {halte: [halt('C', 188), halt('E', 250)], ausfall: false, echtzeit: true}],
		s: [{halt: H('C'), zeit: z(30), verbindungen: [{abschnitte: [leg('ICE 3', 'i3', true, 'C', 220, 'E', 280)]}]}]});
	assert.equal(l.ankunft.planB.nachVerpassenFrei, true);
	assert.equal(alternativenLeer(l), `Noch ist nichts anderes erlaubt. ICE 3 um ${uhr(z(220))} ab Bahnhof C ist frei, sobald der Anschluss verpasst ist.`);
});

test('Überschrift über den gesperrten: „Nur ohne Zugbindung“ nur, wenn es an ihr liegt', () => {
	const spar = {art: 'sparpreis'};
	assert.equal(gesperrtTitel(spar, ['Zugbindung gilt', 'erst wenn die Zugbindung aufgehoben ist']), 'Nur ohne Zugbindung');
	assert.equal(gesperrtTitel(spar, ['Zugbindung gilt', 'Fernzug, dein Ticket gilt nur bis Bahnhof C']), 'Mit deinem Ticket nicht erlaubt');
	assert.equal(gesperrtTitel({art: 'flexpreis'}, ['Fernzug, dein Ticket gilt nur bis Bahnhof C']), 'Mit deinem Ticket nicht erlaubt');
});

// ---------- Regionalzug statt ICE ----------

// RE 9 kommt früher an als der verspätete ICE 1, ersetzt ihn aber ganz.
const SCHNELL = {abschnitte: [leg('RE 9', 'r9', false, 'A', 45, 'C', 160)]};
const ersetzend = (mehr = {}) => lage({s: [abA(SCHNELL)], ...mehr});

test('Sparpreis: Ein Regionalzug statt des ICE steht da mit Hinweis, die App empfiehlt ihn aber nicht', () => {
	const l = ersetzend();
	const o = mit(l, 'RE 9');
	assert.equal(o.erlaubt, true);
	assert.equal(o.ersetzt, 'ICE 1');
	assert.equal(alternativeZeilen(o, l).grund, 'Ersetzt deinen ICE 1: gilt erst, wenn die Zugbindung aufgehoben ist');
	assert.equal(schnellsteAlternative(l), undefined);
	assert.notEqual(empfehlung(l).anlass, 'schneller');
	assert.equal(handlung(l), null);
	assert.deepEqual(meldungen(l, []).neu, []);
	const r = reise();
	assert.deepEqual(erlaubtFuer(r, lage({r}))(SCHNELL), {erlaubt: true, vermerk: o.vermerk, ersetzt: 'ICE 1'});
});

test('Mit Deutschlandticket, Flexpreis oder aufgehobener Zugbindung ist er ganz normal frei', () => {
	const flex = reise({ticket: {art: 'flexpreis', ziel: null, planAn: z(180)}}), frei = reise({zustand: {handschalter: true}});
	for (const [name, l] of [['Deutschlandticket', ersetzend({dticket: true})], ['Flexpreis', ersetzend({r: flex})], ['aufgehoben', ersetzend({r: frei})]]) {
		const o = mit(l, 'RE 9');
		assert.equal(o.vermerk, null, name);
		assert.equal('ersetzt' in o, false, name);
		assert.equal(empfehlung(l).anlass, 'schneller', name);
		assert.equal(handlung(l).zug, 'RE 9', name);
	}
	const r = reise();
	assert.deepEqual(erlaubtFuer(r, lage({r}), true)(SCHNELL), {erlaubt: true, vermerk: null});
});

test('Wer aus dem ICE früher aussteigt oder hinter ihm anders fährt, ersetzt ihn nicht', () => {
	const vorn = lage({r: reise({abschnitte: [ICE1], planUrsprung: [ICE1], startHalt: H('B')}), l: [laeufe()[1]], um: Date.parse(z(110)),
		s: [{halt: H('M'), zeit: z(110), verbindungen: [{abschnitte: [leg('RE 6', 'r6', false, 'M', 150, 'C', 172)]}]}]});
	assert.equal('ersetzt' in mit(vorn, 'RE 6'), false);
	const RE2 = {...RE5, zug: 'RE 2', tripId: 'r2', aufTicket: false, von: H('C'), nach: H('E'), planAb: z(195), planAn: z(250)};
	const hinten = lage({r: reise({abschnitte: [ICE1, RE2], planUrsprung: [ICE1, RE2], zielHalt: H('E'), ankunft: z(250), ticket: {art: 'sparpreis', ziel: H('C'), planAn: z(180)}}),
		l: [laeufe()[1], {halte: [halt('C', 193), halt('E', 250)], ausfall: false, echtzeit: true}],
		s: [{halt: H('C'), zeit: z(30), verbindungen: [{abschnitte: [leg('RE 3', 'r3', false, 'C', 192, 'E', 230)]}]}]});
	assert.equal('ersetzt' in mit(hinten, 'RE 3'), false);
});

test('Am geschützten Anschluss gilt er, sobald der Anschluss verpasst ist', () => {
	const l = lage({l: laeufe(22), s: [abB(RE8)]});
	assert.equal(mit(l, 'RE 8').vermerk, 'Ersetzt deinen ICE 1: gilt erst, sobald der Anschluss verpasst ist');
	assert.equal(l.ankunft.weiter.nachVerpassenFrei, true);
	assert.equal(empfehlung(l).text, `In Bahnhof B zum ICE 1 gehen. Ist er weg: RE 8 um ${uhr(z(120))}, nach verpasstem Anschluss frei.`);
});

test('sonst: Am geschützten Anschluss auch der Fernzug, der erst nach dem Verpassen frei ist, wie danach Plan B', () => {
	const bei = (v) => lage({l: laeufe(v), s: [abB(ICE3, RE8)]});
	const {sonst} = bei(0);
	assert.deepEqual(sonst.zuege, ['ICE 3']);
	assert.equal(sonst.nachVerpassenFrei, true);
	assert.equal(bei(7).ankunft.planB.optionId, sonst.optionId);
	assert.equal(bei(7).ankunft.planB.nachVerpassenFrei, true);
});

test('Ungeschützt und nur ein Regionalzug statt des ICE übrig: Die App nennt ihn mit der Bedingung, ohne Knopf', () => {
	const r = reiseZubringer();
	const l = berechne({reise: r, laeufe: laeufeZubringer(20), suchen: [{halt: H('A'), zeit: z(5), verbindungen: [{abschnitte: [leg('RE 8', 'r8', false, 'A', 60, 'C', 200)]}]}], bahn: {}, verlauf: [], jetzt: Date.parse(z(5))});
	assert.equal(l.ankunft.weiter.ersetzt, 'ICE 1');
	assert.equal(empfehlung(l).text, `In Bahnhof A zum ICE 1 gehen. Ist er weg: RE 8 um ${uhr(z(60))}. Er ersetzt deinen ICE 1 und gilt erst, wenn die Zugbindung aufgehoben ist.`);
	assert.equal(handlung(l), null);
});

test('Im Zug sitzend: Die Weiterfahrt mit dem gebuchten ICE geht vor', () => {
	const r = reise(), erlaubt = erlaubtFuer(r, lage({r}));
	const nurRe = {abschnitte: [leg('RE 7', 'r7', false, 'A', 35, 'C', 170)]};
	assert.equal(weiterAb([nurRe, RE7ICE1], 'r7', erlaubt), RE7ICE1);
	assert.equal(weiterAb([nurRe], 'r7', erlaubt), nurRe);
});

// ---------- Internationale Tickets ----------

test('Schwelle der Zugbindung: 60 Minuten, wenn Start oder Ziel des Tickets im Ausland liegt', () => {
	const ab = (mehr) => zugbindungAb(reise(mehr));
	assert.equal(ab({}), 20);
	assert.equal(ab({zielHalt: {id: 'x', name: 'Zürich HB', land: 'CH'}}), 60);
	assert.equal(ab({startHalt: {id: 'x', name: 'Wien Hbf', land: 'AT'}}), 60);
	// Alte Reisen ohne Land: Die Halt-ID verrät es oft, sonst bleibt es bei 20.
	assert.equal(ab({zielHalt: {id: 'ch-opentransportdataswiss_ch:1:8503000', name: 'Zürich HB'}}), 60);
	assert.equal(ab({zielHalt: {id: 'irgendwas', name: 'Zürich HB'}}), 20);
	assert.equal(ab({zielHalt: {id: 'x', name: 'Basel Bad Bf', land: 'CH'}}), 20, 'zählt als Deutschland');
	// Es zählt das Ticket, nicht die Reise: Hinter der Grenze mit eigenem Fahrschein weiter.
	assert.equal(ab({zielHalt: {id: 'x', name: 'Salzburg Hbf', land: 'AT'}, ticket: {art: 'sparpreis', ziel: {id: 'y', name: 'Freilassing', land: 'DE'}, planAn: z(180)}}), 20);
});

test('Internationales Ticket: +30 hebt nichts auf, +60 schon, und die Texte nennen die 60', () => {
	const r = reise({zielHalt: {...H('C'), land: 'AT'}});
	const um = (min) => lage({r, l: [laeufe()[0], {halte: [halt('B', 98), halt('C', 180, min)], ausfall: false, echtzeit: true}], bahn: {1: {plan: z(180), zeit: z(180 + min)}}});
	assert.equal(um(30).ticket.zustand, 'gilt');
	assert.equal(um(30).ticket.grund, null);
	assert.equal(um(56).ticket.grund, 'Kurz davor: +56 Minuten, ab 60 fällt die Zugbindung');
	assert.equal(um(60).ticket.zustand, 'aufgehoben');
	assert.equal(ticketAnsicht(um(30)).zeile, 'Zugbindung gilt · am Ticketziel +30 von 60 min');
	assert.match(zugbindungZeilen(um(56)).erklaerung, /ab \+60 am Ticketziel, weil dein Ticket über die Grenze geht/);
	assert.equal('schwelle' in lage().ticket, false, 'Inland: Die Lage bleibt, wie sie war');
});

// ---------- Entschädigung ----------

test('Entschädigung: Wer freiwillig später fährt, bekommt höchstens die Verspätung der gebuchten Fahrt', () => {
	const zug = (name, an, mehr = {}) => ({zug: name, von: H('A'), nach: H('C'), planAb: z(0), ab: z(0), planAn: z(180), an: z(an), fern: true, fest: true, ...mehr});
	const eintrag = (an, mehr = {}) => ({abweichung: 0, zuege: [zug('ICE 1', an)], umstiege: [], bruch: null, weiter: null, suchen: 0, fertig: true, ...mehr});
	const geld = (gebuchtFahrt, an = 245, mehr = {}) => entschaedigung({reise: reise({zustand: {gebuchtFahrt}, ...mehr}), plan: [zug('RE 9', an)], ankunft: z(an)}).ticket;
	assert.equal(geld(undefined).prozent, 25, 'ohne Angabe wie bisher');
	const puenktlich = geld(eintrag(180));
	assert.deepEqual([puenktlich.verspMin, puenktlich.prozent], [0, 0]);
	assert.equal(puenktlich.hinweis, `Mit der gebuchten Fahrt wärst du um ${uhr(z(180))} angekommen. Es zählt höchstens deren Verspätung.`);
	assert.deepEqual([geld(eintrag(250)).verspMin, geld(eintrag(250)).prozent, geld(eintrag(250)).hinweis], [65, 25, null], 'die eigene ist kleiner');
	assert.equal(geld(eintrag(180, {abweichung: -1})).prozent, 25, 'nicht abgewichen');
	// Fiel die gebuchte Fahrt aus und ist ihr Ende nicht bekannt, zählt die eigene Ankunft, mit einem Satz dazu.
	const unklar = eintrag(180, {abweichung: 0, bruch: {index: 0, art: 'ausfall', bahnhof: H('A'), ab: z(0), offen: false}, ohneSuche: true});
	assert.equal(geld(unklar).prozent, 25);
	assert.match(geld(unklar).hinweis, /ist nicht bekannt/);
	// Mit einer bekannten nächsten Verbindung zählt deren Ankunft.
	const bis = {index: 0, halt: H('A').id, ab: z(0)};
	const weiter = {...unklar, ohneSuche: false, weiter: {fuer: bis, abschnitte: [zug('ICE 5', 200)], umstiege: [], ankunft: z(200), angekommen: true}};
	assert.ok([20, 65].includes(geld(weiter).verspMin));
	// Endet das Ticket vor dem Ziel, zählt der gebuchte Zug dorthin.
	const teil = entschaedigung({reise: reise({zielHalt: H('E'), ticket: {art: 'sparpreis', ziel: H('C'), planAn: z(180)}, zustand: {gebuchtFahrt: eintrag(190, {zuege: [zug('ICE 1', 190), zug('RE 2', 260, {nach: H('E')})]})}}),
		plan: [zug('RE 9', 250), zug('RE 2', 320, {nach: H('E')})], ankunft: z(320)});
	assert.deepEqual([teil.ticket.verspMin, teil.ticket.prozent], [10, 0]);
});
