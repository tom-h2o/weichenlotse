// Einladungen: Wer den Link einlöst, ist danach diese Person, mit ihren Reisen und Rechten.
// Für einen vergebenen Namen darf ihn deshalb nur die Person selbst (weiteres Gerät) oder ein Admin erzeugen.
import {istAdmin} from './admin.js';
import {hex, neuerCode, personen} from './codes.js';
import {nameVergeben, einladungAnlegen, einladungLoeschen} from './speicher.js';

const klein = (name) => String(name).trim().toLowerCase();

async function darfEinladen(von, fuer) {
	if (klein(von) === klein(fuer) || istAdmin(von)) return true;
	// Admins und fest eingetragene Personen sind geschützt, auch wenn sie die App noch nie benutzt haben.
	if (istAdmin(fuer) || personen().some((p) => klein(p.name) === klein(fuer))) return false;
	return !await nameVergeben(fuer, von);
}

// Der Link gilt einmal und sieben Tage und ersetzt einen offenen für dieselbe Person. null: Der Name ist vergeben.
export async function einladen(von, fuer) {
	if (!await darfEinladen(von, fuer)) return null;
	const token = neuerCode();
	await einladungLoeschen(fuer);
	await einladungAnlegen(hex(token), fuer, von, 7);
	return token;
}

export const NAME_VERGEBEN = 'Diesen Namen gibt es schon. Einen Link für ein weiteres Gerät erzeugt die Person selbst oder ein Admin.';
