// Die Beispielreise der Erklärung „So funktioniert’s“: erfunden, fest, ohne Netz und Datenbank. Die Daten haben die Form,
// in der quellen.js sie liefert (Zugläufe, Verbindungen, Tafeln der Bahn); was die Szenen zeigen, rechnen die echten
// Funktionen der App daraus (szenen.js).
//
// Gebucht: Sparpreis Stuttgart Hbf → Friedrichshafen Stadt, ICE 105 14:02 → Ulm 14:58, 12 min Umstieg, RE 4 15:10 → 16:24.
// Noch in Stuttgart wächst die Verspätung des ICE (+3, +9, +17). Ab Stuttgart fährt um 14:05 der IC 2263 nach Ulm, der
// den RE 4 um 15:10 noch erreicht; er kommt unterwegs 9 Minuten zu spät nach Ulm (Umstieg 2 min, die App fragt nach).
// Die gebuchte Fahrt reißt in Ulm (ICE an 15:15), weiter ginge es erst mit dem RE 4 um 16:10 (an 17:24).
import {ortszeit} from '../zeit.js';

// Alle Zeiten in deutscher Ortszeit an einem festen Tag.
export const T = (stunde, minute) => ortszeit(2027, 2, 3, stunde, minute).toISOString();
export const um = (stunde, minute) => new Date(T(stunde, minute)).getTime();
const plus = (iso, min) => iso && new Date(new Date(iso).getTime() + min * 60000).toISOString();

export const STUTTGART = {id: 'beispiel_de:08111:1', name: 'Stuttgart Hbf'};
export const ULM = {id: 'beispiel_de:08421:1', name: 'Ulm Hbf'};
export const FRIEDRICHSHAFEN = {id: 'beispiel_de:08435:1', name: 'Friedrichshafen Stadt'};

// Die gebuchten Züge, wie anlegen.js sie ablegt.
const ICE = {zug: 'ICE 105', fern: true, aufTicket: true, tripId: 'beispiel-ice105', von: STUTTGART, nach: ULM, planAb: T(14, 2), planAn: T(14, 58)};
const RE4 = {zug: 'RE 4', fern: false, aufTicket: true, tripId: 'beispiel-re4-1510', von: ULM, nach: FRIEDRICHSHAFEN, planAb: T(15, 10), planAn: T(16, 24)};

// Wann die Szenen spielen (die Runde, deren Lage sie zeigen).
export const ZEITEN = {
	unterwegs: um(13, 25),
	// Verspätung des ICE, wie die Bahn sie nacheinander meldet, je eine Runde.
	verspaetung: [{jetzt: um(13, 35), versp: 3}, {jetzt: um(13, 45), versp: 9}, {jetzt: um(13, 55), versp: 17}],
	alternativen: um(13, 55),
	// Im IC: Die Bahn erwartet ihn mit +9 in Ulm. Die Runde danach liegt nach der Abfahrt des RE 4.
	imIc: um(14, 45),
	rueckfrage: um(15, 11),
	// Die Runden, die die gebuchte Fahrt bis zum Ende mitführen (die letzte nach allen Ankünften).
	rueckblick: [um(15, 20), um(16, 30), um(17, 30)],
};
// Verspätung des ICE (alle Halte gleich) und des IC in Ulm.
export const ICE_VERSP = 17;
export const IC_VERSP_ULM = 9;

// Die Reise in der Form, in der sie gespeichert ist; ticket wie reise.ticket.
export function beispielReise() {
	const ticket = {art: 'sparpreis', ziel: null, planAn: RE4.planAn};
	const reise = {
		abschnitte: [ICE, RE4], planUrsprung: [ICE, RE4],
		startHalt: STUTTGART, zielHalt: FRIEDRICHSHAFEN, ankunft: RE4.planAn,
		ticket, zustand: {},
	};
	return {reise, ticket};
}

// ---------- Zugläufe (Form von zuglauf() in quellen.js) ----------

const halt = (h, planAn, planAb, versp = 0) => ({
	...h, planAn, an: plus(planAn, versp), planAb, ab: plus(planAb, versp), gleis: null, ausfall: false, echtzeit: true, ort: null,
});
const lauf = (zug, fern, halte) => ({zug, fern, halte, ausfall: false, echtzeit: true});

// versp: Verspätung des ICE an allen Halten.
export const laufIce = (versp = 0) => lauf('ICE 105', true, [halt(STUTTGART, null, T(14, 2), versp), halt(ULM, T(14, 58), null, versp)]);
export const laufRe4 = () => lauf('RE 4', false, [halt(ULM, null, T(15, 10)), halt(FRIEDRICHSHAFEN, T(16, 24), null)]);
export const laufRe4Spaeter = () => lauf('RE 4', false, [halt(ULM, null, T(16, 10)), halt(FRIEDRICHSHAFEN, T(17, 24), null)]);
// Der IC fährt pünktlich ab und kommt mit versp in Ulm an.
export const laufIc = (versp = 0) => lauf('IC 2263', true, [halt(STUTTGART, null, T(14, 5)), halt(ULM, T(14, 59), null, versp)]);

// ---------- Tafeln der Bahn (Form von tafelEintrag() in quellen.js) ----------

const eintrag = (zug, plan, versp) => ({
	zug, nummer: zug.match(/\d+/)[0], plan, zeit: plus(plan, versp), gleisPlan: null, gleis: null, zeitArt: 'PREVIEW', ausfall: false,
});
// Abfahrt am Einstieg und Ankunft am Ausstieg je Abschnitt, mit der Verspätung je Abschnitt (wie runde.js sie fragt).
export function tafeln(abschnitte, versp) {
	const abfahrten = {}, ankuenfte = {};
	abschnitte.forEach((a, i) => {
		abfahrten[i] = eintrag(a.zug, a.planAb, versp[i]?.ab ?? 0);
		ankuenfte[i] = eintrag(a.zug, a.planAn, versp[i]?.an ?? 0);
	});
	return {abfahrten, ankuenfte};
}

// ---------- Verbindungssuchen (Form von verbindungen() in quellen.js) ----------

const leg = (zug, tripId, fern, von, ab, nach, an) => ({
	zug, tripId, fern, von: von.name, vonId: von.id, nach: nach.name, nachId: nach.id,
	planAb: ab, ab, planAn: an, an, ausfall: false, echtzeit: true,
});
// Ab Stuttgart: der IC 2263 nach Ulm, dort der gebuchte RE 4.
export const AB_STUTTGART = [
	{abschnitte: [leg('IC 2263', 'beispiel-ic2263', true, STUTTGART, T(14, 5), ULM, T(14, 59)), leg('RE 4', RE4.tripId, false, ULM, T(15, 10), FRIEDRICHSHAFEN, T(16, 24))]},
];
// Ab Ulm: der gebuchte RE 4 und der nächste eine Stunde später. Schneller geht es ab Ulm nicht.
export const AB_ULM = [
	{abschnitte: [leg('RE 4', RE4.tripId, false, ULM, T(15, 10), FRIEDRICHSHAFEN, T(16, 24))]},
	{abschnitte: [leg('RE 4', 'beispiel-re4-1610', false, ULM, T(16, 10), FRIEDRICHSHAFEN, T(17, 24))]},
];
// Die Suchen einer Runde: je Ort die Verbindungen, gefunden zur Zeit der Runde.
export const suchen = (jetzt, orte = ['stuttgart', 'ulm']) => orte.map((o) => ({
	halt: o === 'stuttgart' ? STUTTGART : ULM, zeit: new Date(jetzt).toISOString(), verbindungen: o === 'stuttgart' ? AB_STUTTGART : AB_ULM,
}));
