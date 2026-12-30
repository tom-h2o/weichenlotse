// Die sechs Szenen der Erklärung „So funktioniert’s“: Jede zeigt, was die App bei der Beispielreise (beispiel.js)
// wirklich sagt. Gerechnet wird wie in einer Runde (lib/runde.js), nur mit festen Daten statt Abrufen: Tafeln der Bahn
// einarbeiten, Lage berechnen, Rückfragen merken, die gebuchte Fahrt mitführen. Heraus kommen fertige Anzeigewerte
// (Texte, Uhrzeiten, Stufen, Farben); die Seite rendert sie, ohne die Logik der App noch einmal aufzurufen.
import {berechne, bahnEinarbeiten, planLage, uebernehmen, gebuchtLage, nachAusstieg} from '../lage.js';
import {
	kopf, kopfKurz, empfehlung, ticketAnsicht, ticketZustand, alternativeZeilen, umstiegZeile, frageAnsicht, antwortZeile,
	standZeile, ankunftsKarte, ankunftZeilen, planAnzeige, nachErlaubnis, QUELLEN, WOANDERS_KNOPF,
	GEBUCHT_TITEL, GEBUCHT_WORTE,
} from '../deutung.js';
import {strecke, streckeGeplant, verbindung} from '../strecke.js';
import {rueckblick as gefahren} from '../gefahren.js';
import {fragenMerken, antwortFolge} from '../rueckfrage.js';
import {gebuchtFortfuehren, suchPunkt, weiterWaehlen, weiterFortfuehren, vergleich} from '../gebucht.js';
import {meldungen} from '../melden.js';
import {uhr} from '../zeit.js';
import {
	beispielReise, ZEITEN, ICE_VERSP, IC_VERSP_ULM, STUTTGART, ULM, AB_STUTTGART, AB_ULM,
	laufIce, laufRe4, laufRe4Spaeter, laufIc, tafeln,
} from './beispiel.js';
import {ERKLAERUNG_TEXTE, SPRECHER} from './texte.js';

// Die festen Suchergebnisse je Ort.
const VERBINDUNGEN = {[STUTTGART.id]: AB_STUTTGART, [ULM.id]: AB_ULM};

// Eine Runde wie in runde.js: Zugläufe mit den Tafeln der Bahn (versp je Abschnitt: {ab, an} in Minuten), die Ankunft
// laut Bahn je Zug, Suchen ab den Orten, die planLage nennt, dann berechne.
function runde(reise, {zuglaeufe, versp, jetzt, verlauf = []}) {
	const {abfahrten, ankuenfte} = tafeln(reise.abschnitte, versp);
	const laeufe = bahnEinarbeiten(reise.abschnitte, zuglaeufe, {abfahrten, ankuenfte});
	const zeit = new Date(jetzt).toISOString();
	const suchen = planLage(reise, laeufe, jetzt).orte
		.filter((o) => VERBINDUNGEN[o.halt.id])
		.map((o) => ({halt: o.halt, zeit, verbindungen: VERBINDUNGEN[o.halt.id]}));
	return berechne({reise, laeufe, suchen, bahn: ankuenfte, verlauf, jetzt});
}
const verlaufVon = (lagen) => lagen.map((lage) => ({zeit: lage.zeit, lage}));

// Eine Lage, wie die Reiseseite sie zeigt: der Satz (steht eine Rückfrage an, die Frage), die Ankunft, der Stand rechts
// oben und die Strecke. ursprung: die gebuchten Züge.
function ansichtVon(lage, ursprung) {
	const jetzt = new Date(lage.zeit).getTime();
	return {
		satz: lage.frage ? frageAnsicht(lage.frage).text : empfehlung(lage).text,
		ankunft: ankunftZeilen(lage), stand: standZeile(lage.zeit, jetzt).text,
		zeilen: strecke(lage, {ursprung, jetzt}),
	};
}

// Die Reiseseite einer Lage, so weit die Szenen sie zeigen. Was die Seite entscheidet (Rechnung über der großen Zeit,
// Tendenz, „pünktlich“ je Zug, „unterwegs“ und angekommen), steht hier schon fertig, wie app/reise/[id]/page.js es zeigt.
function seite(lage) {
	const e = empfehlung(lage);
	const karte = ankunftsKarte(lage);
	const anzeige = planAnzeige(lage);
	return {
		kopf: kopf(lage),
		pille: kopfKurz(lage),
		empfehlung: e.text,
		zusatz: e.zusatz,
		ampel: lage.ankunft.ampel,
		ankunft: {geplant: uhr(lage.ankunft.plan), erwartet: uhr(lage.ankunft.erwartet), versatzMin: lage.ankunft.abweichungMin},
		planZeile: karte.planZeile,
		tendenz: karte.tendenz,
		zuege: lage.plan.map((p, i) => ({
			zug: p.zug, von: p.von.name, nach: p.nach.name,
			planAb: uhr(p.planAb), ab: uhr(p.ab), planAn: uhr(p.planAn), an: uhr(p.an),
			quelleAb: QUELLEN[p.quelleAb], quelleAn: QUELLEN[p.quelleAn], status: p.status,
			// Wie Zug in der Reiseseite: „unterwegs“ neben dem Namen, angekommene Züge leise.
			unterwegs: anzeige.abschnitte[i].imPlan && p.status === 'läuft', fertig: p.status === 'fertig',
			...abweichung(p),
		})),
		umstiege: lage.plan.slice(0, -1).map((p, i) => p.umstieg ? umstiegZeile(lage, i) : null),
		ticket: ticketVon(lage),
	};
}
// Die Abweichung je Zug wie Zug in der Reiseseite: vor der Abfahrt an der Abfahrt, sonst an der Ankunft; ohne Echtzeit
// keine (die Seite sagt dann „ohne Echtzeit“), die Quelle nur, solange der Zug nicht angekommen ist.
function abweichung(p) {
	const bekannt = Boolean(p.echtzeit || p.status === 'fertig' || p.ausfall);
	return {
		abweichung: bekannt ? (p.status === 'kommt' ? p.verspAb : p.verspAn) ?? null : null,
		quelle: bekannt && p.status !== 'fertig' && !p.ausfall ? QUELLEN[p.quelle] ?? null : null,
	};
}
// Die Tendenz in der Sprache der App: nur wächst oder schrumpft, sonst nichts.
const tendenzVon = (r) => r === 'wächst' || r === 'schrumpft' ? r : null;
// an: Stellung des Handschalters (Bahn hat Zugbindung aufgehoben).
const ticketVon = (lage) => {
	const a = ticketAnsicht(lage);
	return {zustand: ticketZustand(lage.ticket), zeile: a.zeile, voll: a.voll, grund: lage.ticket.grund, an: Boolean(lage.ticket.handschalter)};
};

// Eine Alternative als Karte. beste: oben in der Liste der App und erlaubt. ausstieg: wo man in sie umsteigt; nicht
// erlaubte nennen es in der Reiseseite selbst, erlaubte stehen unter der Überschrift ihrer Gruppe mit demselben Text
// (das Bild zeigt keine Überschriften, also nennt jede Karte ihn). weg: die Abfahrten wie in der Karte der Reiseseite,
// jede mit ihrer Quelle.
function karte(o, lage, i) {
	const z = alternativeZeilen(o, lage);
	return {
		id: o.id, zuege: o.abschnitte.map((a) => a.zug).join(', '), ab: `${o.ausstieg.name} ${uhr(o.abschnitte[0].ab)}`,
		erlaubt: o.erlaubt, beste: i === 0 && o.erlaubt, stufe: o.stufe,
		pillen: z.pillen, grund: z.grund, knopf: z.knopf, an: z.an, versatzMin: z.versatzMin, details: z.details, eigen: z.eigen,
		ausstieg: z.ausstieg ?? ERKLAERUNG_TEXTE.bild.aussteigen(o.ausstieg.name),
		weg: o.abschnitte.map((a) => ({zug: a.zug, ab: uhr(a.ab), planAb: uhr(a.planAb), quelle: QUELLEN[a.quelle?.ab ?? (a.quelleAb === 'bahn' ? 'db' : null)] ?? null})),
	};
}
const karten = (lage) => lage.alternativen.map((o, i) => karte(o, lage, i));
// Die Reihenfolge der Liste wie in der Reiseseite: erlaubte nach Ausstieg gruppiert, darunter die nicht erlaubten.
function reihe(lage) {
	const {erlaubt, gesperrt} = nachErlaubnis(lage.alternativen);
	return [...nachAusstieg(erlaubt).flatMap((g) => g.optionen), ...gesperrt].map((o) => o.id);
}
// verbindungen: dieselbe Reihenfolge, je Eintrag das, was die Zeile Verbindung (app/strecke.js) braucht.
const liste = (lage) => {
	const ids = reihe(lage);
	return {
		ticket: ticketVon(lage), alternativen: karten(lage), reihe: ids,
		verbindungen: ids.map((id) => verbindung(lage.alternativen.find((o) => o.id === id), lage)),
	};
};

// Führt die gebuchte Fahrt eine Runde weiter, wie gebuchtMitfuehren in runde.js: mit dem Weiterkommen ab der
// Bruchstelle, gesucht in den festen Verbindungen ab dort.
function gebuchtMitfuehren(vorher, {reise, lage, antworten, jetzt}) {
	const e = gebuchtFortfuehren(vorher, {reise, lage, antworten, jetzt});
	if (e.weiter) return {...e, weiter: weiterFortfuehren(e.weiter, [laufRe4Spaeter()], jetzt)};
	const punkt = suchPunkt(e);
	if (!punkt || e.suchen > 0) return e;
	const weiter = weiterWaehlen(VERBINDUNGEN[punkt.halt.id] ?? [], punkt, reise.zielHalt);
	return weiter ? {...e, suchen: e.suchen + 1, weiter: weiterFortfuehren(weiter, null, jetzt)} : {...e, suchen: e.suchen + 1, ohneSuche: true};
}

// Die Differenz im Satz der App („Durch das Umplanen 60 min früher“) zählt in ZAEHL_BILDER Schritten hoch: der Satz um
// die Zahl, und die Bilder bis zu ihr (stil.css rechnet mit genau so vielen). null: Der Satz hat keine Zahl.
export const ZAEHL_BILDER = 6;
function zaehler(satz) {
	const m = satz?.match(/^(\D*)(\d+)(\D*)$/);
	if (!m) return null;
	const ziel = Number(m[2]);
	return {vor: m[1], zahlen: Array.from({length: ZAEHL_BILDER}, (_, i) => String(Math.round(ziel * (i + 1) / ZAEHL_BILDER))), nach: m[3]};
}

// Einmal durch JSON: Die Seite bekommt nur Daten, ohne Funktionen und ohne undefined.
export const szenen = () => JSON.parse(JSON.stringify(gerechnet()));

function gerechnet() {
	const T = ERKLAERUNG_TEXTE.szenen;
	const {reise} = beispielReise();
	const ohneVersp = [{ab: 0, an: 0}, {ab: 0, an: 0}];
	const iceVersp = (d) => [{ab: d, an: d}, {ab: 0, an: 0}];

	// 2 Unterwegs: noch in Stuttgart, alles pünktlich.
	const lageUnterwegs = runde(reise, {zuglaeufe: [laufIce(0), laufRe4()], versp: ohneVersp, jetzt: ZEITEN.unterwegs});

	// 3 Verspätung: Runde für Runde wächst die Verspätung des ICE laut Bahn.
	const lagen = [lageUnterwegs];
	let gemeldet = meldungen(lageUnterwegs).gemeldet, push = null;
	for (const {jetzt, versp} of ZEITEN.verspaetung) {
		const lage = runde(reise, {zuglaeufe: [laufIce(versp), laufRe4()], versp: iceVersp(versp), jetzt, verlauf: verlaufVon(lagen)});
		const m = meldungen(lage, gemeldet);
		gemeldet = m.gemeldet;
		push = m.neu.find((x) => x.schluessel.startsWith('nicht_erreichbar:')) ?? push;
		lagen.push(lage);
	}
	// Je Runde, was das Bild zeigt; „Stand“ wie auf der Ankunftskarte der Reiseseite.
	const stufe = (lage) => {
		const u = lage.plan[0].umstieg;
		return {
			zeit: uhr(lage.zeit), stand: standZeile(lage.zeit, new Date(lage.zeit).getTime()).text,
			zug: lage.plan[0].zug, versp: lage.zugVersp, puffer: u.pufferMin, stufe: u.stufe, ampel: u.ampel,
			kopf: kopf(lage), quelle: QUELLEN[lage.plan[0].quelleAn], tendenz: tendenzVon(lage.zugTendenz), umstieg: umstiegZeile(lage, 0), seite: seite(lage),
			ansicht: ansichtVon(lage, reise.planUrsprung),
		};
	};
	const verspaetung = {
		// start: der Stand von „Unterwegs“, mit dem das Bild beginnt; stufen: die Runden, in denen die Verspätung wächst.
		start: stufe(lagen[0]),
		stufen: lagen.slice(1).map(stufe),
		kurve: lagen.map((l) => ({zeit: uhr(l.zeit), versp: l.zugVersp, quelle: QUELLEN[l.plan[0].quelleAn]})),
		push: {titel: push.titel, text: push.text},
	};

	// 4 Alternativen und Zugbindung: dieselbe Runde, vor und nach dem Schalter; dann „Die nehme ich“ auf den IC.
	const lageVorher = lagen.at(-1);
	const mitSchalter = {...reise, zustand: {handschalter: true}};
	const lageNachher = runde(mitSchalter, {
		zuglaeufe: [laufIce(ICE_VERSP), laufRe4()], versp: iceVersp(ICE_VERSP), jetzt: ZEITEN.alternativen, verlauf: verlaufVon(lagen.slice(0, -1)),
	});
	const ic = lageNachher.alternativen[0];
	const gewaehltReise = {...mitSchalter, abschnitte: uebernehmen(mitSchalter, lageNachher, ic)};
	// Neben der gewählten läuft die gebuchte Fahrt weiter (ICE +17, RE 4 weg).
	const ursprung = gewaehltReise.planUrsprung;
	const laeufeGebucht = bahnEinarbeiten(ursprung, [laufIce(ICE_VERSP), laufRe4()], tafeln(ursprung, iceVersp(ICE_VERSP)));
	const icRunde = (jetzt, icVersp, zustand = gewaehltReise.zustand) => {
		const lage = runde({...gewaehltReise, zustand}, {
			zuglaeufe: [laufIc(icVersp), laufRe4()], versp: [{ab: 0, an: icVersp}, {ab: 0, an: 0}], jetzt,
		});
		return {...lage, gebucht: gebuchtLage(gewaehltReise, laeufeGebucht, lage.plan, jetzt)};
	};
	const imIc = (lage) => ansichtVon(lage, ursprung);
	const lageGewaehlt = icRunde(ZEITEN.alternativen, 0);
	const alternativen = {
		vorher: liste(lageVorher),
		nachher: liste(lageNachher),
		schalter: ERKLAERUNG_TEXTE.schalter,
		gewaehlt: {zeilen: imIc(lageGewaehlt).zeilen},
	};
	alternativen.beste = alternativen.nachher.alternativen.find((k) => k.beste);

	// 5 Rückfrage: Der IC kommt mit +9 in Ulm an, der Umstieg ist gefährdet. Nach der Abfahrt des RE 4 fragt die App.
	const lageImIc = icRunde(ZEITEN.imIc, IC_VERSP_ULM);
	let fragen = fragenMerken({}, lageGewaehlt, ZEITEN.alternativen);
	fragen = fragenMerken(fragen, lageImIc, ZEITEN.imIc);
	const lageFrage = icRunde(ZEITEN.rueckfrage, IC_VERSP_ULM, {...gewaehltReise.zustand, fragen});
	const ansicht = frageAnsicht(lageFrage.frage);
	const folge = antwortFolge(fragen, lageFrage.frage.schluessel, 'ja', lageFrage);
	const antworten = {[lageFrage.frage.schluessel]: folge.speichern};
	const zustandAntwort = {...gewaehltReise.zustand, fragen, antworten};
	const lageAntwort = icRunde(ZEITEN.rueckfrage, IC_VERSP_ULM, zustandAntwort);
	const rueckfrage = {
		vorher: {...seite(lageImIc), ansicht: imIc(lageImIc)},
		beiFrage: {...seite(lageFrage), ansicht: imIc(lageFrage)},
		frage: {text: lageFrage.frage.text, kontext: ansicht.kontext},
		knoepfe: {ja: ansicht.ja, nein: ansicht.nein, anders: WOANDERS_KNOPF},
		antwort: antwortZeile(zustandAntwort, lageAntwort).text,
		nachher: {...seite(lageAntwort), ansicht: imIc(lageAntwort)},
	};

	// 6 Rückblick: Die Runden führen die gebuchte Fahrt mit, bis auch ihr Weiterkommen angekommen ist.
	let eintrag = null, lageEnde = null;
	const runden = [
		{jetzt: ZEITEN.alternativen, icVersp: 0, zustand: gewaehltReise.zustand},
		{jetzt: ZEITEN.imIc, icVersp: IC_VERSP_ULM, zustand: gewaehltReise.zustand},
		...[ZEITEN.rueckfrage, ...ZEITEN.rueckblick].map((jetzt) => ({jetzt, icVersp: IC_VERSP_ULM, zustand: zustandAntwort})),
	];
	for (const {jetzt, icVersp, zustand} of runden) {
		lageEnde = icRunde(jetzt, icVersp, zustand);
		eintrag = gebuchtMitfuehren(eintrag, {reise: gewaehltReise, lage: lageEnde, antworten: zustand.antworten ?? {}, jetzt});
	}
	const ankunft = lageEnde.plan.at(-1).an;
	const reiseEnde = {...gewaehltReise, status: 'beendet', zustand: {...zustandAntwort, ankunft, gebuchtFahrt: eintrag}};
	const v = vergleich(eintrag, ankunft, false);
	const {satz, zeilen, gebucht} = gefahren({reise: reiseEnde, letzteLage: lageEnde});
	const rueckblick = {
		satz, zeilen, gebucht,
		vergleich: {gebucht: uhr(v.gebucht), tatsaechlich: uhr(v.tatsaechlich), diffMin: v.diffMin},
		worte: {titel: GEBUCHT_TITEL, ...GEBUCHT_WORTE},
	};
	rueckblick.zaehler = zaehler(rueckblick.gebucht.ergebnis.zeilen.find((z) => z.differenzMin != null)?.text);

	const anlegen = {
		navigator: ERKLAERUNG_TEXTE.navigator,
		zeilen: streckeGeplant(reise.abschnitte),
		zuege: lageUnterwegs.plan.map((p) => ({zug: p.zug, von: p.von.name, ab: uhr(p.planAb), nach: p.nach.name, an: uhr(p.planAn)})),
		umstiege: lageUnterwegs.plan.slice(0, -1).map((p, i) => umstiegZeile(lageUnterwegs, i)),
	};
	const u = lageUnterwegs.plan[0].umstieg;
	const unterwegs = {seite: seite(lageUnterwegs), ansicht: ansichtVon(lageUnterwegs, reise.planUrsprung), ampel: u.ampel, puffer: u.pufferMin, stufe: u.stufe};

	const daten = {anlegen, unterwegs, verspaetung, alternativen, rueckfrage, rueckblick};
	return Object.entries(daten).map(([id, d]) => ({id, titel: T[id].titel, untertitel: T[id].untertitel, sprecher: SPRECHER[id](d), ...d}));
}
