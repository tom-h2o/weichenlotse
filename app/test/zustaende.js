// Erfundene Reisen für jeden Zustand der Reiseseite, aus denselben Bausteinen wie die übrigen Tests, mit echten Namen.
// Die Tests der Strecke und die Bilder (test/schau) benutzen dieselben Lagen.
import {z, H, halt, leg, reise as reiseS, laeufe as laeufeS, suchen as suchenS, reiseZubringer, laeufeZubringer, reiseBus, laeufeBus} from './fixtures.js';
import {berechne, uebernehmen, gebuchtLage} from '../lib/lage.js';
import {frageSchluessel} from '../lib/rueckfrage.js';

export const S = {A: 'Köln Hbf', B: 'Frankfurt(Main) Flughafen Fernbf', C: 'Stuttgart Hbf', E: 'Tübingen Hbf', P: 'Plochingen', R: 'Reutlingen Hbf', K: 'Arnulf-Klett-Platz', M: 'Charlottenplatz', L: 'Schubartstr.'};
export const N = {A: 'Göttingen', B: 'Hannover Hbf', M: 'Wolfsburg Hbf', C: 'Berlin Hbf'};
const ZUBRINGER = {Z: 'Bad Cannstatt', A: 'Stuttgart Hbf', C: 'München Hbf'};
export const DREI = {A: 'Kiel Hbf', B: 'Hamburg Hbf', K: 'Hamburg-Altona', C: 'Berlin Hbf', D: 'Leipzig Hbf', E: 'Halle(Saale)Hbf'};
export const benennen = (wert, namen) => JSON.parse(JSON.stringify(wert).replace(/Bahnhof ([A-Z])\b/g, (_, k) => namen[k]));

// Jeder Zug hat an jedem Bahnhof ein festes Gleis; Haltestellen (K, L, M am Bus) haben keins.
const gleis = (zug, id) => zug.startsWith('Bus') ? null : zug === 'ICE 1' && id.endsWith(':B') ? 'Fern 7'
	: String((Number(zug.match(/\d+/)[0]) * 5 + id.charCodeAt(id.length - 1)) % 14 + 1);
const mitGleisen = (laeufe, abschnitte) => laeufe.map((l, i) => l && {...l, halte: l.halte.map((h) => ({...h, gleis: gleis(abschnitte[i].zug, h.id)}))});
// Gefundene Verbindungen kennen wie echte ihre Halte, mit Echtzeit; durch: Zwischenhalte [Buchstabe, Minute].
const suchHalt = (id, name, an, ab, zug) => ({id, name, planAn: an, an, planAb: ab, ab, gleis: gleis(zug, id), ausfall: false, echtzeit: true});
export const fahrt = (zug, id, fern, von, ab, nach, an, durch = []) => {
	const a = leg(zug, id, fern, von, ab, nach, an);
	return {...a, echtzeit: true, richtung: H(nach).name, halte: [suchHalt(a.vonId, a.von, null, a.planAb, zug),
		...durch.map(([k, m]) => suchHalt(H(k).id, H(k).name, z(m), z(m + 1), zug)), suchHalt(a.nachId, a.nach, a.planAn, null, zug)]};
};
export const suche = (k, minute, ...verbindungen) => ({halt: H(k), zeit: z(minute), verbindungen: verbindungen.map((v) => ({abschnitte: [].concat(v)}))});

// ---------- S: ICE 1 Köln – Stuttgart, RE 2 Stuttgart – Tübingen ----------

const RE2 = fahrt('RE 2', 't2', false, 'C', 135, 'E', 180, [['P', 148], ['R', 168]]);
export const RE4 = fahrt('RE 4', 't4', false, 'C', 165, 'E', 210, [['P', 178], ['R', 198]]);
export const RE6 = fahrt('RE 6', 't6', false, 'C', 195, 'E', 240, [['P', 208], ['R', 228]]);
export const ICE9 = fahrt('ICE 9', 't9', true, 'B', 75, 'E', 150);
const sucheS = [suche('B', 30, ICE9), suche('C', 30, RE2, RE4, RE6)];
// Fahrten mit Zwischenhalten, damit es etwas aufzuklappen gibt.
export const lauf = (zug, halte, versp = 0) => ({halte: halte.map(([k, m]) => halt(k, m, versp)), ausfall: false, echtzeit: true});
// Die Richtung steht wie im geteilten Text am Abschnitt der Reise: Der ICE 1 ab Köln fährt weiter bis München.
const mitRichtung = (abschnitte) => abschnitte.map((a) => ({...a, richtung: a.zug === 'ICE 1' && a.von.id === H('A').id ? 'München Hbf' : a.nach.name}));
export const laeufeVon = (versp) => [laeufeS(versp)[0], lauf('RE 2', [['C', 133], ['P', 146], ['R', 166], ['E', 180]])];
const vollstaendig = (r, ziel) => ({...r, abschnitte: mitRichtung(r.abschnitte), start: r.startHalt.name, ziel, abfahrt: r.abschnitte[0].planAb, planUrsprung: mitRichtung(r.planUrsprung ?? r.abschnitte)});
export const grundS = (mehr = {}, art = 'sparpreis') => ({...vollstaendig(reiseS(true, art), 'Bahnhof E'), ...mehr});

// ---------- N: RE 5 Göttingen – Hannover, ICE 1 Hannover – Berlin ----------

const RE5 = {zug: 'RE 5', fern: false, aufTicket: true, tripId: 'r5', von: H('A'), nach: H('B'), planAb: z(40), planAn: z(90)};
const ICE1 = {zug: 'ICE 1', fern: true, aufTicket: true, tripId: 'i1', von: H('B'), nach: H('C'), planAb: z(100), planAn: z(180)};
const grundN = (mehr = {}) => ({start: 'Bahnhof A', ziel: 'Bahnhof C', abfahrt: z(40), ankunft: z(180), abschnitte: mitRichtung([RE5, ICE1]), planUrsprung: mitRichtung([RE5, ICE1]),
	startHalt: H('A'), zielHalt: H('C'), ticket: {art: 'sparpreis', start: null, ziel: null, planAn: z(180)}, zustand: {}, ...mehr});
export const laeufeN = (versp = 0, ausfall = false) => [
	{...lauf('RE 5', [['A', 38], ['B', 90]]), halte: [halt('A', 38), halt('B', 90, versp)], ausfall},
	lauf('ICE 1', [['B', 98], ['M', 140], ['C', 180]]),
];
export const ueberRE7 = [fahrt('RE 7', 'r7', false, 'A', 35, 'B', 85), fahrt('ICE 1', 'i1', true, 'B', 100, 'C', 180, [['M', 142]])];
const nurRE9 = fahrt('RE 9', 'r9', false, 'A', 45, 'C', 260);
export const ICE3 = fahrt('ICE 3', 'i3', true, 'B', 160, 'C', 240);
const RE8 = fahrt('RE 8', 'r8', false, 'B', 120, 'C', 290);

// ---------- Drei Umstiege ----------

const ABSCHNITTE_DREI = [['RE 10', false, 'A', 0, 'B', 60], ['ICE 5', true, 'B', 80, 'C', 200], ['ICE 7', true, 'C', 215, 'D', 300], ['RB 8', false, 'D', 312, 'E', 350]]
	.map(([zug, fern, von, ab, nach, an], i) => ({zug, fern, aufTicket: true, tripId: `v${i}`, von: H(von), nach: H(nach), planAb: z(ab), planAn: z(an)}));
export const grundDrei = () => ({start: 'Bahnhof A', ziel: 'Bahnhof E', abfahrt: z(0), ankunft: z(350), abschnitte: mitRichtung(ABSCHNITTE_DREI), planUrsprung: mitRichtung(ABSCHNITTE_DREI),
	startHalt: H('A'), zielHalt: H('E'), ticket: {art: 'sparpreis', start: null, ziel: null, planAn: z(350)}, zustand: {}});
export const laeufeDrei = (ice7 = 0) => [[['A', -2], ['B', 60]], [['B', 78], ['C', 200]], [['C', 213], ['D', 300]], [['D', 310], ['E', 350]]]
	.map((h, i) => lauf(ABSCHNITTE_DREI[i].zug, h, i === 2 ? ice7 : 0));

// In Hamburg angekommen, 3 min zum ICE 5, und der kommt in Berlin so spät an, dass auch dort 3 min bleiben.
const laeufeZwei = [lauf('RE 10', [['A', -2], ['B', 60]], 17), {...lauf('ICE 5', []), halte: [halt('B', 78), halt('C', 200, 12)]}, ...laeufeDrei().slice(2)];
// Nach der Ankunft in Hamburg steht man in Altona: Der RE 77 fährt dort ab, einen Umstieg dorthin gibt es nicht.
const RE77 = {zug: 'RE 77', fern: false, aufTicket: false, gewaehlt: true, korrektur: true, tripId: 'v77', von: H('K'), nach: H('C'), planAb: z(100), planAn: z(205), richtung: 'Bahnhof C'};
export const abAltona = () => ({...grundDrei(), abschnitte: [grundDrei().abschnitte[0], RE77, ...grundDrei().abschnitte.slice(2)]});

// ---------- Zusammensetzen ----------

export const um = (minute) => Date.parse(z(minute));

export function rechnen(namen, {reise, laeufe, suchen = [], minute = 30, ohneGleise = false}) {
	const r = benennen(reise, namen);
	return {reise: r, jetzt: um(minute), lage: berechne({reise: r, laeufe: benennen(ohneGleise ? laeufe : mitGleisen(laeufe, reise.abschnitte), namen),
		suchen: benennen(suchen, namen), bahn: {}, verlauf: [], jetzt: um(minute)})};
}

// Wie „Die nehme ich“: Der Rest des Plans wird ersetzt, danach rechnet die App mit den neuen Zügen und verfolgt die
// gebuchten weiter. zuege: die gewählte Verbindung; laeufe: die Läufe des neuen Plans.
export const mitGebuchter = (namen, neu, gebuchte) => {
	neu.lage.gebucht = gebuchtLage(neu.reise, benennen(mitGleisen(gebuchte, neu.reise.planUrsprung), namen), neu.lage.plan, neu.jetzt);
	return neu;
};
export function waehlen(namen, vorher, zuege, {laeufe, gebuchte, suchen = [], minute = 30}) {
	const option = [...vorher.lage.alternativen, ...vorher.lage.weitere].find((o) => o.abschnitte.map((a) => a.zug).join() === zuege);
	const reise = {...vorher.reise, abschnitte: uebernehmen(vorher.reise, vorher.lage, option)};
	return mitGebuchter(namen, rechnen(namen, {reise, laeufe, suchen, minute}), gebuchte);
}

export const s = (mehr) => rechnen(S, {reise: grundS(), suchen: sucheS, ...mehr});
export const n = (mehr) => rechnen(N, {reise: grundN(), ...mehr});
export const frageRE2 = frageSchluessel('RE 2', z(135));

export const ausfallAnschluss = laeufeVon(0);
ausfallAnschluss[1] = {...ausfallAnschluss[1], ausfall: true};
const haltFehlt = laeufeVon(0);
haltFehlt[0] = {...haltFehlt[0], halte: haltFehlt[0].halte.map((h, i) => i === 2 ? {...h, ausfall: true, fehlt: true} : h)};
const flexBus = reiseBus();
// Der Fußweg am Ende gehört zur geplanten Ankunft.
const FUSS_AM_ENDE = 9;
const mitFussDanach = flexBus.abschnitte.map((a, i) => i === 1 ? {...a, fussDanachMin: FUSS_AM_ENDE} : a);
export const RE4_LAUF = lauf('RE 4', [['C', 163], ['P', 176], ['R', 196], ['E', 210]]);
const gerissen = s({laeufe: laeufeVon(23)});

// Vor der Beobachtung kennt die App nur den Plan, mit den Gleisen aus dem geteilten Text.
const geplant = (mehr) => {
	const r = grundS(mehr);
	return {reise: benennen({...r, abschnitte: r.abschnitte.map((a) => ({...a, gleisAb: gleis(a.zug, a.von.id), gleisAn: gleis(a.zug, a.nach.id)}))}, S), lage: null, jetzt: um(-600)};
};

const zubringer = vollstaendig(reiseZubringer(), 'Bahnhof C');
const FAELLE = [
	['abfahrt', 'Vor dem ersten Zug', s({laeufe: laeufeVon(0), minute: -20})],
	['sicher', 'Umstieg sicher', s({laeufe: laeufeVon(0)})],
	['knapp', 'Umstieg knapp', s({laeufe: laeufeVon(10)})],
	['gefaehrdet', 'Umstieg gefährdet', s({laeufe: laeufeVon(12)})],
	['nicht_erreichbar', 'Anschluss voraussichtlich nicht erreichbar', gerissen],
	['verpasst', 'Anschluss verpasst', s({laeufe: laeufeVon(25), minute: 140, suchen: [suche('C', 139, RE4, RE6)]})],
	['verpasst_nein', 'Verpasst nach „Nein“', s({reise: grundS({zustand: {fragen: {}, antworten: {[frageRE2]: 'nein'}}}), laeufe: laeufeVon(14), minute: 137})],
	['rueckfrage', 'Offene Rückfrage', s({reise: grundS({zustand: {fragen: {[frageRE2]: {art: 'umstieg', zug: 'RE 2', bahnhof: 'Bahnhof C', ab: z(135)}}, antworten: {}}}), laeufe: laeufeVon(14), minute: 137})],
	['weiter_frage', 'Verpasst, Rückfrage nach der Weiterfahrt', s({reise: grundS({zustand: {fragen: {[frageSchluessel('RE 4', z(165))]:
		{art: 'weiter', option: `t4@${H('C').name}`, zug: 'RE 4', bahnhof: 'Bahnhof C', ab: z(165), ankunft: z(210)}}, antworten: {}}}), laeufe: laeufeVon(25), minute: 167, suchen: [suche('C', 139, RE4, RE6)]})],
	['wartet', 'Am Bahnhof, der nächste Zug kommt', s({laeufe: laeufeVon(0), minute: 125})],
	['ausfall_start', 'Der erste Zug fällt aus', n({laeufe: laeufeN(0, true), suchen: [suche('A', 30, ueberRE7, nurRE9)]})],
	['ausfall_anschluss', 'Der Anschluss fällt aus', s({laeufe: ausfallAnschluss})],
	['halt_fehlt', 'Der Zug hält nicht am Umstieg', s({laeufe: haltFehlt, suchen: [suche('B', 30, fahrt('RE 9', 'r9', false, 'B', 80, 'E', 230))]})],
	['vorher', 'Besser schon am Start anders fahren', n({laeufe: laeufeN(22), suchen: [suche('A', 30, ueberRE7, nurRE9), suche('B', 30, ICE3, RE8)]})],
	['vorher_halt', 'Besser einen Halt früher umsteigen', s({laeufe: laeufeVon(23), suchen: [suche('B', 30, fahrt('RE 9', 'r9', false, 'B', 95, 'E', 190)), suche('C', 30, RE4)]})],
	['nach_verpassen_frei', 'Weiterfahrt erst nach dem Verpassen frei', n({laeufe: laeufeN(22), suchen: [suche('B', 30, ICE3, RE8)]})],
	['ersetzt', 'Regionalzug statt gebuchtem Fernzug', rechnen(ZUBRINGER, {reise: zubringer, laeufe: laeufeZubringer(20), minute: 5, suchen: [suche('A', 5, fahrt('RE 8', 'r8', false, 'A', 60, 'C', 200))]})],
	['keine_weiterfahrt', 'Keine Weiterfahrt gefunden', s({laeufe: laeufeVon(23), suchen: []})],
	['gewaehlt_gerissen', 'Andere Verbindung gewählt, gebuchte Fahrt gerissen', waehlen(S, gerissen, 'RE 4', {laeufe: [laeufeVon(23)[0], RE4_LAUF], gebuchte: laeufeVon(23), suchen: [suche('C', 30, RE6)]})],
	['gewaehlt_fahrbar', 'Schnellere Verbindung gewählt, gebuchte Fahrt noch fahrbar', waehlen(S, s({reise: grundS({}, 'flexpreis'), laeufe: laeufeVon(0)}), 'ICE 9', {laeufe: [laeufeVon(0)[0], lauf('ICE 9', [['B', 73], ['E', 150]])], gebuchte: laeufeVon(0)})],
	['zweiter_riss', 'Auch die gewählte Verbindung reißt', waehlen(S, gerissen, 'RE 4', {laeufe: [laeufeVon(55)[0], RE4_LAUF], gebuchte: laeufeVon(55), suchen: [suche('C', 30, RE6)]})],
	['zurueck_gebucht', 'Anderer Zubringer, danach der gebuchte Zug', waehlen(N, n({laeufe: laeufeN(0), suchen: [suche('A', 30, ueberRE7)]}), 'RE 7,ICE 1', {laeufe: [lauf('RE 7', [['A', 33], ['B', 85]]), laeufeN(0)[1]], gebuchte: laeufeN(0)})],
	['bus', 'Mit Bus und Fußweg am Ende', rechnen(S, {reise: {...flexBus, ankunft: z(150 + FUSS_AM_ENDE), abschnitte: mitRichtung(mitFussDanach), planUrsprung: mitRichtung(mitFussDanach)}, laeufe: laeufeBus(0)})],
	['drei_umstiege', 'Drei Umstiege', rechnen(DREI, {reise: grundDrei(), laeufe: laeufeDrei()})],
	['spaeterer_riss', 'Der dritte Umstieg reißt', rechnen(DREI, {reise: grundDrei(), laeufe: laeufeDrei(20), suchen: [suche('D', 30, fahrt('RB 12', 'v6', false, 'D', 372, 'E', 410))]})],
	['zwei_gefaehrdet', 'Am Bahnhof, dieser und der nächste Umstieg gefährdet', rechnen(DREI, {reise: grundDrei(), laeufe: laeufeZwei, minute: 78,
		suchen: [suche('C', 78, fahrt('ICE 71', 'v71', true, 'C', 240, 'D', 320), fahrt('RE 72', 'v72', false, 'C', 245, 'E', 400))]})],
	['woanders', 'Nach „Ich bin woanders“', mitGebuchter(DREI, rechnen(DREI, {reise: abAltona(), minute: 90,
		laeufe: [laeufeDrei()[0], lauf('RE 77', [['K', 98], ['C', 205]]), ...laeufeDrei().slice(2)]}), laeufeDrei())],
	['ohne_gleise', 'Knapp, ohne Gleise', s({laeufe: laeufeVon(10), ohneGleise: true})],
	['vor_beobachtung', 'Vor der Beobachtung', geplant()],
	['vor_beobachtung_problem', 'Vor der Beobachtung, Problem am Vorabend', geplant({zustand: {
		vorabend: {zeit: z(-840), versuche: 1, probleme: [{art: 'ausfall', zug: 'RE 2', planAb: z(135), text: 'RE 2 fällt aus'}]}}})],
];

export const ZUSTAENDE = FAELLE.map(([name, titel, {reise, lage, jetzt}]) => ({name, titel, reise, lage, jetzt}));

export function zustand(name) {
	const s = ZUSTAENDE.find((x) => x.name === name);
	if (!s) throw new Error(`Unbekannter Zustand: ${name}`);
	return s;
}

// Tiefe Kopie, in der jede Zeit um ms verschoben ist, auch in Schlüsseln wie „RE 2@2027-…“.
export const verschieben = (wert, ms) => JSON.parse(JSON.stringify(wert)
	.replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z/g, (t) => new Date(Date.parse(t) + ms).toISOString()));
