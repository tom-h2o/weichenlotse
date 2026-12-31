// Das Ticket „Nur Nahverkehr“: keine Zugbindung, und Fernzüge kommen nirgends vor.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
delete process.env.DB_CLIENT_ID;
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {anmelden} from './next-ersatz.js';
import {z, H, halt, leg, jetzt, busLeg} from './fixtures.js';
import {berechne} from '../lib/lage.js';
import {alternativeZeilen, ticketAnsicht, zugbindungZeilen, empfehlung, wechselZeilen, alternativenLeer} from '../lib/deutung.js';
import {meldungen} from '../lib/melden.js';
import {entschaedigung} from '../lib/entschaedigung.js';
import {anhaengen, pruefeVerbindung, verbindungAusSuche} from '../lib/anhaengen.js';
import {korrekturQuelle} from '../lib/woanders.js';
import {ersterFernzug} from '../lib/ticket.js';
const s = await import('../lib/speicher.js');
const {ticketZuordnen} = await import('../lib/anlegen.js');
const {ticketAktion} = await import('../app/aktionen.js');
const {runde} = await import('../lib/runde.js');
anmelden('anna');
console.log = () => {};

// RE 1 A → C (ab 2, an 120), Umstieg in C, RE 2 C → E (ab 135, an 180).
const nah = (mehr = {}) => {
	const abschnitte = [
		{zug: 'RE 1', fern: false, aufTicket: true, tripId: 't1', von: H('A'), nach: H('C'), planAb: z(2), planAn: z(120)},
		{zug: 'RE 2', fern: false, aufTicket: true, tripId: 't2', von: H('C'), nach: H('E'), planAb: z(135), planAn: z(180)},
	];
	return {start: 'Bahnhof A', ziel: 'Bahnhof E', abfahrt: z(2), abschnitte, planUrsprung: abschnitte, startHalt: H('A'), zielHalt: H('E'), ankunft: z(180),
		ticket: {art: 'nahverkehr', start: null, ziel: null, planAn: null}, zustand: {}, ...mehr};
};
const laeufe = (versp) => [
	{halte: [halt('A', 0), halt('B', 60, versp), halt('C', 120, versp)], ausfall: false, echtzeit: true},
	{halte: [halt('C', 133), halt('E', 180)], ausfall: false, echtzeit: true},
];
// Auch Suchen von vor dem Wechsel der Ticketart, mit Fernzügen darin.
const suchen = [
	{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('ICE 9', 't9', true, 'B', 95, 'E', 150)]}]},
	{halt: H('C'), zeit: z(30), verbindungen: [
		{abschnitte: [leg('IC 7', 't7', true, 'C', 155, 'E', 175)]},
		{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]},
	]},
];
const lage = (versp, reise = nah()) => berechne({reise, laeufe: laeufe(versp), suchen, bahn: {}, verlauf: [], jetzt});

test('Fernzüge verschwinden ganz: Empfehlung, Alternativen, weitere, „falls aufgehoben“', () => {
	for (const versp of [0, 14, 30]) {
		const l = lage(versp);
		assert.equal(/ICE 9|IC 7/.test(JSON.stringify(l)), false, `+${versp}`);
	}
	const l = lage(30);
	assert.deepEqual(l.ankunft.weiter.zuege, ['RE 4']);
	assert.equal(l.ankunft.erwartet, z(210));
	assert.equal(l.ankunft.fallsFrei, null);
	assert.ok(l.alternativen.length && l.alternativen.every((o) => o.erlaubt));
	assert.match(empfehlung(l).text ?? JSON.stringify(empfehlung(l)), /RE 4/);
});

test('Gibt es nur Fernzüge, heißt es: keine Weiterfahrt gefunden', () => {
	const l = berechne({reise: nah(), laeufe: laeufe(30), suchen: [{...suchen[1], verbindungen: suchen[1].verbindungen.slice(0, 1)}], bahn: {}, verlauf: [], jetzt});
	assert.equal(l.ankunft.weiter, null);
	assert.equal(alternativenLeer(l), 'Keine Weiterfahrt gefunden.');
});

test('Überholt der nächste Zug diesen, steht nichts von „-20 min später“ da', () => {
	const l = lage(30), o = l.alternativen[0];
	const details = (spaeterMin) => JSON.stringify(alternativeZeilen({...o, folge: {spaeterMin}}, l));
	assert.match(details(8), /bei verpasstem Anschluss 8 min später/);
	assert.doesNotMatch(details(-20), /verpasstem Anschluss/);
});

test('Keine Zugbindung: ein Zustand, eine Zeile, keine Meldung, auch bei Ausfall und Handschalter', () => {
	for (const l of [lage(0), lage(30), lage(0, nah({zustand: {handschalter: true}}))]) {
		assert.equal(l.ticket.zustand, 'nahverkehr');
		assert.deepEqual(ticketAnsicht(l), {voll: false, zielErreicht: false, zeile: 'Nur Nahverkehr: keine Zugbindung', name: 'Nur Nahverkehr: keine Zugbindung', stand: null, offen: false});
		assert.equal(zugbindungZeilen(l), null);
		assert.equal(meldungen(l).neu.some((m) => m.schluessel.startsWith('ticket:')), false);
	}
	const zeile = {zeit: z(0), kopf: {text: 'x', farbe: 'sicher'}, erwartet: null, ticket: 'nahverkehr'};
	assert.deepEqual(wechselZeilen([zeile])[0].unten, ['Zugbindung keine, nur Nahverkehr']);
});

test('Angehängter Zubringer: keine getrennten Fahrscheine', () => {
	const r = nah();
	r.abschnitte = [{...r.abschnitte[0], angehaengt: true, aufTicket: false}, r.abschnitte[1]];
	const l = lage(30, r);
	assert.equal(l.ticket.ungeschuetzt, false);
	assert.equal(l.hinweise.some((h) => h.includes('getrennte Fahrscheine')), false);
});

test('Zuordnen: gilt für alle Züge, Wechsel zurück rechnet das Ticketziel neu', () => {
	const d = ticketZuordnen(nah({ticket: {art: 'sparpreis', ziel: H('C'), planAn: z(120)}}), [], 'nahverkehr');
	assert.deepEqual(d.ticket, {art: 'nahverkehr', start: null, ziel: null, planAn: null});
	assert.ok(d.abschnitte.every((a) => a.aufTicket));
	const zurueck = ticketZuordnen({...nah(), ...d}, [0], 'sparpreis');
	assert.deepEqual([zurueck.ticket.art, zurueck.ticket.ziel.id, zurueck.ticket.planAn], ['sparpreis', H('C').id, z(120)]);
});

test('Anhängen: Ticket bleibt für alles, ein Fernzug wird abgelehnt', () => {
	const re = verbindungAusSuche([leg('RE 7', 't7', false, 'E', 190, 'F', 220)]);
	assert.equal(pruefeVerbindung(nah(), 'danach', re), null);
	assert.deepEqual(anhaengen(nah(), 'danach', re).daten.ticket, nah().ticket);
	assert.match(pruefeVerbindung(nah(), 'danach', verbindungAusSuche([leg('IC 8', 't8', true, 'E', 190, 'F', 220)])), /kein Fernzug/);
});

test('Fernzug nur unter den gebuchten Zügen: Im ICE zu sitzen ändert das Ticket nicht', () => {
	const r = nah();
	assert.equal(ersterFernzug(r), null);
	assert.equal(ersterFernzug({...r, abschnitte: [{...r.abschnitte[0], zug: 'ICE 1', fern: true}]}), null);
	assert.equal(ersterFernzug({...r, planUrsprung: [{...r.abschnitte[0], zug: 'ICE 1', fern: true}]}).zug, 'ICE 1');
});

test('Entschädigung mit Deutschlandticket: ein Fall für die ganze Reise', () => {
	const plan = nah().abschnitte.map((a) => ({...a, ab: a.planAb, an: a.planAn}));
	const e = entschaedigung({reise: nah(), plan, ankunft: z(245), dticket: true});
	assert.equal(e.nurDticket, true);
	assert.equal(e.ticket.prozent, 0);
	assert.deepEqual(e.dticket.map((f) => [f.zuege.join(), f.ziel, f.verspMin, f.anspruch]), [['RE 1,RE 2', 'Bahnhof E', 65, true]]);
	assert.deepEqual(e.formular.zuege, ['RE 1', 'RE 2']);
	assert.equal(entschaedigung({reise: nah(), plan, ankunft: z(239), dticket: true}).dticket[0].anspruch, false);
	// Gegen die gebuchte Ankunft, nicht gegen die der später gewählten Verbindung.
	const spaeter = [plan[0], {...plan[1], zug: 'RE 6', planAn: z(245), an: z(245)}];
	assert.equal(entschaedigung({reise: nah(), plan: spaeter, ankunft: z(245), dticket: true}).dticket[0].verspMin, 65);
	assert.equal(entschaedigung({reise: nah(), plan: [plan[0], {...plan[1], zug: 'IC 6', fern: true}], ankunft: z(245), dticket: true}).dticket.length, 0);
});

test('Entschädigung ohne Deutschlandticket: Prozent, mit Hinweis', () => {
	const plan = nah().abschnitte.map((a) => ({...a, ab: a.planAb, an: a.planAn}));
	const e = entschaedigung({reise: nah(), plan, ankunft: z(245)});
	assert.deepEqual([e.nurDticket, e.ticket.prozent, e.dticket.length], [false, 25, 0]);
	assert.match(e.ticket.hinweis, /Zeitkarten/);
});

test('Entschädigung mit Bus am Ende: Es zählt der letzte Zug gegen seine gebuchte Ankunft', () => {
	const r = nah();
	const bus = {zug: 'Bus 9', art: 'bus', fern: false, angehaengt: true, von: H('E'), nach: H('L'), planAb: z(190), planAn: z(200), ab: z(270), an: z(280)};
	const e = entschaedigung({reise: {...r, ziel: 'Bahnhof L', zielHalt: H('L'), ankunft: z(200), planUrsprung: [...r.planUrsprung, bus]},
		plan: [{...r.abschnitte[0], an: z(120)}, {...r.abschnitte[1], an: z(242)}, bus], ankunft: z(280), dticket: true});
	assert.deepEqual(e.dticket.map((f) => [f.zuege.join(), f.ziel, f.verspMin]), [['RE 1,RE 2', 'Bahnhof E', 62]]);
});

test('„Ich bin woanders“ sucht ohne Fernzüge, mit und ohne letzte Meile', async () => {
	const optionen = [];
	const bauen = (mehr) => korrekturQuelle({messen: async (fn) => ({ok: true, daten: await fn(new AbortController().signal)}), suchenZaehlen: async () => {},
		verbindungen: async (von, nach, zeit, anzahl, signal, o) => { optionen.push(o); return [{abschnitte: [busLeg('Bus 9', 'b', 'C', 10, 'E', 20)]}]; }}, H('E'), mehr);
	await bauen({nurNah: true}).verbindungen('v', 7);
	await bauen({nurNah: true, meile: {uebergabe: H('C'), halte: []}}).verbindungen('v', 7);
	await bauen({}).verbindungen('v', 7);
	assert.deepEqual(optionen.map((o) => Boolean(o?.nurNah)), [true, true, false]);
	assert.equal(optionen[1].mitBus, true);
});

// Ab hier mit Datenbank und nachgestellter Auskunft.
const T = (min) => new Date(Date.now() + min * 60000).toISOString();
const gesucht = [];
globalThis.fetch = async (url) => {
	const u = new URL(String(url));
	const j = (d) => new Response(JSON.stringify(d), {status: 200});
	if (!u.pathname.endsWith('/v5/trip')) { gesucht.push(u.searchParams.get('transitModes')); return j({itineraries: []}); }
	const h = (k, min) => ({stopId: H(k).id, name: H(k).name, scheduledArrival: T(min), arrival: T(min), scheduledDeparture: T(min), departure: T(min)});
	return j({legs: [{tripId: 't1', displayName: 'RE 1', mode: 'REGIONAL_RAIL', realTime: true, from: h('A', -30), intermediateStops: [h('B', 20)], to: h('E', 60)}]});
};
async function anlegen(fern, status) {
	const abschnitte = [{zug: fern ? 'ICE 1' : 'RE 1', fern, aufTicket: true, tripId: 't1', von: H('A'), nach: H('E'), planAb: T(-30), planAn: T(60)}];
	const id = await s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: 'A', ziel: 'E', abfahrt: T(-30), ankunft: T(60),
		daten: {abschnitte, startHalt: H('A'), zielHalt: H('E'), ticket: {art: 'sparpreis', ziel: null, planAn: T(60)}, planUrsprung: abschnitte}});
	if (status) await s.reiseAendern(id, {status});
	return id;
}
const formular = (art) => { const f = new FormData(); f.append('art', art); return f; };

test('Speichern: Wechsel während der Fahrt sucht sofort neu, nur im Nahverkehr', async () => {
	const id = await anlegen(false, 'bereit');
	await runde(await s.reiseLaden(id));
	assert.ok(gesucht.length && gesucht.every((m) => /HIGHSPEED/.test(m)), String(gesucht));
	gesucht.length = 0;
	await assert.rejects(ticketAktion(id, formular('nahverkehr')), {ziel: `/reise/${id}`});
	assert.equal((await s.reiseLaden(id)).ticket.art, 'nahverkehr');
	assert.ok(gesucht.length && gesucht.every((m) => m && !/HIGHSPEED|LONG_DISTANCE/.test(m)), String(gesucht));
	assert.equal((await s.letzteLagen(id, 1))[0].lage.ticket.zustand, 'nahverkehr');
});

test('Speichern: Mit einem Fernzug auf der Reise bleibt alles, wie es war', async () => {
	const id = await anlegen(true);
	await assert.rejects(ticketAktion(id, formular('nahverkehr')), {ziel: `/reise/${id}/ticket`});
	const r = await s.reiseLaden(id);
	assert.deepEqual([r.status, r.ticket.art], ['entwurf', 'sparpreis']);
});
