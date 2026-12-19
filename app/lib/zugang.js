// Zugang über einen langen Code pro Person. Kein Auth-Dienst.
//   ZUGANGSCODES = "thomas:<code>,charlotte:<code>"   trägt der Betreiber selbst in Vercel ein
//   PRUEFCODE    = "<code>"                           eigene Person "pruefer" nur zum Testen
import {cookies, headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {createHash, timingSafeEqual} from 'node:crypto';

const MIN_LAENGE = 16;
const COOKIE = 'zugang';
const hash = (s) => createHash('sha256').update(String(s)).digest();
const gleich = (a, b) => timingSafeEqual(hash(a), hash(b));

function personen() {
	const liste = String(process.env.ZUGANGSCODES || '').split(',').map((e) => e.trim()).filter(Boolean).map((e) => {
		const i = e.indexOf(':');
		return {name: e.slice(0, i).trim(), code: e.slice(i + 1).trim()};
	});
	if (process.env.PRUEFCODE) liste.push({name: 'pruefer', code: process.env.PRUEFCODE.trim()});
	return liste.filter((p) => p.name && p.code.length >= MIN_LAENGE);
}

export function personZuCode(code) {
	if (!code || String(code).length < MIN_LAENGE) return null;
	let treffer = null;
	for (const p of personen()) if (gleich(p.code, code)) treffer = p.name;
	return treffer;
}

// Wer fragt an: über das Cookie der Web-App oder über "Authorization: Bearer <code>" (Kurzbefehl).
export async function person() {
	const kopf = (await headers()).get('authorization') || '';
	const code = kopf.toLowerCase().startsWith('bearer ') ? kopf.slice(7).trim() : (await cookies()).get(COOKIE)?.value;
	return personZuCode(code);
}

export async function verlangt() {
	const p = await person();
	if (!p) redirect('/anmelden');
	return p;
}

export async function anmelden(code) {
	const p = personZuCode(String(code || '').trim());
	if (!p) return false;
	(await cookies()).set(COOKIE, String(code).trim(), {httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 400 * 24 * 3600, path: '/'});
	return true;
}

export const abmelden = async () => (await cookies()).delete(COOKIE);

// Der Takt-Aufruf des Zeitgebers trägt das Geheimnis, das Vercel für automatische Aufrufe erzeugt.
export async function istZeitgeber() {
	const geheim = process.env.VERCEL_AUTOMATION_BYPASS_SECRET || process.env.TAKT_GEHEIMNIS;
	const wert = (await headers()).get('x-vercel-protection-bypass');
	return Boolean(geheim && wert && gleich(geheim, wert));
}
