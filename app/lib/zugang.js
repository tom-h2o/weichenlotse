// Zugang über einen langen Code pro Person. Kein Auth-Dienst.
// Die App erzeugt die Codes selbst: Ein Einladungslink gilt einmal, das Einlösen legt den Code an.
// In der Datenbank steht nur der Hash. Zusätzlich möglich, aber nicht nötig:
//   ZUGANGSCODES = "thomas:<code>,charlotte:<code>"   fest in Vercel eingetragene Codes
//   PRUEFCODE    = "<code>"                           eigene Person "pruefer" nur zum Testen
import {cookies, headers} from 'next/headers';
import {redirect, notFound} from 'next/navigation';
import {after} from 'next/server';
import {timingSafeEqual} from 'node:crypto';
import {istAdmin} from './admin.js';
import {hash, hex, neuerCode, langGenug, personen} from './codes.js';
import {personZuHash, benutztMerken, zugangAnlegen, zugaengeLoeschen, zugangBeenden, andereZugaenge, andereZugaengeBeenden, ANMELDUNG_TAGE, einladungOffen, einladungEinloesen} from './speicher.js';

const COOKIE = 'zugang';
const gleich = (a, b) => timingSafeEqual(hash(a), hash(b));

export async function personZuCode(code) {
	if (!langGenug(code)) return null;
	let treffer = null;
	for (const p of personen()) if (gleich(p.code, code)) treffer = p.name;
	return treffer ?? await personZuHash(hex(code)).catch(() => null);
}

// Wer fragt an: über das Cookie der Web-App oder über "Authorization: Bearer <code>" (Kurzbefehl).
export async function person() {
	const kopf = (await headers()).get('authorization') || '';
	const code = kopf.toLowerCase().startsWith('bearer ') ? kopf.slice(7).trim() : (await cookies()).get(COOKIE)?.value;
	return await personZuCode(code);
}

export async function verlangt() {
	const p = await person();
	if (!p) redirect('/anmelden');
	// Für „zuletzt“ auf der Admin-Seite; hält die Seite nicht auf.
	after(() => benutztMerken(p).catch(() => null));
	return p;
}

// Für Seiten nur für Admins: Andere sehen eine 404, als gäbe es die Seite nicht.
export async function verlangtAdmin() {
	const p = await verlangt();
	if (!istAdmin(p)) notFound();
	return p;
}

const merken = async (code) => (await cookies()).set(COOKIE, code,
	{httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: ANMELDUNG_TAGE * 24 * 3600, path: '/'});

export async function anmelden(code) {
	const p = await personZuCode(String(code || '').trim());
	if (!p) return false;
	await merken(String(code).trim());
	return true;
}

// Name einer Person: kurz, klein geschrieben, ohne Sonderzeichen.
export const personName = (roh) => {
	const name = String(roh || '').trim().toLowerCase();
	return /^[a-zäöüß][a-zäöüß0-9-]{1,23}$/.test(name) ? name : null;
};

export const eingeladen = (token) => einladungOffen(hex(String(token || '')));

// Einlösen: erzeugt den Code für dieses Gerät und meldet es an.
export async function einloesen(token) {
	const wer = await einladungEinloesen(hex(String(token || '')));
	if (!wer) return null;
	const code = neuerCode();
	await zugangAnlegen(hex(code), wer, 'app');
	await merken(code);
	return wer;
}

// Eigener Code für den Kurzbefehl. Ein neuer ersetzt den alten.
export async function kurzbefehlCode(wer) {
	const code = neuerCode();
	await zugaengeLoeschen(wer, 'kurzbefehl');
	await zugangAnlegen(hex(code), wer, 'kurzbefehl');
	return code;
}

const eigenerHash = async () => hex((await cookies()).get(COOKIE)?.value ?? '');

// Abmelden macht den Code dieses Geräts ungültig, nicht nur das Cookie weg. Ein fest in Vercel eingetragener Code
// steht nicht in der Datenbank: Er gilt, bis er dort entfernt wird.
export async function abmelden() {
	await zugangBeenden(await eigenerHash());
	(await cookies()).delete(COOKIE);
}

// Die übrigen Anmeldungen derselben Person, etwa auf einem verlorenen Gerät.
export const andereAnmeldungen = async (wer) => andereZugaenge(wer, await eigenerHash());
export const andereAbmelden = async (wer) => andereZugaengeBeenden(wer, await eigenerHash());

// Der Takt-Aufruf des Zeitgebers trägt das Geheimnis, das Vercel für automatische Aufrufe erzeugt.
export async function istZeitgeber() {
	const geheim = process.env.VERCEL_AUTOMATION_BYPASS_SECRET || process.env.TAKT_GEHEIMNIS;
	const wert = (await headers()).get('x-vercel-protection-bypass');
	return Boolean(geheim && wert && gleich(geheim, wert));
}

// Nach einer geprüften Passkey-Anmeldung: neuer Code für dieses Gerät, wie beim Einlösen einer Einladung.
export async function anmeldenAls(wer) {
	const code = neuerCode();
	await zugangAnlegen(hex(code), wer, 'passkey');
	await merken(code);
}
