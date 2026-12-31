// Der Rückblick (lib/gefahren.js): Satz, Ankunft und die Strecke, wie sie gefahren wurde.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GEFAHRENE, gefahrene} from './gefahrene.js';
import {zustand, frageRE2, S} from './zustaende.js';
import {z} from './fixtures.js';
import {rueckblick} from '../lib/gefahren.js';
import {ZU_SPAET, umstiegBild} from '../lib/deutung.js';
import {woerter} from '../lib/verkehr.js';

const blick = ({reise, protokoll, lage}, mehr = {}) => rueckblick({reise, protokoll, letzteLage: lage, ...mehr});
const zurueck = (name) => blick(gefahrene(name));
const arten = (zeilen) => zeilen.map((x) => x.art).join(' ');
const bloecke = (r) => r.zeilen.filter((x) => x.art === 'wechsel');
const block = (name) => bloecke(zurueck(name))[0];

const SAETZE = {
	gehalten: 'Du bist wie gebucht angekommen',
	gehalten_spaet: 'Du bist mit der gebuchten Fahrt 24 min später angekommen',
	riss_gewechselt: 'In Stuttgart Hbf war der RE 2 weg. Mit dem IC 8 warst du 21 min früher da',
	riss_gleich: 'In Stuttgart Hbf war der RE 2 weg. Mit dem RE 4 warst du gleich schnell da',
	ausfall_gewechselt: 'In Stuttgart Hbf fiel der RE 2 aus. Mit dem RE 4 warst du gleich schnell da',
	frueher_abgewichen: 'Ab Frankfurt(Main) Flughafen Fernbf bist du mit dem ICE 9 gefahren, 30 min früher als mit der gebuchten Fahrt',
	spaeter_gerissen: 'Ab Frankfurt(Main) Flughafen Fernbf bist du mit dem ICE 9 gefahren, 60 min früher als mit der gebuchten Fahrt',
	zwei_weichen: 'Ab Göttingen bist du mit dem RE 7 gefahren, 60 min früher als mit der gebuchten Fahrt',
	umweg: 'Ab Hamburg-Altona bist du mit dem RE 77 gefahren, gleich schnell wie mit der gebuchten Fahrt',
	anderer_zug: 'Du bist vermutlich um 16:30 in Tübingen Hbf angekommen',
	angenommen: 'Du bist vermutlich um 16:30 in Tübingen Hbf angekommen',
	angenommen_ohne_zuege: 'Du bist vermutlich um 16:30 in Tübingen Hbf angekommen',
	ohne_ankunft: 'Die Beobachtung ist beendet. Laut Daten kam kein Zug des Plans am Ziel an, etwa weil er ausfiel.',
	ohne_lage: 'Die Beobachtung ist beendet. Laut Daten kam kein Zug des Plans am Ziel an, etwa weil er ausfiel.',
	alt: 'Ab Stuttgart Hbf bist du mit dem RE 4 gefahren',
};

test('Satz: je Reise einer, mit dem Vergleich, wo es ihn gibt', () => {
	assert.deepEqual(Object.fromEntries(GEFAHRENE.map((g) => [g.name, blick(g).satz])), SAETZE);
});

test('Satz: später als mit der gebuchten Fahrt', () => {
	const spaeter = (name) => { const g = gefahrene(name); return blick({...g, reise: {...g.reise, zustand: {...g.reise.zustand, ankunft: z(260)}}}).satz; };
	assert.equal(spaeter('riss_gewechselt'), 'In Stuttgart Hbf war der RE 2 weg. Mit dem IC 8 warst du 50 min später da');
	assert.equal(spaeter('frueher_abgewichen'), 'Ab Frankfurt(Main) Flughafen Fernbf bist du mit dem ICE 9 gefahren, 80 min später als mit der gebuchten Fahrt');
});

const ARTEN = {
	gehalten: 'start zug umstieg zug ziel', gehalten_spaet: 'start zug umstieg zug ziel',
	riss_gewechselt: 'start zug wechsel zug ziel', frueher_abgewichen: 'start zug wechsel zug ziel',
	zwei_weichen: 'start wechsel zug umstieg zug ziel', umweg: 'start zug wechsel zug umstieg zug umstieg zug ziel',
	anderer_zug: 'start zug wechsel zug ziel', angenommen: 'start zug wechsel zug ziel', angenommen_ohne_zuege: 'start zug wechsel ziel',
	alt: 'start zug umstieg zug ziel', ohne_ankunft: '', ohne_lage: '',
};

test('Strecke: die gefahrenen Züge, ohne Ankunft keine', () => {
	for (const [name, erwartet] of Object.entries(ARTEN)) assert.equal(arten(zurueck(name).zeilen), erwartet, name);
	const [start, zug, umstieg, , ziel] = zurueck('gehalten').zeilen;
	assert.deepEqual([start.zeit, start.ort, zug.p.zug, zug.p.verspAn, zug.vermerk], ['13:02', 'Köln Hbf', 'ICE 1', 4, null]);
	assert.deepEqual([umstieg.groesse, umstieg.ort, umstieg.an.zeit, umstieg.ab.zeit, umstieg.weiche], ['kompakt', 'Stuttgart Hbf', '15:04', '15:15', null]);
	assert.deepEqual(umstieg.bild, {minuten: '11 min', wort: null, zeichen: null, notiz: null, sprich: '11 Minuten'});
	assert.deepEqual([ziel.zeit, ziel.ort, ziel.davor, ziel.spur, ziel.blass], ['16:00', 'Tübingen Hbf', null, 0, false]);
	for (const g of GEFAHRENE) assert.doesNotMatch(JSON.stringify(blick(g)), /undefined|NaN|Invalid|geplatzt|→/, g.name);
});

test('Block: gebuchter Zug weg, genommener mit Haken, Weiche mit Prellbock', () => {
	const w = block('riss_gewechselt');
	assert.deepEqual([w.ueberschrift, w.ort], ['Umgestiegen in', 'Stuttgart Hbf']);
	assert.deepEqual(w.gebucht, {text: 'RE 2 15:15', wort: 'gebucht, war weg', zeichen: 'kreuz', minuten: '8 min', spaet: true});
	// Das Wort dazu kommt aus derselben Quelle wie am Umstieg der Reiseseite.
	assert.equal(ZU_SPAET, 'zu spät');
	assert.equal(umstiegBild(zustand('nicht_erreichbar').lage, 0).wort, ZU_SPAET);
	assert.deepEqual(w.genommen, {text: 'IC 8 15:40', wort: 'genommen', zeichen: 'haken', minuten: '17 min', spaet: false});
	assert.deepEqual(w.weiche, {von: 0, nach: 1, stumpf: 'rot', blass: false});
});

test('Block: Ausfall, und die Züge danach auf der rechten Spur', () => {
	const {zeilen} = zurueck('ausfall_gewechselt'), w = zeilen.find((x) => x.art === 'wechsel');
	assert.deepEqual(w.gebucht, {text: 'RE 2 15:15', wort: 'gebucht, fiel aus', zeichen: 'kreuz', minuten: null, spaet: false});
	assert.deepEqual(zeilen.map((x) => x.spur), [0, 0, 0, 1, 1]);
});

test('Block: Wer früher aussteigt, hat nichts verpasst, auch wenn es später riss', () => {
	for (const name of ['frueher_abgewichen', 'spaeter_gerissen']) {
		const w = block(name);
		assert.deepEqual([w.ueberschrift, w.ort], ['Umgestiegen in', 'Frankfurt(Main) Flughafen Fernbf']);
		assert.deepEqual(w.gebucht, {text: 'ICE 1 bis Stuttgart Hbf', wort: 'gebucht', zeichen: null, minuten: null, spaet: false}, name);
		assert.deepEqual(w.genommen, {text: 'ICE 9 14:15', wort: 'genommen', zeichen: 'haken', minuten: '15 min', spaet: false});
		assert.equal(w.weiche.stumpf, 'blass', name);
	}
});

test('Block: Hielt der gebuchte Zug dort nicht, steht das dabei', () => {
	const g = gefahrene('frueher_abgewichen'), e = g.reise.zustand.gebuchtFahrt;
	const zuege = e.zuege.map((p, i) => i ? p : {...p, haltFehlt: true, ersatz: {name: 'Frankfurt(Main) Flughafen Fernbf', an: p.an}});
	const r = blick({...g, reise: {...g.reise, zustand: {...g.reise.zustand, gebuchtFahrt: {...e, zuege, bruch: {index: 0, art: 'ausfall', bahnhof: S.C, ab: z(120), offen: false}}}}});
	assert.deepEqual(bloecke(r)[0].gebucht, {text: 'ICE 1 bis Stuttgart Hbf', wort: 'gebucht, hielt dort nicht', zeichen: 'kreuz', minuten: null, spaet: false});
	assert.match(r.satz, /^Ab Frankfurt/);
});

test('Block: schon der erste Zug anders, danach zurück in die gebuchte Fahrt', () => {
	const {zeilen} = zurueck('zwei_weichen'), w = zeilen.find((x) => x.art === 'wechsel'), um = zeilen.find((x) => x.art === 'umstieg');
	assert.equal(zeilen[0].zeit, null, 'Die Abfahrt steht im Block darunter');
	assert.deepEqual([w.ueberschrift, w.ort, w.genommen.text, w.genommen.minuten], ['Ab', 'Göttingen', 'RE 7 13:35', null]);
	assert.deepEqual([um.ort, um.weiche.von, um.weiche.nach, um.weiche.stumpf], ['Hannover Hbf', 1, 0, null]);
	assert.deepEqual(zeilen.map((x) => x.spur), [0, 0, 1, 1, 0, 0]);
});

test('Block: von einem anderen Bahnhof', () => {
	const {zeilen} = zurueck('umweg'), w = zeilen.find((x) => x.art === 'wechsel');
	assert.deepEqual([w.ueberschrift, w.ort], ['Ab', 'Hamburg-Altona']);
	assert.deepEqual(w.gebucht, {text: 'ICE 5 14:20', wort: 'gebucht ab Hamburg Hbf', zeichen: null, minuten: null, spaet: false});
	assert.equal(w.genommen.minuten, null);
	assert.deepEqual(zeilen.filter((x) => x.art === 'umstieg').map((x) => [x.ort, x.weiche && [x.weiche.von, x.weiche.nach]]), [['Berlin Hbf', [1, 0]], ['Leipzig Hbf', null]]);
});

test('Noch einmal abgewichen: ein kompakter Umstieg mit Weiche, kein zweiter großer Block', () => {
	const g = gefahrene('zwei_weichen'), {reise} = g;
	const ICE3 = {zug: 'ICE 3', von: reise.abschnitte[1].nach, nach: {id: 'x_de:01:Z', name: 'Potsdam Hbf'}, planAb: z(195), planAn: z(220)};
	const r = blick({...g, reise: {...reise, ziel: 'Potsdam Hbf', abschnitte: [...reise.abschnitte, ICE3], planUrsprung: [...reise.planUrsprung, {...ICE3, zug: 'RE 9', planAb: z(190)}]}});
	assert.equal(arten(r.zeilen), 'start wechsel zug umstieg zug umstieg zug ziel');
	assert.deepEqual(r.zeilen.filter((x) => x.art === 'umstieg').map((x) => [x.weiche.von, x.weiche.nach, x.weiche.stumpf]), [[1, 0, null], [0, 1, 'blass']]);
	assert.equal(r.zeilen.at(-2).vermerk, 'laut Fahrplan', 'Die letzte Lage kennt diesen Zug nicht');
});

test('Angenommen: blass weiter, der verpasste Zug nie als gefahren', () => {
	const {zeilen, ankunft} = zurueck('angenommen'), w = zeilen.find((x) => x.art === 'wechsel');
	assert.deepEqual([w.ueberschrift, w.ort], ['Ab', 'Stuttgart Hbf'], '„Umgestiegen“ ist nicht bestätigt');
	assert.deepEqual(w.gebucht, {text: 'RE 2 15:15', wort: 'gebucht, war weg', zeichen: 'kreuz', minuten: '10 min', spaet: true});
	assert.deepEqual(w.genommen, {text: 'RE 4 15:45', wort: 'angenommen', zeichen: null, minuten: '20 min', spaet: false});
	assert.deepEqual(w.weiche, {von: 0, nach: 1, stumpf: 'rot', blass: true});
	assert.deepEqual(zeilen.filter((x) => x.art === 'zug').map((x) => [x.p.zug, x.blass]), [['ICE 1', false], ['RE 4', true]]);
	const ziel = zeilen.at(-1);
	assert.deepEqual([ziel.zeit, ziel.fuss, ziel.spur, ziel.blass], ['16:30', 'angenommen', 1, true]);
	assert.equal(ankunft.angenommen, true);
});

test('Angenommen ohne gemerkte Züge: Das Gleis endet am Riss', () => {
	const {zeilen} = zurueck('angenommen_ohne_zuege'), w = zeilen.find((x) => x.art === 'wechsel'), ziel = zeilen.at(-1);
	assert.equal(w.genommen, null);
	assert.deepEqual([w.weiche.nach, w.weiche.stumpf], [null, 'rot']);
	assert.deepEqual([ziel.spur, ziel.fuss, ziel.zeit], [null, 'angenommen', '16:30']);
	assert.doesNotMatch(JSON.stringify(zeilen.filter((x) => x.art === 'zug')), /RE 2/);
});

test('Angenommen nach „Anderer Zug“: der gebuchte Zug ohne Kreuz, denn er war nicht weg', () => {
	const w = block('anderer_zug');
	assert.deepEqual(w.gebucht, {text: 'RE 2 15:15', wort: 'gebucht', zeichen: null, minuten: null, spaet: false});
	assert.deepEqual([w.genommen.text, w.genommen.wort, w.weiche.stumpf, w.weiche.blass], ['RE 4 15:45', 'angenommen', 'blass', true]);
});

test('„Anderer Zug“ und bestätigt angekommen: der Block nennt keinen Namen', () => {
	const g = gefahrene('gehalten');
	const r = blick({...g, protokoll: [{zeit: z(137), art: 'antwort', daten: {schluessel: frageRE2, zug: 'RE 2', antwort: 'nein', anders: true}}, ...g.protokoll]});
	assert.equal(r.satz, 'Du bist um 16:00 in Tübingen Hbf angekommen');
	assert.equal(arten(r.zeilen), 'start zug wechsel ziel');
	const [w] = bloecke(r);
	assert.deepEqual([w.gebucht.wort, w.gebucht.zeichen], ['gebucht', null]);
	assert.deepEqual(w.genommen, {text: 'Anderer Zug', wort: 'genommen', zeichen: 'haken', minuten: null, spaet: false});
});

test('„Anderer Zug“ eingetippt und übernommen, der neue heißt wie der verpasste: er steht als gefahren da', () => {
	const g = gefahrene('riss_gleich'), umbenannt = (liste) => liste.map((x) => x.zug === 'RE 4' ? {...x, zug: 'RE 2'} : x);
	const r = blick({...g, reise: {...g.reise, abschnitte: umbenannt(g.reise.abschnitte)}, lage: {...g.lage, plan: umbenannt(g.lage.plan)},
		protokoll: [{zeit: z(137), art: 'antwort', daten: {schluessel: frageRE2, zug: 'RE 2', antwort: 'nein', anders: true}}, ...g.protokoll]});
	assert.equal(r.satz, 'In Stuttgart Hbf war der RE 2 weg. Mit dem RE 2 warst du gleich schnell da');
	assert.equal(arten(r.zeilen), 'start zug wechsel zug ziel');
	const [w] = bloecke(r);
	assert.deepEqual([w.gebucht.text, w.genommen.text, w.genommen.wort], ['RE 2 15:15', 'RE 2 15:45', 'genommen']);
});

// Eine gemerkte Frage „Sitzt du im …?“, auf die nie eine Antwort kam.
const nieBeantwortet = (g, plan, {zug, bahnhof, ab, an, wahl}) => blick({...g, lage: {...g.lage, plan}, protokoll: [{zeit: z(an), art: 'angekommen', daten: {ankunft: z(an), angenommen: true}}],
	reise: {...g.reise, zustand: {...g.reise.zustand, ankunft: z(an), antworten: {}, fragen: {k: {art: 'weiter', zug, bahnhof: bahnhof.name, ab: z(ab), ankunft: z(an), wahl}}}}});

test('Auch der gewählte Zug war weg: oben steht weiter der gebuchte, unten der angenommene', () => {
	const g = gefahrene('riss_gleich'), {plan} = g.lage, [a, b] = plan;
	const wahl = {ausstieg: a.nach, abschnitte: [{...b, zug: 'RE 6', tripId: 't6', planAb: z(195), ab: z(195), planAn: z(240), an: z(240)}]};
	const r = nieBeantwortet(g, plan, {zug: 'RE 6', bahnhof: a.nach, ab: 195, an: 240, wahl});
	assert.equal(arten(r.zeilen), 'start zug wechsel zug ziel');
	const [w] = bloecke(r);
	assert.deepEqual([w.gebucht.text, w.gebucht.wort, w.genommen.text, w.genommen.wort], ['RE 2 15:15', 'gebucht, war weg', 'RE 6 16:15', 'angenommen']);
});

test('Erst abgewichen, dann einen Anschluss verpasst und nie geantwortet: zwei Blöcke', () => {
	const g = gefahrene('umweg'), [a, b, c, d] = g.lage.plan;
	const plan = [a, {...b, an: z(218), umstieg: {...b.umstieg, verpasst: true}}, c, d];
	const wahl = {ausstieg: b.nach, abschnitte: [{...d, zug: 'RE 99', tripId: 't99', von: b.nach, planAb: z(230), ab: z(230), planAn: z(400), an: z(400)}]};
	const mit = (mehr) => nieBeantwortet(g, plan, {zug: 'RE 99', bahnhof: b.nach, ab: 230, an: 400, wahl, ...mehr});
	const r = mit();
	assert.equal(arten(r.zeilen), 'start zug wechsel zug wechsel zug ziel');
	const [erster, zweiter] = bloecke(r);
	assert.deepEqual([erster.ort, erster.genommen.wort, erster.weiche.blass], ['Hamburg-Altona', 'genommen', false]);
	assert.deepEqual(zweiter.gebucht, {text: 'ICE 7 16:35', wort: 'gebucht, war weg', zeichen: 'kreuz', minuten: '3 min', spaet: true});
	assert.deepEqual([zweiter.ort, zweiter.genommen.text, zweiter.genommen.minuten, zweiter.weiche], ['Berlin Hbf', 'RE 99 16:50', '12 min', {von: 1, nach: 1, stumpf: 'rot', blass: true}]);
	assert.equal(arten(mit({wahl: null}).zeilen), 'start zug wechsel zug wechsel ziel');
	// Der verpasste Zug war nicht gebucht, sondern unterwegs gewählt.
	const anders = nieBeantwortet({...g, reise: {...g.reise, abschnitte: g.reise.abschnitte.map((x, i) => i === 2 ? {...x, zug: 'RE 50'} : x)}},
		plan.map((x, i) => i === 2 ? {...x, zug: 'RE 50'} : x), {zug: 'RE 99', bahnhof: b.nach, ab: 230, an: 400, wahl});
	assert.equal(bloecke(anders)[1].gebucht.wort, 'gewählt, war weg');
});

test('Angenommen, von einem Halt unterwegs: Der Zug davor endet dort', () => {
	const g = gefahrene('angenommen'), {plan} = g.lage, dort = plan[0].halte.find((h) => h.name === S.B);
	const wahl = {ausstieg: {id: null, name: S.B}, abschnitte: [{zug: 'ICE 9', von: {id: null, name: S.B}, nach: plan[1].nach, planAb: z(75), ab: z(75), planAn: z(150), an: z(150)}]};
	const r = nieBeantwortet(g, plan, {zug: 'ICE 9', bahnhof: {name: S.B}, ab: 75, an: 150, wahl});
	assert.equal(arten(r.zeilen), 'start zug wechsel zug ziel');
	const [, ice1, w, ice9] = r.zeilen;
	assert.deepEqual([ice1.p.nach.name, ice1.p.an, ice1.p.halte.at(-1).name, ice9.p.zug], [S.B, dort.zeit, S.B, 'ICE 9']);
	assert.deepEqual([w.ort, w.gebucht.text, w.gebucht.wort, w.gebucht.zeichen, w.genommen.wort], [S.B, 'ICE 1 bis Stuttgart Hbf', 'gebucht', null, 'angenommen']);
});

test('Angenommen, schon der erste Zug fiel aus: Die Strecke beginnt mit dem Block', () => {
	const g = gefahrene('angenommen'), {plan} = g.lage;
	const wahl = {ausstieg: plan[0].von, abschnitte: [{zug: 'ICE 5', von: plan[0].von, nach: plan[1].nach, planAb: z(30), planAn: z(200)}]};
	const r = nieBeantwortet(g, plan, {zug: 'ICE 5', bahnhof: plan[0].von, ab: 30, an: 200, wahl});
	assert.equal(arten(r.zeilen), 'start wechsel zug ziel');
	assert.deepEqual([r.zeilen[0].zeit, r.zeilen[1].ueberschrift, r.zeilen[1].ort], [null, 'Ab', 'Köln Hbf']);
});

test('Angenommen in einer alten Reise ohne mitverfolgte gebuchte Fahrt: Der Riss steht in der letzten Lage', () => {
	const g = gefahrene('angenommen'), {gebuchtFahrt, ...ohne} = g.reise.zustand;
	const r = blick({...g, reise: {...g.reise, zustand: ohne}});
	assert.equal(arten(r.zeilen), 'start zug wechsel zug ziel');
	assert.deepEqual(bloecke(r)[0].gebucht, {text: 'RE 2 15:15', wort: 'gebucht, war weg', zeichen: 'kreuz', minuten: '10 min', spaet: true});
	assert.equal(r.gebuchtWort, null);
});

test('Am Riss zu Fuß zur nächsten Haltestelle: Der gebuchte Zug war trotzdem dort weg', () => {
	const g = gefahrene('riss_gewechselt'), halt = {id: null, name: S.K};
	const anders = (p, i) => i === 1 ? {...p, zug: 'U6', art: 'ubahn', von: halt, fussMin: 5} : p;
	const r = blick({...g, reise: {...g.reise, abschnitte: g.reise.abschnitte.map(anders)}, lage: {...g.lage, plan: g.lage.plan.map(anders)}});
	assert.equal(r.satz, 'In Stuttgart Hbf war der RE 2 weg. Mit der U6 warst du 21 min früher da');
	const [w] = bloecke(r);
	assert.deepEqual([w.ueberschrift, w.ort, w.gebucht.wort, w.genommen.text, w.genommen.minuten], ['Umgestiegen in', 'Stuttgart Hbf', 'gebucht, war weg', 'U6 15:40', '12 min']);
});

test('Früher ausgestiegen und zu Fuß ans Ziel: kein Block ohne Zug', () => {
	const g = gefahrene('frueher_abgewichen'), {reise} = g;
	const r = blick({...g, reise: {...reise, abschnitte: [reise.abschnitte[0]], zustand: {...reise.zustand, ankunft: z(65)}}});
	assert.equal(arten(r.zeilen), 'start zug ziel');
	assert.equal(r.satz, 'Du bist um 14:05 in Tübingen Hbf angekommen');
});

test('Ankunft: Zeit, Ort und Abstand zum Plan', () => {
	assert.deepEqual(zurueck('riss_gewechselt').ankunft, {zeit: '16:09', ort: 'Tübingen Hbf', neben: '9 min später als geplant', angenommen: false});
	assert.equal(zurueck('gehalten').ankunft.neben, 'wie geplant');
	// Sagt der Satz den Abstand schon („24 min später“), steht neben der Zeit, was geplant war, statt derselben Zahl noch einmal.
	assert.deepEqual([zurueck('gehalten_spaet').satz, zurueck('gehalten_spaet').ankunft.neben], ['Du bist mit der gebuchten Fahrt 24 min später angekommen', 'geplant 16:00']);
	assert.equal(zurueck('frueher_abgewichen').ankunft.neben, '30 min früher als geplant');
	assert.equal(zurueck('angenommen').ankunft.neben, 'vermutlich, 30 min später als geplant');
	assert.equal(zurueck('ohne_ankunft').ankunft, null);
});

test('noch unterwegs: ein Satz, sonst nichts', () => {
	const {reise, lage} = zustand('knapp');
	const r = rueckblick({reise: {...reise, status: 'bereit'}, protokoll: [], letzteLage: lage});
	assert.deepEqual([r.satz, r.ankunft, r.zeilen, r.gebuchtWort], ['Die Reise läuft noch, eine Ankunft steht noch nicht fest.', null, [], null]);
});

test('Vergleich fehlt, solange die gebuchte Fahrt noch unterwegs ist', () => {
	const g = gefahrene('riss_gewechselt'), {zustand: zu} = g.reise;
	const r = blick({...g, reise: {...g.reise, status: 'bereit', zustand: {...zu, eigeneReiseFertig: true, gebuchtFahrt: {...zu.gebuchtFahrt, fertig: false, weiter: null}}}});
	assert.equal(r.satz, 'In Stuttgart Hbf war der RE 2 weg. Du bist mit dem IC 8 gefahren');
	assert.equal(r.gebuchtWort, null);
});

test('Bahn statt Zug', () => {
	assert.deepEqual([woerter('U6').wer, woerter('U6').mit], ['die U6', 'mit der U6']);
	assert.deepEqual([woerter('RE 3').wer, woerter('RE 3').mit], ['der RE 3', 'mit dem RE 3']);
	assert.deepEqual([woerter('Bus 932').wer, woerter('Bus 932').mit], ['der Bus 932', 'mit dem Bus 932']);
});

test('gebuchtWort: was an der Zeile „Die gebuchte Fahrt“ steht', () => {
	const wort = (name) => zurueck(name).gebuchtWort;
	assert.equal(wort('riss_gewechselt'), 'wäre 16:30 angekommen');
	assert.equal(wort('frueher_abgewichen'), 'wäre 16:00 angekommen');
	assert.equal(wort('gehalten'), 'hat gehalten');
	assert.equal(wort('gehalten_spaet'), 'hat gehalten');
	assert.equal(wort('angenommen'), null);
	assert.equal(wort('alt'), null);
});
