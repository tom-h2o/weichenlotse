import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ohneZeilen, szenen} from '../lib/erklaerung/szenen.js';
import {beispielReise} from '../lib/erklaerung/beispiel.js';
import {ERKLAERUNG_TEXTE} from '../lib/erklaerung/texte.js';
import {ablauf, anfang, fortschritt, DAUER_MS, ENDBILD_HALTEN_MS, zurueckPfad} from '../lib/erklaerung/ablauf.js';

const alle = szenen();
const szene = (id) => alle.find((s) => s.id === id);

test('Sechs Szenen in fester Reihenfolge, je Titel, Untertitel und vorgelesener Text', () => {
	assert.deepEqual(alle.map((s) => s.id), ['anlegen', 'unterwegs', 'verspaetung', 'alternativen', 'rueckfrage', 'rueckblick']);
	for (const s of alle) {
		assert.equal(s.titel, ERKLAERUNG_TEXTE.szenen[s.id].titel);
		assert.equal(s.untertitel, ERKLAERUNG_TEXTE.szenen[s.id].untertitel);
		assert.ok(typeof s.sprecher === 'string' && s.sprecher.length > 20, s.id);
	}
	// Die Seite bekommt die Szenen als fertige Daten: ohne Funktionen, gleich bei jedem Aufruf.
	assert.deepEqual(JSON.parse(JSON.stringify(alle)), alle);
	assert.deepEqual(szenen(), alle);
});

test('Beispielreise in der Form gespeicherter Reisen', () => {
	const {reise, ticket} = beispielReise();
	assert.deepEqual(reise.abschnitte.map((a) => a.zug), ['ICE 105', 'RE 4']);
	assert.deepEqual(reise.planUrsprung, reise.abschnitte);
	assert.equal(reise.zielHalt.name, 'Friedrichshafen Stadt');
	assert.deepEqual(ticket, {art: 'sparpreis', ziel: null, planAn: reise.ankunft});
	assert.equal(reise.ticket, ticket);
});

// Die Zeile eines Umstiegs in einer Strecke, und was die Bilder davon zeigen: Minuten, Wort und Zeichen.
const umstieg = (zeilen) => zeilen.find((z) => z.art === 'umstieg');
const stand = (zeilen) => { const {minuten, wort, zeichen} = umstieg(zeilen).bild; return [minuten, wort, zeichen]; };
const arten = (zeilen) => zeilen.map((z) => z.art).join(' ');

test('Anlegen: ICE 105, Umstieg 12 min, RE 4', () => {
	const s = szene('anlegen');
	assert.deepEqual(s.zuege, [
		{zug: 'ICE 105', von: 'Stuttgart Hbf', ab: '14:02', nach: 'Ulm Hbf', an: '14:58'},
		{zug: 'RE 4', von: 'Ulm Hbf', ab: '15:10', nach: 'Friedrichshafen Stadt', an: '16:24'},
	]);
	assert.equal(arten(s.zeilen), 'start zug umstieg zug ziel');
	// Angelegt heißt noch nicht beobachtet: Die App kennt den Puffer nur laut Fahrplan und zeigt keine Lampe.
	assert.deepEqual(stand(s.zeilen), ['12 min', 'geplant', null]);
	assert.deepEqual(s.umstiege, ['12 min']);
	assert.deepEqual(s.navigator, ERKLAERUNG_TEXTE.navigator);
	assert.match(s.sprecher, /Umstieg in Ulm Hbf: 12 Minuten, geplant\./);
});

test('Unterwegs: Satz, Ankunft und Strecke wie auf der Reiseseite, 12 min und grün', () => {
	const {ansicht, sprecher} = szene('unterwegs');
	const {satz, ankunft, stand: von, zeilen} = ansicht;
	assert.deepEqual({satz, ankunft, von}, {
		satz: 'Um 14:02 in ICE 105 einsteigen.', von: 'Stand 13:25',
		ankunft: {davor: null, zeit: '16:24', ort: 'Friedrichshafen Stadt', neben: 'pünktlich'},
	});
	assert.deepEqual(stand(zeilen), ['12 min', 'sicher', 'gruen']);
	assert.equal(sprecher, 'Um 14:02 in ICE 105 einsteigen. Ankunft 16:24 in Friedrichshafen Stadt, pünktlich. Umstieg in Ulm Hbf: 12 Minuten, sicher.');
});

test('Verspätung: +3/+9/+17 machen aus 12 min Grün, Gelb, Rot und Kreuz', () => {
	const {start, stufen, kurve, push, sprecher} = szene('verspaetung');
	const alleStufen = [start, ...stufen];
	assert.deepEqual(alleStufen.map((s) => s.versp), [0, 3, 9, 17]);
	assert.deepEqual(alleStufen.map((s) => stand(s.ansicht.zeilen)), [
		['12 min', 'sicher', 'gruen'], ['9 min', 'knapp', 'gelb'], ['3 min', 'gefährdet', 'rot'], ['5 min', 'zu spät', 'kreuz'],
	]);
	// Das Bild beginnt beim Stand von „Unterwegs“: dieselbe Runde.
	assert.deepEqual(start.ansicht, szene('unterwegs').ansicht);
	assert.deepEqual(alleStufen.map((s) => s.ansicht.stand), ['Stand 13:25', 'Stand 13:35', 'Stand 13:45', 'Stand 13:55']);
	assert.deepEqual([start.zug, start.halt], ['ICE 105', 'Ulm Hbf']);
	// Die Zeiten stammen aus der Prognose der Bahn: keine „eigene Rechnung“.
	assert.deepEqual(alleStufen.map((s) => s.quelle), ['Bahn', 'Bahn', 'Bahn', 'Bahn']);
	// Die Tendenz in der Sprache der App (wächst/schrumpft), und das Bild hat für jede einen Text.
	assert.deepEqual(alleStufen.map((s) => s.tendenz), [null, 'wächst', 'wächst', 'wächst']);
	assert.deepEqual(Object.keys(ERKLAERUNG_TEXTE.bild.tendenz), ['wächst', 'schrumpft']);
	assert.deepEqual(kurve.map((p) => [p.zeit, p.versp]), [['13:25', 0], ['13:35', 3], ['13:45', 9], ['13:55', 17]]);
	// Die Push-Meldung, wie lib/melden.js sie bei „voraussichtlich nicht erreichbar“ schickt.
	assert.deepEqual(push, {
		titel: 'Anschluss in Ulm Hbf voraussichtlich nicht erreichbar',
		text: 'In Ulm Hbf zum RE 4 gehen. Ist er weg: RE 4 um 16:10.',
	});
	assert.match(sprecher, /ICE 105 \+9 min laut Bahn: Umstieg in Ulm Hbf 3 Minuten, gefährdet\./);
});

test('Ticket: bei nicht erreichbarem Anschluss „womöglich aufgehoben … prüfen“, nach dem Schalter „von Hand eingetragen: laut Bahn aufgehoben“', () => {
	const {vorher, nachher, schalter} = szene('alternativen');
	assert.deepEqual(vorher.ticket, {
		zustand: 'pruefen', zeile: 'Zugbindung womöglich aufgehoben', name: 'Zugbindung womöglich aufgehoben', stand: 'im DB Navigator prüfen', an: false,
		grund: 'Anschluss in Ulm Hbf voraussichtlich nicht erreichbar. Zugbindung womöglich aufgehoben. Im DB Navigator nachsehen und unten bestätigen, wenn sie dort aufgehoben ist.',
	});
	assert.deepEqual(nachher.ticket, {zustand: 'aufgehoben', zeile: 'Zugbindung aufgehoben', name: 'Zugbindung aufgehoben', stand: 'Fernzüge frei',
		grund: 'von Hand eingetragen: laut Bahn aufgehoben', an: true});
	assert.deepEqual(schalter, ERKLAERUNG_TEXTE.schalter);
});

test('Alternativen: Der IC ab Stuttgart ist erst gesperrt, nach dem Schalter erlaubt, oben und genommen; der Regionalzug ist immer erlaubt', () => {
	const {vorher, nachher, beste, gewaehlt, sprecher} = szene('alternativen');
	const ic = 'beispiel-ic2263+beispiel-re4-1510@Stuttgart Hbf', re = 'beispiel-re4-1610@Ulm Hbf';
	// Die Reihenfolge der Liste: erlaubte nach Ausstieg, darunter die nicht erlaubten.
	assert.deepEqual([vorher.reihe, nachher.reihe], [[re, ic], [ic, re]]);
	for (const l of [vorher, nachher]) assert.deepEqual(l.verbindungen.map(({o}) => o.id), l.reihe);
	const zeile = (l, id) => { const {o, zeile: z} = l.verbindungen.find((v) => v.o.id === id); return [o.erlaubt, z.zeichen, z.titel, z.dann, z.unter, z.an, z.versatz]; };
	assert.deepEqual(zeile(vorher, ic), [false, null, 'IC 2263 um 14:05', 'dann RE 4', 'nicht erlaubt, 10 min', '16:24', 'pünktlich']);
	assert.equal(vorher.verbindungen[1].zeile.hinweis.text, 'erst wenn die Zugbindung aufgehoben ist');
	assert.equal(vorher.verbindungen[1].einzelheiten.ausstieg, 'Aussteigen in Stuttgart Hbf');
	assert.deepEqual(zeile(nachher, ic), [true, 'gruen', 'IC 2263 um 14:05', 'dann RE 4', 'sicher, 10 min', '16:24', 'pünktlich']);
	assert.deepEqual(zeile(vorher, re), [true, 'gruen', 'RE 4 um 16:10', null, 'sicher, 55 min', '17:24', '+60 min']);
	// Am Regionalzug ändert der Schalter nichts: Seine Zeile steht im Bild einfach da.
	assert.deepEqual(nachher.verbindungen[1].zeile, vorher.verbindungen[0].zeile);
	assert.deepEqual(beste, {id: ic, knopf: 'Die nehme ich'});
	assert.equal(arten(gewaehlt.zeilen), 'start weiche zug umstieg zug ziel');
	assert.deepEqual(gewaehlt.zeilen.filter((z) => z.weiche).map((z) => [z.weiche.nach, z.weiche.text]), [[1, 'Ab hier anders als gebucht'], [0, 'Ab hier wieder wie gebucht']]);
	assert.match(sprecher, /IC 2263 um 14:05, dann RE 4, an 16:24: nicht erlaubt, erst wenn die Zugbindung aufgehoben ist\./);
	assert.match(sprecher, /Die nehme ich: IC 2263 um 14:05, dann RE 4, an 16:24\.$/);
});

test('Rückfrage: Der IC kommt knapp in Ulm an, die App fragt nach dem RE 4 (echte Knopftexte)', () => {
	const {vorher, beiFrage, nachher, frage, knoepfe, antwort} = szene('rueckfrage');
	assert.equal(vorher.satz, 'In Ulm Hbf zügig zum RE 4. 2 min zum Umsteigen.');
	assert.deepEqual([vorher, beiFrage, nachher].map((a) => stand(a.zeilen)), [
		['2 min', 'gefährdet', 'rot'], ['2 min', 'offen', null], ['2 min', 'geschafft', 'haken'],
	]);
	assert.deepEqual([vorher, beiFrage, nachher].map((a) => umstieg(a.zeilen).bild.notiz), [null, 'Rückfrage oben', 'laut deiner Antwort']);
	assert.equal(beiFrage.satz, frage.text);
	assert.equal(frage.text, 'Sitzt du im RE 4?');
	assert.equal(frage.kontext, 'RE 4 ist um 15:10 abgefahren, der Umstieg war unsicher. Mit deiner Antwort rechnet die App weiter.');
	assert.deepEqual(knoepfe, {ja: 'Ja, drin', nein: 'Nein, noch in Ulm Hbf', anders: 'Ich bin woanders'});
	assert.equal(antwort, 'Du sitzt im RE 4.');
	assert.equal(nachher.ankunft.zeit, '16:24');
	// Der IC läuft erst (mit +9, an 15:08), dann ist er vorbei; nach der Antwort sitzt man im RE 4.
	const zuege = (a) => a.zeilen.filter((z) => z.art === 'zug').map((z) => [z.p.zug, z.vergangen, z.hier != null]);
	assert.deepEqual(zuege(vorher), [['IC 2263', false, true], ['RE 4', false, false]]);
	assert.deepEqual([umstieg(vorher.zeilen).an.zeit, vorher.zeilen.find((z) => z.art === 'zug').p.verspAn], ['15:08', 9]);
	assert.deepEqual(zuege(beiFrage), [['IC 2263', true, false], ['RE 4', false, false]]);
	assert.deepEqual(zuege(nachher), [['IC 2263', true, false], ['RE 4', false, true]]);
});

test('Rückblick: Ab Stuttgart anders gefahren, ab Ulm wieder wie gebucht, 60 min früher', () => {
	const {satz, zeilen, zaehler, sprecher} = szene('rueckblick');
	assert.equal(arten(zeilen), 'start wechsel zug umstieg zug ziel');
	assert.deepEqual([zeilen[1].ueberschrift, zeilen[1].ort, zeilen[3].ort, zeilen[3].weiche.nach], ['Ab', 'Stuttgart Hbf', 'Ulm Hbf', 0]);
	assert.deepEqual([zeilen[1].gebucht.text, zeilen[1].genommen.text], ['ICE 105 14:02', 'IC 2263 14:05']);
	assert.equal(zeilen.at(-1).zeit, '16:24');
	assert.equal(satz, 'Ab Stuttgart Hbf bist du mit dem IC 2263 gefahren, 60 min früher als mit der gebuchten Fahrt');
	// Die Differenz zählt in Bildern hoch; das letzte Bild ist der Satz der App.
	assert.deepEqual(zaehler, {vor: 'Durch das Umplanen ', zahlen: ['10', '20', '30', '40', '50', '60'], nach: ' min früher'});
	assert.equal(sprecher, `${satz}.`);
});

test('Für den Browser: ohne Zeilen und Verbindungen, die zeichnet der Server', () => {
	const schlank = ohneZeilen(alle);
	assert.doesNotMatch(JSON.stringify(schlank), /"(zeilen|verbindungen)"/);
	assert.deepEqual(schlank.map((s) => [s.id, s.titel, s.untertitel, s.sprecher]), alle.map((s) => [s.id, s.titel, s.untertitel, s.sprecher]));
	assert.deepEqual(schlank[2].stufen.map((s) => s.versp), [3, 9, 17]);
	assert.equal(alle[0].zeilen.length, 5, 'die Szenen selbst behalten sie');
});

test('Im Browser lädt die Erklärung weder Deutung noch Lage noch Datenbank', () => {
	const gesehen = new Map(), offen = [new URL('../app/so-gehts/abspieler.js', import.meta.url)];
	while (offen.length) {
		const datei = offen.pop();
		if (gesehen.has(datei.pathname)) continue;
		const text = readFileSync(datei, 'utf8');
		gesehen.set(datei.pathname, text);
		for (const m of text.matchAll(/(?:from|import)\s+['"](\.[^'"]+)['"]/g)) offen.push(new URL(m[1], datei));
	}
	const dateien = [...gesehen.keys()];
	assert.ok(dateien.some((d) => d.endsWith('/so-gehts/szenen.js')), 'die Szenen sind dabei');
	for (const name of ['deutung', 'lage', 'quellen', 'speicher']) assert.deepEqual(dateien.filter((d) => d.endsWith(`/lib/${name}.js`)), [], name);
});

test('Modul importiert weder speicher, zugang, quellen noch next/*', () => {
	for (const datei of ['beispiel.js', 'szenen.js', 'texte.js']) {
		const quelltext = readFileSync(new URL(`../lib/erklaerung/${datei}`, import.meta.url), 'utf8');
		const importe = [...quelltext.matchAll(/(?:import|export)\s[^;]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2]);
		assert.ok(importe.length || datei === 'texte.js', datei);
		for (const pfad of importe) {
			assert.doesNotMatch(pfad, /(^|\/)(speicher|zugang|quellen)\.js$|^next(\/|$)/, `${datei}: ${pfad}`);
		}
		assert.doesNotMatch(quelltext, /\bfetch\s*\(/, datei);
	}
});

test('Untertitel und Texte wörtlich', () => {
	const t = ERKLAERUNG_TEXTE;
	assert.deepEqual(Object.values(t.szenen).map((s) => s.untertitel), [
		'Einmal den Kurzbefehl einrichten – dann jede Verbindung aus dem DB Navigator teilen.',
		'Ein Blick genügt: ein klarer Satz, was zu tun ist.',
		'Ehrlich, mit Trend – und woher die Angabe stammt.',
		'Was du mit deinem Ticket fahren darfst.',
		'Die App fragt nach, wenn die Daten nicht reichen.',
		'Hinterher siehst du, ob sich das Umplanen gelohnt hat.',
	]);
	assert.equal(t.seite, 'So funktioniert’s');
	assert.deepEqual(t.abschluss, {
		kurzbefehl: {text: 'Kurzbefehl einrichten', href: '/kurzbefehl'},
		reisen: {text: 'Zu den Reisen', href: '/reisen'},
		nochmal: {text: 'Nochmal ansehen'},
	});
	assert.equal(t.steuerung.schliessen, 'Schließen');
	assert.equal(t.steuerung.pause, 'Pause');
	assert.equal(t.steuerung.schritt(3), 'Schritt 3 von 6');
	// Der Schalter steht in der App im JSX: Die Erklärung muss dieselben Worte zeigen.
	const app = (pfad) => readFileSync(new URL(`../app/${pfad}`, import.meta.url), 'utf8');
	assert.ok(app('schalter.js').includes(`<strong>${t.schalter.titel}</strong>`));
	// Weitere Worte der Reiseseite, die dort im JSX stehen.
	const seite = app('reise/[id]/page.js');
	// Das Ticket nimmt Name und Stand wie die Reiseseite aus ticketAnsicht, nicht aus einem eigenen Wort.
	assert.ok(seite.includes('{zusammen(ansicht.stand)}') && app('so-gehts/szenen.js').includes('{t.stand}'));
	for (const wort of Object.values(t.bild.tendenz)) assert.ok(seite.includes(`'${wort}'`), wort);
	// Mehr Worte braucht die Erklärung nicht: Alles andere sagen die Bausteine der Seiten.
	assert.deepEqual(Object.keys(t.bild), ['neueReise', 'tendenz']);
});

// Ablauf des Abspielers: reiner Reducer, die Zeit kommt mit jedem Ereignis.
const spiel = (zustand, ...ereignisse) => ereignisse.reduce(ablauf, zustand);
// Gestartet wie im Abspieler nach dem Einhängen: ohne „Bewegung reduzieren“ läuft die Uhr ab jetzt.
const gestartet = (jetzt = 1000, ruhig = false) => ablauf(anfang(), {typ: 'ruhig', ruhig, jetzt});

test('Ablauf: sechs Szenendauern zwischen 6 und 9 s', () => {
	assert.equal(DAUER_MS.length, 6);
	for (const d of DAUER_MS) assert.ok(d >= 6000 && d <= 9000, d);
});

test('Ablauf: vor dem Start steht die Uhr, danach springt sie nach DAUER_MS zur nächsten Szene', () => {
	const a = anfang();
	assert.deepEqual(a, {szene: 0, laeuft: true, pausiert: false, versteckt: false, endbild: false, seit: null, vergangen: 0});
	// Ohne gestartete Uhr bewegt ein tick nichts, auch nach langer Zeit.
	assert.equal(ablauf(a, {typ: 'tick', jetzt: 99999}), a);
	const z = gestartet(1000);
	assert.equal(z.seit, 1000);
	// Kurz vor Ablauf: derselbe Zustand (kein neues Rendern).
	assert.equal(ablauf(z, {typ: 'tick', jetzt: 1000 + DAUER_MS[0] - 1}), z);
	const n = ablauf(z, {typ: 'tick', jetzt: 1000 + DAUER_MS[0]});
	assert.equal(n.szene, 1);
	assert.equal(n.vergangen, 0);
	assert.equal(n.seit, 1000 + DAUER_MS[0]);
	// dauer im Ereignis gilt vor DAUER_MS.
	assert.equal(ablauf(z, {typ: 'tick', jetzt: 1500, dauer: 500}).szene, 1);
});

test('Ablauf: zurück in Szene 0 bleibt dort und beginnt sie neu', () => {
	const z = gestartet(0);
	const n = ablauf(z, {typ: 'zurueck', jetzt: 4000});
	assert.equal(n.szene, 0);
	assert.equal(n.vergangen, 0);
	assert.equal(n.seit, 4000);
	assert.equal(fortschritt(n, 4000)[0], 0);
	// Aus Szene 2 zurück: Szene 1 von vorn.
	const m = spiel(z, {typ: 'weiter', jetzt: 1}, {typ: 'weiter', jetzt: 2}, {typ: 'zurueck', jetzt: 3000});
	assert.equal(m.szene, 1);
	assert.equal(m.seit, 3000);
	assert.equal(m.vergangen, 0);
});

test('Ablauf: Pause hält die vergangene Zeit an, fort setzt sie fort', () => {
	const z = gestartet(0);
	const p = ablauf(z, {typ: 'pause', jetzt: 2000});
	assert.equal(p.pausiert, true);
	assert.equal(p.vergangen, 2000);
	assert.equal(p.seit, null);
	// Während der Pause läuft nichts weiter.
	assert.equal(ablauf(p, {typ: 'tick', jetzt: 60000}), p);
	assert.deepEqual(fortschritt(p, 60000).slice(0, 2), [2000 / DAUER_MS[0], 0]);
	// Ein zweites pause ändert nichts an der Zeit.
	assert.equal(ablauf(p, {typ: 'pause', jetzt: 9000}).vergangen, 2000);
	const f = ablauf(p, {typ: 'fort', jetzt: 10000});
	assert.equal(f.pausiert, false);
	assert.equal(f.seit, 10000);
	assert.equal(f.vergangen, 2000);
	// Weiter erst, wenn die Szene insgesamt DAUER_MS gelaufen ist.
	assert.equal(ablauf(f, {typ: 'tick', jetzt: 10000 + DAUER_MS[0] - 2001}).szene, 0);
	assert.equal(ablauf(f, {typ: 'tick', jetzt: 10000 + DAUER_MS[0] - 2000}).szene, 1);
	// fort ohne Pause setzt die Uhr nicht zurück.
	const g = ablauf(z, {typ: 'fort', jetzt: 3000});
	assert.equal(g.vergangen + (5000 - g.seit), 5000);
});

test('Ablauf: versteckt pausiert, sichtbar setzt nur fort, wenn nicht vom Nutzer pausiert', () => {
	const z = gestartet(0);
	const v = ablauf(z, {typ: 'versteckt', jetzt: 1000});
	assert.equal(v.seit, null);
	assert.equal(v.vergangen, 1000);
	assert.equal(v.pausiert, false);
	assert.equal(ablauf(v, {typ: 'tick', jetzt: 60000}), v);
	const s = ablauf(v, {typ: 'sichtbar', jetzt: 50000});
	assert.equal(s.seit, 50000);
	assert.equal(s.vergangen, 1000);
	// Vom Nutzer pausiert, dann Hintergrund und zurück: bleibt pausiert.
	const p = spiel(z, {typ: 'pause', jetzt: 1000}, {typ: 'versteckt', jetzt: 2000}, {typ: 'sichtbar', jetzt: 3000});
	assert.equal(p.pausiert, true);
	assert.equal(p.seit, null);
	assert.equal(p.vergangen, 1000);
	// Im Hintergrund losgelassen (fort): Die Uhr läuft erst wieder, wenn die Seite sichtbar ist.
	const h = spiel(z, {typ: 'pause', jetzt: 1000}, {typ: 'versteckt', jetzt: 2000}, {typ: 'fort', jetzt: 3000});
	assert.equal(h.pausiert, false);
	assert.equal(h.seit, null);
	assert.equal(ablauf(h, {typ: 'sichtbar', jetzt: 4000}).seit, 4000);
});

test('Ablauf: nach Szene 5 die Abschlusskarte (6), dort kein Autoplay; neu beginnt bei Szene 0', () => {
	let z = gestartet(0);
	let t = 0;
	for (let i = 0; i < 6; i++) {
		t += DAUER_MS[i];
		z = ablauf(z, {typ: 'tick', jetzt: t});
	}
	assert.equal(z.szene, 6);
	assert.equal(z.seit, null);
	assert.equal(ablauf(z, {typ: 'tick', jetzt: t + 60000}), z);
	assert.equal(ablauf(z, {typ: 'weiter', jetzt: t + 1}).szene, 6);
	assert.deepEqual(fortschritt(z, t + 60000), [1, 1, 1, 1, 1, 1]);
	// Zurück von der Abschlusskarte: Szene 5 läuft von vorn.
	const r = ablauf(z, {typ: 'zurueck', jetzt: t + 5});
	assert.equal(r.szene, 5);
	assert.equal(r.seit, t + 5);
	const n = ablauf(spiel(z, {typ: 'pause', jetzt: t + 1}), {typ: 'neu', jetzt: t + 10});
	assert.deepEqual(n, {szene: 0, laeuft: true, pausiert: false, versteckt: false, endbild: false, seit: t + 10, vergangen: 0});
});

test('Ablauf: fortschritt – vergangene Szenen voll, kommende leer, die laufende anteilig', () => {
	const z = spiel(gestartet(0), {typ: 'weiter', jetzt: 0}, {typ: 'weiter', jetzt: 0}, {typ: 'weiter', jetzt: 0});
	assert.equal(z.szene, 3);
	const halb = DAUER_MS[3] / 2;
	assert.deepEqual(fortschritt(z, halb), [1, 1, 1, 0.5, 0, 0]);
	// Ohne Zeitangabe (Rendern auf dem Server): nur die schon vergangene Zeit.
	assert.deepEqual(fortschritt(z), [1, 1, 1, 0, 0, 0]);
	// Nie über 1, auch wenn der tick auf sich warten lässt.
	assert.equal(fortschritt(z, DAUER_MS[3] * 3)[3], 1);
});

test('Ablauf: schnelles Doppel-weiter springt genau zwei Szenen', () => {
	const z = gestartet(0);
	const n = spiel(z, {typ: 'weiter', jetzt: 100}, {typ: 'weiter', jetzt: 110});
	assert.equal(n.szene, 2);
	assert.equal(n.seit, 110);
	assert.equal(n.vergangen, 0);
	// Ein tick direkt danach springt nicht noch einmal.
	assert.equal(ablauf(n, {typ: 'tick', jetzt: 120}).szene, 2);
	assert.deepEqual(fortschritt(n, 110), [1, 1, 0, 0, 0, 0]);
});

test('Ablauf: Bewegung reduzieren – kein automatisches Weiterlaufen, jede Szene ganz gezeigt, Tippen geht weiter', () => {
	const z = gestartet(0, true);
	assert.equal(z.laeuft, false);
	assert.equal(z.seit, null);
	assert.equal(ablauf(z, {typ: 'tick', jetzt: 60000}), z);
	assert.deepEqual(fortschritt(z, 60000), [1, 0, 0, 0, 0, 0]);
	const n = ablauf(z, {typ: 'weiter', jetzt: 1});
	assert.equal(n.szene, 1);
	assert.equal(n.seit, null);
	assert.equal(ablauf(n, {typ: 'tick', jetzt: 60000}), n);
	// sichtbar, fort und neu starten keine Uhr.
	assert.equal(spiel(n, {typ: 'versteckt', jetzt: 2}, {typ: 'sichtbar', jetzt: 3}, {typ: 'fort', jetzt: 4}).seit, null);
	assert.equal(ablauf(n, {typ: 'neu', jetzt: 5}).seit, null);
	// Wird die Einstellung während der Erklärung abgeschaltet, läuft die Szene von vorn.
	const w = ablauf(n, {typ: 'ruhig', ruhig: false, jetzt: 7000});
	assert.equal(w.szene, 1);
	assert.equal(w.seit, 7000);
	assert.equal(w.vergangen, 0);
});

test('Zurück-Pfad: nur interne Pfade, sonst die Startseite', () => {
	for (const gut of ['/', '/zugang', '/zugang?neu=1', '/reise/abc#x']) assert.equal(zurueckPfad(gut), gut);
	// Punkt-Segmente werden aufgelöst wie im Browser: Was dabei intern bleibt, gilt in aufgelöster Form.
	assert.equal(zurueckPfad('/reise/../zugang?neu=1'), '/zugang?neu=1');
	for (const boese of [undefined, null, '', 'zugang', '//boese.example', '/\\boese.example', 'http://boese.example', 'https://boese.example/',
		'javascript:alert(1)', ' /zugang', '/zu\ngang', ['/zugang', '/'], 5, '/..//boese.example/x', '/%2e%2e//boese.example/x', '/./..//boese.example']) {
		assert.equal(zurueckPfad(boese), '/', String(boese));
	}
});

test('Abspieler-Modul ablauf.js ist rein: keine Importe aus speicher, zugang, quellen, next oder react', () => {
	const quelltext = readFileSync(new URL('../lib/erklaerung/ablauf.js', import.meta.url), 'utf8');
	assert.doesNotMatch(quelltext, /\bimport\b/);
});

test('Ablauf: in der Pause betretene Szene zeigt ihr Endbild; geht es weiter, bleibt es noch ENDBILD_HALTEN_MS stehen', () => {
	const z = gestartet(0);
	assert.equal(z.endbild, false);
	const p = spiel(z, {typ: 'pause', jetzt: 1000}, {typ: 'weiter', jetzt: 2000});
	assert.equal(p.szene, 1);
	assert.equal(p.endbild, true);
	assert.equal(p.seit, null);
	// Auch zurück in der Pause; Halten über einer Szene (pause ohne Wechsel) zeigt kein Endbild.
	assert.equal(ablauf(p, {typ: 'zurueck', jetzt: 2500}).endbild, true);
	assert.equal(ablauf(z, {typ: 'pause', jetzt: 1000}).endbild, false);
	// Der Balken zeigt schon in der Pause, wo das Endbild steht: Beim Fortsetzen springt er nicht.
	assert.equal(fortschritt(p, 2500)[1], (DAUER_MS[1] - ENDBILD_HALTEN_MS) / DAUER_MS[1]);
	// Weiter geht es mit dem Endbild, nicht mit einer leeren Szene von vorn: Die Uhr steht so, dass noch
	// ENDBILD_HALTEN_MS bleiben, dann kommt die nächste Szene (ohne Endbild, sie läuft).
	const f = ablauf(p, {typ: 'fort', jetzt: 3000});
	assert.equal(f.pausiert, false);
	assert.equal(f.endbild, true);
	assert.equal(f.seit, 3000);
	assert.equal(f.vergangen, DAUER_MS[1] - ENDBILD_HALTEN_MS);
	assert.ok(ENDBILD_HALTEN_MS >= 2000, 'mindestens 2 s lesbar');
	assert.equal(fortschritt(f, 3000)[1], (DAUER_MS[1] - ENDBILD_HALTEN_MS) / DAUER_MS[1]);
	assert.equal(ablauf(f, {typ: 'tick', jetzt: 3000 + ENDBILD_HALTEN_MS - 1}), f);
	const n = ablauf(f, {typ: 'tick', jetzt: 3000 + ENDBILD_HALTEN_MS});
	assert.equal(n.szene, 2);
	assert.equal(n.endbild, false);
	assert.equal(n.vergangen, 0);
	// Nochmal anhalten und fortsetzen: Die Zeit läuft nicht zurück, das Endbild bleibt.
	const g = spiel(f, {typ: 'pause', jetzt: 4000}, {typ: 'fort', jetzt: 9000});
	assert.equal(g.endbild, true);
	assert.equal(g.vergangen, DAUER_MS[1] - ENDBILD_HALTEN_MS + 1000);
	// Eigene Dauer im Ereignis (wie tick): Von ihr bleiben ENDBILD_HALTEN_MS.
	assert.equal(ablauf(p, {typ: 'fort', jetzt: 3000, dauer: 7000}).vergangen, 7000 - ENDBILD_HALTEN_MS);
	// Ohne Pause gewechselt: kein Endbild; neu beginnt immer ohne.
	assert.equal(ablauf(z, {typ: 'weiter', jetzt: 10}).endbild, false);
	assert.equal(ablauf(p, {typ: 'neu', jetzt: 4000}).endbild, false);
});

test('Ansage: Schritt mit Titel der Szene, eigene Ansage auf der Abschlusskarte', () => {
	assert.equal(ERKLAERUNG_TEXTE.steuerung.ansage(3, 'Verspätung'), 'Schritt 3 von 6: Verspätung');
	assert.equal(ERKLAERUNG_TEXTE.steuerung.ende, 'Ende der Erklärung');
});
