import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, uebernehmen} from '../lib/lage.js';
import {frageSchluessel, fragenMerken, offeneFrage, angenommeneAnkunft, annahme, antwortFolge, optionInLage, aenderbar, antwortFenster, zugSchluessel, zugFinden, eingabeIstGefragterZug, zugEingabe, lageNachRunde} from '../lib/rueckfrage.js';
import {meldungen} from '../lib/melden.js';
import {z, H, halt, reise, laeufe, suchen, leg, jetzt} from './fixtures.js';

const lageZu = (versp, t = jetzt, zustand = {}) =>
	berechne({reise: {...reise(false), zustand}, laeufe: laeufe(versp), suchen: suchen(), bahn: {}, verlauf: [], jetzt: t});
const nach = new Date(z(136)).getTime();

test('Schlüssel aus Zug und Plan-Abfahrt', () => {
	assert.equal(frageSchluessel('RE 2', z(135)), `RE 2@${z(135)}`);
});

test('fragenMerken merkt einen gefährdeten Umstieg, nicht den nur durch den Trend gefährdeten', () => {
	const f = fragenMerken({}, lageZu(12), jetzt);
	assert.deepEqual(Object.keys(f), [frageSchluessel('RE 2', z(135))]);
	assert.equal(f[frageSchluessel('RE 2', z(135))].art, 'umstieg');
	assert.deepEqual(fragenMerken({}, lageZu(9), jetzt), {});
});

test('offeneFrage erst nach der Abfahrt, nicht beantwortet, nicht nach der Ankunft', () => {
	const fragen = fragenMerken({}, lageZu(12), jetzt);
	const k = frageSchluessel('RE 2', z(135));
	const o = (t, antworten = {}, v = 12) => offeneFrage({fragen, antworten, plan: lageZu(v, t).plan}, t);
	assert.equal(o(jetzt), null);
	assert.deepEqual([o(nach).text, o(nach).art, o(nach).schluessel], ['Sitzt du im RE 2?', 'umstieg', k]);
	assert.equal(o(nach, {[k]: 'ja'}), null);
	assert.equal(o(new Date(z(200)).getTime(), {}, 0), null);
});

test('offeneFrage nennt die Abfahrt', () => {
	const fragen = fragenMerken({}, lageZu(12), jetzt);
	const k = frageSchluessel('RE 2', z(135));
	const plan = lageZu(12, nach).plan;
	assert.equal(offeneFrage({fragen, antworten: {}, plan}, nach).ab, plan.find((p) => p.zug === 'RE 2').ab);
	// Beim Umstieg zählt die Abfahrt laut Plan dieser Runde, nicht die gemerkte.
	const alt = {[k]: {...fragen[k], ab: z(100)}};
	assert.equal(offeneFrage({fragen: alt, antworten: {}, plan}, nach).ab, plan.find((p) => p.zug === 'RE 2').ab);
	const l = nein();
	const weiter = fragenMerken({}, l, nach);
	const ab = l.ankunft.weiter.erster.ab;
	assert.equal(offeneFrage({fragen: weiter, antworten: {}, plan: l.plan}, new Date(ab).getTime()).ab, ab);
});

test('angenommeneAnkunft erst fünf Minuten nach der Ankunft der Weiterfahrt', () => {
	const l = lageZu(12, nach, {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}});
	assert.ok(l.verpasst && l.ankunft.weiter);
	const fragen = fragenMerken({}, l, nach);
	const an = l.ankunft.weiter.ankunft;
	assert.equal(fragen[frageSchluessel(l.ankunft.weiter.erster.zug, l.ankunft.weiter.erster.planAb)].art, 'weiter');
	assert.equal(angenommeneAnkunft({fragen, antworten: {}}, l, new Date(an).getTime() + 4 * 60000), null);
	assert.equal(angenommeneAnkunft({fragen, antworten: {}}, l, new Date(an).getTime() + 5 * 60000), an);
});

const nein = () => lageZu(12, nach, {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}});
const kWeiter = (l) => frageSchluessel(l.ankunft.weiter.erster.zug, l.ankunft.weiter.erster.planAb);

test('offeneFrage: Weiterfahrt nach ihrer Abfahrt offen, nach ihrer Ankunft nicht mehr', () => {
	const l = nein();
	const fragen = fragenMerken({}, l, nach);
	const w = l.ankunft.weiter;
	assert.equal(offeneFrage({fragen, antworten: {}, plan: l.plan}, new Date(w.erster.ab).getTime() - 60000), null);
	assert.equal(offeneFrage({fragen, antworten: {}, plan: l.plan}, new Date(w.erster.ab).getTime()).art, 'weiter');
	assert.equal(offeneFrage({fragen, antworten: {}, plan: l.plan}, new Date(w.ankunft).getTime()), null);
});

test('fragenMerken speichert den Bahnhof der Weiterfahrt als Namen', () => {
	const l = nein();
	assert.equal(typeof l.ankunft.weiter.bahnhof, 'object');
	const f = fragenMerken({}, l, nach)[kWeiter(l)];
	assert.equal(f.bahnhof, l.ankunft.weiter.bahnhof.name);
	assert.equal(typeof f.bahnhof, 'string');
	// Die Option selbst liegt dabei, damit „Ja“ sie auch übernehmen kann, wenn sie aus der Liste fällt.
	assert.equal(f.wahl.id, l.ankunft.weiter.optionId);
	assert.deepEqual(f.wahl.abschnitte.map((a) => a.zug), ['RE 4']);
});

test('fragenMerken hält die Frage nach einer Weiterfahrt fest, die gerade fährt, nicht ohne verpassten Anschluss', () => {
	const l = nein();
	const k = kWeiter(l);
	const gemerkt = fragenMerken({}, l, nach);
	// Eine Minute nach der Abfahrt von RE 4 (165) ist sie nicht mehr die aktuelle Weiterfahrt, bleibt aber.
	const kurz = new Date(z(166)).getTime();
	const spaeter = lageZu(12, kurz, {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}});
	assert.equal(spaeter.ankunft.weiter, null);
	const fest = fragenMerken(gemerkt, spaeter, kurz);
	assert.equal(fest[k].fest, true);
	// Festgehalten bleibt sie auch Runden später.
	assert.equal(fragenMerken(fest, spaeter, new Date(z(200)).getTime())[k].fest, true);
	// Ohne verpassten Anschluss entfällt auch die festgehaltene.
	assert.equal(fragenMerken(fest, lageZu(0, kurz), kurz)[k], undefined);
});

test('fragenMerken lässt überholte und nicht mehr aktuelle Weiterfahrten fallen', () => {
	const l = nein();
	const alt = {art: 'weiter', option: 'x', zug: 'ICE 7', bahnhof: 'Bahnhof C', ab: z(100), ankunft: z(150)};
	const f = fragenMerken({[frageSchluessel('ICE 7', z(100))]: alt}, l, nach);
	assert.deepEqual(Object.keys(f).filter((k) => f[k].art === 'weiter'), [kWeiter(l)]);
	// Beantwortete bleiben.
	const b = fragenMerken({[frageSchluessel('ICE 7', z(100))]: alt}, l, nach, {[frageSchluessel('ICE 7', z(100))]: 'nein'});
	assert.equal(Object.keys(b).filter((k) => b[k].art === 'weiter').length, 2);
	// Ohne verpassten Anschluss entfällt die unbeantwortete Weiterfahrt.
	const ohne = fragenMerken(fragenMerken({}, l, nach), lageZu(0), nach);
	assert.equal(Object.values(ohne).some((x) => x.art === 'weiter'), false);
});

test('annahme: beendet die Reise mit der Ankunft der Weiterfahrt, nur einmal vermerken', () => {
	const l = nein();
	const fragen = fragenMerken({}, l, nach);
	const an = new Date(l.ankunft.weiter.ankunft).getTime();
	assert.equal(annahme({fragen}, l, z(180), an + 4 * 60000), null);
	const a = annahme({fragen}, l, z(180), an + 5 * 60000);
	assert.equal(a.neu, true);
	assert.equal(a.vermerk.angenommen, true);
	assert.equal(a.vermerk.ankunft, l.ankunft.weiter.ankunft);
	assert.equal(typeof a.vermerk.abweichungMin, 'number');
	assert.equal(annahme({fragen, ankunft: a.ankunft}, l, z(180), an + 5 * 60000).neu, false);
});

// Wie die Runde es tut, Minute für Minute: berechne, Push, Fragen merken, Annahme.
// antworten: {Minute: (zustand) => Schlüssel und Antwort, die in dieser Minute gegeben werden}.
function runden({versp = 12, von = 100, bis = 260, antworten = {}, suche = suchen} = {}) {
	const r = reise(false);
	const zustand = {fragen: {}, antworten: {}, gemeldet: []};
	const log = [];
	for (let m = von; m <= bis; m++) {
		const t = new Date(z(m)).getTime();
		const a = antworten[m]?.(zustand);
		if (a) zustand.antworten[a[0]] = a[1];
		const l = berechne({reise: {...r, zustand}, laeufe: laeufe(versp), suchen: suche(), bahn: {}, verlauf: [], jetzt: t});
		const push = meldungen(l, zustand.gemeldet);
		zustand.gemeldet = push.gemeldet;
		zustand.fragen = fragenMerken(zustand.fragen, l, t, zustand.antworten);
		const an = annahme(zustand, l, r.ankunft, t);
		log.push({m, frage: l.frage?.text ?? null, push: push.neu, annahme: an});
		if (an) break;
	}
	return log;
}
const ersteMinute = (log, text) => log.find((x) => x.frage === text)?.m ?? null;
const weiterFrage = (zug) => (zustand) => [Object.keys(zustand.fragen).find((k) => zustand.fragen[k].zug === zug && zustand.fragen[k].art === 'weiter'), 'nein'];
// Ab Bahnhof C fährt nach RE 4 noch RE 6 (ab 175, an 220).
const suchenMitRe6 = () => suchen().map((s) => s.halt.name !== 'Bahnhof C' ? s
	: {...s, verbindungen: [...s.verbindungen, {abschnitte: [leg('RE 6', 't6', false, 'C', 175, 'E', 220)]}]});

test('Runde für Runde: nach „Nein“ fragt die App bei der Abfahrt von frühestens noch einmal und nimmt dann die Ankunft an', () => {
	const log = runden({antworten: {137: () => [frageSchluessel('RE 2', z(135)), 'nein']}});
	assert.equal(ersteMinute(log, 'Sitzt du im RE 2?'), 135);
	// RE 4 fährt um 165: Dann steht die zweite Frage da, und sie geht als Push hinaus.
	assert.equal(ersteMinute(log, 'Sitzt du im RE 4?'), 165);
	assert.ok(log.some((x) => x.push.some((p) => p.text === 'Sitzt du im RE 4?')));
	// Unbeantwortet endet die Reise fünf Minuten nach der Ankunft von RE 4 (210).
	const ende = log.at(-1);
	assert.equal(ende.m, 215);
	assert.equal(ende.annahme?.ankunft, z(210));
	assert.equal(ende.annahme.vermerk.angenommen, true);
});

test('Runde für Runde: ohne Antwort entscheiden die Daten, die zweite Frage kommt trotzdem', () => {
	const log = runden({versp: 20});
	// Die erste Frage bleibt stehen, bis RE 2 angekommen wäre (180); dann folgt die nach RE 4.
	assert.equal(ersteMinute(log, 'Sitzt du im RE 2?'), 135);
	assert.equal(ersteMinute(log, 'Sitzt du im RE 4?'), 180);
	assert.equal(log.at(-1).annahme?.ankunft, z(210));
});

test('Runde für Runde: „Nein“ auch auf die zweite Frage führt zum nächsten Zug', () => {
	const log = runden({suche: suchenMitRe6, antworten: {137: () => [frageSchluessel('RE 2', z(135)), 'nein'], 166: weiterFrage('RE 4')}});
	assert.equal(ersteMinute(log, 'Sitzt du im RE 4?'), 165);
	assert.equal(ersteMinute(log, 'Sitzt du im RE 6?'), 175);
	assert.equal(log.at(-1).annahme?.ankunft, z(220));
});

test('angenommeneAnkunft: nicht ohne verpassten Anschluss, nicht nach „Nein“, nicht vor der Abfahrt', () => {
	const l = nein();
	const fragen = fragenMerken({}, l, nach);
	const k = kWeiter(l);
	const spaet = new Date(l.ankunft.weiter.ankunft).getTime() + 10 * 60000;
	assert.equal(angenommeneAnkunft({fragen, antworten: {}}, l, spaet), l.ankunft.weiter.ankunft);
	assert.equal(angenommeneAnkunft({fragen, antworten: {}}, lageZu(0, spaet), spaet), null);
	assert.equal(angenommeneAnkunft({fragen, antworten: {[k]: 'nein'}}, l, spaet), null);
	assert.equal(angenommeneAnkunft({fragen, antworten: {}}, l, new Date(l.ankunft.weiter.erster.ab).getTime() - 60000), null);
});

test('antwortFolge: nur gemerkte Fragen, nur ja oder nein', () => {
	const l = nein();
	const fragen = fragenMerken({}, l, nach);
	assert.equal(antwortFolge(fragen, 'gibt es nicht', 'ja', l), null);
	assert.equal(antwortFolge(fragen, 'constructor', 'ja', l), null);
	assert.equal(antwortFolge(fragen, kWeiter(l), 'vielleicht', l), null);
	assert.equal(antwortFolge(undefined, kWeiter(l), 'ja', l), null);
});

test('antwortFolge: Umstiegsfrage legt die Antwort ab, sonst nichts', () => {
	const fragen = fragenMerken({}, lageZu(12), jetzt);
	const k = frageSchluessel('RE 2', z(135));
	assert.deepEqual(antwortFolge(fragen, k, 'ja', null), {frage: fragen[k], speichern: 'ja', option: null});
	assert.deepEqual(antwortFolge(fragen, k, 'nein', null), {frage: fragen[k], speichern: 'nein', option: null});
});

test('antwortFolge: „Ja“ auf die Weiterfahrt übernimmt sie, aus der Liste, aus allen Verbindungen oder aus der Frage', () => {
	const l = nein();
	const fragen = fragenMerken({}, l, nach);
	const k = kWeiter(l);
	const o = optionInLage(l, fragen[k].option);
	assert.ok(o);
	assert.equal(antwortFolge(fragen, k, 'ja', l).option, o);
	assert.equal(antwortFolge(fragen, k, 'ja', l).speichern, 'ja');
	// Nur noch unter „Alle Verbindungen anzeigen“.
	const nurWeitere = {...l, alternativen: [], weitere: [o]};
	assert.equal(antwortFolge(fragen, k, 'ja', nurWeitere).option, o);
	// Gar nicht mehr in der Lage: die mit der Frage gemerkte Option.
	const weg = {...l, alternativen: [], weitere: []};
	assert.deepEqual(antwortFolge(fragen, k, 'ja', weg).option.abschnitte.map((a) => a.zug), ['RE 4']);
	// Ohne gemerkte Option bleibt die Frage offen: kein „Ja“, das nichts übernimmt.
	const ohne = {[k]: {...fragen[k], wahl: null}};
	assert.deepEqual(antwortFolge(ohne, k, 'ja', weg), {frage: ohne[k], speichern: null, option: null});
	// „Nein“ übernimmt nichts.
	assert.deepEqual(antwortFolge(fragen, k, 'nein', l), {frage: fragen[k], speichern: 'nein', option: null});
});

test('fragenMerken: Umstiegsfrage folgt der Lage bis zur Abfahrt', () => {
	const k = frageSchluessel('RE 2', z(135));
	const t = (m) => new Date(z(m)).getTime();
	const r = (m, l) => berechne({reise: {...reise(false), zustand: {}}, laeufe: l, suchen: suchen(), bahn: {}, verlauf: [], jetzt: t(m)});
	// Um 100 gefährdet (3 min), gemerkt mit Abfahrt 135.
	const f1 = fragenMerken({}, r(100, laeufe(12)), t(100));
	assert.equal(f1[k].ab, z(135));
	// Um 120 hat RE 2 eine Minute Verspätung: Die Frage folgt der neuen Abfahrt.
	const f2 = fragenMerken(f1, r(120, laeufe(13, 1)), t(120));
	assert.equal(f2[k].ab, z(136));
	assert.equal(offeneFrage({fragen: f2, antworten: {}, plan: r(135, laeufe(13, 1)).plan}, t(135)), null);
	assert.equal(offeneFrage({fragen: f2, antworten: {}, plan: r(136, laeufe(13, 1)).plan}, t(136)).text, 'Sitzt du im RE 2?');
	// RE 2 fährt 10 Minuten später, der Umstieg ist wieder sicher: Die Frage entfällt.
	const f3 = fragenMerken(f1, r(120, laeufe(12, 10)), t(120));
	assert.equal(f3[k], undefined);
	assert.equal(r(136, laeufe(12, 10)).frage, null);
	// Eine beantwortete Frage bleibt.
	assert.equal(fragenMerken(f1, r(120, laeufe(12, 10)), t(120), {[k]: 'ja'})[k].art, 'umstieg');
});

test('offeneFrage: auch eine alt gemerkte Umstiegsfrage erst bei der Abfahrt laut Plan', () => {
	const k = frageSchluessel('RE 2', z(135));
	const fragen = {[k]: {art: 'umstieg', zug: 'RE 2', bahnhof: 'Bahnhof C', ab: z(135)}};
	const t = new Date(z(136)).getTime();
	const plan = berechne({reise: {...reise(false), zustand: {}}, laeufe: laeufe(12, 10), suchen: suchen(), bahn: {}, verlauf: [], jetzt: t}).plan;
	assert.equal(offeneFrage({fragen, antworten: {}, plan}, t), null);
});

test('fragenMerken fragt nicht nach einem ausgefallenen Anschluss oder bei fehlendem Halt', () => {
	const fall = laeufe(0);
	fall[1] = {...fall[1], ausfall: true};
	const l = berechne({reise: {...reise(false), zustand: {}}, laeufe: fall, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(l.plan[0].umstieg.stufeOhneTrend, 'nicht_erreichbar');
	assert.deepEqual(fragenMerken({}, l, jetzt), {});
	const fehlt = laeufe(0);
	fehlt[0] = {...fehlt[0], halte: [halt('A', 0), halt('B', 60), {...halt('C', 120), ausfall: true, fehlt: true}]};
	const h = berechne({reise: {...reise(false), zustand: {}}, laeufe: fehlt, suchen: suchen(), bahn: {}, verlauf: [], jetzt});
	assert.equal(h.plan[0].haltFehlt, true);
	assert.deepEqual(fragenMerken({}, h, jetzt), {});
});

test('antwortFolge: „Anderer Zug …“ gilt wie „Nein“ und springt zu den Alternativen', () => {
	const fragen = fragenMerken({}, lageZu(12), jetzt);
	const k = frageSchluessel('RE 2', z(135));
	assert.deepEqual(antwortFolge(fragen, k, 'anders', null), {frage: fragen[k], speichern: 'nein', option: null, anker: 'alternativen'});
	// Danach rechnet die Lage ab Bahnhof C, wo man steht.
	const l = lageZu(12, nach, {antworten: {[k]: 'nein'}});
	assert.deepEqual(l.verpasst, {bahnhof: 'Bahnhof C'});
	assert.equal(l.inGefahr, true);
	assert.ok(l.alternativen.some((o) => o.ausstieg.name === 'Bahnhof C'));
});

test('Runde für Runde: nach der Ankunft der unbeantworteten Weiterfahrt keine neue Frage und keine alte Meldung bis zum Ende', () => {
	const nachMinute = (log, m) => log.filter((x) => x.m > m);
	// Nur Daten, ab C auch RE 6: Die Frage nach RE 4 steht bis zu seiner Ankunft (210). Danach fragt die App nicht
	// nach RE 6 und meldet den verpassten Anschluss nicht mehr nach; um 215 endet die Reise mit der Ankunft von RE 4.
	for (const suche of [suchen, suchenMitRe6]) {
		const log = runden({versp: 20, suche});
		assert.equal(ersteMinute(log, 'Sitzt du im RE 6?'), null);
		assert.deepEqual(nachMinute(log, 180).flatMap((x) => x.push), []);
		assert.equal(log.at(-1).m, 215);
		assert.equal(log.at(-1).annahme?.ankunft, z(210));
	}
	// Nach „Nein“ auf RE 2, RE 4 ohne Antwort: ebenso.
	const log = runden({suche: suchenMitRe6, antworten: {137: () => [frageSchluessel('RE 2', z(135)), 'nein']}});
	assert.equal(ersteMinute(log, 'Sitzt du im RE 4?'), 165);
	assert.equal(ersteMinute(log, 'Sitzt du im RE 6?'), null);
	assert.deepEqual(nachMinute(log, 165).flatMap((x) => x.push), []);
	assert.equal(log.at(-1).annahme?.ankunft, z(210));
});

test('aenderbar: nur eine Antwort, die keinen Plan übernommen hat', () => {
	const fragen = {a: {art: 'umstieg'}, w: {art: 'weiter'}};
	assert.equal(aenderbar(fragen, {a: 'ja', w: 'ja'}, 'a'), true);
	assert.equal(aenderbar(fragen, {a: 'ja', w: 'ja'}, 'w'), false);
	assert.equal(aenderbar(fragen, {w: 'nein'}, 'w'), true);
	assert.equal(aenderbar(fragen, {x: 'ja'}, 'x'), false);
	assert.equal(aenderbar(fragen, {}, 'a'), false);
	assert.equal(aenderbar(undefined, undefined, 'a'), false);
});

test('festgehalten bleibt die Frage nach der Weiterfahrt, auch lange nach der Abfahrt', () => {
	const frage = {art: 'weiter', zug: 'RE 9', ab: z(140), ankunft: z(260)};
	const lage = lageZu(12, nach, {antworten: {[frageSchluessel('RE 2', z(135))]: 'nein'}});
	const spaet = new Date(z(200)).getTime();
	assert.equal(fragenMerken({w: frage}, lage, spaet).w, undefined);
	assert.deepEqual(fragenMerken({w: {...frage, fest: true}}, lage, spaet).w, {...frage, fest: true});
});

test('antwortFenster: solange der Zug im Plan nicht angekommen ist, sonst bis zur Ankunft der Weiterfahrt', () => {
	const umstieg = {art: 'umstieg', zug: 'RE 2'};
	const weiter = {art: 'weiter', zug: 'RE 4', ankunft: z(210)};
	const lage = (status) => ({plan: [{zug: 'RE 2', status}]});
	const um = (min) => new Date(z(min)).getTime();
	assert.equal(antwortFenster('k', umstieg, lage('läuft'), um(150)), true);
	assert.equal(antwortFenster('k', umstieg, lage('fertig'), um(150)), false);
	assert.equal(antwortFenster('k', umstieg, {plan: []}, um(150)), false);
	assert.equal(antwortFenster('k', weiter, lage('läuft'), um(209)), true);
	assert.equal(antwortFenster('k', weiter, lage('läuft'), um(210)), false);
	assert.equal(antwortFenster('k', {...weiter, zug: 'RE 2'}, lage('fertig'), um(150)), false);
	assert.equal(antwortFenster('k', umstieg, null, um(150)), false);
	assert.equal(antwortFenster('k', undefined, lage('läuft'), um(150)), false);
});

test('zugSchluessel: ganzer Name, Teil vor der Klammer, Nummer in der Klammer', () => {
	assert.deepEqual(zugSchluessel('RE4 (26414)'), ['re4(26414)', 're4', '26414']);
	assert.deepEqual(zugSchluessel('ICE 654'), ['ice654']);
	assert.deepEqual(zugSchluessel('S 1'), ['s1']);
	assert.deepEqual(zugSchluessel(''), []);
	assert.deepEqual(zugSchluessel(null), []);
});

// Optionen ab Bahnhof C: erster Zug und dessen Abfahrt.
const opt = (zug, ab, tripId, mehr = {}) => ({
	id: `${tripId}@Bahnhof C`, ausstieg: H('C'), erlaubt: true, ankunft: z(ab + 45),
	abschnitte: [{zug, tripId, von: H('C'), nach: H('E'), planAb: z(ab), ab: z(ab), planAn: z(ab + 45), an: z(ab + 45)}], ...mehr,
});
const um = (min) => new Date(z(min)).getTime();
const lageMitZuegen = {
	alternativen: [opt('RE4 (26414)', 140, 'a'), opt('ICE 654', 150, 'b')],
	weitere: [opt('RE4 (26416)', 200, 'c'), opt('RB 7', 210, 'd', {erlaubt: false})],
};

test('zugFinden: Schreibweise egal, Nummer in Klammern trifft auch', () => {
	const id = (eingabe, t = um(138)) => zugFinden(lageMitZuegen, eingabe, t)?.id ?? null;
	assert.equal(id('26414'), 'a@Bahnhof C');
	for (const e of ['re 4', 'RE4', ' RE 4 ']) assert.equal(zugFinden(lageMitZuegen, e, um(138)).mehrere[0].id, 'a@Bahnhof C', e);
	assert.equal(id('ice654'), 'b@Bahnhof C');
	assert.equal(id('ICE 654'), 'b@Bahnhof C');
	assert.equal(id('26416'), 'c@Bahnhof C');
});

// Fenster am Bahnhof der Frage: ab seit (bis jetzt + 10 min).
const fenster = (seit, mehr = {}) => ({seit: um(seit), ...mehr});
const zuege = (r) => r?.mehrere?.map((o) => o.id) ?? r?.id ?? null;

test('zugFinden: mehrere gleichnamige (RE 4 im Takt): zur Wahl, nach Abfahrt sortiert, nicht der nächste an jetzt', () => {
	assert.deepEqual(zuege(zugFinden(lageMitZuegen, 'RE 4', um(195))), ['a@Bahnhof C', 'c@Bahnhof C']);
	assert.deepEqual(zuege(zugFinden(lageMitZuegen, 'RE 4', um(195), {fenster: fenster(105)})), ['a@Bahnhof C', 'c@Bahnhof C']);
});

test('zugFinden: auch ohne Fenster werden zwei passende Züge zur Wahl', () => {
	const lage = {alternativen: [opt('RB 7', 200, 'y')], weitere: [opt('RB 7', 140, 'x')]};
	assert.deepEqual(zuege(zugFinden(lage, 'RB 7', um(150))), ['x@Bahnhof C', 'y@Bahnhof C']);
});

test('zugFinden: im Fenster am Bahnhof zählt nur, was dort bis jetzt + 10 min abfuhr', () => {
	const finde = (seit, t, mehr) => zuege(zugFinden(lageMitZuegen, 'RE 4', um(t), {fenster: fenster(seit, mehr)}));
	// Der spätere (200) fährt erst in mehr als 10 min: nur der frühere.
	assert.equal(finde(100, 150), 'a@Bahnhof C');
	// Der frühere (140) fuhr vor „seit“: nur der spätere.
	assert.equal(finde(150, 195), 'c@Bahnhof C');
	// Die Grenzen zählen mit.
	assert.deepEqual(finde(140, 190), ['a@Bahnhof C', 'c@Bahnhof C']);
	// Keiner im Fenster.
	assert.equal(finde(100, 120), null);
	assert.equal(finde(201, 260), null);
});

test('zugFinden: passt keiner ins Fenster, mit spaeter der nächste, der erst noch fährt', () => {
	const finde = (eingabe, seit, t) => zuege(zugFinden(lageMitZuegen, eingabe, um(t), {fenster: fenster(seit, {spaeter: true})}));
	assert.equal(finde('RE 4', 30, 120), 'a@Bahnhof C');
	assert.equal(finde('RB 7', 48, 138), 'd@Bahnhof C');
	// Ein früherer als das Fenster wird dadurch nicht wieder gefunden.
	assert.equal(finde('RE 4', 201, 260), null);
	// Gibt es einen im Fenster, zählen die späteren nicht.
	assert.equal(finde('RE 4', 100, 150), 'a@Bahnhof C');
});

test('zugFinden: derselbe Zug mit zwei Weiterfahrten ist ein Treffer, die erste Option', () => {
	const o = opt('RE 4', 140, 'a');
	const zweite = {...o, id: 'a+x@Bahnhof C', abschnitte: [...o.abschnitte, {...o.abschnitte[0], zug: 'RB 1', tripId: 'x'}]};
	assert.equal(zugFinden({alternativen: [o], weitere: [zweite]}, 'RE 4', um(150), {fenster: fenster(60)}), o);
});

test('zugFinden: Weitere und nicht erlaubte treffen auch, sonst null', () => {
	assert.equal(zugFinden(lageMitZuegen, 'rb7', um(138)).id, 'd@Bahnhof C');
	assert.equal(zugFinden(lageMitZuegen, 'rb7', um(138)).erlaubt, false);
	for (const e of ['RE 7', '', '   ', null]) assert.equal(zugFinden(lageMitZuegen, e, um(138)), null, String(e));
	assert.equal(zugFinden(null, 'RE 4', um(138)), null);
	assert.equal(zugFinden({}, 'RE 4', um(138)), null);
});

// Nach „Nein“ zählt als Ankunft in C „jetzt“: Ein Zug, der dort schon abgefahren ist, fehlt in der Lage.
// Die Suche ab C kennt ihn noch.
const sucheC = {halt: H('C'), zeit: z(125), verbindungen: [
	{abschnitte: [leg('RE 2', 't2', false, 'C', 135, 'E', 180)]},
	{abschnitte: [leg('RE 3', 't3', false, 'C', 134, 'E', 185)]},
	{abschnitte: [leg('RB 1', 'r1', false, 'C', 128, 'E', 175)]},
	{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]},
]};
const kRe2 = frageSchluessel('RE 2', z(135));
const lageNachNein = (t) => berechne({reise: {...reise(false), zustand: {antworten: {[kRe2]: 'nein'}}}, laeufe: laeufe(12), suchen: [sucheC], bahn: {}, verlauf: [], jetzt: t});

const optionenMit = (l, zug) => [...l.alternativen, ...l.weitere].some((o) => o.abschnitte[0].zug === zug);

test('zugFinden: ein in C schon abgefahrener Zug trifft über die Suche ab dort', () => {
	const l = lageNachNein(um(140));
	assert.equal(optionenMit(l, 'RE 3'), false);
	const mehr = {suchen: {c: sucheC}, bahnhof: 'Bahnhof C', schluessel: kRe2};
	const o = zugFinden(l, 'RE3', um(140), mehr);
	assert.equal(o.abschnitte[0].zug, 'RE 3');
	assert.deepEqual(o.ausstieg, H('C'));
	assert.deepEqual([o.abschnitte[0].von, o.abschnitte[0].nach], [H('C'), H('E')]);
	assert.equal(o.ankunft, z(185));
	// Uebernehmbar wie eine Option der Lage.
	assert.equal(uebernehmen({...reise(false), zustand: {}}, l, o).at(-1).zug, 'RE 3');
	// Was die Lage selbst kennt, kommt aus der Lage.
	assert.equal(zugFinden(l, 'RE 4', um(140), mehr), l.alternativen.find((x) => x.abschnitte[0].zug === 'RE 4'));
	// Der gefragte Zug selbst und einer, der vor der eigenen Ankunft in C (132) fuhr, treffen nicht.
	assert.equal(zugFinden(l, 'RE 2', um(140), mehr), null);
	assert.equal(zugFinden(l, 'RB 1', um(140), mehr), null);
	// Ohne Bahnhof oder ohne Suche dort: nur die Lage.
	assert.equal(zugFinden(l, 'RE 3', um(140), {...mehr, bahnhof: 'Bahnhof B'}), null);
	assert.equal(zugFinden(l, 'RE 3', um(140)), null);
});

test('zugFinden: die Suche von vor dem Neurechnen zählt mit', () => {
	const l = lageNachNein(um(160));
	// Nach dem Neurechnen sucht die Runde ab jetzt − 15 min: RE 3 (134) fehlt in der neuen Suche.
	const neu = {c: {...sucheC, zeit: z(160), verbindungen: sucheC.verbindungen.filter((v) => v.abschnitte[0].zug === 'RE 4')}};
	const mehr = {bahnhof: 'Bahnhof C', schluessel: kRe2};
	assert.equal(zugFinden(l, 'RE 3', um(160), {...mehr, suchen: neu}), null);
	assert.equal(zugFinden(l, 'RE 3', um(160), {...mehr, suchen: neu, suchenVorher: {c: sucheC}}).abschnitte[0].zug, 'RE 3');
	// Ohne Suche danach (der Bahnhof fiel aus den Suchen): die von vorher allein.
	assert.equal(zugFinden(l, 'RE 3', um(160), {...mehr, suchen: {}, suchenVorher: {c: sucheC}}).abschnitte[0].zug, 'RE 3');
	// Kennen beide dieselbe Verbindung, gilt die neuere Suche.
	const spaeter = {c: {...sucheC, verbindungen: [{abschnitte: [{...leg('RE 3', 't3', false, 'C', 134, 'E', 185), ab: z(136)}]}]}};
	assert.equal(zugFinden(l, 'RE 3', um(160), {...mehr, suchen: spaeter, suchenVorher: {c: sucheC}}).abschnitte[0].ab, z(136));
});

test('zugFinden: Ankunft ohne Echtzeit aus dem Plan', () => {
	const ohne = {c: {halt: H('C'), zeit: z(125), verbindungen: [{abschnitte: [{...leg('RE 3', 't3', false, 'C', 134, 'E', 185), an: undefined}]}]}};
	const o = zugFinden(lageNachNein(um(140)), 'RE 3', um(140), {suchen: ohne, bahnhof: 'Bahnhof C', schluessel: kRe2});
	assert.equal(o.ankunft, z(185));
});

test('eingabeIstGefragterZug: der gefragte Zug in jeder Schreibweise', () => {
	const frage = {art: 'umstieg', zug: 'RE 2'};
	for (const e of ['RE 2', 're2', ' Re 2 ']) assert.equal(eingabeIstGefragterZug(frage, e), true, e);
	for (const e of ['RE 4', '', '   ', null, 'RE 22']) assert.equal(eingabeIstGefragterZug(frage, e), false, String(e));
	const weiter = {art: 'weiter', zug: 'RE4 (26414)'};
	for (const e of ['RE 4', '26414', 'RE4 (26414)']) assert.equal(eingabeIstGefragterZug(weiter, e), true, e);
	assert.equal(eingabeIstGefragterZug(null, 'RE 2'), false);
	assert.equal(eingabeIstGefragterZug({}, 'RE 2'), false);
});

test('zugEingabe: getrimmt, höchstens 40 Zeichen, ohne halbe Ersatzzeichen', () => {
	assert.equal(zugEingabe('  RE 4 '), 'RE 4');
	assert.equal(zugEingabe(null), '');
	assert.equal(zugEingabe('x'.repeat(50)), 'x'.repeat(40));
	// 39 Zeichen und ein Emoji: Das Emoji bleibt ganz.
	const e = zugEingabe('x'.repeat(39) + '🚆🚆');
	assert.equal(e, 'x'.repeat(39) + '🚆');
	assert.doesNotThrow(() => encodeURIComponent(e));
	assert.doesNotThrow(() => encodeURIComponent(zugEingabe('RE \uD800 4')));
});

test('zugFinden: fällt ein Zug laut neuerer Suche aus, zählt die ältere nicht', () => {
	const l = lageNachNein(um(160));
	const mehr = {bahnhof: 'Bahnhof C', schluessel: kRe2, suchenVorher: {c: sucheC}};
	const ausfall = {c: {...sucheC, zeit: z(160), verbindungen: [{abschnitte: [{...leg('RE 3', 't3', false, 'C', 134, 'E', 185), ausfall: true}]}]}};
	assert.equal(zugFinden(l, 'RE 3', um(160), {...mehr, suchen: ausfall}), null);
	// Ein Zug, den nur die ältere Suche kennt, trifft weiter.
	assert.equal(zugFinden(l, 'RE 3', um(160), {...mehr, suchen: {c: {...sucheC, verbindungen: []}}}).abschnitte[0].zug, 'RE 3');
});

test('zugFinden: nur Optionen ab dem Bahnhof der Frage, wenn er bekannt ist', () => {
	const lage = {alternativen: [{...opt('RE 5', 150, 'b5'), id: 'b5@Bahnhof B', ausstieg: H('B')}], weitere: [opt('RE 4', 170, 'c4')]};
	assert.equal(zugFinden(lage, 'RE 5', um(150), {bahnhof: 'Bahnhof C'}), null);
	assert.equal(zugFinden(lage, 'RE 4', um(150), {bahnhof: 'Bahnhof C'}).id, 'c4@Bahnhof C');
	assert.equal(zugFinden(lage, 'RE 4', um(150), {bahnhof: {name: 'Bahnhof C'}}).id, 'c4@Bahnhof C');
	// Ohne Bahnhof zählen alle.
	assert.equal(zugFinden(lage, 'RE 5', um(150)).id, 'b5@Bahnhof B');
});

test('lageNachRunde: nur die Lage einer Runde, die gespeichert hat', () => {
	const lage = {zeit: z(160)};
	assert.equal(lageNachRunde({lage, beendet: false}), lage);
	assert.equal(lageNachRunde({lage, beendet: false, verworfen: true}), null);
	assert.equal(lageNachRunde({lage, beendet: true}), null);
	assert.equal(lageNachRunde({beendet: false}), null);
	assert.equal(lageNachRunde(null), null);
	assert.equal(lageNachRunde(undefined), null);
});
