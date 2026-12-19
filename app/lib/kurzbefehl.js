// Fertig gebauter Kurzbefehl, über iCloud geteilt. Der Admin hinterlegt den Link auf /admin,
// er steht in der Tabelle einstellungen. Ohne Link bleibt nur die Anleitung zum Selbstbauen.
import {einstellung} from './speicher.js';

const MUSTER = /^https:\/\/(www\.)?icloud\.com\/shortcuts\/[A-Za-z0-9]+\/?$/;

// null: leer (Link entfernen), false: kein iCloud-Kurzbefehl, sonst der bereinigte Link.
export function pruefeLink(roh) {
	const link = String(roh ?? '').trim();
	if (!link) return null;
	return MUSTER.test(link) ? link : false;
}

export async function kurzbefehlLink() {
	const link = await einstellung('kurzbefehl').catch(() => null);
	return link && pruefeLink(link) ? link : null;
}
