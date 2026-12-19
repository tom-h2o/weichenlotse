'use server';
// Alles, was die Bildschirme auslösen. Jede Aktion prüft zuerst den Zugang.
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {verlangt, verlangtAdmin, anmelden, abmelden, einladen, einloesen, kurzbefehlCode, personName} from '../lib/zugang.js';
import * as passkey from '../lib/passkey.js';
import * as push from '../lib/push.js';
import {aboAnlegen, aboLoeschen} from '../lib/speicher.js';
import {passkeyLoeschen} from '../lib/speicher.js';
import {anlegen, ticketZuordnen} from '../lib/anlegen.js';
import {reiseLaden, reiseAendern, reiseLoeschen, letzteLagen, vermerken} from '../lib/speicher.js';
import {uebernehmen} from '../lib/lage.js';
import {einstellungSchreiben, einstellungLoeschen, einladungLoeschen} from '../lib/speicher.js';
import {pruefeLink} from '../lib/kurzbefehl.js';
import {runde, datenVon} from '../lib/runde.js';

export async function anmeldenAktion(formular) {
	redirect(await anmelden(formular.get('code')) ? '/' : '/anmelden?fehler=1');
}

export async function abmeldenAktion() {
	await abmelden();
	redirect('/anmelden');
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

// Handschalter: laut Bahn ist die Zugbindung aufgehoben, etwa nach einer Durchsage.
export async function handschalterAktion(id, an) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	await reiseAendern(id, {zustand: {...reise.zustand, handschalter: an}});
	await vermerken(id, 'handschalter', {an});
	await runde({...reise, zustand: {...reise.zustand, handschalter: an}}).catch(() => null);
	revalidatePath(`/reise/${id}`);
}

// "Die nehme ich": Die gewählte Alternative ersetzt den Rest des Plans.
export async function nehmenAktion(id, optionId) {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	const lage = (await letzteLagen(id, 1))[0]?.lage;
	const option = lage?.alternativen.find((o) => o.id === optionId);
	if (!reise || !option) redirect(`/reise/${id}`);

	const abschnitte = uebernehmen(reise, lage, option);
	// Für den Rückblick: der bisherige Plan und die anderen gezeigten Optionen werden weiterverfolgt.
	const bisher = reise.abschnitte.at(-1);
	const verfolgt = [
		...(reise.zustand.verfolgt || []),
		{name: 'bisheriger Plan', zuege: reise.abschnitte.slice(lage.aktuell).map((a) => a.zug), tripId: bisher.tripId, ziel: reise.zielHalt, ankunft: lage.ankunft.erwartet, beiWahl: lage.ankunft.erwartet, angekommen: false},
		...lage.alternativen.filter((o) => o.id !== optionId).slice(0, 2).map((o) => ({
			name: `ab ${o.ausstieg.name}`, zuege: o.abschnitte.map((a) => a.zug), tripId: o.abschnitte.at(-1).tripId,
			ziel: reise.zielHalt, ankunft: o.ankunft, beiWahl: o.ankunft, angekommen: false,
		})),
	].filter((e) => e.tripId).slice(-3);
	const zustand = {...reise.zustand, suchen: {}, verfolgt};
	const daten = {...datenVon(reise), abschnitte};
	await reiseAendern(id, {daten, zustand});
	await vermerken(id, 'gewählt', {ausstieg: option.ausstieg.name, zuege: option.abschnitte.map((a) => a.zug), ankunft: option.ankunft, ampel: option.ampel, erlaubt: option.erlaubt});
	await runde({...reise, ...daten, zustand}).catch(() => null);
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

// Lädt eine weitere Person ein. Der Testzugang darf nur einladen, solange das der Betreiber so will.
export async function einladenAktion(_vorher, formular) {
	const wer = await verlangt();
	const fuer = personName(formular.get('name'));
	if (!fuer) return {fehler: 'Bitte einen kurzen Namen aus Buchstaben angeben.'};
	return {fuer, token: await einladen(wer, fuer)};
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
