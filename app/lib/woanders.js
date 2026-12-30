// „Ich bin woanders“: aus der Korrektur des Standorts die passende Fahrt wählen. Rein: ohne Netz und Datenbank.
import {gleicherHalt} from './quellen.js';
import {zugSchluessel, frageSchluessel, imFenster, FENSTER_VOR_MIN} from './rueckfrage.js';
import {abweichungVomGebuchten, erlaubnis, rechteVon, ersetztText, istFlix, SUCHE_ANZAHL, SUCHE_ANZAHL_BUS} from './lage.js';
import {ankunftAmZiel, meileErlaubt, nurAmEnde, suchStart} from './meile.js';
import {istStadt, stadtFelder} from './verkehr.js';
import {ersetzterFernzug, ohneZugbindung} from './ticket.js';

export const FENSTER_ZURUECK_MIN = 90;
export {FENSTER_VOR_MIN, imFenster};
export const FENSTER_MAX_ZURUECK_MIN = 180;
// So nah am Einstieg muss ein Halt des Zuglaufs liegen, damit seine Planabfahrt ihn ausweist.
const EINSTIEG_NAH_KM = 1;
// Um so viel muss der Zug nach dem Einstieg näher ans Ziel kommen (höchstens; bei nahem Ziel die Hälfte des Abstands).
const NAEHER_KM = 5;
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
			&& !e.ausfall && imFenster(e, {seit, jetzt}))
		.sort((a, b) => abfahrt(a) - abfahrt(b));
}

// Der Einstieg im Zuglauf: unter den Halten mit derselben Planabfahrt wie die Abfahrt der nächstgelegene. Liegt keiner
// davon nah, der nächstgelegene überhaupt. Ohne Koordinaten der Halt mit derselben Planabfahrt, sonst der gleiche Halt
// (halt). Nicht zu finden: -1.
export function einstiegIm(lauf, kandidat, haltOrt, halt = null) {
	const halte = lauf?.halte ?? [];
	const weit = halte.map((h) => h.ort && haltOrt ? abstandKm(h.ort, haltOrt) : Infinity);
	const naechste = (stellen) => stellen.reduce((best, j) => best < 0 || weit[j] < weit[best] ? j : best, -1);
	const alle = [...halte.keys()];
	let i = naechste(alle.filter((j) => halte[j].planAb && ms(halte[j].planAb) === ms(kandidat?.planAb)));
	if (i < 0 || (halte[i].ort && weit[i] > EINSTIEG_NAH_KM)) {
		i = naechste(alle);
		if (!(weit[i] < Infinity)) i = halt ? halte.findIndex((h) => (halt.id && h.id === halt.id) || gleicherHalt(h, halt)) : -1;
	}
	return i;
}

// Fährt der Zug vom Einstieg Richtung Ziel? Einer seiner Halte nach dem Einstieg muss dem Ziel deutlich näher kommen als
// der Einstieg: um 5 km, bei einem nahen Ziel um die Hälfte des Abstands. So zählt auch ein Zug, der erst einen Bogen
// fährt oder am nahen Ziel vorbei weiterfährt, und ein kurzer Sprung in der Stadt täuscht nicht.
// lauf: Ergebnis von zuglauf. Ohne Koordinaten lässt sich das nicht sagen: true. Endet der Zug am Einstieg: false.
export function inRichtung(kandidat, lauf, haltOrt, zielOrt) {
	if (!haltOrt || !zielOrt) return true;
	const halte = lauf?.halte ?? [];
	const i = einstiegIm(lauf, kandidat, haltOrt);
	if (i < 0) return true;
	const weiter = halte.slice(i + 1);
	if (!weiter.length) return false;
	const mitOrt = weiter.filter((h) => h.ort);
	if (!mitOrt.length) return true;
	const d0 = abstandKm(haltOrt, zielOrt);
	const dmin = Math.min(...mitOrt.map((h) => abstandKm(h.ort, zielOrt)));
	return dmin < d0 - Math.min(NAEHER_KM, d0 / 2);
}

// Der neue Plan nach der Korrektur: die fertigen Abschnitte bis zur aktuellen Stelle, danach die neuen (Format von
// uebernehmen). Der erste neue trägt die Markierung, mit der lib/lage.js dorthin keinen Umstieg rechnet. Was nach der
// aktuellen Stelle kommt, fällt weg, auch ein verpasster Anschluss, der inzwischen angekommen ist, und der Zug, in dem
// man laut App sitzt. Ausnahme: Ein Zug des Plans danach ist genau die gewählte Fahrt. Dann bleibt er, mit Ticket und
// Einstieg, und endet am Ausstieg der neuen Verbindung.
// wartet: {id, name, seit}, wenn man an einem Bahnhof steht und zum ersten Einstieg noch gehen muss.
export function korrekturPlan(reise, lage, neue, wartet = null) {
	const k = lage.plan.findLastIndex((p, i) => i <= lage.aktuell && p.status === 'fertig');
	const davor = reise.abschnitte.slice(0, k + 1);
	const [erster, ...rest] = neue;
	const marke = {korrektur: true, gewaehlt: true, ...(wartet && erster.fussMin > 0 ? {wartet} : {})};
	const drin = erster.tripId ? reise.abschnitte.find((a, i) => i > k && a.tripId === erster.tripId) : null;
	if (drin) {
		const gleicherAusstieg = gleicherHalt(drin.nach, erster.nach);
		const {fussDanachMin, ...fahrt} = drin;
		return [...davor, {...fahrt, ...stadtFelder(erster), nach: erster.nach, planAn: erster.planAn, gleisAn: gleicherAusstieg ? drin.gleisAn : null,
			...marke}, ...rest];
	}
	return [...davor, {...erster, ...marke}, ...rest];
}

// „Zurück zur gebuchten Verbindung“ anbieten? Ohne Korrektur wie bisher. Nach einer Korrektur nur, wenn der gebuchte Zug,
// zu dem es zurückginge (der erste, der vom aktuellen Plan abweicht), dort abfährt, wo der korrigierte Abschnitt beginnt.
// Weicht der Plan erst nach dem korrigierten Abschnitt ab, sitzt man im gebuchten Zug.
export function zurueckAnbieten(reise, lage) {
	const k = reise.abschnitte.findLastIndex((a) => a.korrektur);
	if (k < 0) return true;
	const ursprung = reise.planUrsprung ?? [];
	const d = abweichungVomGebuchten(reise.abschnitte, ursprung);
	if (d < 0) return true;
	return gleicherHalt(ursprung[Math.min(d, k)]?.von, reise.abschnitte[k].von);
}

// ---------- Weiterfahrt und Abrufe einer Korrektur ----------

// Höchstens so viele Zugläufe zur Richtung, so viele Suchen an den Halten der Fahrt, so viele Abrufe je Korrektur:
// 1 Abfahrten + 2 Zugläufe (+ 1 Ort des Ziels) + 1 Suche ab dem Einstieg + 2 Suchen an Halten der Fahrt.
export const ZUGLAEUFE_MAX = 2;
export const UEBER_ZUGLAUF_MAX = 2;
export const KORREKTUR_ABRUFE_MAX = 6;
const ankunft = (v) => ms(ankunftAmZiel(v.abschnitte.at(-1)));
// Die frühere von zwei Zeiten; ohne Zeit null.
const frueher = (...zeiten) => {
	const da = zeiten.filter(Boolean).map(ms);
	return da.length ? Math.min(...da) : null;
};
const amHalt = (h) => frueher(h.an, h.planAn) ?? frueher(h.ab, h.planAb);

// Ein Abschnitt im Format von uebernehmen: aus verbindungen() (von/vonId) oder aus einer Option der Lage (von als Halt).
export function neuerAbschnitt(a) {
	const halt = (h, id) => h && typeof h === 'object' ? {id: h.id ?? null, name: h.name} : {id: id ?? null, name: h};
	return {
		zug: a.zug, fern: Boolean(a.fern), tripId: a.tripId ?? null, von: halt(a.von, a.vonId), nach: halt(a.nach, a.nachId),
		planAb: a.planAb, planAn: a.planAn, gleisAb: null, gleisAn: null, aufTicket: false, gewaehlt: true,
		...stadtFelder(a),
	};
}

// Was das Ticket an einer Verbindung (Format von verbindungen()) erlaubt: dieselbe Prüfung, mit der berechne die
// Alternativen markiert, mit dem Stand der Zugbindung dieser Lage. {erlaubt, vermerk, ersetzt}
// ersetzt: der gebuchte Fernzug, an dessen Stelle sie nur Regionalzüge nimmt; mit Deutschlandticket (dticket) ist das egal.
export function erlaubtFuer(reise, lage, dticket = false) {
	const rechte = {...rechteVon(reise, lage.plan, lage.aktuell), ticketstand: lage.ticket?.zustand ?? 'gilt'};
	const gebunden = !dticket && !ohneZugbindung(reise.ticket) && rechte.ticketstand !== 'aufgehoben';
	return (v) => {
		const abschnitte = v.abschnitte.map(neuerAbschnitt);
		const recht = erlaubnis({ausstieg: null, abschnitte}, rechte);
		const ersetzt = gebunden && recht.erlaubt ? ersetzterFernzug(reise, lage.plan.slice(lage.aktuell), abschnitte) : null;
		return ersetzt ? {...recht, vermerk: ersetztText(ersetzt), ersetzt} : recht;
	};
}

// Die Weiterfahrt ab der Fahrt: unter den Verbindungen, deren erster Zug die Fahrt ist, die früheste, die das Ticket
// erlaubt, sonst die früheste überhaupt. Ohne solche Verbindung null. erlaubt(v): Wahrheitswert oder {erlaubt}.
export function weiterAb(verbindungen, tripId, erlaubt) {
	const passend = (verbindungen ?? [])
		.filter((v) => v.abschnitte?.[0]?.tripId === tripId && !v.abschnitte.some((a, i) => a.ausfall || (i > 0 && istFlix(a.zug))))
		.sort((a, b) => ankunft(a) - ankunft(b));
	const gilt = (v) => { const e = erlaubt(v); return typeof e === 'object' ? Boolean(e?.erlaubt) : Boolean(e); };
	return passend.find((v) => gilt(v) && !erlaubt(v).ersetzt) ?? passend.find(gilt) ?? passend[0] ?? null;
}

// Kennt die Suche ab dem Einstieg die Fahrt nicht als ersten Zug (sie wird überholt), fährt man mit ihr bis zu einem
// ihrer nächsten Halte und sucht von dort. Es gilt der Halt, dessen Suche die früheste Ankunft am Ziel liefert; eine
// Verbindung zählt, wenn sie nach der Ankunft der Fahrt dort abfährt oder in der Fahrt weitergeht. Höchstens max Suchen.
// Ohne Ergebnis bis zum Endhalt: {bisIndex: letzter Halt, verbindung: null}. Ohne Halt nach dem Einstieg null.
// lauf: Zuglauf mit tripId; suchenJeHalt(halt, index): Verbindungen ab dem Halt zum Ziel.
export async function ueberZuglauf(lauf, abHaltIndex, suchenJeHalt, max = UEBER_ZUGLAUF_MAX) {
	const halte = lauf?.halte ?? [];
	if (abHaltIndex < 0) return null;
	const danach = [...halte.keys()].filter((j) => j > abHaltIndex && !halte[j].ausfall);
	if (!danach.length) return null;
	// Gesucht wird ab der Ankunft der Fahrt am Halt: ohne Zeit dort nicht.
	const stellen = danach.filter((j) => amHalt(halte[j]) != null).slice(0, Math.max(0, max));
	const ergebnisse = await Promise.all(stellen.map((j) => suchenJeHalt(halte[j], j)));
	let beste = null;
	stellen.forEach((j, n) => {
		const h = halte[j];
		const da = amHalt(h);
		for (const v of ergebnisse[n] ?? []) {
			const erster = v.abschnitte?.[0];
			if (!erster || v.abschnitte.some((a) => a.ausfall)) continue;
			const imZug = Boolean(lauf.tripId) && erster.tripId === lauf.tripId;
			if (!imZug && ms(erster.ab ?? erster.planAb) < da) continue;
			if (!beste || ankunft(v) < ankunft(beste.verbindung)) beste = {bisIndex: j, verbindung: v};
		}
	});
	return beste ?? {bisIndex: danach.at(-1), verbindung: null};
}

// Die neuen Abschnitte ab der gewählten Fahrt, für korrekturPlan. Erst die Suche ab dem Einstieg zur Abfahrt der Fahrt
// (weiterAb), sonst über den Zuglauf (ueberZuglauf). fahrt: {zug, tripId, ab, planAb, ort}; halt: Einstieg {id, name};
// lauf: Zuglauf der Fahrt, wenn schon geholt. Lässt sich nichts bauen (Einstieg nicht im Zuglauf): null.
// quelle: korrekturQuelle oder gleichwertig; ein Fehler der Quelle wirft.
export async function weiterMitFahrt(quelle, {fahrt, halt, lauf = null, erlaubt}) {
	const ab = frueher(fahrt.ab, fahrt.planAb);
	if (ab == null) return null;
	const v = weiterAb(await quelle.verbindungen(halt.id, ab), fahrt.tripId, erlaubt);
	if (v) return v.abschnitte.map(neuerAbschnitt);
	const l = {...(lauf ?? await quelle.zuglauf(fahrt.tripId)), tripId: fahrt.tripId};
	const i = einstiegIm(l, fahrt, fahrt.ort, halt);
	const max = Math.min(UEBER_ZUGLAUF_MAX, quelle.rest ?? UEBER_ZUGLAUF_MAX);
	const r = i < 0 ? null : await ueberZuglauf(l, i, (h) => quelle.verbindungen(h.id, amHalt(h), {halt: h, imBus: istStadt(l)}), max);
	if (!r) return null;
	const [erster, ...rest] = r.verbindung?.abschnitte ?? [];
	// Geht die Verbindung in der Fahrt weiter, ist das ein Abschnitt: bis zu deren Ausstieg.
	const weiterImZug = erster?.tripId === fahrt.tripId;
	const ein = l.halte[i], bis = l.halte[r.bisIndex];
	const zug = neuerAbschnitt({zug: l.zug ?? fahrt.zug, art: l.art, fern: l.fern, tripId: fahrt.tripId, fussDanachMin: weiterImZug ? erster.fussDanachMin : null, von: {id: ein.id, name: ein.name},
		nach: weiterImZug ? {id: erster.nachId, name: erster.nach} : {id: bis.id, name: bis.name},
		planAb: ein.planAb ?? fahrt.planAb, planAn: weiterImZug ? erster.planAn : bis.planAn ?? bis.planAb});
	return [zug, ...(weiterImZug ? rest : r.verbindung?.abschnitte ?? []).map(neuerAbschnitt)];
}

// Die Fahrten zur Eingabe, die im Fenster am Halt abgefahren sind und in Richtung Ziel fahren, nach Abfahrt sortiert.
// Die Richtung kommt aus dem Zuglauf, höchstens ZUGLAEUFE_MAX, zuerst für die Fahrten nahe an jetzt. Eine Fahrt mit
// derselben Richtungsangabe wie eine geprüfte, oder deren Richtungsangabe ein späterer Halt einer geprüften ist, fährt
// wie diese. Was sich so nicht prüfen lässt, bleibt zur Wahl (geprueft: false). Den Ort des Ziels liefert ziel.ort,
// sonst ein Zuglauf, sonst einmal haltSuchen. Rückgabe: [{...Abfahrt, lauf (wenn geholt, sonst null), geprueft}].
export async function fahrtenSuchen(quelle, {eingabe, halt, ziel, seit, jetzt}) {
	const liste = kandidaten(await quelle.abfahrten(halt.id, seit), eingabe, {seit, jetzt})
		.filter((k, n, alle) => alle.findIndex((x) => x.tripId === k.tripId) === n);
	if (!liste.length) return [];
	const geholt = [];
	const wie = new Map();
	const fahrtWie = (k) => geholt.find((g) => k.richtung && (k.richtung === g.k.richtung
		|| (g.i >= 0 && g.lauf.halte.slice(g.i + 1).some((h) => gleicherHalt(h, {name: k.richtung})))));
	for (const k of [...liste].sort((a, b) => Math.abs(abfahrt(a) - jetzt) - Math.abs(abfahrt(b) - jetzt))) {
		const g = fahrtWie(k);
		if (g) wie.set(k.tripId, g);
		else if (geholt.length < ZUGLAEUFE_MAX) {
			const lauf = await quelle.zuglauf(k.tripId);
			geholt.push({k, lauf, i: einstiegIm(lauf, k, k.ort, halt)});
		}
	}
	let zielOrt = ziel?.ort ?? geholt.flatMap((g) => g.lauf?.halte ?? []).find((h) => h.ort && gleicherHalt(h, ziel))?.ort ?? null;
	if (!zielOrt && geholt.length && ziel?.name) zielOrt = (await quelle.haltSuchen(ziel.name))?.ort ?? null;
	for (const g of geholt) g.richtig = inRichtung(g.k, g.lauf, g.k.ort, zielOrt);
	return liste.flatMap((k) => {
		const eigen = geholt.find((g) => g.k === k);
		const g = eigen ?? wie.get(k.tripId);
		if (g && !g.richtig) return [];
		return [{...k, lauf: eigen?.lauf ?? null, geprueft: Boolean(g)}];
	});
}

// Eine Fahrt aus der Auswahl, mit ihrem Zuglauf nachgeprüft: Sie hält am Halt, fährt dort im Fenster ab und in
// Richtung Ziel (Ort des Ziels aus ziel.ort oder dem Zuglauf; ohne ihn gilt die Richtung), und weder sie noch der Halt
// fällt aus. Sonst null.
// planAb und ort: die angetippte Abfahrt (fahrtHinweis). Im Zuglauf kann der Halt anders heißen und eine andere Id haben
// als der gesuchte Bahnhof („Hauptbahnhof (tief)“); damit findet ihn einstiegIm wie fahrtenSuchen. Mit ort muss der Halt
// nah daran liegen; hat er keinen Ort, muss er der gesuchte sein.
export function fahrtAmHalt(lauf, halt, {seit, jetzt, ziel, tripId, planAb = null, ort = null}) {
	if (!lauf || lauf.ausfall) return null;
	const halte = lauf.halte ?? [];
	const h = halte[einstiegIm(lauf, {planAb}, ort, halt)];
	if (!h || h.ausfall || !imFenster(h, {seit, jetzt})) return null;
	if (ort && !(h.ort ? abstandKm(h.ort, ort) <= EINSTIEG_NAH_KM : (halt.id && h.id === halt.id) || gleicherHalt(h, halt))) return null;
	const fahrt = {zug: lauf.zug, ...stadtFelder(lauf), tripId, planAb: h.planAb, ab: h.ab, ort: h.ort ?? null};
	const zielOrt = ziel?.ort ?? halte.find((x) => x.ort && gleicherHalt(x, ziel))?.ort ?? null;
	return inRichtung(fahrt, lauf, fahrt.ort, zielOrt) ? fahrt : null;
}

// Die versteckten Felder einer Zeile der Auswahl: Planabfahrt (ISO-Zeit) und Ort "lat,lon" der gelisteten Abfahrt.
// Kommen vom Client: Was nicht so aussieht, gilt nicht (null).
const ISO_ZEIT = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,6})?)?(Z|[+-]\d\d:\d\d)$/;
const ORT = /^(-?\d{1,2}(?:\.\d{1,15})?),(-?\d{1,3}(?:\.\d{1,15})?)$/;
export function fahrtHinweis(planAb, ort) {
	const t = String(planAb ?? '');
	const o = String(ort ?? '');
	const [, lat, lon] = ORT.exec(o) ?? [];
	return {
		planAb: ISO_ZEIT.test(t) && !Number.isNaN(Date.parse(t)) ? t : null,
		ort: lat != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? o : null,
	};
}

// Fehler der Quelle während einer Korrektur: Die Aktion sagt das, der Plan bleibt.
export class QuelleFehler extends Error {}

// Der Zeitrahmen einer ganzen Korrektur (Seite und Blatt: maxDuration 60 s): erst eine Runde, höchstens
// KORREKTUR_RUNDE_MS, dann die Abrufe, höchstens KORREKTUR_FRIST_MS, dann Speichern und die zweite Runde, für die
// KORREKTUR_NACHRUNDE_MS bleiben. Alles zusammen höchstens KORREKTUR_GESAMT_MS, gemessen ab dem Aufruf der Aktion.
// Die zweite Runde selbst wird nicht begrenzt: Reicht die Zeit nicht für sie, wird gar nicht gespeichert.
export const KORREKTUR_GESAMT_MS = 55_000;
export const KORREKTUR_RUNDE_MS = 20_000;
export const KORREKTUR_NACHRUNDE_MS = 20_000;
// Leitet eine Aktion um, rendert Next die Seite dort noch in derselben Anfrage. Sucht diese Seite live (die Auswahl, die
// Verbindungen ab dem Bahnhof), dann mit eigener, kürzerer Frist KORREKTUR_SEITE_FRIST_MS, auch direkt aufgerufen. Für das
// Laden der Seite sonst (Anmeldung, Reise, Lage) bleiben KORREKTUR_SEITE_RAND_MS.
export const KORREKTUR_SEITE_FRIST_MS = 15_000;
export const KORREKTUR_SEITE_RAND_MS = 5_000;
// start: Date.now() beim Aufruf der Aktion. rundeMs: wie lange die erste Runde noch dauern darf; fristMs: die Frist für
// die Abrufe (0: keine mehr beginnen); speichernErlaubt: Es bleibt genug Zeit für die zweite Runde; seiteErlaubt: Es bleibt
// genug Zeit, um zu einer Seite umzuleiten, die live sucht.
export function korrekturZeit({start, jetzt}) {
	const vergangen = Math.max(0, jetzt - start);
	const frei = KORREKTUR_GESAMT_MS - KORREKTUR_NACHRUNDE_MS - vergangen;
	return {
		rundeMs: Math.max(0, Math.min(KORREKTUR_RUNDE_MS, frei)),
		fristMs: Math.max(0, Math.min(KORREKTUR_FRIST_MS, frei)),
		speichernErlaubt: frei >= 0,
		seiteErlaubt: KORREKTUR_GESAMT_MS - vergangen >= KORREKTUR_SEITE_FRIST_MS + KORREKTUR_SEITE_RAND_MS,
	};
}

// Wartet höchstens ms auf versprechen, sonst ergibt es sonst. Das Versprechen läuft weiter, sein Ergebnis zählt nicht.
export function mitFrist(versprechen, ms, sonst = null) {
	let uhr;
	const um = new Promise((ja) => { uhr = setTimeout(() => ja(sonst), Math.max(0, ms)); });
	return Promise.race([versprechen, um]).finally(() => clearTimeout(uhr));
}

// Die Abrufe einer Korrektur: jeder über messen, jede Verbindungssuche zählt aufs Tagesbudget, höchstens max, alle
// zusammen höchstens fristMs. Antwortet die Quelle nicht, wären es mehr oder ist die Frist um, wirft der Abruf
// QuelleFehler; die Frist bricht laufende Abrufe ab. q: die Funktionen aus quellen.js und speicher.js; ziel: Zielhalt
// der Reise. rest: wie viele Abrufe noch gehen. meile: nur auf Reisen mit letzter Meile, {uebergabe, halte}: Dann zählen
// auch Busse, und eine Suche mit halt beginnt an dessen Koordinaten. nurNah: Verbindungen ohne Fernzüge.
export const KORREKTUR_FRIST_MS = 25_000;
export function korrekturQuelle({messen, suchenZaehlen, suchenFrei = null, abfahrten, zuglauf, haltSuchen, verbindungen}, ziel,
	{max = KORREKTUR_ABRUFE_MAX, fristMs = KORREKTUR_FRIST_MS, meile = null, nurNah = false} = {}) {
	let rest = max;
	// Lässt sich eine Suche nicht zählen (Datenbank), steht das im Log; die Korrektur geht weiter.
	const zaehlen = async () => {
		try {
			await suchenZaehlen(1);
		} catch (e) {
			console.error('Korrektur: Suche nicht gezählt', e);
		}
	};
	// Ist das Tageskontingent aufgebraucht? Lässt es sich nicht lesen, geht die Korrektur weiter.
	const aufgebraucht = async () => {
		try {
			return suchenFrei != null && await suchenFrei() <= 0;
		} catch (e) {
			console.error('Korrektur: Kontingent nicht lesbar', e);
			return false;
		}
	};
	const frist = AbortSignal.timeout(fristMs);
	const um = new Promise((_, nein) => frist.addEventListener('abort', () => nein(new QuelleFehler('Zeitbudget der Korrektur um')), {once: true}));
	um.catch(() => {});
	const holen = async (fn, suche = false) => {
		if (frist.aborted) throw new QuelleFehler('Zeitbudget der Korrektur um');
		if (rest <= 0) throw new QuelleFehler('Zu viele Abrufe für eine Korrektur');
		rest -= 1;
		if (suche && await aufgebraucht()) throw new QuelleFehler('Tageskontingent aufgebraucht');
		// Eine begonnene Suche zählt aufs Tagesbudget, auch wenn die Frist sie abbricht.
		const gezaehlt = suche ? zaehlen() : null;
		try {
			const r = await Promise.race([messen((signal) => fn(AbortSignal.any([signal, frist]))), um]);
			if (!r.ok) throw new QuelleFehler(r.fehler ?? 'Quelle antwortet nicht');
			return r.daten;
		} finally {
			await gezaehlt;
		}
	};
	return {
		get rest() { return rest; },
		abfahrten: (haltId, ab) => holen((signal) => meile ? abfahrten(haltId, ab, signal, {mitBus: true}) : abfahrten(haltId, ab, signal)),
		zuglauf: (tripId) => holen((signal) => zuglauf(tripId, signal)),
		haltSuchen: (name) => holen((signal) => haltSuchen(name, signal)),
		// halt: Man steht dort oder kommt dort an; ohne ihn sucht man die Fahrt, in der man sitzt. Ein Bus zählt nur ab dem
		// Übergabebahnhof, an den Haltestellen des Plans, in der eigenen Fahrt (kein halt) und aus einem Bus heraus (imBus). sonstAlle: Bleibt so nichts
		// übrig, zählt jede Verbindung, in der nach dem Bus kein Zug kommt: Besser ein Bus als keine Auskunft.
		verbindungen: async (vonId, zeit, {halt = null, imBus = false, sonstAlle = false} = {}) => {
			if (!meile) return holen((signal) => verbindungen(vonId, ziel.id, zeit, SUCHE_ANZAHL, signal, ...(nurNah ? [{nurNah}] : [])), true);
			const start = halt ? suchStart(halt, [halt, ...meile.halte]) : vonId;
			const alle = (await holen((signal) => verbindungen(start, ziel.id, zeit, SUCHE_ANZAHL_BUS, signal, {nurNah, mitBus: true, start: halt, ziel}), true))
				.filter((v) => v.abschnitte.length && nurAmEnde(v.abschnitte));
			const gueltig = alle.filter((v) => meileErlaubt(v.abschnitte, {start: halt, uebergabe: meile.uebergabe, aufMeile: imBus || !halt || (meile.haltestellen ?? []).some((h) => gleicherHalt(h, halt))}));
			return gueltig.length || !sonstAlle ? gueltig : alle;
		},
	};
}

// Die Antwort auf die offene Rückfrage, die eine Korrektur gibt: „ja“, wenn ihr erster Zug genau der gefragte ist
// (gleiche Fahrt, oder gleicher Name und gleiche Planabfahrt), sonst „nein“. Ohne Frage null.
// frage: lage.frage; plan: lage.plan; fragen: reise.zustand.fragen; erster: der korrigierte Abschnitt des neuen Plans.
export function korrekturAntwort(frage, {plan, fragen} = {}, erster) {
	if (!frage?.schluessel || !erster) return null;
	const imPlan = (plan ?? []).find((p) => frageSchluessel(p.zug, p.planAb) === frage.schluessel);
	const gefragt = fragen && Object.hasOwn(fragen, frage.schluessel) ? fragen[frage.schluessel] : null;
	const fahrt = imPlan?.tripId ?? gefragt?.wahl?.abschnitte?.[0]?.tripId ?? null;
	const gleich = (fahrt && erster.tripId === fahrt) || frageSchluessel(erster.zug, erster.planAb) === frage.schluessel;
	return gleich ? 'ja' : 'nein';
}

// Die Verbindungen „Am Bahnhof“, wie die Seite sie zeigt und die Aktion sie wiederfindet: ohne Ausfall, ohne Flixtrain,
// nicht schon abgefahren (Echtzeit vor Plan).
export const bahnhofVerbindungen = (verbindungen, jetzt) => (verbindungen ?? [])
	.filter((v) => v.abschnitte?.length && !v.abschnitte.some((a) => a.ausfall || istFlix(a.zug)))
	.filter((v) => ms(v.abschnitte[0].ab ?? v.abschnitte[0].planAb) >= jetzt);
// Woran die Aktion die angetippte Verbindung wiedererkennt: die Zugfolge und die Planabfahrt.
export const verbindungKennung = (v) => `${v.abschnitte.map((a) => a.tripId).join('+')}@${v.abschnitte[0]?.planAb}`;

// Die Suche „Am Bahnhof“, für Seite und Aktion dieselbe: ein Abruf ab dem Bahnhof, dann bahnhofVerbindungen. So stimmen
// Stelle und Kennung der angetippten Verbindung. quelle: korrekturQuelle.
export async function bahnhofSuche(quelle, halt, jetzt) {
	return bahnhofVerbindungen(await quelle.verbindungen(halt.id, jetzt, {halt, sonstAlle: true}), jetzt);
}

// Die Verbindungen „Am Bahnhof“ für die Anzeige: erlaubte und gesperrte getrennt, je mit ihrer Stelle i in der Liste der
// Suche (die Aktion findet sie daran wieder). pruefen: erlaubtFuer; ohne (keine Lage) gilt jede als erlaubt.
export function bahnhofZeilen(liste, pruefen) {
	const zeilen = (liste ?? []).map((v, i) => ({v, i, e: pruefen ? pruefen(v) : {erlaubt: true, vermerk: null}}));
	return {erlaubt: zeilen.filter((z) => z.e.erlaubt), gesperrt: zeilen.filter((z) => !z.e.erlaubt)};
}

// Womit die beiden Bahnhofsfelder vorbelegt sind. Einstieg („Im Zug“): der Halt aus der Adresse, sonst die Vermutung
// (vorbelegterHalt). „Am Bahnhof“: der dort gewählte Bahnhof, sonst der Einstieg aus der Adresse, sonst die Vermutung.
export function woandersVorbelegung({bahnhof = null, halt = null, vermutet = null} = {}) {
	return {einstieg: halt ?? vermutet ?? null, amBahnhof: bahnhof ?? halt ?? vermutet ?? null};
}

// Ein Halt aus dem Formular oder einer Adresse: Id und Name gekürzt, nie roh weiterverwendet. Ohne Id null.
const kuerzen = (roh, n) => [...String(roh ?? '').toWellFormed().trim()].slice(0, n).join('');
export function haltEingabe(id, name) {
	const h = {id: kuerzen(id, 200), name: kuerzen(name, 80)};
	return h.id ? h : null;
}

// Das Blatt „Ich bin woanders“ mit den Angaben für den Satz oder die Auswahl (zug, halt: schon gekürzt). zustand: wahl,
// kein, fehler oder geaendert, auch mehrere (['wahl', 'fehler']). Ohne Id des Halts steht er nicht in der Adresse, und ohne
// ihn gibt es keine Auswahl: Dann steht nur der Zug da, und die Seite bittet um den Bahnhof.
export function woandersAdresse(id, {zug = null, halt = null} = {}, zustand = null) {
	const p = new URLSearchParams();
	if (zug) p.set('zug', zug);
	if (halt?.id) {
		p.set('halt', halt.id);
		if (halt.name) p.set('name', halt.name);
	}
	for (const z of [].concat(zustand ?? [])) if (z !== 'wahl' || halt?.id) p.set(z, '1');
	return p.size ? `/reise/${id}/woanders?${p}` : `/reise/${id}/woanders`;
}

// „Am Bahnhof“: die Verbindungen ab dem Bahnhof (halt mit Id), mit zustand fehler oder geaendert.
export function bahnhofAdresse(id, halt, zustand = null) {
	const p = new URLSearchParams({bahnhof: halt.id, ...(halt.name ? {name: halt.name} : {})});
	if (zustand) p.set(zustand, '1');
	return `/reise/${id}/woanders?${p}`;
}

// Wohin eine Korrektur zurückleitet, die nichts übernommen hat: mit bahnhof zu „Am Bahnhof“, sonst wie woandersAdresse.
// Sucht die Seite dort live (die Auswahl; die Liste ab dem Bahnhof, auch mit geaendert) und reicht der Zeitrahmen nicht
// mehr für sie (zeit: korrekturZeit, seiteErlaubt), dann dieselbe Seite mit fehler: Die sucht nichts und bietet
// „Nochmal versuchen“ an.
export function zurueckAdresse(id, {zug = null, halt = null, bahnhof = null}, zustand, {seiteErlaubt}) {
	if (bahnhof) return bahnhofAdresse(id, bahnhof, zustand !== 'fehler' && !seiteErlaubt ? 'fehler' : zustand);
	const sucht = zustand === 'wahl' && Boolean(halt?.id);
	return woandersAdresse(id, {zug, halt}, sucht && !seiteErlaubt ? ['wahl', 'fehler'] : zustand);
}

// Was die Seite live sucht, nach den Angaben ihrer Adresse (a: zug, halt, bahnhof, wahl, fehler; schon gekürzt). live:
// die Bahnhofssuche zum getippten Namen und die Liste ab dem Bahnhof; auswahl: die Fahrten zur Auswahl. Mit fehler nichts:
// Dorthin leiten Aktionen, deren Zeitrahmen schon (fast) verbraucht ist, und die Seite rendert in derselben Anfrage.
// nochmal: dann dieselbe Adresse ohne fehler, wenn sie sucht (Auswahl oder „Am Bahnhof“); sonst null.
export function woandersSuche(id, a) {
	const auswahl = Boolean(a.wahl && a.zug && a.halt);
	if (!a.fehler) return {live: true, auswahl, nochmal: null};
	const nochmal = auswahl ? woandersAdresse(id, {zug: a.zug, halt: a.halt}, 'wahl') : a.bahnhof ? bahnhofAdresse(id, a.bahnhof) : null;
	return {live: false, auswahl: false, nochmal};
}

// Der Bahnhof einer Option für die Auswahl: ihr Ausstieg, sonst wo ihr erster Zug abfährt; nur mit Id. Sonst null.
export function optionHalt(option) {
	const h = [option?.ausstieg, option?.abschnitte?.[0]?.von].find((x) => x?.id);
	return h ? {id: h.id, name: h.name ?? null} : null;
}
