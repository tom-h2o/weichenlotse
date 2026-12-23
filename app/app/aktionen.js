'use server';
// Alles, was die Bildschirme auslösen. Jede Aktion prüft zuerst den Zugang.
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {verlangt, verlangtAdmin, anmelden, abmelden, andereAbmelden, einloesen, kurzbefehlCode, personName} from '../lib/zugang.js';
import {
	reiseLaden, reiseAendern, reiseLoeschen, letzteLagen, vermerken, antwortSetzen, antwortLoeschen, handschalterSetzen,
	aboAnlegen, aboLoeschen, passkeyLoeschen, deutschlandticketSetzen,
	einstellungSchreiben, einstellungLoeschen, einladungLoeschen,
} from '../lib/speicher.js';
import {einladen, NAME_VERGEBEN} from '../lib/einladung.js';
import * as passkey from '../lib/passkey.js';
import * as push from '../lib/push.js';
import {anlegen, ticketZuordnen} from '../lib/anlegen.js';
import {uebernehmen, sichtbareLage, BEOBACHTUNG_VORLAUF_MS} from '../lib/lage.js';
import {pruefeLink} from '../lib/kurzbefehl.js';
import {runde, datenVon} from '../lib/runde.js';
import {antwortFolge, optionInLage, aenderbar, antwortFenster, zugFinden, zugEingabe, eingabeIstGefragterZug, lageNachRunde} from '../lib/rueckfrage.js';
import {zurueckAnbieten} from '../lib/woanders.js';
import {ausSuche, pruefeVerbindung, schonAbgefahren, anhaengen, entfernen, darf, ersetzen, ohneEnde} from '../lib/anhaengen.js';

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
	// Für den Rückblick: der bisherige Plan und die anderen gezeigten Optionen werden weiterverfolgt.
	const bisher = reise.abschnitte.at(-1);
	const verfolgt = [
		...(reise.zustand.verfolgt || []),
		{name: 'bisheriger Plan', zuege: reise.abschnitte.slice(lage.aktuell).map((a) => a.zug), tripId: bisher.tripId, ziel: reise.zielHalt, ankunft: lage.ankunft.erwartet ?? bisher.planAn, beiWahl: lage.ankunft.erwartet ?? bisher.planAn, angekommen: false},
		...lage.alternativen.filter((o) => o.id !== option.id).slice(0, 2).map((o) => ({
			name: `ab ${o.ausstieg.name}`, zuege: o.abschnitte.map((a) => a.zug), tripId: o.abschnitte.at(-1).tripId,
			ziel: reise.zielHalt, ankunft: o.ankunft, beiWahl: o.ankunft, angekommen: false,
		})),
	].filter((e) => e.tripId).slice(-3);
	const zustand = {...reise.zustand, suchen: {}, verfolgt};
	const daten = {...datenVon(reise), abschnitte};
	await reiseAendern(id, {daten, zustand});
	await vermerken(id, 'gewählt', {ausstieg: option.ausstieg.name, zuege: option.abschnitte.map((a) => a.zug), ankunft: option.ankunft, ampel: option.ampel, erlaubt: option.erlaubt});
	await neuRechnen(id);
}

// "Die nehme ich": Die gewählte Alternative ersetzt den Rest des Plans. Sie kann auch aus „Alle Verbindungen anzeigen“ stammen.
export async function nehmenAktion(id, optionId) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	const lage = reise && sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage;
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
// nicht erlaubter. Sonst geht es zu den Alternativen, mit der Eingabe für den Satz darüber. Die Eingabe wird
// nicht gespeichert. Ist sie der gefragte Zug selbst, gilt sie als „Ja, drin“.
export async function zugEintippenAktion(id, schluessel, formular) {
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
	// vor dem „Nein“: Dann geht es zu den Alternativen, ohne zu behaupten, der Zug fahre nicht.
	const lage = lageNachRunde(await neuRechnen(id));
	if (!eingabe || !lage) redirect(`/reise/${id}#alternativen`);

	reise = await reiseLaden(id, person);
	if (!reise) redirect(`/reise/${id}`);
	const bahnhof = folge.frage.bahnhof?.name ?? folge.frage.bahnhof;
	const option = zugFinden(lage, eingabe, Date.now(), {suchen: reise.zustand?.suchen, suchenVorher, bahnhof, schluessel});
	if (!option) redirect(`/reise/${id}?zug=${encodeURIComponent(eingabe)}#alternativen`);
	await option_uebernehmen(id, reise, lage, option);
	redirect(`/reise/${id}`);
}

// „Ändern“: Die Antwort wird gelöscht, die Runde rechnet ohne sie neu und fragt wieder, solange der Zug unterwegs ist.
export async function antwortAendernAktion(id, schluessel) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	const {fragen, antworten} = reise?.zustand ?? {};
	const lage = reise && sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage;
	// Eine Seite, die lange offen stand, zeigt „Ändern“ noch, wenn der Zug längst angekommen ist.
	if (!aenderbar(fragen, antworten, schluessel) || !antwortFenster(fragen[schluessel], lage, Date.now())) redirect(`/reise/${id}`);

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
export async function einloesenAktion(token) {
	redirect(await einloesen(token) ? '/zugang?neu=1' : '/anmelden?fehler=2');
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
	if (!reise || reise.status !== 'bereit') return {fehler: 'Diese Reise wird gerade nicht beobachtet.'};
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
	if (!reise || reise.status !== 'bereit') return {nurAnzeige: true};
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
		if (Array.isArray(roh)) { abschnitte = roh.slice(0, 8).map(ausSuche); weg = schonAbgefahren(roh); }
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
	const zuege = abschnitte.map((a) => a.zug);
	if (aendern) await umbauen(id, reise, ersetzen(reise, seite, abschnitte, name), 'geaendert', {seite, zuege});
	else await umbauen(id, reise, anhaengen(reise, seite, abschnitte, name), 'angehaengt', {seite, zuege});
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

export async function deutschlandticketAktion(an) {
	const person = await verlangt();
	await deutschlandticketSetzen(person, Boolean(an));
	revalidatePath('/zugang');
}
