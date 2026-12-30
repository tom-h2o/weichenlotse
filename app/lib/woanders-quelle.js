// Die Live-Abrufe einer Korrektur, für die Seite „Ich bin woanders“ und ihre Aktionen dieselben. Nicht rein: Netz
// (quellen.js) und Tagesbudget (speicher.js). Die Regeln stehen in woanders.js.
import {messen, abfahrten, zuglauf, haltSuchen, verbindungen} from './quellen.js';
import {suchenZaehlen, suchenFrei} from './speicher.js';
import {mitBus, uebergabe, halteVon, haltestellen} from './meile.js';
import {nurNahverkehr} from './ticket.js';
import {woandersFehler, woandersKontingent} from './deutung.js';
import {korrekturQuelle, QuelleFehler, KORREKTUR_SEITE_FRIST_MS} from './woanders.js';

// Die Quelle einer Korrektur zur Reise: Verbindungen suchen zum Zielhalt. fristMs: was vom Zeitrahmen der Aktion für die
// Abrufe bleibt (korrekturZeit); ohne die volle Frist.
export const quelleFuer = (reise, {fristMs} = {}) =>
	korrekturQuelle({messen, suchenZaehlen, suchenFrei, abfahrten, zuglauf, haltSuchen, verbindungen}, reise.zielHalt, {
		nurNah: nurNahverkehr(reise),
		...(fristMs == null ? {} : {fristMs}),
		...(mitBus(reise) ? {meile: {uebergabe: uebergabe(reise), halte: halteVon(reise), haltestellen: haltestellen(reise)}} : {}),
	});

// Die Quelle für die Suchen der Seite selbst (Auswahl, Liste ab dem Bahnhof): immer mit KORREKTUR_SEITE_FRIST_MS, denn
// nach einer Aktion rendert die Seite noch in deren Anfrage.
export const seitenQuelle = (reise) => quelleFuer(reise, {fristMs: KORREKTUR_SEITE_FRIST_MS});

// Der Satz, wenn eine Suche nichts lieferte: Das Kontingent ist erst morgen wieder da, ein Ausfall oft gleich.
export const fehlerText = async () => await suchenFrei().catch(() => 1) > 0 ? woandersFehler : woandersKontingent;

// Führt die Live-Abrufe aus. Antwortet die Quelle nicht (QuelleFehler): beiFehler.
export async function live(fn, beiFehler = 'fehler') {
	try {
		return await fn();
	} catch (e) {
		if (e instanceof QuelleFehler) return beiFehler;
		throw e;
	}
}
