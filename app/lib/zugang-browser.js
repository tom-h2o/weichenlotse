// Der Zugang im Browser: Er gilt eine Stunde und wird hier still erneuert, an einer Stelle für die ganze App. Nur die
// Seite /anmelden nutzt den PforteProvider des Pakets. Anders als pforteFetch unterscheidet dieser Baustein „abgemeldet“
// von „gerade nicht prüfbar“. Herkunft: Baustein pforte-offline aus dem Skill login-pforte.
import {signOut} from 'pforte-auth/react';

// grund: 'abgemeldet' | 'gesperrt' (nicht freigeschaltet) | 'unklar' (Pforte oder Netz antwortet nicht)
export class ZugangFehler extends Error {
	constructor(grund) {
		super(`Kein Zugang: ${grund}`);
		this.grund = grund;
	}
}

const FRIST_MS = 15_000;
const ALLE_MS = 5 * 60_000;

// Kommt aus /api/me: null beim Testnutzer, undefined solange unbekannt.
let pforteUrl;
let erneuerung;
let geht = false;

// Glaubt nur Antworten von /api/me selbst, nicht einem Zwischenserver an seiner Stelle.
async function ich() {
	try {
		const antwort = await fetch('/api/me', {cache: 'no-store', signal: AbortSignal.timeout(FRIST_MS)});
		const {pforteUrl: url} = await antwort.json();
		if ([200, 401, 403].includes(antwort.status) && (url === null || /^https?:\/\//.test(url))) {
			pforteUrl = url;
			return antwort.status;
		}
	} catch { /* kein Netz, zu langsam oder kein JSON */ }
	return 0;
}

async function neuHolen() {
	if (pforteUrl === undefined) await ich();
	if (!pforteUrl) return 'unklar';
	try {
		const {status} = await fetch(`${pforteUrl}/api/token`, {method: 'POST', credentials: 'include', signal: AbortSignal.timeout(FRIST_MS)});
		return status === 204 ? 'ok' : status === 401 ? 'abgemeldet' : 'unklar';
	} catch {
		return 'unklar';
	}
}

// Alle, die gleichzeitig einen neuen Zugang brauchen, teilen sich eine Anfrage.
function erneuern() {
	// Während des Abmeldens könnte die Antwort den Zugang wieder setzen.
	if (geht && !erneuerung) return Promise.resolve('unklar');
	return erneuerung ??= neuHolen().finally(() => { erneuerung = undefined; });
}

// 'ok', 'abgemeldet', 'gesperrt' oder 'unklar'. Erneuert vorher still.
export async function zugangStand() {
	let status = await ich();
	// Auch bei 403: Die Freischaltung kann jünger sein als der Zugang.
	if (status === 401 || status === 403) {
		const ergebnis = await erneuern();
		if (ergebnis !== 'ok') return ergebnis;
		status = await ich();
	}
	return {200: 'ok', 401: 'abgemeldet', 403: 'gesperrt'}[status] ?? 'unklar';
}

async function absageGrund(antwort) {
	if (antwort.status === 401) return 'abgemeldet';
	if (antwort.status !== 403 && antwort.status !== 503) return null;
	const {error} = await antwort.clone().json().catch(() => ({}));
	return error === 'no_access' ? 'gesperrt' : error === 'unreachable' ? 'unklar' : null;
}

// Wie fetch, für die eigenen Schnittstellen: erneuert den Zugang und wiederholt genau einmal, sonst ZugangFehler.
export async function eigenerAbruf(adresse, init) {
	const antwort = await fetch(adresse, init);
	const grund = await absageGrund(antwort);
	if (!grund) return antwort;
	if (grund === 'unklar') throw new ZugangFehler(grund);
	const ergebnis = await erneuern();
	if (ergebnis !== 'ok') throw new ZugangFehler(ergebnis);
	init?.signal?.throwIfAborted();
	const zweite = await fetch(adresse, init);
	const immerNoch = await absageGrund(zweite);
	if (immerNoch) throw new ZugangFehler(immerNoch);
	return zweite;
}

// Ruft eine Server-Aktion auf. Ohne Zugang hat sie nichts getan: erneuern und genau einmal wiederholen.
export async function ausfuehren(aktion, ...werte) {
	const ergebnis = await aktion(...werte);
	if (!ergebnis?.keinZugang) return ergebnis;
	const stand = await zugangStand();
	if (stand !== 'ok') throw new ZugangFehler(stand);
	const zweites = await aktion(...werte);
	if (zweites?.keinZugang) throw new ZugangFehler('unklar');
	return zweites;
}

// Meldet in diesem Browser von allen 040labs-Apps ab und öffnet die Pforte. Wirft, wenn das nicht klappt.
export async function abmelden() {
	geht = true;
	try {
		await erneuerung;
		await signOut();
	} catch (e) {
		geht = false;
		throw e;
	}
}

// So merkt sich pforte-auth je Tab, dass es schon zur Pforte geschickt hat, als Schutz vor einer Schleife. Löschen kann es
// ihn nur mit seinem PforteProvider, und den gibt es nur auf /anmelden. Bliebe er nach dem Login stehen, hieße es am Ende
// der nächsten Sitzung erst „Du bist nicht angemeldet“, statt gleich zur Pforte zu führen.
const MERKER = 'pforte-auth:redirected';
async function merkerLoeschen() {
	try {
		if (sessionStorage.getItem(MERKER) && await zugangStand() === 'ok') sessionStorage.removeItem(MERKER);
	} catch { /* kein Speicher, kein Merker */ }
}

// Hält den Zugang frisch, solange die App sichtbar ist. Liefert die Funktion zum Beenden.
export function frischHalten() {
	void merkerLoeschen();
	const pruefen = () => { if (document.visibilityState === 'visible' && !geht) void zugangStand(); };
	const uhr = setInterval(pruefen, ALLE_MS);
	document.addEventListener('visibilitychange', pruefen);
	return () => { clearInterval(uhr); document.removeEventListener('visibilitychange', pruefen); };
}
