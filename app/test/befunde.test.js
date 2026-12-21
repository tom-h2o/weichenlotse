// Befunde aus dem Fehlerbericht vom 21.12.2026, reine Rechnung. Die Nummern sind die des Berichts.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, uebernehmen, bahnEinarbeiten} from '../lib/lage.js';
import {frageSchluessel} from '../lib/rueckfrage.js';
import {ticketZuordnen} from '../lib/anlegen.js';
import {anhaengen, entfernen, ausSuche} from '../lib/anhaengen.js';
import {entschaedigung} from '../lib/entschaedigung.js';
import {meldungen} from '../lib/melden.js';
import {gleicherHalt} from '../lib/quellen.js';
import {kopf} from '../lib/deutung.js';
import {z, H, leg, reise, laeufe} from './fixtures.js';

const t = (min) => Date.parse(z(min));
const lage = (r, l, min, {suchen = [], bahn = {}} = {}) => berechne({reise: r, laeufe: l, suchen, bahn, verlauf: [], jetzt: t(min)});

// ---------- 3: ausgefallene Züge kommen nie an ----------
const ausfall = (i, wie) => {
	const l = laeufe(0);
	if (wie === 'zug') l[i].ausfall = true;
	else if (wie === 'einstieg') l[i].halte[0].ausfall = true;
	else if (wie === 'ausstieg') l[i].halte.at(-1).ausfall = true;
	else return bahnEinarbeiten(reise().abschnitte, l, {abfahrten: {[i]: {ausfall: true}}});
	return l;
};
for (const wie of ['zug', 'einstieg', 'ausstieg', 'tafel']) {
	test(`3: letzter Zug fällt aus (${wie}): nach der Planankunft weder beendet noch pünktlich`, () => {
		const x = lage(reise(), ausfall(1, wie), 200);
		assert.equal(x.beendet, false);
		assert.equal(x.abweichungMin, null);
		assert.equal(kopf(x).text, 'RE 2 fällt aus');
	});
}
test('3: erster Zug fällt am Einstieg aus: Die Reise steht weiter dort und sucht ab dort', () => {
	const x = lage(reise(), ausfall(0, 'einstieg'), 125, {suchen: [{halt: H('A'), zeit: z(120), verbindungen: [{abschnitte: [leg('ICE 5', 't5', true, 'A', 140, 'E', 260)]}]}]});
	assert.equal(x.aktuell, 0);
	assert.equal(kopf(x).text, 'ICE 1 fällt aus');
	assert.equal(x.ankunft.weiter.bahnhof.name, 'Bahnhof A');
	const o = x.alternativen[0];
	assert.deepEqual(uebernehmen(reise(), x, o).map((a) => a.zug), ['ICE 5'], 'der ausgefallene Zug bleibt nicht im Plan');
});

// ---------- 4: eine aufgehobene Zugbindung bleibt aufgehoben ----------
const reiseTicket = (zustand = {}) => ({
	abschnitte: [
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('C'), planAb: z(2), planAn: z(120)},
		{zug: 'ICE 2', fern: true, aufTicket: true, tripId: 't2', von: H('C'), nach: H('E'), planAb: z(135), planAn: z(180)},
	],
	startHalt: H('A'), zielHalt: H('E'), ankunft: z(180), ticket: {art: 'sparpreis', ziel: null, planAn: z(180)}, zustand,
});
const abC = [{halt: H('C'), zeit: z(120), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 150, 'E', 190)]}, {abschnitte: [leg('ICE 8', 't8', true, 'C', 152, 'E', 185)]}]}];
const nachWahl = (r, x) => {
	const o = [...x.alternativen, ...x.weitere].find((y) => y.abschnitte[0].zug === 'RE 4');
	return {...r, planUrsprung: r.abschnitte, abschnitte: uebernehmen(r, x, o), zustand: {freigabe: x.freigabe}};
};
const lauf4 = {halte: [{...H('C'), planAb: z(150), ab: z(150), ausfall: false}, {...H('E'), planAn: z(190), an: z(190), ausfall: false}], ausfall: false, echtzeit: true};
for (const [fall, versp, min] of [['verpasst', 20, 138], ['ausfall', 0, 125]]) {
	test(`4: Anschluss ${fall}, Regionalzug genommen: Fernzüge bleiben frei`, () => {
		const r = reiseTicket(), l = laeufe(versp);
		if (fall === 'ausfall') l[1].ausfall = true;
		const x = lage(r, l, min, {suchen: abC});
		assert.equal(x.ticket.zustand, 'aufgehoben');
		const y = lage(nachWahl(r, x), [l[0], lauf4], min + 3, {suchen: abC});
		assert.equal(y.ticket.zustand, 'aufgehoben');
		assert.equal(y.ticket.grund, x.ticket.grund);
		assert.equal([...y.alternativen, ...y.weitere].find((o) => o.abschnitte[0].zug === 'ICE 8').erlaubt, true);
	});
}
const prognose = (d) => ({bahn: {'ICE 2': {plan: z(180), zeit: z(180 + d)}}});
test('4: Nur die Prognose sinkt wieder unter 20: zu prüfen, nicht gilt und nicht frei', () => {
	const x = lage(reiseTicket(), laeufe(0), 30, prognose(22));
	assert.equal(x.ticket.zustand, 'aufgehoben');
	const y = lage(reiseTicket({freigabe: x.freigabe}), laeufe(0), 35, prognose(18));
	assert.equal(y.ticket.zustand, 'pruefen');
	assert.match(y.ticket.grund, /\+22/);
	assert.deepEqual(y.freigabe, {...x.freigabe, offen: true}, 'bleibt gemerkt, aber offen');
	// Dann einen anderen Zug gewählt: Aus „zu prüfen“ wird dadurch nicht „aufgehoben“.
	const r = nachWahl(reiseTicket(), {...x, freigabe: y.freigabe, alternativen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 150, 'E', 190)], ausstieg: {...H('C'), an: z(120)}, ab: {istUmstieg: true, amStart: false, iBasis: 0}}], weitere: []});
	assert.equal(lage(r, [laeufe(0)[0], lauf4], 40).ticket.zustand, 'pruefen');
});
test('4: Verpasst laut Daten, die Person sagt „ja, ich sitze drin“: Die Zugbindung gilt', () => {
	const x = lage(reiseTicket(), laeufe(20), 138);
	assert.equal(x.freigabe.anlass, 'verpasst');
	const y = lage(reiseTicket({freigabe: x.freigabe, antworten: {[frageSchluessel('ICE 2', z(135))]: 'ja'}}), laeufe(20), 142);
	assert.equal(y.ticket.zustand, 'gilt');
	assert.equal(y.freigabe, null);
});
test('4: Die Bahn nimmt den Ausfall zurück, der Zug steht noch im Plan: zu prüfen', () => {
	const l = laeufe(0);
	l[1].ausfall = true;
	const x = lage(reiseTicket(), l, 30);
	assert.equal(lage(reiseTicket({freigabe: x.freigabe}), laeufe(0), 35).ticket.zustand, 'pruefen');
});
test('4: Ein Ausfall wiegt mehr als eine Prognose davor; Handschalter und Flexpreis merken nichts', () => {
	const vorher = lage(reiseTicket(), laeufe(0), 30, prognose(22)).freigabe;
	const l = laeufe(0);
	l[1].ausfall = true;
	assert.equal(lage(reiseTicket({freigabe: vorher}), l, 35).freigabe.anlass, 'ausfall');
	assert.equal(lage(reiseTicket({handschalter: true}), laeufe(0), 30).freigabe, null);
	const flex = reiseTicket();
	flex.ticket.art = 'flexpreis';
	assert.equal(lage(flex, l, 30).freigabe, null);
});

// ---------- 5: gerechnet wird gegen die gebuchte Verbindung ----------
const gewaehlt = () => {
	const r = {...reiseTicket(), start: 'A', ziel: 'E', abfahrt: z(2)};
	const neu = {zug: 'RE 4', fern: false, tripId: 't4', von: H('C'), nach: H('E'), planAb: z(200), planAn: z(250), aufTicket: false, gewaehlt: true};
	return {...r, planUrsprung: r.abschnitte, abschnitte: [r.abschnitte[0], neu]};
};
const geld = (r) => {
	const e = entschaedigung({reise: r, plan: r.abschnitte.map((a) => ({...a, an: a.planAn})), ankunft: r.abschnitte.at(-1).planAn}).ticket;
	return [e.verspMin, e.prozent];
};
test('5: Ticketseite nach der Wahl gespeichert: gebuchte Verbindung und 25 % bleiben', () => {
	const r = gewaehlt();
	assert.deepEqual(geld(r), [70, 25]);
	const d = ticketZuordnen(r, [0, 1], 'sparpreis');
	assert.deepEqual(d.planUrsprung.map((a) => [a.zug, a.aufTicket]), [['ICE 1', true], ['ICE 2', true]]);
	assert.deepEqual(d.abschnitte.map((a) => [a.zug, a.aufTicket]), [['ICE 1', true], ['RE 4', false]]);
	assert.deepEqual(geld({...r, ...d}), [70, 25]);
});
test('5: Haken gelten für die gebuchten Züge, auch im laufenden Plan', () => {
	const d = ticketZuordnen(gewaehlt(), [0], 'sparpreis');
	assert.equal(d.ticket.ziel.id, H('C').id);
	assert.equal(d.ticket.planAn, z(120));
	assert.equal(ticketZuordnen(gewaehlt(), [1], 'sparpreis').abschnitte[0].aufTicket, false);
});
test('5: Nachgetragene Fahrt-IDs kommen in die gebuchte Verbindung', () => {
	const r = reiseTicket();
	r.planUrsprung = r.abschnitte.map((a) => ({...a, tripId: null}));
	assert.deepEqual(ticketZuordnen(r, [0, 1], 'sparpreis').planUrsprung.map((a) => a.tripId), ['t1', 't2']);
});
test('5: Danach angehängt: gerechnet wird weiter bis zum Ticketziel gegen die gebuchte Ankunft', () => {
	const r = gewaehlt();
	const a = anhaengen(r, 'danach', [ausSuche(leg('RB 9', 't9', false, 'E', 260, 'F', 290))]);
	const r2 = {...r, ...a.daten, ...a.spalten};
	assert.equal(r2.ticket.planAn, z(180));
	assert.deepEqual(geld(r2), [70, 25]);
	const e = entfernen(r2, 'danach');
	assert.equal(e.spalten.ankunft, z(180), 'die Planankunft ist wieder die gebuchte');
	assert.deepEqual(geld({...r2, ...e.daten, ...e.spalten}), [70, 25]);
});

// ---------- 9: Ausfall nach „nicht erreichbar“ ----------
test('9: Der nicht erreichbare Anschluss fällt dann aus: eine zweite Meldung, danach Ruhe', () => {
	const m1 = meldungen(lage(reise(), laeufe(20), 30), []);
	assert.ok(m1.neu.some((m) => m.schluessel === 'nicht_erreichbar:Bahnhof C'));
	const l = laeufe(20);
	l[1].ausfall = true;
	const x = lage(reise(), l, 35);
	const m2 = meldungen(x, m1.gemeldet);
	assert.deepEqual(m2.neu.map((m) => m.titel), ['RE 2 fällt aus']);
	assert.deepEqual(meldungen(x, m2.gemeldet).neu, []);
});

// ---------- 10: „Hauptbahnhof“ heißt vieles ----------
test('10: Gleicher Allerweltsname, andere Stadt: nicht derselbe Halt', () => {
	const halt = (kreis, nr, name) => ({id: `de-DELFI_de:${kreis}:${nr}`, name});
	assert.equal(gleicherHalt(halt('05314', 61101, 'Hauptbahnhof'), halt('05315', 11201, 'Hauptbahnhof')), false);
	assert.equal(gleicherHalt(halt('05314', 61101, 'Bahnhof'), halt('05315', 11201, 'Bahnhof')), false);
	assert.equal(gleicherHalt(halt('08111', 6115, 'Hauptbahnhof'), halt('08111', 6118, 'Hauptbahnhof (tief)')), false, 'andere Namen wie bisher');
	assert.equal(gleicherHalt(halt('08111', 6115, 'Hauptbahnhof'), halt('08111', 6118, 'Hauptbahnhof')), true, 'ein Bahnhof mit zwei Nummern');
	assert.equal(gleicherHalt(halt('14713', 8010205, 'Leipzig Hbf'), halt('14713', 8098205, 'Leipzig Hbf')), true);
	assert.equal(gleicherHalt({name: 'Hauptbahnhof'}, halt('05315', 11201, 'Hauptbahnhof')), true, 'ohne Nummer zählt der Name');
});

// ---------- 13: Richtung ----------
test('13: Die Richtung aus dem Text steht im Plan', () => {
	const r = reise();
	r.abschnitte[0].richtung = 'Kiel';
	assert.deepEqual(lage(r, laeufe(0), 30).plan.map((p) => p.richtung), ['Kiel', null]);
});
