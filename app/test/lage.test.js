import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, uebernehmen, ampel, sichtbareLage, nachAusstieg, bahnEinarbeiten, naechsterHalt} from '../lib/lage.js';

// Ein kleiner erfundener Fahrplan. Zeiten als Minuten nach 12:00 UTC.
const z = (min) => new Date(Date.UTC(2027, 1, 3, 12, 0) + min * 60000).toISOString();
const H = (k) => ({id: `x_de:01:${k}`, name: `Bahnhof ${k}`});
const halt = (k, plan, versp = 0) => ({...H(k), planAn: z(plan), an: z(plan + versp), planAb: z(plan + 2), ab: z(plan + 2 + versp), gleis: null, ausfall: false});

// Reise A → C mit Fernzug, Umstieg in C (plan an 120), weiter mit Regionalzug C → E (ab 135, an 180).
const reise = (ticketBisC = true, art = 'sparpreis') => ({
	abschnitte: [
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('C'), planAb: z(2), planAn: z(120)},
		{zug: 'RE 2', fern: false, aufTicket: false, tripId: 't2', von: H('C'), nach: H('E'), planAb: z(135), planAn: z(180)},
	],
	startHalt: H('A'), zielHalt: H('E'), ankunft: z(180),
	ticket: {art, ziel: ticketBisC ? H('C') : null, planAn: z(120)}, zustand: {},
});
const laeufe = (versp, anschlussVersp = 0) => [
	{halte: [halt('A', 0, 0), halt('B', 60, versp), halt('C', 120, versp)], ausfall: false, echtzeit: true},
	{halte: [halt('C', 133, anschlussVersp), halt('E', 180, anschlussVersp)], ausfall: false, echtzeit: true},
];
const leg = (zug, tripId, fern, von, ab, nach, an) => ({zug, tripId, fern, von: H(von).name, vonId: H(von).id, nach: H(nach).name, nachId: H(nach).id, planAb: z(ab), ab: z(ab), planAn: z(an), an: z(an), ausfall: false});
// Suchen ab B und ab C: der geplante Regionalzug, ein späterer, und ab B ein schnellerer Fernzug.
const suchen = (anC) => [
	{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('ICE 9', 't9', true, 'B', 75, 'E', 150)]}]},
	{halt: H('C'), zeit: z(30), verbindungen: [
		{abschnitte: [leg('RE 2', 't2', false, 'C', 135, 'E', 180)]},
		{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]},
	]},
];
const jetzt = new Date(z(30)).getTime();

test('Ampel aus dem Puffer', () => {
	assert.deepEqual([12, 10, 9, 4, 3, null].map(ampel), ['sicher', 'sicher', 'knapp', 'knapp', 'unwahrscheinlich', 'unbekannt']);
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

test('Verspätung 14: Anschluss unwahrscheinlich, Ankunft mit nächster Weiterfahrt, Ticket bis C gilt weiter', () => {
	const l = berechne({reise: reise(), laeufe: laeufe(14), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].umstieg.pufferMin, 1);
	assert.equal(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
	assert.equal(l.ankunft.erwartet, z(210));
	assert.equal(l.ankunft.abweichungMin, 30);
	assert.match(l.ankunft.hinweis, /RE 4/);
	// Das Ticket endet in C, dort sind es nur 14 Minuten.
	assert.equal(l.ticket.eigeneVersp, 14);
	assert.equal(l.ticket.zustand, 'gilt');
});

test('Ticket bis zum Ziel: geplatzter Anschluss zählt, laut eigener Rechnung aufgehoben', () => {
	const l = berechne({reise: reise(false), laeufe: laeufe(14), suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ticket.eigeneVersp, 30);
	assert.equal(l.ticket.zustand, 'eigene');
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	assert.equal(ice.erlaubt, true);
	assert.match(ice.vermerk, /eigener Rechnung/);
});

test('Prognose der Bahn ab 20 Minuten, Handschalter und Flexpreis geben Fernzüge frei', () => {
	const bahn = {'ICE 1': {plan: z(120), zeit: z(141), ausfall: false}};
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

// Zubringer mit eigenem Fahrschein: S 3 Z → A angehängt (ab 0, an 20), dann ICE 1 A → C (ab 25, an 120).
const reiseZubringer = (zustand = {}) => ({
	abschnitte: [
		{zug: 'S 3', fern: false, aufTicket: false, angehaengt: true, tripId: 's3', von: H('Z'), nach: H('A'), planAb: z(0), planAn: z(20)},
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('C'), planAb: z(25), planAn: z(120)},
	],
	startHalt: H('Z'), zielHalt: H('C'), ankunft: z(120),
	ticket: {art: 'sparpreis', start: H('A'), ziel: null, planAn: z(120)}, zustand,
});
const laeufeZubringer = (versp, ausfall = false) => [
	{halte: [halt('Z', -2, versp), halt('A', 20, versp)], ausfall, echtzeit: true},
	{halte: [halt('A', 23), halt('C', 120)], ausfall: false, echtzeit: true},
];
const HINWEIS_GETRENNT = 'Der Anschluss an ICE 1 ist nicht durch das Ticket geschützt: getrennte Fahrscheine.';
// Ab A die nächste Weiterfahrt, 40 Minuten später am Ziel.
const sucheAbA = [{halt: H('A'), zeit: z(26), verbindungen: [{abschnitte: [leg('ICE 5', 't5', true, 'A', 40, 'C', 160)]}]}];

test('verpasster Anschluss vom angehängten Zug: Zugbindung gilt', () => {
	const l = berechne({reise: reiseZubringer(), laeufe: laeufeZubringer(10), suchen: sucheAbA, bahn: {}, verlauf: [], jetzt: new Date(z(28)).getTime()});
	assert.deepEqual(l.verpasst, {bahnhof: 'Bahnhof A'});
	assert.equal(l.ankunft.erwartet, z(160));
	assert.equal(l.ticket.zustand, 'gilt');
	assert.ok(l.hinweise.includes(HINWEIS_GETRENNT));
	assert.equal(l.plan[0].angehaengt, true);
	assert.equal(l.plan[1].angehaengt, false);
});

test('eigene Rechnung zählt die Verspätung des Zubringers nicht', () => {
	const l = berechne({reise: reiseZubringer(), laeufe: laeufeZubringer(10), suchen: sucheAbA, bahn: {}, verlauf: [], jetzt: new Date(z(28)).getTime()});
	assert.equal(l.ankunft.abweichungMin, 40);
	assert.equal(l.ticket.eigeneVersp, 0);
	assert.equal(l.ticket.zustand, 'gilt');
});

test('angehängter Zug fällt aus: Zugbindung gilt', () => {
	const sucheAbZ = [{halt: H('Z'), zeit: z(-12), verbindungen: [{abschnitte: [
		leg('RB 6', 't6', false, 'Z', 10, 'A', 35), leg('ICE 5', 't5', true, 'A', 40, 'C', 160),
	]}]}];
	const l = berechne({reise: reiseZubringer(), laeufe: laeufeZubringer(0, true), suchen: sucheAbZ, bahn: {}, verlauf: [], jetzt: new Date(z(-10)).getTime()});
	assert.equal(l.ankunft.erwartet, z(160));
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
	assert.equal(ice.vermerk, 'Fernzug auf dem Abschnitt ohne Ticket');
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

test('DB meldet Halt entfällt am Einstieg des Anschlusses: Umstieg unwahrscheinlich, weiter mit dem nächsten Zug', () => {
	const r = reise();
	const mitAusfall = bahnEinarbeiten(r.abschnitte, laeufe(0), {abfahrten: {1: {ausfall: true}}});
	const l = berechne({reise: r, laeufe: mitAusfall, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[1].ausfall, true);
	assert.equal(l.plan[0].umstieg.ampel, 'unwahrscheinlich');
	assert.equal(l.ankunft.erwartet, z(210), 'mit RE 4 statt RE 2');
	assert.ok(!l.alternativen.some((o) => o.abschnitte[0].zug === 'RE 2'), 'der ausfallende Zug ist keine Alternative');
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

test('bahnEinarbeiten: Echtzeit von Transitous am Halt hat Vorrang', () => {
	const r = reise();
	const l = laeufe(0, 5);
	const mit = bahnEinarbeiten(r.abschnitte, l, {abfahrten: {1: {plan: z(135), zeit: z(161), ausfall: false}}});
	assert.equal(mit[1].halte[0].ab, l[1].halte[0].ab);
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

test('Plan geplatzt: Karte rot, Ankunft mit der schnellsten Alternative, nichts ausgewählt', () => {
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
