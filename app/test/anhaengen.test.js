import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ausSuche, pruefeVerbindung, anhaengen, entfernen, darf, etiketten, ersetzen, ohneEnde, schonAbgefahren} from '../lib/anhaengen.js';
import {ticketZuordnen} from '../lib/anlegen.js';

// Zeiten als Minuten nach 12:00 UTC, Halte wie in lage.test.js.
const z = (min) => new Date(Date.UTC(2027, 1, 3, 12, 0) + min * 60000).toISOString();
const H = (k) => ({id: `x_de:01:${k}`, name: `Bahnhof ${k}`});
const ab = (zug, tripId, fern, von, nach, planAb, planAn, mehr = {}) => ({zug, zugLang: zug, fern, tripId, richtung: null, von: H(von), nach: H(nach), planAb: z(planAb), planAn: z(planAn), gleisAb: null, gleisAn: null, aufTicket: fern, ...mehr});
// Ein Abschnitt, wie ihn verbindungen() liefert.
const leg = (zug, tripId, fern, von, nach, planAb, planAn) => ({zug, tripId, fern, von: H(von).name, vonId: H(von).id, nach: H(nach).name, nachId: H(nach).id, planAb: z(planAb), ab: z(planAb), planAn: z(planAn), an: z(planAn), ausfall: false});

const reiseAC = () => {
	const abschnitte = [ab('ICE 1', 't1', true, 'A', 'C', 2, 120)];
	return {
		id: 'r1', status: 'bereit', start: 'Bahnhof A', ziel: 'Bahnhof C', abfahrt: z(2), ankunft: z(120),
		abschnitte, startHalt: H('A'), zielHalt: H('C'), planUrsprung: abschnitte,
		ticket: {art: 'sparpreis', ziel: null, planAn: z(120)}, zustand: {},
	};
};
// Wendet das Ergebnis von anhaengen/entfernen auf die Reise an, wie es die Aktion täte.
const mit = (reise, r) => ({...reise, ...r.daten, ...r.spalten});

test('ausSuche: Abschnitt der Suche wird angehängter Zug ohne Ticket', () => {
	const a = ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170));
	assert.equal(a.angehaengt, true);
	assert.equal(a.aufTicket, false);
	assert.deepEqual(a.von, {id: H('C').id, name: 'Bahnhof C'});
	assert.equal(a.zugLang, 'RE 7');
	assert.equal(a.planAn, z(170));
});

test('danach: neues Ziel, Ticketziel = altes Ziel', () => {
	const r = anhaengen(reiseAC(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]);
	assert.equal(r.daten.zielHalt.id, H('F').id);
	assert.equal(r.daten.ticket.ziel.id, H('C').id);
	assert.equal(r.daten.ticket.planAn, z(120));
	assert.equal(r.spalten.ziel, 'Bahnhof F');
	assert.equal(r.spalten.ankunft, z(170));
	assert.equal(r.spalten.start, 'Bahnhof A');
	const letzter = r.daten.abschnitte.at(-1);
	assert.equal(letzter.angehaengt, true);
	assert.equal(letzter.aufTicket, false);
	assert.equal(r.daten.planUrsprung.at(-1).zug, 'RE 7');
});

test('davor: neuer Start, Ticketstart = alter Start', () => {
	const r = anhaengen(reiseAC(), 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, -10))]);
	assert.equal(r.daten.startHalt.id, H('Z').id);
	assert.equal(r.daten.ticket.start.id, H('A').id);
	assert.equal(r.daten.ticket.ziel, null);
	assert.equal(r.spalten.abfahrt, z(-40));
	assert.equal(r.spalten.start, 'Bahnhof Z');
	assert.equal(r.daten.abschnitte[0].zug, 'S 3');
	assert.equal(r.daten.planUrsprung[0].zug, 'S 3');
});

test('danach bei vorhandenem Ticketziel behält es', () => {
	const reise = reiseAC();
	reise.abschnitte = [ab('ICE 1', 't1', true, 'A', 'C', 2, 120), ab('RE 2', 't2', false, 'C', 'E', 135, 180)];
	Object.assign(reise, {zielHalt: H('E'), ziel: 'Bahnhof E', ankunft: z(180), ticket: {art: 'sparpreis', ziel: H('C'), planAn: z(120)}});
	const r = anhaengen(reise, 'danach', [ausSuche(leg('RB 9', 't9', false, 'E', 'F', 190, 220))]);
	assert.equal(r.daten.ticket.ziel.id, H('C').id);
	assert.equal(r.daten.ticket.planAn, z(120));
});

test('zweimal danach, einmal entfernen', () => {
	let reise = mit(reiseAC(), anhaengen(reiseAC(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]));
	reise = mit(reise, anhaengen(reise, 'danach', [ausSuche(leg('RB 8', 't8', false, 'F', 'G', 175, 200))]));
	assert.equal(reise.abschnitte.length, 3);
	const r = entfernen(reise, 'danach');
	assert.deepEqual(r.daten.abschnitte.map((a) => a.zug), ['ICE 1']);
	assert.equal(r.daten.ticket.ziel, null);
	assert.equal(r.daten.zielHalt.id, H('C').id);
	assert.equal(r.spalten.ziel, 'Bahnhof C');
	assert.equal(r.spalten.ankunft, z(120));
	assert.deepEqual(r.daten.planUrsprung.map((a) => a.zug), ['ICE 1']);
});

test('davor entfernen setzt Ticketstart zurück', () => {
	const reise = mit(reiseAC(), anhaengen(reiseAC(), 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, -10))]));
	const r = entfernen(reise, 'davor');
	assert.deepEqual(r.daten.abschnitte.map((a) => a.zug), ['ICE 1']);
	assert.equal(r.daten.ticket.start, null);
	assert.equal(r.spalten.abfahrt, z(2));
});

test('entfernen ohne Angehängtes', () => {
	assert.equal(entfernen(reiseAC(), 'danach'), null);
	assert.equal(entfernen(reiseAC(), 'davor'), null);
});

test('pruefeVerbindung', () => {
	const reise = reiseAC();
	assert.equal(pruefeVerbindung(reise, 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]), null);
	assert.equal(pruefeVerbindung(reise, 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, -10))]), null);
	assert.equal(typeof pruefeVerbindung(reise, 'danach', [ausSuche(leg('RE 7', 't7', false, 'B', 'F', 130, 170))]), 'string', 'falscher Start');
	assert.equal(typeof pruefeVerbindung(reise, 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 100, 170))]), 'string', 'Abfahrt vor Ankunft');
	assert.equal(typeof pruefeVerbindung(reise, 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, 10))]), 'string', 'Ankunft nach Abfahrt');
	assert.equal(typeof pruefeVerbindung(reise, 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'B', -40, -10))]), 'string', 'falsches Ende');
	assert.equal(typeof pruefeVerbindung(reise, 'danach', []), 'string', 'leer');
	assert.equal(typeof pruefeVerbindung(reise, 'danach', [{...ausSuche(leg('RE 7', null, false, 'C', 'F', 130, 170))}]), 'string', 'ohne tripId');
	assert.equal(typeof pruefeVerbindung(reise, 'danach', [{...ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170)), planAn: 'kaputt'}]), 'string', 'kaputte Zeit');
});

test('ticketZuordnen lässt angehängte Züge vom Ticket', () => {
	const reise = mit(reiseAC(), anhaengen(reiseAC(), 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, -10))]));
	const d = ticketZuordnen(reise, [0, 1], 'sparpreis');
	assert.equal(d.abschnitte[0].aufTicket, false);
	assert.equal(d.abschnitte[0].angehaengt, true);
	assert.equal(d.abschnitte[1].aufTicket, true);
	assert.equal(d.ticket.start.id, H('A').id);
	assert.equal(d.ticket.ziel, null);
});

test('ticketZuordnen ohne Haken: Ticketziel ist der letzte nicht angehängte Zug', () => {
	const reise = mit(reiseAC(), anhaengen(reiseAC(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]));
	const d = ticketZuordnen(reise, [], 'sparpreis');
	assert.equal(d.ticket.ziel.id, H('C').id);
	assert.equal(d.ticket.start, null);
});

test('darf: davor nur vor der ersten Abfahrt, entfernen nur vor dem angehängten Zug, nichts nach dem Ende', () => {
	const t = (min) => new Date(z(min)).getTime();
	let reise = mit(reiseAC(), anhaengen(reiseAC(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]));
	assert.deepEqual(darf(reise, t(0)), {davor: true, danach: true, entfernenDavor: false, entfernenDanach: true, aendernDavor: false, aendernDanach: true});
	assert.deepEqual(darf(reise, t(10)), {davor: false, danach: true, entfernenDavor: false, entfernenDanach: true, aendernDavor: false, aendernDanach: true});
	assert.deepEqual(darf(reise, t(131)), {davor: false, danach: true, entfernenDavor: false, entfernenDanach: false, aendernDavor: false, aendernDanach: false});
	assert.deepEqual(darf({...reise, status: 'beendet'}, t(0)), {davor: false, danach: false, entfernenDavor: false, entfernenDanach: false, aendernDavor: false, aendernDanach: false});
	reise = mit(reise, anhaengen(reise, 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, -10))]));
	assert.equal(darf(reise, t(-50)).entfernenDavor, true);
	assert.equal(darf(reise, t(-39)).entfernenDavor, false);
});

test('Namen: bekannte Bahnhöfe behalten ihren Namen, das neue Ende den gewählten', () => {
	const roh = {...leg('RE 7', 't7', false, 'C', 'F', 130, 170), von: 'Hauptbahnhof', nach: 'Bahnhof F Hauptbahnhof'};
	const r = anhaengen(reiseAC(), 'danach', [ausSuche(roh)], 'Bahnhof F Hbf');
	const a = r.daten.abschnitte.at(-1);
	assert.equal(a.von.name, 'Bahnhof C');
	assert.equal(a.nach.name, 'Bahnhof F Hbf');
	assert.equal(r.spalten.ziel, 'Bahnhof F Hbf');
	// Ein gewählter Name, der nicht zum Ende passt, wird nicht übernommen.
	const r2 = anhaengen(reiseAC(), 'danach', [ausSuche(roh)], 'Ganz woanders');
	assert.equal(r2.daten.abschnitte.at(-1).nach.name, 'Bahnhof F Hauptbahnhof');
});

// Nach „Die nehme ich“ stehen die gewählten Züge ohne Haken, das Ticket reicht aber bis zum Ziel.
const reiseGewaehlt = (ticketZiel = null) => {
	const abschnitte = [ab('ICE 1', 't1', true, 'A', 'B', 2, 60), ab('ICE 9', 't9', true, 'B', 'E', 70, 150, {aufTicket: false, gewaehlt: true})];
	return {...reiseAC(), abschnitte, zielHalt: H('E'), ziel: 'Bahnhof E', ankunft: z(150), planUrsprung: abschnitte,
		ticket: {art: 'sparpreis', ziel: ticketZiel, planAn: ticketZiel ? z(60) : z(150)}};
};

test('nach „Die nehme ich“: danach behält das Ticket bis zum bisherigen Ziel, entfernen stellt es wieder her', () => {
	const reise = mit(reiseGewaehlt(), anhaengen(reiseGewaehlt(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'E', 'F', 160, 200))]));
	assert.equal(reise.ticket.ziel.id, H('E').id);
	assert.equal(reise.ticket.planAn, z(150));
	const r = entfernen(reise, 'danach');
	assert.equal(r.daten.ticket.ziel, null);
});

test('davor lässt ein vorhandenes Ticketziel stehen', () => {
	const r = anhaengen(reiseGewaehlt(H('B')), 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, -10))]);
	assert.equal(r.daten.ticket.ziel.id, H('B').id);
	assert.equal(r.daten.ticket.planAn, z(60));
	assert.equal(r.daten.ticket.start.id, H('A').id);
});

test('etiketten: Deutschlandticket nur an angehängten Nahverkehrszügen', () => {
	const re = ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170));
	const ice = ausSuche(leg('ICE 8', 't8', true, 'C', 'F', 130, 170));
	assert.deepEqual(etiketten(re, {dticket: true}), ['angehängt', 'Deutschlandticket']);
	assert.deepEqual(etiketten(ice, {dticket: true}), ['angehängt']);
	assert.deepEqual(etiketten(re, {dticket: false, ticketseite: true}), ['angehängt, eigener Fahrschein']);
	assert.deepEqual(etiketten(ab('ICE 1', 't1', true, 'A', 'C', 2, 120), {dticket: true}), []);
});

test('ersetzen hinten: neue Verbindung statt alter, Ticketziel bleibt', () => {
	const reise = mit(reiseAC(), anhaengen(reiseAC(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]));
	const r = ersetzen(reise, 'danach', [ausSuche(leg('RB 8', 't8', false, 'C', 'G', 140, 190))]);
	assert.deepEqual(r.daten.abschnitte.map((a) => a.zug), ['ICE 1', 'RB 8']);
	assert.equal(r.daten.zielHalt.id, H('G').id);
	assert.equal(r.daten.ticket.ziel.id, H('C').id);
	assert.equal(r.spalten.ziel, 'Bahnhof G');
	assert.equal(r.spalten.ankunft, z(190));
	assert.equal(r.daten.planUrsprung.at(-1).zug, 'RB 8');
	assert.ok(!r.daten.planUrsprung.some((a) => a.zug === 'RE 7'));
});

test('ersetzen vorn: neuer Start, Ticketstart bleibt', () => {
	const reise = mit(reiseAC(), anhaengen(reiseAC(), 'davor', [ausSuche(leg('S 3', 't3', false, 'Z', 'A', -40, -10))]));
	const r = ersetzen(reise, 'davor', [ausSuche(leg('S 4', 't4', false, 'Y', 'A', -50, -15))]);
	assert.deepEqual(r.daten.abschnitte.map((a) => a.zug), ['S 4', 'ICE 1']);
	assert.equal(r.daten.startHalt.id, H('Y').id);
	assert.equal(r.daten.ticket.start.id, H('A').id);
	assert.equal(r.spalten.abfahrt, z(-50));
});

test('ersetzen ohne Angehängtes', () => {
	assert.equal(ersetzen(reiseAC(), 'danach', [ausSuche(leg('RB 8', 't8', false, 'C', 'G', 140, 190))]), null);
});

test('ohneEnde: Suchbasis ohne das angehängte Stück', () => {
	const reise = mit(reiseAC(), anhaengen(reiseAC(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]));
	const b = ohneEnde(reise, 'danach');
	assert.deepEqual(b.abschnitte.map((a) => a.zug), ['ICE 1']);
	assert.equal(b.zielHalt.id, H('C').id);
	assert.equal(b.ziel, 'Bahnhof C');
	assert.equal(b.id, 'r1');
	assert.equal(ohneEnde(reiseAC(), 'danach'), null);
});

test('darf: ändern wie entfernen', () => {
	const t = (min) => new Date(z(min)).getTime();
	const reise = mit(reiseAC(), anhaengen(reiseAC(), 'danach', [ausSuche(leg('RE 7', 't7', false, 'C', 'F', 130, 170))]));
	for (const m of [0, 131]) {
		const d = darf(reise, t(m));
		assert.equal(d.aendernDanach, d.entfernenDanach);
		assert.equal(d.aendernDavor, d.entfernenDavor);
	}
	assert.equal(darf(reise, t(0)).aendernDanach, true);
	assert.equal(darf(reise, t(131)).aendernDanach, false);
});

test('schonAbgefahren: erster Zug nach Echtzeit, sonst nach Plan', () => {
	const jetzt = new Date(z(30)).getTime();
	assert.equal(schonAbgefahren([leg('S 1', 's1', false, 'C', 'F', 20, 50)], jetzt), true, 'vor 10 min abgefahren');
	assert.equal(schonAbgefahren([leg('S 1', 's1', false, 'C', 'F', 40, 70)], jetzt), false, 'fährt noch');
	assert.equal(schonAbgefahren([{...leg('S 1', 's1', false, 'C', 'F', 25, 50), ab: z(35)}], jetzt), false, 'verspätet, noch erreichbar');
	assert.equal(schonAbgefahren([{...leg('S 1', 's1', false, 'C', 'F', 25, 50), ab: null}], jetzt), true, 'ohne Echtzeit zählt der Plan');
	assert.equal(schonAbgefahren([], jetzt), false);
});
