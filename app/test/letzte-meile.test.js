// Die letzte Meile durch Rechnung, Deutung, Push, Rückfrage, Rückblick und Anhängen.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, abschnittLage, stellenImLauf, uebernehmen, tafelStarts, tafelAufVerbindungen, planLage} from '../lib/lage.js';
import {ankunftsKarte, ankunftZeilen, empfehlung, handlung, umstiegBild, alternativeZeilen, alternativenLeer, nurBisBahnhof, kopf, frageAnsicht, antwortZeile, gebuchtAnsicht, woandersVerlauf, woandersVerbindungZeilen, fahrtenZeile, umstiegBeimAnhaengen} from '../lib/deutung.js';
import {meldungen, BUS_MELDEN_AB_MIN} from '../lib/melden.js';
import {fragenMerken, zugFinden} from '../lib/rueckfrage.js';
import {korrekturQuelle, korrekturPlan} from '../lib/woanders.js';
import {entschaedigung} from '../lib/entschaedigung.js';
import {ausSuche, verbindungAusSuche, pruefeVerbindung, anhaengen, entfernen, ohneLetzteMeile, danachSuchen, zusammen, zielAusFormular} from '../lib/anhaengen.js';
import {gebuchtFortfuehren, weiterWaehlen} from '../lib/gebucht.js';
import {haltestellen} from '../lib/meile.js';
import {z, H, C_ORT, halt, leg, busLeg, reise, reiseBus, laeufeBus, jetzt} from './fixtures.js';

const naechste = (ab = 157, an = 170) => ({abschnitte: [busLeg('Bus 914', 'b2', 'K', ab, 'L', an)]});
const planBus = () => ({abschnitte: [busLeg('Bus 932', 'b1', 'K', 137, 'L', 150)]});
const suchen = (...mehr) => [{halt: C_ORT, zeit: z(30), verbindungen: [planBus(), ...mehr]}];
const lage = (versp = 0, {bus, s = suchen(naechste()), r = reiseBus(), l = laeufeBus(versp, bus), ...mehr} = {}) =>
	berechne({reise: r, laeufe: l, suchen: s, bahn: {}, verlauf: [], jetzt, ...mehr});
const um = (min) => new Date(z(min)).getTime();
const schluessel = (l, g) => meldungen(l, g).neu.map((m) => m.schluessel).filter((k) => !k.startsWith('ticket:'));

// ---------- Rechnung ----------

test('der Fußweg geht vom Umstieg ab und steht daneben', () => {
	const u = lage().plan[0].umstieg;
	assert.equal(u.pufferMin, 13);
	assert.equal(u.fussMin, 4);
	assert.equal(u.stufe, 'sicher');
	assert.equal(lage(8).plan[0].umstieg.stufe, 'knapp');
	assert.equal(lage(12).plan[0].umstieg.stufe, 'gefaehrdet');
	// Am Bahnhof noch vor der Abfahrt, aber nicht mehr rechtzeitig an der Haltestelle.
	assert.equal(lage(15).plan[0].umstieg.stufe, 'nicht_erreichbar');
	assert.equal(lage().plan[0].umstieg.lautBahn, null);
});

test('Alternative: der nächste Bus, erster Puffer mit Fußweg, erlaubt trotz Zugbindung', () => {
	const l = lage(15);
	assert.equal(l.ankunft.geplatzt, true);
	assert.deepEqual(l.ankunft.weiter.zuege, ['Bus 914']);
	const o = l.alternativen[0];
	assert.equal(o.erlaubt, true);
	assert.equal(o.pufferMin, 18);
	assert.equal(o.abschnitte[0].art, 'bus');
	assert.equal(alternativeZeilen(o, l).details.split(' · ')[0], '18 min Puffer, dazu 4 min zu Fuß');
	assert.equal(alternativeZeilen(o, l).an, `an Bahnhof L ${uhrVon(170)}`);
});

test('ein Bus, den man zu Fuß nicht mehr erreicht, ist keine Alternative', () => {
	const l = lage(15, {s: suchen(naechste(138, 151), naechste())});
	assert.ok(!l.alternativen.some((o) => o.ankunft === z(151)));
});

test('Bus vor dem Übergabebahnhof und Zug nach dem Bus fallen weg', () => {
	const s = [{halt: H('B'), zeit: z(30), verbindungen: [
		{abschnitte: [busLeg('Bus 7', 'b7', 'B', 70, 'L', 100)]},
		{abschnitte: [leg('RE 3', 'r3', false, 'B', 70, 'D', 80), busLeg('Bus 8', 'b8', 'D', 90, 'L', 110)]},
		{abschnitte: [leg('RE 4', 'r4', false, 'B', 70, 'C', 95), busLeg('Bus 911', 'b9', 'K', 105, 'L', 118)]},
	]}, ...suchen()];
	const l = lage(0, {s});
	const folgen = [...l.alternativen, ...l.weitere].map((o) => o.abschnitte.map((a) => a.zug).join('>'));
	assert.deepEqual(folgen, ['RE 4>Bus 911']);
});

test('Fußweg am Ende zählt zur Ankunft, im Plan und in der Alternative; übernommen bleibt das Ziel', () => {
	const zuFuss = {abschnitte: [busLeg('Bus 913', 'b3', 'K', 145, 'S', 155, 4, {fussDanachMin: 9})]};
	const l = lage(15, {s: suchen(zuFuss)});
	assert.equal(l.ankunft.erwartet, z(164));
	assert.equal(alternativeZeilen(l.alternativen[0], l).fuss, ' bis Bahnhof S, dann 9 min zu Fuß');
	const r = reiseBus({abschnitte: uebernehmen(reiseBus(), l, l.alternativen[0])});
	assert.deepEqual(r.abschnitte.map((a) => a.zug), ['ICE 1', 'Bus 913']);
	assert.equal(r.abschnitte[1].fussDanachMin, 9);
	assert.equal(r.abschnitte[1].fussMin, 4);
	const lauf = laeufeBus(15); lauf[1] = {art: 'bus', halte: [{...H('K'), planAb: z(145), ab: z(145), planAn: z(145), an: z(145)}, {...H('S'), planAn: z(155), an: z(155), planAb: null, ab: null}], ausfall: false, echtzeit: true};
	const l2 = berechne({reise: r, laeufe: lauf, suchen: [], bahn: {}, verlauf: [], jetzt});
	assert.equal(l2.ankunft.erwartet, z(164));
	assert.equal(l2.reiseziel, 'Bahnhof L');
	assert.equal(l2.ankunft.abweichungMin, 14);
});

test('das Safety Net fragt für Busse keine Tafel', () => {
	const s = suchen(naechste());
	assert.deepEqual(tafelStarts(s, um(130)), []);
	assert.deepEqual(tafelAufVerbindungen(s[0].verbindungen, [{nummer: '932', plan: z(137), zeit: z(150), ausfall: true}]), s[0].verbindungen);
});

test('gesucht wird am Bahnhof, auch wenn man auf den Bus wartet; unterwegs im Bus an keinem Zwischenhalt', () => {
	const r = reiseBus();
	const orte = (j) => planLage(r, laeufeBus(0), um(j)).orte;
	assert.equal(orte(130)[0].halt.name, 'Bahnhof C');
	assert.deepEqual(orte(140).map((o) => o.halt.name), []);
});

test('Fahrgastrechte enden am letzten Zug: kein Taxi-Hinweis und keine Verspätung wegen des Busses', () => {
	const l = lage(15, {s: suchen(naechste(400, 415))});
	assert.equal(l.ticket.eigeneVersp, 15);
	assert.deepEqual(l.hinweise, []);
	const e = entschaedigung({reise: {...reiseBus(), ticket: {art: 'sparpreis', ziel: null, planAn: z(120)}}, plan: lage(15).plan, ankunft: z(300), dticket: false});
	assert.equal(e.ticket.verspMin, 15);
});

test('kein Bus mehr am Betriebstag: Satz ohne Rechte, Knopf bis zum Bahnhof', () => {
	const morgen = 60 * 18;
	const l = lage(15, {s: suchen(naechste(morgen, morgen + 13))});
	assert.deepEqual(l.letzteMeile, {kein: 'kein Bus', ziel: 'Bahnhof L', bahnhof: 'Bahnhof C'});
	assert.deepEqual(l.hinweise, []);
	assert.equal(empfehlung(l).text, 'In Bahnhof C zum Bus 932 gehen. Ist er weg, fährt heute kein Bus mehr bis Bahnhof L.');
	assert.equal(handlung(l), null);
	assert.equal(nurBisBahnhof(l), 'Nur bis Bahnhof C planen');
	const k = ankunftsKarte(l);
	assert.equal(k.rechts.art, 'offen');
	assert.deepEqual([k.fallsErreicht, ankunftZeilen(l).davor], [null, null], 'Fährt heute nichts mehr, steht keine Uhrzeit da');
	assert.match(k.unter, /^Heute fährt kein Bus mehr bis Bahnhof L\. Erst wieder .*: Bus 914 ab Bahnhof C, an /);
	// Ganz ohne Treffer dasselbe, ohne den nächsten Tag.
	const leer = lage(15, {s: suchen()});
	assert.equal(ankunftsKarte(leer).unter, 'Heute fährt kein Bus mehr bis Bahnhof L.');
	assert.equal(alternativenLeer(leer), 'Heute fährt kein Bus mehr bis Bahnhof L.');
	// Ohne Suche weiß die App es nicht.
	assert.equal(lage(15, {s: []}).letzteMeile, undefined);
	// Hält der Plan, steht nichts davon da.
	assert.equal(lage(0).letzteMeile, undefined);
	assert.equal(nurBisBahnhof(lage(0)), null);
});

test('Zugreise: keine neuen Felder in der Lage', () => {
	const l = berechne({reise: reise(), laeufe: laeufeBus(0).slice(0, 1).concat({halte: [], echtzeit: false}), suchen: [], bahn: {}, verlauf: [], jetzt});
	const text = JSON.stringify(l);
	for (const feld of ['fussMin', 'fussDanachMin', '"art":"bus"', 'reiseziel', 'letzteMeile']) assert.ok(!text.includes(feld), feld);
});

// ---------- Texte ----------

const uhrVon = (min) => new Date(z(min)).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'});

test('Texte des Umstiegs und der Empfehlung nennen den Fußweg', () => {
	assert.equal(umstiegBild(lage(), 0).minuten, '13 min');
	assert.equal(umstiegBild(lage(8), 0).notiz, 'dazu 4 min zu Fuß', 'kein „eigene Rechnung“: Zu Bussen gibt es nie eine Bahn-Prognose');
	assert.equal(umstiegBild(lage(8), 0).eigen, false);
	assert.equal(empfehlung(berechneUm(60)).text, 'Bis Bahnhof C sitzen bleiben, dann 4 min zu Fuß zum Bus 932.');
	assert.equal(empfehlung(berechneUm(60, 8)).text, 'Bis Bahnhof C sitzen bleiben, dann zügig in Bus 932. 5 min, dazu 4 min zu Fuß.');
	assert.equal(empfehlung(berechneUm(60, 12)).text, 'In Bahnhof C zügig zum Bus 932. 1 min zum Umsteigen, dazu 4 min zu Fuß.');
	assert.match(empfehlung(berechneUm(60, 15)).text, /^In Bahnhof C zum Bus 932 gehen\. Ist er weg: Bus 914 um /);
	assert.match(ankunftsKarte(berechneUm(60, 15)).fallsErreicht, /^\d\d:\d\d, falls du den Bus 932 noch bekommst$/);
	assert.equal(ankunftZeilen(berechneUm(60, 15)).davor, 'voraussichtlich');
	assert.equal(fahrtenZeile([{zug: 'RE 1'}, {zug: 'Bus 913', nach: 'Schubartstr.', fussDanachMin: 9}]), 'RE 1, dann Bus 913 bis Schubartstr., dann 9 min zu Fuß');
	assert.equal(umstiegBeimAnhaengen(17, 4, 'Göppingen'), '13 min Umstieg in Göppingen, dazu 4 min zu Fuß');
	assert.equal(umstiegBeimAnhaengen(17, undefined, 'Göppingen'), '17 min Umstieg in Göppingen');
});
function berechneUm(min, versp = 0) { return lage(versp, {jetzt: um(min)}); }

test('Ankunft „falls du … noch bekommst“: mit dem Fußweg am Ende, und „die U6“', () => {
	// Endet die Reise mit einem Fußweg, ist man erst danach am Ziel. Die Zeile darf nichts Früheres versprechen als „geplant“ daneben.
	const mitWeg = (zug) => {
		const r = reiseBus();
		const abschnitte = [r.abschnitte[0], {...r.abschnitte[1], zug, fussDanachMin: 9}];
		return lage(15, {jetzt: um(60), r: {...r, abschnitte, planUrsprung: abschnitte, ankunft: z(159)}, l: laeufeBus(15).map((x, i) => i ? {...x, zug} : x)});
	};
	const bus = mitWeg('Bus 932');
	assert.equal(empfehlung(bus).anlass, 'nicht_erreichbar');
	assert.equal(ankunftsKarte(bus).fallsErreicht, `${uhrVon(159)}, falls du den Bus 932 noch bekommst`);
	// Ohne Fußweg bleibt es die Ankunft des Busses.
	assert.equal(ankunftsKarte(berechneUm(60, 15)).fallsErreicht, `${uhrVon(150)}, falls du den Bus 932 noch bekommst`);
	assert.equal(ankunftsKarte(mitWeg('U6')).fallsErreicht, `${uhrVon(159)}, falls du die U6 noch bekommst`);
	// Eine alte Lage ohne Zeiten am letzten Abschnitt: keine Zeile, statt „Invalid Date“.
	const ohneZeit = {...bus, plan: bus.plan.map((p, i) => i === bus.plan.length - 1 ? {...p, an: undefined, planAn: undefined} : p)};
	assert.equal(ankunftsKarte(ohneZeit).fallsErreicht, null);
});

test('„Ich bin woanders“: der Fußweg bis zum Einstieg steht dabei', () => {
	const zeile = (v) => woandersVerbindungZeilen(v, {erlaubt: true, vermerk: null}, null, 'L');
	assert.equal(zeile(planBus()).umstiege, 'ohne Umstieg · 4 min zu Fuß bis zum Einstieg');
	assert.equal(zeile({abschnitte: [busLeg('Bus 932', 'b1', 'K', 137, 'L', 150, 0)]}).umstiege, 'ohne Umstieg');
});

test('ein Bus hält nicht „laut Bahn“ nicht', () => {
	const l = laeufeBus(0);
	l[1].halte[2].ausfall = true;
	const b = lage(0, {l});
	assert.equal(b.plan[1].haltFehlt || b.plan[1].ausfall, true);
	assert.doesNotMatch(`${kopf(b).text} ${empfehlung(b).text}`, /laut Bahn/);
});

test('Rückfrage und ihre Zeilen: im Bus, in der U6', () => {
	const frage = (zug) => ({schluessel: 'x', art: 'umstieg', zug, bahnhof: 'Göppingen', ab: z(137)});
	assert.equal(frageAnsicht(frage('Bus 932')).anders, 'Anderer Bus …');
	assert.equal(frageAnsicht(frage('U6')).feldLabel, 'Andere Bahn');
	assert.equal(frageAnsicht(frage('RE 4')).anders, 'Anderer Zug …');
	assert.equal(woandersVerlauf({art: 'zug', zug: 'U6', halt: 'Hbf'}), 'Korrigiert: in der U6 ab Hbf');
	// Eine ganze Frage: gefährdet gemerkt, nach der Abfahrt gestellt, beantwortet.
	const fragen = fragenMerken({}, lage(12), jetzt);
	assert.deepEqual(Object.values(fragen).map((f) => [f.zug, f.bahnhof]), [['Bus 932', 'Bahnhof C']]);
	const l = lage(12, {jetzt: um(140), r: reiseBus({zustand: {fragen}})});
	assert.equal(l.frage.text, 'Sitzt du im Bus 932?');
	assert.equal(ankunftsKarte(l).unter, 'falls du im Bus 932 sitzt');
	const antworten = {[l.frage.schluessel]: 'ja'};
	const danach = lage(12, {jetzt: um(140), r: reiseBus({zustand: {fragen, antworten}})});
	assert.equal(antwortZeile({fragen, antworten}, danach).text, 'Du sitzt im Bus 932.');
	// Der Push zur Frage folgt derselben Regel wie die übrigen zum Bus.
	assert.deepEqual(meldungen({...l, ankunft: {...l.ankunft, planB: {abweichungMin: 5}}}).neu.map((m) => m.schluessel).filter((k) => k.startsWith('frage')), []);
	assert.equal(meldungen({...l, ankunft: {...l.ankunft, planB: {abweichungMin: 12}}}).neu[0].schluessel, `frage:${l.frage.schluessel}`);
});

test('„Anderer Bus …“: die Linie allein genügt', () => {
	const l = lage(15);
	assert.equal(zugFinden(l, '914', jetzt)?.abschnitte[0].zug, 'Bus 914');
	assert.equal(zugFinden(l, 'bus 914', jetzt)?.abschnitte[0].zug, 'Bus 914');
	assert.equal(zugFinden(l, '91', jetzt), null);
});

test('„Ich bin woanders“ auf der letzten Meile: Busse ab der Übergabe, sonst nur, wenn gar nichts anderes geht', async () => {
	const messen = async (fn) => ({ok: true, daten: await fn(new AbortController().signal)});
	const gesucht = [];
	const treffer = {'48.7,9.6': [planBus()], [H('D').id]: [{abschnitte: [busLeg('Bus 5', 'b5', 'D', 60, 'L', 80, 0)]}]};
	const q = korrekturQuelle({messen, suchenZaehlen: async () => {}, abfahrten: async () => [], zuglauf: async () => null, haltSuchen: async () => null,
		verbindungen: async (von, nach, zeit, anzahl, signal, optionen) => { gesucht.push([von, optionen?.mitBus]); return treffer[von] ?? []; },
	}, H('L'), {meile: {uebergabe: H('C'), halte: [C_ORT]}});
	assert.equal((await q.verbindungen(H('C').id, 0, {halt: H('C')})).length, 1);
	assert.deepEqual(gesucht[0], ['48.7,9.6', true]);
	assert.equal((await q.verbindungen(H('D').id, 0, {halt: H('D')})).length, 0);
	assert.equal((await q.verbindungen(H('D').id, 0, {halt: H('D'), sonstAlle: true})).length, 1);
	assert.equal((await q.verbindungen(H('D').id, 0, {halt: H('D'), imBus: true})).length, 1);
});

// ---------- Push ----------

test('Push zum Bus nur, wenn die nächste Möglichkeit mindestens 10 min später ankommt', () => {
	assert.equal(BUS_MELDEN_AB_MIN, 10);
	// Nächster Bus 9 min später am Ziel: still, und nichts als gemeldet vermerkt.
	const kaum = lage(15, {s: suchen(naechste(146, 159))});
	assert.equal(kaum.ankunft.weiter.abweichungMin, 9);
	assert.deepEqual(schluessel(kaum), []);
	assert.deepEqual(meldungen(kaum).gemeldet.filter((k) => /erreichbar|gefaehrdet/.test(k)), []);
	const spaet = lage(15, {s: suchen(naechste(147, 160))});
	assert.deepEqual(schluessel(spaet), ['nicht_erreichbar:Bahnhof C']);
	assert.deepEqual(schluessel(lage(15, {s: suchen()})), ['nicht_erreichbar:Bahnhof C'], 'keiner mehr');
	assert.deepEqual(schluessel(lage(12, {s: suchen(naechste(146, 159))})), []);
	assert.deepEqual(schluessel(lage(12)), ['gefaehrdet:Bahnhof C']);
	// Ausgefallener Bus.
	assert.deepEqual(schluessel(lage(0, {bus: {ausfall: true}, s: suchen(naechste(146, 159))})), []);
	assert.equal(schluessel(lage(0, {bus: {ausfall: true}})).length, 1);
});

test('Push zu einem unsicheren Zug bleibt, auch wenn der Bus danach nicht zählt', () => {
	const r0 = reise(), b = reiseBus().abschnitte[1];
	const abschnitte = [...r0.abschnitte, {...b, planAb: z(190), planAn: z(205)}];
	const r = {...reiseBus(), abschnitte, planUrsprung: abschnitte, ankunft: z(205)};
	const l = [laeufeBus(12)[0], {halte: [{...H('C'), planAn: z(133), an: z(133), planAb: z(135), ab: z(135)}, {...H('E'), planAn: z(180), an: z(187), planAb: null, ab: null}], ausfall: false, echtzeit: true},
		{art: 'bus', halte: [{...H('K'), planAn: z(190), an: z(190), planAb: z(190), ab: z(190)}, {...H('L'), planAn: z(205), an: z(205), planAb: null, ab: null}], ausfall: false, echtzeit: true}];
	const la = berechne({reise: r, laeufe: l, bahn: {}, verlauf: [], jetzt, suchen: [{halt: H('E'), zeit: z(30), verbindungen: [{abschnitte: [busLeg('Bus 914', 'b2', 'K', 195, 'L', 209)]}]}]});
	assert.equal(la.plan[1].umstieg.stufe, 'nicht_erreichbar');
	const {neu} = meldungen(la);
	const m = neu.find((x) => !x.schluessel.startsWith('ticket:'));
	assert.equal(m.schluessel, 'gefaehrdet:Bahnhof C');
	assert.match(m.titel, /^Anschluss in Bahnhof C gefährdet/);
	assert.match(m.text, /RE 2/);
	assert.doesNotMatch(m.text, /Bus/);
});

// ---------- Rückblick ----------

test('die gebuchte Fahrt mit Bus: Umstieg mit Fußweg, Weiterkommen nur mit gültigem Bus', () => {
	const r = reiseBus();
	const l = lage(0, {jetzt: um(160)});
	const eintrag = gebuchtFortfuehren(null, {reise: r, lage: l, jetzt: um(160)});
	const a = gebuchtAnsicht({eintrag, reise: {...r, status: 'beendet'}, ankunft: z(150), protokoll: [], letzteLage: l});
	assert.equal(a.zuege[1].zug, 'Bus 932');
	assert.equal(a.zuege[0].umstieg.geplant, '13 min');
	assert.equal(a.zuege[0].umstieg.tatsaechlich, '13 min');
	assert.equal(a.zuege[0].umstieg.fuss, ', dazu 4 min zu Fuß');
	const punkt = {halt: H('C'), ab: z(135)};
	const w = weiterWaehlen([naechste(138, 150), naechste(157, 170)], punkt, H('L'));
	assert.equal(w.abschnitte[0].ab, z(157), '138 ist mit 4 min Fußweg nicht zu schaffen');
	assert.equal(w.abschnitte[0].art, 'bus');
});

// ---------- Anhängen ----------

const roh = (mehr = {}) => ({...busLeg('Bus 932', 'b1', 'K', 137, 'L', 150), vonOrt: '48.7,9.65', nachOrt: '48.71,9.62', ...mehr});
const bisC = () => { const a = reiseBus().abschnitte.slice(0, 1); return {...reiseBus(), abschnitte: a, planUrsprung: a, zielHalt: C_ORT, ziel: 'Bahnhof C', ankunft: z(120), ticket: {art: 'sparpreis', ziel: null, planAn: z(120)}}; };

test('ausSuche: Art, Fußwege und Koordinaten eines Busses; Unsinn aus dem Formular fällt weg', () => {
	const [a] = verbindungAusSuche([roh()]);
	assert.equal(a.art, 'bus');
	assert.equal(a.fussMin, 4);
	assert.deepEqual(a.von, {...H('K'), ort: '48.7,9.65'});
	const [b] = verbindungAusSuche([roh({art: 'rakete', fussMin: '4', fussDanachMin: 1.5, vonOrt: 'x&y'})]);
	assert.deepEqual([b.art, b.fussMin, b.fussDanachMin, b.von.ort], [undefined, undefined, undefined, undefined]);
	assert.equal(verbindungAusSuche([roh({fern: true})])[0].fern, false);
	// Ein Zug sieht aus wie immer.
	assert.deepEqual(Object.keys(ausSuche({...leg('RE 7', 't7', false, 'C', 130, 'F', 170), vonOrt: '1,2'}).von), ['id', 'name']);
});

test('danach: Bus an anderer Haltestelle mit Fußweg passt, ohne Fußweg oder zu knapp nicht', () => {
	const pruef = (...a) => pruefeVerbindung(bisC(), 'danach', verbindungAusSuche(a));
	assert.equal(pruef(roh()), null);
	assert.match(pruef(roh({fussMin: 0})), /beginnt nicht/);
	assert.match(pruef(roh({planAb: z(123)})), /bevor du in/);
	assert.equal(pruef(roh({fussDanachMin: 15})), null);
	assert.match(pruef(roh({fussDanachMin: 16})), /Fußweg/);
	assert.match(pruef(roh(), leg('RE 9', 't9', false, 'L', 160, 'F', 170)), /kein Zug mehr/);
	assert.match(pruefeVerbindung(reiseBus(), 'danach', verbindungAusSuche([leg('RE 9', 't9', false, 'L', 160, 'F', 170)])), /kein Zug mehr/);
	assert.equal(pruefeVerbindung(reiseBus(), 'danach', verbindungAusSuche([busLeg('Bus 1', 'b8', 'L', 155, 'F', 170, 0)])), null);
	assert.match(pruefeVerbindung(bisC(), 'davor', verbindungAusSuche([busLeg('Bus 1', 'b8', 'Z', -20, 'A', 0, 0)])), /nur Züge/);
});

test('anhängen: Ziel ist die gewählte Haltestelle, auch mit Fußweg am Ende; Ankunft mit Fußweg', () => {
	const r = anhaengen(bisC(), 'danach', verbindungAusSuche([roh()]), 'Bahnhof L', {...H('L'), ort: '1,2'});
	assert.equal(r.daten.zielHalt.id, H('L').id);
	assert.equal(r.spalten.ankunft, z(150));
	assert.equal(r.daten.ticket.ziel.name, 'Bahnhof C');
	const ziel = zielAusFormular({id: H('W').id, name: 'Wunschhalt', ort: '48.71,9.62'});
	const f = anhaengen(bisC(), 'danach', verbindungAusSuche([roh({fussDanachMin: 9})]), 'Wunschhalt', ziel);
	assert.deepEqual(f.daten.zielHalt, {id: H('W').id, name: 'Wunschhalt', ort: '48.71,9.62'});
	assert.equal(f.spalten.ziel, 'Wunschhalt');
	assert.equal(f.spalten.ankunft, z(159));
	assert.equal(f.daten.abschnitte.at(-1).nach.name, 'Bahnhof L');
	assert.equal(entfernen({...bisC(), ...f.daten, ...f.spalten}, 'danach').spalten.ankunft, z(120));
	assert.equal(zielAusFormular({id: '', name: 'x'}), null);
	assert.equal(zielAusFormular({id: 'a', name: 'x', ort: 'quatsch'}).ort, undefined);
});

test('nur die letzte Meile abnehmen: angehängte Züge davor bleiben', () => {
	const re = {zug: 'RE 2', fern: false, aufTicket: false, angehaengt: true, tripId: 't2', von: H('C'), nach: H('E'), planAb: z(135), planAn: z(180)};
	const bus = {...reiseBus().abschnitte[1], planAb: z(190), planAn: z(205)};
	const abschnitte = [reiseBus().abschnitte[0], re, bus];
	const r = ohneLetzteMeile({...reiseBus(), abschnitte, planUrsprung: abschnitte, ankunft: z(205)});
	assert.deepEqual(r.daten.abschnitte.map((a) => a.zug), ['ICE 1', 'RE 2']);
	assert.equal(r.spalten.ziel, 'Bahnhof E');
	assert.equal(r.spalten.ankunft, z(180));
	assert.equal(ohneLetzteMeile(reise()), null);
	const zuFuss = {...reiseBus(), abschnitte: [{...reiseBus().abschnitte[0], fussDanachMin: 6}], planUrsprung: null};
	assert.equal('fussDanachMin' in ohneLetzteMeile(zuFuss).daten.abschnitte[0], false);
});

test('Suchen hinter dem Ziel: Züge ab der ID, Busse ab den Koordinaten; nach einem Bus nur noch Bus', () => {
	const s = danachSuchen(bisC(), H('L'), {nurNah: true});
	assert.deepEqual(s.map((x) => [x.von, Boolean(x.optionen.mitBus), x.optionen.nurNah]), [[H('C').id, false, true], ['48.7,9.6', true, true]]);
	assert.equal(danachSuchen({...bisC(), zielHalt: H('C')}, H('L'), {ort: '1,2'})[1].von, '1,2');
	const n = danachSuchen(reiseBus(), H('F'), {});
	assert.equal(n.length, 1);
	assert.equal(n[0].optionen.nurStadt, true);
	const doppelt = zusammen([[planBus(), naechste()], [planBus()]], 8);
	assert.deepEqual(doppelt.map((v) => v.abschnitte[0].zug), ['Bus 932', 'Bus 914']);
});

// ---------- Aus der Schlussprüfung ----------

const zweiBusse = (j, {bus1 = 9, mehr = [{abschnitte: [busLeg('Bus 7', 'b8', 'M', 173, 'X', 185, 2)]}]} = {}) => {
	const [ice, bus] = reiseBus().abschnitte;
	const abschnitte = [ice, {...bus, nach: H('M')}, {...bus, zug: 'Bus 7', tripId: 'b7', fussMin: 2, von: H('M'), nach: H('X'), planAb: z(158), planAn: z(170)}];
	const l = laeufeBus(0, {bus: bus1});
	l[1].halte[l[1].halte.length - 1] = {...l[1].halte.at(-1), ...H('M')};
	return berechne({reise: {...reiseBus(), abschnitte, planUrsprung: abschnitte, zielHalt: H('X'), ziel: 'Bahnhof X', ankunft: z(170)},
		laeufe: [l[0], l[1], {art: 'bus', halte: [halt('M', 158), halt('X', 170)], ausfall: false, echtzeit: true}],
		suchen: [{halt: H('M'), zeit: z(30), verbindungen: [{abschnitte: [busLeg('Bus 7', 'b7', 'M', 158, 'X', 170, 2)]}, ...mehr]}], bahn: {}, verlauf: [], jetzt: um(j)});
};

test('zwei Busse: Reißt der Umstieg zum zweiten, zählt der nächste auch, solange man noch im Zug sitzt', () => {
	for (const j of [30, 145]) {
		const l = zweiBusse(j);
		assert.equal(l.ankunft.geplatzt, true);
		assert.deepEqual(l.ankunft.weiter?.zuege, ['Bus 7'], `Minute ${j}`);
		assert.equal(l.letzteMeile, undefined);
	}
	// Nur gefährdet: Plan B ist da.
	assert.deepEqual(zweiBusse(30, {bus1: 6}).ankunft.planB?.zuege, ['Bus 7']);
});

test('der letzte Bus zählt auch, wenn er nur knapp zu schaffen ist; einer mit Luft geht vor', () => {
	const l = lage(15, {s: suchen(naechste(141, 155))});
	assert.equal(l.letzteMeile, undefined);
	assert.deepEqual(l.ankunft.weiter.zuege, ['Bus 914']);
	assert.equal(l.ankunft.weiter.stufe, 'gefaehrdet');
	assert.doesNotMatch(empfehlung(l).text, /kein Bus mehr/);
	// Nur 5 min später am Ziel, aber unsicher: Darauf kann man sich nicht verlassen, das ist eine Meldung wert.
	assert.equal(l.ankunft.weiter.abweichungMin, 5);
	assert.deepEqual(schluessel(l), ['nicht_erreichbar:Bahnhof C']);
	assert.equal(lage(15, {s: suchen(naechste(141, 155), naechste(157, 170))}).ankunft.weiter.ankunft, z(170));
	assert.ok(lage(15, {s: suchen(naechste(138, 151))}).letzteMeile, 'nicht zu schaffen: keiner mehr');
});

test('Plan B: der letzte Bus des Tages auch mit wenig Puffer, aber nur einer nach dem geplanten', () => {
	// Umstieg zum 932 mit 1 min gefährdet; 914 fährt 2 min danach, der übernächste erst morgen.
	const morgen = naechste(157 + 900, 170 + 900);
	assert.deepEqual(lage(12, {s: suchen(naechste(139, 152), morgen)}).ankunft.planB.ankunft, z(152));
	assert.equal(lage(12, {s: suchen(naechste(136, 149), morgen)}).ankunft.planB.ankunft, z(170 + 900));
});

test('Rückfrage: Der nächste Bus derselben Linie verdeckt die Frage nach dem verpassten nicht', () => {
	const s = suchen({abschnitte: [busLeg('Bus 932', 'b2', 'K', 157, 'L', 170)]}, {abschnitte: [busLeg('Bus 932', 'b3', 'K', 187, 'L', 200)]});
	let fragen = {}, letzte;
	for (const j of [140, 145, 150, 155, 158, 162]) {
		letzte = lage(18, {s, jetzt: um(j), r: reiseBus({zustand: {fragen}})});
		fragen = fragenMerken(fragen, letzte, um(j));
	}
	assert.equal(letzte.frage?.text, 'Sitzt du im Bus 932?');
	assert.equal(letzte.frage.ab, z(157));
});

test('fällt auch der nächste Bus derselben Linie aus, ist das eine neue Meldung', () => {
	const s = suchen({abschnitte: [busLeg('Bus 932', 'b2', 'K', 157, 'L', 170)]}, {abschnitte: [busLeg('Bus 932', 'b3', 'K', 187, 'L', 200)]});
	const l1 = lage(0, {bus: {ausfall: true}, s, jetzt: um(130)}), m1 = meldungen(l1);
	const r = reiseBus({abschnitte: uebernehmen(reiseBus(), l1, l1.alternativen[0])});
	const l2 = lage(0, {s, jetzt: um(140), r, l: [laeufeBus(0)[0], {art: 'bus', halte: [halt('K', 157), halt('L', 170)], ausfall: true, echtzeit: true}]});
	assert.deepEqual(schluessel(l2, m1.gemeldet), [`ausfall:Bus 932@${z(157)}`]);
	// Ebenso, solange man noch im Zug sitzt.
	s[0].verbindungen[0].abschnitte[0].ausfall = true;
	const f1 = lage(0, {bus: {ausfall: true}, s}), g1 = meldungen(f1);
	const f2 = lage(0, {s, r, l: [laeufeBus(0)[0], {art: 'bus', halte: [halt('K', 157), halt('L', 170)], ausfall: true, echtzeit: true}]});
	assert.equal(schluessel(f2, g1.gemeldet).length, 1);
	assert.deepEqual(schluessel(f1, g1.gemeldet), []);
});

test('„Am Bahnhof“ an der Haltestelle, an der der geplante Bus abfährt: Der Bus steht in der Liste', async () => {
	const messen = async (fn) => ({ok: true, daten: await fn(new AbortController().signal)});
	const zug = {abschnitte: [{...leg('MEX 16', 'm1', false, 'C', 160, 'Q', 165), fussMin: 4, fussDanachMin: 14}]};
	const q = korrekturQuelle({messen, suchenZaehlen: async () => {}, verbindungen: async () => [planBus(), zug]}, H('L'),
		{meile: {uebergabe: C_ORT, halte: [C_ORT], haltestellen: haltestellen(reiseBus())}});
	const v = await q.verbindungen(H('K').id, 0, {halt: H('K'), sonstAlle: true});
	assert.deepEqual(v.map((x) => x.abschnitte[0].zug), ['Bus 932', 'MEX 16']);
});

test('„Am Bahnhof“ mit Fußweg zum Bus: Gewartet und gesucht wird weiter am Bahnhof, der Weg zählt ab der Eingabe', () => {
	const r0 = reiseBus(), l0 = lage(15, {jetzt: um(140)});
	const neu = {...r0.abschnitte[1], tripId: 'b2', zug: 'Bus 914', planAb: z(157), planAn: z(170)};
	const abschnitte = korrekturPlan(r0, l0, [neu], {...H('C'), seit: z(140)});
	assert.equal(abschnitte.at(-1).wartet.name, 'Bahnhof C');
	const laeufe = [laeufeBus(15)[0], {art: 'bus', halte: [halt('K', 157), halt('L', 170)], ausfall: false, echtzeit: true}].slice(-abschnitte.length);
	const [ort] = planLage({...r0, abschnitte}, laeufe, um(150)).orte;
	assert.deepEqual([ort.halt.name, ort.seit], ['Bahnhof C', z(140)]);
	// Auch, wenn es der ohnehin geplante Bus ist.
	assert.equal(korrekturPlan(r0, l0, [r0.abschnitte[1]], {...H('C'), seit: z(140)}).at(-1).wartet.name, 'Bahnhof C');
	assert.equal('wartet' in korrekturPlan(r0, l0, [{...neu, fussMin: undefined}], {...H('C'), seit: z(140)}).at(-1), false);
});

test('hält ein Bus zweimal an derselben Haltestelle, gilt die geplante Durchfahrt', () => {
	const lauf = {echtzeit: true, halte: [halt('R', 110), halt('S', 120), {...halt('R', 135), ab: z(139)}, halt('S', 150)]};
	const a = {zug: 'Bus 933', art: 'bus', von: H('R'), nach: H('S'), planAb: z(137), planAn: z(150)};
	assert.deepEqual(stellenImLauf(lauf.halte, a), {iAb: 2, iAn: 3});
	const p = abschnittLage(a, lauf, jetzt);
	assert.deepEqual([p.ab, p.an], [z(139), z(150)]);
	assert.deepEqual(stellenImLauf(lauf.halte, {...a, planAb: z(1), planAn: z(2)}), {iAb: 0, iAn: 1}, 'ohne passende Zeit die erste');
	assert.deepEqual(stellenImLauf(lauf.halte, {...a, von: H('Q')}).iAb, -1);
});

test('der Fußweg im Detail gehört zum kleinsten Puffer, auch vor dem zweiten Fahrzeug', () => {
	const s = [{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('RE 4', 'r4', false, 'B', 70, 'C', 95), busLeg('Bus 911', 'b9', 'K', 104, 'L', 118)]}]}];
	const l = lage(0, {s});
	assert.match(alternativeZeilen(l.alternativen[0], l).details, /^5 min Puffer, dazu 4 min zu Fuß/);
});

test('„Nur bis …“ nur, wenn der Plan über den Übergabebahnhof führt', () => {
	const zuFuss = {...reiseBus().abschnitte[0], nach: H('Q'), fussDanachMin: 14};
	const r = reiseBus({abschnitte: [zuFuss]});
	const l = berechne({reise: r, laeufe: [{...laeufeBus(0)[0], ausfall: true}], suchen: [{halt: H('Q'), zeit: z(30), verbindungen: []}], bahn: {}, verlauf: [], jetzt});
	assert.equal(ohneLetzteMeile(r), null);
	assert.equal(nurBisBahnhof({...l, letzteMeile: l.letzteMeile ?? {bahnhof: null}}), null);
});

test('Koordinaten aus dem Formular nur, wenn es sie gibt', () => {
	assert.equal(zielAusFormular({id: 'a', name: 'x', ort: '999,999'}).ort, undefined);
	assert.equal(verbindungAusSuche([roh({vonOrt: '91,9'})])[0].von.ort, undefined);
	assert.equal(verbindungAusSuche([roh({vonOrt: '48.7,-9.65'})])[0].von.ort, '48.7,-9.65');
});
