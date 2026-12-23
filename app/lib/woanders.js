// „Ich bin woanders“: aus der Korrektur des Standorts die passende Fahrt wählen. Rein: ohne Netz und Datenbank.
import {gleicherHalt} from './quellen.js';
import {zugSchluessel} from './rueckfrage.js';

export const FENSTER_ZURUECK_MIN = 90;
export const FENSTER_VOR_MIN = 10;
export const FENSTER_MAX_ZURUECK_MIN = 180;
// So nah am Einstieg muss ein Halt des Zuglaufs liegen, damit seine Planabfahrt ihn ausweist.
const EINSTIEG_NAH_KM = 1;
const ms = (t) => new Date(t).getTime();
const abfahrt = (e) => ms(e.ab ?? e.planAb);

// Luftlinie zwischen zwei Orten "lat,lon" (Haversine).
export function abstandKm(ortA, ortB) {
	const [a, b] = [ortA, ortB].map((o) => o.split(',').map((g) => Number(g) * Math.PI / 180));
	const h = Math.sin((b[0] - a[0]) / 2) ** 2 + Math.cos(a[0]) * Math.cos(b[0]) * Math.sin((b[1] - a[1]) / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Ab wann Abfahrten an diesem Halt zählen: ab der bekannten Ankunft dort, mindestens aber 90 min zurück,
// denn man kann mit einem früheren Zug eher da gewesen sein. Höchstens 3 h zurück, sonst wächst die Abfrage.
export function seitAm(lage, halt, jetzt) {
	const ankuenfte = (lage?.plan ?? []).filter((p) => p.an && gleicherHalt(p.nach, halt)).map((p) => ms(p.an));
	return Math.max(jetzt - FENSTER_MAX_ZURUECK_MIN * 60000, Math.min(jetzt - FENSTER_ZURUECK_MIN * 60000, ...ankuenfte));
}

// Der Bahnhof, an dem die App einen vermutet: der Abfahrtsbahnhof des aktuellen Abschnitts, nach dessen Ankunft
// der Ankunftsbahnhof.
export function vorbelegterHalt(reise, lage) {
	const p = lage?.plan?.[lage.aktuell];
	const halt = p?.status === 'fertig' ? p.nach : p?.von;
	return halt ? {id: halt.id, name: halt.name} : null;
}

// Die Abfahrten, die zur Eingabe passen: Zugname oder Zugnummer, nicht ausgefallen, abgefahren zwischen seit und
// jetzt + 10 min (der Zug kann noch stehen).
export function kandidaten(eintraege, eingabe, {seit, jetzt}) {
	const gesucht = zugSchluessel(eingabe)[0];
	if (!gesucht) return [];
	return eintraege
		.filter((e) => (zugSchluessel(e.zug).includes(gesucht) || zugSchluessel(e.nummer).includes(gesucht))
			&& !e.ausfall && abfahrt(e) >= ms(seit) && abfahrt(e) <= jetzt + FENSTER_VOR_MIN * 60000)
		.sort((a, b) => abfahrt(a) - abfahrt(b));
}

// Fährt der Zug vom Einstieg Richtung Ziel? Der nächste Halt muss näher am Ziel liegen als der Einstieg.
// lauf: Ergebnis von zuglauf. Ohne Koordinaten lässt sich das nicht sagen: true.
export function inRichtung(kandidat, lauf, haltOrt, zielOrt) {
	if (!haltOrt || !zielOrt) return true;
	const halte = lauf?.halte ?? [];
	// Der Einstieg im Zuglauf: unter den Halten mit derselben Planabfahrt der nächstgelegene. Liegt keiner davon nah,
	// der nächstgelegene überhaupt.
	const weit = halte.map((h) => h.ort ? abstandKm(h.ort, haltOrt) : Infinity);
	const naechste = (stellen) => stellen.reduce((best, j) => best < 0 || weit[j] < weit[best] ? j : best, -1);
	const alle = [...halte.keys()];
	let i = naechste(alle.filter((j) => halte[j].planAb && ms(halte[j].planAb) === ms(kandidat.planAb)));
	if (i < 0 || (halte[i].ort && weit[i] > EINSTIEG_NAH_KM)) {
		i = naechste(alle);
		if (!(weit[i] < Infinity)) return true;
	}
	const weiter = halte.slice(i + 1);
	if (!weiter.length) return false;
	const naechster = weiter.find((h) => h.ort);
	return !naechster || abstandKm(naechster.ort, zielOrt) < abstandKm(haltOrt, zielOrt);
}
