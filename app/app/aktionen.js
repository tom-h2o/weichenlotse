'use server';
// Alles, was die Bildschirme auslösen. Jede Aktion prüft zuerst den Zugang.
import {redirect, RedirectType} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {verlangt, verlangtAdmin, anmelden, abmelden, andereAbmelden, einloesen, kurzbefehlCode, personName} from '../lib/zugang.js';
import {
	reiseLaden, reiseAendern, reiseLoeschen, letzteLagen, vermerken, antwortSetzen, antwortLoeschen, handschalterSetzen,
	aboAnlegen, aboLoeschen, passkeyLoeschen, deutschlandticketSetzen,
	einstellungSchreiben, einstellungLoeschen, einladungLoeschen, ersteErklaerung,
} from '../lib/speicher.js';
import {einladen, NAME_VERGEBEN} from '../lib/einladung.js';
import * as passkey from '../lib/passkey.js';
import * as push from '../lib/push.js';
import {anlegen, ticketZuordnen, gebuchteZuege} from '../lib/anlegen.js';
import {uebernehmen, sichtbareLage, BEOBACHTUNG_VORLAUF_MS} from '../lib/lage.js';
import {pruefeLink} from '../lib/kurzbefehl.js';
import {runde, datenVon, weiterverfolgen} from '../lib/runde.js';
import {fuerDichBeendet} from '../lib/gebucht.js';
import {antwortFolge, optionInLage, aenderbar, antwortFenster, zugFinden, zugEingabe, eingabeIstGefragterZug, lageNachRunde} from '../lib/rueckfrage.js';
import {
	zurueckAnbieten, seitAm, fahrtAmHalt, fahrtHinweis, korrekturPlan, fahrtenSuchen, weiterMitFahrt, erlaubtFuer,
	neuerAbschnitt, korrekturAntwort, bahnhofSuche, verbindungKennung, haltEingabe, korrekturZeit, mitFrist, woandersAdresse, optionHalt,
	zurueckAdresse,
} from '../lib/woanders.js';
import {quelleFuer, live} from '../lib/woanders-quelle.js';
import {verbindungAusSuche, zielAusFormular, pruefeVerbindung, schonAbgefahren, anhaengen, entfernen, darf, ersetzen, ohneEnde, ohneLetzteMeile} from '../lib/anhaengen.js';

export async function anmeldenAktion(formular) {
	redirect(await anmelden(formular.get('code')) ? '/' : '/anmelden?fehler=1');
}

export async function abmeldenAktion() {
	await abmelden();
	redirect('/anmelden');
}

export async function andereAbmeldenAktion() {
	await andereAbmelden(await verlangt());
	revalidatePath('/zugang');
}

export async function anlegenAktion(formular) {
	const person = await verlangt();
	let id;
	try {
		id = await anlegen(person, String(formular.get('text') || ''));
	} catch (e) {
		redirect(`/neu?fehler=${encodeURIComponent(String(e?.message || e).slice(0, 300))}`);
	}
	redirect(`/reise/${id}/ticket`);
}

export async function ticketAktion(id, formular) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	const aufTicket = formular.getAll('zug').map(Number);
	await reiseAendern(id, {daten: ticketZuordnen(reise, aufTicket, formular.get('art')), status: 'bereit'});
	await vermerken(id, 'ticket-zugeordnet', {aufTicket, art: formular.get('art')});
	redirect(`/reise/${id}`);
}

// Nach einer Änderung: eine Runde mit der Reise, wie sie jetzt gespeichert ist. Eine Runde mit der Fassung von davor
// würde sich selbst verwerfen. Fällt eine Quelle aus, rechnet die nächste Runde.
const neuRechnen = async (id) => runde(await reiseLaden(id)).catch(() => null);

// Handschalter: laut Bahn ist die Zugbindung aufgehoben, etwa nach einer Durchsage.
export async function handschalterAktion(id, an) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	await handschalterSetzen(id, an);
	await vermerken(id, 'handschalter', {an});
	await neuRechnen(id);
	revalidatePath(`/reise/${id}`);
}

// Der gemeinsame Teil von "Die nehme ich" und "Ja" auf die Weiterfahrt-Rückfrage:
// Die Option ersetzt den Rest des Plans, die Runde rechnet neu.
async function option_uebernehmen(id, reise, lage, option) {
	const abschnitte = uebernehmen(reise, lage, option);
	const zustand = {...reise.zustand, suchen: {}, verfolgt: weiterverfolgen(reise, lage, option.id)};
	const daten = {...datenVon(reise), abschnitte};
	await reiseAendern(id, {daten, zustand});
	await vermerken(id, 'gewählt', {ausstieg: option.ausstieg.name, zuege: option.abschnitte.map((a) => a.zug), ankunft: option.ankunft, ampel: option.ampel, erlaubt: option.erlaubt});
	await neuRechnen(id);
}

// "Die nehme ich": Die gewählte Alternative ersetzt den Rest des Plans. Sie kann auch aus „Alle Verbindungen anzeigen“ stammen.
// Ist die Reise für die Person zu Ende (eine alte Seite), ändert sich nichts mehr; die Reiseseite führt zum Rückblick.
export async function nehmenAktion(id, optionId) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	const lage = reise && !fuerDichBeendet(reise) && sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage;
	const option = optionInLage(lage, optionId);
	if (!reise || !option) redirect(`/reise/${id}`);

	await option_uebernehmen(id, reise, lage, option);
	redirect(`/reise/${id}`);
}

// Antwort auf die Rückfrage. Erst wird die Antwort gespeichert, dann rechnet die Runde mit der frisch geladenen Reise.
// Eine gleichzeitige Runde schreibt ihren ganzen Zustand, lässt die Antworten aber, wie sie in der Datenbank stehen.
// Was die Antwort bewirkt, entscheidet antwortFolge. Die drei Knöpfe der Rückfrage senden sie als „antwort“.
export async function antwortAktion(id, schluessel, formular) {
	// Eine Seite von vor dem Deploy sendet die Antwort noch als Text. Geprüft wird beides in antwortFolge.
	// Der Text bleibt auch so: zugEintippenAktion ruft diese Aktion mit 'ja' auf, wenn der gefragte Zug eingetippt wurde.
	const antwort = typeof formular === 'string' ? formular : formular?.get('antwort');
	const person = await verlangt();
	let reise = await reiseLaden(id, person);
	const lage = reise && sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage;
	const folge = reise ? antwortFolge(reise.zustand?.fragen, schluessel, antwort, lage) : null;
	if (!folge) redirect(`/reise/${id}`);

	if (folge.speichern) {
		await antwortSetzen(id, schluessel, folge.speichern);
		await vermerken(id, 'antwort', {schluessel, zug: folge.frage.zug, antwort: folge.speichern, ...(folge.anker ? {anders: true} : {})});
	}
	reise = await reiseLaden(id, person);
	if (folge.option) {
		await option_uebernehmen(id, reise, lage, folge.option);
		redirect(`/reise/${id}`);
	}
	await neuRechnen(id);
	redirect(folge.anker ? `/reise/${id}#${folge.anker}` : `/reise/${id}`);
}

// Anderer Zug, eingetippt: gilt wie „Anderer Zug …“ als „Nein“. Nach dem Neurechnen wird der Zug unter den
// Verbindungen ab dem Bahnhof der Frage gesucht; ein Treffer wird übernommen wie mit „Die nehme ich“, auch ein
// nicht erlaubter. Dabei gilt die Regel von „Ich bin woanders“ (Fenster ab seitAm am Bahnhof): Passen mehrere, zeigt
// dessen Seite die Auswahl. Ohne Treffer geht es zu den Alternativen, mit der Eingabe für den Satz darüber. Die Eingabe
// wird nicht gespeichert. Ist sie der gefragte Zug selbst, gilt sie als „Ja, drin“.
// Zeitrahmen wie bei „Ich bin woanders“ (korrekturZeit ab dem Aufruf): Dauert die Runde länger als rundeMs, steht die
// Seite von „Ich bin woanders“ mit dem Fehlersatz und der Eingabe da (sie sucht nichts). Zur Auswahl, die live sucht, geht
// es nur mit Zeit für ihre Suche.
export async function zugEintippenAktion(id, schluessel, formular) {
	const start = Date.now();
	const person = await verlangt();
	let reise = await reiseLaden(id, person);
	if (!reise) redirect(`/reise/${id}`);
	const eingabe = zugEingabe(formular?.get?.('zug'));
	const fragen = reise.zustand?.fragen;
	if (fragen && Object.hasOwn(fragen, schluessel) && eingabeIstGefragterZug(fragen[schluessel], eingabe)) return antwortAktion(id, schluessel, 'ja');
	const vorher = sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage;
	const folge = antwortFolge(fragen, schluessel, 'anders', vorher);
	if (!folge) redirect(`/reise/${id}`);
	// Die Suchen von vor dem Neurechnen: Danach sucht die Runde ab „jetzt“ neu.
	const suchenVorher = reise.zustand?.suchen ?? null;

	await antwortSetzen(id, schluessel, folge.speichern);
	await vermerken(id, 'antwort', {schluessel, zug: folge.frage.zug, antwort: folge.speichern, anders: true});
	// Abgeglichen wird nur auf der Lage dieser Runde. Ohne sie (Fehler, verworfen) wäre die gespeicherte eine von
	// vor dem „Nein“: Dann geht es zu den Alternativen, ohne zu behaupten, der Zug fahre nicht. Dauert sie zu lange, stünde
	// dort eine alte Lage, und die Reise rechnete beim Laden neu: Dann zum Fehlersatz von „Ich bin woanders“. Die Runde
	// rechnet für sich zu Ende.
	const lage = await mitFrist(neuRechnen(id).then(lageNachRunde), korrekturZeit({start, jetzt: Date.now()}).rundeMs, 'zeit');
	if (lage === 'zeit') {
		revalidatePath(`/reise/${id}`);
		redirect(woandersAdresse(id, {zug: eingabe}, 'fehler'));
	}
	if (!eingabe || !lage) redirect(`/reise/${id}#alternativen`);

	reise = await reiseLaden(id, person);
	if (!reise) redirect(`/reise/${id}`);
	const bahnhof = folge.frage.bahnhof?.name ?? folge.frage.bahnhof;
	const jetzt = Date.now();
	const fenster = {seit: seitAm(lage, {name: bahnhof}, jetzt), spaeter: true};
	const option = zugFinden(lage, eingabe, jetzt, {suchen: reise.zustand?.suchen, suchenVorher, bahnhof, schluessel, fenster});
	if (option?.mehrere) {
		// Die Auswahl öffnet als volle Seite. „Zurück“ soll die Reise ohne die beantwortete Frage zeigen.
		revalidatePath(`/reise/${id}`);
		// Ohne Id des Bahnhofs steht nur der Zug in der Adresse; die Seite bittet dann um den Bahnhof (woandersAdresse).
		// Reicht die Zeit nicht mehr für ihre Suche: dieselbe Seite mit dem Fehlersatz und „Nochmal versuchen“.
		redirect(zurueckAdresse(id, {zug: eingabe, halt: optionHalt(option.mehrere[0])}, 'wahl', korrekturZeit({start, jetzt: Date.now()})));
	}
	if (!option) redirect(`/reise/${id}?zug=${encodeURIComponent(eingabe)}#alternativen`);
	await option_uebernehmen(id, reise, lage, option);
	redirect(`/reise/${id}`);
}

// ---------- „Ich bin woanders“ ----------
// Man korrigiert, wo man ist: im Zug X ab Bahnhof Y, oder am Bahnhof Y. Der Rest des Plans wird ab dort ersetzt.
// Erst rechnet eine Runde, damit der Plan bis zur aktuellen Stelle stimmt; übernommen wird nur auf ihrer Lage. Dann holt
// die Korrektur live, was sie braucht (höchstens KORREKTUR_ABRUFE_MAX Abrufe). Antwortet die Quelle nicht, oder lässt
// sich kein Plan bauen, ändert sich nichts: Es geht zurück zum Blatt mit fehler, kein oder wahl; hat sich die Reise
// inzwischen geändert, mit geaendert. Alles zusammen bleibt im Zeitrahmen von korrekturZeit, gemessen ab dem Aufruf:
// Dauert die Runde zu lange oder reicht die Zeit nicht mehr zum Speichern, steht der Fehlersatz statt einer Fehlerseite.
// Die Seite, zu der es zurückgeht, rendert Next noch in derselben Anfrage. Sucht sie live (Auswahl, Liste ab dem
// Bahnhof), geht es nur dorthin, wenn die Zeit für ihre Suche reicht, sonst zu ihr mit fehler (zurueckAdresse).

// Weiter nach einer Korrektur oder zurück zum Blatt: ersetzt den Eintrag im Verlauf. Im Blatt schließt „Zurück“
// (Schließen, Wischen) es so, statt den vorigen Stand des Blatts zu zeigen, und nach einer Übernahme öffnet es das Blatt
// nicht wieder.
const weiter = (adresse) => redirect(adresse, RedirectType.replace);
// Zurück zum Blatt, ohne etwas zu übernehmen (zurueckAdresse), mit dem Zeitrahmen ab start, wie er jetzt steht.
const zurueck = (start, id, ort, zustand) => weiter(zurueckAdresse(id, ort, zustand, korrekturZeit({start, jetzt: Date.now()})));

// Die Lage einer Runde gerade eben, mit der Reise, wie sie danach gespeichert ist. ende: Die Reise endete damit.
// Dauert es länger, als der Zeitrahmen ab start der Runde lässt: null wie bei einem Fehler. Die Runde rechnet dann für
// sich zu Ende; sie schreibt nur auf der Fassung, mit der sie begann.
async function frischeLage(id, person, start) {
	const nachRunde = async () => {
		const ergebnis = await neuRechnen(id);
		if (ergebnis?.beendet) return {ende: true};
		const lage = lageNachRunde(ergebnis);
		const reise = lage ? await reiseLaden(id, person) : null;
		return lage && reise ? {lage, reise} : null;
	};
	return mitFrist(nachRunde(), korrekturZeit({start, jetzt: Date.now()}).rundeMs, null);
}

// Die Live-Abrufe einer Korrektur mit der Frist, die vom Zeitrahmen noch bleibt. fn bekommt die Quelle. Bleibt keine
// Zeit oder antwortet die Quelle nicht: 'fehler'.
async function liveIm(start, reise, fn) {
	const {fristMs} = korrekturZeit({start, jetzt: Date.now()});
	if (!fristMs) return 'fehler';
	return live(() => fn(quelleFuer(reise, {fristMs})));
}

// Vor einer Korrektur: angemeldet, die eigene Reise, beobachtet und für die Person nicht zu Ende.
async function korrekturReise(id) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	if (reise.status !== 'bereit' || fuerDichBeendet(reise)) redirect(`/reise/${id}`);
	return person;
}

// Die neuen Abschnitte ab einer Fahrt, mit dem Vermerk. Lässt sich nichts bauen: 'kein'.
async function mitFahrt(quelle, reise, lage, fahrt, halt, lauf) {
	const neue = await weiterMitFahrt(quelle, {fahrt, halt, lauf, erlaubt: erlaubtFuer(reise, lage)});
	if (!neue?.length) return 'kein';
	return {neue, vermerk: {art: 'zug', zug: neue[0].zug, halt: neue[0].von.name}};
}

// Der gemeinsame Schluss: speichern wie „Die nehme ich“ (Weiterverfolgung, Suchen verworfen), in einem Schreiben, damit
// kein halber Plan stehen bleibt, und nur, wenn sich die Reise seit der frischen Lage nicht geändert hat. Die gebuchte
// Verbindung bleibt; fehlt sie einer alten Reise, ist es der Plan bis jetzt (gebuchteZuege). Im Verlauf steht nur, was
// die Quelle lieferte, nie die Eingabe. Eine offene Rückfrage gilt als beantwortet. Bleibt im Zeitrahmen ab start keine
// Zeit mehr für die zweite Runde, wird nicht gespeichert. Rückgabe: null, wenn gespeichert; sonst der Zustand fürs Blatt,
// 'fehler' (keine Zeit) oder 'geaendert' (die Reise hat sich seit der frischen Lage geändert).
async function korrigieren(id, reise, lage, neue, vermerk, start, wartet = null) {
	if (!korrekturZeit({start, jetzt: Date.now()}).speichernErlaubt) return 'fehler';
	const abschnitte = korrekturPlan(reise, lage, neue, wartet);
	const zustand = {...reise.zustand, suchen: {}, verfolgt: weiterverfolgen(reise, lage)};
	const daten = {...datenVon(reise), abschnitte, planUrsprung: gebuchteZuege(reise)};
	if (await reiseAendern(id, {daten, zustand}, {nurFassung: reise.fassung}) == null) return 'geaendert';
	await vermerken(id, 'korrigiert', {...vermerk, zuege: neue.map((a) => a.zug), ankunft: neue.at(-1).planAn});
	const antwort = korrekturAntwort(lage.frage, {plan: lage.plan, fragen: reise.zustand?.fragen}, abschnitte[abschnitte.length - neue.length]);
	if (antwort) {
		await antwortSetzen(id, lage.frage.schluessel, antwort);
		await vermerken(id, 'antwort', {schluessel: lage.frage.schluessel, zug: lage.frage.zug, antwort, korrigiert: true});
	}
	await neuRechnen(id);
	// Aus dem Blatt heraus bliebe sonst die Reise darunter auf dem Stand von vor der Korrektur.
	revalidatePath(`/reise/${id}`);
	return null;
}

// „Im Zug“: Felder zug, halt (Id des Einstiegs) und haltName. Erst unter den Zügen, die die App schon kennt, sonst live
// unter den Abfahrten am Einstieg. Eine Fahrt: übernehmen; mehrere: Auswahl; keine: Satz.
export async function woandersZugAktion(id, formular) {
	const start = Date.now();
	const person = await korrekturReise(id);
	const eingabe = zugEingabe(formular?.get?.('zug'));
	const halt = haltEingabe(formular?.get?.('halt'), formular?.get?.('haltName'));
	const ort = {zug: eingabe, halt};
	if (!eingabe || !halt) zurueck(start, id, ort, null);
	const frisch = await frischeLage(id, person, start);
	if (frisch?.ende) weiter(`/reise/${id}`);
	if (!frisch) zurueck(start, id, ort, 'fehler');
	const {reise, lage} = frisch;
	const jetzt = Date.now();

	const seit = seitAm(lage, halt, jetzt);
	// Ein bekannter Zug zählt nur, wenn er im selben Fenster abfuhr wie die Abfahrten live; sonst wird live gesucht.
	const bekannt = halt.name ? zugFinden(lage, eingabe, jetzt, {suchen: reise.zustand?.suchen, bahnhof: halt.name, fenster: {seit}}) : null;
	if (bekannt?.mehrere) zurueck(start, id, ort, 'wahl');
	const ergebnis = bekannt
		? {neue: bekannt.abschnitte.map(neuerAbschnitt), vermerk: {art: 'zug', zug: bekannt.abschnitte[0].zug, halt: bekannt.abschnitte[0].von.name}}
		: await liveIm(start, reise, async (quelle) => {
			const fahrten = await fahrtenSuchen(quelle, {eingabe, halt, ziel: reise.zielHalt, seit, jetzt});
			if (!fahrten.length) return 'kein';
			// Mehrere, oder eine, deren Richtung sich nicht prüfen ließ: Die Seite zeigt die Auswahl aus derselben Abfrage.
			if (fahrten.length > 1 || !fahrten[0].geprueft) return 'wahl';
			return mitFahrt(quelle, reise, lage, fahrten[0], halt, fahrten[0].lauf);
		});
	if (typeof ergebnis === 'string') zurueck(start, id, ort, ergebnis);
	const nicht = await korrigieren(id, reise, lage, ergebnis.neue, ergebnis.vermerk, start);
	if (nicht) zurueck(start, id, ort, nicht);
	weiter(`/reise/${id}`);
}

// Eine Fahrt aus der Auswahl. formular (als Formularaktion): haltName, planAb und ort der gelisteten Abfahrt.
export async function woandersFahrtAktion(id, haltId, tripId, formular) {
	const start = Date.now();
	const person = await korrekturReise(id);
	const halt = haltEingabe(haltId, formular?.get?.('haltName'));
	const fahrtId = String(tripId ?? '').slice(0, 300);
	if (!halt || !fahrtId) zurueck(start, id, {halt}, null);
	const frisch = await frischeLage(id, person, start);
	if (frisch?.ende) weiter(`/reise/${id}`);
	if (!frisch) zurueck(start, id, {halt}, 'fehler');
	const {reise, lage} = frisch;

	// Der Zugname aus dem Zuglauf, für den Satz, wenn sich kein Plan bauen lässt.
	let zug = null;
	const ergebnis = await liveIm(start, reise, async (quelle) => {
		const lauf = await quelle.zuglauf(fahrtId);
		zug = zugEingabe(lauf.zug);
		// Die Fahrt kommt vom Client: dieselben Regeln wie bei der Auswahl (Fenster, Richtung), ohne weiteren Abruf.
		const jetzt = Date.now();
		const hinweis = fahrtHinweis(formular?.get?.('planAb'), formular?.get?.('ort'));
		const fahrt = fahrtAmHalt(lauf, halt, {seit: seitAm(lage, halt, jetzt), jetzt, ziel: reise.zielHalt, tripId: fahrtId, ...hinweis});
		if (!fahrt) return 'kein';
		return mitFahrt(quelle, reise, lage, fahrt, halt, lauf);
	});
	if (typeof ergebnis === 'string') zurueck(start, id, {zug, halt}, ergebnis);
	const nicht = await korrigieren(id, reise, lage, ergebnis.neue, ergebnis.vermerk, start);
	if (nicht) zurueck(start, id, {zug, halt}, nicht);
	weiter(`/reise/${id}`);
}

// „Am Bahnhof“: eine Verbindung aus der Suche ab dem Bahnhof, wie die Seite sie zeigt (bahnhofSuche).
// formular (als Formularaktion): kennung (verbindungKennung der angetippten, Pflicht) und haltName. Steht sie nicht mehr
// in der Liste, zeigt die Seite die Liste neu (wenn die Zeit für deren Suche reicht, sonst den Fehlersatz).
export async function woandersBahnhofAktion(id, haltId, optionIndex, formular) {
	const start = Date.now();
	const person = await korrekturReise(id);
	const halt = haltEingabe(haltId, formular?.get?.('haltName'));
	const n = Number(optionIndex);
	const kennung = formular?.get?.('kennung') ? String(formular.get('kennung')).slice(0, 1000) : null;
	if (!halt || !Number.isInteger(n) || n < 0) weiter(woandersAdresse(id, {}, null));
	const ort = {bahnhof: halt};
	// Ohne Kennung lässt sich nicht prüfen, welche Verbindung angetippt wurde: nichts übernehmen.
	if (!kennung) zurueck(start, id, ort, 'fehler');
	const frisch = await frischeLage(id, person, start);
	if (frisch?.ende) weiter(`/reise/${id}`);
	if (!frisch) zurueck(start, id, ort, 'fehler');
	const {reise, lage} = frisch;

	const ergebnis = await liveIm(start, reise, async (quelle) => {
		const jetzt = Date.now();
		const gefunden = await bahnhofSuche(quelle, halt, jetzt);
		const passt = (x) => Boolean(x) && verbindungKennung(x) === kennung;
		const v = passt(gefunden[n]) ? gefunden[n] : gefunden.find(passt);
		if (!v) return 'weg';
		return {neue: v.abschnitte.map(neuerAbschnitt), vermerk: {art: 'bahnhof', halt: v.abschnitte[0].von},
			// Fährt der Bus ein Stück entfernt ab, wartet man weiter hier: Der Weg zählt ab jetzt.
			wartet: halt.name ? {id: halt.id, name: halt.name, seit: new Date(jetzt).toISOString()} : null};
	});
	// 'weg': die Liste neu.
	if (typeof ergebnis === 'string') zurueck(start, id, ort, ergebnis === 'fehler' ? 'fehler' : null);
	const nicht = await korrigieren(id, reise, lage, ergebnis.neue, ergebnis.vermerk, start, ergebnis.wartet);
	if (nicht) zurueck(start, id, ort, nicht);
	weiter(`/reise/${id}`);
}

// „Ändern“: Die Antwort wird gelöscht, die Runde rechnet ohne sie neu und fragt wieder, solange der Zug unterwegs ist.
export async function antwortAendernAktion(id, schluessel) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	const {fragen, antworten} = reise?.zustand ?? {};
	const lage = reise && sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage;
	// Eine Seite, die lange offen stand, zeigt „Ändern“ noch, wenn der Zug längst angekommen ist.
	if (!aenderbar(fragen, antworten, schluessel) || !antwortFenster(schluessel, fragen[schluessel], lage, Date.now())) redirect(`/reise/${id}`);

	await antwortLoeschen(id, schluessel, {fest: fragen[schluessel].art === 'weiter'});
	await vermerken(id, 'antwort-zurueck', {schluessel, zug: fragen[schluessel].zug});
	await neuRechnen(id);
	redirect(`/reise/${id}`);
}

export async function loeschenAktion(id) {
	const person = await verlangt();
	await reiseLoeschen(id, person);
	redirect('/');
}

// Einladung einlösen: erzeugt den Zugang für dieses Gerät.
// Wer neu ist, sieht zuerst einmal „So funktioniert’s“; Schließen führt dann in die Einstellungen wie sonst direkt.
export async function einloesenAktion(token) {
	const wer = await einloesen(token);
	if (!wer) redirect('/anmelden?fehler=2');
	const ziel = '/zugang?neu=1';
	// Die Einladung ist schon verbraucht: Scheitert die Prüfung, geht es ohne Erklärung weiter.
	redirect(await ersteErklaerung(wer).catch(() => false) ? `/so-gehts?zurueck=${encodeURIComponent(ziel)}` : ziel);
}

// Zeigt den neuen Code für den Kurzbefehl genau einmal an.
export async function kurzbefehlAktion() {
	const wer = await verlangt();
	return {code: await kurzbefehlCode(wer)};
}

// Lädt eine weitere Person ein oder erzeugt einen Link für ein weiteres eigenes Gerät.
export async function einladenAktion(_vorher, formular) {
	const wer = await verlangt();
	const fuer = personName(formular.get('name'));
	if (!fuer) return {fehler: 'Bitte einen kurzen Namen aus Buchstaben angeben.'};
	const token = await einladen(wer, fuer);
	return token ? {fuer, token} : {fehler: NAME_VERGEBEN};
}

// Passkey anlegen: erst die Vorgaben holen, dann die Antwort des Geräts prüfen.
export async function passkeyAnlegenStart() {
	return passkey.anlegenStart(await verlangt());
}
export async function passkeyAnlegenFertig(antwort) {
	const ok = await passkey.anlegenFertig(await verlangt(), antwort);
	revalidatePath('/zugang');
	return {ok};
}
export async function passkeyLoeschenAktion(id) {
	await passkeyLoeschen(id, await verlangt());
	revalidatePath('/zugang');
}

// Mit Passkey anmelden: ohne Zugang aufrufbar, die Prüfung der Signatur entscheidet.
export async function passkeyAnmeldenStart() {
	return passkey.anmeldenStart();
}
export async function passkeyAnmeldenFertig(antwort) {
	return {ok: await passkey.anmeldenFertig(antwort)};
}

// "Jetzt neu berechnen": holt alles frisch und sucht sofort von allen Orten nach Alternativen.
// Höchstens einmal pro Minute, damit das Tageskontingent der Verbindungssuche hält.
export async function neuBerechnenAktion(id) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise || reise.status !== 'bereit' || fuerDichBeendet(reise)) return {fehler: 'Diese Reise wird gerade nicht beobachtet.'};
	const seit = Date.now() - new Date(reise.zustand?.vonHand || 0).getTime();
	if (seit < 60_000) return {warten: Math.ceil((60_000 - seit) / 1000)};
	const zustand = {...reise.zustand, vonHand: new Date().toISOString()};
	try {
		await runde({...reise, zustand}, {alleOrte: true});
	} catch {
		return {fehler: 'Neue Daten ließen sich gerade nicht laden.'};
	}
	revalidatePath(`/reise/${id}`);
	return {ok: true};
}

// Zurück zur gebuchten Verbindung: nur, solange die letzte Lage das erlaubt (gebuchter Weg nicht verlassen, noch fahrbar).
export async function zurueckAktion(id) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	const lage = reise && sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage;
	if (!reise || !reise.planUrsprung?.length || !lage?.gebucht?.zurueck || !zurueckAnbieten(reise, lage)) redirect(`/reise/${id}`);
	const zustand = {...reise.zustand, suchen: {}, verfolgt: (reise.zustand.verfolgt || []).filter((e) => e.name !== 'bisheriger Plan')};
	const daten = {...datenVon(reise), abschnitte: reise.planUrsprung};
	await reiseAendern(id, {daten, zustand});
	await vermerken(id, 'zurück', {zuege: reise.planUrsprung.slice(lage.gebucht.ab).map((a) => a.zug)});
	await neuRechnen(id);
	redirect(`/reise/${id}`);
}

// Nach unten ziehen auf der Reiseseite: eine echte Runde, aber höchstens alle 20 Sekunden.
// Häufigeres Ziehen zeigt nur den vorhandenen Stand.
const ZIEHEN_SPERRE_MS = 20_000;
export async function auffrischenAktion(id) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise || reise.status !== 'bereit' || fuerDichBeendet(reise)) return {nurAnzeige: true};
	const jetzt = Date.now();
	if (jetzt < new Date(reise.abfahrt).getTime() - BEOBACHTUNG_VORLAUF_MS) return {nurAnzeige: true};
	const letzte = (await letzteLagen(id, 1))[0];
	const alter = letzte ? jetzt - new Date(letzte.zeit).getTime() : Infinity;
	if (alter < ZIEHEN_SPERRE_MS) return {gesperrt: true, stand: letzte.zeit};
	try {
		const r = await runde(reise);
		revalidatePath(`/reise/${id}`);
		return {ok: true, stand: r.lage.zeit};
	} catch {
		return {fehler: true, stand: letzte?.zeit ?? null};
	}
}

// Push: öffentlichen Schlüssel holen, Gerät an- und abmelden, Probenachricht schicken.
export async function pushSchluesselAktion() {
	await verlangt();
	return push.oeffentlich();
}
export async function pushAnmeldenAktion(abo) {
	const wer = await verlangt();
	const endpoint = String(abo?.endpoint || ''), p256dh = String(abo?.keys?.p256dh || ''), auth = String(abo?.keys?.auth || '');
	if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth) return {ok: false};
	await aboAnlegen(wer, {endpoint, p256dh, auth});
	return {ok: true};
}
export async function pushAbmeldenAktion(endpoint) {
	await aboLoeschen(String(endpoint || ''), await verlangt());
	return {ok: true};
}
export async function pushProbeAktion() {
	const wer = await verlangt();
	return push.senden(wer, {titel: 'Weichenlotse', text: 'Probe: So meldet sich die App, wenn auf deiner Reise etwas kippt.', adresse: '/', kennung: 'probe'});
}

// Nur für Admins: Link zum fertigen Kurzbefehl hinterlegen oder mit leerem Feld entfernen.
export async function kurzbefehlLinkAktion(_vorher, formular) {
	await verlangtAdmin();
	const link = pruefeLink(formular.get('link'));
	if (link === false) return {fehler: 'Das ist kein iCloud-Link zu einem Kurzbefehl. Er beginnt mit https://www.icloud.com/shortcuts/'};
	if (link) await einstellungSchreiben('kurzbefehl', link);
	else await einstellungLoeschen('kurzbefehl');
	revalidatePath('/admin');
	revalidatePath('/kurzbefehl');
	return {ok: link ? 'Gespeichert. Alle sehen jetzt den Knopf „Kurzbefehl hinzufügen“.' : 'Entfernt. Es gibt wieder nur die Anleitung.'};
}

export async function einladungLoeschenAktion(fuer) {
	await verlangtAdmin();
	await einladungLoeschen(String(fuer || ''));
	revalidatePath('/admin');
}

// Anhängen und Entfernen: neue Daten und Spalten ablegen, alte Suchen verwerfen (sie zielten aufs
// alte Ziel) und, wenn die Beobachtung schon läuft, sofort neu rechnen.
async function umbauen(id, reise, r, art, mehr) {
	const zustand = {...reise.zustand, suchen: {}};
	await reiseAendern(id, {daten: r.daten, spalten: r.spalten, zustand});
	await vermerken(id, art, mehr);
	if (reise.status === 'bereit' && Date.now() >= new Date(r.spalten.abfahrt).getTime() - BEOBACHTUNG_VORLAUF_MS) {
		await neuRechnen(id);
	}
	redirect(reise.status === 'entwurf' ? `/reise/${id}/ticket` : `/reise/${id}`);
}

// formular.verbindung: die gewählte Verbindung als JSON, so wie die Suche sie geliefert hat.
export async function anhaengenAktion(id, seite, formular) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	let abschnitte = null, weg = false;
	try {
		const roh = JSON.parse(String(formular.get('verbindung') || ''));
		if (Array.isArray(roh)) { abschnitte = verbindungAusSuche(roh.slice(0, 8)); weg = schonAbgefahren(roh); }
	} catch { /* unten als Fehler gemeldet */ }
	// Ändern: das angehängte Stück dieses Endes wird gegen die gewählte Verbindung getauscht.
	const aendern = formular.get('aendern') === '1';
	const d = darf(reise);
	const erlaubt = seite !== 'davor' && seite !== 'danach' ? false
		: aendern ? d[seite === 'davor' ? 'aendernDavor' : 'aendernDanach'] : d[seite];
	const basis = aendern && erlaubt ? ohneEnde(reise, seite) : reise;
	const fehler = !erlaubt ? 'Das geht an dieser Stelle der Reise nicht mehr.'
		: !abschnitte ? 'Die Verbindung ließ sich nicht lesen.'
		: weg ? 'Diese Verbindung ist schon abgefahren.'
		: pruefeVerbindung(basis, seite, abschnitte);
	if (fehler) {
		redirect(`/reise/${id}/anhaengen?seite=${seite === 'davor' ? 'davor' : 'danach'}${aendern ? '&aendern=1' : ''}&fehler=${encodeURIComponent(fehler)}`);
	}
	const name = String(formular.get('name') || '') || null;
	// Endet die Verbindung mit einem Fußweg, ist das Ziel die gewählte Haltestelle, nicht der letzte Ausstieg.
	const ziel = seite === 'danach' ? zielAusFormular({id: formular.get('halt'), name, ort: formular.get('ort')}) : null;
	const zuege = abschnitte.map((a) => a.zug);
	if (aendern) await umbauen(id, reise, ersetzen(reise, seite, abschnitte, name, ziel), 'geaendert', {seite, zuege});
	else await umbauen(id, reise, anhaengen(reise, seite, abschnitte, name, ziel), 'angehaengt', {seite, zuege});
}

export async function entfernenAktion(id, seite) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	const d = darf(reise);
	const r = (seite === 'davor' ? d.entfernenDavor : d.entfernenDanach) ? entfernen(reise, seite) : null;
	if (!r) redirect(reise.status === 'entwurf' ? `/reise/${id}/ticket` : `/reise/${id}`);
	await umbauen(id, reise, r, 'entfernt', {seite});
}

// „Nur bis Göppingen planen“: Kommt man heute nicht mehr bis zur Haltestelle, endet die Reise am Bahnhof.
export async function ohneLetzteMeileAktion(id) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	const r = reise.status === 'bereit' && !fuerDichBeendet(reise) ? ohneLetzteMeile(reise) : null;
	if (!r) redirect(`/reise/${id}`);
	await umbauen(id, reise, r, 'letzte-meile-weg', {bahnhof: r.spalten.ziel});
}

export async function deutschlandticketAktion(an) {
	const person = await verlangt();
	await deutschlandticketSetzen(person, Boolean(an));
	revalidatePath('/zugang');
}
