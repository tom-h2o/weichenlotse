import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PRUEFEN_TEXT, berechne, uebernehmen, ampel, stufe, farbe, sichtbareLage, nachAusstieg, bahnEinarbeiten, naechsterHalt, kommendeHalte, letzteBahnVersp, tafelAufVerbindungen, tafelNoetig, tafelStarts, planLage, gebuchtLage, abweichungVomGebuchten, umstiegLage} from '../lib/lage.js';
import {frageSchluessel} from '../lib/rueckfrage.js';
import {empfehlung} from '../lib/deutung.js';
import {uhr} from '../lib/zeit.js';
import {z, H, halt, reise, laeufe, leg, suchen, jetzt, reiseZubringer, laeufeZubringer} from './fixtures.js';


test('Ampel aus dem Puffer', () => {
	assert.deepEqual([12, 10, 9, 4, 3, null].map(ampel), ['sicher', 'sicher', 'knapp', 'knapp', 'unwahrscheinlich', 'unbekannt']);
});

test('Stufe an den Grenzen', () => {
	assert.deepEqual([12, 10, 9, 4, 3, 0, -1, null].map(stufe), ['sicher', 'sicher', 'knapp', 'knapp', 'gefaehrdet', 'gefaehrdet', 'nicht_erreichbar', 'unbekannt']);
	assert.equal(farbe('gefaehrdet'), 'unwahrscheinlich');
	assert.equal(farbe('nicht_erreichbar'), 'unwahrscheinlich');
	assert.equal(farbe('knapp'), 'knapp');
});

test('pünktlich: Plan hält, Zugbindung gilt, Fernzug-Alternative ausgegraut', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ankunft.erwartet, z(180));
	assert.equal(l.ankunft.ampel, 'sicher');
	assert.equal(l.plan[0].umstieg.pufferMin, 15);
	assert.equal(l.ticket.zustand, 'gilt');
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	assert.equal(ice.erlaubt, false);
	assert.equal(ice.gewinnMin, 30);
	assert.ok(!l.alternativen.some((o) => o.abschnitte[0].zug === 'RE 2'), 'der Plan selbst ist keine Alternative');
});

test('Verspätung 14: Anschluss gefährdet, Plan bleibt, Plan B mit RE 4', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(14), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].umstieg.pufferMin, 1);
	assert.equal(l.plan[0].umstieg.stufe, 'gefaehrdet');
	assert.equal(l.ankunft.geplatzt, false);
	assert.equal(l.ankunft.erwartet, z(180));
	assert.equal(l.ankunft.weiter, null);
	assert.deepEqual(l.ankunft.planB.zuege, ['RE 4']);
	assert.equal(l.ankunft.planB.ankunft, z(210));
	assert.equal(l.ankunft.planB.abweichungMin, 30);
	assert.equal(l.inGefahr, true);
	// Das Ticket endet in C, dort sind es nur 14 Minuten.
	assert.equal(l.ticket.eigeneVersp, 14);
	assert.equal(l.ticket.zustand, 'gilt');
});

// ---------- sonst: was am nächsten Umstieg führe, wenn er nicht klappt ----------

test('sonst: beim Umschlagen auf gefährdet nennt Plan B denselben Zug', () => {
	const bei = (v) => berechne({reise: reise(), laeufe: laeufe(v), suchen: suchen(0), bahn: {}, verlauf: [], jetzt});
	const {sonst} = bei(11); // 4 min, knapp
	assert.deepEqual(sonst.zuege, ['RE 4']);
	assert.equal(bei(0).sonst.optionId, sonst.optionId, 'schon bei sicher');
	assert.equal(bei(12).ankunft.planB.optionId, sonst.optionId);
	assert.deepEqual({...bei(12).ankunft.planB, stufe: null}, {...sonst, stufe: null}, 'dieselbe Form');
	assert.equal(bei(12).sonst, null, 'gefährdet: dann gilt Plan B');
	assert.equal(bei(16).sonst, null, 'nicht erreichbar: dann gilt weiter');
	assert.equal(bei(0).ankunft.planB, null);
});

test('sonst: nur Züge nach dem geplanten Anschluss', () => {
	const s = suchen();
	s[1].verbindungen.unshift({abschnitte: [leg('RE 3', 't3', false, 'C', 128, 'E', 175)]});
	const l = berechne({reise: reise(), laeufe: laeufe(0), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.deepEqual(l.sonst.zuege, ['RE 4'], 'RE 3 fährt vor dem RE 2: Wer den verpasst, hat auch ihn verpasst');
});

test('sonst: nichts gefunden, nichts versprochen; im letzten Zug und am Ende gibt es nichts mehr', () => {
	const bei = (s, um = jetzt) => berechne({reise: reise(), laeufe: laeufe(0), suchen: s, bahn: {}, verlauf: [], jetzt: um}).sonst;
	assert.equal(bei([]), null);
	assert.equal(bei(suchen(), Date.parse(z(140))), null);
	assert.equal(bei(suchen(), Date.parse(z(200))), null);
});

test('sonst: es wird nichts zusätzlich gesucht', () => {
	assert.deepEqual(planLage(reise(), laeufe(0), jetzt).orte.map((o) => o.halt.id), ['x_de:01:C', 'x_de:01:B']);
});

test('Verspätung 16: nicht erreichbar, frühestens mit RE 4', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(16), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ankunft.geplatzt, true);
	assert.equal(l.ankunft.erwartet, z(210));
	assert.equal(l.ankunft.weiter.erster.zug, 'RE 4');
	assert.deepEqual(l.ankunft.weiter, {
		optionId: 't4@Bahnhof C', bahnhof: H('C'), zuege: ['RE 4'], erster: {zug: 'RE 4', ab: z(165), planAb: z(165)},
		ankunft: z(210), abweichungMin: 30, stufe: 'sicher', nachVerpassenFrei: false,
	});
	assert.equal(l.ankunft.planB, null);
	assert.equal(l.inGefahr, true);
});

test('Trend allein lässt den Plan nicht reißen', () => {
	const verlauf = [{zeit: z(15), lage: {zugVersp: 0, abweichungMin: 0}}];
	const l = berechne({reise: reise(), laeufe: laeufe(6), suchen: suchen(), bahn: {}, verlauf, jetzt});
	assert.equal(l.plan[0].umstieg.stufe, 'gefaehrdet');
	assert.equal(l.ankunft.geplatzt, false);
	// Ruling R15: Das Kopfwort sagt „gefährdet“, also ist der Plan in Gefahr und die Liste zeigt die Weiterfahrt.
	assert.equal(l.inGefahr, true);
	// C wird als Ausstieg des aktuellen Zugs ohnehin abgesucht: „Falls es nicht klappt“ steht trotzdem.
	assert.deepEqual(l.ankunft.planB.zuege, ['RE 4']);
	assert.ok(l.alternativen.some((o) => o.id === l.ankunft.planB.optionId));
});

test('Gefährdet ohne gefundene Weiterfahrt: trotzdem in Gefahr', () => {
	const ohneC = [suchen()[0]];
	const l = berechne({reise: reise(), laeufe: laeufe(14), suchen: ohneC, bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ankunft.geplatzt, false);
	assert.equal(l.ankunft.planB, null);
	assert.equal(l.inGefahr, true);
});

test('Trend ohne Puffer: Stufe bleibt unbekannt', () => {
	const r = reise();
	r.abschnitte[1] = {...r.abschnitte[1], planAb: undefined};
	const verlauf = [{zeit: z(15), lage: {zugVersp: 0, abweichungMin: 0}}];
	const u = berechne({reise: r, laeufe: [laeufe(6)[0], null], suchen: [], bahn: {}, verlauf, jetzt}).plan[0].umstieg;
	assert.equal(u.stufe, 'unbekannt');
});

test('Nach verpasstem geschützten Anschluss frei', () => {
	const s = suchen();
	s[1].verbindungen.push({abschnitte: [leg('IC 7', 't7', true, 'C', 150, 'E', 170)]});
	const l = berechne({reise: reise(false), laeufe: laeufe(16), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.deepEqual(l.ankunft.weiter.zuege, ['IC 7']);
	assert.equal(l.ankunft.weiter.nachVerpassenFrei, true);
	assert.equal(l.ankunft.erwartet, z(170));
	const ic = l.alternativen.find((o) => o.abschnitte[0].zug === 'IC 7');
	assert.equal(ic.erlaubt, false);
	assert.equal(ic.vermerk, 'frei, sobald der Anschluss verpasst ist');
});

test('Anschluss am Ticketziel ist nicht geschützt: keine Freigabe nach verpasstem Anschluss', () => {
	const s = suchen();
	s[1].verbindungen.push({abschnitte: [leg('IC 7', 't7', true, 'C', 150, 'E', 170)]});
	const l = berechne({reise: reise(), laeufe: laeufe(14), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.deepEqual(l.ankunft.planB.zuege, ['RE 4']);
	assert.equal(l.ankunft.planB.nachVerpassenFrei, false);
	assert.equal(l.ankunft.fallsFrei.zuege, 'IC 7');
	assert.equal(l.ankunft.fallsFrei.ab, z(150));
	assert.equal(l.alternativen.find((o) => o.abschnitte[0].zug === 'IC 7').vermerk, 'Zugbindung gilt');
});

test('Ticket bis zum Ziel, Anschluss nicht erreichbar (eigene Rechnung): prüfen, Fernzüge gesperrt', () => {
	// +16: In B ist der eigene Zug erst um 76 da, ICE 9 fährt dort um 80.
	const s = suchen();
	s[0].verbindungen = [{abschnitte: [leg('ICE 9', 't9', true, 'B', 80, 'E', 150)]}];
	const l = berechne({reise: reise(false), laeufe: laeufe(16), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ticket.eigeneVersp, 30);
	assert.equal(l.ticket.zustand, 'pruefen');
	assert.equal(l.ticket.grund, 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar (eigene Rechnung). ' + PRUEFEN_TEXT);
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	assert.equal(ice.erlaubt, false);
	assert.equal(ice.vermerk, 'erst wenn die Zugbindung aufgehoben ist');
});

test('Deine Ankunft ab +20, Bahn weniger: prüfen', () => {
	const l = berechne({reise: reise(false), laeufe: laeufe(0, 25), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ticket.eigeneVersp, 25);
	assert.equal(l.ticket.zustand, 'pruefen');
	assert.equal(l.ticket.grund, 'Deine Ankunft laut App: +25 Minuten. ' + PRUEFEN_TEXT);
});

test('Prognose der Bahn ab 20 Minuten, Handschalter und Flexpreis geben Fernzüge frei', () => {
	const bahn = {0: {plan: z(120), zeit: z(141), ausfall: false}};
	const mitBahn = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn, verlauf: [], jetzt});
	assert.equal(mitBahn.ticket.zustand, 'aufgehoben');
	assert.equal(mitBahn.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9').erlaubt, true);

	const hand = berechne({reise: {...reise(), zustand: {handschalter: true}}, laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(hand.ticket.zustand, 'aufgehoben');
	const flex = berechne({reise: reise(true, 'flexpreis'), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(flex.ticket.zustand, 'flex');
	assert.equal(flex.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9').erlaubt, true);
});

test('der verspätete Anschluss rettet den Umstieg', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(14, 12), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].umstieg.pufferMin, 13);
	assert.equal(l.ankunft.erwartet, z(192));
});

test('wachsende Verspätung zählt vom Puffer ab', () => {
	const verlauf = [{zeit: z(15), lage: {zugVersp: 0, abweichungMin: 0}}];
	const l = berechne({reise: reise(), laeufe: laeufe(6), suchen: suchen(), bahn: {}, verlauf, jetzt});
	assert.equal(l.zugTendenz, 'wächst');
	// Puffer 9 wäre knapp; minus 6 Minuten Zuwachs wird daraus unwahrscheinlich.
	assert.equal(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
	const u = l.plan[0].umstieg;
	assert.equal(u.stufe, 'gefaehrdet');
	assert.equal(u.stufeOhneTrend, 'knapp');
	assert.equal(u.trend, true);
});

test('Trend macht höchstens gefährdet', () => {
	const verlauf = [{zeit: z(15), lage: {zugVersp: 6, abweichungMin: 0}}];
	const u = berechne({reise: reise(), laeufe: laeufe(12), suchen: suchen(), bahn: {}, verlauf, jetzt}).plan[0].umstieg;
	assert.equal(u.stufe, 'gefaehrdet');
	assert.equal(u.stufeOhneTrend, 'gefaehrdet');
	assert.equal(u.trend, false);
});

test('Puffer -1 ist nicht erreichbar', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(16), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].umstieg.pufferMin, -1);
	assert.equal(l.plan[0].umstieg.stufe, 'nicht_erreichbar');
});

test('Anschluss abgefahren, bevor der eigene Zug ankam: verpasst, Alternativen ab dem Bahnhof', () => {
	const spaet = new Date(z(140)).getTime();
	const s = [{halt: H('C'), zeit: z(139), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}];
	const l = berechne({reise: reise(), laeufe: laeufe(25), suchen: s, bahn: {}, verlauf: [], jetzt: spaet});
	assert.deepEqual(l.verpasst, {bahnhof: 'Bahnhof C'});
	assert.equal(l.aktuell, 0);
	assert.equal(l.ankunft.erwartet, z(210));
	assert.equal(l.beendet, false);
});

test('"die nehme ich" ersetzt den Rest des Plans', () => {
	const l = berechne({reise: reise(true, 'flexpreis'), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	const neu = uebernehmen(reise(true, 'flexpreis'), l, ice);
	assert.deepEqual(neu.map((a) => [a.zug, a.von.name, a.nach.name]), [['ICE 1', 'Bahnhof A', 'Bahnhof B'], ['ICE 9', 'Bahnhof B', 'Bahnhof E']]);
	assert.equal(neu[0].planAn, z(60));
});

test('FlixTrain wird in jeder Schreibweise erkannt', async () => {
	const {istFlix} = await import('../lib/lage.js');
	for (const n of ['FLX10', 'FlixTrain FLX10', 'FLX 1239', 'Flixtrain']) assert.equal(istFlix(n), true, n);
	for (const n of ['ICE 787', 'RE8', 'MEX16 (19153)', 'FEX 12']) assert.equal(istFlix(n), false, n);
});

const HINWEIS_GETRENNT = 'Der Anschluss an ICE 1 ist nicht durch das Ticket geschützt: getrennte Fahrscheine.';
// Ab A die nächste Weiterfahrt, 40 Minuten später am Ziel.
const sucheAbA = [{halt: H('A'), zeit: z(26), verbindungen: [{abschnitte: [leg('ICE 5', 't5', true, 'A', 40, 'C', 160)]}]}];

test('Getrennte Fahrscheine: keine Freigabe nach verpasstem Anschluss', () => {
	// S 3 kommt +10 in A an (30), ICE 1 fährt dort 25: Anschluss an den ersten Ticketzug nicht erreichbar, noch nicht verpasst.
	const s = [{halt: H('A'), zeit: z(5), verbindungen: [
		{abschnitte: [leg('ICE 5', 't5', true, 'A', 40, 'C', 160)]},
		{abschnitte: [leg('RE 6', 't66', false, 'A', 45, 'C', 200)]},
	]}];
	const l = berechne({reise: reiseZubringer(), laeufe: laeufeZubringer(10), suchen: s, bahn: {}, verlauf: [], jetzt: new Date(z(10)).getTime()});
	assert.equal(l.plan[0].umstieg.stufe, 'nicht_erreichbar');
	assert.equal(l.verpasst, null);
	assert.deepEqual(l.ankunft.weiter.zuege, ['RE 6']);
	assert.equal(l.ankunft.weiter.nachVerpassenFrei, false);
	assert.equal(l.ankunft.fallsFrei.zuege, 'ICE 5');
	assert.equal(l.ticket.zustand, 'gilt');
	assert.equal(l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 5').vermerk, 'Zugbindung gilt');
});

test('verpasster Anschluss vom angehängten Zug: Zugbindung gilt', () => {
	const l = berechne({reise: reiseZubringer(), laeufe: laeufeZubringer(10), suchen: sucheAbA, bahn: {}, verlauf: [], jetzt: new Date(z(28)).getTime()});
	assert.deepEqual(l.verpasst, {bahnhof: 'Bahnhof A'});
	// Der ICE 5 wäre schneller, ist mit geltender Zugbindung aber nicht erlaubt: Ankunft offen, ICE 5 „falls aufgehoben“.
	assert.equal(l.ankunft.erwartet, null);
	assert.equal(l.ankunft.offen, true);
	assert.equal(l.ankunft.fallsFrei.ankunft, z(160));
	assert.equal(l.ticket.zustand, 'gilt');
	assert.ok(l.hinweise.includes(HINWEIS_GETRENNT));
	assert.equal(l.plan[0].angehaengt, true);
	assert.equal(l.plan[1].angehaengt, false);
});

test('eigene Rechnung zählt die Verspätung des Zubringers nicht', () => {
	const l = berechne({reise: reiseZubringer(), laeufe: laeufeZubringer(10), suchen: sucheAbA, bahn: {}, verlauf: [], jetzt: new Date(z(28)).getTime()});
	assert.equal(l.ankunft.fallsFrei.abweichungMin, 40);
	assert.equal(l.ticket.eigeneVersp, 0);
	assert.equal(l.ticket.zustand, 'gilt');
});

test('angehängter Zug fällt aus: Zugbindung gilt', () => {
	const sucheAbZ = [{halt: H('Z'), zeit: z(-12), verbindungen: [{abschnitte: [
		leg('RB 6', 't6', false, 'Z', 10, 'A', 35), leg('ICE 5', 't5', true, 'A', 40, 'C', 160),
	]}]}];
	const l = berechne({reise: reiseZubringer(), laeufe: laeufeZubringer(0, true), suchen: sucheAbZ, bahn: {}, verlauf: [], jetzt: new Date(z(-10)).getTime()});
	assert.equal(l.ankunft.erwartet, null);
	assert.equal(l.ankunft.fallsFrei.ankunft, z(160));
	assert.equal(l.ticket.zustand, 'gilt');
	assert.equal(l.ticket.eigeneVersp, 0);
	assert.ok(l.hinweise.includes(HINWEIS_GETRENNT));
});

test('Fernzug vor dem Ticketstart nicht erlaubt, auch wenn die Zugbindung aufgehoben ist', () => {
	const sucheAbZ = [{halt: H('Z'), zeit: z(-12), verbindungen: [
		{abschnitte: [leg('ICE 8', 't8', true, 'Z', 5, 'C', 100)]},
		{abschnitte: [leg('RE 5', 't55', false, 'Z', 3, 'A', 22)]},
	]}];
	const l = berechne({reise: reiseZubringer({handschalter: true}), laeufe: laeufeZubringer(0), suchen: sucheAbZ, bahn: {}, verlauf: [], jetzt: new Date(z(-10)).getTime()});
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 8');
	assert.equal(ice.erlaubt, false);
	assert.equal(ice.vermerk, 'Fernzug, dein Ticket gilt erst ab Bahnhof A');
	const re = l.alternativen.find((o) => o.abschnitte[0].zug === 'RE 5');
	assert.equal(re.erlaubt, true);
	assert.ok(!l.hinweise.includes(HINWEIS_GETRENNT), 'pünktlich: kein Hinweis');
});

test('verpasster Umstieg zwischen zwei Zubringern: Zugbindung gilt', () => {
	const r = reiseZubringer();
	r.abschnitte.unshift({zug: 'RB 1', fern: false, aufTicket: false, angehaengt: true, tripId: 'rb1', von: H('Y'), nach: H('Z'), planAb: z(-30), planAn: z(-10)});
	r.startHalt = H('Y');
	const laeufeDrei = [
		{halte: [halt('Y', -32, 15), halt('Z', -10, 15)], ausfall: false, echtzeit: true},
		...laeufeZubringer(0),
	];
	const sucheAbZ = [{halt: H('Z'), zeit: z(1), verbindungen: [{abschnitte: [
		leg('RB 6', 't6', false, 'Z', 10, 'A', 35), leg('ICE 5', 't5', true, 'A', 40, 'C', 160),
	]}]}];
	const l = berechne({reise: r, laeufe: laeufeDrei, suchen: sucheAbZ, bahn: {}, verlauf: [], jetzt: new Date(z(2)).getTime()});
	assert.deepEqual(l.verpasst, {bahnhof: 'Bahnhof Z'});
	assert.equal(l.ticket.zustand, 'gilt');
	assert.equal(l.ticket.eigeneVersp, 0);
	assert.ok(l.hinweise.includes(HINWEIS_GETRENNT));
});

test('sichtbareLage: vor dem Beobachtungsbeginn keine gespeicherte Lage zeigen', () => {
	const letzte = {zeit: z(-200), lage: {x: 1}};
	assert.equal(sichtbareLage(letzte, z(0), new Date(z(-121)).getTime()), null);
	assert.equal(sichtbareLage(letzte, z(0), new Date(z(-120)).getTime()), letzte);
	assert.equal(sichtbareLage(null, z(0), new Date(z(10)).getTime()), null);
});

test('nachAusstieg: Gruppen nach Bahnhof, früheste Ankunft zuerst', () => {
	const o = (k, an, id = H(k).id) => ({id: `${k}${an}`, ausstieg: {id, name: `Bahnhof ${k}`}, ankunft: z(an)});
	const gruppen = nachAusstieg([o('B', 150), o('C', 140), o('B', 130, 'y_de:01:B'), o('C', 160)]);
	assert.deepEqual(gruppen.map((g) => [g.ausstieg.name, g.optionen.map((x) => x.ankunft)]), [
		['Bahnhof B', [z(130), z(150)]],
		['Bahnhof C', [z(140), z(160)]],
	]);
	assert.deepEqual(nachAusstieg([]), []);
});

test('nachAusstieg: innerhalb der Gruppe erst sicher/knapp, dann gefährdet, je nach Ankunft', () => {
	const o = (k, an, st, puffer) => ({id: `${k}${an}`, ausstieg: H(k), ankunft: z(an), stufe: st, pufferMin: puffer});
	const gruppen = nachAusstieg([o('C', 140, 'gefaehrdet', 2), o('C', 160, 'sicher', 12), o('B', 150, 'knapp', 5), o('C', 170, 'knapp', 6)]);
	assert.deepEqual(gruppen.map((g) => [g.ausstieg.name, g.optionen.map((x) => x.ankunft)]), [
		['Bahnhof B', [z(150)]],
		['Bahnhof C', [z(160), z(170), z(140)]],
	]);
	// Alte Optionen ohne Stufe: aus dem Puffer.
	const alt = nachAusstieg([{...o('C', 140, undefined, 2)}, {...o('C', 160, undefined, 12)}]);
	assert.deepEqual(alt[0].optionen.map((x) => x.ankunft), [z(160), z(140)]);
});

test('DB meldet Halt entfällt am Einstieg des Anschlusses: Umstieg unwahrscheinlich, weiter mit dem nächsten Zug', () => {
	const r = reise();
	const mitAusfall = bahnEinarbeiten(r.abschnitte, laeufe(0), {abfahrten: {1: {ausfall: true}}});
	const l = berechne({reise: r, laeufe: mitAusfall, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[1].ausfall, true);
	assert.equal(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
	assert.equal(l.ankunft.erwartet, z(210), 'mit RE 4 statt RE 2');
	assert.ok(!l.alternativen.some((o) => o.abschnitte[0].zug === 'RE 2'), 'der ausfallende Zug ist keine Alternative');
});

// RE8 19078, Stuttgart Hbf, 1.1.2027: Transitous meldete „Fahrplan Gleis 3, Echtzeit Gleis 10“, die Tafel der Bahn
// in jeder Runde Gleis 3 (wie der DB Navigator). Die Tafel wurde gefragt, ihr Gleis aber nicht übernommen.
test('Gleis: Was die Tafel der Bahn sagt, gilt vor dem Gleis von Transitous, auch ohne Prognose der Zeit', () => {
	const r = reise();
	const l = laeufe(0).map((lauf) => lauf && {...lauf, halte: lauf.halte.map((h) => ({...h, gleis: '10'}))});
	const tafel = (mehr) => ({plan: r.abschnitte[1].planAb, zeit: r.abschnitte[1].planAb, zeitArt: 'SCHEDULE', ausfall: false, ...mehr});
	const gleise = (tafeln) => bahnEinarbeiten(r.abschnitte, l, tafeln)[1].halte.map((h) => h.gleis);
	// Abfahrt am Einstieg, Ankunft am Ausstieg.
	assert.deepEqual(gleise({abfahrten: {1: tafel({gleis: '3', gleisPlan: '3'})}}), ['3', '10']);
	assert.deepEqual(gleise({ankuenfte: {1: tafel({gleis: '5', gleisPlan: '4'})}}), ['10', '5']);
	// Kennt die Bahn nur ihr Plangleis, gilt das.
	assert.deepEqual(gleise({abfahrten: {1: tafel({gleis: null, gleisPlan: '3'})}}), ['3', '10']);
	// Sagt die Tafel nichts zum Gleis, bleibt das von Transitous.
	assert.deepEqual(gleise({abfahrten: {1: tafel({gleis: null, gleisPlan: null})}}), ['10', '10']);
	// Mit Prognose: Zeit und Gleis von der Bahn.
	const [, mit] = bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: tafel({gleis: '3', zeit: z(100), zeitArt: 'PREVIEW'})}});
	assert.deepEqual([mit.halte[0].gleis, mit.halte[0].ab, mit.halte[0].quelle], ['3', z(100), 'bahn']);
	// Ohne Prognose bleibt die Zeit, wie sie war, und gilt nicht als Wert der Bahn.
	const [, ohne] = bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: tafel({gleis: '3'})}});
	assert.deepEqual([ohne.halte[0].ab, ohne.halte[0].quelle], [l[1].halte[0].ab, l[1].halte[0].quelle]);
	// So kommt es auf dem Schild und im Satz an.
	const lage = berechne({reise: r, laeufe: bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: tafel({gleis: '3'})}}), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(lage.plan[1].gleisAb, '3');
	assert.equal(lage.plan[0].gleisAn, '10');
});

test('Gleis an einem Zwischenhalt: von der Tafel der Bahn', () => {
	// RE 2 von C über D nach E.
	const r = reise(), l = [laeufe(0)[0], laufMitD()];
	assert.equal(l[1].halte.length, 3);
	const mit = bahnEinarbeiten(r.abschnitte, l, {zwischen: {1: [{index: 1, eintrag: {gleis: '7', gleisPlan: '2', zeitArt: 'SCHEDULE', ausfall: false}}]}});
	assert.equal(mit[1].halte[1].gleis, '7');
	assert.equal(mit[1].halte[1].an, l[1].halte[1].an);
});

test('bahnEinarbeiten Ausfall: ohne Meldung unverändert, ohne Zuglauf trotzdem Ausfall', () => {
	const r = reise();
	const l = laeufe(0);
	assert.deepEqual(bahnEinarbeiten(r.abschnitte, l, {abfahrten: {}}), l);
	assert.deepEqual(bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: {ausfall: false}}}), l);
	const ohneLauf = bahnEinarbeiten(r.abschnitte, [l[0], null], {abfahrten: {1: {ausfall: true}}});
	assert.equal(ohneLauf[1].ausfall, true);
	// Nur der Einstieg ist betroffen, nicht die übrigen Halte des Zugs.
	const mit = bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: {ausfall: true}}});
	assert.deepEqual(mit[1].halte.map((h) => h.ausfall), [true, false]);
	assert.equal(l[1].halte[0].ausfall, false, 'Eingabe bleibt unverändert');
});

// Halte ohne Echtzeit bei Transitous (NO_RT_DATA), obwohl der Zug als Ganzes Echtzeit hat.
const ohneEchtzeit = (lauf) => ({...lauf, halte: lauf.halte.map((h) => ({...h, echtzeit: false}))});

test('bahnEinarbeiten: Prognose der Bahn füllt Halte ohne Echtzeit, Umstieg rechnet damit', () => {
	const r = reise();
	const l = [laeufe(0)[0], ohneEchtzeit(laeufe(0)[1])];
	// Die Bahn erwartet RE 2 in C um +26 (Abfahrt plan 135).
	const mit = bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: {plan: z(135), zeit: z(161), ausfall: false}}});
	assert.equal(mit[1].halte[0].ab, z(161));
	assert.equal(mit[1].halte[0].echtzeit, true);
	const lage = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(lage.plan[0].umstieg.pufferMin, 41);
	assert.equal(lage.plan[1].verspAb, 26);
});

test('bahnEinarbeiten: Ankunft am Ausstieg laut Bahn, wenn Transitous dort nichts weiß', () => {
	const r = reise();
	const l = [ohneEchtzeit(laeufe(0)[0]), laeufe(0)[1]];
	const mit = bahnEinarbeiten(r.abschnitte, l, {ankuenfte: {0: {plan: z(120), zeit: z(140), ausfall: false}}});
	assert.equal(mit[0].halte[2].an, z(140));
	const lage = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(lage.plan[0].umstieg.ampel, 'unwahrscheinlich', 'RE 2 fährt 135, ICE kommt 140');
});

test('bahnEinarbeiten: Prognose der Bahn hat Vorrang vor der Echtzeit von Transitous', () => {
	const r = reise();
	const l = laeufe(0, 5);
	const mit = bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: {plan: z(135), zeit: z(161), zeitArt: 'PREVIEW', ausfall: false}}});
	assert.equal(mit[1].halte[0].ab, z(161));
	assert.equal(mit[1].halte[0].quelle, 'bahn');
});

test('bahnEinarbeiten: nur Fahrplan der Bahn (SCHEDULE) ändert nichts an Transitous', () => {
	const r = reise();
	const l = laeufe(0, 5);
	const mit = bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: {plan: z(135), zeit: z(135), zeitArt: 'SCHEDULE', ausfall: false}}});
	assert.equal(mit[1].halte[0].ab, l[1].halte[0].ab);
	assert.notEqual(mit[1].halte[0].quelle, 'bahn');
});

test('bahnEinarbeiten: nächster Halt laut Bahn auch dann, wenn Transitous dort Echtzeit hat', () => {
	const r = reise();
	const lauf = {...laufMitD(), halte: laufMitD().halte.map((h) => ({...h, echtzeit: true}))};
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], lauf], {zwischen: {1: {index: 1, eintrag: {plan: z(156), zeit: z(166), zeitArt: 'PREVIEW', ausfall: false}}}});
	assert.equal(mit[1].halte[1].an, z(166));
	assert.equal(mit[1].halte[1].quelle, 'bahn');
});

test('Echtzeit je Halt: Zug mit Echtzeit, aber nicht am Einstieg, gilt dort als ohne Echtzeit', () => {
	const r = reise();
	const l = [laeufe(0)[0], ohneEchtzeit(laeufe(0)[1])];
	const lage = berechne({reise: r, laeufe: l, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(lage.plan[0].echtzeit, true);
	assert.equal(lage.plan[1].echtzeit, false);
});

// RE 2 mit Zwischenhalt D (plan an 156), ohne Echtzeit bei Transitous an allen Halten.
const laufMitD = () => ({halte: [halt('C', 133), halt('D', 156), halt('E', 180)].map((h) => ({...h, echtzeit: false})), ausfall: false, echtzeit: true});

test('Zwischenhalte ohne Echtzeit: Verspätung anteilig zwischen Ein- und Ausstieg, als geschätzt', () => {
	const r = reise();
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], laufMitD()], {
		abfahrten: {1: {plan: z(135), zeit: z(161), ausfall: false}},
		ankuenfte: {1: {plan: z(180), zeit: z(190), ausfall: false}},
	});
	const d = mit[1].halte[1];
	// Bei 21 von 45 Minuten Fahrt: 26 + (10 − 26) · 21/45 ≈ +19.
	assert.equal(d.an, z(175));
	assert.equal(d.ab, z(177));
	assert.equal(d.geschaetzt, true);
	assert.notEqual(d.echtzeit, true);
	const lage = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(lage.plan[1].halte[1].geschaetzt, true);
	assert.equal(lage.plan[1].halte[0].geschaetzt, false);
});

test('Zwischenhalte: nur der Einstieg bekannt, dessen Verspätung gilt weiter', () => {
	const r = reise();
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], laufMitD()], {abfahrten: {1: {plan: z(135), zeit: z(161), ausfall: false}}});
	assert.equal(mit[1].halte[1].an, z(182));
	assert.equal(mit[1].halte[2].an, z(180), 'der Ausstieg selbst bleibt ohne Prognose unangetastet');
});

test('Zwischenhalte mit eigener Echtzeit bleiben, ohne Prognose an den Enden wird nichts geschätzt', () => {
	const r = reise();
	const l = laufMitD();
	l.halte[1] = {...l.halte[1], an: z(160), echtzeit: true};
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], l], {abfahrten: {1: {plan: z(135), zeit: z(161), ausfall: false}}});
	assert.equal(mit[1].halte[1].an, z(160));
	assert.equal(mit[1].halte[1].geschaetzt, undefined);
	const ohne = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], laufMitD()], {});
	assert.equal(ohne[1].halte[1].geschaetzt, undefined);
});

test('naechsterHalt: im laufenden Zug der erste kommende Zwischenhalt, sonst keiner', () => {
	const r = reise();
	const l = laufMitD();
	// RE 2 fährt 135 ab C, D plan an 156, Ankunft E 180.
	assert.equal(naechsterHalt(r.abschnitte[1], l, new Date(z(140)).getTime()), 1);
	assert.equal(naechsterHalt(r.abschnitte[1], l, new Date(z(120)).getTime()), -1, 'noch nicht abgefahren');
	assert.equal(naechsterHalt(r.abschnitte[1], l, new Date(z(165)).getTime()), -1, 'D vorbei, nächster ist der Ausstieg');
	assert.equal(naechsterHalt(r.abschnitte[1], null, new Date(z(140)).getTime()), -1);
});

test('kommendeHalte: im laufenden Zug alle Zwischenhalte vor dem Ausstieg, die noch kommen', () => {
	const r = reise();
	const l = laufMitD();
	l.halte.splice(2, 0, {...halt('D2', 168), echtzeit: false});
	assert.deepEqual(kommendeHalte(r.abschnitte[1], l, new Date(z(140)).getTime()), [1, 2]);
	assert.deepEqual(kommendeHalte(r.abschnitte[1], l, new Date(z(160)).getTime()), [2]);
	assert.deepEqual(kommendeHalte(r.abschnitte[1], l, new Date(z(120)).getTime()), [], 'noch nicht abgefahren');
	assert.deepEqual(kommendeHalte(r.abschnitte[1], null, new Date(z(140)).getTime()), []);
});

test('kommendeHalte: mit bekannter Verspätung gilt ein Halt ohne Echtzeit noch als kommend', () => {
	// ICE 552, 19.12.2026: +48 laut Bahn ab Hannover, Transitous ohne Echtzeit; Bielefeld plan längst vorbei.
	const r = reise();
	const l = laufMitD();
	l.halte.splice(2, 0, {...halt('D2', 168), echtzeit: false});
	const jetzt = new Date(z(165)).getTime();
	assert.deepEqual(kommendeHalte(r.abschnitte[1], l, jetzt), [2]);
	assert.deepEqual(kommendeHalte(r.abschnitte[1], l, jetzt, 15 * 60000), [1, 2]);
});

test('letzteBahnVersp: Verspätung am spätesten Halt mit Wert der Bahn', () => {
	const l = laufMitD();
	assert.equal(letzteBahnVersp(l), null);
	l.halte[0] = {...l.halte[0], ab: z(161), quelle: 'bahn'};
	assert.equal(letzteBahnVersp(l), 26 * 60000);
	l.halte[1] = {...l.halte[1], an: z(170), quelle: 'bahn'};
	assert.equal(letzteBahnVersp(l), 14 * 60000);
	assert.equal(letzteBahnVersp(null), null);
});

// ICE 552, 19.12.2026: fährt Köln → Koblenz ohne Bonn; auf der Bonner Tafel fehlt er, auf den anderen steht er.
// Hier: ICE 1 hält laut Bahn nicht in C (Umstieg), letzter Halt davor ist B.
test('Halt fehlt laut Bahn: Ausstieg entfällt, gesucht wird ab dem Halt davor, Zugbindung prüfen', () => {
	const r = reise(false);
	const mit = bahnEinarbeiten(r.abschnitte, laeufe(0), {ankuenfte: {0: {fehlt: true}}});
	assert.equal(mit[0].halte[2].ausfall, true);
	assert.equal(mit[0].halte[2].fehlt, true);
	const l = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].haltFehlt, true);
	assert.equal(l.plan[0].ersatz.name, 'Bahnhof B');
	assert.equal(l.ankunft.geplatzt, true);
	assert.equal(l.ticket.bahnhof, 'Bahnhof B');
	assert.equal(l.ticket.zustand, 'pruefen');
	assert.equal(l.ticket.grund, 'ICE 1 hält laut Bahn nicht in Bahnhof C. ' + PRUEFEN_TEXT);
	assert.match(l.ankunft.hinweis, /hält laut Bahn nicht in Bahnhof C/);
	// ICE 9 ab B wäre schneller, aber erst mit aufgehobener Zugbindung.
	assert.equal(l.ankunft.fallsFrei.zuege, 'ICE 9');
});

test('Halt fehlt am Umstieg eines späteren Zugs: Umstieg unmöglich, gesucht wird ab dem Halt davor', () => {
	const r = reise(false);
	const mit = bahnEinarbeiten(r.abschnitte, laeufe(0), {ankuenfte: {0: {fehlt: true}}});
	// Vor der Abfahrt von ICE 1: aktuell ist ICE 1 (kommt), der Umstieg in C reißt.
	const l = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt: new Date(z(-30)).getTime()});
	assert.equal(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
	assert.equal(l.ankunft.geplatzt, true);
});

test('Zwischenhalte laut Bahn: mehrere Halte auf einmal', () => {
	const r = reise();
	const l = laufMitD();
	l.halte.splice(2, 0, {...halt('D2', 168), echtzeit: true});
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], l], {
		zwischen: {1: [
			{index: 1, eintrag: {plan: z(156), zeit: z(170), zeitArt: 'PREVIEW', ausfall: false}},
			{index: 2, eintrag: {plan: z(168), zeit: z(180), zeitArt: 'PREVIEW', ausfall: false}},
		]},
	});
	assert.equal(mit[1].halte[1].an, z(170));
	assert.equal(mit[1].halte[2].an, z(180));
	assert.equal(mit[1].halte[2].quelle, 'bahn');
});

// Safety Net: Ab C fährt RE 6 laut Fahrplan um 128, also vor der Ankunft des ICE (+14 → 134).
// Transitous hat für RE 6 keine Echtzeit; die Tafel der Bahn sagt +12.
const re6 = () => ({...leg('RE 6', 't6', false, 'C', 128, 'E', 170), echtzeit: false});
const tafelRe6 = (zeit, ausfall = false) => [{nummer: '6', plan: z(128), zeit: z(zeit), zeitArt: 'PREVIEW', ausfall}];

test('tafelNoetig: wenn ein erster Zug bis 30 Minuten nach der eigenen Ankunft fährt, auch mit Echtzeit', () => {
	assert.equal(tafelNoetig([{abschnitte: [re6()]}], z(134)), true);
	// RE8 19087, Würzburg, 19.12.2026: Echtzeit bei Transitous, aber der Halt entfällt laut Bahn.
	assert.equal(tafelNoetig([{abschnitte: [{...re6(), echtzeit: true}]}], z(134)), true);
	assert.equal(tafelNoetig([{abschnitte: [re6()]}], z(90)), false, 'fährt erst 38 Minuten später');
	assert.equal(tafelNoetig([], z(134)), false);
});

test('tafelAufVerbindungen: Abfahrt laut Bahn, Ankunft um dieselbe Verspätung verschoben', () => {
	const [v] = tafelAufVerbindungen([{abschnitte: [re6()]}], tafelRe6(140));
	assert.equal(v.abschnitte[0].ab, z(140));
	assert.equal(v.abschnitte[0].an, z(182));
	assert.equal(v.abschnitte[0].planAb, z(128));
	assert.equal(v.abschnitte[0].quelleAb, 'bahn');
	// Mit Echtzeit von Transitous bleibt deren Ankunft, die Abfahrt kommt trotzdem von der Bahn.
	const [w] = tafelAufVerbindungen([{abschnitte: [{...re6(), echtzeit: true, an: z(175)}]}], tafelRe6(140));
	assert.equal(w.abschnitte[0].ab, z(140));
	assert.equal(w.abschnitte[0].an, z(175));
	// Ausfall laut Bahn.
	const [x] = tafelAufVerbindungen([{abschnitte: [re6()]}], tafelRe6(128, true));
	assert.equal(x.abschnitte[0].ausfall, true);
	// Andere Planzeit: ein anderer Zug mit derselben Nummer, nichts ändern.
	const [y] = tafelAufVerbindungen([{abschnitte: [re6()]}], [{...tafelRe6(140)[0], plan: z(188)}]);
	assert.equal(y.abschnitte[0].ab, z(128));
	// Nur Fahrplan auf der Tafel: nichts ändern.
	const [q] = tafelAufVerbindungen([{abschnitte: [re6()]}], [{...tafelRe6(140)[0], zeitArt: 'SCHEDULE'}]);
	assert.equal(q.abschnitte[0].ab, z(128));
});

test('tafelAufVerbindungen: das Gleis der Alternative von der Tafel der Bahn, auch wenn sie nur den Fahrplan kennt', () => {
	// hs: Transitous sagt Gleis 3.
	const [v] = tafelAufVerbindungen([{abschnitte: [re6Halte(true)]}], [{...tafelRe6(128)[0], zeitArt: 'SCHEDULE', gleis: '9', gleisPlan: '3'}]);
	assert.deepEqual(v.abschnitte[0].halte.map((h) => h.gleis), ['9', '3', '3']);
	assert.equal(v.abschnitte[0].ab, z(128));
	assert.equal(v.abschnitte[0].quelleAb, undefined);
	// Mit Prognose: Zeit und Gleis.
	const [w] = tafelAufVerbindungen([{abschnitte: [re6Halte(true)]}], [{...tafelRe6(140)[0], gleis: '9'}]);
	assert.deepEqual([w.abschnitte[0].halte[0].gleis, w.abschnitte[0].halte[0].ab], ['9', z(140)]);
	// Ohne Gleis auf der Tafel bleibt das von Transitous, und ohne Halte ändert sich nichts.
	const [x] = tafelAufVerbindungen([{abschnitte: [re6Halte(true)]}], [{...tafelRe6(128)[0], zeitArt: 'SCHEDULE'}]);
	assert.equal(x.abschnitte[0].halte[0].gleis, '3');
	const alt = [{abschnitte: [re6()]}];
	assert.deepEqual(tafelAufVerbindungen(alt, [{...tafelRe6(128)[0], zeitArt: 'SCHEDULE', gleis: '9'}]), alt);
});

test('tafelStarts: kurz vor dem frühesten Zug, eine zweite Tafel bei weit auseinanderliegenden Zügen', () => {
	const v = (ab) => ({abschnitte: [{...re6(), planAb: z(ab)}]});
	assert.deepEqual(tafelStarts([v(128), v(140)], z(134)), [z(126)].map((t) => new Date(t).getTime()));
	assert.deepEqual(tafelStarts([v(128), v(160)], z(134)), [z(126), z(158)].map((t) => new Date(t).getTime()));
	assert.deepEqual(tafelStarts([v(170)], z(134)), [], 'erst 36 Minuten nach der Ankunft');
});

test('Safety Net: Halt entfällt laut Bahn, die Verbindung ist keine Alternative mehr', () => {
	const r = reise(false, 'flexpreis');
	const re7 = {...leg('RE 7', 't7', false, 'C', 150, 'E', 190), echtzeit: true};
	const tafel = [{nummer: '7', plan: z(150), zeit: z(150), zeitArt: 'PREVIEW', ausfall: true}];
	const s = [{halt: H('C'), zeit: z(30), verbindungen: tafelAufVerbindungen([{abschnitte: [re7]}], tafel)}];
	const l = berechne({reise: r, laeufe: laeufe(14), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.ok(!l.alternativen.some((o) => o.abschnitte[0].zug === 'RE 7'));
});

test('Safety Net: ein Zug, der nur dank Verspätung erreichbar ist, wird Alternative', () => {
	const r = reise(false, 'flexpreis');
	const ohne = [{halt: H('C'), zeit: z(30), verbindungen: [{abschnitte: [re6()]}, {abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}];
	const vorher = berechne({reise: r, laeufe: laeufe(14), suchen: ohne, bahn: {}, verlauf: [], jetzt});
	assert.ok(!vorher.alternativen.some((o) => o.abschnitte[0].zug === 'RE 6'), 'laut Fahrplan schon weg');
	const mit = [{...ohne[0], verbindungen: tafelAufVerbindungen(ohne[0].verbindungen, tafelRe6(140))}];
	const l = berechne({reise: r, laeufe: laeufe(14), suchen: mit, bahn: {}, verlauf: [], jetzt});
	const o = l.alternativen.find((x) => x.abschnitte[0].zug === 'RE 6');
	assert.ok(o, 'RE 6 ist wieder drin');
	assert.equal(o.dankVerspaetungMin, 12);
	assert.equal(o.ersterPufferMin ?? o.pufferMin, 6);
	assert.equal(o.abschnitte[0].quelleAb, 'bahn');
	// Die Alternative zu RE 4: Die Ankunft rechnet mit der Verspätung.
	assert.equal(o.ankunft, z(182));
	const re4 = l.alternativen.find((x) => x.abschnitte[0].zug === 'RE 4');
	assert.equal(re4.dankVerspaetungMin, null);
});

test('nächster Halt laut Bahn: Wert übernommen, danach von dort aus geschätzt', () => {
	const r = reise();
	const l = laufMitD();
	l.halte.splice(2, 0, {...halt('D2', 168), echtzeit: false});
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], l], {
		abfahrten: {1: {plan: z(135), zeit: z(161), ausfall: false}},
		zwischen: {1: {index: 1, eintrag: {plan: z(156), zeit: z(170), ausfall: false}}},
	});
	assert.equal(mit[1].halte[1].an, z(170));
	assert.equal(mit[1].halte[1].ab, z(172));
	assert.equal(mit[1].halte[1].quelle, 'bahn');
	// D2 hinter D: Verspätung von D (+14) weiter, da der Ausstieg nichts weiß.
	assert.equal(mit[1].halte[2].an, z(182));
	assert.equal(mit[1].halte[2].geschaetzt, true);
});

test('Herkunft der Zeiten: DB, Transitous, geschätzt, Fahrplan', () => {
	const r = reise();
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], laufMitD()], {abfahrten: {1: {plan: z(135), zeit: z(161), ausfall: false}}});
	const lage = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.deepEqual(lage.plan[1].halte.map((h) => h.quelle), ['db', 'geschaetzt', 'fahrplan']);
	assert.equal(lage.plan[1].quelle, 'db', 'kommt: zählt der Einstieg');
	assert.equal(lage.plan[0].halte[0].quelle, 'transitous');
});

test('Anschluss fällt aus: Plan reißt, frühestens die schnellste erlaubte', () => {
	const r = reise();
	const mitAusfall = bahnEinarbeiten(r.abschnitte, laeufe(0), {abfahrten: {1: {ausfall: true}}});
	const l = berechne({reise: r, laeufe: mitAusfall, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ankunft.geplatzt, true);
	assert.equal(l.ankunft.ampel, 'unwahrscheinlich');
	assert.equal(l.ankunft.weiterAmpel, 'sicher');
	assert.equal(l.ankunft.hinweis, 'Anschluss in Bahnhof C fällt aus, schnellste Alternative: RE 4');
	const ok = berechne({reise: r, laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(ok.ankunft.geplatzt, false);
});

// Der Fall ICE 885 → ICE 552 → RB48 (19.12.2026): Man sitzt noch im ersten Zug, der zweite kommt laut
// DB-Tafel so spät in Köln an, dass die RB48 weg ist. Hier: R 0 A → B, ICE 5 B → C, RB 8 C → D.
const reiseDrei = (zustand = {}) => ({
	abschnitte: [
		{zug: 'R 0', fern: false, aufTicket: true, tripId: 'r0', von: H('A'), nach: H('B'), planAb: z(0), planAn: z(60)},
		{zug: 'ICE 5', fern: true, aufTicket: true, tripId: 'i5', von: H('B'), nach: H('C'), planAb: z(80), planAn: z(200)},
		{zug: 'RB 8', fern: false, aufTicket: true, tripId: 'r8', von: H('C'), nach: H('D'), planAb: z(222), planAn: z(251)},
	],
	startHalt: H('A'), zielHalt: H('D'), ankunft: z(251),
	ticket: {art: 'sparpreis', ziel: null, planAn: z(251)}, zustand,
});
// ICE 5 ohne Echtzeit von Transitous, die Ankunft in C kommt aus der Tafel der Bahn (+26).
const laeufeDrei = ({quelle = 'bahn'} = {}) => [
	{halte: [halt('A', -2), halt('B', 60)], ausfall: false, echtzeit: true},
	{halte: [{...halt('B', 78), echtzeit: false}, quelle === 'bahn'
		? {...halt('C', 200, 26), echtzeit: true, quelle: 'bahn'}
		: {...halt('C', 200, 26), echtzeit: true}], ausfall: false, echtzeit: false},
	{halte: [halt('C', 220), halt('D', 251)], ausfall: false, echtzeit: true},
];
// Ab C: IC (Fernzug) 13 Minuten nach der Ankunft, an D +8; RB eine Stunde später, an D +60.
const sucheAbC = [{halt: H('C'), zeit: z(30), verbindungen: [
	{abschnitte: [leg('IC 60', 'ic60', true, 'C', 239, 'D', 259)]},
	{abschnitte: [leg('RB 8', 'r8b', false, 'C', 282, 'D', 311)]},
]}];
const jetztDrei = new Date(z(30)).getTime();

test('lautBahn nur mit beiden Enden von der Bahn', () => {
	const ohne = berechne({reise: reiseDrei(), laeufe: laeufeDrei(), suchen: sucheAbC, bahn: {}, verlauf: [], jetzt: jetztDrei});
	assert.equal(ohne.plan[1].umstieg.lautBahn, false);
	const laeufe = laeufeDrei();
	laeufe[2].halte[0] = {...laeufe[2].halte[0], quelle: 'bahn'};
	const mit = berechne({reise: reiseDrei(), laeufe, suchen: sucheAbC, bahn: {}, verlauf: [], jetzt: jetztDrei});
	assert.equal(mit.plan[1].umstieg.lautBahn, true);
});

test('Bruch an einem späteren Umstieg: von dort wird gesucht, und zwar zuerst', () => {
	const {orte} = planLage(reiseDrei(), laeufeDrei(), jetztDrei);
	assert.equal(orte[0].halt.name, 'Bahnhof C');
	assert.equal(orte[0].bruch, 1);
	assert.equal(orte[0].an, z(226));
});

test('Gefährdeter Umstieg vor dem Bruch: gesucht wird an beiden', () => {
	const l = laeufeDrei();
	l[0] = {...l[0], halte: [halt('A', -2), halt('B', 60, 18)]};
	const {orte} = planLage(reiseDrei(), l, jetztDrei);
	assert.deepEqual(orte.filter((o) => o.bruch != null).map((o) => [o.halt.name, o.bruch]), [['Bahnhof B', 0], ['Bahnhof C', 1]]);
});

test('Anschluss laut Bahn nicht erreichbar: Zugbindung prüfen, frühestens der IC, frei nach verpasstem Anschluss', () => {
	// Beide Enden des Umstiegs von der Bahn: kein Zusatz „(eigene Rechnung)“.
	const beideDb = laeufeDrei();
	beideDb[2].halte[0] = {...beideDb[2].halte[0], quelle: 'bahn'};
	const l = berechne({reise: reiseDrei(), laeufe: beideDb, suchen: sucheAbC, bahn: {}, verlauf: [], jetzt: jetztDrei});
	assert.equal(l.ticket.zustand, 'pruefen');
	assert.equal(l.ticket.bahnhof, 'Bahnhof C');
	assert.equal(l.ticket.grund, 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar. ' + PRUEFEN_TEXT);
	assert.equal(l.ankunft.geplatzt, true);
	assert.equal(l.ankunft.erwartet, z(259));
	assert.equal(l.ankunft.abweichungMin, 8);
	assert.equal(l.ankunft.fallsFrei, null);
	assert.deepEqual(l.ankunft.weiter.zuege, ['IC 60']);
	assert.equal(l.ankunft.weiter.nachVerpassenFrei, true);
	assert.equal(l.ankunft.hinweis, 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar, schnellste Alternative: IC 60');
	const ic = l.alternativen.find((o) => o.abschnitte[0].zug === 'IC 60');
	assert.equal(ic.erlaubt, false);
	assert.equal(ic.vermerk, 'frei, sobald der Anschluss verpasst ist');
	assert.equal(l.alternativen.find((o) => o.abschnitte[0].zug === 'RB 8').zusatzUmstiege, 0);
	// Die Prognose der Bahn für den Zug zum Ticketziel zählt nicht, den erreicht man nicht mehr.
	const mitBahn = berechne({reise: reiseDrei(), laeufe: laeufeDrei(), suchen: sucheAbC, bahn: {2: {plan: z(251), zeit: z(251)}}, verlauf: [], jetzt: jetztDrei});
	assert.equal(mitBahn.ticket.bahnVersp, null);
});

test('nach Bestätigung mit dem Schalter: aufgehoben, oben der IC', () => {
	const l = berechne({reise: reiseDrei({handschalter: true}), laeufe: laeufeDrei(), suchen: sucheAbC, bahn: {}, verlauf: [], jetzt: jetztDrei});
	assert.equal(l.ticket.zustand, 'aufgehoben');
	assert.equal(l.ankunft.erwartet, z(259));
	assert.equal(l.ankunft.abweichungMin, 8);
	assert.equal(l.ankunft.fallsFrei, null);
});

test('Bruch nur laut Transitous: eigene Rechnung, frühestens der IC nach verpasstem Anschluss', () => {
	const l = berechne({reise: reiseDrei(), laeufe: laeufeDrei({quelle: 'transitous'}), suchen: sucheAbC, bahn: {}, verlauf: [], jetzt: jetztDrei});
	assert.equal(l.ticket.zustand, 'pruefen');
	assert.match(l.ticket.grund, /nicht erreichbar \(eigene Rechnung\)\./);
	assert.equal(l.ankunft.erwartet, z(259));
	assert.equal(l.ankunft.fallsFrei, null);
	assert.equal(l.ankunft.weiter.nachVerpassenFrei, true);
});

test('noch keine Weiterfahrt: Ankunft offen statt Planzeit', () => {
	const l = berechne({reise: reiseDrei(), laeufe: laeufeDrei(), suchen: [], bahn: {}, verlauf: [], jetzt: jetztDrei});
	assert.equal(l.ankunft.erwartet, null);
	assert.equal(l.ankunft.offen, true);
	assert.equal(l.ankunft.abweichungMin, null);
	assert.equal(l.ticket.eigeneVersp, null);
	assert.equal(l.ankunft.hinweis, 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar, noch keine Weiterfahrt gefunden');
	assert.ok(l.hinweise.some((h) => h.startsWith('Das Ziel ist heute womöglich nicht mehr erreichbar')));
});

test('"die nehme ich" ab dem späteren Bruch-Bahnhof: Plan bis dorthin bleibt', () => {
	const r = reiseDrei();
	const l = berechne({reise: r, laeufe: laeufeDrei(), suchen: sucheAbC, bahn: {}, verlauf: [], jetzt: jetztDrei});
	const rb = l.alternativen.find((o) => o.abschnitte[0].zug === 'RB 8');
	const neu = uebernehmen(r, l, rb);
	assert.deepEqual(neu.map((a) => [a.zug, a.von.name, a.nach.name]), [['R 0', 'Bahnhof A', 'Bahnhof B'], ['ICE 5', 'Bahnhof B', 'Bahnhof C'], ['RB 8', 'Bahnhof C', 'Bahnhof D']]);
	assert.equal(neu[2].tripId, 'r8b');
});

test('gebuchte Verbindung: keine Abweichung, kein Vergleich', () => {
	const r = {...reise(), planUrsprung: reise().abschnitte};
	assert.equal(abweichungVomGebuchten(r.abschnitte, r.planUrsprung), -1);
	assert.equal(gebuchtLage(r, laeufe(0), [], jetzt), null);
});

test('gebuchte Verbindung nach „die nehme ich“ im Zug: zurück möglich bis zum Ausstieg', () => {
	const r0 = reise(true, 'flexpreis');
	const l = berechne({reise: r0, laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	const r = {...r0, abschnitte: uebernehmen(r0, l, ice), planUrsprung: r0.abschnitte};
	assert.equal(abweichungVomGebuchten(r.abschnitte, r.planUrsprung), 0);
	const neuLaeufe = [laeufe(0)[0], null];
	const vorher = berechne({reise: r, laeufe: neuLaeufe, suchen: [], bahn: {}, verlauf: [], jetzt});
	const g = gebuchtLage(r, laeufe(0), vorher.plan, jetzt);
	assert.equal(g.ab, 0);
	assert.equal(g.zuege[0].bis, 'Bahnhof B');
	assert.equal(g.zuege[1].imPlan, false);
	assert.equal(g.zurueck, true);
	assert.equal(g.ankunft, z(180));
	// Nach dem Ausstieg in B fährt der gebuchte Zug ohne einen weiter.
	const spaeter = new Date(z(65)).getTime();
	const danach = gebuchtLage(r, laeufe(0), berechne({reise: r, laeufe: neuLaeufe, suchen: [], bahn: {}, verlauf: [], jetzt: spaeter}).plan, spaeter);
	assert.equal(danach.zurueck, false);
	assert.equal(danach.grund, 'Du bist in Bahnhof B schon ausgestiegen.');
});

test('gebuchte Verbindung nach Wahl am Bruch-Bahnhof: zurück nur, wenn der Anschluss wieder klappt', () => {
	const r0 = reiseDrei();
	const l = berechne({reise: r0, laeufe: laeufeDrei(), suchen: sucheAbC, bahn: {}, verlauf: [], jetzt: jetztDrei});
	const rb = l.alternativen.find((o) => o.abschnitte[0].zug === 'RB 8');
	const r = {...r0, abschnitte: uebernehmen(r0, l, rb), planUrsprung: r0.abschnitte};
	const plan = berechne({reise: r, laeufe: laeufeDrei(), suchen: [], bahn: {}, verlauf: [], jetzt: jetztDrei}).plan;
	const g = gebuchtLage(r, laeufeDrei(), plan, jetztDrei);
	assert.equal(g.ab, 2);
	assert.deepEqual(g.zuege.map((p) => p.imPlan), [true, true, false]);
	assert.equal(g.zurueck, false);
	assert.equal(g.grund, 'Der Anschluss in Bahnhof C ist nicht zu schaffen.');
	assert.equal(g.fahrbar, false);
	// Der ICE holt auf: Die gebuchte RB 8 ist wieder erreichbar.
	const aufgeholt = laeufeDrei();
	aufgeholt[1].halte[1] = {...halt('C', 200, 5), echtzeit: true, quelle: 'bahn'};
	assert.equal(gebuchtLage(r, aufgeholt, plan, jetztDrei).zurueck, true);
	assert.equal(gebuchtLage(r, aufgeholt, plan, jetztDrei).fahrbar, true);
	// Nur gefährdet (Puffer 2): Der Plan reißt nicht, zurück geht noch.
	const knapp = laeufeDrei();
	knapp[1].halte[1] = {...halt('C', 200, 20), echtzeit: true, quelle: 'bahn'};
	const g2 = gebuchtLage(r, knapp, plan, jetztDrei);
	assert.equal(g2.zuege[1].umstieg.stufe, 'gefaehrdet');
	assert.equal(g2.fahrbar, true);
	assert.equal(g2.zurueck, true);
});

test('Halt fehlt an einem Zwischenhalt (geteilt aus dem Ausstieg des Plans): Halt entfällt', () => {
	const r = reise();
	const l = laufMitD();
	const mit = bahnEinarbeiten(r.abschnitte, [laeufe(0)[0], l], {zwischen: {1: [{index: 1, eintrag: {fehlt: true}}]}});
	assert.equal(mit[1].halte[1].ausfall, true);
});

// ICE 552 am 19.12.2026 als zweiter Zug der Reise: Der Umstieg hinein klappt, nur das Ziel fehlt.
test('Halt fehlt beim späteren, letzten Zug: Umstieg hält, Plan reißt am Ziel, gesucht wird ab dem Halt davor', () => {
	const r = reise(false);
	r.abschnitte[1] = {...r.abschnitte[1], aufTicket: true};
	const l2 = [laeufe(0)[0], {halte: [halt('C', 133), halt('D', 160), halt('E', 180)], ausfall: false, echtzeit: true}];
	const mit = bahnEinarbeiten(r.abschnitte, l2, {ankuenfte: {1: {fehlt: true}}});
	const {orte} = planLage(r, mit, jetzt);
	assert.equal(orte.find((o) => o.bruch != null)?.halt.name, 'Bahnhof D');
	const l = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.notEqual(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
	assert.equal(l.plan[1].ersatz.name, 'Bahnhof D');
	assert.equal(l.ankunft.geplatzt, true);
	assert.match(l.ankunft.hinweis, /RE 2 hält laut Bahn nicht in Bahnhof E/);
	assert.equal(l.ticket.zustand, 'pruefen');
});

test('gebuchte Verbindung: hält ein gebuchter Zug laut Bahn nicht am Ausstieg, nennt der Grund das', () => {
	const r0 = reise(true, 'flexpreis');
	const l = berechne({reise: r0, laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	const r = {...r0, abschnitte: uebernehmen(r0, l, ice), planUrsprung: r0.abschnitte};
	const plan = berechne({reise: r, laeufe: [laeufe(0)[0], null], suchen: [], bahn: {}, verlauf: [], jetzt}).plan;
	const gebucht = bahnEinarbeiten(r0.abschnitte, laeufe(0), {ankuenfte: {1: {fehlt: true}}});
	const g = gebuchtLage(r, gebucht, plan, jetzt);
	assert.equal(g.zurueck, false);
	assert.equal(g.grund, 'RE 2 hält laut Bahn nicht in Bahnhof E.');
});

// 19.12.2026, 23:37: ICE 552 hält nicht in Bonn; um die Planzeit in Bonn galt er als angekommen, die Reise als beendet.
test('Ausstieg entfällt: Nach dessen Planzeit gilt der Zug nicht als angekommen, der Plan bleibt geplatzt', () => {
	const r = reise(false);
	const spaet = new Date(z(125)).getTime();
	for (const eintrag of [{fehlt: true}, {ausfall: true}]) {
		const mit = bahnEinarbeiten(r.abschnitte, laeufe(0), {ankuenfte: {0: eintrag}});
		const l = berechne({reise: r, laeufe: mit, suchen: suchen(), bahn: {}, verlauf: [], jetzt: spaet});
		assert.notEqual(l.plan[0].status, 'fertig', JSON.stringify(eintrag));
		assert.equal(l.aktuell, 0);
		assert.equal(l.beendet, false);
		assert.equal(l.ankunft.geplatzt, true);
	}
});

test('Alternativen: liegt keine erlaubte innerhalb einer Stunde, bleibt die Liste leer, weitere hat sie', () => {
	const r = reise(true, 'flexpreis');
	const weit = [{halt: H('B'), zeit: z(30), verbindungen: [
		{abschnitte: [leg('RE 7', 't7', false, 'B', 75, 'E', 290)]},
		{abschnitte: [leg('RE 8', 't8', false, 'B', 95, 'E', 320)]},
	]}];
	const l = berechne({reise: r, laeufe: laeufe(0), suchen: weit, bahn: {}, verlauf: [], jetzt});
	assert.deepEqual(l.alternativen, []);
	assert.deepEqual(l.weitere.map((o) => o.abschnitte[0].zug), ['RE 7', 'RE 8']);
});

test('Plan hält: spätere erlaubte Alternativen sind versteckt', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.ok(!l.alternativen.some((o) => o.abschnitte[0].zug === 'RE 4'));
	assert.ok(l.weitere.some((o) => o.abschnitte[0].zug === 'RE 4'));
	assert.ok(l.alternativen.some((o) => o.abschnitte[0].zug === 'ICE 9'));
});

test('Plan hält: erlaubte ab 5 Minuten früher erscheinen', () => {
	const l = berechne({reise: reise(true, 'flexpreis'), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	assert.equal(ice.erlaubt, true);
	const s = suchen();
	s[0].verbindungen = [{abschnitte: [leg('ICE 9', 't9', true, 'B', 75, 'E', 176)]}];
	const knapp = berechne({reise: reise(true, 'flexpreis'), laeufe: laeufe(0), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.ok(!knapp.alternativen.some((o) => o.abschnitte[0].zug === 'ICE 9'));
	assert.ok(knapp.weitere.some((o) => o.abschnitte[0].zug === 'ICE 9'));
});

test('In Gefahr: ohne Zeitgrenze', () => {
	const s = suchen();
	s[1].verbindungen.push({abschnitte: [leg('RE 5', 't5', false, 'C', 225, 'E', 270)]});
	const l = berechne({reise: reise(), laeufe: laeufe(12), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.equal(l.inGefahr, true);
	const zuege = l.alternativen.map((o) => o.abschnitte[0].zug);
	assert.ok(zuege.includes('RE 4') && zuege.includes('RE 5'), zuege.join());
});

test('Rote Alternativen ans Ende', () => {
	const s = suchen();
	s[1].verbindungen = [
		{abschnitte: [leg('RE 2', 't2', false, 'C', 135, 'E', 180)]},
		{abschnitte: [leg('RE 4', 't4', false, 'C', 134, 'E', 190)]},
		{abschnitte: [leg('RE 5', 't5', false, 'C', 144, 'E', 195)]},
	];
	const l = berechne({reise: reise(), laeufe: laeufe(12), suchen: s, bahn: {}, verlauf: [], jetzt});
	const zuege = l.alternativen.map((o) => o.abschnitte[0].zug).filter((x) => x === 'RE 4' || x === 'RE 5');
	assert.deepEqual(zuege, ['RE 5', 'RE 4']);
});

test('versatzMin und stufe je Alternative', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(14), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	const re4 = l.alternativen.find((o) => o.abschnitte[0].zug === 'RE 4');
	assert.equal(re4.versatzMin, 30);
	assert.equal(re4.stufe, stufe(re4.pufferMin));
});

test('Weiterfahrt bleibt in der Liste: erlaubt und rot, trotz drei späteren sicheren', () => {
	const s = suchen();
	s[1].verbindungen = [
		{abschnitte: [leg('RE 2', 't2', false, 'C', 135, 'E', 180)]},
		{abschnitte: [leg('RE 3', 't3', false, 'C', 140, 'D', 150), leg('RE 4', 't4', false, 'D', 152, 'E', 175)]},
		{abschnitte: [leg('RE 5', 't5', false, 'C', 145, 'E', 190)]},
		{abschnitte: [leg('RE 6', 't6', false, 'C', 150, 'E', 195)]},
		{abschnitte: [leg('RE 8', 't8', false, 'C', 155, 'E', 200)]},
	];
	const l = berechne({reise: reise(), laeufe: laeufe(12), suchen: s, bahn: {}, verlauf: [], jetzt});
	assert.equal(l.inGefahr, true);
	const id = l.ankunft.planB?.optionId;
	assert.ok(id, 'planB vorhanden');
	assert.equal(l.ankunft.planB.stufe, 'gefaehrdet');
	assert.ok(l.alternativen.some((o) => o.id === id));
	assert.ok(l.alternativen.length <= 5);
});

test('Weiterfahrt nach verpasstem Anschluss bleibt trotz zwei schnellerer gesperrter', () => {
	const s = suchen();
	s[0].verbindungen.push({abschnitte: [leg('ICE 8', 't8', true, 'B', 80, 'E', 155)]});
	s[1].verbindungen.push({abschnitte: [leg('IC 7', 't7', true, 'C', 150, 'E', 170)]});
	const l = berechne({reise: reise(false), laeufe: laeufe(16), suchen: s, bahn: {}, verlauf: [], jetzt});
	const id = l.ankunft.weiter?.optionId;
	assert.ok(id);
	const ic = l.alternativen.find((o) => o.id === id);
	assert.ok(ic && ic.erlaubt === false);
	assert.ok(l.alternativen.length <= 5);
});

test('Antwort ja schlägt verpasste Daten', () => {
	const spaet = new Date(z(140)).getTime();
	const s = [{halt: H('C'), zeit: z(139), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}];
	const r = reise();
	r.zustand = {antworten: {[frageSchluessel('RE 2', z(135))]: 'ja'}};
	const l = berechne({reise: r, laeufe: laeufe(25), suchen: s, bahn: {}, verlauf: [], jetzt: spaet});
	assert.equal(l.verpasst, null);
	assert.equal(l.ankunft.geplatzt, false);
	assert.notEqual(l.ticket.zustand, 'aufgehoben');
	assert.equal(l.plan[0].umstieg.bestaetigt, true);
});

test('Antwort nein macht verpasst', () => {
	const r = reise(false);
	r.zustand = {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}};
	const l = berechne({reise: r, laeufe: laeufe(12), suchen: suchen(), bahn: {}, verlauf: [], jetzt: new Date(z(136)).getTime()});
	assert.equal(l.verpasst.bahnhof, 'Bahnhof C');
	assert.equal(l.ticket.zustand, 'aufgehoben');
});

// Nach „Nein“ steht man in Bahnhof C (ICE 1 dort um 132). RE 4 fährt um 165 (an 210), RE 6 um 175 (an 220).
test('am Bahnhof nach verpasstem Anschluss: RE 4 bleibt die Weiterfahrt bis zur Abfahrt, auch kurz davor', () => {
	const re6 = () => suchen().map((s) => s.halt.name !== 'Bahnhof C' ? s
		: {...s, verbindungen: [...s.verbindungen, {abschnitte: [leg('RE 6', 't6', false, 'C', 175, 'E', 220)]}]});
	const zustand = {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}};
	for (const suche of [suchen, re6]) {
		for (const m of [162, 163, 164, 165, 150]) {
			const l = berechne({reise: {...reise(false), zustand}, laeufe: laeufe(12), suchen: suche(), bahn: {}, verlauf: [], jetzt: new Date(z(m)).getTime()});
			assert.equal(l.ankunft.weiter?.erster.zug, 'RE 4', `Minute ${m}`);
			assert.equal(empfehlung(l).text, `RE 2 ist weg. Nimm RE 4 um ${uhr(z(165))} ab Bahnhof C.`, `Minute ${m}`);
			// Wer schon am Bahnhof steht, steigt nicht um: RE 4 ist nicht „gefährdet“, weil er in wenigen Minuten fährt.
			// Der Puffer zählt ab der eigenen Ankunft dort (132).
			const o = l.alternativen.find((x) => x.abschnitte[0].zug === 'RE 4');
			assert.equal(o.pufferMin, 33, `Minute ${m}`);
			assert.equal(o.stufe, 'sicher', `Minute ${m}`);
			assert.equal(l.ankunft.weiter.stufe, 'sicher', `Minute ${m}`);
			assert.equal(l.alternativen[0], o, `Minute ${m}`);
		}
		// Abgefahren: nicht mehr die Weiterfahrt.
		const weg = berechne({reise: {...reise(false), zustand}, laeufe: laeufe(12), suchen: suche(), bahn: {}, verlauf: [], jetzt: new Date(z(166)).getTime()});
		assert.notEqual(weg.ankunft.weiter?.erster.zug, 'RE 4');
		assert.ok(!weg.alternativen.some((x) => x.abschnitte[0].zug === 'RE 4'));
	}
});

test('gerade angekommen: ein Zug, der zwei Minuten nach der eigenen Ankunft fährt, ist keine Weiterfahrt', () => {
	// ICE 1 kommt um 140 in C an (RE 2 ist um 135 weg). RE 3 fährt um 142: Umstieg in zwei Minuten, gefährdet.
	const s = suchen().map((x) => x.halt.name !== 'Bahnhof C' ? x
		: {...x, verbindungen: [{abschnitte: [leg('RE 3', 't3', false, 'C', 142, 'E', 190)]}, ...x.verbindungen]});
	const l = berechne({reise: reise(false), laeufe: laeufe(20), suchen: s, bahn: {}, verlauf: [], jetzt: new Date(z(140)).getTime()});
	assert.ok(l.verpasst);
	assert.equal(l.ankunft.weiter.erster.zug, 'RE 4');
	const re3 = [...l.alternativen, ...l.weitere].find((x) => x.abschnitte[0].zug === 'RE 3');
	assert.equal(re3.stufe, 'gefaehrdet');
});

test('Ticketziel erreicht', () => {
	const erreicht = (r, j) => berechne({reise: r, laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt: j}).ticket.zielErreicht;
	const nach = Date.parse(z(125));
	assert.equal(erreicht(reise(), nach), true);
	assert.equal(erreicht(reise(), jetzt), false);
	assert.equal(erreicht(reise(false), nach), false);
});

test('Ticketziel erreicht: liegt es nicht im Plan, zählt, ob man dahinter ist', () => {
	const r = reise();
	r.ticket.ziel = H('X');
	const erreicht = (x) => berechne({reise: x, laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt}).ticket.zielErreicht;
	// ICE 1 ist noch auf dem Ticket: nicht dahinter.
	assert.equal(erreicht(r), false);
	r.abschnitte[0].aufTicket = false;
	assert.equal(erreicht(r), true);
});

// A → B → C (Ticketziel) → E. halt() setzt die Abfahrt 2 Minuten nach die Ankunft.
const reiseVorTicketziel = () => ({
	abschnitte: [
		{zug: 'R 0', fern: false, aufTicket: true, tripId: 'r0', von: H('A'), nach: H('B'), planAb: z(2), planAn: z(60)},
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('B'), nach: H('C'), planAb: z(70), planAn: z(120)},
		{zug: 'RE 2', fern: false, aufTicket: false, tripId: 't2', von: H('C'), nach: H('E'), planAb: z(135), planAn: z(180)},
	],
	startHalt: H('A'), zielHalt: H('E'), ankunft: z(180),
	ticket: {art: 'sparpreis', ziel: H('C'), planAn: z(120)}, zustand: {},
});
const laeufeVorTicketziel = (versp, ausfall = false) => [
	{halte: [halt('A', 0), halt('B', 60, versp)], ausfall, echtzeit: true},
	{halte: [halt('B', 68), halt('C', 120)], ausfall: false, echtzeit: true},
	{halte: [halt('C', 133), halt('E', 180)], ausfall: false, echtzeit: true},
];
const lageBei = (r, l, min) => berechne({reise: r, laeufe: l, suchen: [], bahn: {}, verlauf: [], jetzt: Date.parse(z(min))});

test('Ticketziel nicht erreicht: Anschluss davor verpasst, auch wenn der verpasste Zug dort angekommen ist', () => {
	for (const min of [100, 125, 150, 200]) {
		const l = lageBei(reiseVorTicketziel(), laeufeVorTicketziel(30), min);
		assert.ok(l.verpasst, `${min}`);
		assert.equal(l.ticket.zustand, 'aufgehoben', `${min}`);
		assert.equal(l.ticket.zielErreicht, false, `${min}`);
	}
});

test('Ticketziel nicht erreicht: ein früherer Zug fällt aus', () => {
	for (const min of [30, 125, 200]) assert.equal(lageBei(reiseVorTicketziel(), laeufeVorTicketziel(0, true), min).ticket.zielErreicht, false, `${min}`);
});

test('Ticketziel nicht erreicht: bei getrennten Fahrscheinen den ersten Ticketzug verpasst', () => {
	const r = reiseVorTicketziel();
	r.abschnitte[0] = {...r.abschnitte[0], aufTicket: false, angehaengt: true};
	r.ticket.start = H('B');
	for (const min of [125, 200]) {
		const l = lageBei(r, laeufeVorTicketziel(30), min);
		assert.equal(l.ticket.ungeschuetzt, true, `${min}`);
		assert.equal(l.ticket.zielErreicht, false, `${min}`);
	}
});

test('Ticketziel erreicht: ein Anschluss danach verpasst ändert daran nichts', () => {
	const laeufeSpaet = laeufeVorTicketziel(0);
	laeufeSpaet[1] = {halte: [halt('B', 68), halt('C', 120, 30)], ausfall: false, echtzeit: true};
	const l = lageBei(reiseVorTicketziel(), laeufeSpaet, 160);
	assert.ok(l.verpasst);
	assert.equal(l.ticket.zielErreicht, true);
});

test('Option am Bahnhof, an dem man steht, trägt seit', () => {
	const s = [{halt: H('C'), zeit: z(139), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}];
	const l = berechne({reise: reise(), laeufe: laeufe(25), suchen: s, bahn: {}, verlauf: [], jetzt: Date.parse(z(150))});
	const re4 = [...l.alternativen, ...l.weitere].find((o) => o.abschnitte[0].zug === 'RE 4');
	assert.equal(re4.seit, z(145));
	const frueh = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	const alle = [...frueh.alternativen, ...frueh.weitere];
	assert.ok(alle.length);
	for (const o of alle) assert.equal(o.seit, null);
});

test('Halte tragen ihre Ankunft', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].halte[1].an, z(60));
	assert.equal(l.plan[0].halte[1].zeit, z(62));
});

// „Ich bin woanders“: Der erste Abschnitt nach der Korrektur beginnt woanders, als der Zug davor ankam.
// Dorthin gibt es keinen Umstieg. Ohne Markierung rechnet dieselbe Folge wie bisher.
test('Korrektur: kein Umstieg zum neuen Startbahnhof, keine Gefahr, kein verpasst', () => {
	const r = (ab, korrektur) => ({...reise(), abschnitte: [reise().abschnitte[0],
		{zug: 'RE 7', fern: false, aufTicket: false, gewaehlt: true, tripId: 't7', von: H('D'), nach: H('E'), planAb: z(ab), planAn: z(175), ...(korrektur == null ? {} : {korrektur})}]});
	const l7 = (ab) => [laeufe(0)[0], {halte: [halt('D', ab - 2), halt('E', 175)], ausfall: false, echtzeit: true}];
	const rechne = (ab, korrektur, minute) => berechne({reise: r(ab, korrektur), laeufe: l7(ab), suchen: [], bahn: {}, verlauf: [], jetzt: new Date(z(minute)).getTime()});

	// RE 7 fuhr in D ab, bevor der ICE in C ankam: ohne Markierung verpasst.
	const ohne = rechne(118, undefined, 125);
	assert.deepEqual(ohne.verpasst, {bahnhof: 'Bahnhof C'});
	assert.equal(ohne.ankunft.geplatzt, true);
	const mit = rechne(118, true, 125);
	assert.equal(mit.plan[0].umstieg, null);
	assert.equal(mit.verpasst, null);
	assert.equal(mit.ankunft.geplatzt, false);
	assert.equal(mit.inGefahr, false);
	assert.equal(mit.aktuell, 1);
	assert.equal(mit.plan[1].status, 'läuft');
	assert.equal(mit.ankunft.erwartet, z(175));

	// Zwei Minuten nach der Ankunft in C: ohne Markierung gefährdet.
	const knapp = rechne(122, undefined, 60);
	assert.equal(knapp.plan[0].umstieg.stufe, 'gefaehrdet');
	assert.equal(knapp.inGefahr, true);
	const knappMit = rechne(122, true, 60);
	assert.equal(knappMit.plan[0].umstieg, null);
	assert.equal(knappMit.inGefahr, false);
	assert.equal(knappMit.ankunft.ampel, 'sicher');
	assert.equal(knappMit.frage, null);
	assert.deepEqual(planLage(r(122, true), l7(122), new Date(z(60)).getTime()).orte.filter((o) => o.bruch != null), []);

	// korrektur: false rechnet wie ohne Feld.
	assert.deepEqual(rechne(118, false, 125), ohne);
	assert.deepEqual(rechne(122, false, 60), knapp);
});

// Laufweg einer Alternative: Halte aus der Verbindungssuche, jede Zeit mit ihrer Quelle.
const hs = (k, an, ab, extra = {}) => ({...H(k), planAn: an == null ? null : z(an), an: an == null ? null : z(an), planAb: ab == null ? null : z(ab), ab: ab == null ? null : z(ab), gleis: '3', ausfall: false, ...extra});
const re6Halte = (echtzeit) => ({...re6(), echtzeit, halte: [hs('C', null, 128), hs('D', 150, 151, {echtzeit: false}), hs('E', 170, null)]});

test('tafelAufVerbindungen: Halte ohne Echtzeit um die Verspätung der Bahn verschoben und geschätzt, mit Echtzeit nur die Abfahrt', () => {
	const [v] = tafelAufVerbindungen([{abschnitte: [re6Halte(false)]}], tafelRe6(140));
	const [c, d, e] = v.abschnitte[0].halte;
	assert.deepEqual([c.ab, c.quelle], [z(140), 'bahn']);
	assert.deepEqual([d.an, d.ab, d.geschaetzt], [z(162), z(163), true]);
	assert.deepEqual([e.an, e.geschaetzt], [z(182), true]);
	assert.equal(v.abschnitte[0].quelleAn, 'geschaetzt');
	const [w] = tafelAufVerbindungen([{abschnitte: [re6Halte(true)]}], tafelRe6(140));
	assert.deepEqual(w.abschnitte[0].halte.map((h) => h.ab ?? h.an), [z(140), z(151), z(170)]);
	assert.equal(w.abschnitte[0].halte[1].geschaetzt, undefined);
	assert.equal(w.abschnitte[0].quelleAn, undefined);
});

test('Alternative: Quelle an jeder Zeit und Laufweg mit Halten; alte Suche ohne Halte bleibt ohne Laufweg', () => {
	const ice9 = {...leg('ICE 9', 't9', true, 'B', 75, 'E', 150), echtzeit: true, richtung: 'Bahnhof Z',
		halte: [hs('B', null, 75), hs('D', 110, 112, {echtzeit: false}), hs('X', 120, 121, {ausfall: true}), hs('E', 150, null)]};
	const s = [{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [ice9]}]}, suchen()[1]];
	const l = berechne({reise: reise(), laeufe: laeufe(0), suchen: s, bahn: {}, verlauf: [], jetzt});
	const a = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9').abschnitte[0];
	assert.deepEqual(a.quelle, {ab: 'transitous', an: 'transitous'});
	assert.equal(a.echtzeit, true);
	assert.equal(a.richtung, 'Bahnhof Z');
	assert.deepEqual([a.verspAb, a.verspAn], [0, 0]);
	assert.deepEqual(a.halte.map((h) => [h.name, h.plan, h.quelle]), [
		['Bahnhof B', z(75), 'transitous'], ['Bahnhof D', z(112), 'fahrplan'], ['Bahnhof X', z(121), 'transitous'], ['Bahnhof E', z(150), 'transitous']]);
	assert.equal(a.halte[2].ausfall, true);
	assert.equal(a.halte[0].gleis, '3');
	// Alte Suche (fixtures): keine Halte, Quelle aus der Kennung des Abschnitts.
	const re4 = berechne({reise: reise(), laeufe: laeufe(0), suchen: suchen(), bahn: {}, verlauf: [], jetzt})
		.weitere.concat(l.alternativen).find((o) => o.abschnitte[0].zug === 'RE 4')?.abschnitte[0];
	assert.ok(re4, 'RE 4 als Option');
	assert.deepEqual(re4.halte, []);
	assert.deepEqual(re4.quelle, {ab: 'fahrplan', an: 'fahrplan'});
	assert.equal(re4.echtzeit, false);
});

test('Alternative im Safety Net: Abfahrt laut Bahn, ohne Echtzeit Ankunft und Halte geschätzt', () => {
	const r = reise(false, 'flexpreis');
	const s = [{halt: H('C'), zeit: z(30), verbindungen: tafelAufVerbindungen([{abschnitte: [re6Halte(false)]}], tafelRe6(140))}];
	const l = berechne({reise: r, laeufe: laeufe(14), suchen: s, bahn: {}, verlauf: [], jetzt});
	const a = [...l.alternativen, ...l.weitere].find((o) => o.abschnitte[0].zug === 'RE 6').abschnitte[0];
	assert.deepEqual(a.quelle, {ab: 'db', an: 'geschaetzt'});
	assert.equal(a.quelleAb, 'bahn');
	assert.equal(a.echtzeit, true);
	assert.deepEqual(a.halte.map((h) => h.quelle), ['db', 'geschaetzt', 'geschaetzt']);
	assert.deepEqual([a.verspAb, a.verspAn], [12, 12]);
});

test('Alternative: Echtzeit zählt wie im Plan am Einstieg; ein gewählter Zug nimmt keinen Laufweg in die Reise mit', () => {
	const ice9 = {...leg('ICE 9', 't9', true, 'B', 75, 'E', 150), echtzeit: true,
		halte: [hs('B', null, 75, {echtzeit: false}), hs('D', 110, 112), hs('E', 150, null)]};
	const s = [{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [ice9]}]}, suchen()[1]];
	const l = berechne({reise: reise(true, 'flexpreis'), laeufe: laeufe(0), suchen: s, bahn: {}, verlauf: [], jetzt});
	const o = [...l.alternativen, ...l.weitere].find((x) => x.abschnitte[0].zug === 'ICE 9');
	assert.deepEqual(o.abschnitte[0].quelle, {ab: 'fahrplan', an: 'transitous'});
	assert.equal(o.abschnitte[0].echtzeit, false);
	const neu = uebernehmen(reise(true, 'flexpreis'), l, o);
	assert.ok(neu.some((a) => a.zug === 'ICE 9'));
	assert.ok(neu.every((a) => !('halte' in a) && !('quelle' in a) && !('richtung' in a)));
});

test('Umstieg: Um Sekunden verpasst sind 0 min auf der Uhr, aber nicht zu schaffen', () => {
	const sek = (iso, s) => new Date(Date.parse(iso) + s * 1000).toISOString();
	const u = (an, ab) => umstiegLage({nach: {name: 'Stuttgart Hbf'}, an}, {ab}, 0, 0);
	assert.deepEqual([u(sek(z(10), 40), z(10))].map((x) => [x.pufferMin, x.stufe]), [[0, 'nicht_erreichbar']]);
	assert.deepEqual([u(sek(z(10), 10), z(10))].map((x) => [x.pufferMin, x.stufe]), [[0, 'gefaehrdet']]);
	assert.deepEqual([u(z(10), z(14))].map((x) => [x.pufferMin, x.stufe]), [[4, 'knapp']]);
});

test('Dieselbe Linie zweimal: Die Prognose der Bahn für die erste Fahrt gilt nicht für die zweite', () => {
	const s1 = (tripId, von, nach, ab, an) => ({zug: 'S 1', fern: false, aufTicket: true, tripId, von: H(von), nach: H(nach), planAb: z(ab), planAn: z(an)});
	const abschnitte = [s1('x1', 'A', 'C', 0, 60), {...s1('x2', 'C', 'D', 75, 120), zug: 'ICE 5', fern: true}, s1('x3', 'D', 'E', 130, 160)];
	const r = {abschnitte, startHalt: H('A'), zielHalt: H('E'), ankunft: z(160), ticket: {art: 'sparpreis', ziel: null, planAn: z(160)}, zustand: {}};
	const l = abschnitte.map((a) => ({ausfall: false, echtzeit: true, halte: [{...a.von, planAb: a.planAb, ab: a.planAb, ausfall: false}, {...a.nach, planAn: a.planAn, an: a.planAn, ausfall: false}]}));
	const ticket = (bahn) => berechne({reise: r, laeufe: l, suchen: [], bahn, verlauf: [], jetzt}).ticket;
	assert.equal(ticket({0: {plan: z(60), zeit: z(85)}}).zustand, 'gilt');
	assert.equal(ticket({2: {plan: z(160), zeit: z(185)}}).zustand, 'aufgehoben');
});
