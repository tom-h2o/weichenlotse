import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, uebernehmen} from '../lib/lage.js';
import {uhr, ortszeit} from '../lib/zeit.js';
import {
	stufeVon, kopf, ankunftsKarte, zugbindungZeilen, ticketAnsicht, ZUGBINDUNG_NAH_MIN, ticketZustand, empfehlung, SCHNELLER_EMPFEHLEN_MIN,
	ohneBeantworteteFrage, anzeigeWechsel, suchpauseText, handlung, planAnzeige, alternativenLeer, alternativeZeilen, frageAnsicht, antwortZeile,
	GESPERRT_TITEL, nachErlaubnis, standZeile, STAND_ALT_MIN, QUELLEN, QUELLEN_LEGENDE, quelleAmHalt, verspaetungAmHalt, zwischenhalteText, HALT_FEHLT_TITEL,
	HALT_FEHLT_TEXT, ZUG_FEHLT_TEXT, zugFehltZeile, WOANDERS_KNOPF, woandersTexte, woandersKeinZug, woandersFehler, woandersGeaendert, woandersWahlZeile,
	woandersVerlauf, woandersSeite, woandersVerbindungZeilen, gebuchtAnsicht, andereOptionen, wechselZeilen, anzeigeTitel, spuren, umstiegBild,
	weiterStelle, ankunftZeilen, laufwegText, zugStoerung, zugOhneDaten, zusammen, zugVorbei, sonstZeile, sonstZiel, stelleLeer, auswege, verbindungZeile,
	alternativenRest, vorhersageBild, EIGENE_RECHNUNG, woandersTexteMitBus, WOANDERS_ZUSATZ, LEGENDE_TITEL
} from '../lib/deutung.js';
import {frageSchluessel} from '../lib/rueckfrage.js';
import {fortschritt} from '../lib/halt.js';
import {woerter} from '../lib/verkehr.js';
import {ZUSTAENDE, zustand} from './zustaende.js';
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

test('ankunftsKarte: pünktlich ohne „geplant“', () => {
	const k = ankunftsKarte(lageMit(reise(), laeufe(0)));
	assert.equal(k.puenktlich, true);
	assert.equal(k.geplantZeigen, false);
});

test('ankunftsKarte: verspätet zeigt „geplant“', () => {
	const k = ankunftsKarte(lageMit(reise(), laeufe(16)));
	assert.notEqual(k.rechts.zeit, k.geplant);
	assert.equal(k.puenktlich, false);
	assert.equal(k.geplantZeigen, true);
});

test('ankunftsKarte: offen zeigt „geplant“, nie pünktlich', () => {
	const l = lageMit(reise(), laeufe(16), []);
	const k = ankunftsKarte({...l, ankunft: {...l.ankunft, abweichungMin: 0}});
	assert.equal(k.rechts.art, 'offen');
	assert.equal(k.geplantZeigen, true);
	assert.equal(k.puenktlich, false);
});

test('ankunftsKarte: „geplant“ erst, wenn die angezeigte Uhrzeit abweicht', () => {
	const l = lageMit(reise(), laeufe(0));
	assert.equal(new Date(l.ankunft.plan).getUTCSeconds(), 0);
	const karte = (sekunden) => {
		const erwartet = new Date(new Date(l.ankunft.plan).getTime() + sekunden * 1000).toISOString();
		return ankunftsKarte({...l, ankunft: {...l.ankunft, erwartet, abweichungMin: 0}});
	};
	assert.equal(karte(20).geplantZeigen, false);
	assert.equal(karte(45).geplantZeigen, false);
	assert.equal(karte(60).geplantZeigen, true);
});

test('ankunftsKarte: „frühestens“ ist nie pünktlich', () => {
	const l = lageMit(reise(), laeufe(0));
	const k = ankunftsKarte({...l, ankunft: {...l.ankunft, geplatzt: true, erwartet: l.ankunft.plan, abweichungMin: 0}});
	assert.equal(k.rechts.art, 'fruehestens');
	assert.equal(k.puenktlich, false);
});

test('ankunftsKarte: ohne bekannte Abweichung nie pünktlich', () => {
	const l = lageMit(reise(), laeufe(0));
	for (const abweichungMin of [null, undefined]) {
		assert.equal(ankunftsKarte({...l, ankunft: {...l.ankunft, abweichungMin}}).puenktlich, false);
	}
});

test('ankunftsKarte: Rechnung über der Zeit, geplant plus Abweichung', () => {
	const spaet = ankunftsKarte(lageMit(reise(), laeufe(16)));
	assert.deepEqual(spaet.planZeile, {geplant: `geplant ${uhr(spaet.geplant)}`, abweichung: {text: `+${spaet.versatzMin} min`, art: 'spaet'}});
	const l = lageMit(reise(), laeufe(0));
	const frueh = ankunftsKarte({...l, ankunft: {...l.ankunft, erwartet: new Date(new Date(l.ankunft.plan).getTime() - 3 * 60000).toISOString(), abweichungMin: -3}});
	assert.deepEqual(frueh.planZeile.abweichung, {text: '−3 min', art: 'frueh'});
	assert.deepEqual(ankunftsKarte(l).planZeile, {geplant: null, abweichung: {text: 'pünktlich', art: 'puenktlich'}});
});

test('ankunftsKarte: offen oder ohne Versatz nur „geplant“', () => {
	const offen = ankunftsKarte(lageMit(reise(), laeufe(16), []));
	assert.deepEqual(offen.planZeile, {geplant: `geplant ${uhr(offen.geplant)}`, abweichung: null});
	const l = lageMit(reise(), laeufe(16));
	const ohne = ankunftsKarte({...l, ankunft: {...l.ankunft, abweichungMin: null}});
	assert.deepEqual(ohne.planZeile, {geplant: `geplant ${uhr(ohne.geplant)}`, abweichung: null});
});

test('ankunftsKarte: gleiche angezeigte Uhrzeit, keine Zeile', () => {
	const l = lageMit(reise(), laeufe(0));
	const k = ankunftsKarte({...l, ankunft: {...l.ankunft, erwartet: new Date(new Date(l.ankunft.plan).getTime() + 40000).toISOString(), abweichungMin: 1}});
	assert.equal(k.planZeile, null);
});

test('Halt fehlt: Titel und Zeile fürs Blatt', () => {
	assert.equal(HALT_FEHLT_TITEL, 'Halt');
	assert.equal(HALT_FEHLT_TEXT, 'Diesen Halt gibt es im aktuellen Plan nicht mehr.');
});

test('ankunftsKarte: gefährdet', () => {
	const l = lageMit(reise(), laeufe(14));
	const k = ankunftsKarte(l);
	assert.equal(k.rechts.art, 'erwartet');
	assert.equal(k.rechts.zeit, l.ankunft.erwartet);
	assert.equal(k.planB, `Falls es nicht klappt: RE 4 um ${uhr(z(165))}, an ${uhr(z(210))} (+30)`);
	assert.equal(k.kopf.text, 'Anschluss in Bahnhof C gefährdet (eigene Rechnung)');
});

test('ankunftsKarte: Plan B ohne ersten Zug zeigt nur die Ankunft', () => {
	const l = lageMit(reise(), laeufe(14));
	const {erster, ...planB} = l.ankunft.planB;
	assert.equal(ankunftsKarte({...l, ankunft: {...l.ankunft, planB}}).planB, `Falls es nicht klappt: frühestens ${uhr(z(210))} (+30)`);
});

test('kopf: Direktfahrt ohne Kopfwort', () => {
	const r = reise();
	r.abschnitte = [r.abschnitte[0]];
	r.zielHalt = H('C'); r.ankunft = z(120);
	assert.equal(kopf(lageMit(r, [laeufe(14)[0]], [])).text, null);
});

test('standZeile: immer der Stand, alt erst über der Schwelle, Fehler ohne Rohtext', () => {
	assert.equal(STAND_ALT_MIN, 7);
	assert.deepEqual(standZeile(z(30), Date.parse(z(36)), null), {text: `Stand ${uhr(z(30))}`, alt: false, fehler: null});
	assert.equal(standZeile(z(30), Date.parse(z(37)), null).alt, false);
	assert.equal(standZeile(z(30), Date.parse(z(38)), null).alt, true);
	assert.equal(standZeile(z(30), Date.parse(z(36)), 'ECONNRESET').fehler, 'Neuere Daten ließen sich gerade nicht laden.');
});

test('ankunftsKarte: nicht erreichbar', () => {
	const k = ankunftsKarte(lageMit(reise(), laeufe(16)));
	assert.equal(k.rechts.art, 'voraussichtlich');
	assert.equal(k.fallsErreicht, `${uhr(z(180))}, falls du den RE 2 noch bekommst`);
	assert.equal(k.rechts.zeit, z(210));
	assert.equal(k.versatzMin, 30);
	assert.equal(k.unter, 'mit RE 4 ab Bahnhof C ' + uhr(z(165)) + ' · noch nicht gewählt');
	assert.equal(k.planB, null);

	const q22 = ankunftsKarte(lageMit(reise(false), laeufe(16), sucheQ22()));
	assert.equal(q22.rechts.art, 'voraussichtlich');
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
	assert.equal(zz.deine.label, 'Am Ticketziel Bahnhof E');
	assert.equal(zz.deine.min, l.ticket.eigeneVersp);
	const deine = (eigeneVersp) => zugbindungZeilen({...l, ticket: {...l.ticket, eigeneVersp}}).deine.wert;
	assert.deepEqual([12, 0, -2, null].map(deine), ['+12 von 20 min', '±0 min', '−2 min', 'liegt nicht vor']);
	assert.equal(zz.bahn.wert, 'liegt nicht vor');
	assert.equal(zz.bahnFehlt, 'Bahn-Prognose fehlt');
	assert.equal(zz.bahn.label, 'RE 2 laut Bahn');
	assert.equal(zz.bahn.min, null);
	assert.ok(zz.erklaerung.startsWith('Freigegeben werden Fernzüge, wenn die Bahn die Zugbindung aufhebt'));

	const mitBahn = berechne({reise: reise(false), laeufe: laeufe(0), suchen: suchen(), bahn: {1: {plan: z(180), zeit: z(183)}}, verlauf: [], jetzt});
	assert.equal(zugbindungZeilen(mitBahn).bahn.min, 3);
	assert.equal(zugbindungZeilen(mitBahn).bahn.wert, '+3 von 20 min');
	assert.equal(zugbindungZeilen(mitBahn).bahnFehlt, null);

	const flex = lageMit(reise(true, 'flexpreis'), laeufe(0));
	assert.equal(zugbindungZeilen(flex), null);
});

test('ticketAnsicht', () => {
	const l = lageMit(reise(), laeufe(0));
	const t = (x) => ticketAnsicht({...l, ticket: {...l.ticket, ...x}});
	const teile = (a) => [a.voll, a.name, a.stand, a.zeile, a.offen, a.zielErreicht];
	assert.equal(ZUGBINDUNG_NAH_MIN, 15);
	assert.deepEqual(ticketAnsicht(l), {voll: false, zielErreicht: false, zeile: 'Zugbindung gilt', name: 'Zugbindung gilt', stand: null, offen: false});
	for (const eigeneVersp of [-3, null, 0]) assert.deepEqual([t({eigeneVersp}).zeile, t({eigeneVersp}).stand], ['Zugbindung gilt', null]);
	assert.deepEqual(teile(t({eigeneVersp: 12})), [false, 'Zugbindung gilt', 'jetzt +12, fällt ab +20 min', 'Zugbindung gilt · jetzt +12, fällt ab +20 min', false, false]);
	// Es zählt der größere Wert, auch in der eingeklappten Zeile.
	assert.equal(t({eigeneVersp: 3, bahnVersp: 12}).zeile, 'Zugbindung gilt · jetzt +12, fällt ab +20 min');
	// Ticket über die Grenze: Die Zeile nennt dessen Schwelle.
	assert.equal(t({eigeneVersp: 12, schwelle: 60}).stand, 'jetzt +12, fällt ab +60 min');
	assert.equal(t({eigeneVersp: 14}).voll, false);
	// Über der Strecke, nah an der Schwelle: dieselbe Zeile.
	assert.deepEqual(teile(t({eigeneVersp: 15})), [true, 'Zugbindung gilt', 'jetzt +15, fällt ab +20 min', 'Zugbindung gilt · jetzt +15, fällt ab +20 min', false, false]);
	assert.equal(t({eigeneVersp: 3, bahnVersp: 16}).voll, true);
	for (const zustand of ['pruefen', 'eigene']) assert.deepEqual(teile(t({zustand})), [true, 'Zugbindung womöglich aufgehoben', 'im DB Navigator prüfen', 'Zugbindung womöglich aufgehoben', false, false]);
	assert.deepEqual(teile(t({zustand: 'aufgehoben'})), [true, 'Zugbindung aufgehoben', 'Fernzüge frei', 'Zugbindung aufgehoben', false, false]);
	assert.deepEqual(teile(t({zustand: 'flex'})), [false, 'Flexpreis: keine Zugbindung', null, 'Flexpreis: keine Zugbindung', false, false]);
	for (const zustand of ['gilt', 'pruefen', 'aufgehoben', 'flex']) {
		const a = t({zustand, eigeneVersp: 25, zielErreicht: true, ziel: 'Bahnhof C'});
		assert.deepEqual([a.voll, a.zielErreicht, a.zeile, a.offen], [false, true, 'Ticketziel Bahnhof C erreicht. Den Rest der Reise deckt dieses Ticket nicht ab.', false]);
	}
});

test('ticketAnsicht: offen ist die Zeile nur, wenn hinter dem Schalter eine schnellere Verbindung wartet', () => {
	const l = zustand('nicht_erreichbar').lage;
	const a = ticketAnsicht(l);
	assert.deepEqual([a.voll, a.name, a.stand, a.offen], [true, 'Zugbindung womöglich aufgehoben', 'im DB Navigator prüfen', false]);
	const fallsFrei = {zuege: 'ICE 9', ab: z(75), ankunft: z(150), abweichungMin: -30};
	assert.equal(ticketAnsicht({...l, ankunft: {...l.ankunft, fallsFrei}}).offen, true);
	// Ist sie schon aufgehoben oder gilt sie, gibt es nichts zu prüfen.
	const sicher = zustand('sicher').lage;
	assert.equal(ticketAnsicht({...sicher, ankunft: {...sicher.ankunft, fallsFrei}}).offen, false);
	assert.equal(ticketAnsicht({...l, ticket: {...l.ticket, zustand: 'aufgehoben'}, ankunft: {...l.ankunft, fallsFrei}}).offen, false);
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

const text = (l) => empfehlung(l).text;
const anlass = (l) => empfehlung(l).anlass;
const weg = (min) => new Date(z(min)).getTime();

test('empfehlung: Rückfrage und Reiseende', () => {
	const l = lageMit(reise(), laeufe(0));
	assert.deepEqual(empfehlung({...l, frage: {text: 'Sitzt du im RE 2?'}}), {text: 'Sitzt du im RE 2?', zusatz: null, anlass: 'frage'});
	assert.deepEqual(empfehlung({...l, beendet: true}), {text: null, zusatz: null, anlass: null});
	assert.equal(SCHNELLER_EMPFEHLEN_MIN, 15);
});

test('empfehlung: eigener Zug fällt aus, man sitzt schon darin', () => {
	const fall = laeufe(0);
	fall[0] = {...fall[0], ausfall: true};
	const drin = () => ({...reise(), zustand: {unterwegs: ['t1']}});
	const e = empfehlung(lageMit(drin(), fall));
	assert.equal(e.text, `ICE 1 fällt aus. Nimm RE 4 um ${uhr(z(165))} ab Bahnhof C.`);
	assert.equal(e.anlass, 'ausfall');
	const ohne = empfehlung(lageMit(drin(), fall, []));
	assert.equal(ohne.text, 'ICE 1 fällt aus. Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.');
	assert.equal(ohne.anlass, 'keine_weiterfahrt');
});

test('empfehlung: Anschluss verpasst', () => {
	const l = lageMit(reise(), laeufe(25), [{halt: H('C'), zeit: z(139), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}], weg(140));
	const e = empfehlung(l);
	assert.equal(e.text, `RE 2 ist weg. Nimm RE 4 um ${uhr(z(165))} ab Bahnhof C.`);
	assert.equal(e.anlass, 'verpasst');
});

test('empfehlung: verpasst nennt den Zug des verpassten Umstiegs bei mehreren Umstiegen', () => {
	const l = laeufeZwei();
	l[1] = {...l[1], halte: [halt('B', 78), halt('C', 200, 25)]};
	const s = [{halt: H('C'), zeit: z(219), verbindungen: [{abschnitte: [leg('RB 9', 't9', false, 'C', 240, 'D', 270)]}]}];
	const lage = lageMit(reiseZwei(), l, s, weg(221));
	assert.deepEqual(lage.verpasst, {bahnhof: 'Bahnhof C'});
	const e = empfehlung(lage);
	assert.equal(e.text, `RB 8 ist weg. Nimm RB 9 um ${uhr(z(240))} ab Bahnhof C.`);
	assert.equal(e.anlass, 'verpasst');
	// Steht aktuell anderswo, zählt trotzdem der Umstieg am genannten Bahnhof.
	assert.equal(text({...lage, aktuell: 0}), e.text);
});

test('empfehlung: Halt fehlt', () => {
	const fehlt = laeufe(0);
	fehlt[0].halte = [halt('A', 0), halt('B', 60), {...halt('C', 120), ausfall: true, fehlt: true}];
	const s = [{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('RE 6', 't6', false, 'B', 80, 'E', 150)]}]}];
	const e = empfehlung(lageMit(reise(), fehlt, s));
	assert.equal(e.text, `ICE 1 hält laut Bahn nicht in Bahnhof C. In Bahnhof B aussteigen, dann RE 6 um ${uhr(z(80))}.`);
	assert.equal(e.anlass, 'halt_fehlt');
	assert.equal(empfehlung(lageMit(reise(), fehlt, [])).text, 'ICE 1 hält laut Bahn nicht in Bahnhof C. Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.');
});

test('empfehlung: nicht erreichbar', () => {
	const e = empfehlung(lageMit(reise(), laeufe(16)));
	assert.equal(e.text, `In Bahnhof C zum RE 2 gehen. Ist er weg: RE 4 um ${uhr(z(165))}.`);
	assert.equal(e.anlass, 'nicht_erreichbar');
	assert.equal(text(lageMit(reise(false), laeufe(16), sucheQ22())), `In Bahnhof C zum RE 2 gehen. Ist er weg: IC 7 um ${uhr(z(150))}, nach verpasstem Anschluss frei.`);
	const keine = empfehlung(lageMit(reise(), laeufe(16), []));
	assert.equal(keine.text, 'Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.');
	assert.equal(keine.anlass, 'keine_weiterfahrt');
});

test('empfehlung: gefährdet, Gleis nur wenn bekannt', () => {
	const l = lageMit(reise(), laeufe(12));
	assert.equal(text(l), 'In Bahnhof C zügig zum RE 2. 3 min zum Umsteigen.');
	assert.equal(anlass(l), 'gefaehrdet');
	const mitGleis = {...l, plan: l.plan.map((p, i) => i === 1 ? {...p, gleisAb: '4'} : p)};
	assert.equal(text(mitGleis), 'In Bahnhof C zügig zum RE 2, Gleis 4. 3 min zum Umsteigen.');
});

test('empfehlung: schneller', () => {
	const r = reise(true, 'flexpreis');
	const l = lageMit(r, laeufe(0));
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	assert.ok(ice.gewinnMin >= 15 && ice.erlaubt);
	const e = empfehlung(l);
	assert.equal(e.text, `Schneller: in Bahnhof B aussteigen, ICE 9 um ${uhr(z(75))}. An ${uhr(z(150))}, −30 statt ±0.`);
	assert.equal(e.anlass, 'schneller');
	// Steht man selbst am Ausstieg der Alternative.
	const amAusstieg = {...l, plan: l.plan.map((p, i) => i === 0 ? {...p, status: 'kommt', von: ice.ausstieg} : p)};
	assert.equal(text(amAusstieg), `Schneller: ab Bahnhof B ICE 9 um ${uhr(z(75))}. An ${uhr(z(150))}, −30 statt ±0.`);
	// Unter der Schwelle keine Empfehlung dieser Art.
	const knapp = {...l, alternativen: l.alternativen.map((o) => ({...o, gewinnMin: 14}))};
	assert.notEqual(anlass(knapp), 'schneller');
	const gesperrt = {...l, alternativen: l.alternativen.map((o) => ({...o, erlaubt: false}))};
	assert.notEqual(anlass(gesperrt), 'schneller');
});

test('empfehlung: abfahrt und warten', () => {
	const vor = lageMit(reise(), laeufe(0), suchen(), weg(-10));
	assert.equal(text(vor), `Um ${uhr(z(2))} in ICE 1 einsteigen.`);
	assert.equal(anlass(vor), 'abfahrt');
	const wartet = lageMit(reise(), laeufe(0), suchen(), weg(125));
	assert.equal(text(wartet), `In Bahnhof C auf RE 2 warten, ab ${uhr(z(135))}.`);
	assert.equal(anlass(wartet), 'warten');
});

test('empfehlung: sitzen bleiben', () => {
	const knapp = lageMit(reise(), laeufe(9));
	assert.equal(text(knapp), 'Bis Bahnhof C sitzen bleiben, dann zügig in RE 2. 6 min.');
	assert.equal(anlass(knapp), 'knapp');
	const sicher = lageMit(reise(), laeufe(0));
	assert.equal(text(sicher), 'Bis Bahnhof C sitzen bleiben, dann RE 2.');
	assert.equal(anlass(sicher), 'sicher');
	const r = reise();
	r.abschnitte = [r.abschnitte[1]];
	r.startHalt = H('C'); r.ankunft = z(180);
	const direkt = lageMit(r, [laeufe(0)[1]], [], weg(140));
	assert.equal(text(direkt), 'Bis Bahnhof E sitzen bleiben.');
});

test('empfehlung: Direktfahrt mit +14 bleibt sitzen', () => {
	const r = reise();
	r.abschnitte = [r.abschnitte[0]];
	r.zielHalt = H('C'); r.ankunft = z(120);
	const l = lageMit(r, [laeufe(14)[0]], []);
	assert.equal(text(l), 'Bis Bahnhof C sitzen bleiben.');
});

test('empfehlung: Zusatz Zugbindung prüfen (Q14)', () => {
	const l = lageMit(reise(), laeufe(14), sucheQ22());
	assert.equal(empfehlung(l).zusatz, null);
	const pruefen = {...l, ticket: {...l.ticket, zustand: 'pruefen'}};
	assert.equal(empfehlung(pruefen).zusatz, `Im DB Navigator prüfen, ob die Zugbindung aufgehoben ist. Dann wäre IC 7 um ${uhr(z(150))} schneller.`);
	const eigene = {...l, ticket: {...l.ticket, zustand: 'eigene'}};
	assert.ok(empfehlung(eigene).zusatz);
	const keiner = {...pruefen, ankunft: {...pruefen.ankunft, fallsFrei: null}};
	assert.equal(empfehlung(keiner).zusatz, null);
});

test('empfehlung: alte Lage ohne neue Felder', () => {
	const alt = {
		aktuell: 0, beendet: false, verpasst: null,
		ankunft: {plan: z(180), erwartet: z(180), abweichungMin: 0, ampel: 'unwahrscheinlich', geplatzt: false},
		plan: [
			{zug: 'ICE 1', ausfall: false, haltFehlt: false, status: 'läuft', nach: H('C'), umstieg: {bahnhof: H('C'), pufferMin: 2, ampel: 'unwahrscheinlich', verpasst: false, ausfall: false}},
			{zug: 'RE 2', ausfall: false, haltFehlt: false, umstieg: null, nach: H('E')},
		],
		ticket: {zustand: 'eigene'},
	};
	assert.doesNotThrow(() => empfehlung(alt));
	assert.equal(text(alt), 'In Bahnhof C zügig zum RE 2. 2 min zum Umsteigen.');
});

test('Anschlusszug fällt aus: Kopfwort und Empfehlung sagen es, nicht „zum RE 2 gehen“', () => {
	const fall = laeufe(0);
	fall[1] = {...fall[1], ausfall: true};
	const l = lageMit(reise(), fall);
	assert.equal(l.plan[0].umstieg.ausfall, true);
	assert.deepEqual(kopf(l), {text: 'RE 2 fällt aus', farbe: 'unwahrscheinlich'});
	const e = empfehlung(l);
	assert.equal(e.text, `RE 2 fällt aus. Nimm RE 4 um ${uhr(z(165))} ab Bahnhof C.`);
	assert.equal(e.anlass, 'ausfall');
	const ohne = empfehlung(lageMit(reise(), fall, []));
	assert.equal(ohne.text, 'RE 2 fällt aus. Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.');
	// Q22: Ein Fernzug, der erst danach frei ist, wird so genannt.
	assert.equal(text(lageMit(reise(false), fall, sucheQ22())), `RE 2 fällt aus. Nimm IC 7 um ${uhr(z(150))} ab Bahnhof C, nach verpasstem Anschluss frei.`);
});

test('empfehlung: Halt fehlt später, Weiterfahrt gehört zum früheren Bruch', () => {
	const l = laeufeZwei();
	// R 0 kommt 25 Minuten zu spät nach B: ICE 5 (ab 80) ist nicht zu erreichen. ICE 5 hält laut Bahn nicht in C.
	l[0] = {...l[0], halte: [halt('A', -2), halt('B', 60, 25)]};
	l[1] = {...l[1], halte: [halt('B', 78), halt('X', 150), {...halt('C', 200), ausfall: true, fehlt: true}]};
	const s = [{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('RB 9', 't9', false, 'B', 100, 'D', 270)]}]}];
	const lage = lageMit(reiseZwei(), l, s);
	assert.equal(lage.plan[1].haltFehlt, true);
	assert.equal(lage.ankunft.weiter.bahnhof.name, 'Bahnhof B');
	const e = empfehlung(lage);
	// RB 9 ersetzt den gebuchten ICE 5: Beim Sparpreis ist er frei, sobald der Anschluss verpasst ist.
	assert.equal(e.text, `In Bahnhof B zum ICE 5 gehen. Ist er weg: RB 9 um ${uhr(z(100))}, nach verpasstem Anschluss frei.`);
	assert.equal(e.anlass, 'nicht_erreichbar');
});

test('ohneBeantworteteFrage: beantwortet verschwindet die Frage, die Empfehlung kehrt zurück', () => {
	const l = {...lageMit(reise(), laeufe(12)), frage: {schluessel: 'RE 2@x', text: 'Sitzt du im RE 2?'}};
	assert.equal(ohneBeantworteteFrage(l, {}), l);
	assert.equal(ohneBeantworteteFrage(l, undefined), l);
	const ohne = ohneBeantworteteFrage(l, {'RE 2@x': 'nein'});
	assert.equal(ohne.frage, null);
	assert.equal(empfehlung(ohne).anlass, 'gefaehrdet');
	assert.equal(ohneBeantworteteFrage(undefined, {}), undefined);
});

test('empfehlung: alte Lage, schon gerissen, mit Weiterfahrt nur als Ankunft', () => {
	const alt = {
		aktuell: 0, beendet: false, verpasst: {bahnhof: 'Bahnhof C'},
		ankunft: {plan: z(180), erwartet: z(210), abweichungMin: 30, ampel: 'unwahrscheinlich', geplatzt: true, hinweis: 'Anschluss in Bahnhof C verpasst, schnellste Alternative: RE 4'},
		plan: [
			{zug: 'ICE 1', ausfall: false, haltFehlt: false, status: 'fertig', nach: H('C'), umstieg: {bahnhof: H('C'), pufferMin: -5, ampel: 'unwahrscheinlich', verpasst: true, ausfall: false}},
			{zug: 'RE 2', ausfall: false, haltFehlt: false, umstieg: null, nach: H('E')},
		],
		ticket: {zustand: 'aufgehoben'},
	};
	assert.equal(text(alt), `RE 2 ist weg. Die Weiterfahrt steht unten, frühestens an ${uhr(z(210))}.`);
	// Ohne erwartete Ankunft hatte auch die alte Lage keine Weiterfahrt.
	assert.equal(text({...alt, ankunft: {...alt.ankunft, erwartet: null}}), 'RE 2 ist weg. Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.');
	// Neue Lagen ohne Weiterfahrt (weiter: null) sagen es wie bisher.
	assert.equal(text({...alt, ankunft: {...alt.ankunft, weiter: null}}), 'RE 2 ist weg. Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.');
});

test('anzeigeWechsel: Kopfwort wie auf der Seite, auch der Schritt von gefährdet zu nicht erreichbar', () => {
	const runde = (l, m) => ({...l, zeit: z(m), zug: l.plan[l.aktuell].zug, plan: l.plan.map(({halte, ...p}) => p)});
	const ruhig = runde(lageMit(reise(), laeufe(0)), 30);
	const gefahr = runde(lageMit(reise(), laeufe(12)), 35);
	const gleich = runde(lageMit(reise(), laeufe(12)), 40);
	// Gleiche Zahlen, aber der Umstieg ist jetzt nicht erreichbar.
	const schlimmer = {...gleich, zeit: z(45), plan: gleich.plan.map((p, i) => i === 0 ? {...p, umstieg: {...p.umstieg, stufe: 'nicht_erreichbar', stufeOhneTrend: 'nicht_erreichbar'}} : p)};
	const zeilen = anzeigeWechsel([ruhig, gefahr, gleich, schlimmer]);
	assert.deepEqual(zeilen.map((x) => x.zeit), [z(30), z(35), z(45)]);
	assert.deepEqual(zeilen.map((x) => x.kopf.text), ['Anschluss sicher', 'Anschluss in Bahnhof C gefährdet (eigene Rechnung)', 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar (eigene Rechnung)']);
	assert.equal(zeilen[1].kopf.farbe, 'unwahrscheinlich');
	assert.equal(zeilen[0].ticket, 'gilt');
	// Gespeichertes eigene heißt prüfen.
	assert.equal(anzeigeWechsel([{...ruhig, ticket: {zustand: 'eigene'}}])[0].ticket, 'pruefen');
	// Ohne Plan (sehr alte Zeile): keine Ausnahme, Farbe aus der Ampel.
	assert.deepEqual(anzeigeWechsel([{zeit: z(30), ankunft: {erwartet: z(180), ampel: 'knapp'}}])[0].kopf, {text: null, farbe: 'knapp'});
});

const wechsel = (mehr = {}) => ({zeit: z(30), erwartet: z(180), abweichungMin: 0, zugVersp: 0, zug: 'ICE 1', kopf: {text: 'Anschluss sicher', farbe: 'sicher'}, ticket: 'gilt', ...mehr});

test('wechselZeilen: die erste Zeile zeigt alles, was vorhanden ist', () => {
	assert.deepEqual(wechselZeilen([wechsel()]), [{zeit: z(30), kopf: {text: 'Anschluss sicher', farbe: 'sicher'}, unten: [`Ankunft ${uhr(z(180))} (±0)`, 'ICE 1 ±0', 'Zugbindung gilt']}]);
	// Fehlendes bleibt weg.
	assert.deepEqual(wechselZeilen([wechsel({erwartet: null, abweichungMin: null, zugVersp: null, ticket: null})])[0].unten, []);
});

test('wechselZeilen: darunter nur, was sich zur Zeile davor geändert hat', () => {
	const unten = (mehr) => wechselZeilen([wechsel(), wechsel({zeit: z(35), ...mehr})])[1].unten;
	assert.deepEqual(unten({erwartet: z(194), abweichungMin: 14}), [`Ankunft ${uhr(z(194))} (+14)`]);
	assert.deepEqual(unten({ticket: 'aufgehoben'}), ['Zugbindung aufgehoben']);
	assert.deepEqual(unten({zugVersp: 9}), ['ICE 1 +9']);
	assert.deepEqual(unten({zug: 'RE 2'}), ['RE 2 ±0']);
	assert.deepEqual(unten({kopf: {text: 'Anschluss in Fulda knapp', farbe: 'knapp'}}), []);
	// Eine Ankunft, die es nicht mehr gibt, heißt „offen“.
	assert.deepEqual(unten({erwartet: null, abweichungMin: null}), ['Ankunft offen']);
});

test('wechselZeilen: leere Liste; der Titel zählt die Wechsel', () => {
	assert.deepEqual(wechselZeilen([]), []);
	assert.deepEqual(anzeigeTitel(3), {titel: 'Was die App angezeigt hat', wort: '3 Wechsel'});
});

test('suchpauseText: von wann die Alternativen sind und ab wann wieder gesucht wird', () => {
	const o = (min) => ({stand: z(min)});
	assert.equal(suchpauseText({suchpause: false, alternativen: [o(0)]}), null);
	assert.equal(suchpauseText({alternativen: []}), null);
	const t = suchpauseText({suchpause: true, alternativen: [o(10)], weitere: [o(3), o(10)]});
	assert.ok(t.includes(`zwischen ${uhr(z(3))} und ${uhr(z(10))} Uhr`), t);
	assert.match(t, /Ab 0 Uhr wird wieder gesucht/);
	assert.ok(suchpauseText({suchpause: true, alternativen: [o(10)]}).includes(`von ${uhr(z(10))} Uhr`));
	assert.match(suchpauseText({suchpause: true, alternativen: [], weitere: []}), /Ab 0 Uhr/);
	assert.doesNotMatch(t, /unten/, 'sie können auch oben am Umstieg stehen');
});

// Verpasst in C: nur noch der RE 4 fährt weiter.
const verpasst = () => lageMit(reise(), laeufe(25), [{halt: H('C'), zeit: z(139), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}], weg(140));

test('handlung: verpasst', () => {
	const l = verpasst();
	assert.deepEqual(handlung(l), {optionId: l.ankunft.weiter.optionId, zug: 'RE 4', text: 'RE 4 nehmen', zweit: false});
});

test('handlung: nicht erreichbar und Ausfall', () => {
	// Der Satz schickt zuerst zum RE 2: Der Knopf ist der zweite Weg und sagt das.
	const nicht = handlung(lageMit(reise(), laeufe(16)));
	assert.equal(nicht.text, 'Gleich RE 4 nehmen');
	assert.equal(nicht.zweit, true);
	const fall = laeufe(0);
	fall[0] = {...fall[0], ausfall: true};
	const aus = handlung(lageMit({...reise(), zustand: {unterwegs: ['t1']}}, fall));
	assert.equal(aus.text, 'RE 4 nehmen');
	assert.equal(aus.zweit, false);
});

test('handlung: Halt fehlt', () => {
	const fehlt = laeufe(0);
	fehlt[0].halte = [halt('A', 0), halt('B', 60), {...halt('C', 120), ausfall: true, fehlt: true}];
	const s = [{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('RE 6', 't6', false, 'B', 80, 'E', 150)]}]}];
	const l = lageMit(reise(), fehlt, s);
	assert.equal(empfehlung(l).anlass, 'halt_fehlt');
	assert.deepEqual(handlung(l), {optionId: l.ankunft.weiter.optionId, zug: 'RE 6', text: 'RE 6 nehmen', zweit: false});
});

test('handlung: schneller', () => {
	const l = lageMit(reise(true, 'flexpreis'), laeufe(0));
	const ice = l.alternativen.find((o) => o.abschnitte[0].zug === 'ICE 9');
	const h = handlung(l);
	assert.equal(h.zug, 'ICE 9');
	assert.equal(h.optionId, ice.id);
});

test('handlung: keine', () => {
	assert.equal(handlung(lageMit(reise(), laeufe(0))), null, 'sicher');
	assert.equal(handlung(lageMit(reise(), laeufe(12))), null, 'gefährdet');
	assert.equal(handlung({...verpasst(), frage: {text: 'Sitzt du im RE 4?'}}), null, 'Rückfrage offen');
	assert.equal(handlung(lageMit(reise(false), laeufe(16), sucheQ22())), null, 'erst nach verpasstem Anschluss frei');
	assert.equal(handlung({...verpasst(), alternativen: [], weitere: []}), null, 'Option nicht in der Lage');
});

const verpassteLage = () => lageMit(reise(), laeufe(25), [{halt: H('C'), zeit: z(139), verbindungen: [{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]}]}], weg(140));
const mitAnschlussStatus = (l, status) => ({...l, plan: l.plan.map((p, i) => i === 1 ? {...p, status} : p)});

test('umstiegBild: Anschluss fällt erst am Ausstieg aus, nach seiner Abfahrt: nicht „vorbei“', () => {
	const fall = laeufe(0);
	fall[1] = {...fall[1], halte: [fall[1].halte[0], {...fall[1].halte[1], ausfall: true}]};
	const l = lageMit(reise(), fall, suchen(), weg(140));
	assert.equal(l.plan[1].status, 'läuft');
	assert.equal(l.plan[0].umstieg.ausfall, true);
	assert.equal(umstiegBild(l, 0).wort, 'fällt aus');
});

test('umstiegBild: an der Bruchstelle eines ausgefallenen eigenen Zugs keine Vorhersage', () => {
	const fall = laeufe(0);
	fall[0] = {...fall[0], ausfall: true};
	for (const zustand of [{}, {unterwegs: ['t1']}]) {
		const l = lageMit({...reise(), zustand}, fall);
		assert.equal(planAnzeige(l).bruch, 0);
		assert.equal(umstiegBild(l, 0).wort, 'unklar');
	}
});

test('planAnzeige: verpasst dämpft die Züge danach', () => {
	const a = planAnzeige(verpassteLage());
	assert.equal(a.bruch, 0);
	assert.deepEqual(a.abschnitte[0], {imPlan: true, vermerk: null, fahrt: true});
	assert.deepEqual(a.abschnitte[1], {imPlan: false, vermerk: 'nicht mehr im Plan', fahrt: false});
	assert.equal(a.vorschlag, `Vorgeschlagen: RE 4 ab Bahnhof C ${uhr(z(165))}, an ${uhr(z(210))} · noch nicht gewählt`);
});

test('planAnzeige: Ausfall und fehlender Halt reißen den Plan', () => {
	const eigener = laeufe(0);
	eigener[0] = {...eigener[0], ausfall: true};
	const anschluss = laeufe(0);
	anschluss[1] = {...anschluss[1], ausfall: true};
	const fehlt = laeufe(0);
	fehlt[0].halte[2] = {...fehlt[0].halte[2], ausfall: true, fehlt: true};
	for (const l of [eigener, anschluss, fehlt]) {
		const a = planAnzeige(lageMit(reise(), l));
		assert.equal(a.bruch, 0);
		assert.deepEqual(a.abschnitte.map((x) => x.imPlan), [true, false]);
	}
	assert.equal(planAnzeige({...lageMit(reise(), anschluss), beendet: true}).bruch, null);
});

test('planAnzeige: mehrere Züge der Weiterfahrt mit Komma', () => {
	const v = verpassteLage();
	const l = {...v, ankunft: {...v.ankunft, weiter: {...v.ankunft.weiter, zuege: ['RE 4', 'S 5']}}};
	assert.match(planAnzeige(l).vorschlag, /^Vorgeschlagen: RE 4, S 5 ab Bahnhof C /);
});

test('planAnzeige: nur errechnet nicht erreichbar dämpft nichts', () => {
	const a = planAnzeige(lageMit(reise(), laeufe(16)));
	assert.equal(a.bruch, null);
	assert.ok(a.abschnitte.every((x) => x.imPlan && x.vermerk === null));
	assert.equal(a.vorschlag, null);
});

test('planAnzeige: Plan hält', () => {
	const l = lageMit(reise(), laeufe(0));
	assert.deepEqual(planAnzeige(l).abschnitte.map((x) => x.fahrt), l.plan.map((p) => p.status === 'läuft' && !p.ausfall));
	assert.deepEqual(planAnzeige(l).abschnitte.map((x) => x.fahrt), [true, false]);
});

const ice9 = (l) => [...l.alternativen, ...l.weitere].find((o) => o.abschnitte[0].zug === 'ICE 9');

test('alternativenLeer', () => {
	const l = lageMit(reise(), laeufe(0));
	assert.deepEqual(l.alternativen.map((o) => o.erlaubt), [false], 'nur der gesperrte ICE 9');
	assert.equal(alternativenLeer(l), 'Keine schnellere Verbindung. Du bist richtig unterwegs.');
	assert.equal(alternativenLeer(lageMit(reise(true, 'flexpreis'), laeufe(0))), null);
	assert.equal(alternativenLeer(lageMit(reise(), laeufe(16), [])), 'Keine Weiterfahrt gefunden.');
	assert.equal(alternativenLeer({...l, inGefahr: true}), 'Keine erlaubte Weiterfahrt gefunden.');
	assert.equal(alternativenLeer({...l, frage: {art: 'umstieg', zug: 'RE 2', text: 'Sitzt du im RE 2?'}}), 'Erst die Frage oben beantworten, dann rechnet die App weiter.');
});

test('ankunftsKarte: Vorbehalt während der Rückfrage', () => {
	const l = lageMit(reise(), laeufe(12));
	const mit = (art) => ankunftsKarte({...l, frage: {art, zug: 'RE 2', text: 'Sitzt du im RE 2?'}});
	assert.equal(mit('umstieg').unter, 'falls du im RE 2 sitzt');
	assert.equal(mit('weiter').unter, ankunftsKarte(l).unter);
	const gerissen = lageMit(reise(), laeufe(16));
	assert.equal(ankunftsKarte({...gerissen, frage: {art: 'umstieg', zug: 'RE 2'}}).unter, ankunftsKarte(gerissen).unter);
});

test('alternativeZeilen: Ziel, Versatz, Puffer und eigene Ankunft', () => {
	const l = lageMit(reise(), laeufe(0));
	const x = alternativeZeilen(ice9(l), l);
	assert.equal(x.an, `an Bahnhof E ${uhr(z(150))}`);
	assert.equal(x.versatzMin, -30);
	assert.equal(x.details, '15 min Puffer');
	assert.equal(x.eigen, `Du bist um ${uhr(z(60))} in Bahnhof B`);
	// Alte Optionen ohne versatzMin: gegen die Plan-Ankunft gerechnet.
	const {versatzMin, ...ohne} = ice9(l);
	assert.equal(alternativeZeilen(ohne, l).versatzMin, -30);
});

test('alternativeZeilen: Zusätze in der Detailzeile', () => {
	const l = lageMit(reise(), laeufe(0));
	const o = ice9(l);
	const details = (mehr, lage = l) => alternativeZeilen({...o, ...mehr}, lage).details;
	assert.equal(details({stufe: 'knapp', letzte: true}), '15 min Puffer · letzte gefundene Verbindung heute');
	assert.equal(details({stufe: 'sicher', letzte: true}), '15 min Puffer');
	assert.equal(details({zusatzUmstiege: 1}), '15 min Puffer · 1 zusätzlicher Umstieg');
	assert.equal(details({stufe: 'knapp', letzte: true, zusatzUmstiege: 2, folge: {spaeterMin: 40}}, {...l, zeit: z(45)}),
		`15 min Puffer · 2 zusätzliche Umstiege · bei verpasstem Anschluss 40 min später · letzte gefundene Verbindung heute · gefunden um ${uhr(z(30))}`);
	assert.equal(details({}, {...l, zeit: z(40)}), `15 min Puffer · gefunden um ${uhr(z(30))}`);
	assert.equal(details({}, {...l, zeit: z(39)}), '15 min Puffer');
});

test('alternativeZeilen: am Bahnhof, an dem man steht', () => {
	const l = lageMit(reise(), laeufe(0));
	const x = alternativeZeilen({...ice9(l), seit: z(145), ausstieg: H('C')}, l);
	assert.equal(x.eigen, `Du bist seit ${uhr(z(145))} in Bahnhof C`);
});

test('frageAnsicht: nach einem Umstieg mit Grund und zwei Antworten', () => {
	const frage = {art: 'umstieg', zug: 'RE 2', bahnhof: 'Bahnhof C', ab: z(135), text: 'Sitzt du im RE 2?'};
	assert.deepEqual(frageAnsicht(frage), {
		text: 'Sitzt du im RE 2?',
		kontext: `RE 2 ist um ${uhr(z(135))} abgefahren, der Umstieg war unsicher. Mit deiner Antwort rechnet die App weiter.`,
		ja: 'Ja, drin', nein: 'Nein, noch in Bahnhof C', anders: 'Anderer Zug …',
		feld: 'z. B. RE 4', feldLabel: 'Anderer Zug', uebernehmen: 'Übernehmen',
	});
});

test('frageAnsicht: nach der Weiterfahrt', () => {
	assert.equal(frageAnsicht({art: 'weiter', zug: 'RE 4', ab: z(165)}).kontext,
		`Nach dem verpassten Anschluss war RE 4 um ${uhr(z(165))} die Weiterfahrt. Mit deiner Antwort rechnet die App weiter.`);
});

test('frageAnsicht: ohne bekannte Abfahrt ohne Uhrzeit', () => {
	assert.equal(frageAnsicht({art: 'umstieg', zug: 'RE 2'}).kontext, 'RE 2 ist abgefahren, der Umstieg war unsicher. Mit deiner Antwort rechnet die App weiter.');
	assert.equal(frageAnsicht({art: 'weiter', zug: 'RE 4'}).kontext, 'Nach dem verpassten Anschluss war RE 4 die Weiterfahrt. Mit deiner Antwort rechnet die App weiter.');
});

test('frageAnsicht: Bahnhof als Name oder Objekt, ohne Bahnhof nur „Nein“', () => {
	const mitBahnhof = (bahnhof) => frageAnsicht({art: 'umstieg', zug: 'RE 2', bahnhof}).nein;
	assert.equal(mitBahnhof({name: 'Bahnhof C'}), 'Nein, noch in Bahnhof C');
	assert.equal(mitBahnhof(null), 'Nein');
});

test('ZUG_FEHLT_TEXT: Eingabe getrimmt und auf 20 Zeichen gekürzt, mit oder ohne Bahnhof', () => {
	assert.equal(ZUG_FEHLT_TEXT('RE 7', 'Kassel-Wilhelmshöhe'), 'RE 7 fährt in keiner gefundenen Verbindung ab Kassel-Wilhelmshöhe. Wähle unten.');
	assert.equal(ZUG_FEHLT_TEXT('  RE 7 ', null), 'RE 7 fährt in keiner gefundenen Verbindung. Wähle unten.');
	assert.equal(ZUG_FEHLT_TEXT('ABCDEFGHIJKLMNOPQRSTUVWXY', 'Bahnhof C'), 'ABCDEFGHIJKLMNOPQRST… fährt in keiner gefundenen Verbindung ab Bahnhof C. Wähle unten.');
	assert.equal(ZUG_FEHLT_TEXT('ABCDEFGHIJKLMNOPQRST', 'Bahnhof C'), 'ABCDEFGHIJKLMNOPQRST fährt in keiner gefundenen Verbindung ab Bahnhof C. Wähle unten.');
});

test('zugFehltZeile: nur mit nicht leerer Eingabe, Bahnhof aus dem verpassten Anschluss', () => {
	const lage = {verpasst: {bahnhof: 'Bahnhof C'}, alternativen: [{id: 'x'}]};
	assert.equal(zugFehltZeile(lage, 'RE 7'), 'RE 7 fährt in keiner gefundenen Verbindung ab Bahnhof C. Wähle unten.');
	assert.equal(zugFehltZeile({verpasst: null, weitere: [{id: 'x'}]}, 'RE 7'), 'RE 7 fährt in keiner gefundenen Verbindung. Wähle unten.');
	assert.equal(zugFehltZeile({...lage, alternativen: []}, 'RE 7'), 'RE 7 fährt in keiner gefundenen Verbindung ab Bahnhof C.', 'nichts zu wählen');
	for (const z of [undefined, null, '', '   ', ['RE 7', 'RE 8']]) assert.equal(zugFehltZeile(lage, z), null, String(z));
});

const lageAntwort = (status = 'läuft', mehr = {}) => ({zeit: z(150), plan: [{zug: 'R 0', status: 'fertig'}, {zug: 'RE 2', status, ab: z(135)}], ...mehr});

test('antwortZeile: nach einem Umstieg, bis der Zug angekommen ist', () => {
	const zustand = {fragen: {k: {art: 'umstieg', zug: 'RE 2', ab: z(135)}}, antworten: {k: 'ja'}};
	assert.deepEqual(antwortZeile(zustand, lageAntwort()), {schluessel: 'k', text: 'Du sitzt im RE 2.', aendern: true});
	assert.equal(antwortZeile({...zustand, antworten: {k: 'nein'}}, lageAntwort()).text, 'Du bist nicht im RE 2.');
	assert.equal(antwortZeile(zustand, lageAntwort('fertig')), null);
	assert.equal(antwortZeile(zustand, {zeit: z(150), plan: []}), null);
	assert.equal(antwortZeile(zustand, lageAntwort('läuft', {frage: {schluessel: 'x'}})), null);
	assert.equal(antwortZeile({...zustand, antworten: {}}, lageAntwort()), null);
	assert.equal(antwortZeile({}, lageAntwort()), null);
	assert.equal(antwortZeile(undefined, lageAntwort()), null);
});

test('antwortZeile: nach der Weiterfahrt', () => {
	const fragen = {w: {art: 'weiter', zug: 'RE 4', ab: z(145), ankunft: z(210)}};
	const imPlan = (status) => ({zeit: z(220), plan: [{zug: 'RE 4', status}]});
	const ja = {fragen, antworten: {w: 'ja'}};
	assert.deepEqual(antwortZeile(ja, imPlan('läuft')), {schluessel: 'w', text: 'Du sitzt im RE 4.', aendern: false});
	assert.equal(antwortZeile(ja, imPlan('fertig')), null);
	const nein = {fragen, antworten: {w: 'nein'}};
	assert.deepEqual(antwortZeile(nein, lageAntwort()), {schluessel: 'w', text: 'Du bist nicht im RE 4.', aendern: true});
	assert.equal(antwortZeile(nein, {...lageAntwort(), zeit: z(215)}), null);
});

test('antwortZeile: „Du sitzt im …“ nach der Weiterfahrt nur, solange der Zug im Plan steht', () => {
	const fragen = {w: {art: 'weiter', zug: 'RE 4', ab: z(145), ankunft: z(210)}};
	const ja = {fragen, antworten: {w: 'ja'}};
	assert.equal(antwortZeile(ja, {zeit: z(150), plan: [{zug: 'RE 4', status: 'läuft'}]}).text, 'Du sitzt im RE 4.');
	// Zurück zur gebuchten Verbindung: RE 4 steht nicht mehr im Plan.
	assert.equal(antwortZeile(ja, lageAntwort()), null);
});

test('antwortZeile: bei zwei Antworten zählt die spätere Abfahrt', () => {
	const fragen = {spaet: {art: 'weiter', zug: 'RE 4', ab: z(145), ankunft: z(210)}, frueh: {art: 'umstieg', zug: 'RE 2', ab: z(135)}};
	for (const antworten of [{spaet: 'nein', frueh: 'ja'}, {frueh: 'ja', spaet: 'nein'}]) {
		assert.equal(antwortZeile({fragen, antworten}, lageAntwort()).schluessel, 'spaet');
	}
});

const zuege = (liste) => liste.map((o) => o.abschnitte[0].zug);

test('nachErlaubnis: sichere Reise', () => {
	const {erlaubt, gesperrt} = nachErlaubnis(lageMit(reise(), laeufe(0)).alternativen);
	assert.deepEqual(erlaubt, []);
	assert.deepEqual(zuege(gesperrt), ['ICE 9']);
	assert.equal(GESPERRT_TITEL, 'Nur ohne Zugbindung');
});

test('nachErlaubnis: erlaubte behalten die Ordnung, nicht erlaubte nach Ankunft', () => {
	const o = (id, erlaubt, min) => ({id, erlaubt, ankunft: z(min)});
	const {erlaubt, gesperrt} = nachErlaubnis([o(1, true, 300), o(2, false, 250), o(3, true, 200), o(4, false, 220)]);
	assert.deepEqual(erlaubt.map((x) => x.id), [1, 3]);
	assert.deepEqual(gesperrt.map((x) => x.id), [4, 2]);
});

test('alternativeZeilen: nicht erlaubt', () => {
	const l = lageMit(reise(), laeufe(0));
	const x = alternativeZeilen(nachErlaubnis(l.alternativen).gesperrt[0], l);
	assert.equal(x.grund, 'Mit diesem Ticket nicht erlaubt: Zugbindung gilt');
	assert.deepEqual(x.knopf, {text: 'Trotzdem nehmen (Ticket gilt nicht)', zweit: true});
	assert.equal(x.ausstieg, `Aussteigen in Bahnhof B, an ${uhr(z(60))}`);
});

test('alternativeZeilen: erlaubt', () => {
	const l = lageMit(reise(), laeufe(0));
	const o = l.weitere.find((x) => x.abschnitte[0].zug === 'RE 4');
	const x = alternativeZeilen(o, l);
	assert.equal(x.grund, null);
	assert.deepEqual(x.knopf, {text: 'Die nehme ich', zweit: false});
	assert.equal(x.ausstieg, null);
	assert.equal(alternativeZeilen({...o, vermerk: 'x', erlaubt: true}, l).grund, 'x');
});

test('nachErlaubnis: erst nach verpasstem Anschluss frei', () => {
	const l = lageMit(reise(false), laeufe(16), sucheQ22());
	const ic = nachErlaubnis(l.alternativen).gesperrt.find((o) => o.abschnitte[0].zug === 'IC 7');
	assert.ok(ic);
	assert.match(alternativeZeilen(ic, l).grund, /frei, sobald der Anschluss verpasst ist$/);
});

test('QUELLEN: die Zeichen in Worten', () => {
	assert.deepEqual(QUELLEN, {db: 'Bahn', transitous: 'Transitous', geschaetzt: 'geschätzt', fahrplan: 'Fahrplan'});
});

test('QUELLEN_LEGENDE: die Erklärung der Fußzeile', () => {
	assert.equal(QUELLEN_LEGENDE, 'Zeichen an den Zeiten: „Bahn“ ist die Prognose der Deutschen Bahn. „Transitous“ ist Echtzeit von Transitous. „geschätzt“ ist aus den Halten davor und danach gerechnet. „Fahrplan“ heißt: ohne Echtzeit. „eigene Rechnung“ hat die App selbst gerechnet.');
});

test('quelleAmHalt: an jedem Halt', () => {
	assert.equal(quelleAmHalt({quelle: 'db'}, {quelle: 'db'}), 'db');
	assert.equal(quelleAmHalt({quelle: 'db'}, {quelle: 'transitous'}), 'db');
	// Alte Lagen ohne Quelle am Halt: kein Zeichen.
	assert.equal(quelleAmHalt({}, {quelle: 'db'}), null);
});

test('verspaetungAmHalt: Minuten gegen den Plan, an jedem Halt für sich', () => {
	assert.equal(verspaetungAmHalt({plan: z(60), zeit: z(72)}), 12);
	assert.equal(verspaetungAmHalt({plan: z(60), zeit: z(57)}), -3);
	// Pünktlich: nichts. Dann steht die Zeit allein, wie bisher.
	assert.equal(verspaetungAmHalt({plan: z(60), zeit: z(60)}), null);
	// Wie auf der Uhr abgelesen: Sekunden zählen nicht, sonst stünde „+1 min“ hinter zwei gleichen Uhrzeiten.
	const mitSekunden = new Date(new Date(z(60)).getTime() + 40_000).toISOString();
	assert.equal(verspaetungAmHalt({plan: z(60), zeit: mitSekunden}), null);
	// Ohne Zeit oder ohne Plan, und am Halt, der entfällt: nichts.
	assert.equal(verspaetungAmHalt({plan: z(60), zeit: null}), null);
	assert.equal(verspaetungAmHalt({zeit: z(60)}), null);
	assert.equal(verspaetungAmHalt({plan: z(60), zeit: z(72), ausfall: true}), null);
});

test('zwischenhalteText: Einzahl und Mehrzahl, mit und ohne Richtung', () => {
	assert.equal(zwischenhalteText(1, null), '1 Zwischenhalt');
	assert.equal(zwischenhalteText(3, 'Köln'), '3 Zwischenhalte, Richtung Köln');
});

test('Ich bin woanders: Knopf und Blatt', () => {
	assert.equal(WOANDERS_KNOPF, 'Ich bin woanders');
	// Unter der Überschrift „Am Bahnhof“ heißt das Feld „Bahnhof“: Zweimal dasselbe Wort sagt nicht, was hineingehört.
	assert.deepEqual([woandersTexte.bahnhofLabel, woandersTexteMitBus.bahnhofLabel], ['Bahnhof', 'Bahnhof oder Haltestelle']);
	assert.deepEqual([WOANDERS_ZUSATZ, LEGENDE_TITEL], ['Zug oder Bahnhof berichtigen', 'Was die Zeichen an den Zeiten heißen']);
	assert.deepEqual(woandersTexte, {titel: 'Wo bist du?', imZug: 'Im Zug', amBahnhof: 'Am Bahnhof', bahnhofLabel: 'Bahnhof', feldLabel: 'Zug', feld: 'z. B. RE 4',
		eingestiegen: 'Eingestiegen in', uebernehmen: 'Übernehmen'});
	assert.equal(woandersFehler, 'Die Fahrplanauskunft antwortet gerade nicht. Dein Plan bleibt, wie er ist.');
	// Hat sich die Reise zwischen Runde und Speichern geändert: kein Satz über die Auskunft.
	assert.equal(woandersGeaendert, 'Die Reise hat sich gerade geändert. Bitte noch einmal versuchen.');
});

test('woandersKeinZug: Eingabe gekürzt wie beim Rückfrage-Feld', () => {
	assert.equal(woandersKeinZug('RE 4', 'Stuttgart', 'Friedrichshafen'), 'RE 4 ist ab Stuttgart nicht in Richtung Friedrichshafen gefahren.');
	assert.equal(woandersKeinZug('  RE 4 ', {name: 'Stuttgart Hbf'}, {name: 'Friedrichshafen Stadt'}), 'RE 4 ist ab Stuttgart Hbf nicht in Richtung Friedrichshafen Stadt gefahren.');
	assert.equal(woandersKeinZug('ABCDEFGHIJKLMNOPQRSTUVWXY', 'Ulm', 'Lindau'), 'ABCDEFGHIJKLMNOPQRST… ist ab Ulm nicht in Richtung Lindau gefahren.');
	assert.equal(woandersKeinZug('RE 4', null, 'Lindau'), 'RE 4 ist nicht in Richtung Lindau gefahren.');
	// Ohne Zugnamen (Auswahl, Zuglauf ohne Namen): „Der Zug“.
	assert.equal(woandersKeinZug(null, 'Ulm', 'Lindau'), 'Der Zug ist ab Ulm nicht in Richtung Lindau gefahren.');
	assert.equal(woandersKeinZug('  ', 'Ulm', 'Lindau'), 'Der Zug ist ab Ulm nicht in Richtung Lindau gefahren.');
	// Das Rückfrage-Feld kürzt unverändert.
	assert.equal(ZUG_FEHLT_TEXT('ABCDEFGHIJKLMNOPQRSTUVWXY', null), 'ABCDEFGHIJKLMNOPQRST… fährt in keiner gefundenen Verbindung. Wähle unten.');
});

test('woandersWahlZeile: Zug, Richtung, Einstieg und Abfahrt (Echtzeit vor Plan)', () => {
	const k = {zug: 'RE 4', richtung: 'Friedrichshafen', ab: z(34), planAb: z(30)};
	assert.equal(woandersWahlZeile(k, 'Stuttgart'), `RE 4, Richtung Friedrichshafen · ab Stuttgart ${uhr(z(34))}`);
	assert.equal(woandersWahlZeile({...k, ab: null}, {name: 'Stuttgart'}), `RE 4, Richtung Friedrichshafen · ab Stuttgart ${uhr(z(30))}`);
	assert.equal(woandersWahlZeile({...k, richtung: null}, null), `RE 4 · ab ${uhr(z(34))}`);
});

test('woandersVerlauf: Eintrag im Verlauf nach einer Korrektur', () => {
	assert.equal(woandersVerlauf({art: 'zug', zug: 'RE 4', halt: 'Stuttgart'}), 'Korrigiert: im RE 4 ab Stuttgart');
	assert.equal(woandersVerlauf({art: 'bahnhof', halt: 'Ulm'}), 'Korrigiert: am Bahnhof Ulm');
	assert.equal(woandersVerlauf({}), 'Korrigiert');
});

test('Ich bin woanders: Texte der Seite', () => {
	assert.deepEqual(woandersSeite, {
		ungeprueft: 'Richtung nicht geprüft', wahlTitel: 'Welche Fahrt?', zeigen: 'Verbindungen zeigen',
		ohneHalt: 'Wähle den Bahnhof aus den Vorschlägen.', stattdessen: 'Stattdessen „Am Bahnhof“ wählen',
		keineVerbindung: 'Von dort keine passende Verbindung gefunden.', keinBahnhof: 'Keinen Bahnhof mit diesem Namen gefunden.',
		sucht: 'Sucht …', wirdUebernommen: 'Wird übernommen …', nichtBeobachtet: 'Diese Reise wird gerade nicht beobachtet.',
		nochmal: 'Nochmal versuchen',
	});
});

test('woandersVerbindungZeilen: Ankunft, Abweichung zum Plan, Umstiege, erlaubt oder gesperrt', () => {
	const v = {abschnitte: [
		{zug: 'RE 4', planAb: z(10), ab: z(12), planAn: z(60), an: z(62)},
		{zug: 'RB 92', planAb: z(70), ab: null, planAn: z(100), an: z(104)},
	]};
	const lage = {ankunft: {plan: z(90)}};
	assert.deepEqual(woandersVerbindungZeilen(v, {erlaubt: true, vermerk: null}, lage, 'Lindau'), {
		an: `an Lindau ${uhr(z(104))}`, versatzMin: 14, umstiege: '1 Umstieg', grund: null, wort: null,
		knopf: {text: 'Die nehme ich', zweit: false},
	});
	const gesperrt = woandersVerbindungZeilen({abschnitte: [{...v.abschnitte[0], an: null}]}, {erlaubt: false, vermerk: 'Zugbindung gilt'}, null, 'Ulm');
	assert.deepEqual(gesperrt, {
		an: `an Ulm ${uhr(z(60))}`, versatzMin: null, umstiege: 'ohne Umstieg', grund: 'Mit diesem Ticket nicht erlaubt: Zugbindung gilt',
		wort: 'nicht erlaubt', knopf: {text: 'Trotzdem nehmen (Ticket gilt nicht)', zweit: true},
	});
	assert.equal(woandersVerbindungZeilen({abschnitte: [...v.abschnitte, v.abschnitte[1]]}, {erlaubt: true, vermerk: 'nur Nahverkehr'}, lage, 'X').umstiege, '2 Umstiege');
	assert.equal(woandersVerbindungZeilen(v, {erlaubt: true, vermerk: 'nur Nahverkehr'}, lage, 'X').grund, 'nur Nahverkehr');
});

// ---------- Rückblick: Die gebuchte Fahrt ----------
// Das Beispiel aus dem Entwurf: ICE 105 Stuttgart → Ulm, Umstieg, RE 4 Ulm → Friedrichshafen. Zeiten in deutscher Ortszeit.
const L = (h, m) => ortszeit(2027, 2, 3, h, m).toISOString();
const SG = {id: 'x_s', name: 'Stuttgart Hbf'}, UG = {id: 'de-DELFI_de:08421:1008', name: 'Ulm Hbf'}, FG = {id: 'x_f', name: 'Friedrichshafen Stadt'};
const zugE = (mehr) => ({tripId: null, quelleAb: 'transitous', quelleAn: 'transitous', ausfall: false, haltFehlt: false, ersatz: null, fest: true, abFest: true, ...mehr});
const ICE105 = (mehr = {}) => zugE({zug: 'ICE 105', von: SG, nach: UG, planAb: L(14, 2), ab: L(14, 5), planAn: L(14, 58), an: L(15, 9), ...mehr});
const RE4G = (mehr = {}) => zugE({zug: 'RE 4', von: UG, nach: FG, planAb: L(15, 4), ab: L(15, 6), planAn: L(16, 18), an: L(16, 21), ...mehr});
const plan105 = [
	{zug: 'ICE 105', von: SG, nach: UG, planAb: L(14, 2), planAn: L(14, 58)},
	{zug: 'RE 4', von: UG, nach: FG, planAb: L(15, 4), planAn: L(16, 18)},
];
const IC2013 = {zug: 'IC 2013', von: UG, nach: FG, planAb: L(15, 30), planAn: L(16, 35)};
const weiterRE4 = (mehr = {}) => ({
	fuer: {index: 1, halt: 'de-DELFI_de:08421:1008', ab: L(15, 9)},
	abschnitte: [zugE({zug: 'RE 4', von: UG, nach: FG, planAb: L(16, 4), ab: L(16, 4), planAn: L(17, 18), an: L(17, 19)})],
	umstiege: [], ankunft: L(17, 19), unbestimmt: false, angekommen: true, ...mehr,
});
const bruchUlm = (mehr = {}) => ({index: 1, art: 'umstieg', bahnhof: UG, ab: L(15, 9), offen: false, ...mehr});
const umstiegUlm = (mehr = {}) => ({bahnhof: UG, planMin: 6, istMin: -3, stufe: 'nicht_erreichbar', gehalten: false, fest: true, ...mehr});
// Gewechselt in Ulm: statt RE 4 der IC 2013, angekommen 16:40.
const beispiel = (mehr = {}) => ({
	zuege: [ICE105(), RE4G()], umstiege: [umstiegUlm()], abweichung: 1, bruch: bruchUlm(),
	weiter: weiterRE4(), suchen: 1, fertig: true, ...mehr,
});
const reiseBeispiel = (mehr = {}) => ({
	abschnitte: [plan105[0], IC2013], planUrsprung: plan105, status: 'beendet', ankunft: L(16, 18), zustand: {ankunft: L(16, 40)}, ...mehr,
});
const texte = (a) => a.ergebnis.zeilen.map((z) => z.text);
// Ohne Wechsel, alles pünktlich.
const puenktlich = (mehr = {}) => ({
	zuege: [ICE105({ab: L(14, 2), an: L(14, 58)}), RE4G({ab: L(15, 4), an: L(16, 18)})],
	umstiege: [umstiegUlm({istMin: 6, stufe: 'sicher', gehalten: true})], abweichung: -1, bruch: null, weiter: null, suchen: 0, fertig: true, ...mehr,
});
const reiseOhneWechsel = (mehr = {}) => ({abschnitte: plan105, planUrsprung: plan105, status: 'beendet', ankunft: L(16, 18), zustand: {ankunft: L(16, 18)}, ...mehr});

test('gebuchtAnsicht: pünktlich ohne Wechsel – Züge, Umstieg, „hat gehalten“, kein Vergleich, kein Weiterkommen', () => {
	const a = gebuchtAnsicht({eintrag: puenktlich(), reise: reiseOhneWechsel(), ankunft: L(16, 18), protokoll: []});
	assert.deepEqual(a.zuege.map(({zug, strecke, geplant, tatsaechlich, bruch, gewechselt}) => ({zug, strecke, geplant, tatsaechlich, bruch, gewechselt})), [
		{zug: 'ICE 105', strecke: 'Stuttgart Hbf – Ulm Hbf', geplant: '14:02 – 14:58', tatsaechlich: '14:02 – 14:58', bruch: null, gewechselt: null},
		{zug: 'RE 4', strecke: 'Ulm Hbf – Friedrichshafen Stadt', geplant: '15:04 – 16:18', tatsaechlich: '15:04 – 16:18', bruch: null, gewechselt: null},
	]);
	assert.equal(a.zuege[0].umstieg.text, 'Umstieg Ulm Hbf: 6 min geplant · 6 min tatsächlich');
	assert.equal(a.zuege[1].umstieg, null);
	assert.equal(a.weiter, null);
	assert.deepEqual(texte(a), ['Die gebuchte Fahrt hat gehalten.']);
	assert.equal(a.hinweis, null);
});

test('gebuchtAnsicht: ohne Wechsel verspätet – „hat gehalten“ und die Abweichung', () => {
	const e = puenktlich({zuege: [ICE105({ab: L(14, 2), an: L(14, 58)}), RE4G()]});
	assert.deepEqual(texte(gebuchtAnsicht({eintrag: e, reise: reiseOhneWechsel(), ankunft: L(16, 21), protokoll: []})),
		['Die gebuchte Fahrt hat gehalten.', 'Mit der gebuchten Fahrt: 16:21 (+3 min)']);
});

test('gebuchtAnsicht: Beispiel aus dem Entwurf – Bruch, Weiterkommen, Wechsel, Vergleich', () => {
	const a = gebuchtAnsicht({eintrag: beispiel(), reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.deepEqual(a.zuege.map(({zug, geplant, tatsaechlich, bruch, gewechselt}) => ({zug, geplant, tatsaechlich, bruch, gewechselt})), [
		{zug: 'ICE 105', geplant: '14:02 – 14:58', tatsaechlich: '14:05 – 15:09', bruch: null, gewechselt: null},
		{zug: 'RE 4', geplant: '15:04 – 16:18', tatsaechlich: '15:06 – 16:21', bruch: 'Anschluss verpasst', gewechselt: 'hier bist du gewechselt: IC 2013 ab Ulm Hbf'},
	]);
	assert.equal(a.zuege[0].umstieg.text, 'Umstieg Ulm Hbf: 6 min geplant · −3 min tatsächlich');
	assert.equal(a.weiter.titel, 'So wärst du weitergekommen');
	assert.deepEqual(a.weiter.zeilen.map((z) => z.text), ['RE 4 Ulm Hbf 16:04 – Friedrichshafen Stadt 17:19']);
	assert.deepEqual(texte(a), ['Mit der gebuchten Fahrt: 17:19 (+61 min)', 'Tatsächlich angekommen: 16:40 (+22 min)', 'Durch das Umplanen 39 min früher']);
	assert.equal(a.hinweis, null);
});

test('gebuchtAnsicht: Differenz später und gleich', () => {
	const r = reiseBeispiel();
	assert.equal(texte(gebuchtAnsicht({eintrag: beispiel(), reise: r, ankunft: L(17, 31), protokoll: []})).at(-1), 'Durch das Umplanen 12 min später');
	assert.equal(texte(gebuchtAnsicht({eintrag: beispiel(), reise: r, ankunft: L(17, 19), protokoll: []})).at(-1), 'Gleich schnell wie die gebuchte Fahrt');
});

test('gebuchtAnsicht: angenommene Ankunft trägt „(angenommen)“, auch aus dem Protokoll', () => {
	const a = gebuchtAnsicht({eintrag: beispiel(), reise: reiseBeispiel(), ankunft: L(16, 40), angenommen: true, protokoll: []});
	assert.equal(texte(a)[1], 'Tatsächlich angekommen: 16:40 (+22 min) (angenommen)');
	const p = [{zeit: L(16, 50), art: 'angekommen', daten: {ankunft: L(16, 40), angenommen: true}}];
	assert.equal(texte(gebuchtAnsicht({eintrag: beispiel(), reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: p}))[1], 'Tatsächlich angekommen: 16:40 (+22 min) (angenommen)');
});

test('gebuchtAnsicht: unbestimmt – Satz statt Weiterkommen und Vergleich', () => {
	const a = gebuchtAnsicht({eintrag: beispiel({weiter: null, ohneSuche: true}), reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.equal(a.weiter, null);
	assert.deepEqual(texte(a), ['Wann du mit der gebuchten Fahrt angekommen wärst, ließ sich nicht bestimmen.']);
	// Riss auch das Weiterkommen: ebenso.
	const b = gebuchtAnsicht({eintrag: beispiel({weiter: weiterRE4({unbestimmt: true, angekommen: false})}), reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.deepEqual(texte(b), ['Wann du mit der gebuchten Fahrt angekommen wärst, ließ sich nicht bestimmen.']);
});

test('gebuchtAnsicht: noch offen – „wird noch verfolgt“ statt einer Zeit, solange die Reise nicht beendet ist', () => {
	const offen = beispiel({fertig: false, weiter: weiterRE4({angekommen: false})});
	const laeuft = reiseBeispiel({status: 'bereit', zustand: {ankunft: L(16, 40), eigeneReiseFertig: true}});
	const a = gebuchtAnsicht({eintrag: offen, reise: laeuft, ankunft: L(16, 40), protokoll: []});
	assert.deepEqual(texte(a), ['Mit der gebuchten Fahrt: wird noch verfolgt']);
	assert.ok(a.weiter, 'das Weiterkommen steht schon da');
	// Offene Bruchstelle: ebenso.
	const b = gebuchtAnsicht({eintrag: beispiel({fertig: false, weiter: null, suchen: 0, bruch: bruchUlm({offen: true})}), reise: laeuft, ankunft: null, protokoll: []});
	assert.deepEqual(texte(b), ['Mit der gebuchten Fahrt: wird noch verfolgt']);
	assert.equal(b.zuege[1].bruch, 'Anschluss voraussichtlich verpasst');
});

test('gebuchtAnsicht: beendete Reise gilt als abgeschlossen – nie „wird noch verfolgt“, ungesicherte Ankunft als Prognose', () => {
	const offen = beispiel({fertig: false, weiter: weiterRE4({angekommen: false})});
	const a = gebuchtAnsicht({eintrag: offen, reise: reiseBeispiel({status: 'beendet'}), ankunft: L(16, 40), protokoll: []});
	assert.deepEqual(texte(a), ['Mit der gebuchten Fahrt: 17:19 Prognose (+61 min)', 'Tatsächlich angekommen: 16:40 (+22 min)', 'Durch das Umplanen 39 min früher']);
	assert.equal(a.ergebnis.zeilen[0].zusatz, 'Prognose');
	// Ohne Weiterkommen bei offener Bruchstelle: nicht zu bestimmen.
	const b = gebuchtAnsicht({eintrag: beispiel({fertig: false, weiter: null, suchen: 0, bruch: bruchUlm({offen: true})}), reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.deepEqual(texte(b), ['Wann du mit der gebuchten Fahrt angekommen wärst, ließ sich nicht bestimmen.']);
});

test('gebuchtAnsicht: Zeiten aus dem Fahrplan tragen „laut Fahrplan“, ungesicherte Zeiten „Prognose“', () => {
	const e = beispiel({
		zuege: [ICE105(), RE4G({quelleAb: 'fahrplan', ab: L(15, 4), fest: false})],
		weiter: weiterRE4({abschnitte: [zugE({zug: 'RE 4', von: UG, nach: FG, planAb: L(16, 4), ab: L(16, 4), planAn: L(17, 18), an: L(17, 18), quelleAn: 'fahrplan'})], ankunft: L(17, 18)}),
	});
	const a = gebuchtAnsicht({eintrag: e, reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.deepEqual(a.zuege[0].lautFahrplan, {ab: false, an: false});
	assert.deepEqual(a.zuege[1].lautFahrplan, {ab: true, an: false});
	assert.equal(a.zuege[0].prognose, false);
	assert.equal(a.zuege[1].prognose, true);
	// Wie bei den Umstiegen: Die Zeile heißt „tatsächlich“ oder, solange sie nicht feststeht, „Prognose“.
	assert.equal(a.zuege[0].istWort, 'tatsächlich');
	assert.equal(a.zuege[1].istWort, 'Prognose');
	assert.equal(a.weiter.zeilen[0].istWort, 'tatsächlich');
	assert.deepEqual(a.weiter.zeilen[0].lautFahrplan, {ab: false, an: true});
	assert.equal(texte(a)[0], 'Mit der gebuchten Fahrt: 17:18 laut Fahrplan (+60 min)');
});

test('gebuchtAnsicht: eigener Weg – auf der gebuchten Fahrt geblieben, an der Bruchstelle weiter ohne Suche', () => {
	const e = beispiel({abweichung: -1, weiter: null, suchen: 0});
	const a = gebuchtAnsicht({eintrag: e, reise: reiseOhneWechsel({zustand: {ankunft: L(16, 55)}}), ankunft: L(16, 55), protokoll: []});
	assert.equal(a.zuege[1].bruch, 'Anschluss verpasst');
	assert.equal(a.weiter, null);
	assert.deepEqual(texte(a), ['Ab Ulm Hbf bist du deinen eigenen Weg weitergefahren.']);
});

test('gebuchtAnsicht: Ausfall – „fällt aus“ bzw. „hält nicht in …“ an der Bruchstelle', () => {
	const aus = beispiel({zuege: [ICE105(), RE4G({ausfall: true})], umstiege: [umstiegUlm({istMin: -3, gehalten: null})], bruch: {index: 1, art: 'ausfall', bahnhof: UG, ab: L(15, 9), offen: false}});
	const a = gebuchtAnsicht({eintrag: aus, reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.equal(a.zuege[1].bruch, 'fällt aus');
	assert.equal(a.zuege[1].tatsaechlich, null);
	const nicht = beispiel({zuege: [ICE105(), RE4G({ausfall: true, haltFehlt: true})], bruch: {index: 1, art: 'ausfall', bahnhof: UG, ab: L(15, 9), offen: false}});
	assert.equal(gebuchtAnsicht({eintrag: nicht, reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []}).zuege[1].bruch, 'hält nicht in Friedrichshafen Stadt');
	// Endet unterwegs: bis zum letzten bedienten Halt.
	const unterwegs = beispiel({zuege: [ICE105(), RE4G({ausfall: true, ersatz: {id: 'x_b', name: 'Biberach (Riß)', an: L(15, 40)}})], bruch: {index: 1, art: 'ausfall', bahnhof: {id: 'x_b', name: 'Biberach (Riß)'}, ab: L(15, 40), offen: false}});
	const u = gebuchtAnsicht({eintrag: unterwegs, reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []}).zuege[1];
	assert.deepEqual([u.bruch, u.tatsaechlich, u.notiz], ['fällt aus', '15:06 – 15:40', 'fuhr nur bis Biberach (Riß)']);
});

test('gebuchtAnsicht: Weiterkommen für eine andere Bruchstelle zählt nicht', () => {
	const e = beispiel({weiter: weiterRE4({fuer: {index: 1, halt: 'de-DELFI_de:08421:1008', ab: L(15, 30)}}), suchen: 1});
	const a = gebuchtAnsicht({eintrag: e, reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.equal(a.weiter, null);
	assert.doesNotMatch(texte(a).join(' '), /17:19/);
});

test('gebuchtAnsicht: „Anderer Zug“ ohne geänderten Plan zeigt den Wechsel am gefragten Zug', () => {
	const p = [{zeit: L(15, 10), art: 'antwort', daten: {schluessel: frageSchluessel('RE 4', L(15, 4)), zug: 'RE 4', antwort: 'nein', anders: true}}];
	const a = gebuchtAnsicht({eintrag: puenktlich(), reise: reiseOhneWechsel(), ankunft: L(16, 18), protokoll: p});
	assert.equal(a.zuege[1].gewechselt, 'hier bist du gewechselt: in einen anderen Zug');
	const zurueck = [...p, {zeit: L(15, 12), art: 'antwort-zurueck', daten: {schluessel: frageSchluessel('RE 4', L(15, 4)), zug: 'RE 4'}}];
	assert.equal(gebuchtAnsicht({eintrag: puenktlich(), reise: reiseOhneWechsel(), ankunft: L(16, 18), protokoll: zurueck}).zuege[1].gewechselt, null);
});

test('gebuchtAnsicht: „Anderer Zug“ meint den gefragten, nicht einen gleichnamigen davor', () => {
	const eintrag = puenktlich({zuege: [ICE105({zug: 'RE 4', ab: L(14, 2), an: L(14, 58)}), RE4G({ab: L(15, 4), an: L(16, 18)})]});
	const plan = plan105.map((x) => ({...x, zug: 'RE 4'}));
	const a = gebuchtAnsicht({eintrag, reise: reiseOhneWechsel({abschnitte: plan, planUrsprung: plan}), ankunft: L(16, 18),
		protokoll: [{zeit: L(15, 10), art: 'antwort', daten: {schluessel: frageSchluessel('RE 4', L(15, 4)), zug: 'RE 4', antwort: 'nein', anders: true}}]});
	assert.deepEqual(a.zuege.map((x) => x.gewechselt), [null, 'hier bist du gewechselt: in einen anderen Zug']);
});

test('gebuchtAnsicht: alte Reise ohne Eintrag – Züge aus planUrsprung mit den Zeiten der letzten Lage, Satz, kein Vergleich', () => {
	const lage = {plan: [
		{...plan105[0], ab: L(14, 5), an: L(15, 9), quelleAb: 'db', quelleAn: 'transitous'},
		{...plan105[1], ab: L(15, 4), an: L(16, 18), echtzeit: false},
	]};
	const a = gebuchtAnsicht({eintrag: null, reise: reiseOhneWechsel({status: 'beendet'}), ankunft: L(16, 18), protokoll: [], letzteLage: lage});
	assert.deepEqual(a.zuege.map((z) => [z.zug, z.tatsaechlich, z.lautFahrplan]), [
		['ICE 105', '14:05 – 15:09', {ab: false, an: false}],
		['RE 4', '15:04 – 16:18', {ab: true, an: true}],
	]);
	assert.equal(a.zuege[0].umstieg.text, 'Umstieg Ulm Hbf: 6 min geplant · −5 min tatsächlich');
	assert.equal(a.hinweis, 'Für diese Reise wurde die gebuchte Fahrt noch nicht mitverfolgt.');
	assert.deepEqual(texte(a), []);
	assert.equal(a.weiter, null);
	assert.ok(a.zuege.every((z) => !z.bruch && !z.prognose));
});

test('gebuchtAnsicht: alte Reise nach Wechsel nimmt lage.gebucht, ohne Lage und ohne planUrsprung laut Fahrplan', () => {
	const lage = {plan: [{...plan105[0], ab: L(14, 5), an: L(15, 9)}, {...IC2013}], gebucht: {zuege: [
		{...plan105[0], ab: L(14, 5), an: L(15, 9), quelleAb: 'transitous', quelleAn: 'transitous'},
		{...plan105[1], ab: L(15, 6), an: L(16, 21), quelleAb: 'transitous', quelleAn: 'transitous'},
	]}};
	const a = gebuchtAnsicht({eintrag: null, reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: [], letzteLage: lage});
	assert.deepEqual(a.zuege.map((z) => z.tatsaechlich), ['14:05 – 15:09', '15:06 – 16:21']);
	assert.equal(a.zuege[1].gewechselt, 'hier bist du gewechselt: IC 2013 ab Ulm Hbf');
	const b = gebuchtAnsicht({eintrag: null, reise: {abschnitte: plan105, status: 'beendet', zustand: {}}, ankunft: null, protokoll: [], letzteLage: null});
	assert.deepEqual(b.zuege.map((z) => [z.zug, z.tatsaechlich, z.lautFahrplan]), [
		['ICE 105', '14:02 – 14:58', {ab: true, an: true}],
		['RE 4', '15:04 – 16:18', {ab: true, an: true}],
	]);
	assert.equal(b.hinweis, 'Für diese Reise wurde die gebuchte Fahrt noch nicht mitverfolgt.');
});

test('andereOptionen: „bisheriger Plan“ steht nicht mehr unter „Andere Optionen“', () => {
	const verfolgt = [{name: 'bisheriger Plan', zuege: ['RE 4']}, {name: 'IC 2013', zuege: ['IC 2013']}];
	assert.deepEqual(andereOptionen(verfolgt).map((e) => e.name), ['IC 2013']);
	assert.deepEqual(andereOptionen(undefined), []);
});

// ICE 1173 und MEX16 am 24.12.2026: Der Anschluss riss um Sekunden, gefahren wurde genau der Zug, mit dem es auch ohne
// Umplanen weitergegangen wäre. Transitous kannte ihn anders (11:00) als die Bahn (11:05).
test('gebuchtAnsicht: derselbe Zug wie im gefahrenen Plan hat dieselben Zeiten und Namen', () => {
	const sek = (iso, s) => new Date(Date.parse(iso) + s * 1000).toISOString();
	const HU = {id: 'de-DELFI_de:08421:1008', name: 'Hauptbahnhof'};
	const RE4B = {zug: 'RE 4', von: UG, nach: FG, planAb: L(16, 4), planAn: L(17, 18)};
	const e = beispiel({
		zuege: [ICE105({an: sek(L(15, 6), 40)}), RE4G()], umstiege: [umstiegUlm({istMin: -1})], bruch: bruchUlm({ab: L(15, 9)}),
		weiter: weiterRE4({abschnitte: [zugE({...RE4B, von: HU, ab: L(16, 4), an: sek(L(17, 18), 5)})], ankunft: sek(L(17, 18), 5)}),
	});
	const gefahren = {...RE4B, ab: L(16, 9), an: sek(L(17, 18), 50), quelleAb: 'db', quelleAn: 'transitous', gefunden: true};
	const a = gebuchtAnsicht({eintrag: e, reise: reiseBeispiel({abschnitte: [plan105[0], RE4B]}), ankunft: gefahren.an, protokoll: [], letzteLage: {plan: [gefahren]}});
	assert.equal(a.weiter.zeilen[0].strecke, 'Ulm Hbf – Friedrichshafen Stadt');
	assert.equal(a.weiter.zeilen[0].tatsaechlich, '16:09 – 17:18');
	assert.deepEqual(texte(a), ['Mit der gebuchten Fahrt: 17:18 (+60 min)', 'Tatsächlich angekommen: 17:18 (+60 min)', 'Gleich schnell wie die gebuchte Fahrt']);
	assert.equal(a.zuege[0].umstieg.tatsaechlich, '0 min');
	assert.equal(a.zuege[0].umstieg.reisst, true);
});

test('gebuchtAnsicht: ein anderer Weg weiter bekommt die Namen des Plans', () => {
	const w = weiterRE4();
	const a = gebuchtAnsicht({eintrag: beispiel({weiter: {...w, abschnitte: [{...w.abschnitte[0], von: {id: 'de-DELFI_de:08421:1008', name: 'Hauptbahnhof'}}]}}), reise: reiseBeispiel(), ankunft: L(16, 40), protokoll: []});
	assert.equal(a.weiter.zeilen[0].strecke, 'Ulm Hbf – Friedrichshafen Stadt');
});

// ---------- Stellwerk: Gleis, Umstieg, Ausweg ----------

const lageVon = (name) => zustand(name).lage;
const mitLage = ZUSTAENDE.filter((s) => s.lage);
// Eine Lage mit geändertem Zug i.
const mitZug = (lage, i, mehr) => ({...lage, plan: lage.plan.map((p, k) => k === i ? {...p, ...mehr} : p)});
const mitUmstieg = (lage, i, mehr) => mitZug(lage, i, {umstieg: {...lage.plan[i].umstieg, ...mehr}});

test('spuren: links, was gebucht ist, rechts, was nicht', () => {
	const von = (name) => spuren(lageVon(name).plan, zustand(name).reise.planUrsprung);
	assert.deepEqual(von('sicher'), [0, 0]);
	assert.deepEqual(von('gewaehlt_gerissen'), [0, 1]);
	assert.deepEqual(von('gewaehlt_fahrbar'), [0, 1], 'früher ausgestiegen bleibt links');
	assert.deepEqual(von('zurueck_gebucht'), [1, 0]);
	assert.deepEqual(spuren(lageVon('gewaehlt_gerissen').plan, undefined), [0, 0]);
});

test('umstiegBild: jede Zeile der Tabelle', () => {
	const bild = (lage, i = 0) => { const {minuten, wort, zeichen, sprich} = umstiegBild(lage, i); return [minuten, wort, zeichen, sprich]; };
	assert.deepEqual(bild(lageVon('verpasst')), ['10 min', 'zu spät', 'kreuz', '10 Minuten zu spät, verpasst']);
	assert.deepEqual(bild(lageVon('verpasst_nein')), ['1 min', 'verpasst', 'kreuz', '1 Minute, verpasst']);
	const bestaetigt = mitUmstieg(lageVon('gefaehrdet'), 0, {bestaetigt: true, stufe: 'sicher'});
	assert.deepEqual(bild(bestaetigt), ['3 min', 'geschafft', 'haken', '3 Minuten, geschafft']);
	assert.equal(umstiegBild(bestaetigt, 0).notiz, 'laut deiner Antwort');
	assert.deepEqual(bild(lageVon('rueckfrage')), ['1 min', 'offen', null, '1 Minute, offen']);
	assert.equal(umstiegBild(lageVon('rueckfrage'), 0).notiz, 'Rückfrage oben');
	assert.deepEqual(bild(mitZug(lageVon('wartet'), 1, {status: 'läuft'})), ['15 min', 'vorbei', null, '15 Minuten, vorbei']);
	assert.deepEqual(bild(lageVon('ausfall_anschluss')), [null, 'fällt aus', 'kreuz', 'Anschluss fällt aus']);
	assert.equal(umstiegBild(lageVon('ausfall_anschluss'), 0).notiz, null, 'ohne Minuten gibt es keine eigene Rechnung');
	assert.deepEqual(bild(lageVon('ausfall_start')), [null, 'unklar', null, 'unklar']);
	assert.deepEqual(bild(mitUmstieg(lageVon('sicher'), 0, {pufferMin: null, stufe: 'unbekannt', ampel: 'unbekannt'})), [null, 'unklar', null, 'unklar']);
	assert.deepEqual(bild(lageVon('nicht_erreichbar')), ['8 min', 'zu spät', 'kreuz', '8 Minuten zu spät, voraussichtlich nicht erreichbar']);
	assert.deepEqual(bild(lageVon('halt_fehlt')), ['15 min', 'nicht erreichbar', 'kreuz', '15 Minuten, nicht erreichbar']);
	assert.deepEqual(bild(lageVon('gefaehrdet')), ['3 min', 'gefährdet', 'rot', '3 Minuten, gefährdet']);
	assert.deepEqual(bild(lageVon('knapp')), ['5 min', 'knapp', 'gelb', '5 Minuten, knapp']);
	assert.deepEqual(bild(lageVon('sicher')), ['15 min', 'sicher', 'gruen', '15 Minuten, sicher']);
	// „eigene Rechnung“ ist ein Schild am Stand, kein Zusatz in der Notiz mehr. Push und Verlauf sagen es weiter im Satz.
	assert.deepEqual([umstiegBild(lageVon('sicher'), 0).notiz, umstiegBild(lageVon('sicher'), 0).eigen], [null, true]);
	assert.equal(EIGENE_RECHNUNG, 'eigene Rechnung');
	assert.equal(umstiegBild(lageVon('ausfall_anschluss'), 0).eigen, false, 'ohne Minuten gibt es keine eigene Rechnung');
	assert.equal(kopf(lageVon('gefaehrdet')).text.endsWith('(eigene Rechnung)'), true);
	const u = {pufferMin: 3, stufe: 'gefaehrdet', bahnhof: {name: 'X'}};
	assert.deepEqual([vorhersageBild({...u, lautBahn: false, trend: true}).notiz, vorhersageBild({...u, lautBahn: false, trend: true}).eigen], ['gerechnet mit wachsender Verspätung', true]);
	assert.deepEqual([vorhersageBild({...u, lautBahn: true}).eigen, vorhersageBild({...u, lautBahn: null}).eigen, vorhersageBild(u).eigen], [false, false, false]);
	assert.equal(vorhersageBild({...u, lautBahn: false, verpasst: true}).eigen, false, 'Was schon geschehen ist, ist keine Rechnung');
	for (const {name, lage} of mitLage) {
		lage.plan.forEach((p, i) => { if (p.umstieg) { const b = umstiegBild(lage, i); assert.equal(typeof b.eigen, 'boolean', name); assert.doesNotMatch(b.notiz ?? '', /eigene Rechnung/, name); } });
	}
	assert.match(umstiegBild(lageVon('bus'), 0).notiz, /^dazu 4 min zu Fuß/);
	const trend = umstiegBild(mitUmstieg(lageVon('bus'), 0, {trend: true}), 0);
	assert.equal(trend.notiz, 'dazu 4 min zu Fuß · gerechnet mit wachsender Verspätung');
});

test('vorhersageBild: der Umstieg der gebuchten Verbindung, ohne Lage', () => {
	const u = lageVon('knapp').plan[0].umstieg;
	const bild = (mehr) => { const {minuten, wort, zeichen} = vorhersageBild({...u, ...mehr}); return [minuten, wort, zeichen]; };
	assert.deepEqual(vorhersageBild(u), umstiegBild(lageVon('knapp'), 0));
	assert.deepEqual(bild({verpasst: true, pufferMin: -10}), ['10 min', 'zu spät', 'kreuz']);
	assert.deepEqual(bild({ausfall: true}), [null, 'fällt aus', 'kreuz']);
	assert.deepEqual(bild({stufe: undefined, ampel: 'unwahrscheinlich'}), ['5 min', 'gefährdet', 'rot']);
	assert.deepEqual(bild({stufe: 'unbekannt', ampel: 'unbekannt'}), [null, 'unklar', null]);
});

test('umstiegBild: „zu spät“ nur für eine Minuszahl, und Minus nie neben einem guten Ausgang', () => {
	for (const {name, lage} of mitLage) {
		lage.plan.forEach((p, i) => {
			if (p.umstieg?.pufferMin >= 0) assert.notEqual(umstiegBild(lage, i).wort, 'zu spät', name);
		});
	}
	const erreicht = umstiegBild(mitUmstieg(lageVon('gefaehrdet'), 0, {bestaetigt: true, pufferMin: -2}), 0);
	assert.deepEqual([erreicht.minuten, erreicht.wort, erreicht.sprich], [null, 'geschafft', 'geschafft']);
	const vorbei = umstiegBild(mitUmstieg(mitZug(lageVon('wartet'), 1, {status: 'läuft'}), 0, {pufferMin: -2}), 0);
	assert.deepEqual([vorbei.minuten, vorbei.wort], [null, 'vorbei']);
});

test('weiterStelle: wo es anders weitergeht', () => {
	const stelle = (name) => { const s = weiterStelle(lageVon(name)); return s && [s.art, s.i, s.ort, s.danachAb, s.grund]; };
	for (const name of ['sicher', 'gefaehrdet', 'rueckfrage', 'wartet', 'gewaehlt_gerissen']) assert.equal(stelle(name), null, name);
	const erwartet = {
		nicht_erreichbar: ['umstieg', 0, 'Stuttgart Hbf', 1, null],
		verpasst: ['umstieg', 0, 'Stuttgart Hbf', 1, null],
		verpasst_nein: ['umstieg', 0, 'Stuttgart Hbf', 1, null],
		ausfall_anschluss: ['umstieg', 0, 'Stuttgart Hbf', 1, null],
		ausfall_start: ['ab', 0, 'Göttingen', 0, 'RE 5 fällt aus'],
		halt_fehlt: ['halt', 0, 'Frankfurt(Main) Flughafen Fernbf', 1, null],
		vorher: ['ab', 0, 'Göttingen', 0, 'ICE 1 in Hannover Hbf: 12 min zu spät'],
		vorher_halt: ['halt', 0, 'Frankfurt(Main) Flughafen Fernbf', 1, 'RE 2 in Stuttgart Hbf: 8 min zu spät'],
		spaeterer_riss: ['umstieg', 2, 'Leipzig Hbf', 3, null],
		zweiter_riss: ['umstieg', 0, 'Stuttgart Hbf', 1, null],
		keine_weiterfahrt: ['umstieg', 0, 'Stuttgart Hbf', 1, null],
	};
	for (const [name, werte] of Object.entries(erwartet)) assert.deepEqual(stelle(name), werte, name);
	assert.equal(weiterStelle(lageVon('nicht_erreichbar')).weiter, lageVon('nicht_erreichbar').ankunft.weiter);
	assert.equal(weiterStelle(lageVon('keine_weiterfahrt')).weiter, null);
	assert.deepEqual(['verpasst', 'nicht_erreichbar'].map((n) => weiterStelle(lageVon(n)).sicher), [true, false]);
	assert.equal(weiterStelle({...lageVon('verpasst'), beendet: true}), null);
	const frage = {art: 'weiter', zug: 'RE 4', text: 'Sitzt du im RE 4?'};
	assert.equal(weiterStelle({...lageVon('verpasst'), frage}), null, 'offene Rückfrage');
});

test('weiterStelle: am Bahnhof fällt der nächste Zug aus, die Weiche liegt im Umstieg davor', () => {
	const wartet = lageVon('wartet');
	const faellt = mitUmstieg(mitZug(wartet, 1, {ausfall: true}), 0, {ausfall: true, stufe: 'nicht_erreichbar', stufeOhneTrend: 'nicht_erreichbar'});
	const {weiter} = lageVon('nicht_erreichbar').ankunft;
	const l = {...faellt, ankunft: {...wartet.ankunft, geplatzt: true, weiter}};
	assert.deepEqual([weiterStelle(l).art, weiterStelle(l).i, weiterStelle(l).danachAb, weiterStelle(l).grund], ['umstieg', 0, 1, null], '„fällt aus“ steht schon im Umstieg');
	const ohne = weiterStelle({...l, ankunft: {...l.ankunft, weiter: null}});
	assert.deepEqual([ohne.art, ohne.i, ohne.ort], ['umstieg', 0, 'Stuttgart Hbf']);
});

test('weiterStelle: Man wartet am Bahnhof, der Bus fährt ein Stück entfernt ab: Es geht vor dem Einstieg weiter', () => {
	const l = lageVon('ausfall_start');
	const s = weiterStelle({...l, ankunft: {...l.ankunft, weiter: {...l.ankunft.weiter, bahnhof: {id: 'x_de:09:Q', name: 'Göttingen ZOB'}}}});
	assert.deepEqual([s.art, s.i, s.ort, s.danachAb], ['ab', 0, 'Göttingen ZOB', 0]);
});

test('weiterStelle: Weiche an einem Umstieg vor dem Riss nennt den Grund', () => {
	const l = lageVon('spaeterer_riss');
	const s = weiterStelle({...l, ankunft: {...l.ankunft, weiter: {...l.ankunft.weiter, bahnhof: l.plan[0].nach}}});
	assert.deepEqual([s.art, s.i, s.iBruch, s.danachAb, s.grund], ['umstieg', 0, 2, 1, 'RB 8 in Leipzig Hbf: 8 min zu spät']);
});

test('weiterStelle: ohne Weiterfahrt und ohne Halt am Umstieg endet es am letzten Halt davor', () => {
	const l = lageVon('halt_fehlt');
	const s = weiterStelle({...l, ankunft: {...l.ankunft, weiter: null}});
	assert.deepEqual([s.art, s.i, s.ort, s.danachAb], ['halt', 0, 'Frankfurt(Main) Flughafen Fernbf', 1]);
});

test('planAnzeige: danach, die Züge hinter der Weiche', () => {
	const danach = (name) => planAnzeige(lageVon(name)).danach;
	for (const name of ['sicher', 'gefaehrdet', 'rueckfrage']) assert.equal(danach(name), null, name);
	assert.deepEqual(danach('nicht_erreichbar'), {ab: 1, titel: 'Danach gebucht', zuege: ['RE 2'], vermerk: 'nur, falls du den RE 2 noch bekommst'});
	for (const name of ['verpasst', 'ausfall_anschluss', 'halt_fehlt']) assert.equal(danach(name).vermerk, 'nicht mehr im Plan', name);
	assert.deepEqual(danach('ausfall_start'), {ab: 0, titel: 'Danach gebucht', zuege: ['RE 5', 'ICE 1'], vermerk: 'nicht mehr im Plan'});
	assert.equal(danach('vorher').vermerk, 'nur, falls du den ICE 1 noch bekommst');
	assert.equal(danach('vorher_halt').vermerk, 'nur, falls du den RE 2 noch bekommst');
	assert.deepEqual(danach('spaeterer_riss'), {ab: 3, titel: 'Danach gebucht', zuege: ['RB 8'], vermerk: 'nur, falls du den RB 8 noch bekommst'});
	assert.deepEqual([danach('zweiter_riss').titel, danach('zweiter_riss').zuege], ['Danach geplant', ['RE 4']]);
	assert.deepEqual(['RE 2', 'Bus 932', 'U6', 'Straßenbahn 4'].map((x) => woerter(x).den), ['den RE 2', 'den Bus 932', 'die U6', 'die Straßenbahn 4']);
});

test('ankunftZeilen: große Zeit und was daneben steht', () => {
	const geplant = `geplant ${uhr(z(180))}`;
	assert.deepEqual(ankunftZeilen(lageVon('sicher')), {davor: null, zeit: uhr(z(180)), ort: 'Tübingen Hbf', neben: 'pünktlich'});
	assert.deepEqual(ankunftZeilen(lageVon('nicht_erreichbar')), {davor: 'voraussichtlich', zeit: uhr(z(210)), ort: 'Tübingen Hbf', neben: `${geplant}, +30 min`});
	assert.deepEqual(ankunftZeilen(lageVon('keine_weiterfahrt')), {davor: null, zeit: 'offen', ort: 'Tübingen Hbf', neben: geplant});
	assert.equal(ankunftZeilen({...lageVon('bus'), reiseziel: 'Schlossallee'}).ort, 'Schlossallee');
});

test('Ankunft: „voraussichtlich“, solange der Satz noch zum gebuchten Zug schickt, sonst „frühestens“', () => {
	const karte = ankunftsKarte(lageVon('nicht_erreichbar'));
	assert.equal(karte.rechts.art, 'voraussichtlich');
	assert.equal(karte.fallsErreicht, `${uhr(z(180))}, falls du den RE 2 noch bekommst`);
	assert.equal(karte.puenktlich, false);
	// Für jeden erfundenen Zustand: Das Wort folgt dem Anlass des Satzes, und die zweite Zeile steht nur neben „voraussichtlich“.
	for (const {name, lage} of mitLage) {
		const {davor} = ankunftZeilen(lage), {anlass} = empfehlung(lage), k = ankunftsKarte(lage);
		if (davor) assert.equal(davor, anlass === 'nicht_erreichbar' ? 'voraussichtlich' : 'frühestens', name);
		assert.equal(Boolean(k.fallsErreicht), davor === 'voraussichtlich', name);
		assert.doesNotMatch(k.fallsErreicht ?? '', /undefined|NaN|Invalid/, name);
		if (davor === 'voraussichtlich') assert.equal(k.puenktlich, false, name);
	}
	for (const name of ['verpasst', 'verpasst_nein', 'ausfall_start', 'ausfall_anschluss', 'vorher', 'halt_fehlt', 'weiter_frage']) assert.equal(ankunftZeilen(lageVon(name)).davor, 'frühestens', name);
	for (const name of ['nach_verpassen_frei', 'ersetzt', 'spaeterer_riss', 'zweiter_riss']) assert.equal(ankunftZeilen(lageVon(name)).davor, 'voraussichtlich', name);
	// Eine offene Rückfrage oder ein Plan, der hält: keine zweite Zeile.
	for (const name of ['rueckfrage', 'weiter_frage', 'sicher', 'gefaehrdet', 'keine_weiterfahrt']) assert.equal(ankunftsKarte(lageVon(name)).fallsErreicht, null, name);
	// Die gebuchte Ankunft ist verspätet: Die zweite Zeile nennt die erwartete, nicht die geplante.
	const l = lageVon('nicht_erreichbar');
	const spaet = {...l, plan: l.plan.map((p, i) => i === l.plan.length - 1 ? {...p, an: z(187)} : p)};
	assert.equal(ankunftsKarte(spaet).fallsErreicht, `${uhr(z(187))}, falls du den RE 2 noch bekommst`);
	// Alte Lage ohne erwartete Ankunft am Abschnitt: die geplante. Ohne beide: keine Zeile.
	const ohne = (felder) => ({...l, plan: l.plan.map((p, i) => i === l.plan.length - 1 ? {...p, ...felder} : p)});
	assert.equal(ankunftsKarte(ohne({an: null})).fallsErreicht, `${uhr(z(180))}, falls du den RE 2 noch bekommst`);
	assert.equal(ankunftsKarte(ohne({an: null, planAn: null})).fallsErreicht, null);
});

test('handlung: Der zweite Weg heißt „Gleich … nehmen“, der einzige „… nehmen“', () => {
	assert.deepEqual([handlung(lageVon('nicht_erreichbar')).text, handlung(lageVon('nicht_erreichbar')).zweit], ['Gleich RE 4 nehmen', true]);
	assert.deepEqual([handlung(lageVon('verpasst')).text, handlung(lageVon('verpasst')).zweit], ['RE 4 nehmen', false]);
	assert.equal(handlung(lageVon('zweiter_riss')).text, 'Gleich RE 6 nehmen');
	// Der Satz bleibt, wie er ist.
	assert.match(empfehlung(lageVon('nicht_erreichbar')).text, /Ist er weg: RE 4 um /);
});

test('laufwegText und zugVorbei', () => {
	const {plan} = lageVon('sicher');
	const fahrt = fortschritt(plan[0].halte, zustand('sicher').jetzt);
	assert.equal(laufwegText(plan[0], fahrt), `Nächster Halt Frankfurt(Main) Flughafen Fernbf, an ${uhr(z(60))}`);
	assert.equal(laufwegText(plan[0], null), '1 Zwischenhalt, Richtung München Hbf');
	assert.equal(laufwegText(lageVon('gewaehlt_fahrbar').plan[0], null), 'ohne Zwischenhalt, Richtung München Hbf');
	assert.equal(laufwegText({...plan[0], richtung: null, halte: plan[0].halte.slice(0, 2)}, null), 'ohne Zwischenhalt');
	assert.equal(laufwegText({...plan[0], halte: undefined}, null), null);
	assert.equal(zugVorbei(lageVon('wartet').plan[0]), `ICE 1, an Stuttgart Hbf ${uhr(z(120))}, pünktlich`);
	assert.equal(zugVorbei(lageVon('verpasst_nein').plan[0]), `ICE 1, an Stuttgart Hbf ${uhr(z(134))}, +14 min`);
	assert.equal(zugVorbei({...plan[0], verspAn: null}), `ICE 1, an Stuttgart Hbf ${uhr(z(120))}`);
});

test('sonstZeile: womit es weiterginge', () => {
	const text = `Sonst RE 4 um ${uhr(z(165))}, an ${uhr(z(210))}`;
	assert.equal(sonstZeile(lageVon('knapp')), text);
	for (const name of ['rueckfrage', 'gefaehrdet', 'nicht_erreichbar', 'bus']) assert.equal(sonstZeile(lageVon(name)), null, name);
	const {sonst, ...alt} = lageVon('knapp');
	assert.equal(sonstZeile(alt), null, 'alte Lage');
	assert.equal(sonstZeile({...lageVon('knapp'), frage: lageVon('rueckfrage').frage}), null);
	assert.equal(sonstZeile({...alt, sonst: {...sonst, ersetzt: 'ICE 5'}}), `${text}, gilt erst, wenn die Zugbindung aufgehoben ist`);
});

const zuegeVon = (optionen) => optionen.map((o) => o.abschnitte.map((a) => a.zug).join(' + '));

test('auswege: zuerst die vorgeschlagene, dann erlaubte vom selben Bahnhof, höchstens drei', () => {
	const kurz = (name) => { const a = auswege(lageVon(name)); return a && [a.titel, zuegeVon(a.optionen)]; };
	assert.deepEqual(kurz('gefaehrdet'), ['Falls es nicht klappt', ['RE 4', 'RE 6']]);
	assert.equal(auswege(lageVon('gefaehrdet')).vorgeschlagen, lageVon('gefaehrdet').ankunft.planB.optionId);
	assert.deepEqual(kurz('nicht_erreichbar'), ['Stattdessen', ['RE 4', 'RE 6']]);
	assert.equal(auswege(lageVon('nicht_erreichbar')).vorgeschlagen, lageVon('nicht_erreichbar').ankunft.weiter.optionId);
	assert.deepEqual(kurz('nach_verpassen_frei'), ['Stattdessen', ['ICE 3', 'RE 8']], 'die vorgeschlagene auch, wenn sie noch gesperrt ist');
	assert.deepEqual(kurz('vorher'), ['Stattdessen', ['RE 7 + ICE 1', 'RE 9']], 'RE 8 ab Hannover steht unten');
	assert.deepEqual(kurz('vorher_halt'), ['Stattdessen', ['RE 9']]);
	for (const name of ['rueckfrage', 'sicher', 'knapp', 'keine_weiterfahrt', 'gewaehlt_gerissen']) assert.equal(kurz(name), null, name);

	const l = lageVon('nicht_erreichbar'), [re4, re6] = l.alternativen;
	const viele = {...l, alternativen: [re6, {...re6, id: 'x1'}, {...re6, id: 'x2', erlaubt: false}, re4, {...re6, id: 'x3'}]};
	assert.deepEqual(auswege(viele).optionen.map((o) => o.id), [re4.id, re6.id, 'x1']);
	assert.equal(auswege({...l, frage: {art: 'weiter', zug: 'RE 4', text: '?'}}), null);
	assert.deepEqual(auswege({...lageVon('gefaehrdet'), ankunft: {...lageVon('gefaehrdet').ankunft, planB: null}}).vorgeschlagen, null);
});

test('auswege: Vor dem gefährdeten Anschluss abfahrende Züge stehen nicht unter „Falls es nicht klappt“', () => {
	const l = lageVon('gefaehrdet'), [re4, re6] = l.alternativen, anschluss = l.plan[1];
	const um = (id, min) => { const t = new Date(new Date(anschluss.ab).getTime() + min * 60000).toISOString(); return {...re6, id, abschnitte: [{...re6.abschnitte[0], ab: t, planAb: t}]}; };
	const mit = {...l, alternativen: [um('davor', -1), um('zugleich', 0), um('danach', 1), re4]};
	assert.deepEqual(auswege(mit).optionen.map((o) => o.id), [re4.id, 'danach']);
	assert.deepEqual(alternativenRest(mit).alternativen.map((o) => o.id), ['davor', 'zugleich']);
	const nurDavor = {...l, ankunft: {...l.ankunft, planB: null}, alternativen: [um('davor', -1)]};
	assert.equal(auswege(nurDavor), null);
	assert.deepEqual([alternativenRest(nurDavor).titel, alternativenRest(nurDavor).alternativen.map((o) => o.id)], ['Alternativen', ['davor']]);
});

test('auswege: Steht die vorgeschlagene nur als „auch“ an einem anderen Bahnhof, kommt ihr Laufweg von dort', () => {
	const l = lageVon('nicht_erreichbar'), [re4] = l.alternativen;
	const [a] = re4.abschnitte;
	const davor = {id: 'b', name: 'Frankfurt(Main) Flughafen Fernbf', zeit: z(100), plan: z(100), gleis: '5', ausfall: false, quelle: 'transitous'};
	const frueher = {...re4, id: 're4@davor', ausstieg: {id: 'b', name: davor.name}, abschnitte: [{...a, von: {id: 'b', name: davor.name}, halte: [davor, ...a.halte]}],
		auch: [{...re4, abschnitte: re4.abschnitte.map(({halte, ...x}) => x)}]};
	const [erste] = auswege({...l, alternativen: [frueher]}).optionen;
	assert.equal(erste.id, re4.id);
	assert.deepEqual(erste.abschnitte[0].halte, a.halte);
});

test('verbindungZeile: vorgeschlagen, gesperrt, ersetzt', () => {
	const zeile = (name, k = 0) => { const l = lageVon(name), a = auswege(l), o = a.optionen[k]; return verbindungZeile(o, l, {vorgeschlagen: o.id === a.vorgeschlagen}); };
	const re4 = zeile('nicht_erreichbar');
	assert.deepEqual(re4, {hell: true, umriss: false, gedimmt: false, zeichen: 'gruen', titel: `RE 4 um ${uhr(z(165))}`, dann: null, unter: `sicher, 22 min, Gleis ${lageVon('nicht_erreichbar').alternativen[0].abschnitte[0].halte[0].gleis}`,
		an: uhr(z(210)), versatz: '+30 min', hinweis: re4.hinweis});
	assert.equal(re4.hinweis?.zuerst ?? false, false);
	assert.equal(zeile('nicht_erreichbar', 1).hell, false);
	assert.equal(zeile('vorher').dann, 'dann ICE 1');
	assert.equal(zeile('vorher').versatz, 'pünktlich');

	const frei = zeile('nach_verpassen_frei');
	assert.deepEqual([frei.hell, frei.zeichen, frei.hinweis], [true, 'gruen', {text: 'frei, sobald der Anschluss verpasst ist', zuerst: false}]);
	assert.deepEqual([frei.umriss, frei.gedimmt], [false, false]);
	assert.doesNotMatch(JSON.stringify(frei), /nicht erlaubt/);
	const ersetzt = zeile('ersetzt');
	// Ersetzt sie einen Zug des Tickets, steht die Bedingung zuerst und die Lampe halb: Grün hieße sonst „nimm den“.
	assert.deepEqual([ersetzt.hell, ersetzt.umriss, ersetzt.zeichen, ersetzt.hinweis.zuerst, ersetzt.gedimmt], [false, false, 'gruen', true, true]);
	assert.match(ersetzt.hinweis.text, /^Ersetzt deinen ICE 1/);

	const l = lageVon('sicher'), gesperrt = verbindungZeile(l.alternativen[0], l);
	assert.deepEqual([gesperrt.hell, gesperrt.zeichen, gesperrt.hinweis], [false, null, {text: 'Zugbindung gilt', zuerst: false}]);
	assert.deepEqual([gesperrt.umriss, gesperrt.gedimmt], [false, false]);
	assert.match(gesperrt.unter, /^nicht erlaubt, \d+ min/);
	const o = l.weitere[0];
	const ohneGleis = {...o, abschnitte: o.abschnitte.map(({halte, ...a}) => a)};
	assert.match(verbindungZeile(ohneGleis, l).unter, /^sicher, \d+ min$/);
	assert.match(verbindungZeile({...ohneGleis, pufferFussMin: 4}, l).unter, /^sicher, \d+ min, dazu 4 min zu Fuß$/);
});

test('sonstZiel: die Zeile in der Liste, in der die Verbindung steht', () => {
	const l = lageVon('knapp');
	assert.equal(sonstZiel(l), 't4@Stuttgart Hbf');
	const re4 = l.weitere[0];
	assert.equal(sonstZiel({...l, weitere: [{...re4, id: 'davor', auch: [re4]}]}), 'davor', 'steht sie nur als anderer Bahnhof dabei, die Zeile dazu');
	assert.equal(sonstZiel({...l, alternativen: [], weitere: []}), null);
	assert.equal(sonstZiel(lageVon('gefaehrdet')), null);
});

test('alternativenRest: was nicht schon im Umstieg steht', () => {
	const rest = (name, mehr) => alternativenRest(lageVon(name), mehr);
	assert.deepEqual([rest('vorher').titel, zuegeVon(rest('vorher').alternativen), rest('vorher').leer], ['Weitere Alternativen', ['RE 8'], null]);
	assert.deepEqual([rest('sicher').titel, zuegeVon(rest('sicher').alternativen)], ['Alternativen', ['ICE 9']]);
	assert.equal(rest('sicher').leer, alternativenLeer(lageVon('sicher')));
	assert.equal(rest('nicht_erreichbar'), null, 'alle stehen im Umstieg');
	const fehlt = rest('nicht_erreichbar', {zugFehlt: 'RE 99 fährt nicht. Wähle unten.'});
	assert.deepEqual([fehlt.titel, zuegeVon(fehlt.alternativen), fehlt.leer], ['Alternativen', ['RE 4', 'RE 6'], null], 'der Anker muss da sein, und darunter alles, was zur Wahl steht');
	assert.ok(alternativenRest({...lageVon('nicht_erreichbar'), suchpause: true}));
	assert.match(rest('rueckfrage').leer, /^Erst die Frage oben beantworten/);
	assert.equal(rest('keine_weiterfahrt'), null, 'der Satz steht schon im Block');
	assert.equal(rest('keine_weiterfahrt', {zugFehlt: 'x'}).leer, null);
	assert.ok(alternativenRest({...lageVon('nicht_erreichbar'), weitere: [lageVon('sicher').weitere[0]]}), 'weitere zum Aufklappen');
	assert.equal(stelleLeer(lageVon('keine_weiterfahrt')), 'Keine Weiterfahrt gefunden.');
	for (const name of ['nicht_erreichbar', 'sicher', 'rueckfrage']) assert.equal(stelleLeer(lageVon(name)), null, name);
	// Dieselben Züge an zwei Bahnhöfen: Im Rest steht der andere, ohne den aus dem Umstieg noch einmal zu nennen.
	const l = lageVon('nicht_erreichbar'), [re4] = l.alternativen;
	const [uebrig] = alternativenRest({...l, alternativen: [{...re4, id: 'davor', ausstieg: {id: 'b', name: 'Plochingen'}, auch: [re4]}]}).alternativen;
	assert.deepEqual([uebrig.id, uebrig.auch], ['davor', []]);
});

test('Heute kein Bus mehr: Der erste von morgen ist keine Weiterfahrt, das Gleis endet', () => {
	const l = {...lageVon('nicht_erreichbar'), letzteMeile: {kein: 'kein Bus', ziel: 'Schubartstr.', bahnhof: 'Stuttgart Hbf'}};
	assert.equal(weiterStelle(l).weiter, null);
	assert.equal(auswege(l), null);
	assert.equal(stelleLeer(l), 'Heute fährt kein Bus mehr bis Schubartstr.');
	assert.equal(ankunftZeilen(l).zeit, 'offen');
	assert.deepEqual(zuegeVon(alternativenRest(l).alternativen), ['RE 4', 'RE 6']);
});

test('zusammen: Zugname, Gleis und Uhrzeit brechen im großen Satz nicht auseinander', () => {
	const n = (text) => zusammen(text).replaceAll('\u00a0', '_');
	assert.equal(n('In Ulm zum RE 5 gehen, Gleis 3. Ist er weg: IRE 3 um 21:59.'), 'In Ulm zum RE_5 gehen, Gleis_3. Ist er weg: IRE_3 um_21:59.');
	assert.equal(n('6 min, dazu 4 min zu Fuß. Bus 932, S 3, Gleis Fern 7'), '6_min, dazu 4_min zu Fuß. Bus_932, S_3, Gleis Fern_7');
	assert.equal(n('Um 21:05 in RE 7 einsteigen'), 'Um_21:05 in RE_7 einsteigen');
	assert.equal(n('Bis Frankfurt(Main) Flughafen sitzen bleiben'), 'Bis Frankfurt(Main) Flughafen sitzen bleiben');
});

test('Störung am Zug: fällt aus oder hält nicht, sonst nichts', () => {
	const p = {zug: 'ICE 1', nach: {name: 'Ulm Hbf'}, gefunden: true};
	assert.equal(zugStoerung(p), null);
	assert.equal(zugStoerung({...p, ausfall: true}), 'fällt aus');
	assert.equal(zugStoerung({...p, ausfall: true, haltFehlt: true}), 'Laut Bahn hält der Zug nicht in Ulm Hbf.');
	assert.equal(zugStoerung({...p, ausfall: true, haltFehlt: true, ersatz: {name: 'Plochingen'}}), 'Laut Bahn hält der Zug nicht in Ulm Hbf. Letzter Halt davor: Plochingen.');
	assert.equal(zugStoerung({...p, zug: 'U6', art: 'ubahn', ausfall: true, haltFehlt: true}), 'Laut Transitous hält die Bahn nicht in Ulm Hbf.');
	assert.equal(zugOhneDaten(p), null);
	assert.equal(zugOhneDaten({...p, gefunden: false}), 'Keine Live-Daten zu diesem Zug, gezeigt ist der Fahrplan.');
	assert.equal(zugOhneDaten({...p, zug: 'Bus 9', art: 'bus', gefunden: false}), 'Keine Live-Daten zu diesem Bus, gezeigt ist der Fahrplan.');
	assert.equal(zugOhneDaten({...p, zug: 'U6', art: 'ubahn', gefunden: false}), 'Keine Live-Daten zu dieser Bahn, gezeigt ist der Fahrplan.');
});
