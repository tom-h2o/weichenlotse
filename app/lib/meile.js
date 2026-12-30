// Die Regeln der letzten Meile: Bus, Straßenbahn und U-Bahn nur am Ende einer Reise und nur ab dem Übergabebahnhof,
// an dem der letzte Zug ankommt. Rein, ohne Netz. Reisen ohne solchen Abschnitt berührt nichts davon.
import {gleicherHalt} from './quellen.js';
import {istStadt} from './verkehr.js';
import {mitFuss, tagOrt} from './zeit.js';

// Länger zu Fuß geht nach dem letzten Bus niemand freiwillig: Solche Verbindungen fallen weg.
export const FUSS_AM_ENDE_BIS_MIN = 15;

// Wo die letzte Meile beginnt: das zusammenhängende Stück aus Bus, Straßenbahn und U-Bahn am Ende. Ein Bus davor, etwa
// zum ersten Zug, ist keine letzte Meile. -1: keine.
export function meileAb(abschnitte) {
	const i = (abschnitte ?? []).findLastIndex((a) => !istStadt(a)) + 1;
	return i < (abschnitte?.length ?? 0) ? i : -1;
}

// Hat die Reise eine letzte Meile? Auch, wenn sie nach einer Wahl gerade ohne Bus auskommt, oder wenn vom letzten Zug
// nur ein Fußweg zur Haltestelle führt: Auch dann kann der Bus die Alternative sein.
export const mitBus = (reise) => [reise?.abschnitte, reise?.planUrsprung].some((plan) => meileAb(plan) >= 0 || plan?.at(-1)?.fussDanachMin > 0);

// Der Bahnhof, an dem die letzte Meile beginnt: aus der gebuchten Fahrt, damit er nach einer Wahl gleich bleibt.
export function uebergabe(reise) {
	for (const plan of [reise?.planUrsprung, reise?.abschnitte]) {
		const i = meileAb(plan);
		if (i >= 0) return i > 0 ? plan[i - 1].nach : plan[0].von;
		if (plan?.at(-1)?.fussDanachMin > 0) return plan.at(-1).nach;
	}
	return null;
}

// Endet die Verbindung mit höchstens 15 Minuten Fußweg, und kommt nach einem Bus kein Zug mehr?
export function nurAmEnde(abschnitte) {
	const i = abschnitte.findIndex(istStadt);
	return (abschnitte.at(-1)?.fussDanachMin ?? 0) <= FUSS_AM_ENDE_BIS_MIN && (i < 0 || abschnitte.slice(i).every(istStadt));
}

// Darf diese Verbindung (Form der Suche) die Reise fortsetzen? start: der Halt, ab dem gesucht wurde. aufMeile: Man
// sitzt oder steht schon hinter dem Übergabebahnhof; dann zählt jede Haltestelle.
export function meileErlaubt(abschnitte, {start, uebergabe: ort, aufMeile = false}) {
	if (!nurAmEnde(abschnitte)) return false;
	const i = abschnitte.findIndex(istStadt);
	if (i < 0) return true;
	if (i === 0) return aufMeile || gleicherHalt(start, ort);
	return gleicherHalt({id: abschnitte[i - 1].nachId, name: abschnitte[i - 1].nach}, ort);
}

// Wo man auf Abschnitt i wartet. Führt ein Fußweg dorthin, ist es der Ausstieg davor: Ab dort zählt der Weg.
export function wartetIn(abschnitte, i) {
	const a = abschnitte[i];
	// „Ich bin woanders“ am Bahnhof, und der Bus fährt ein Stück entfernt ab: Gewartet wird am genannten Bahnhof.
	if (a.korrektur && a.wartet) return {id: a.wartet.id, name: a.wartet.name};
	return i > 0 && !a.korrektur && (istStadt(a) || a.fussMin > 0) ? abschnitte[i - 1].nach : a.von;
}

// Der Start einer Suche mit Bussen: Koordinaten, damit der Weg zur Haltestelle mitkommt. Sonst die Halt-ID.
// halte: alle Halte mit ort, die gerade bekannt sind (Zugläufe, gespeicherter Plan).
export const suchStart = (halt, halte) => (halte ?? []).find((h) => h?.ort && gleicherHalt(h, halt))?.ort ?? halt.id;

// Die Haltestellen, an denen man auf dieser Reise in Bus, Straßenbahn oder U-Bahn ein- oder aussteigt.
export const haltestellen = (reise) => [reise?.abschnitte, reise?.planUrsprung].flatMap((a) => a ?? []).filter(istStadt).flatMap((a) => [a.von, a.nach]);

// Der Start einer Suche auf einer Reise mit letzter Meile: Koordinaten nur, wo ein Bus der erste Abschnitt sein darf (am
// Übergabebahnhof und dahinter). Sonst die Halt-ID wie bei jeder Zugreise: Ab Koordinaten rechnet die Auskunft auch vor
// einem Zug einen Fußweg und ließe die nächsten Minuten aus.
export function suchOrt(halt, reise, laeufe) {
	return [uebergabe(reise), ...haltestellen(reise), ...reise.abschnitte.map((a) => a.wartet)].some((h) => gleicherHalt(h, halt)) ? suchStart(halt, halteVon(reise, laeufe)) : halt.id;
}

// Die Züge vor der letzten Meile, der letzte ohne den Fußweg danach.
export function zugteil(abschnitte) {
	const i = meileAb(abschnitte);
	const zuege = i < 0 ? abschnitte : abschnitte.slice(0, i);
	if (!zuege.at(-1)?.fussDanachMin) return zuege;
	const {fussDanachMin, ...letzter} = zuege.at(-1);
	return [...zuege.slice(0, -1), letzter];
}

// Alle Halte einer Reise und ihrer Zugläufe, für suchStart.
export const halteVon = (reise, laeufe) => [
	...(laeufe ?? []).flatMap((l) => l?.halte ?? []), reise?.startHalt, reise?.zielHalt,
	...[...(reise?.abschnitte ?? []), ...(reise?.planUrsprung ?? [])].flatMap((a) => [a.von, a.nach]),
].filter(Boolean);

// Die Ankunft am Ziel mit dem Fußweg am Ende: laut Prognose und laut Plan.
export const ankunftAmZiel = (letzter) => mitFuss(letzter.an ?? letzter.planAn, letzter.fussDanachMin);
export const planAnkunft = (letzter) => mitFuss(letzter.planAn, letzter.fussDanachMin);

export const letzterZug = (abschnitte) => (abschnitte ?? []).findLast((a) => !istStadt(a)) ?? null;

// Der Betriebstag: Was vor 4 Uhr fährt, gehört noch zum Vortag.
export const betriebstag = (iso) => tagOrt(new Date(iso).getTime() - 4 * 3600_000);
