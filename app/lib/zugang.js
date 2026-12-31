// Wer benutzt die App? Angemeldet wird in der Pforte, hier wird nur geprüft. Die Person ist die Nutzer-ID der Pforte.
// Daneben gibt es den Code für den Kurzbefehl, der kein Cookie hat. In der Datenbank steht nur sein Hash.
import {cache} from 'react';
import {headers} from 'next/headers';
import {redirect, notFound} from 'next/navigation';
import {after} from 'next/server';
import {timingSafeEqual} from 'node:crypto';
import {pruefeZugang} from './pforte.js';
import {hash, hex, neuerCode, langGenug} from './codes.js';
import {personZuHash, benutztMerken, zugangAnlegen, zugaengeLoeschen} from './speicher.js';

// Seiten und Aktionen bekommen keine Request. Sie entsteht aus den Kopfzeilen, mit der öffentlichen Adresse.
async function anfrage(method) {
	const h = await headers();
	const erste = (name) => h.get(name)?.split(',')[0].trim();
	const kopf = new Headers();
	for (const name of ['cookie', 'origin']) if (h.get(name)) kopf.set(name, h.get(name));
	return new Request(`${erste('x-forwarded-proto') ?? 'http'}://${erste('x-forwarded-host') ?? erste('host')}/`, {method, headers: kopf});
}

// Für „zuletzt“ und den Namen auf der Admin-Seite; hält nichts auf.
const merken = ({id, name}) => after(() => benutztMerken(id, name).catch(() => null));

const lesend = cache(async () => pruefeZugang(await anfrage('GET')));

// Für Seiten. proxy.js hat schon geprüft; hierher kommt ohne Zugang nur, wer daran vorbeifragt.
export async function nutzer() {
	const z = await lesend();
	if (!z.ok) redirect('/anmelden');
	merken(z.user);
	return z.user;
}
export const verlangt = async () => (await nutzer()).id;

// Für den Gruß auf dem Ladebildschirm, bevor die Seite fertig ist. Ohne Zugang kein Name und keine Umleitung.
export const bekannterName = async () => {
	const z = await lesend();
	return z.ok ? z.user.name : null;
};

// Für Seiten nur für Admins: Andere sehen eine 404, als gäbe es die Seite nicht.
export async function verlangtAdmin() {
	const {id, role} = await nutzer();
	if (role !== 'admin') notFound();
	return id;
}

// Für Aktionen: Ohne Zugang geschieht nichts, auch keine Umleitung. Sonst wäre die Eingabe weg.
class KeinZugang extends Error {}
async function nutzerDerAktion() {
	const z = await pruefeZugang(await anfrage('POST'));
	if (!z.ok) throw new KeinZugang(z.error);
	merken(z.user);
	return z.user;
}
export const verlangtAktion = async () => (await nutzerDerAktion()).id;
export async function verlangtAdminAktion() {
	const {id, role} = await nutzerDerAktion();
	if (role !== 'admin') notFound();
	return id;
}
// Hülle um jede Aktion. {keinZugang: true} heißt: nichts getan. Der Browser erneuert und wiederholt einmal (aktion.js).
export const mitZugang = (aktion) => async (...werte) => {
	try {
		return await aktion(...werte);
	} catch (e) {
		if (e instanceof KeinZugang) return {keinZugang: true};
		throw e;
	}
};

// Der Kurzbefehl weist sich mit "Authorization: Bearer <code>" aus. Der Code gilt nur für /api/reise.
export async function personMitCode() {
	const kopf = (await headers()).get('authorization') || '';
	const code = kopf.toLowerCase().startsWith('bearer ') ? kopf.slice(7).trim() : '';
	return langGenug(code) ? personZuHash(hex(code)) : null;
}

// Ein neuer Code ersetzt den alten.
export async function kurzbefehlCode(wer) {
	const code = neuerCode();
	await zugaengeLoeschen(wer, 'kurzbefehl');
	await zugangAnlegen(hex(code), wer, 'kurzbefehl');
	return code;
}

// Der Takt-Aufruf des Zeitgebers trägt das Geheimnis, das Vercel für automatische Aufrufe erzeugt.
export async function istZeitgeber() {
	const geheim = process.env.VERCEL_AUTOMATION_BYPASS_SECRET || process.env.TAKT_GEHEIMNIS;
	const wert = (await headers()).get('x-vercel-protection-bypass');
	return Boolean(geheim && wert && timingSafeEqual(hash(geheim), hash(wert)));
}
