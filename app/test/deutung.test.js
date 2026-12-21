import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, uebernehmen} from '../lib/lage.js';
import {uhr} from '../lib/zeit.js';
import {STUFE_TEXT, stufeVon, kopf, ankunftsKarte, zugbindungZeilen, ticketZustand} from '../lib/deutung.js';
import {z, H, halt, reise, laeufe, leg, suchen, jetzt, reiseZubringer, laeufeZubringer} from './fixtures.js';

const lageMit = (r, l, s = suchen(), j = jetzt, verlauf = []) => berechne({reise: r, laeufe: l, suchen: s, bahn: {}, verlauf, jetzt: j});
// Zwei Umstiege: R 0 A → B, ICE 5 B → C, RB 8 C → D (wie reiseDrei in lage.test.js), beide mit Puffer 20.
const reiseZwei = () => ({
	abschnitte: [
		{zug: 'R 0', fern: false, aufTicket: true, tripId: 'r0', von: H('A'), nach: H('B'), planAb: z(0), planAn: z(60)},
		{zug: 'ICE 5', fern: true, aufTicket: true, tripId: 'i5', von: H('B'), nach: H('C'), planAb: z(80), planAn: z(200)},
		{zug: 'RB 8', fern: false, aufTicket: true, tripId: 'r8', von: H('C'), nach: H('D'), planAb: z(220), planAn: z(251)},
	],
	startHalt: H('A'), zielHalt: H('D'), ankunft: z(251),
	ticket: {art: 'sparpreis', ziel: null, planAn: z(251)}, zustand: {},
});
const laeufeZwei = () => [
	{halte: [halt('A', -2), halt('B', 60)], ausfall: false, echtzeit: true},
	{halte: [halt('B', 78), halt('C', 200)], ausfall: false, echtzeit: true},
	{halte: [halt('C', 218), halt('D', 251)], ausfall: false, echtzeit: true},
];
const sucheQ22 = () => {
	const s = suchen();
	s[1].verbindungen.push({abschnitte: [leg('IC 7', 't7', true, 'C', 150, 'E', 170)]});
	return s;
};

test('STUFE_TEXT', () => {
	assert.deepEqual(STUFE_TEXT, {sicher: 'Anschluss sicher', knapp: 'Anschluss knapp', gefaehrdet: 'Anschluss gefährdet', nicht_erreichbar: 'Anschluss voraussichtlich nicht erreichbar'});
});

test('kopf: alle sicher', () => {
	assert.deepEqual(kopf(lageMit(reise(), laeufe(0))), {text: 'Anschluss sicher', farbe: 'sicher'});
	const zwei = lageMit(reiseZwei(), laeufeZwei());
	assert.deepEqual(kopf(zwei), {text: 'Anschlüsse sicher', farbe: 'sicher'});
});

test('kopf: schlechtester mit Bahnhof', () => {
	assert.deepEqual(kopf(lageMit(reise(), laeufe(12))), {text: 'Anschluss in Bahnhof C gefährdet (eigene Rechnung)', farbe: 'unwahrscheinlich'});
	assert.deepEqual(kopf(lageMit(reise(), laeufe(16))), {text: 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar (eigene Rechnung)', farbe: 'unwahrscheinlich'});
	assert.equal(kopf(lageMit(reise(), laeufe(6))).text, 'Anschluss in Bahnhof C knapp (eigene Rechnung)');
	assert.equal(kopf(lageMit(reise(), laeufe(6))).farbe, 'knapp');
});

test('kopf: Einzahl, wenn nur ein Umstieg eine bekannte Stufe hat', () => {
	const bhf = {name: 'X'};
	const l = {aktuell: 0, plan: [{zug: 'A', umstieg: {stufe: 'sicher', bahnhof: bhf}}, {zug: 'B', umstieg: {bahnhof: bhf}}, {zug: 'C'}]};
	assert.deepEqual(kopf(l), {text: 'Anschluss sicher', farbe: 'sicher'});
});

test('kopf: nur der schlechteste von mehreren kommenden Umstiegen', () => {
	const l = laeufeZwei();
	l[0] = {...l[0], halte: [halt('A', -2), halt('B', 60, 17)]};
	assert.equal(kopf(lageMit(reiseZwei(), l)).text, 'Anschluss in Bahnhof B gefährdet (eigene Rechnung)');
});

test('kopf: Bruch ohne Umstieg zeigt den Grund', () => {
	const fall = laeufe(0);
	fall[0] = {...fall[0], ausfall: true};
	assert.deepEqual(kopf(lageMit(reise(), fall)), {text: 'ICE 1 fällt aus', farbe: 'unwahrscheinlich'});

	const spaet = new Date(z(140)).getTime();
	const s = [{halt: H('C'), zeit: z(139), verbindungen: []}];
	assert.deepEqual(kopf(lageMit(reise(), laeufe(25), s, spaet)), {text: 'Anschluss in Bahnhof C verpasst', farbe: 'unwahrscheinlich'});

	const fehlt = laeufe(0);
	fehlt[0].halte[2] = {...fehlt[0].halte[2], ausfall: true, fehlt: true};
	assert.deepEqual(kopf(lageMit(reise(), fehlt)), {text: 'ICE 1 hält laut Bahn nicht in Bahnhof C', farbe: 'unwahrscheinlich'});
});

test('kopf: Direktfahrt', () => {
	const r = reise();
	r.abschnitte = [r.abschnitte[0]];
	r.zielHalt = H('C'); r.ankunft = z(120);
	const l = lageMit(r, [laeufe(14)[0]], []);
	assert.equal(kopf(l).text, null);
	assert.equal(ankunftsKarte(l).kopf.text, null);
});

test('ankunftsKarte: Plan hält', () => {
	const l = lageMit(reise(), laeufe(0));
	const k = ankunftsKarte(l);
	assert.equal(k.geplant, l.ankunft.plan);
	assert.equal(k.versatzMin, l.ankunft.abweichungMin);
	assert.deepEqual(k.rechts, {art: 'erwartet', zeit: l.ankunft.erwartet});
	assert.equal(k.unter, null);
	assert.equal(k.planB, null);
	assert.equal(k.tendenz, null);
});

test('ankunftsKarte: gefährdet', () => {
	const l = lageMit(reise(), laeufe(14));
	const k = ankunftsKarte(l);
	assert.equal(k.rechts.art, 'erwartet');
	assert.equal(k.rechts.zeit, l.ankunft.erwartet);
	assert.equal(k.planB, `Falls es nicht klappt: frühestens ${uhr(z(210))} (+30)`);
	assert.equal(k.kopf.text, 'Anschluss in Bahnhof C gefährdet (eigene Rechnung)');
});

test('ankunftsKarte: nicht erreichbar', () => {
	const k = ankunftsKarte(lageMit(reise(), laeufe(16)));
	assert.equal(k.rechts.art, 'fruehestens');
	assert.equal(k.rechts.zeit, z(210));
	assert.equal(k.versatzMin, 30);
	assert.equal(k.unter, 'mit RE 4 ab Bahnhof C ' + uhr(z(165)) + ' · noch nicht gewählt');
	assert.equal(k.planB, null);

	const q22 = ankunftsKarte(lageMit(reise(false), laeufe(16), sucheQ22()));
	assert.equal(q22.rechts.art, 'fruehestens');
	assert.ok(q22.unter.endsWith(', nach verpasstem Anschluss frei'), q22.unter);
	assert.equal(q22.unter, 'mit IC 7 ab Bahnhof C ' + uhr(z(150)) + ' · noch nicht gewählt, nach verpasstem Anschluss frei');

	const offen = ankunftsKarte(lageMit(reise(), laeufe(16), []));
	assert.deepEqual(offen.rechts, {art: 'offen', zeit: null});
	assert.equal(offen.unter, 'noch keine Weiterfahrt gefunden');
	assert.equal(offen.versatzMin, null);
});

test('ankunftsKarte: Fernzug schneller, falls die Zugbindung aufgehoben ist', () => {
	const l = lageMit(reise(), laeufe(14), sucheQ22());
	const k = ankunftsKarte(l);
	assert.equal(k.fallsFrei, `Falls die Zugbindung aufgehoben ist: IC 7, an ${uhr(z(170))} (−10)`);
	assert.equal(ankunftsKarte(lageMit(reise(), laeufe(0))).fallsFrei, null);
});

test('ankunftsKarte: gewählt', () => {
	const r = reise(true, 'flexpreis');
	const l0 = lageMit(r, laeufe(0));
	const ice = l0.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	const neu = {...r, abschnitte: uebernehmen(r, l0, ice)};
	const laeufeNeu = [
		{halte: [halt('A', 0), halt('B', 60)], ausfall: false, echtzeit: true},
		{halte: [{...halt('B', 73), planAb: z(75), ab: z(75)}, {...halt('E', 150), planAn: z(150), an: z(150)}], ausfall: false, echtzeit: true},
	];
	const l = lageMit(neu, laeufeNeu, []);
	const k = ankunftsKarte(l);
	assert.equal(k.rechts.art, 'gewaehlt');
	assert.equal(k.rechts.zeit, l.ankunft.erwartet);
	assert.equal(k.unter, 'mit gewählter Verbindung');
});

test('ankunftsKarte: Tendenz', () => {
	const verlauf = [{zeit: z(15), lage: {zugVersp: 0, abweichungMin: 0}}];
	assert.equal(ankunftsKarte(lageMit(reise(), laeufe(6), suchen(), jetzt, verlauf)).tendenz, null);
	const l = lageMit(reise(), laeufe(6));
	assert.equal(ankunftsKarte({...l, ankunft: {...l.ankunft, tendenz: 'wächst'}}).tendenz, 'wächst');
	assert.equal(ankunftsKarte({...l, ankunft: {...l.ankunft, tendenz: 'gleich'}}).tendenz, null);
});

test('zugbindungZeilen', () => {
	const l = lageMit(reise(false), laeufe(0));
	const zz = zugbindungZeilen(l);
	assert.equal(zz.deine.label, 'Deine Ankunft in Bahnhof E');
	assert.equal(zz.deine.min, l.ticket.eigeneVersp);
	assert.equal(zz.bahn.label, 'RE 2 laut Bahn');
	assert.equal(zz.bahn.min, null);
	assert.ok(zz.erklaerung.startsWith('Freigegeben werden Fernzüge, wenn die Bahn die Zugbindung aufhebt'));

	const mitBahn = berechne({reise: reise(false), laeufe: laeufe(0), suchen: suchen(), bahn: {'RE 2': {plan: z(180), zeit: z(183)}}, verlauf: [], jetzt});
	assert.equal(zugbindungZeilen(mitBahn).bahn.min, 3);

	const flex = lageMit(reise(true, 'flexpreis'), laeufe(0));
	assert.equal(zugbindungZeilen(flex), null);
});

test('zugbindungZeilen: getrennte Fahrscheine', () => {
	const l = lageMit(reiseZubringer(), laeufeZubringer(10), [], new Date(z(10)).getTime());
	assert.equal(l.ticket.ungeschuetzt, true);
	assert.equal(l.ticket.anschlussZug, 'ICE 1');
	assert.equal(zugbindungZeilen(l).erklaerung, 'Der Anschluss an ICE 1 ist nicht durch dein Ticket geschützt: Er hebt die Zugbindung nicht auf.');
});

test('Felder der Lage: gewaehlt, ticket.zug, ungeschuetzt', () => {
	const l = lageMit(reise(), laeufe(0));
	assert.deepEqual(l.plan.map((p) => p.gewaehlt), [false, false]);
	assert.equal(l.ticket.zug, 'ICE 1');
	assert.equal(l.ticket.ungeschuetzt, false);
	assert.equal(l.ticket.anschlussZug, null);
	assert.equal(lageMit(reise(false), laeufe(0)).ticket.zug, 'RE 2');
});

test('alte Lage ohne neue Felder', () => {
	const alt = {
		aktuell: 0, beendet: false, verpasst: null,
		ankunft: {plan: z(180), erwartet: z(180), abweichungMin: 0, ampel: 'unwahrscheinlich', geplatzt: false, hinweis: null},
		plan: [
			{zug: 'ICE 1', ausfall: false, haltFehlt: false, umstieg: {bahnhof: {id: 'x', name: 'Bahnhof C'}, pufferMin: 2, ampel: 'unwahrscheinlich', verpasst: false, ausfall: false}},
			{zug: 'RE 2', ausfall: false, haltFehlt: false, umstieg: null},
		],
		ticket: {zustand: 'eigene', grund: 'x', ziel: 'Bahnhof E', eigeneVersp: 0, bahnVersp: null},
	};
	assert.equal(stufeVon(alt.plan[0].umstieg), 'gefaehrdet');
	assert.equal(stufeVon({ampel: 'unwahrscheinlich', verpasst: true}), 'nicht_erreichbar');
	assert.equal(stufeVon({ampel: 'unwahrscheinlich', ausfall: true}), 'nicht_erreichbar');
	assert.equal(stufeVon({ampel: 'knapp'}), 'knapp');
	assert.equal(stufeVon({stufe: 'sicher', ampel: 'unwahrscheinlich'}), 'sicher');
	assert.equal(kopf(alt).text, 'Anschluss in Bahnhof C gefährdet');
	const k = ankunftsKarte(alt);
	assert.deepEqual(k.rechts, {art: 'erwartet', zeit: z(180)});
	assert.equal(k.planB, null);
	assert.equal(k.fallsFrei, null);
	assert.doesNotThrow(() => zugbindungZeilen(alt));
	// Alt und geplatzt, ohne Weiterfahrt-Feld.
	const geplatzt = {...alt, ankunft: {...alt.ankunft, geplatzt: true, erwartet: z(210), abweichungMin: 30}};
	assert.deepEqual(ankunftsKarte(geplatzt).rechts, {art: 'fruehestens', zeit: z(210)});
});

test('ticketZustand: gespeichertes eigene gilt wie pruefen', () => {
	assert.equal(ticketZustand({zustand: 'eigene'}), 'pruefen');
	for (const z of ['gilt', 'pruefen', 'aufgehoben', 'flex']) assert.equal(ticketZustand({zustand: z}), z);
});
