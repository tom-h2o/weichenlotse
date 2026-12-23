// Die Live-Abrufe einer Korrektur, für die Seite „Ich bin woanders“ und ihre Aktionen dieselben. Nicht rein: Netz
// (quellen.js) und Tagesbudget (speicher.js). Die Regeln stehen in woanders.js.
import {messen, abfahrten, zuglauf, haltSuchen, verbindungen} from './quellen.js';
import {suchenZaehlen} from './speicher.js';
import {korrekturQuelle, QuelleFehler} from './woanders.js';

// Die Quelle einer Korrektur zur Reise: Verbindungen suchen zum Zielhalt. fristMs: was vom Zeitrahmen der Aktion für die
// Abrufe bleibt (korrekturZeit); ohne die volle Frist.
export const quelleFuer = (reise, {fristMs} = {}) =>
	korrekturQuelle({messen, suchenZaehlen, abfahrten, zuglauf, haltSuchen, verbindungen}, reise.zielHalt, fristMs == null ? {} : {fristMs});

// Führt die Live-Abrufe aus. Antwortet die Quelle nicht (QuelleFehler): beiFehler.
export async function live(fn, beiFehler = 'fehler') {
	try {
		return await fn();
	} catch (e) {
		if (e instanceof QuelleFehler) return beiFehler;
		throw e;
	}
}
