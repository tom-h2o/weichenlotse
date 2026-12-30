import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berechne, gebuchtLage} from '../lib/lage.js';
import {frageSchluessel} from '../lib/rueckfrage.js';
import {
	gebuchtFortfuehren, suchPunkt, GNADENFRIST_MIN, SUCHEN_HOECHSTENS,
	weiterWaehlen, weiterFortfuehren, weiterGilt, gebuchtAnkunft, gebuchtFertig, vergleich,
} from '../lib/gebucht.js';

// Gebucht: ICE 105 Stuttgart → Ulm (14:02–14:58), Umstieg 6 min, RE 4 Ulm → Biberach → Friedrichshafen (15:04–16:18).
const T = (h, m) => new Date(Date.UTC(2027, 1, 3, h, m)).toISOString();
const um = (h, m) => new Date(T(h, m)).getTime();
const plus = (iso, min) => new Date(new Date(iso).getTime() + min * 60000).toISOString();
const S = {id: 'x_de:08111:1', name: 'Stuttgart Hbf'};
const U = {id: 'x_de:08421:1', name: 'Ulm Hbf'};
const B = {id: 'x_de:08426:1', name: 'Biberach (Riß)'};
const F = {id: 'x_de:08435:1', name: 'Friedrichshafen Stadt'};
const halt = (h, planAn, planAb, versp = 0, mehr = {}) => ({
	...h, planAn, an: planAn && plus(planAn, versp), planAb, ab: planAb && plus(planAb, versp), gleis: null, ausfall: false, ...mehr,
});

const ICE = {zug: 'ICE 105', fern: true, aufTicket: true, tripId: 'ice105', von: S, nach: U, planAb: T(14, 2), planAn: T(14, 58)};
const RE4 = {zug: 'RE 4', fern: false, aufTicket: true, tripId: 're4', von: U, nach: F, planAb: T(15, 4), planAn: T(16, 18)};
const RE5 = {zug: 'RE 5', fern: false, tripId: 're5', von: U, nach: F, planAb: T(15, 20), planAn: T(16, 30), gewaehlt: true};
const IC2 = {zug: 'IC 2', fern: true, tripId: 'ic2', von: S, nach: F, planAb: T(14, 10), planAn: T(16, 0), gewaehlt: true};

const laufIce = (versp = 0, mehr = {}) => ({halte: [halt(S, null, T(14, 2)), halt(U, T(14, 58), null, versp)], ausfall: false, echtzeit: true, ...mehr});
const laufRe4 = (versp = 0, {mehr = {}, ziel = {}} = {}) => ({
	halte: [halt(U, null, T(15, 4), versp), halt(B, T(15, 40), T(15, 41), versp), halt(F, T(16, 18), null, versp, ziel)], ausfall: false, echtzeit: true, ...mehr,
});
const laufRe5 = () => ({halte: [halt(U, null, T(15, 20)), halt(F, T(16, 30), null)], ausfall: false, echtzeit: true});
const laufIc2 = () => ({halte: [halt(S, null, T(14, 10)), halt(F, T(16, 0), null)], ausfall: false, echtzeit: true});

const reise = (abschnitte = [ICE, RE4], zustand = {}) => ({
	abschnitte, planUrsprung: [ICE, RE4], startHalt: S, zielHalt: F, ankunft: T(16, 18),
	ticket: {art: 'flexpreis', ziel: null, planAn: T(16, 18)}, zustand,
});
// Die Lage einer Runde, wie runde.js sie baut: Plan aus den Zugläufen des Plans, nach einem Wechsel die gebuchte Fahrt daneben.
function lageVon(r, laeufePlan, laeufeGebucht, jetzt) {
	const lage = berechne({reise: r, laeufe: laeufePlan, suchen: [], bahn: {}, verlauf: [], jetzt});
	lage.gebucht = laeufeGebucht ? gebuchtLage(r, laeufeGebucht, lage.plan, jetzt) : null;
	return lage;
}
const fortfuehren = (vorher, r, laeufePlan, laeufeGebucht, jetzt, antworten = r.zustand.antworten ?? {}) =>
	gebuchtFortfuehren(vorher, {reise: r, lage: lageVon(r, laeufePlan, laeufeGebucht, jetzt), antworten, jetzt});
// Ohne Wechsel / in Ulm gewechselt (RE 5 statt RE 4) / schon in Stuttgart gewechselt (IC 2).
const ohneWechsel = (iceVersp, jetzt, opts = {}) => fortfuehren(opts.vorher ?? null, reise([ICE, RE4], opts.zustand ?? {}), [laufIce(iceVersp), ('re4' in opts ? opts.re4 : laufRe4())], null, jetzt, opts.antworten);
const inUlm = (iceVersp, jetzt, opts = {}) => fortfuehren(opts.vorher ?? null, reise([ICE, RE5], opts.zustand ?? {}), [laufIce(iceVersp), laufRe5()], [laufIce(iceVersp), ('re4' in opts ? opts.re4 : laufRe4())], jetzt, opts.antworten);
const inStuttgart = (iceVersp, jetzt, opts = {}) => fortfuehren(opts.vorher ?? null, reise([IC2], opts.zustand ?? {}), [laufIc2()], [('ice' in opts ? opts.ice : laufIce(iceVersp)), ('re4' in opts ? opts.re4 : laufRe4())], jetzt, opts.antworten);
const kRe4 = frageSchluessel('RE 4', T(15, 4));

test('ohne Wechsel, alles pünktlich: zuege aus lage.plan, bruch null, abweichung -1', () => {
	const r = reise();
	const lage = lageVon(r, [laufIce(), laufRe4()], null, um(14, 30));
	const e = gebuchtFortfuehren(null, {reise: r, lage, antworten: {}, jetzt: um(14, 30)});
	assert.equal(e.abweichung, -1);
	assert.equal(e.bruch, null);
	assert.deepEqual(e.zuege.map((z) => z.zug), ['ICE 105', 'RE 4']);
	assert.deepEqual(e.zuege[0], {
		zug: 'ICE 105', tripId: 'ice105', von: S, nach: U, planAb: T(14, 2), ab: T(14, 2), planAn: T(14, 58), an: T(14, 58),
		quelleAb: 'transitous', quelleAn: 'transitous', ausfall: false, haltFehlt: false, ersatz: null, fest: false, abFest: true,
	});
	assert.equal(e.zuege[1].ab, lage.plan[1].ab);
	// Vor dem Umstieg steht noch nicht fest, ob er hält.
	assert.deepEqual(e.umstiege, [{bahnhof: {id: U.id, name: U.name}, planMin: 6, istMin: 6, stufe: 'knapp', gehalten: null, fest: false}]);
	assert.equal(e.weiter, null);
	assert.equal(e.suchen, 0);
	assert.equal(e.fertig, false);
	assert.equal(suchPunkt(e), null);
	// Ist der ICE in Ulm und der RE 4 abgefahren, hat der Umstieg gehalten.
	const spaeter = ohneWechsel(0, um(15, 30), {vorher: e});
	assert.equal(spaeter.umstiege[0].gehalten, true);
	assert.equal(spaeter.umstiege[0].fest, true);
	assert.equal(spaeter.zuege[0].fest, true);
	assert.equal(spaeter.bruch, null);
});

test('nach Wechsel: zuege aus lage.gebucht, abweichung = lage.gebucht.ab', () => {
	const r = reise([ICE, RE5]);
	const lage = lageVon(r, [laufIce(), laufRe5()], [laufIce(), laufRe4(7)], um(14, 30));
	const e = gebuchtFortfuehren(null, {reise: r, lage, antworten: {}, jetzt: um(14, 30)});
	assert.equal(lage.gebucht.ab, 1);
	assert.equal(e.abweichung, 1);
	// Der gebuchte RE 4 bleibt, mit seinen Live-Zeiten, nicht der gewählte RE 5.
	assert.deepEqual(e.zuege.map((z) => z.zug), ['ICE 105', 'RE 4']);
	assert.equal(e.zuege[1].ab, T(15, 11));
	assert.equal(e.zuege[1].an, T(16, 25));
	assert.equal(e.umstiege[0].istMin, 13);
	assert.equal(e.umstiege[0].stufe, 'sicher');
});

test('Umstieg nicht_erreichbar, ankommender Zug noch unterwegs: bruch.offen === true, suchPunkt null', () => {
	const e = inUlm(12, um(14, 30));
	assert.deepEqual(e.bruch, {index: 1, art: 'umstieg', bahnhof: {id: U.id, name: U.name}, ab: T(15, 10), offen: true});
	assert.equal(e.umstiege[0].stufe, 'nicht_erreichbar');
	assert.equal(e.umstiege[0].gehalten, null);
	assert.equal(suchPunkt(e), null);
	// Der RE 4 ist abgefahren, der ICE aber noch nicht in Ulm: weiter offen.
	assert.equal(inUlm(12, um(15, 6)).bruch.offen, true);
});

test('Umstieg nicht_erreichbar, Zug angekommen und Anschluss abgefahren: bruch fest in Ulm ab der tatsächlichen Ankunft', () => {
	const e = inUlm(12, um(15, 15));
	assert.deepEqual(e.bruch, {index: 1, art: 'umstieg', bahnhof: {id: U.id, name: U.name}, ab: T(15, 10), offen: false});
	assert.equal(e.umstiege[0].istMin, -6);
	assert.equal(e.umstiege[0].gehalten, false);
});

test('Verspätung schrumpft wieder: offene Bruchstelle verschwindet (bruch null)', () => {
	const offen = inUlm(12, um(14, 30));
	assert.equal(offen.bruch.offen, true);
	const danach = inUlm(3, um(14, 40), {vorher: offen});
	assert.equal(danach.bruch, null);
	assert.equal(danach.umstiege[0].stufe, 'gefaehrdet');
});

test('Rückfrage „ja“ vor dem Wechsel: Umstieg gehalten trotz nicht_erreichbar', () => {
	const zustand = {antworten: {[kRe4]: 'ja'}};
	const e = ohneWechsel(12, um(15, 15), {zustand});
	assert.equal(e.bruch, null);
	assert.equal(e.umstiege[0].gehalten, true);
	// Schon bevor der ICE ankommt: Die Antwort beschreibt, was geschah.
	assert.equal(ohneWechsel(12, um(15, 6), {zustand}).umstiege[0].gehalten, true);
});

test('Rückfrage „nein“ (ohne anders) vor dem Wechsel: Bruchstelle trotz sicher', () => {
	const zustand = {antworten: {[kRe4]: 'nein'}};
	const e = ohneWechsel(0, um(15, 15), {zustand});
	assert.deepEqual(e.bruch, {index: 1, art: 'umstieg', bahnhof: {id: U.id, name: U.name}, ab: T(14, 58), offen: false});
	assert.equal(e.umstiege[0].gehalten, false);
	// Nach dem Wechsel in Ulm genauso.
	assert.equal(inUlm(0, um(15, 15), {zustand}).bruch.index, 1);
});

test('Rückfrage „anderer Zug“: Daten entscheiden', () => {
	// Im Zustand steht „anderer Zug“ als „nein“; die Runde reicht es als „anders“ weiter.
	const zustand = {antworten: {[kRe4]: 'nein'}};
	const antworten = {[kRe4]: 'anders'};
	const puenktlich = inUlm(0, um(15, 15), {zustand, antworten});
	assert.equal(puenktlich.bruch, null);
	assert.equal(puenktlich.umstiege[0].gehalten, true);
	const spaet = inUlm(12, um(15, 15), {zustand, antworten});
	assert.equal(spaet.bruch.art, 'umstieg');
	assert.equal(spaet.bruch.ab, T(15, 10));
	// Ohne Wechsel ebenso: Die Lage rechnet mit „nein“, der Eintrag mit den Daten.
	assert.equal(ohneWechsel(0, um(15, 15), {zustand, antworten}).bruch, null);
});

test('Antwort zu einem Umstieg nach dem Wechsel zählt nicht', () => {
	// In Stuttgart in den IC 2 gewechselt: Den Umstieg in Ulm hat man nie versucht.
	const nein = inStuttgart(0, um(15, 15), {zustand: {antworten: {[kRe4]: 'nein'}}});
	assert.equal(nein.abweichung, 0);
	assert.equal(nein.bruch, null);
	assert.equal(nein.umstiege[0].gehalten, true);
	const ja = inStuttgart(12, um(15, 15), {zustand: {antworten: {[kRe4]: 'ja'}}});
	assert.equal(ja.bruch.art, 'umstieg');
	assert.equal(ja.umstiege[0].gehalten, false);
});

test('Zug fällt ganz aus: bruch ausfall am Einstieg zur geplanten bzw. letzten bekannten Abfahrt', () => {
	const re4 = laufRe4(0, {mehr: {ausfall: true}});
	const e = inStuttgart(0, um(15, 15), {re4});
	assert.deepEqual(e.bruch, {index: 1, art: 'ausfall', bahnhof: {id: U.id, name: U.name}, ab: T(15, 4), offen: false});
	assert.equal(e.zuege[1].ausfall, true);
	// Vor der Abfahrt ist die Bruchstelle noch offen.
	assert.equal(inStuttgart(0, um(14, 30), {re4}).bruch.offen, true);
	// Der ICE fällt aus, letzte bekannte Abfahrt 14:07.
	const ice = laufIce(0, {ausfall: true});
	ice.halte[0] = halt(S, null, T(14, 2), 5);
	const i = inStuttgart(0, um(14, 30), {ice});
	assert.deepEqual(i.bruch, {index: 0, art: 'ausfall', bahnhof: {id: S.id, name: S.name}, ab: T(14, 7), offen: false});
	// Kommt der ICE später an, als der ausgefallene RE 4 fahren sollte, steht man erst ab der Ankunft in Ulm.
	assert.equal(inStuttgart(12, um(15, 15), {re4}).bruch.ab, T(15, 10));
});

test('Zug fährt, hält nicht am Ausstieg: bruch ab ersatz (letzter bedienter Halt, dessen an)', () => {
	const re4 = laufRe4(3, {ziel: {ausfall: true, fehlt: true}});
	const e = inStuttgart(0, um(15, 50), {re4});
	assert.equal(e.zuege[1].haltFehlt, true);
	assert.deepEqual(e.bruch, {index: 1, art: 'ausfall', bahnhof: {id: B.id, name: B.name}, ab: T(15, 43), offen: false});
	assert.equal(inStuttgart(0, um(15, 20), {re4}).bruch.offen, true);
	// Endet der Zug unterwegs (Ausstieg fällt aus), gilt derselbe letzte bediente Halt: Der Zug fährt, hält dort aber nicht.
	const endet = inStuttgart(0, um(15, 50), {re4: laufRe4(3, {ziel: {ausfall: true}})});
	assert.equal(endet.zuege[1].haltFehlt, true);
	assert.deepEqual(endet.zuege[1].ersatz, {id: B.id, name: B.name, an: T(15, 43)});
	assert.deepEqual(endet.bruch.bahnhof, {id: B.id, name: B.name});
	assert.equal(endet.bruch.ab, T(15, 43));
	// Der RE 4 fährt in Ulm ab: Der Umstieg in ihn zählt nach seinem Puffer (6 + 3 min) und hat gehalten.
	assert.deepEqual(endet.umstiege[0], {bahnhof: {id: U.id, name: U.name}, planMin: 6, istMin: 9, stufe: 'knapp', gehalten: true, fest: true});
});

test('Auf der gebuchten Fahrt geblieben und gestrandet (abweichung -1 oder > bruch.index): suchPunkt null', () => {
	const e = ohneWechsel(12, um(15, 15));
	assert.equal(e.abweichung, -1);
	assert.equal(e.bruch.offen, false);
	assert.equal(suchPunkt(e), null);
	const bruch = {index: 1, art: 'umstieg', bahnhof: U, ab: T(15, 10), offen: false};
	assert.equal(suchPunkt({abweichung: 2, bruch}), null);
	assert.equal(suchPunkt({abweichung: 1, bruch: null}), null);
	assert.equal(suchPunkt(null), null);
});

test('Gewechselt vor oder an der Bruchstelle: suchPunkt = {index, halt, ab}', () => {
	const punkt = {index: 1, halt: {id: U.id, name: U.name}, ab: T(15, 10)};
	assert.deepEqual(suchPunkt(inUlm(12, um(15, 15))), punkt);
	assert.deepEqual(suchPunkt(inStuttgart(12, um(15, 15))), punkt);
	const re4 = laufRe4(3, {ziel: {ausfall: true, fehlt: true}});
	assert.deepEqual(suchPunkt(inStuttgart(0, um(15, 50), {re4})), {index: 1, halt: {id: B.id, name: B.name}, ab: T(15, 43)});
});

test('vorher.weiter und vorher.suchen bleiben erhalten', () => {
	const vorher = {...inUlm(12, um(15, 15)), weiter: {abschnitte: [], ankunft: T(17, 19)}, suchen: 1};
	const e = inUlm(12, um(15, 20), {vorher});
	assert.deepEqual(e.weiter, {abschnitte: [], ankunft: T(17, 19)});
	assert.equal(e.suchen, 1);
	// Ein abgeschlossener Eintrag bleibt, wie er ist.
	const fertig = {...vorher, fertig: true};
	assert.equal(inUlm(0, um(16, 0), {vorher: fertig}), fertig);
});

test('vorher.ohneSuche bleibt erhalten, ohne es fehlt es', () => {
	const vorher = {...inUlm(12, um(15, 15)), ohneSuche: true};
	assert.equal(inUlm(12, um(15, 20), {vorher}).ohneSuche, true);
	assert.equal('ohneSuche' in inUlm(12, um(15, 20), {vorher: inUlm(12, um(15, 15))}), false);
});

test('feste Bruchstelle bleibt, und echte Zeiten gehen nicht verloren, wenn die Echtzeit später fehlt', () => {
	const fest = inUlm(12, um(15, 15));
	const r = reise([ICE, RE5]);
	// Stunden später kennt die Quelle den ICE nicht mehr: nur Fahrplan.
	const jetzt = um(17, 0);
	const lage = lageVon(r, [null, laufRe5()], [null, laufRe4()], jetzt);
	const e = gebuchtFortfuehren(fest, {reise: r, lage, antworten: {}, jetzt});
	assert.equal(e.zuege[0].an, T(15, 10));
	assert.equal(e.zuege[0].quelleAn, 'transitous');
	assert.deepEqual(e.bruch, fest.bruch);
	assert.deepEqual(e.umstiege, fest.umstiege);
});

test('Urteil bleibt, wo es fällt: spätere Daten ändern feste Züge, Umstiege und die Bruchstelle nicht', () => {
	const fest = inUlm(12, um(15, 11));
	assert.equal(fest.bruch.offen, false);
	assert.deepEqual(fest.umstiege[0], {bahnhof: {id: U.id, name: U.name}, planMin: 6, istMin: -6, stufe: 'nicht_erreichbar', gehalten: false, fest: true});
	// Später meldet die Quelle den RE 4 mit +9 ab (15:13) und den ICE pünktlich: Zeilen und Bruchstelle bleiben stimmig.
	const e = inUlm(0, um(15, 20), {vorher: fest, re4: laufRe4(9)});
	assert.deepEqual(e.bruch, fest.bruch);
	assert.deepEqual(e.umstiege, fest.umstiege);
	assert.equal(e.zuege[0].an, T(15, 10));
	assert.equal(e.zuege[1].ab, T(15, 4));
	assert.equal(e.umstiege[0].istMin, (new Date(e.zuege[1].ab) - new Date(e.zuege[0].an)) / 60000);
	// Ein fest ausgefallener Zug bleibt ausgefallen, auch wenn sein Zuglauf später fehlt.
	const aus = inStuttgart(0, um(15, 15), {re4: laufRe4(0, {mehr: {ausfall: true}})});
	assert.equal(aus.zuege[1].fest, true);
	const ohneLauf = inStuttgart(0, um(17, 0), {vorher: aus, re4: null});
	assert.deepEqual(ohneLauf.zuege[1], aus.zuege[1]);
	assert.deepEqual(ohneLauf.bruch, aus.bruch);
	// Eine Antwort auf die Rückfrage schlägt auch das feste Urteil, Zeile und Bruchstelle folgen ihr gemeinsam.
	const ja = inUlm(12, um(15, 20), {vorher: fest, antworten: {[kRe4]: 'ja'}});
	assert.equal(ja.umstiege[0].gehalten, true);
	assert.equal(ja.bruch, null);
});

test('ohne Lage: Züge aus dem gebuchten Plan laut Fahrplan, kein Absturz', () => {
	const e = gebuchtFortfuehren(null, {reise: reise([ICE, RE5]), lage: null, antworten: {}, jetzt: um(14, 0)});
	assert.equal(e.abweichung, 1);
	assert.deepEqual(e.zuege.map((z) => [z.zug, z.ab, z.quelleAb]), [['ICE 105', T(14, 2), 'fahrplan'], ['RE 4', T(15, 4), 'fahrplan']]);
	assert.equal(e.bruch, null);
	// Ohne planUrsprung (alte Reise): die Abschnitte sind die gebuchte Fahrt.
	const alt = {...reise(), planUrsprung: undefined};
	assert.equal(gebuchtFortfuehren(null, {reise: alt, lage: null, antworten: {}, jetzt: um(14, 0)}).abweichung, -1);
});

test('eine Runde ohne Zuglauf, dann kommen Daten zurück: Bruchstelle gefunden', () => {
	const vorher = ohneWechsel(12, um(14, 30));
	// Die Quelle antwortet nicht: Es gilt das zuletzt Bekannte, nichts steht fest.
	const ohne = fortfuehren(vorher, reise(), [null, null], null, um(15, 6));
	assert.equal(ohne.zuege[0].an, T(15, 10));
	assert.equal(ohne.zuege[0].quelleAn, 'transitous');
	assert.equal(ohne.umstiege[0].fest, false);
	assert.equal(ohne.bruch.offen, true);
	const zurueck = ohneWechsel(12, um(15, 15), {vorher: ohne});
	assert.deepEqual(zurueck.bruch, {index: 1, art: 'umstieg', bahnhof: {id: U.id, name: U.name}, ab: T(15, 10), offen: false});
	// Fehlt der Zuglauf des ICE schon in der ersten Runde, steht seine Fahrplanankunft nicht fest.
	const erst = fortfuehren(null, reise(), [null, laufRe4()], null, um(15, 6));
	assert.equal(erst.zuege[0].quelleAn, 'fahrplan');
	assert.equal(erst.zuege[0].fest, false);
	assert.equal(erst.umstiege[0].gehalten, null);
	assert.equal(ohneWechsel(12, um(15, 15), {vorher: erst}).bruch.offen, false);
});

test('Zug ohne Echtzeit steht nach der Gnadenfrist von 60 min fest', () => {
	assert.equal(GNADENFRIST_MIN, 60);
	const ohneEchtzeit = (jetzt, vorher = null) => fortfuehren(vorher, reise(), [laufIce(0, {echtzeit: false}), laufRe4()], null, jetzt);
	const frueh = ohneEchtzeit(um(15, 30));
	assert.equal(frueh.zuege[0].quelleAn, 'fahrplan');
	assert.equal(frueh.zuege[0].fest, false);
	assert.equal(frueh.umstiege[0].fest, false);
	assert.equal(frueh.umstiege[0].gehalten, null);
	const spaet = ohneEchtzeit(um(15, 58), frueh);
	assert.equal(spaet.zuege[0].fest, true);
	assert.equal(spaet.umstiege[0].fest, true);
	assert.equal(spaet.umstiege[0].gehalten, true);
});

test('echte Abfahrt, Ankunft nur laut Fahrplan: Umstieg steht nach der Gnadenfrist fest', () => {
	const teil = laufIce(0);
	teil.halte[0] = {...teil.halte[0], echtzeit: true};
	teil.halte[1] = {...teil.halte[1], echtzeit: false};
	teil.echtzeit = false;
	const runde = (jetzt, vorher = null) => fortfuehren(vorher, reise(), [teil, laufRe4()], null, jetzt);
	const frueh = runde(um(15, 57));
	assert.deepEqual([frueh.zuege[0].quelleAb, frueh.zuege[0].quelleAn], ['transitous', 'fahrplan']);
	assert.equal(frueh.zuege[0].fest, false);
	assert.equal(frueh.umstiege[0].fest, false);
	const spaet = runde(um(15, 58), frueh);
	assert.equal(spaet.zuege[0].fest, true);
	assert.equal(spaet.umstiege[0].fest, true);
	assert.equal(spaet.umstiege[0].gehalten, true);
});

test('eine Vorhersage aus einer früheren Runde steht nicht fest: Ankunft pünktlich vorhergesagt, dann +12', () => {
	// 14:30: Der ICE soll pünktlich kommen. 15:06: kein Zuglauf. 15:15: Er kam mit +12.
	const vorhersage = ohneWechsel(0, um(14, 30));
	const ohne = fortfuehren(vorhersage, reise(), [null, null], null, um(15, 6));
	assert.equal(ohne.zuege[0].an, T(14, 58));
	assert.equal(ohne.zuege[0].fest, false);
	assert.equal(ohne.umstiege[0].fest, false);
	assert.equal(ohne.umstiege[0].gehalten, null);
	// Ebenso ein Zuglauf, der die Echtzeit verloren hat.
	const ohneEchtzeit = fortfuehren(vorhersage, reise(), [laufIce(0, {echtzeit: false}), laufRe4()], null, um(15, 6));
	assert.equal(ohneEchtzeit.zuege[0].fest, false);
	const e = ohneWechsel(12, um(15, 15), {vorher: ohne});
	assert.deepEqual(e.bruch, {index: 1, art: 'umstieg', bahnhof: {id: U.id, name: U.name}, ab: T(15, 10), offen: false});
	assert.equal(e.umstiege[0].gehalten, false);
	assert.equal(ohneWechsel(12, um(15, 15), {vorher: ohneEchtzeit}).bruch.offen, false);
});

test('eine Vorhersage der Abfahrt steht nicht fest: Zuglauf des RE 4 fehlt, später +9', () => {
	const vorhersage = ohneWechsel(5, um(14, 30));
	const ohne = fortfuehren(vorhersage, reise(), [laufIce(5), null], null, um(15, 6));
	assert.equal(ohne.zuege[0].fest, true);
	assert.equal(ohne.zuege[1].ab, T(15, 4));
	assert.equal(ohne.umstiege[0].fest, false);
	const e = ohneWechsel(5, um(15, 20), {vorher: ohne, re4: laufRe4(9)});
	assert.equal(e.zuege[1].ab, T(15, 13));
	assert.equal(e.umstiege[0].istMin, 10);
	assert.equal(e.umstiege[0].fest, true);
});

test('eine Abfahrt laut Fahrplan wird nicht festgehalten', () => {
	// Der RE 4 hat noch keine Echtzeit: Der Umstieg steht nicht fest, seine Abfahrt bleibt offen.
	const re4 = laufRe4(0, {mehr: {echtzeit: false}});
	const vorher = inUlm(0, um(15, 15), {re4});
	assert.equal(vorher.zuege[0].fest, true);
	assert.equal(vorher.zuege[1].quelleAb, 'fahrplan');
	assert.equal(vorher.umstiege[0].fest, false);
	assert.equal(vorher.umstiege[0].gehalten, null);
	// Dann meldet die Quelle: Er fuhr mit +9.
	const e = inUlm(0, um(15, 20), {vorher, re4: laufRe4(9)});
	assert.equal(e.zuege[1].ab, T(15, 13));
	assert.equal(e.umstiege[0].istMin, 15);
	assert.equal(e.umstiege[0].fest, true);
});

test('eine Abfahrt steht nur mit eigener Bestätigung fest: Ankunft des Anschlusses echt, seine Abfahrt laut Fahrplan', () => {
	// Kurzer RE 4 (Ulm 15:04 → Friedrichshafen 15:20): Er ist um 15:29 echt angekommen, die Quelle kennt an seiner
	// Abfahrt aber keine Echtzeit. Die Ankunft entscheidet nicht über die Abfahrt, nach der der Umstieg beurteilt wird.
	const kurz = {...RE4, planAn: T(15, 20)};
	const lauf = (abEcht, versp = 0) => ({
		halte: [halt(U, null, T(15, 4), versp, {echtzeit: abEcht}), halt(F, T(15, 20), null, 9, {echtzeit: true})], ausfall: false, echtzeit: true,
	});
	const runde = (vorher, re4, jetzt) => fortfuehren(vorher, reise([ICE, kurz]), [laufIce(12), re4], null, jetzt);
	const vorher = runde(null, lauf(false), um(15, 35));
	assert.equal(vorher.zuege[1].fest, true);
	assert.equal(vorher.zuege[1].quelleAb, 'fahrplan');
	assert.equal(vorher.umstiege[0].fest, false);
	assert.equal(vorher.umstiege[0].gehalten, null);
	assert.equal(vorher.bruch?.offen ?? true, true);
	// Die nächste Runde meldet die echte Abfahrt 15:13 (+9): Der Anschluss hat gehalten.
	const e = runde(vorher, lauf(true, 9), um(15, 40));
	assert.equal(e.zuege[1].ab, T(15, 13));
	assert.equal(e.zuege[1].an, vorher.zuege[1].an);
	assert.deepEqual(e.umstiege[0], {bahnhof: {id: U.id, name: U.name}, planMin: 6, istMin: 3, stufe: 'gefaehrdet', gehalten: true, fest: true});
	assert.equal(e.bruch, null);
	// Ohne Bestätigung steht die Abfahrt nach der Gnadenfrist fest, wie sie bekannt ist.
	const frist = runde(vorher, lauf(false), um(15, 4) + GNADENFRIST_MIN * 60000);
	assert.equal(frist.umstiege[0].fest, true);
	assert.equal(frist.umstiege[0].gehalten, false);
	assert.equal(frist.bruch.offen, false);
});

// ---------- Weiterkommen ab der Bruchstelle, Ankunft und Vergleich ----------

// Verbindungen ab Ulm, wie verbindungen() (lib/quellen.js) sie liefert: Halte als Name und ID.
const Ld = {id: 'x_de:08425:1', name: 'Laupheim West'};
const vAbschnitt = (zug, tripId, von, nach, planAb, planAn, versp = 0, mehr = {}) => ({
	zug, tripId, fern: false, von: von.name, vonId: von.id, nach: nach.name, nachId: nach.id,
	planAb, ab: plus(planAb, versp), planAn, an: plus(planAn, versp), ausfall: false, echtzeit: true, ...mehr,
});
// Fährt vor der Bruchstelle (15:10) ab, wäre sonst die früheste.
const vZuFrueh = {abschnitte: [vAbschnitt('RE 4', 're4', U, F, T(15, 4), T(16, 18))]};
const vDirekt = {abschnitte: [vAbschnitt('RE 5', 're5', U, F, T(15, 20), T(16, 30))]};
// Mit Umstieg in Laupheim West (10 min), kommt früher an als der RE 5.
const vUmstieg = {abschnitte: [vAbschnitt('RB 1', 'rb1', U, Ld, T(15, 30), T(15, 45)), vAbschnitt('RB 2', 'rb2', Ld, F, T(15, 55), T(16, 20))]};
const vSpaet = {abschnitte: [vAbschnitt('RE 4', 're4b', U, F, T(16, 4), T(17, 19))]};
const laufRb1 = (versp = 0, mehr = {}) => ({halte: [halt(U, null, T(15, 30), versp), halt(Ld, T(15, 45), null, versp)], ausfall: false, echtzeit: true, ...mehr});
const laufRb2 = (versp = 0, mehr = {}) => ({halte: [halt(Ld, null, T(15, 55), versp), halt(F, T(16, 20), null, versp)], ausfall: false, echtzeit: true, ...mehr});

const imZug = (z) => [z.zug, z.von.name, z.ab, z.nach.name, z.an];
const punktUlm = {index: 1, halt: {id: U.id, name: U.name}, ab: T(15, 10)};
const zielF = {id: F.id, name: F.name};
const gewaehlt = () => weiterWaehlen([vSpaet, vDirekt, vZuFrueh, vUmstieg], punktUlm, zielF);

test('weiterWaehlen nimmt die früheste Ankunft ab der Zeit', () => {
	const w = gewaehlt();
	assert.deepEqual(w.abschnitte.map(imZug), [['RB 1', 'Ulm Hbf', T(15, 30), 'Laupheim West', T(15, 45)], ['RB 2', 'Laupheim West', T(15, 55), 'Friedrichshafen Stadt', T(16, 20)]]);
	assert.equal(w.ankunft, T(16, 20));
	// Das gesuchte Ziel steht mit in fuer: Der letzte Zug kann an einem Nachbarhalt enden (Fußwege fallen weg).
	assert.deepEqual(w.fuer, {index: 1, halt: U.id, ab: T(15, 10), ziel: zielF});
	assert.deepEqual(w.abschnitte[0], {
		zug: 'RB 1', tripId: 'rb1', von: {id: U.id, name: U.name}, nach: {id: Ld.id, name: Ld.name},
		planAb: T(15, 30), ab: T(15, 30), planAn: T(15, 45), an: T(15, 45), quelleAb: 'transitous', quelleAn: 'transitous',
		ausfall: false, haltFehlt: false, ersatz: null, fest: false, abFest: false,
	});
	assert.equal(w.unbestimmt, false);
	assert.equal(w.angekommen, false);
	// Ohne Echtzeit tragen die Zeiten „laut Fahrplan“.
	const ohne = weiterWaehlen([{abschnitte: [vAbschnitt('RE 5', 're5', U, F, T(15, 20), T(16, 30), 0, {echtzeit: false})]}], punktUlm);
	assert.deepEqual([ohne.abschnitte[0].quelleAb, ohne.abschnitte[0].quelleAn], ['fahrplan', 'fahrplan']);
});

test('weiterWaehlen ignoriert frühere Abfahrten, zählt aber die Verspätung', () => {
	// Laut Fahrplan vor 15:10, mit +8 danach: noch erreichbar.
	const spaeter = {abschnitte: [vAbschnitt('RE 4', 're4', U, F, T(15, 4), T(16, 18), 8)]};
	assert.equal(weiterWaehlen([vDirekt, spaeter], punktUlm).abschnitte[0].ab, T(15, 12));
	assert.equal(weiterWaehlen([vDirekt, vZuFrueh], punktUlm).abschnitte[0].zug, 'RE 5');
	// Ein gemeldeter Ausfall wird nicht gewählt.
	const aus = {abschnitte: [vAbschnitt('RB 1', 'rb1', U, Ld, T(15, 30), T(15, 45)), vAbschnitt('RB 2', 'rb2', Ld, F, T(15, 55), T(16, 20), 0, {ausfall: true})]};
	assert.equal(weiterWaehlen([vDirekt, aus], punktUlm).abschnitte[0].zug, 'RE 5');
});

test('weiterWaehlen: leer → null', () => {
	assert.equal(weiterWaehlen([], punktUlm), null);
	assert.equal(weiterWaehlen(null, punktUlm), null);
	assert.equal(weiterWaehlen([vZuFrueh, {abschnitte: []}], punktUlm), null);
	// Ohne Zeit am Suchpunkt: keine Wahl.
	assert.equal(weiterWaehlen([vDirekt], {...punktUlm, ab: null}), null);
	assert.equal(weiterWaehlen([vDirekt], null), null);
});

test('weiterFortfuehren: Umstieg reißt → unbestimmt, feststehend wie bei der gebuchten Fahrt', () => {
	// RB 1 kommt +12 (15:57), RB 2 fährt pünktlich 15:55.
	const unterwegs = weiterFortfuehren(gewaehlt(), [laufRb1(12), laufRb2()], um(15, 50));
	assert.equal(unterwegs.umstiege[0].stufe, 'nicht_erreichbar');
	assert.equal(unterwegs.umstiege[0].fest, false);
	assert.equal(unterwegs.unbestimmt, false);
	const w = weiterFortfuehren(unterwegs, [laufRb1(12), laufRb2()], um(16, 0));
	assert.deepEqual(w.umstiege[0], {bahnhof: {id: Ld.id, name: Ld.name}, planMin: 10, istMin: -2, stufe: 'nicht_erreichbar', gehalten: false, fest: true});
	assert.equal(w.unbestimmt, true);
	assert.equal(w.angekommen, false);
	// Danach bleibt es dabei.
	assert.equal(weiterFortfuehren(w, [laufRb1(), laufRb2()], um(16, 30)), w);
});

test('weiterFortfuehren: Ausfall → unbestimmt, sobald er feststeht', () => {
	// Angekündigt vor der Abfahrt (RB 2 um 15:55): noch nicht unbestimmt.
	const angekuendigt = weiterFortfuehren(gewaehlt(), [laufRb1(), laufRb2(0, {ausfall: true})], um(15, 20));
	assert.equal(angekuendigt.abschnitte[1].ausfall, true);
	assert.equal(angekuendigt.abschnitte[1].fest, false);
	assert.equal(angekuendigt.unbestimmt, false);
	// Nach der Abfahrtszeit weiter gemeldet: fest ausgefallen, unbestimmt.
	const w = weiterFortfuehren(angekuendigt, [laufRb1(), laufRb2(0, {ausfall: true})], um(16, 0));
	assert.equal(w.abschnitte[1].fest, true);
	assert.equal(w.unbestimmt, true);
	// Fährt der Zug doch, erholt sich das Weiterkommen und kommt an.
	const doch = weiterFortfuehren(angekuendigt, [laufRb1(), laufRb2()], um(15, 40));
	assert.equal(doch.abschnitte[1].ausfall, false);
	assert.equal(doch.unbestimmt, false);
	const da = weiterFortfuehren(doch, [laufRb1(), laufRb2()], um(16, 25));
	assert.equal(da.angekommen, true);
	assert.equal(da.ankunft, T(16, 20));
	// Endet ein Zug unterwegs (Ausstieg fällt aus), ebenso.
	const ziel = laufRb2();
	ziel.halte[1] = {...ziel.halte[1], ausfall: true, fehlt: true};
	assert.equal(weiterFortfuehren(gewaehlt(), [laufRb1(), ziel], um(16, 25)).unbestimmt, true);
});

test('weiterFortfuehren: angekommen, wenn die Ankunft des letzten Zugs und alle Umstiege feststehen', () => {
	const unterwegs = weiterFortfuehren(gewaehlt(), [laufRb1(), laufRb2(3)], um(16, 0));
	assert.equal(unterwegs.ankunft, T(16, 23));
	assert.equal(unterwegs.umstiege[0].gehalten, true);
	assert.equal(unterwegs.angekommen, false);
	const da = weiterFortfuehren(unterwegs, [laufRb1(), laufRb2(3)], um(16, 25));
	assert.equal(da.angekommen, true);
	assert.equal(da.unbestimmt, false);
	assert.equal(da.ankunft, T(16, 23));
	assert.equal(da.abschnitte[1].quelleAn, 'transitous');
	assert.deepEqual(da.fuer, {index: 1, halt: U.id, ab: T(15, 10), ziel: zielF});
	// Ein Ergebnis bleibt, wie es ist.
	assert.equal(weiterFortfuehren(da, [null, null], um(17, 0)), da);
});

test('weiterFortfuehren: ohne Zugläufe gilt das Bekannte, fest erst nach der Gnadenfrist', () => {
	const w = weiterFortfuehren(gewaehlt(), [null, null], um(16, 25));
	assert.equal(w.ankunft, T(16, 20));
	assert.equal(w.angekommen, false);
	assert.equal(w.umstiege[0].fest, false);
	const spaet = weiterFortfuehren(w, [null, null], um(16, 20) + GNADENFRIST_MIN * 60000);
	assert.equal(spaet.angekommen, true);
	assert.equal(spaet.umstiege[0].gehalten, true);
});

// Die gebuchte Fahrt riss in Ulm (ab 15:10); man war in Ulm schon in den RE 5 gewechselt.
const gerissen = () => inUlm(12, um(15, 15));
const mitWeiter = (weiter, mehr = {}) => ({...gerissen(), weiter, suchen: 1, ...mehr});
const angekommen = () => weiterFortfuehren(gewaehlt(), [laufRb1(), laufRb2()], um(16, 25));

test('gebuchtAnkunft ohne Bruchstelle: Ankunft des letzten gebuchten Zugs, offen bis sie feststeht', () => {
	assert.deepEqual(gebuchtAnkunft(ohneWechsel(0, um(16, 30))), {zeit: T(16, 18), quelle: 'transitous', unbestimmt: false, offen: false, eigenerWeg: false});
	assert.deepEqual(gebuchtAnkunft(ohneWechsel(0, um(15, 30))), {zeit: T(16, 18), quelle: 'transitous', unbestimmt: false, offen: true, eigenerWeg: false});
	// Nach einem Wechsel ebenso: Der gebuchte RE 4 kommt mit +7.
	const e = inStuttgart(0, um(16, 30), {re4: laufRe4(7)});
	assert.equal(e.bruch, null);
	assert.deepEqual(gebuchtAnkunft(e), {zeit: T(16, 25), quelle: 'transitous', unbestimmt: false, offen: false, eigenerWeg: false});
	assert.equal(gebuchtAnkunft(null), null);
});

test('gebuchtAnkunft mit Bruchstelle und Weiterkommen: dessen Ankunft', () => {
	assert.deepEqual(gebuchtAnkunft(mitWeiter(angekommen())), {zeit: T(16, 20), quelle: 'transitous', unbestimmt: false, offen: false, eigenerWeg: false});
	const unterwegs = weiterFortfuehren(gewaehlt(), [laufRb1(), laufRb2()], um(16, 0));
	assert.deepEqual(gebuchtAnkunft(mitWeiter(unterwegs)), {zeit: T(16, 20), quelle: 'transitous', unbestimmt: false, offen: true, eigenerWeg: false});
	// Reißt das Weiterkommen, lässt sich die Ankunft nicht bestimmen.
	const riss = weiterFortfuehren(gewaehlt(), [laufRb1(12), laufRb2()], um(16, 0));
	assert.deepEqual(gebuchtAnkunft(mitWeiter(riss)), {zeit: null, quelle: null, unbestimmt: true, offen: false, eigenerWeg: false});
});

test('gebuchtAnkunft mit Bruchstelle ohne Weiterkommen: unbestimmt nach der Suche, sonst offen', () => {
	const leer = {zeit: null, quelle: null, unbestimmt: true, offen: false, eigenerWeg: false};
	const kommt = {zeit: null, quelle: null, unbestimmt: false, offen: true, eigenerWeg: false};
	assert.equal(SUCHEN_HOECHSTENS, 2);
	assert.deepEqual(gebuchtAnkunft(mitWeiter(null, {suchen: 2})), leer);
	assert.deepEqual(gebuchtAnkunft(mitWeiter(null, {suchen: 1, ohneSuche: true})), leer);
	assert.deepEqual(gebuchtAnkunft(mitWeiter(null, {suchen: 0, ohneSuche: true})), leer);
	assert.deepEqual(gebuchtAnkunft(mitWeiter(null, {suchen: 1})), kommt);
	assert.deepEqual(gebuchtAnkunft(mitWeiter(null, {suchen: 0})), kommt);
});

test('weiterGilt: nur zur festen Bruchstelle, für die es gesucht wurde', () => {
	assert.equal(weiterGilt(mitWeiter(angekommen())), true);
	assert.equal(weiterGilt(mitWeiter(null)), false);
	// Gesucht für eine andere Zeit, einen anderen Halt oder eine andere Stelle: gilt nicht mehr, wird nicht gezählt.
	for (const fuer of [{index: 1, halt: U.id, ab: T(15, 4)}, {index: 1, halt: B.id, ab: T(15, 10)}, {index: 0, halt: U.id, ab: T(15, 10)}]) {
		const e = mitWeiter({...angekommen(), fuer});
		assert.equal(weiterGilt(e), false);
		assert.deepEqual(gebuchtAnkunft(e), {zeit: null, quelle: null, unbestimmt: false, offen: true, eigenerWeg: false});
		assert.equal(vergleich(e, T(16, 40), false), null);
	}
	// Die Bruchstelle ist (wieder) offen oder verschwunden: Das Weiterkommen gilt nicht.
	const offen = {...inUlm(12, um(14, 30)), weiter: angekommen(), suchen: 1};
	assert.equal(weiterGilt(offen), false);
	assert.equal(weiterGilt({...ohneWechsel(0, um(16, 30)), weiter: angekommen()}), false);
});

test('gebuchtAnkunft: Bruchstelle offen → offen; auf der gebuchten Fahrt gestrandet → eigener Weg', () => {
	assert.deepEqual(gebuchtAnkunft(inUlm(12, um(14, 30))), {zeit: null, quelle: null, unbestimmt: false, offen: true, eigenerWeg: false});
	// Ohne Wechsel an der Bruchstelle gestrandet: Der tatsächliche Weg ist die Antwort, es wird nicht gesucht.
	assert.deepEqual(gebuchtAnkunft(ohneWechsel(12, um(15, 15))), {zeit: null, quelle: null, unbestimmt: false, offen: false, eigenerWeg: true});
});

test('gebuchtFertig: wenn die Ankunft feststeht oder die Obergrenze erreicht ist', () => {
	const schluss = um(22, 18);
	assert.equal(gebuchtFertig(ohneWechsel(0, um(15, 30)), um(15, 30), schluss), false);
	assert.equal(gebuchtFertig(ohneWechsel(0, um(16, 30)), um(16, 30), schluss), true);
	assert.equal(gebuchtFertig(mitWeiter(angekommen()), um(16, 25), schluss), true);
	assert.equal(gebuchtFertig(mitWeiter(weiterFortfuehren(gewaehlt(), [laufRb1(12), laufRb2()], um(16, 0))), um(16, 0), schluss), true);
	assert.equal(gebuchtFertig(mitWeiter(null, {suchen: 2}), um(15, 20), schluss), true);
	assert.equal(gebuchtFertig(ohneWechsel(12, um(15, 15)), um(15, 15), schluss), true);
	// Offen, aber die Obergrenze ist überschritten: fertig mit dem Bekannten.
	const offen = mitWeiter(null, {suchen: 1});
	assert.equal(gebuchtFertig(offen, um(20, 0), schluss), false);
	assert.equal(gebuchtFertig(offen, schluss, schluss), false);
	assert.equal(gebuchtFertig(offen, schluss + 1, schluss), true);
});

test('vergleich: nur nach Abweichung, mit beiden Ankünften; Differenz tatsächlich − gebucht', () => {
	const e = mitWeiter(angekommen());
	assert.deepEqual(vergleich(e, T(16, 40), false), {gebucht: T(16, 20), tatsaechlich: T(16, 40), diffMin: 20, angenommen: false});
	assert.deepEqual(vergleich(e, T(16, 1), false), {gebucht: T(16, 20), tatsaechlich: T(16, 1), diffMin: -19, angenommen: false});
	assert.deepEqual(vergleich(e, T(16, 20), true), {gebucht: T(16, 20), tatsaechlich: T(16, 20), diffMin: 0, angenommen: true});
	// Ohne tatsächliche Ankunft, ohne feste gebuchte Ankunft oder unbestimmt: kein Vergleich.
	assert.equal(vergleich(e, null, false), null);
	assert.equal(vergleich(mitWeiter(weiterFortfuehren(gewaehlt(), [laufRb1(), laufRb2()], um(16, 0))), T(16, 40), false), null);
	assert.equal(vergleich(mitWeiter(null, {suchen: 2}), T(16, 40), false), null);
	// Ohne Bruchstelle, nach einem Wechsel: gegen die Ankunft des gebuchten RE 4.
	assert.equal(vergleich(inStuttgart(0, um(16, 30), {re4: laufRe4(7)}), T(16, 0), false).diffMin, -25);
	// Auf der gebuchten Fahrt geblieben: kein Vergleich.
	assert.equal(vergleich(ohneWechsel(0, um(16, 30)), T(16, 18), false), null);
	assert.equal(vergleich(ohneWechsel(12, um(15, 15)), T(17, 30), false), null);
	assert.equal(vergleich(null, T(16, 40), false), null);
});

test('gebuchtAnkunft eines abgeschlossenen Eintrags (Obergrenze): nichts mehr offen, es gilt das Bekannte', () => {
	// Weiterkommen noch unterwegs: dessen bekannte Ankunft.
	const unterwegs = weiterFortfuehren(gewaehlt(), [laufRb1(), laufRb2()], um(16, 0));
	assert.deepEqual(gebuchtAnkunft(mitWeiter(unterwegs, {fertig: true})), {zeit: T(16, 20), quelle: 'transitous', unbestimmt: false, offen: false, eigenerWeg: false});
	// Ohne bekannte Zeit (Bruchstelle offen, keine Suche gekommen): unbestimmt.
	const leer = {zeit: null, quelle: null, unbestimmt: true, offen: false, eigenerWeg: false};
	assert.deepEqual(gebuchtAnkunft({...inUlm(12, um(14, 30)), fertig: true}), leer);
	assert.deepEqual(gebuchtAnkunft(mitWeiter(null, {fertig: true})), leer);
});
