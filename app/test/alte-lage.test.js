// Gespeicherte Lagen von vor dem Umbau (Stand 194c597, mit der damaligen Rechnung aus den Fixtures erzeugt):
// ohne Stufe, ohne Weiterfahrt, ohne inGefahr und weitere, Zugbindung „eigene“. Alles, was Reiseseite, Push
// und Rückblick daraus deuten, muss gehen und darf nichts Falsches behaupten. Das JSX selbst prüft nur der Build.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nachAusstieg} from '../lib/lage.js';
import {rueckblick} from '../lib/gefahren.js';
import {startseite} from '../lib/start.js';
import {strecke} from '../lib/strecke.js';
import {uhr} from '../lib/zeit.js';
import {kopf, ankunftsKarte, zugbindungZeilen, ticketAnsicht, empfehlung, stufeVon, ticketZustand, ohneBeantworteteFrage, anzeigeWechsel, versatz, handlung, planAnzeige, alternativenLeer, alternativeZeilen, frageAnsicht, antwortZeile, nachErlaubnis, quelleAmHalt, zwischenhalteText,
	spuren, umstiegBild, weiterStelle, ankunftZeilen, laufwegText, zugVorbei, sonstZeile, sonstZiel, stelleLeer, auswege, verbindungZeile, alternativenRest} from '../lib/deutung.js';
import {z} from './fixtures.js';

const alte = JSON.parse(readFileSync(new URL('./alte-lagen.json', import.meta.url), 'utf8'));

test('alte Lagen haben die alte Form', () => {
	for (const l of Object.values(alte)) {
		assert.equal(l.ankunft.weiter, undefined);
		assert.equal(l.inGefahr, undefined);
		assert.equal(l.weitere, undefined);
		assert.equal(l.plan[0].umstieg.stufe, undefined);
	}
	assert.equal(alte.gefaehrdet.ticket.zustand, 'eigene');
});

test('alte Lagen: was die Reiseseite daraus deutet', () => {
	for (const [name, roh] of Object.entries(alte)) {
		const l = ohneBeantworteteFrage(roh, {});
		const k = kopf(l), karte = ankunftsKarte(l), rat = empfehlung(l), bindung = zugbindungZeilen(l), h = handlung(l), ansicht = ticketAnsicht(l);
		const plan = planAnzeige(l);
		assert.equal(ansicht.zielErreicht, false, name);
		assert.equal(typeof ansicht.offen, 'boolean', name);
		assert.doesNotMatch([ansicht.name, ansicht.stand, ansicht.zeile].filter(Boolean).join(' '), /undefined|NaN/, name);
		assert.ok(ansicht.name, name);
		assert.equal(typeof karte.geplantZeigen, 'boolean', name);
		assert.equal(typeof karte.puenktlich, 'boolean', name);
		assert.ok(karte.fallsErreicht === null || typeof karte.fallsErreicht === 'string', name);
		assert.doesNotMatch(karte.fallsErreicht ?? '', /Invalid/, name);
		const letzter = l.plan.at(-1);
		const antwort = antwortZeile({fragen: {k: {art: 'umstieg', zug: letzter.zug}}, antworten: {k: 'ja'}}, l);
		const texte = [k.text, karte.unter, karte.planB, karte.fallsFrei, karte.fallsErreicht, rat.text, rat.zusatz, bindung?.erklaerung, bindung?.deine.label, bindung?.deine.wert, bindung?.bahn.label, bindung?.bahn.wert, ansicht.zeile, h?.text, antwort?.text, plan.vorschlag, alternativenLeer(l), ...plan.abschnitte.map((a) => a.vermerk)].filter(Boolean).join(' ');
		assert.doesNotMatch(texte, /undefined|NaN|geplatzt/, name);
		// Gleis, Umstieg und Ausweg.
		const bild = umstiegBild(l, 0), stelle = weiterStelle(l), wege = auswege(l), rest = alternativenRest(l), an = ankunftZeilen(l);
		assert.deepEqual(spuren(l.plan, undefined), l.plan.map(() => 0), name);
		assert.equal(stelle?.weiter ?? null, null, `${name}: Die Weiterfahrt kennt eine alte Lage nicht`);
		assert.equal(typeof bild.eigen, 'boolean', name);
		assert.equal(sonstZeile(l), null, name);
		assert.equal(sonstZiel(l), null, name);
		assert.ok(an.zeit && an.ort, name);
		const neueTexte = [bild.minuten, bild.wort, bild.notiz, bild.sprich, stelle?.ort, stelle?.grund, plan.danach?.titel, plan.danach?.vermerk, ...plan.danach?.zuege ?? [],
			an.davor, an.zeit, an.ort, an.neben, ...l.plan.flatMap((p) => [laufwegText(p, null), zugVorbei(p)]), stelleLeer(l), wege?.titel, rest?.titel, rest?.leer,
			...[...wege?.optionen ?? [], ...rest?.alternativen ?? []].flatMap((o) => Object.values(verbindungZeile(o, l)).map((x) => x?.text ?? x))].filter((x) => x != null).join(' ');
		assert.doesNotMatch(neueTexte, /undefined|NaN|geplatzt|Invalid/, name);
		for (const zeile of strecke(l, {ursprung: undefined, jetzt: Date.parse(l.zeit)})) {
			const {p, abschnitte, ausweg, ...eigen} = zeile;
			assert.doesNotMatch(JSON.stringify(eigen), /undefined|NaN|geplatzt|Invalid/, `${name}: ${zeile.art}`);
		}
		// Die Startseite, mit einer Reise, die von der Lage nur den Plan kennt.
		const reise = {id: name, status: 'bereit', start: l.plan[0].von.name, ziel: letzter.nach.name, abfahrt: l.plan[0].planAb, ankunft: letzter.planAn, abschnitte: l.plan, zustand: null};
		const daheim = startseite([reise], {[name]: {zeit: l.zeit, lage: roh}}, Date.parse(l.zeit));
		assert.equal(daheim.laufend.length, 1, name);
		assert.doesNotMatch(JSON.stringify(daheim), /undefined|NaN|geplatzt|Invalid/, name);
		// Der Rückblick, ohne und mit Ankunft.
		for (const ankunft of [null, letzter.an ?? letzter.planAn]) {
			const r = rueckblick({reise: {...reise, status: 'beendet', zustand: {ankunft}}, protokoll: [], letzteLage: roh});
			assert.equal(r.zeilen.length > 0, Boolean(ankunft), name);
			assert.ok(r.satz, name);
			const eigene = r.zeilen.map(({p, ...eigen}) => eigen);
			assert.doesNotMatch(JSON.stringify([r.satz, r.ankunft, r.gebuchtWort, eigene]), /undefined|NaN|geplatzt|Invalid/, name);
		}
		// Zwischenhalte: alte Halte kennen weder Quelle noch Richtung.
		for (const p of l.plan) {
			const halte = p.halte ?? [];
			for (const x of halte) assert.ok(quelleAmHalt(x, p) === null || typeof quelleAmHalt(x, p) === 'string', name);
			if (halte.length > 2) assert.doesNotMatch(zwischenhalteText(halte.length - 2, p.richtung), /undefined|NaN|geplatzt/, name);
		}
		// Die Liste: auch ohne weitere und mit Optionen, die nur eine Ampel haben.
		for (const g of [...nachAusstieg(l.alternativen), ...nachAusstieg(l.weitere ?? [])]) {
			for (const o of g.optionen) {
				assert.ok(['sicher', 'knapp', 'gefaehrdet', 'nicht_erreichbar'].includes(stufeVon(o)), name);
				const zeilen = alternativeZeilen(o, l);
				assert.match(versatz(zeilen.versatzMin), /^[+−±]/);
				const neu = [zeilen.grund, zeilen.knopf.text, zeilen.ausstieg].filter(Boolean).join(' ');
				assert.doesNotMatch(`${zeilen.an} ${zeilen.details} ${zeilen.eigen} ${neu}`, /undefined|NaN|geplatzt/, name);
			}
		}
		for (const liste of [l.alternativen, l.weitere ?? []]) {
			const {erlaubt, gesperrt} = nachErlaubnis(liste);
			assert.equal(erlaubt.length + gesperrt.length, liste.length, name);
		}
		assert.ok(['gilt', 'pruefen', 'aufgehoben', 'flex'].includes(ticketZustand(l.ticket)), name);
		// Text der Liste, wenn sie leer ist: alte Lagen kennen nur geplatzt.
		assert.equal(typeof (l.inGefahr ?? l.ankunft.geplatzt), 'boolean');
	}
});

test('alte Lagen: Kopfwort und Empfehlung im Einzelnen', () => {
	assert.equal(kopf(alte.ruhig).text, 'Anschluss sicher');
	assert.equal(empfehlung(alte.ruhig).text, 'Bis Bahnhof C sitzen bleiben, dann RE 2.');
	// Damals riss der Plan schon bei 3 min Puffer; heute heißt das gefährdet.
	assert.equal(kopf(alte.gefaehrdet).text, 'Anschluss in Bahnhof C gefährdet');
	assert.equal(ankunftsKarte(alte.gefaehrdet).rechts.art, 'fruehestens');
	assert.equal(ticketZustand(alte.gefaehrdet.ticket), 'pruefen');
	// Verpasst, die Weiterfahrt nur als Ankunft bekannt: keine falsche „Noch keine Weiterfahrt“.
	assert.equal(kopf(alte.verpasst).text, 'Anschluss in Bahnhof C verpasst');
	assert.equal(empfehlung(alte.verpasst).text, `RE 2 ist weg. Die Weiterfahrt steht unten, frühestens an ${uhr(z(210))}.`);
	// Ohne die Weiterfahrt als Feld weiß die Seite nicht, welchen Zug der Knopf nehmen sollte.
	assert.equal(handlung(alte.verpasst), null);
});

test('alte Lagen: Rückblick-Tabelle', () => {
	const runden = Object.values(alte).map((l, i) => ({...l, zeit: z(30 + i), zug: l.plan[l.aktuell].zug}));
	const zeilen = anzeigeWechsel(runden);
	assert.equal(zeilen.length, runden.length);
	for (const x of zeilen) assert.ok(x.ticket === null || ['gilt', 'pruefen', 'aufgehoben', 'flex'].includes(x.ticket));
});

test('alte Lagen: Rückfrage ohne Abfahrt', () => {
	const f = frageAnsicht({art: 'umstieg', zug: 'RE 2', text: 'Sitzt du im RE 2?'});
	assert.doesNotMatch(Object.values(f).join(' '), /undefined|NaN|geplatzt/);
});
