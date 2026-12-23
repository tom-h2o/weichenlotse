import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {szenen} from '../lib/erklaerung/szenen.js';
import {beispielReise} from '../lib/erklaerung/beispiel.js';
import {ERKLAERUNG_TEXTE} from '../lib/erklaerung/texte.js';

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
	assert.deepEqual(s.stufen.map((x) => x.umstieg.text), ['9 min', '3 min', '−5 min']);
	assert.deepEqual(s.kurve.map((p) => [p.zeit, p.versp]), [['13:25', 0], ['13:35', 3], ['13:45', 9], ['13:55', 17]]);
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
	const {vorher, nachher, beste, gewaehlt} = szene('alternativen');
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
	// „Die nehme ich“: Der Plan folgt dem IC.
	assert.deepEqual(gewaehlt.zuege.map((z) => `${z.zug} ${z.ab}–${z.an}`), ['IC 2263 14:05–14:59', 'RE 4 15:10–16:24']);
	assert.deepEqual(gewaehlt.kopf, {text: 'Anschluss sicher', farbe: 'sicher'});
	assert.equal(gewaehlt.empfehlung, 'Um 14:05 in IC 2263 einsteigen.');
	assert.equal(gewaehlt.ankunft.erwartet, '16:24');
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
	assert.deepEqual(g.weiter.zeilen.map((z) => z.text), ['RE 4 Ulm Hbf 16:10 → Friedrichshafen Stadt 17:24']);
	assert.deepEqual(g.ergebnis.zeilen.map((z) => z.text), [
		'Mit der gebuchten Fahrt: 17:24 (+60 min)', 'Tatsächlich angekommen: 16:24 (±0 min)', 'Durch das Umplanen 60 min früher',
	]);
	assert.deepEqual(s.tatsaechlich.zuege.map((z) => `${z.zug} ${z.von} ${z.ab} → ${z.nach} ${z.an}`),
		['IC 2263 Stuttgart Hbf 14:05 → Ulm Hbf 15:08', 'RE 4 Ulm Hbf 15:10 → Friedrichshafen Stadt 16:24']);
	assert.equal(s.tatsaechlich.ankunft, '16:24');
	assert.deepEqual(s.vergleich, {gebucht: '17:24', tatsaechlich: '16:24', diffMin: -60, text: '60 min früher'});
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
	assert.equal(t.frueher(60), '60 min früher');
	// Der Schalter steht in der App im JSX: Die Erklärung muss dieselben Worte zeigen.
	const app = (pfad) => readFileSync(new URL(`../app/${pfad}`, import.meta.url), 'utf8');
	assert.ok(app('schalter.js').includes(`<strong>${t.schalter.titel}</strong>`));
	assert.ok(app('reise/[id]/page.js').includes(`bitte="${t.schalter.bitte}"`));
});
