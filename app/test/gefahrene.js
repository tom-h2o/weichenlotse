// Erfundene Reisen, die zu Ende sind, für den Rückblick, die Liste „Gefahren“ und die Bilder (test/schau). Sie laufen
// wie in der App durch mehrere Runden: rechnen, Fragen merken, die gebuchte Fahrt weiterführen und einmal nach ihrem
// Weiterkommen suchen. Bahnhöfe und Züge wie in zustaende.js.
import {z} from './fixtures.js';
import {S, N, DREI, benennen, fahrt, suche, lauf, laeufeVon, laeufeN, laeufeDrei, grundS, abAltona, um, rechnen, mitGebuchter, waehlen, s, n,
	frageRE2, ausfallAnschluss, ueberRE7, RE4, RE6, ICE9, ICE3, RE4_LAUF} from './zustaende.js';
import {fragenMerken, annahme} from '../lib/rueckfrage.js';
import {ankunftAmZiel} from '../lib/meile.js';
import {gebuchtFortfuehren, suchPunkt, weiterWaehlen, weiterFortfuehren} from '../lib/gebucht.js';

const NACHLAUF_MIN = 15;
// Die Verspätung wächst erst unterwegs: So hat auch die Kurve etwas zu erzählen.
const VORLAUF = [[-60, 0], [-20, 0], [5, .3], [15, .6]];

// namen: Bahnhöfe; vorher(minute, zustand, anteil) und nachher(minute, zustand): die Lage vor und nach der Wahl;
// weiter: die Verbindungen, die die Suche an der Bruchstelle der gebuchten Fahrt findet; gewaehlt: Vermerk der Wahl.
function gefahren(name, titel, {namen = S, vorher, nachher = vorher, minuten, weiter = [], antworten = {}, gewaehlt = null, protokoll = [], ohneWahl = false}) {
	let zustand = {runde: 0, fragen: {}, antworten: {}, verfolgt: []}, eintrag = null, letzte = null;
	const vermerke = [], runden = [];
	const vermerkt = (minute, art, daten) => vermerke.push({zeit: z(minute), art, daten});
	const schritte = [...VORLAUF.map(([m, anteil]) => [m, vorher, anteil]), ...minuten.map((m, i) => [m, i === 0 ? vorher : nachher, 1])];
	for (const [minute, wie, anteil] of schritte) {
		zustand = {...zustand, runde: zustand.runde + 1, antworten: Object.fromEntries(Object.entries(antworten).filter(([, a]) => a.ab <= minute).map(([k, a]) => [k, a.antwort]))};
		letzte = wie(minute, zustand, anteil);
		runden.push(letzte.lage);
		const anders = Object.fromEntries(Object.entries(zustand.antworten).map(([k, a]) => [k, antworten[k].anders ? 'anders' : a]));
		eintrag = gebuchtFortfuehren(eintrag, {reise: letzte.reise, lage: letzte.lage, antworten: anders, jetzt: letzte.jetzt});
		const punkt = suchPunkt(eintrag);
		if (punkt && !eintrag.suchen) {
			const w = weiterWaehlen(benennen(weiter, namen), punkt, letzte.reise.zielHalt);
			eintrag = {...eintrag, suchen: 1, ...(w ? {weiter: weiterFortfuehren(w, null, letzte.jetzt)} : {ohneSuche: true})};
		} else if (eintrag.weiter) eintrag = {...eintrag, weiter: weiterFortfuehren(eintrag.weiter, null, letzte.jetzt)};
		zustand.fragen = fragenMerken(zustand.fragen, letzte.lage, letzte.jetzt, zustand.antworten);
		if (ohneWahl) zustand.fragen = Object.fromEntries(Object.entries(zustand.fragen).map(([k, f]) => [k, f.wahl ? {...f, wahl: null} : f]));
		const am = letzte.lage.beendet ? ankunftAmZiel(letzte.lage.plan.at(-1)) : null;
		const angenommen = annahme(zustand, letzte.lage, letzte.reise.ankunft, letzte.jetzt);
		if (!zustand.ankunft && am && Date.parse(am) + NACHLAUF_MIN * 60000 <= letzte.jetzt) {
			zustand.ankunft = am;
			vermerkt(minute, 'angekommen', {ankunft: am, abweichungMin: letzte.lage.abweichungMin});
		} else if (angenommen?.neu) {
			zustand.ankunft = angenommen.ankunft;
			vermerkt(minute, 'angekommen', angenommen.vermerk);
		}
	}
	if (gewaehlt) vermerkt(minuten[0] + 1, 'gewählt', gewaehlt);
	if (!zustand.ankunft) vermerkt(minuten.at(-1), 'ohne-ankunft', null);
	const reise = {...letzte.reise, status: 'beendet', zustand: {ankunft: null, ...zustand, gebuchtFahrt: {...eintrag, fertig: true}, eigeneReiseFertig: true}};
	const alle = [...benennen(protokoll, namen), ...vermerke].sort((a, b) => Date.parse(a.zeit) - Date.parse(b.zeit));
	return {name, titel, reise, lage: letzte.lage, jetzt: letzte.jetzt, protokoll: alle, runden};
}

const fragenIn = (zustand, art) => ({reise: grundS({zustand}, art)});
const ERST = laeufeVon(0)[0], SPAET = laeufeVon(23)[0];
const IC8 = fahrt('IC 8', 'i8', true, 'C', 160, 'E', 189);
const nachRE4 = [{abschnitte: [RE4]}, {abschnitte: [RE6]}];
const wahl = (ausstieg, zuege, ankunft) => ({ausstieg, zuege, ankunft: z(ankunft), ampel: 'sicher', erlaubt: true});

// Der ICE 1 verspätet sich, der RE 2 ist weg; gewählt wird am Bahnsteig in Stuttgart.
const reisst = (art) => (minute, zustand, anteil) => s({...fragenIn(zustand, art), laeufe: laeufeVon(Math.round(23 * anteil)), minute, suchen: [suche('C', 30, IC8, RE4, RE6)]});
const RE2_SPAET = lauf('RE 2', [['C', 133], ['P', 146], ['R', 166], ['E', 180]], 24);
const faelltAus = (minute, zustand) => s({...fragenIn(zustand), laeufe: ausfallAnschluss, minute});
const amICE9 = (gebuchte) => (minute, zustand) => waehlen(S, s({...fragenIn(zustand, 'flexpreis'), laeufe: laeufeVon(0)}), 'ICE 9',
	{laeufe: [ERST, lauf('ICE 9', [['B', 73], ['E', 150]])], gebuchte, minute});
const nieGeantwortet = (minute, zustand, anteil) => s({...fragenIn(zustand), laeufe: laeufeVon(Math.round(25 * anteil)), minute,
	suchen: [suche('C', minute < 139 ? minute : 139, RE4, RE6)]});
const ueberAltona = (minute) => mitGebuchter(DREI, rechnen(DREI, {reise: abAltona(), minute,
	laeufe: [laeufeDrei()[0], lauf('RE 77', [['K', 98], ['C', 205]]), ...laeufeDrei().slice(2)]}), laeufeDrei());

const RISS_GLEICH = {
	vorher: reisst('sparpreis'), weiter: nachRE4, minuten: [30, 100, 140, 175, 200, 230, 250], gewaehlt: wahl(S.C, ['RE 4'], 210),
	nachher: (minute, zustand) => waehlen(S, reisst('sparpreis')(30, zustand, 1), 'RE 4', {laeufe: [SPAET, RE4_LAUF], gebuchte: laeufeVon(23), minute}),
};
const ohneGebuchte = (g, mehr) => {
	const {gebuchtFahrt, ...zustand} = g.reise.zustand;
	return {...g, reise: {...g.reise, zustand}, ...mehr};
};

export const GEFAHRENE = [
	gefahren('gehalten', 'Wie gebucht angekommen', {vorher: (minute, zustand, anteil) => s({...fragenIn(zustand), laeufe: laeufeVon(Math.round(4 * anteil)), minute}), minuten: [30, 100, 140, 160, 190, 200]}),
	gefahren('gehalten_spaet', 'Mit der gebuchten Fahrt, 24 min später', {vorher: (minute, zustand) => s({...fragenIn(zustand), laeufe: [ERST, RE2_SPAET], minute}), minuten: [30, 100, 140, 165, 190, 225]}),
	gefahren('riss_gewechselt', 'Am Riss umgestiegen, früher da', {
		vorher: reisst('flexpreis'), weiter: [{abschnitte: [RE4]}], minuten: [30, 100, 140, 175, 190, 210, 250], gewaehlt: wahl(S.C, ['IC 8'], 189),
		nachher: (minute, zustand) => waehlen(S, reisst('flexpreis')(30, zustand, 1), 'IC 8', {laeufe: [SPAET, lauf('IC 8', [['C', 158], ['E', 189]])], gebuchte: laeufeVon(23), minute}),
	}),
	gefahren('riss_gleich', 'Am Riss umgestiegen, gleich schnell', RISS_GLEICH),
	gefahren('ausfall_gewechselt', 'Der gebuchte Anschluss fiel aus', {
		vorher: faelltAus, weiter: nachRE4, minuten: [30, 100, 140, 175, 200, 230, 250], gewaehlt: wahl(S.C, ['RE 4'], 210),
		nachher: (minute, zustand) => waehlen(S, faelltAus(30, zustand), 'RE 4', {laeufe: [ERST, RE4_LAUF], gebuchte: ausfallAnschluss, minute}),
	}),
	gefahren('frueher_abgewichen', 'Früher ausgestiegen, die gebuchte Fahrt hielt', {
		vorher: (minute, zustand) => s({...fragenIn(zustand, 'flexpreis'), laeufe: laeufeVon(0), minute}), nachher: amICE9(laeufeVon(0)),
		minuten: [30, 65, 100, 140, 170, 200], gewaehlt: wahl(S.B, ['ICE 9'], 150),
	}),
	gefahren('spaeter_gerissen', 'Früher ausgestiegen, die gebuchte Fahrt riss später', {
		vorher: (minute, zustand) => s({...fragenIn(zustand, 'flexpreis'), laeufe: laeufeVon(0), minute}), nachher: amICE9(laeufeVon(23)), weiter: nachRE4,
		minuten: [30, 65, 100, 140, 170, 200, 250], gewaehlt: wahl(S.B, ['ICE 9'], 150),
	}),
	gefahren('zwei_weichen', 'Anderer Zubringer, danach der gebuchte Zug', {
		namen: N, vorher: (minute) => n({laeufe: laeufeN(0), minute, suchen: [suche('A', 30, ueberRE7)]}), weiter: [{abschnitte: [ICE3]}],
		nachher: (minute) => waehlen(N, n({laeufe: laeufeN(0), suchen: [suche('A', 30, ueberRE7)]}), 'RE 7,ICE 1',
			{laeufe: [lauf('RE 7', [['A', 33], ['B', 85]]), laeufeN(0)[1]], gebuchte: laeufeN(22), minute}),
		minuten: [30, 60, 95, 120, 160, 200, 250], gewaehlt: wahl(N.A, ['RE 7', 'ICE 1'], 180),
	}),
	gefahren('umweg', 'Über einen anderen Bahnhof, danach wieder wie gebucht', {
		namen: DREI, vorher: ueberAltona, minuten: [70, 90, 120, 180, 208, 260, 305, 340, 370],
		protokoll: [{zeit: z(65), art: 'korrigiert', daten: {zuege: ['RE 77', 'ICE 7', 'RB 8'], ankunft: z(350)}}],
	}),
	gefahren('anderer_zug', '„Anderer Zug“ geantwortet, keine Weiterfahrt gewählt', {
		vorher: (minute, zustand, anteil) => s({...fragenIn(zustand), laeufe: laeufeVon(Math.round(14 * anteil)), minute, suchen: [suche('C', minute < 137 ? minute : 137, RE4, RE6)]}),
		antworten: {[frageRE2]: {antwort: 'nein', anders: true, ab: 137}}, minuten: [30, 100, 131, 137, 150, 160, 170, 200, 216, 230],
		protokoll: [{zeit: z(137), art: 'antwort', daten: {schluessel: frageRE2, zug: 'RE 2', antwort: 'nein', anders: true}}],
	}),
	gefahren('angenommen', 'Anschluss weg, nie geantwortet', {vorher: nieGeantwortet, weiter: nachRE4, minuten: [30, 100, 139, 150, 160, 170, 190, 216, 245]}),
	gefahren('angenommen_ohne_zuege', 'Dasselbe, die Weiterfahrt ist nicht gemerkt', {vorher: nieGeantwortet, weiter: nachRE4, minuten: [30, 100, 139, 150, 160, 170, 190, 216, 245], ohneWahl: true}),
	gefahren('ohne_ankunft', 'Anschluss ausgefallen, keine Weiterfahrt', {vorher: (minute, zustand) => s({...fragenIn(zustand), laeufe: ausfallAnschluss, minute, suchen: []}), minuten: [30, 100, 140, 200, 360]}),
	ohneGebuchte(gefahren('ohne_lage', 'Verwaist, nie beobachtet', {vorher: (minute, zustand) => s({...fragenIn(zustand), laeufe: ausfallAnschluss, minute, suchen: []}), minuten: [30, 360]}),
		{lage: null, runden: []}),
	ohneGebuchte(gefahren('alt', 'Von vor der gebuchten Fahrt', RISS_GLEICH)),
];

export function gefahrene(name) {
	const g = GEFAHRENE.find((x) => x.name === name);
	if (!g) throw new Error(`Unbekannte Reise: ${name}`);
	return g;
}
