// Die Strecke der Reiseseite als Zeilen: Reihenfolge, Weichen, Spuren, Größen. Gezeichnet wird sie in app/strecke.js.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strecke, streckeGeplant} from '../lib/strecke.js';
import {ankunftZeilen, alternativenLeer} from '../lib/deutung.js';
import {uhr} from '../lib/zeit.js';
import {z} from './fixtures.js';
import {ZUSTAENDE, zustand} from './zustaende.js';

const lageVon = (name) => zustand(name).lage;
const bauen = (lage, name, mehr) => strecke(lage, {ursprung: zustand(name).reise.planUrsprung, jetzt: zustand(name).jetzt, ...mehr});
const bau = (name) => bauen(lageVon(name), name);
const folgeVon = (zeilen) => zeilen.map((z) => z.art).join(' ');
const weichenVon = (zeilen) => zeilen.filter((z) => z.weiche).map((z) => [z.art, z.weiche.von, z.weiche.nach, z.weiche.stumpf]);
const folge = (name) => folgeVon(bau(name));
const weichen = (name) => weichenVon(bau(name));
const nur = (zeilen, art) => zeilen.filter((z) => z.art === art);
const mitZug = (lage, i, mehr) => ({...lage, plan: lage.plan.map((p, k) => k === i ? {...p, ...mehr} : p)});

test('Nach Plan: gerade durch', () => {
	assert.equal(folge('sicher'), 'start zug umstieg zug ziel');
	assert.deepEqual(weichen('sicher'), []);
	assert.deepEqual(weichen('gefaehrdet'), [], 'gefährdet reißt nicht');
	assert.deepEqual(weichen('rueckfrage'), [], 'offene Rückfrage: keine Weiche');
	assert.ok(bau('sicher').every((zeile) => zeile.spur === 0));
});

test('Riss: Weiche am Umstieg, gebuchte Züge danach in einer Zeile', () => {
	assert.equal(folge('nicht_erreichbar'), 'start zug umstieg danach ziel');
	assert.deepEqual(weichen('nicht_erreichbar'), [['umstieg', 0, 1, 'rot']]);
	const [danach] = nur(bau('nicht_erreichbar'), 'danach');
	assert.deepEqual([danach.titel, danach.zuege, danach.vermerk, danach.i], ['Danach gebucht', ['RE 2'], 'nur, falls du den RE 2 noch bekommst', 1]);
	assert.deepEqual(danach.abschnitte, lageVon('nicht_erreichbar').plan.slice(1));
	assert.deepEqual(bau('nicht_erreichbar').map((zeile) => zeile.spur), [0, 0, 0, 1, 1]);
});

test('Besser schon vorher: eigener Block, wo man umsteigt', () => {
	assert.equal(folge('vorher'), 'start block danach ziel');
	assert.equal(folge('vorher_halt'), 'start zug block danach ziel');
	assert.deepEqual(weichen('vorher_halt'), [['block', 0, 1, 'rot']]);
	const [halt] = nur(bau('vorher_halt'), 'block'), [ab] = nur(bau('vorher'), 'block');
	assert.deepEqual([halt.ueberschrift, halt.ort, halt.grund], ['Umsteigen in', 'Frankfurt(Main) Flughafen Fernbf', 'RE 2 in Stuttgart Hbf: 8 min zu spät']);
	assert.deepEqual([ab.ueberschrift, ab.ort, ab.grund], ['Ab', 'Göttingen', 'ICE 1 in Hannover Hbf: 12 min zu spät']);
	assert.deepEqual(ab.ausweg.verbindungen.map((v) => v.zeile.hell), [true, false]);
});

test('Schon auf der rechten Spur und wieder gerissen: Der Weg bleibt rechts', () => {
	assert.deepEqual(weichen('zweiter_riss'), [['umstieg', 0, 1, 'rot']]);
	assert.equal(bau('zweiter_riss').at(-1).spur, 1);
	// Am ersten Umstieg anders gewählt, am dritten reißt es.
	const zeilen = bauen(lageVon('spaeterer_riss'), 'spaeterer_riss', {ursprung: zustand('spaeterer_riss').reise.planUrsprung.slice(0, 1)});
	assert.deepEqual(weichenVon(zeilen), [['umstieg', 0, 1, 'blass'], ['umstieg', 1, 1, 'rot']]);
});

test('Offene Frage: keine Weiche, kein Ausweg, alle Züge stehen da', () => {
	const faelle = [['spaeterer_riss', {art: 'umstieg', zug: 'ICE 5', text: '?'}], ['verpasst', {art: 'weiter', zug: 'RE 4', text: '?'}]];
	for (const [name, frage] of faelle) {
		const zeilen = bauen({...lageVon(name), frage}, name);
		assert.deepEqual(weichenVon(zeilen), [], name);
		assert.equal(nur(zeilen, 'danach').length, 0, name);
		assert.ok(nur(zeilen, 'umstieg').every((u) => !u.ausweg && !u.leer), name);
		assert.equal(nur(zeilen, 'zug').length, lageVon(name).plan.length, name);
	}
	// Ob man im gefragten Zug sitzt, weiß die App noch nicht: kein Punkt darin.
	assert.ok(nur(bau('rueckfrage'), 'zug').every((zeile) => zeile.hier === null));
});

test('Der erste Zug fällt aus; keine Weiterfahrt gefunden', () => {
	assert.equal(folge('ausfall_start'), 'start block danach ziel');
	const [start, block] = bau('ausfall_start');
	assert.deepEqual([start.ort, start.zeit, start.gleis, start.halt], ['Göttingen', null, null, null], 'der Zug, der nicht fährt, hat keine Abfahrt');
	assert.equal(block.grund, 'RE 5 fällt aus');

	const zeilen = bau('keine_weiterfahrt');
	assert.deepEqual(weichenVon(zeilen), [['umstieg', 0, null, 'rot']]);
	const [umstieg] = nur(zeilen, 'umstieg');
	assert.deepEqual([umstieg.leer, umstieg.ausweg], ['Keine Weiterfahrt gefunden.', null]);
	assert.deepEqual([zeilen.at(-1).zeit, zeilen.at(-1).spur, zeilen.at(-1).gleis], ['offen', null, null]);
	assert.equal(nur(zeilen, 'danach')[0].spur, null);
});

test('Nach einer Wahl: Weiche, wo der Plan vom gebuchten abweicht', () => {
	assert.deepEqual(weichen('gewaehlt_gerissen'), [['umstieg', 0, 1, 'rot']]);
	assert.deepEqual(weichen('gewaehlt_fahrbar'), [['umstieg', 0, 1, 'blass']], 'freiwillig: kein roter Prellbock');
	assert.equal(folge('zurueck_gebucht'), 'start weiche zug umstieg zug ziel');
	assert.deepEqual(weichen('zurueck_gebucht'), [['weiche', 0, 1, 'blass'], ['umstieg', 1, 0, null]]);
	assert.deepEqual(bau('zurueck_gebucht').map((zeile) => zeile.spur), [0, 0, 1, 1, 0, 0]);
});

test('Ist der Umstieg mit der Abweichung vorbei, bekommt die Weiche ihre eigene Zeile', () => {
	const l = mitZug(mitZug(lageVon('gewaehlt_gerissen'), 0, {status: 'fertig'}), 1, {status: 'läuft'});
	const zeilen = bauen({...l, aktuell: 1}, 'gewaehlt_gerissen');
	assert.equal(folgeVon(zeilen), 'start zug umstieg weiche zug ziel');
	assert.deepEqual([zeilen[2].groesse, zeilen[2].weiche, zeilen[3].weiche, zeilen[3].blass], ['vergangen', null, {von: 0, nach: 1, stumpf: 'rot', blass: true, text: 'Ab hier anders als gebucht'}, true]);
});

test('Ohne Umstieg vor dem abweichenden Zug (Ich bin woanders) steht die Weiche in eigener Zeile', () => {
	const zeilen = bauen(mitZug(lageVon('gewaehlt_gerissen'), 0, {umstieg: null}), 'gewaehlt_gerissen');
	assert.equal(folgeVon(zeilen), 'start zug weiche ab zug ziel');
});

test('Nach „Ich bin woanders“ steht, wann und wo der nächste Zug abfährt', () => {
	const zeilen = bau('woanders');
	assert.equal(folgeVon(zeilen), 'start zug weiche ab zug umstieg zug umstieg zug ziel');
	const [ab] = nur(zeilen, 'ab'), re77 = lageVon('woanders').plan[1];
	assert.deepEqual([ab.zeit, ab.ort, ab.gleis, ab.halt, ab.spur, ab.blass], [uhr(z(100)), 'Hamburg-Altona', re77.gleisAb, {i: 1, j: 0}, 1, false]);
	assert.ok(re77.gleisAb);
	assert.equal(nur(bau('drei_umstiege'), 'ab').length, 0, 'sonst nennt der Umstieg die Abfahrt');
});

test('Zwei eigene Weichen: Jede Zeile bleibt unterscheidbar', () => {
	const l = lageVon('woanders');
	const zeilen = bauen({...l, aktuell: 2, plan: l.plan.map((p, i) => ({...p, status: i < 2 ? 'fertig' : i === 2 ? 'läuft' : 'kommt'}))}, 'woanders');
	assert.equal(nur(zeilen, 'weiche').length, 2);
	for (const s of [zeilen, ...ZUSTAENDE.filter((x) => x.lage).map((x) => bau(x.name))]) assert.equal(new Set(s.map((zeile) => `${zeile.art} ${zeile.i ?? ''}`)).size, s.length);
});

test('Der Ausweg steht am Umstieg, von dem der Satz spricht', () => {
	const [hamburg, berlin, leipzig] = nur(bau('zwei_gefaehrdet'), 'umstieg');
	assert.equal(hamburg.ausweg, null, 'Der ICE 71 fährt nicht in Hamburg ab');
	assert.equal(berlin.ausweg.titel, 'Falls es nicht klappt');
	assert.deepEqual(berlin.ausweg.verbindungen.map((v) => [v.o.ausstieg.name, v.zeile.titel.split(' um ')[0]]), [['Berlin Hbf', 'ICE 71'], ['Berlin Hbf', 'RE 72']]);
	assert.deepEqual([hamburg.groesse, berlin.groesse, leipzig.groesse], ['gross', 'gross', 'kompakt']);
});

test('Gerissen, und die Frage nach der Weiterfahrt ist offen: Der verpasste Zug ist nicht mehr im Plan', () => {
	const zeilen = bau('weiter_frage'), [ice1, re2] = nur(zeilen, 'zug');
	assert.deepEqual([ice1.vermerk, re2.vermerk], [null, 'nicht mehr im Plan']);
	const ziel = zeilen.at(-1);
	assert.equal(ziel.davor, 'frühestens');
	assert.deepEqual([ziel.gleis, ziel.halt, ziel.fuss], [null, null, null], 'Die Zeit gehört zu einem anderen Zug als Gleis und Halt des RE 2');
	// Nur errechnet gerissen: Die Züge sind noch im Plan, die Zeit am Ziel gehört trotzdem zur Weiterfahrt.
	const spaeter = bauen({...lageVon('spaeterer_riss'), frage: {art: 'umstieg', zug: 'ICE 5', text: '?'}}, 'spaeterer_riss');
	assert.ok(nur(spaeter, 'zug').every((zeile) => zeile.vermerk === null));
	assert.deepEqual([spaeter.at(-1).gleis, spaeter.at(-1).halt], [null, null]);
	assert.ok(bau('rueckfrage').at(-1).gleis, 'Hält der Plan noch, bleibt sein Gleis stehen');
	// Schickt der Satz noch zum gebuchten Zug, steht am Ziel „voraussichtlich“.
	assert.equal(bau('nicht_erreichbar').at(-1).davor, 'voraussichtlich');
	assert.equal(bau('verpasst').at(-1).davor, 'frühestens');
});

test('Schild ohne Liniennummer: die Art, nie die falsche', () => {
	const schild = (zug, art = 'bus') => nur(bauen(mitZug(lageVon('bus'), 1, {zug, art}), 'bus'), 'umstieg')[0].ab.tafel;
	assert.deepEqual(schild('Bus 932'), {oben: 'Bus', unten: '932'});
	assert.deepEqual(schild('Bus'), {oben: 'Bus', unten: '–'});
	assert.deepEqual(schild('SEV-Bus'), {oben: 'Bus', unten: 'SEV'});
	assert.deepEqual(schild('Straßenbahn', 'tram'), {oben: 'Straßenbahn', unten: '–'});
	assert.deepEqual(schild('U6', 'ubahn'), {oben: 'U-Bahn', unten: 'U6'});
});

test('Regionalzug statt gebuchtem Fernzug: Das Gleis dorthin bleibt blass', () => {
	assert.deepEqual(bau('ersetzt').map((zeile) => zeile.blass), [false, false, false, true, true]);
	assert.ok(bau('nicht_erreichbar').every((zeile) => !zeile.blass || zeile.art === 'start'), 'sonst ist nur Gefahrenes blass');
});

test('Größe der Umstiege', () => {
	const groessen = (zeilen) => nur(zeilen, 'umstieg').map((u) => u.groesse);
	assert.deepEqual(groessen(bau('drei_umstiege')), ['gross', 'kompakt', 'kompakt']);
	assert.deepEqual(groessen(bau('spaeterer_riss')), ['gross', 'kompakt', 'gross']);
	const l = lageVon('drei_umstiege');
	const gefaehrdet = {...l, plan: l.plan.map((p, i) => i === 1 ? {...p, umstieg: {...p.umstieg, stufe: 'gefaehrdet', pufferMin: 2}} : p)};
	assert.deepEqual(groessen(bauen(gefaehrdet, 'drei_umstiege')), ['gross', 'gross', 'kompakt']);
	assert.deepEqual(groessen(bau('wartet')), ['gross'], 'der Umstieg, in dem man steht');
	assert.equal(nur(bau('wartet'), 'zug')[0].vergangen, true);
	assert.deepEqual(groessen(bauen(mitZug(lageVon('wartet'), 1, {status: 'läuft'}), 'wartet')), ['vergangen']);
	assert.deepEqual(groessen(bau('rueckfrage')), ['gross'], 'gerade gefragt');
	assert.deepEqual(groessen(bau('verpasst')), ['gross']);
});

test('Umstieg: beide Gleise, Zeiten und das Halt-Blatt dahinter', () => {
	const [u] = nur(bau('knapp'), 'umstieg'), [erster, zweiter] = lageVon('knapp').plan;
	assert.deepEqual([u.i, u.ort, u.bild.wort], [0, 'Stuttgart Hbf', 'knapp']);
	assert.deepEqual(u.an, {zeit: uhr(z(130)), gleis: erster.gleisAn, halt: {i: 0, j: 2}, tafel: {oben: 'Gleis', unten: erster.gleisAn}});
	assert.deepEqual(u.ab, {zeit: uhr(z(135)), gleis: zweiter.gleisAb, halt: {i: 1, j: 0}, ort: null, tafel: {oben: 'Gleis', unten: zweiter.gleisAb}});
	const [bus] = nur(bau('bus'), 'umstieg');
	assert.equal(bus.ab.ort, 'Arnulf-Klett-Platz', 'die Haltestelle, wenn sie anders heißt');
	assert.equal(bus.notiz, 'ab Arnulf-Klett-Platz · dazu 4 min zu Fuß');
	assert.equal(u.notiz, u.bild.notiz);
	const ohne = nur(bauen(mitZug(lageVon('knapp'), 1, {halte: []}), 'knapp'), 'umstieg')[0];
	assert.equal(ohne.ab.halt, null);
	const [start] = bau('sicher');
	assert.deepEqual([start.zeit, start.ort, start.halt], [uhr(z(2)), 'Köln Hbf', {i: 0, j: 0}]);
});

test('„Sonst“ nur am nächsten Umstieg und nur, wenn es dort weitergeht', () => {
	assert.equal(nur(bau('knapp'), 'umstieg')[0].sonst, `Sonst RE 4 um ${uhr(z(165))}, an ${uhr(z(210))}`);
	assert.equal(nur(bau('gefaehrdet'), 'umstieg')[0].sonst, null);
	assert.equal(nur(bau('knapp'), 'umstieg')[0].sonstZiel, 't4@Stuttgart Hbf', 'Antippen führt zu genau dieser Verbindung');
	const l = lageVon('drei_umstiege');
	const sonst = {...lageVon('knapp').sonst, bahnhof: l.plan[0].nach};
	assert.deepEqual(nur(bauen({...l, sonst}, 'drei_umstiege'), 'umstieg').map((u) => Boolean(u.sonst)), [true, false, false]);
	assert.deepEqual(nur(bauen({...l, sonst: {...sonst, bahnhof: l.plan[1].nach}}, 'drei_umstiege'), 'umstieg').map((u) => Boolean(u.sonst)), [false, false, false]);
});

test('Ausweg: am gerissenen oder gefährdeten Umstieg', () => {
	const [riss] = nur(bau('nicht_erreichbar'), 'umstieg'), [gefahr] = nur(bau('gefaehrdet'), 'umstieg');
	assert.deepEqual([riss.ausweg.titel, riss.ausweg.verbindungen.map((v) => v.zeile.hell)], ['Stattdessen', [true, false]]);
	// Hell ist die Verbindung nur, wenn der Plan reißt. Hält er noch, steht Plan B im Umriss: Die weiße Fläche hieße „nimm die“.
	const zeilen = (name) => bau(name).find((x) => x.ausweg).ausweg.verbindungen.map((v) => v.zeile);
	assert.deepEqual(zeilen('gefaehrdet').map((x) => [x.hell, x.umriss]), [[false, true], [false, false]]);
	assert.deepEqual(zeilen('nicht_erreichbar').map((x) => [x.hell, x.umriss]), [[true, false], [false, false]]);
	assert.deepEqual(zeilen('zwei_gefaehrdet').flatMap((x) => [x.hell]).includes(true), false);
	const re9 = zeilen('vorher')[1];
	assert.deepEqual([re9.hinweis.zuerst, re9.gedimmt, re9.hell, re9.umriss], [true, true, false, false]);
	assert.equal(zeilen('nach_verpassen_frei')[0].hinweis.zuerst, false);
	// Keine Zeile ist zugleich hell und im Umriss.
	for (const {name, lage, reise, jetzt} of ZUSTAENDE.filter((x) => x.lage)) {
		for (const z of strecke(lage, {ursprung: reise.planUrsprung, jetzt})) {
			for (const v of z.ausweg?.verbindungen ?? []) assert.ok(!(v.zeile.hell && v.zeile.umriss), name);
		}
	}
	assert.equal(riss.ausweg.verbindungen[0].einzelheiten.knopf.text, 'Die nehme ich');
	assert.equal(riss.ausweg.verbindungen[0].o.id, lageVon('nicht_erreichbar').ankunft.weiter.optionId);
	assert.equal(gefahr.ausweg.titel, 'Falls es nicht klappt');
	assert.deepEqual(nur(bau('spaeterer_riss'), 'umstieg').map((u) => Boolean(u.ausweg)), [false, false, true]);
	assert.equal(nur(bau('sicher'), 'umstieg')[0].ausweg, null);
});

test('Hier bist du: nur im fahrenden Zug', () => {
	const hier = (name) => nur(bau(name), 'zug').map((zeile) => zeile.hier);
	const [im, danach] = hier('sicher');
	assert.ok(im > 0 && im < 1);
	assert.equal(danach, null);
	assert.deepEqual(hier('abfahrt'), [null, null]);
	assert.deepEqual(hier('wartet'), [null, null]);
	assert.equal(nur(bau('sicher'), 'zug')[0].laufweg, `Nächster Halt Frankfurt(Main) Flughafen Fernbf, an ${uhr(z(60))}`);
	assert.ok(hier('halt_fehlt')[0] > 0, 'er fährt, nur hält er am Umstieg nicht');
});

test('Ziel: dieselbe Zeit wie oben, in jedem Zustand', () => {
	for (const {name, lage} of ZUSTAENDE.filter((s) => s.lage)) {
		const ziel = bau(name).at(-1), oben = ankunftZeilen(lage);
		assert.deepEqual([ziel.art, ziel.zeit, ziel.davor, ziel.ort], ['ziel', oben.zeit, oben.davor, oben.ort], name);
	}
	const [bus] = nur(bau('bus'), 'ziel');
	assert.equal(bus.fuss, 'dann 9 min zu Fuß');
	const mitZiel = bauen({...lageVon('bus'), reiseziel: 'Schlossallee'}, 'bus').at(-1);
	assert.deepEqual([mitZiel.ort, mitZiel.fuss], ['Schlossallee', 'bis Schubartstr., dann 9 min zu Fuß']);
	assert.deepEqual([bau('sicher').at(-1).gleis, bau('sicher').at(-1).halt], [lageVon('sicher').plan[1].gleisAn, {i: 1, j: 3}]);
	const {ankunft: {weiter}, alternativen} = lageVon('nicht_erreichbar');
	assert.equal(bau('nicht_erreichbar').at(-1).gleis, alternativen.find((o) => o.id === weiter.optionId).abschnitte.at(-1).halte.at(-1).gleis, 'das Gleis der Weiterfahrt');
	assert.equal(bau('nicht_erreichbar').at(-1).halt, null);
});

test('Vor der Beobachtung: Was die Prüfung am Vorabend an einem Zug fand, steht an diesem Zug', () => {
	const {reise} = zustand('vor_beobachtung_problem');
	const zuege = (probleme) => streckeGeplant(reise.abschnitte, probleme).filter((x) => x.art === 'zug').map((x) => [x.p.zug, x.stoerung]);
	// Ausfall und fehlender Halt: derselbe Wortlaut wie während der Beobachtung.
	assert.deepEqual(zuege(reise.zustand.vorabend.probleme), [['ICE 1', null], ['RE 2', 'fällt aus']]);
	const [ice, re] = reise.abschnitte;
	assert.deepEqual(zuege([{art: 'halt_fehlt', zug: 'ICE 1', planAb: ice.planAb, text: 'ICE 1 hält laut Bahn nicht in Stuttgart Hbf'}]),
		[['ICE 1', 'Laut Bahn hält der Zug nicht in Stuttgart Hbf.'], ['RE 2', null]]);
	// Ein gerissener Umstieg und eine frühere Abfahrt stehen nur im Satz darüber.
	for (const art of ['umstieg', 'frueher']) assert.deepEqual(zuege([{art, zug: 'RE 2', planAb: re.planAb, text: 'x'}]), [['ICE 1', null], ['RE 2', null]], art);
	// Derselbe Zugname an einem anderen Tag ist ein anderer Zug. Ohne Probleme: nichts.
	assert.deepEqual(zuege([{art: 'ausfall', zug: 'RE 2', planAb: z(9999), text: 'RE 2 fällt aus'}]), [['ICE 1', null], ['RE 2', null]]);
	assert.deepEqual(zuege(undefined), [['ICE 1', null], ['RE 2', null]]);
	// Das Gleis bleibt gerade: Vor der Beobachtung gibt es keine Weiche.
	assert.ok(streckeGeplant(reise.abschnitte, reise.zustand.vorabend.probleme).every((zeile) => zeile.spur === 0 && !zeile.weiche));
});

test('Vor der Beobachtung: Planzeiten, alle Umstiege kompakt', () => {
	const {reise} = zustand('vor_beobachtung');
	const zeilen = streckeGeplant(reise.abschnitte);
	assert.equal(folgeVon(zeilen), 'start zug umstieg zug ziel');
	const [start, , u, , ziel] = zeilen;
	assert.deepEqual([start.zeit, start.ort, start.gleis], [uhr(z(2)), 'Köln Hbf', reise.abschnitte[0].gleisAb]);
	assert.equal(u.groesse, 'kompakt');
	assert.deepEqual(u.bild, {minuten: '15 min', wort: 'geplant', zeichen: null, notiz: null, sprich: '15 Minuten, geplant'});
	assert.deepEqual([u.an.zeit, u.an.gleis, u.ab.zeit, u.ab.gleis], [uhr(z(120)), reise.abschnitte[0].gleisAn, uhr(z(135)), reise.abschnitte[1].gleisAb]);
	assert.deepEqual([ziel.davor, ziel.zeit, ziel.ort], [null, uhr(z(180)), 'Tübingen Hbf']);
	assert.ok(zeilen.every((zeile) => zeile.spur === 0 && !zeile.blass && !zeile.weiche));
	const bus = streckeGeplant(zustand('bus').reise.abschnitte);
	assert.deepEqual([bus[2].bild.minuten, bus[2].bild.notiz, bus[2].ab.ort], ['13 min', 'dazu 4 min zu Fuß', 'Arnulf-Klett-Platz']);
	assert.deepEqual([bus.at(-1).zeit, bus.at(-1).fuss], [uhr(z(159)), 'dann 9 min zu Fuß'], 'die Ankunft enthält den Fußweg');
	assert.equal(nur(zeilen, 'zug')[0].laufweg, null);
});

test('Alte Lagen: Folge ohne Fehler, nichts versprochen', () => {
	const alte = JSON.parse(readFileSync(new URL('./alte-lagen.json', import.meta.url), 'utf8'));
	for (const [name, l] of Object.entries(alte)) {
		const zeilen = strecke(l, {ursprung: undefined, jetzt: Date.parse(l.zeit)});
		assert.match(folgeVon(zeilen), /^start (zug|block)( .*)? ziel$/, name);
		assert.ok(weichenVon(zeilen).every(([, , nach]) => nach === null), `${name}: ohne bekannte Weiterfahrt führt nichts nach rechts`);
		for (const u of zeilen) if (u.leer) assert.equal(u.leer, alternativenLeer(l), name);
		assert.doesNotMatch(JSON.stringify(zeilen.map(({p, abschnitte, ausweg, ...rest}) => [rest, ausweg?.verbindungen.map((v) => v.zeile)])), /undefined|NaN|geplatzt|Invalid/, name);
	}
});

test('Gleisschild: Bus und Bahn in der Stadt haben kein Gleis, da steht die Linie', () => {
	const tafel = (zug, art, gleis = null) => nur(bauen(mitZug(lageVon('bus'), 1, {zug, art, gleisAb: gleis}), 'bus'), 'umstieg')[0].ab.tafel;
	assert.deepEqual(tafel('Bus 932', 'bus'), {oben: 'Bus', unten: '932'});
	assert.deepEqual(tafel('Nachtbus N8', 'bus'), {oben: 'Nachtbus', unten: 'N8'});
	assert.deepEqual(tafel('Straßenbahn 4', 'tram'), {oben: 'Straßenbahn', unten: '4'});
	assert.deepEqual(tafel('U6', 'ubahn'), {oben: 'U-Bahn', unten: 'U6'});
	assert.deepEqual(tafel('U6', 'ubahn', '2'), {oben: 'Gleis', unten: '2'}, 'ein bekanntes Gleis gewinnt');
	assert.deepEqual(tafel('RE 4', undefined), {oben: 'Gleis', unten: '–'});
	// Fehlen beide Gleise, entfallen die Schilder.
	assert.equal(nur(bau('ohne_gleise'), 'umstieg')[0].schilder, false);
	assert.equal(nur(bau('bus'), 'umstieg')[0].schilder, true);
});

test('Weiche: sagt, was sie heißt, und ist blass, wo die App den Weg nicht empfiehlt', () => {
	const w = (name) => bau(name).filter((zeile) => zeile.weiche).map((zeile) => [zeile.weiche.text, zeile.weiche.blass]);
	assert.deepEqual(w('zurueck_gebucht'), [['Ab hier anders als gebucht', false], ['Ab hier wieder wie gebucht', false]]);
	assert.deepEqual(w('gewaehlt_gerissen'), [['Ab hier anders als gebucht', false]]);
	assert.deepEqual(w('nicht_erreichbar'), [[null, false]], 'daneben steht „Stattdessen“');
	assert.deepEqual(w('ersetzt'), [[null, true]]);
});
