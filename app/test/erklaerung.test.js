import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {szenen} from '../lib/erklaerung/szenen.js';
import {beispielReise} from '../lib/erklaerung/beispiel.js';
import {ERKLAERUNG_TEXTE} from '../lib/erklaerung/texte.js';
import {ablauf, anfang, fortschritt, DAUER_MS, ENDBILD_HALTEN_MS, zurueckPfad} from '../lib/erklaerung/ablauf.js';
import {GEBUCHT_TITEL, GEBUCHT_WORTE, verbindungZeile} from '../lib/deutung.js';
import {zustand} from './zustaende.js';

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

test('Anlegen: ICE 105, Umstieg 12 min, RE 4', () => {
	const s = szene('anlegen');
	assert.deepEqual(s.zuege, [
		{zug: 'ICE 105', von: 'Stuttgart Hbf', ab: '14:02', nach: 'Ulm Hbf', an: '14:58'},
		{zug: 'RE 4', von: 'Ulm Hbf', ab: '15:10', nach: 'Friedrichshafen Stadt', an: '16:24'},
	]);
	assert.deepEqual(s.umstiege.map(({text, wort, farbe}) => ({text, wort, farbe})), [{text: '12 min', wort: 'sicher', farbe: 'sicher'}]);
	assert.deepEqual(s.navigator, ERKLAERUNG_TEXTE.navigator);
});

test('Unterwegs: Puffer 12, Stufe sicher, kopf/empfehlung wie die App', () => {
	const s = szene('unterwegs');
	assert.equal(s.puffer, 12);
	assert.equal(s.stufe, 'sicher');
	assert.equal(s.ampel, 'sicher');
	assert.deepEqual(s.seite.kopf, {text: 'Anschluss sicher', farbe: 'sicher'});
	assert.equal(s.seite.empfehlung, 'Um 14:02 in ICE 105 einsteigen.');
	assert.equal(s.seite.ankunft.erwartet, '16:24');
	assert.equal(s.seite.ticket.zeile, 'Zugbindung gilt');
	// Rechnung, Tendenz und „pünktlich“ je Zug entscheidet deutung.js wie auf der Reiseseite, nicht das Bild.
	assert.deepEqual(s.seite.planZeile, {geplant: null, abweichung: {text: 'pünktlich', art: 'puenktlich'}});
	assert.equal(s.seite.tendenz, null);
	assert.deepEqual(s.seite.zuege.map((z) => [z.abweichung, z.quelle]), [[0, 'Bahn'], [0, 'Bahn']]);
});

test('Verspätung: +3/+9/+17 → Puffer 9/3/−5, Stufen knapp/gefaehrdet/nicht_erreichbar', () => {
	const s = szene('verspaetung');
	assert.deepEqual(s.stufen.map(({versp, puffer, stufe, ampel}) => ({versp, puffer, stufe, ampel})), [
		{versp: 3, puffer: 9, stufe: 'knapp', ampel: 'knapp'},
		{versp: 9, puffer: 3, stufe: 'gefaehrdet', ampel: 'unwahrscheinlich'},
		{versp: 17, puffer: -5, stufe: 'nicht_erreichbar', ampel: 'unwahrscheinlich'},
	]);
	// Die Zeiten stammen aus der Prognose der Bahn: keine „eigene Rechnung“.
	assert.deepEqual(s.stufen.map((x) => x.kopf.text), [
		'Anschluss in Ulm Hbf knapp', 'Anschluss in Ulm Hbf gefährdet', 'Anschluss in Ulm Hbf voraussichtlich nicht erreichbar',
	]);
	assert.deepEqual(s.stufen.map((x) => x.quelle), ['Bahn', 'Bahn', 'Bahn']);
	assert.deepEqual(s.stufen.map((x) => x.tendenz), ['wächst', 'wächst', 'wächst']);
	// Die Tendenz in der Sprache der App (wächst/schrumpft), und das Bild hat für jede einen Text.
	assert.equal(s.start.tendenz, null);
	assert.deepEqual(Object.keys(ERKLAERUNG_TEXTE.bild.tendenz), ['wächst', 'schrumpft']);
	// Keine Puffer-Linie in der Kurve: Die echte Haltkurve kennt keine.
	assert.equal(ERKLAERUNG_TEXTE.bild.puffer, undefined);
	assert.deepEqual(s.stufen.map((x) => x.umstieg.text), ['9 min', '3 min', '−5 min']);
	assert.deepEqual(s.kurve.map((p) => [p.zeit, p.versp]), [['13:25', 0], ['13:35', 3], ['13:45', 9], ['13:55', 17]]);
	// Das Bild beginnt beim Stand von „Unterwegs“: dieselbe Runde, gleiche Form wie die Stufen.
	const {start} = s;
	assert.deepEqual({versp: start.versp, puffer: start.puffer, stufe: start.stufe, ampel: start.ampel}, {versp: 0, puffer: 12, stufe: 'sicher', ampel: 'sicher'});
	assert.deepEqual(start.umstieg, szene('unterwegs').seite.umstiege[0]);
	assert.deepEqual(start.seite, szene('unterwegs').seite);
	assert.deepEqual([start, ...s.stufen].map((x) => x.stand), ['Stand 13:25', 'Stand 13:35', 'Stand 13:45', 'Stand 13:55']);
	assert.deepEqual([start, ...s.stufen].map((x) => x.seite.pille.wort),
		['Anschluss sicher', 'Anschluss knapp', 'Anschluss gefährdet', 'Anschluss voraussichtlich nicht erreichbar']);
	// Die Push-Meldung, wie lib/melden.js sie bei „voraussichtlich nicht erreichbar“ schickt.
	assert.deepEqual(s.push, {
		titel: 'Anschluss in Ulm Hbf voraussichtlich nicht erreichbar',
		text: 'In Ulm Hbf zum RE 4 gehen. Ist er weg: RE 4 um 16:10.',
	});
});

test('Ticket: bei nicht erreichbarem Anschluss „womöglich aufgehoben … prüfen“, nach dem Schalter „von Hand eingetragen: laut Bahn aufgehoben“', () => {
	const {vorher, nachher} = szene('alternativen');
	assert.equal(vorher.ticket.zustand, 'pruefen');
	assert.equal(vorher.ticket.zeile, 'Zugbindung womöglich aufgehoben');
	assert.equal(vorher.ticket.grund, 'Anschluss in Ulm Hbf voraussichtlich nicht erreichbar. Zugbindung womöglich aufgehoben. Im DB Navigator nachsehen und unten bestätigen, wenn sie dort aufgehoben ist.');
	assert.equal(nachher.ticket.zustand, 'aufgehoben');
	assert.equal(nachher.ticket.zeile, 'Zugbindung aufgehoben');
	assert.equal(nachher.ticket.grund, 'von Hand eingetragen: laut Bahn aufgehoben');
});

test('Alternativen: IC ab Stuttgart vorher gesperrt, nach dem Schalter erlaubt und beste Wahl (erreicht RE 4 15:10); Regionalzug immer erlaubt', () => {
	const {vorher, nachher, beste} = szene('alternativen');
	const karte = (liste, zug) => liste.find((k) => k.zuege.startsWith(zug));
	const icVorher = karte(vorher.alternativen, 'IC 2263');
	assert.equal(icVorher.erlaubt, false);
	assert.equal(icVorher.grund, 'Mit diesem Ticket nicht erlaubt: erst wenn die Zugbindung aufgehoben ist');
	assert.equal(icVorher.knopf.text, 'Trotzdem nehmen (Ticket gilt nicht)');
	const icNachher = nachher.alternativen[0];
	assert.equal(icNachher.zuege, 'IC 2263, RE 4');
	assert.equal(icNachher.erlaubt, true);
	assert.equal(icNachher.beste, true);
	assert.equal(icNachher.ab, 'Stuttgart Hbf 14:05');
	assert.equal(icNachher.an, 'an Friedrichshafen Stadt 16:24');
	assert.equal(icNachher.versatzMin, 0);
	assert.deepEqual(icNachher.pillen, [{text: 'sicher', farbe: 'sicher'}]);
	assert.equal(icNachher.knopf.text, 'Die nehme ich');
	assert.deepEqual(beste, icNachher);
	for (const liste of [vorher.alternativen, nachher.alternativen]) {
		const re = karte(liste, 'RE 4');
		assert.equal(re.erlaubt, true);
		assert.equal(re.ab, 'Ulm Hbf 16:10');
		assert.equal(re.an, 'an Friedrichshafen Stadt 17:24');
		assert.equal(re.beste, false);
	}
	assert.equal(vorher.alternativen.filter((k) => k.beste).length, 0);
	assert.deepEqual(szene('alternativen').schalter, ERKLAERUNG_TEXTE.schalter);
});

test('Rückfrage: Der IC kommt knapp in Ulm an, die App fragt nach dem RE 4 (echte Knopftexte)', () => {
	const s = szene('rueckfrage');
	assert.deepEqual(s.vorher.kopf, {text: 'Anschluss in Ulm Hbf gefährdet', farbe: 'unwahrscheinlich'});
	assert.equal(s.vorher.umstiege[0].text, '2 min');
	assert.equal(s.frage.text, 'Sitzt du im RE 4?');
	assert.equal(s.frage.kontext, 'RE 4 ist um 15:10 abgefahren, der Umstieg war unsicher. Mit deiner Antwort rechnet die App weiter.');
	assert.deepEqual(s.knoepfe, {ja: 'Ja, drin', nein: 'Nein, noch in Ulm Hbf', anders: 'Ich bin woanders'});
	assert.equal(s.antwort, 'Du sitzt im RE 4.');
	assert.deepEqual(s.nachher.umstiege.map(({wort, notiz}) => ({wort, notiz})), [{wort: 'geschafft', notiz: 'laut deiner Antwort'}]);
	assert.equal(s.nachher.ankunft.erwartet, '16:24');
});

test('Rückblick: gebuchte Fahrt bricht in Ulm, weiter RE 4 16:10→17:24, tatsächlich 16:24, Vergleich wie errechnet (−60)', () => {
	const s = szene('rueckblick');
	const g = s.gebucht;
	assert.deepEqual(g.zuege.map(({zug, geplant, tatsaechlich, bruch}) => ({zug, geplant, tatsaechlich, bruch})), [
		{zug: 'ICE 105', geplant: '14:02 – 14:58', tatsaechlich: '14:19 – 15:15', bruch: null},
		{zug: 'RE 4', geplant: '15:10 – 16:24', tatsaechlich: '15:10 – 16:24', bruch: 'Anschluss verpasst'},
	]);
	assert.equal(g.zuege[0].gewechselt, 'hier bist du gewechselt: IC 2263 ab Stuttgart Hbf');
	assert.equal(g.zuege[0].umstieg.text, 'Umstieg Ulm Hbf: 12 min geplant · −5 min tatsächlich');
	assert.deepEqual(g.weiter.zeilen.map((z) => z.text), ['RE 4 Ulm Hbf 16:10 – Friedrichshafen Stadt 17:24']);
	assert.deepEqual(g.ergebnis.zeilen.map((z) => z.text), [
		'Mit der gebuchten Fahrt: 17:24 (+60 min)', 'Tatsächlich angekommen: 16:24 (±0 min)', 'Durch das Umplanen 60 min früher',
	]);
	assert.deepEqual(s.vergleich, {gebucht: '17:24', tatsaechlich: '16:24', diffMin: -60});
	assert.equal('tatsaechlich' in s, false);
});

test('Alternativen: Reihenfolge wie die Liste der Reiseseite, Ausstieg und Weg je Karte, Schalter vorher aus und nachher an', () => {
	const {vorher, nachher} = szene('alternativen');
	const ic = 'beispiel-ic2263+beispiel-re4-1510@Stuttgart Hbf', re = 'beispiel-re4-1610@Ulm Hbf';
	// Erlaubte nach Ausstieg, darunter die nicht erlaubten (nachErlaubnis, nachAusstieg): Der IC rückt nach oben.
	assert.deepEqual(vorher.reihe, [re, ic]);
	assert.deepEqual(nachher.reihe, [ic, re]);
	const karte = (liste, id) => liste.find((k) => k.id === id);
	// Nicht erlaubte nennen ihren Ausstieg in der Reiseseite selbst (alternativeZeilen), erlaubte stehen unter einer
	// Überschrift mit demselben Text; das Bild zeigt ihn an jeder Karte.
	assert.equal(karte(vorher.alternativen, ic).ausstieg, 'Aussteigen in Stuttgart Hbf');
	assert.equal(karte(nachher.alternativen, ic).ausstieg, 'Aussteigen in Stuttgart Hbf');
	assert.equal(karte(nachher.alternativen, re).ausstieg, 'Aussteigen in Ulm Hbf');
	assert.deepEqual(karte(nachher.alternativen, ic).weg, [
		{zug: 'IC 2263', ab: '14:05', planAb: '14:05', quelle: 'Transitous'}, {zug: 'RE 4', ab: '15:10', planAb: '15:10', quelle: 'Transitous'},
	]);
	assert.deepEqual(karte(vorher.alternativen, re).weg, [{zug: 'RE 4', ab: '16:10', planAb: '16:10', quelle: 'Transitous'}]);
	assert.equal(vorher.ticket.an, false);
	assert.equal(nachher.ticket.an, true);
});

test('Rückfrage: unterwegs und angekommen je Zug wie im aktuellen Plan der Reiseseite', () => {
	const s = szene('rueckfrage');
	assert.deepEqual(s.vorher.zuege.map((z) => [z.zug, z.unterwegs, z.fertig]), [['IC 2263', true, false], ['RE 4', false, false]]);
	// Wenn die App fragt, ist der IC angekommen und der RE 4 unterwegs; die Antwort ändert nur den Umstieg.
	for (const stand of [s.beiFrage, s.nachher]) {
		assert.deepEqual(stand.zuege.map((z) => [z.zug, z.unterwegs, z.fertig]), [['IC 2263', false, true], ['RE 4', true, false]]);
	}
	assert.deepEqual(s.nachher.zuege, s.beiFrage.zuege);
	assert.deepEqual(s.beiFrage.umstiege[0], {text: '2 min', wort: 'offen', farbe: 'unbekannt', notiz: 'Rückfrage oben'});
	assert.equal(s.beiFrage.empfehlung, s.frage.text);
	// Der IC kommt mit +9 an: 15:08 statt 14:59.
	assert.deepEqual([s.vorher.zuege[0].planAn, s.vorher.zuege[0].an, s.vorher.zuege[0].abweichung], ['14:59', '15:08', 9]);
	assert.equal(s.vorher.empfehlung, 'In Ulm Hbf zügig zum RE 4. 2 min zum Umsteigen.');
	assert.deepEqual(s.vorher.umstiege[0], {text: '2 min', wort: 'gefährdet', farbe: 'unwahrscheinlich', notiz: null});
	assert.deepEqual(s.nachher.umstiege[0], {text: '2 min', wort: 'geschafft', farbe: 'unbekannt', notiz: 'laut deiner Antwort'});
});

test('Rückblick: Worte der gebuchten Fahrt und die hochzählende Differenz aus dem Satz der App', () => {
	const s = szene('rueckblick');
	assert.deepEqual(s.worte, {titel: GEBUCHT_TITEL, ...GEBUCHT_WORTE});
	const satz = s.gebucht.ergebnis.zeilen.find((z) => z.differenzMin != null).text;
	assert.deepEqual(s.zaehler, {vor: 'Durch das Umplanen ', zahlen: ['10', '20', '30', '40', '50', '60'], nach: ' min früher'});
	// Das letzte Bild des Zählers ist genau der Satz der App.
	assert.equal(`${s.zaehler.vor}${s.zaehler.zahlen.at(-1)}${s.zaehler.nach}`, satz);
	assert.equal(s.zaehler.zahlen.at(-1), String(-s.vergleich.diffMin));
});

test('Strecken der Szenen: dieselben Zeilen wie auf den Seiten', () => {
	const arten = (z) => z.map((x) => x.art).join(' ');
	assert.equal(arten(szene('anlegen').zeilen), 'start zug umstieg zug ziel');
	assert.deepEqual([szene('verspaetung').start, ...szene('verspaetung').stufen].map((x) => x.ansicht.zeilen.find((z) => z.art === 'umstieg').bild.zeichen), ['gruen', 'gelb', 'rot', 'kreuz']);
	assert.equal(arten(szene('alternativen').gewaehlt.zeilen), 'start weiche zug umstieg zug ziel');
	assert.deepEqual(szene('alternativen').gewaehlt.zeilen.filter((z) => z.weiche).map((z) => z.weiche.nach), [1, 0]);
	const r = szene('rueckblick');
	assert.equal(arten(r.zeilen), 'start wechsel zug umstieg zug ziel');
	assert.deepEqual([r.zeilen[1].ueberschrift, r.zeilen[1].ort, r.zeilen[3].ort, r.zeilen[3].weiche.nach], ['Ab', 'Stuttgart Hbf', 'Ulm Hbf', 0]);
	assert.equal(r.satz, 'Ab Stuttgart Hbf bist du mit dem IC 2263 gefahren, 60 min früher als mit der gebuchten Fahrt');
});

test('Ansichten der Szenen: Satz, Ankunft und Stand wie auf der Reiseseite', () => {
	assert.deepEqual(szene('unterwegs').ansicht, szene('verspaetung').start.ansicht);
	const {satz, ankunft, stand} = szene('unterwegs').ansicht;
	assert.deepEqual({satz, ankunft, stand}, {
		satz: 'Um 14:02 in ICE 105 einsteigen.', stand: 'Stand 13:25',
		ankunft: {davor: null, zeit: '16:24', ort: 'Friedrichshafen Stadt', neben: 'pünktlich'},
	});
	assert.deepEqual(szene('verspaetung').stufen.map((s) => s.ansicht.stand), ['Stand 13:35', 'Stand 13:45', 'Stand 13:55']);
	const r = szene('rueckfrage');
	assert.equal(r.beiFrage.ansicht.satz, 'Sitzt du im RE 4?');
	const umstieg = r.nachher.ansicht.zeilen.find((z) => z.art === 'umstieg');
	assert.deepEqual([umstieg.bild.wort, umstieg.bild.zeichen], ['geschafft', 'haken']);
});

test('Alternativen als Verbindungen: Reihenfolge der Liste, der IC erst gesperrt, dann oben', () => {
	const {vorher, nachher} = szene('alternativen');
	const kurz = (l) => l.verbindungen.map(({o, zeile}) => [o.abschnitte[0].zug, o.erlaubt, zeile.zeichen]);
	assert.deepEqual(vorher.verbindungen.map(({o}) => o.id), vorher.reihe);
	assert.deepEqual(nachher.verbindungen.map(({o}) => o.id), nachher.reihe);
	assert.deepEqual(kurz(vorher).map(([zug, erlaubt]) => [zug, erlaubt]), [['RE 4', true], ['IC 2263', false]]);
	assert.equal(kurz(vorher)[1][2], null);
	assert.deepEqual(kurz(nachher)[0], ['IC 2263', true, 'gruen']);
	assert.equal(nachher.verbindungen[0].einzelheiten.knopf.text, 'Die nehme ich');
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
		reisen: {text: 'Zu den Reisen', href: '/'},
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
	assert.equal(t.bild.aussteigen('Ulm Hbf'), 'Aussteigen in Ulm Hbf');
	assert.ok(seite.includes('<span>Aussteigen in {g.ausstieg.name}</span>'));
	assert.ok(seite.includes(`<span>${t.bild.fernzuegeFrei}</span>`));
	// „dann“ kommt aus lib/deutung.js. „unterwegs“ sagt auf der Reiseseite der Punkt auf dem Gleis: Das Wort steht nur
	// noch in der Erklärung, bis sie dieselbe Strecke zeigt.
	const zwei = zustand('ausfall_start').lage;
	assert.equal(verbindungZeile(zwei.alternativen.find((o) => o.abschnitte.length === 2), zwei).dann, `${t.bild.dann.replace(', ', '')}ICE 1`);
	assert.equal(t.bild.unterwegs, 'unterwegs');
	assert.ok(!seite.includes('unterwegs</span>'));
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
