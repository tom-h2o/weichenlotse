// Die Rechnung der App, ohne Netz und Datenbank: aus dem Plan der Reise, den aktuellen
// Zugläufen, den gefundenen Verbindungen und der Prognose der Bahn entsteht die Lage, die
// der Hauptbildschirm zeigt.
import {gleicherHalt, zugnummern} from './quellen.js';
import {minuten, mitFuss, stundeOrt, tagOrt} from './zeit.js';
import {istStadt, stadtFelder, fussZwischen, keinMehr, haeltNicht, satz} from './verkehr.js';
import {mitBus, meileAb, uebergabe, zugteil, meileErlaubt, wartetIn, ankunftAmZiel, planAnkunft, letzterZug, betriebstag} from './meile.js';
import {nurNahverkehr, ohneZugbindung, gebuchteFernzuege, istGebuchter, ersetzterFernzug, zugbindungAb, ZUGBINDUNG_AB_MIN} from './ticket.js';
import {frageSchluessel, offeneFrage, angenommeneWeiterfahrt} from './rueckfrage.js';

// Feste Startwerte der Ampel: ab 10 Minuten sicher, 4 bis 9 knapp, 0 bis 3 gefährdet, darunter nicht erreichbar.
export const SICHER_AB_MIN = 10;
export const KNAPP_AB_MIN = 4;
// Ab so vielen Minuten früherer Ankunft empfiehlt die App eine erlaubte Alternative von selbst.
export const SCHNELLER_EMPFEHLEN_MIN = 15;
const TENDENZ_AB_MIN = 3;
const MAX_ERLAUBT = 3;
const MAX_GESPERRT = 2;
// Bei intaktem Plan zeigt die Liste nur Alternativen, die mindestens so viele Minuten früher ankommen.
const FRUEHER_AB_MIN = 5;
const MAX_WEITERE = 10;
// So viele Verbindungen fragt eine Suche an; weniger Treffer heißt: mehr gibt es nicht.
// Sechs statt vier, weil die Suche fürs Safety Net 15 Minuten früher beginnt.
export const SUCHE_ANZAHL = 6;
// Mit letzter Meile mehr: Ein Teil der Treffer fällt weg, weil der Bus nicht am Übergabebahnhof beginnt.
export const SUCHE_ANZAHL_BUS = 10;

// Erst sicher/knapp, dann gefährdet/nicht erreichbar; innerhalb nach Ankunft. Alte Optionen ohne Stufe: aus dem Puffer.
const rang = (o) => {
	const s = o.stufe ?? stufe(o.pufferMin);
	return s === 'sicher' || s === 'knapp' ? 0 : 1;
};
const nachRangUndAnkunft = (a, b) => rang(a) - rang(b) || ms(a.ankunft) - ms(b.ankunft);

// Vier Stufen für einen Anschluss; die Farbe (CSS-Klasse) fasst die beiden schlechten zusammen.
export const stufe = (puffer) => puffer == null ? 'unbekannt'
	: puffer >= SICHER_AB_MIN ? 'sicher' : puffer >= KNAPP_AB_MIN ? 'knapp' : puffer >= 0 ? 'gefaehrdet' : 'nicht_erreichbar';
export const farbe = (s) => s === 'gefaehrdet' || s === 'nicht_erreichbar' ? 'unwahrscheinlich' : s;
export const ampel = (puffer) => farbe(stufe(puffer));
// Fährt der Anschluss in derselben Minute, aber vor der eigenen Ankunft, zeigt die Uhr 0 min; zu schaffen ist er
// trotzdem nicht. Eine halbe Minute Luft, weil Prognosen auf die Sekunde nicht stimmen.
const zuSpaet = (ab, an) => Boolean(ab && an) && ms(an) - ms(ab) > 30_000;
const STUFEN_RANG = {sicher: 0, unbekannt: 1, knapp: 2, gefaehrdet: 3, nicht_erreichbar: 4};
const RANG = {sicher: 0, unbekannt: 1, knapp: 2, unwahrscheinlich: 3};
const schlechtere = (a, b) => RANG[a] >= RANG[b] ? a : b;

const ms = (iso) => new Date(iso).getTime();
// „Ich bin woanders“: Der Abschnitt beginnt dort, wo man laut eigener Korrektur ist. Zu ihm gibt es keinen Umstieg.
const korrigiert = (reise, i) => Boolean(reise.abschnitte[i]?.korrektur);

// Ein- und Ausstieg im Zuglauf (Indizes, -1: nicht darin). Eine Buslinie hält oft zweimal an derselben Haltestelle oder an
// zweien mit demselben Namen: Es gilt die mit der geplanten Zeit, sonst die erste.
export function stellenImLauf(halte, a) {
	const stelle = (halt, feld, zeit, ab) => {
		const passend = halte.flatMap((h, i) => i >= ab && gleicherHalt(h, halt) ? [i] : []);
		return passend.find((i) => zeit && halte[i][feld] && ms(halte[i][feld]) === ms(zeit)) ?? passend[0] ?? -1;
	};
	const iAb = stelle(a.von, 'planAb', a.planAb, 0);
	return {iAb, iAn: stelle(a.nach, 'planAn', a.planAn, iAb + 1)};
}

// Ein Abschnitt des Plans mit den aktuellen Zeiten aus dem Zuglauf. Auch für das Weiterkommen im Rückblick (gebucht.js).
export function abschnittLage(a, lauf, jetzt, drin = false) {
	const halte = lauf?.halte ?? [];
	const {iAb, iAn} = stellenImLauf(halte, a);
	const abH = halte[iAb], anH = halte[iAn];
	const ab = abH?.ab ?? abH?.planAb ?? a.planAb;
	const an = anH?.an ?? anH?.planAn ?? a.planAn;
	const ausfall = Boolean(lauf?.ausfall || abH?.ausfall || anH?.ausfall);
	// Der Zug fährt, hält laut Bahn aber nicht am Ausstieg: Aussteigen geht am letzten Halt davor. Entweder steht er dort
	// auf keiner Tafel (fehlt), oder der Halt ist ausdrücklich gestrichen. Dann muss feststehen, dass der Zug sonst fährt
	// (unklar: Die Bahn meldet den Ausfall nur am Ausstieg), und es muss davor noch ein Halt übrig sein.
	const davor = halte.slice(iAb + 1, Math.max(iAn, 0)).filter((h) => !h.ausfall).at(-1);
	const faehrt = iAb >= 0 && !lauf.ausfall && !abH.ausfall;
	const gestrichen = faehrt && Boolean(anH?.ausfall) && !anH.fehlt && (!anH.unklar || drin) && Boolean(davor);
	const haltFehlt = gestrichen || (Boolean(anH?.fehlt) && !lauf?.ausfall && !abH?.ausfall);
	const vorher = haltFehlt ? davor : null;
	const ersatz = vorher ? {id: vorher.id, name: vorher.name, an: vorher.an ?? vorher.planAn} : null;
	// Ein ausgefallener Zug kommt nie an: Seine Planzeit macht ihn nicht „fertig“. Fällt er schon am Einstieg oder ganz
	// aus, fährt er auch nie ab: Man steht weiter am Einstieg, und gesucht wird ab dort. drin: Eine Runde davor sah den Zug
	// schon fahren; endet er unterwegs, sitzt man darin.
	const faehrtNie = !drin && Boolean(lauf?.ausfall || abH?.ausfall);
	const status = faehrtNie ? 'kommt' : !ausfall && ms(an) <= jetzt ? 'fertig' : ms(ab) <= jetzt ? 'läuft' : 'kommt';
	// Echtzeit zählt am Halt: Ein Zug kann unterwegs aus der Echtzeit fallen (bei Transitous NO_RT_DATA).
	const echtzeitAm = (h) => Boolean(h && (h.echtzeit ?? lauf?.echtzeit));
	// Woher die Zeit stammt: Tafel der Bahn, Echtzeit von Transitous, geschätzt oder nur Fahrplan.
	const quelleVon = (h) => !h ? 'fahrplan' : h.quelle === 'bahn' ? 'db' : h.geschaetzt ? 'geschaetzt' : echtzeitAm(h) ? 'transitous' : 'fahrplan';
	// Die Halte, an denen man noch aussteigen kann, einschließlich des geplanten Ausstiegs.
	const kommende = iAb >= 0 && iAn >= 0
		? halte.slice(iAb + 1, iAn + 1).filter((h) => !h.ausfall && ms(h.an ?? h.planAn) > jetzt)
			.map((h) => ({id: h.id, name: h.name, an: h.an ?? h.planAn, planAn: h.planAn}))
		: [];
	// Alle Halte des Zugs zwischen Ein- und Ausstieg, für die aufklappbare Ansicht.
	const strecke = iAb >= 0 && iAn >= 0 ? halte.slice(iAb, iAn + 1).map((h, i, alle) => {
		const letzter = i === alle.length - 1;
		const planZeit = letzter ? h.planAn ?? h.planAb : h.planAb ?? h.planAn;
		const zeit = (letzter ? h.an ?? h.ab : h.ab ?? h.an) ?? planZeit;
		return {id: h.id ?? null, name: h.name, plan: planZeit, zeit, an: h.an ?? h.planAn ?? zeit, gleis: h.gleis ?? null, ausfall: Boolean(h.ausfall), geschaetzt: Boolean(h.geschaetzt), quelle: quelleVon(h)};
	}) : [];
	return {
		halte: strecke,
		zug: a.zug, zugLang: a.zugLang ?? null, richtung: a.richtung ?? null, fern: a.fern, aufTicket: Boolean(a.aufTicket), angehaengt: Boolean(a.angehaengt), gewaehlt: Boolean(a.gewaehlt), tripId: a.tripId ?? null,
		...stadtFelder(a),
		von: a.von, nach: a.nach,
		planAb: a.planAb, ab, verspAb: minuten(ab, a.planAb),
		planAn: a.planAn, an, verspAn: minuten(an, a.planAn),
		gleisAb: abH?.gleis ?? a.gleisAb ?? null, gleisAn: anH?.gleis ?? a.gleisAn ?? null,
		ausfall, haltFehlt, ...(gestrichen ? {gestrichen} : {}), ersatz, status, echtzeit: status === 'kommt' ? echtzeitAm(abH) : echtzeitAm(anH), quelle: quelleVon(status === 'kommt' ? abH : anH),
		quelleAb: quelleVon(abH), quelleAn: quelleVon(anH), gefunden: Boolean(lauf && abH && anH),
		kommende,
	};
}

// Der nächste Abschnitt ist abgefahren, bevor man bei ihm sein konnte.
const zuFrueh = (dieser, naechster, jetzt) => ms(naechster.ab) <= jetzt && ms(mitFuss(dieser.an, fussZwischen(dieser, naechster))) > ms(naechster.ab);

// Der Umstieg zwischen zwei Abschnitten des Plans. Auch für die gebuchte Fahrt im Rückblick (gebucht.js).
// Ein Fußweg zum nächsten Einstieg geht vom Puffer ab und steht daneben (fussMin).
export function umstiegLage(dieser, naechster, jetzt, wachstum, antwort = null) {
	const fuss = fussZwischen(dieser, naechster), dort = mitFuss(dieser.an, fuss);
	const weg = fuss > 0 ? {fussMin: fuss} : {};
	const puffer = minuten(naechster.ab, dort);
	// Der Anschluss ist abgefahren, bevor der eigene Zug ankam.
	const verpasst = zuFrueh(dieser, naechster, jetzt);
	// Fehlt dem nächsten Zug nur sein Ausstieg, fährt er hier trotzdem ab: Der Umstieg hinein hält.
	const faellt = naechster.ausfall && !naechster.haltFehlt;
	const ohneTrend = faellt || dieser.haltFehlt || verpasst || zuSpaet(naechster.ab, dort) ? 'nicht_erreichbar' : stufe(puffer);
	// Wächst die Verspätung des eigenen Zugs, zählt der Zuwachs der letzten Viertelstunde vom Puffer ab,
	// höchstens bis „gefährdet“.
	let mitTrend = ohneTrend;
	if (dieser.status !== 'fertig' && puffer != null && wachstum > 0 && ohneTrend !== 'nicht_erreichbar') {
		const t = stufe(puffer - wachstum);
		const gekappt = t === 'nicht_erreichbar' ? 'gefaehrdet' : t;
		mitTrend = STUFEN_RANG[gekappt] > STUFEN_RANG[ohneTrend] ? gekappt : ohneTrend;
	}
	// Zu Bussen gibt es nie eine Prognose der Bahn: null, dann steht auch nicht „eigene Rechnung“ daneben.
	const lautBahn = istStadt(dieser) || istStadt(naechster) ? null : dieser.quelleAn === 'db' && naechster.quelleAb === 'db';
	// Die Antwort auf die Rückfrage schlägt die Daten.
	if (antwort === 'ja') return {bahnhof: dieser.nach, pufferMin: puffer, ...weg, stufe: 'sicher', stufeOhneTrend: 'sicher', trend: false, lautBahn, ampel: farbe('sicher'), verpasst: false, ausfall: false, bestaetigt: true};
	if (antwort === 'nein') return {bahnhof: dieser.nach, pufferMin: puffer, ...weg, stufe: 'nicht_erreichbar', stufeOhneTrend: 'nicht_erreichbar', trend: false, lautBahn, ampel: farbe('nicht_erreichbar'), verpasst: true, ausfall: faellt};
	return {bahnhof: dieser.nach, pufferMin: puffer, ...weg, stufe: mitTrend, stufeOhneTrend: ohneTrend, trend: mitTrend !== ohneTrend, lautBahn, ampel: farbe(mitTrend), verpasst, ausfall: faellt};
}

// Wächst oder schrumpft die Verspätung? Vergleich mit dem Stand vor rund einer Viertelstunde.
function tendenz(verlauf, jetzt, wert, feld) {
	const alt = (verlauf || [])
		.filter((v) => v.lage?.[feld] != null && jetzt - ms(v.zeit) >= 9 * 60000 && jetzt - ms(v.zeit) <= 25 * 60000)
		.sort((a, b) => Math.abs(jetzt - ms(a.zeit) - 15 * 60000) - Math.abs(jetzt - ms(b.zeit) - 15 * 60000))[0];
	if (!alt || wert == null) return {richtung: 'unbekannt', minuten: 0};
	const d = wert - alt.lage[feld];
	return {richtung: d >= TENDENZ_AB_MIN ? 'wächst' : d <= -TENDENZ_AB_MIN ? 'schrumpft' : 'gleich', minuten: d};
}

export const istFlix = (zug) => /\bFLX\s*\d|flix/i.test(zug || '');
const folge = (zuege) => zuege.map((a) => a.tripId).join('+');

// Ab wann man in den ersten Abschnitt einsteigen kann. Wer schon am Bahnhof steht, kann den Fußweg zur Haltestelle
// seit der eigenen Ankunft gegangen sein.
const erreichtAb = (erster, eigenAn, seit) => {
	const dort = mitFuss(seit ?? eigenAn, erster.fussMin);
	return ms(dort) > ms(eigenAn) ? dort : eigenAn;
};

// Dieselbe Verbindung, aber erst an einem späteren Halt ihres ersten Zugs eingestiegen. null: Der Zug hält dort nicht
// oder man kann nicht zusteigen. Alte Suchen ohne Halte: null.
function spaeterEinsteigen(v, halt) {
	const [erster, ...rest] = v.abschnitte;
	const halte = erster.halte ?? [];
	const j = halte.findIndex((h, i) => i > 0 && i < halte.length - 1 && gleicherHalt(h, halt));
	const h = halte[j];
	if (!h || h.ausfall || !h.planAb) return null;
	const {fussMin, quelleAb, vonOrt, ...ohne} = erster;
	return {...v, abschnitte: [{...ohne, von: h.name, vonId: h.id, planAb: h.planAb, ab: h.ab ?? h.planAb,
		...(h.quelle === 'bahn' ? {quelleAb: 'bahn'} : {}), halte: halte.slice(j)}, ...rest]};
}

// Macht aus einer gefundenen Verbindung eine Option: Puffer, Ampel, Ankunft.
// seit: Steht man schon an diesem Bahnhof, die eigene Ankunft dort. Dann ist der erste Puffer der Umstieg aus dem
// Zug, mit dem man ankam, nicht die Zeit bis zur Abfahrt: Wer am Bahnhof steht, ist für einen Zug in zwei Minuten
// nicht „gefährdet“. Ob der Zug noch nicht weg ist, sagt abfahrtInMin.
function option(v, sucheHalt, eigenAn, namen, seit = null) {
	const erster = v.abschnitte[0], letzter = v.abschnitte.at(-1);
	const fuss = erster.fussMin ?? 0, da = erreichtAb(erster, eigenAn, seit);
	const puffer = [minuten(erster.ab, mitFuss(seit ?? eigenAn, fuss))];
	for (let i = 1; i < v.abschnitte.length; i++) {
		const ab = v.abschnitte[i].ab, an = mitFuss(v.abschnitte[i - 1].an, v.abschnitte[i].fussMin), m = minuten(ab, an);
		// Die Stufe einer Option folgt überall aus dem Puffer: Ein um Sekunden verpasster Umstieg zählt als −1.
		puffer.push(zuSpaet(ab, an) ? Math.min(-1, m) : m);
	}
	const kleinster = Math.min(...puffer);
	const fussDort = v.abschnitte[puffer.indexOf(kleinster)]?.fussMin;
	return {
		id: `${folge(v.abschnitte)}@${sucheHalt.name}`,
		ausstieg: {id: sucheHalt.id, name: sucheHalt.name},
		eigenAn,
		seit,
		abschnitte: v.abschnitte.map((a) => ({
			zug: a.zug, fern: a.fern, tripId: a.tripId, ...stadtFelder(a),
			von: {id: a.vonId, name: namen(a.vonId, a.von)}, nach: {id: a.nachId, name: namen(a.nachId, a.nach)},
			planAb: a.planAb, ab: a.ab, planAn: a.planAn, an: a.an, quelleAb: a.quelleAb ?? null,
			...laufwegVon(a),
		})),
		ankunft: ankunftAmZiel(letzter),
		// Laut Fahrplan schon weg, dank Verspätung erreichbar: um wie viele Minuten.
		dankVerspaetungMin: ms(erster.planAb) < ms(da) && ms(erster.ab) >= ms(da) ? minuten(erster.ab, erster.planAb) : null,
		pufferMin: kleinster,
		// Der Fußweg an dem Umstieg mit dem kleinsten Puffer, für „dazu 4 min zu Fuß“.
		...(fussDort > 0 ? {pufferFussMin: fussDort} : {}),
		ersterPufferMin: puffer[0],
		abfahrtInMin: minuten(erster.ab, da),
		ampel: ampel(kleinster),
	};
}

export const PRUEFEN_TEXT = 'Zugbindung womöglich aufgehoben. Im DB Navigator nachsehen und unten bestätigen, wenn sie dort aufgehoben ist.';
// In einer Push-Meldung gibt es kein „unten“: Bestätigt wird in der App.
export const PRUEFEN_PUSH = 'Zugbindung womöglich aufgehoben. Im DB Navigator nachsehen und in der App bestätigen, wenn sie dort aufgehoben ist.';
// So beginnt der Grund, wenn es nicht an der Zugbindung liegt, sondern daran, wie weit das Ticket reicht.
export const REICHWEITE = 'Fernzug, dein Ticket gilt';
export const FREI_NACH_VERPASSEN = 'frei, sobald der Anschluss verpasst ist';
// An einem Regionalzug anstelle des gebuchten Fernzugs (Sparpreis).
export const ersetztText = (zug, amAnschluss = false) => `Ersetzt deinen ${zug}: gilt erst, ${amAnschluss ? 'sobald der Anschluss verpasst' : 'wenn die Zugbindung aufgehoben'} ist`;

// Wo das Ticket im Plan gilt, von der aktuellen Stelle aus. plan: der Plan aus planLage (oder einer Lage).
export function ticketImPlan(reise, plan, iAktuell) {
	const ticket = reise.ticket;
	const ticketBisZiel = !ticket.ziel || gleicherHalt(ticket.ziel, reise.zielHalt);
	const iTicketEnde = ticketBisZiel ? plan.length - 1 : plan.findIndex((p) => gleicherHalt(p.nach, ticket.ziel));
	const hinterTicketziel = !ticketBisZiel && (iTicketEnde < 0
		? plan.slice(iAktuell).every((p) => !p.aufTicket)
		: iAktuell > iTicketEnde);
	// Ein vorn angehängter Zug fährt mit eigenem Fahrschein: Reißt der Anschluss an den ersten
	// Ticketzug oder fällt der Zubringer aus, schützt das Ticket nicht. Die Zugbindung bleibt.
	// „Nur Nahverkehr“ gilt auch für den Zubringer: Es gibt keine getrennten Fahrscheine.
	// Es zählt der Bahnhof, an dem das Ticket beginnt: Ein gewählter anderer Zubringer trägt keine Markierung.
	const iAbTicket = ticket.start ? plan.findIndex((p) => gleicherHalt(p.von, ticket.start)) : -1;
	const iTicketStart = nurNahverkehr(reise) ? 0 : iAbTicket >= 0 ? iAbTicket : plan.findIndex((p) => !p.angehaengt);
	const vorTicketstart = Boolean(ticket.start) && iAktuell < iTicketStart;
	return {ticketBisZiel, iTicketEnde, hinterTicketziel, iTicketStart, vorTicketstart};
}

// Hat die Person die gebuchte Verbindung ohne Not verlassen? Ja, solange der letzte gebuchte Zug davor so pünktlich ist,
// dass der gebuchte Anschluss laut Fahrplan gehalten hätte (ohne Anschluss danach: unter der Schwelle der Zugbindung).
// Ohne gebuchten Zug davor ist es nicht zu erkennen: nein.
function selbstGewaehlt(reise, plan) {
	const ursprung = reise.planUrsprung ?? [];
	const k = plan.findIndex((p) => p.gewaehlt) - 1;
	if (k < 0 || !gleicheFahrt(plan[k], ursprung[k])) return false;
	const versp = minuten(plan[k].an, plan[k].planAn), danach = ursprung[k + 1];
	if (plan[k].ausfall || versp == null) return false;
	return versp < zugbindungAb(reise) && (!danach || versp <= minuten(danach.planAb, mitFuss(ursprung[k].planAn, fussZwischen(ursprung[k], danach))));
}

// Welche Züge einer Option das Ticket erlaubt.
// vorTicketstart: Man ist noch auf dem angehängten Stück vor dem Ticket (eigener Fahrschein).
// freiNachVerpassen: Bahnhof eines geschützten Anschlusses, der gefährdet oder nicht erreichbar ist. Was dort
// erst mit aufgehobener Zugbindung erlaubt wäre, ist frei, sobald der Anschluss verpasst ist, vorher nicht (Q22).
export function erlaubnis(opt, {freiNachVerpassen, ...rechte}) {
	if (!freiNachVerpassen || !gleicherHalt(opt.ausstieg, freiNachVerpassen)) return ticketErlaubt(opt, rechte);
	if (!ticketErlaubt(opt, rechte).erlaubt && ticketErlaubt(opt, {...rechte, ticketstand: 'aufgehoben'}).erlaubt) return {erlaubt: false, vermerk: FREI_NACH_VERPASSEN};
	return ticketErlaubt(opt, rechte);
}

// Was erlaubnis über Reise und Plan wissen muss. gebucht: die Fernzüge des Tickets, sie sind nie gesperrt.
export function rechteVon(reise, plan, iAktuell) {
	const {hinterTicketziel, vorTicketstart} = ticketImPlan(reise, plan, iAktuell);
	return {ticket: reise.ticket, zielHalt: reise.zielHalt, hinterTicketziel, vorTicketstart, gebucht: gebuchteFernzuege(reise)};
}

function ticketErlaubt(opt, {ticket, ticketstand, zielHalt, hinterTicketziel, vorTicketstart, gebucht = []}) {
	if (ticket.art === 'nahverkehr') return opt.abschnitte.some((a) => a.fern) ? {erlaubt: false, vermerk: `${REICHWEITE} nur im Nahverkehr`} : {erlaubt: true, vermerk: null};
	if (ticket.art === 'flexpreis' && !ticket.ziel && !vorTicketstart) return {erlaubt: true, vermerk: null};
	const ticketBisZiel = !ticket.ziel || gleicherHalt(ticket.ziel, zielHalt);
	let aufTicketstrecke = !hinterTicketziel;
	const frei = ticket.art === 'flexpreis' || ticketstand === 'aufgehoben';
	let vorStart = Boolean(vorTicketstart);
	for (const a of opt.abschnitte) {
		if (vorStart && gleicherHalt(a.von, ticket.start)) vorStart = false;
		if (a.fern) {
			if (vorStart) return {erlaubt: false, vermerk: `${REICHWEITE} erst ab ${ticket.start.name}`};
			if (!aufTicketstrecke) return {erlaubt: false, vermerk: `${REICHWEITE} nur bis ${ticket.ziel.name}`};
			const gebunden = !frei && !gebucht.some((b) => istGebuchter(a, b));
			if (gebunden && ticketstand === 'pruefen') return {erlaubt: false, vermerk: 'erst wenn die Zugbindung aufgehoben ist'};
			if (gebunden) return {erlaubt: false, vermerk: 'Zugbindung gilt'};
		}
		if (!ticketBisZiel && gleicherHalt(a.nach, ticket.ziel)) aufTicketstrecke = false;
	}
	return {erlaubt: true, vermerk: null};
}

// Die Tafeln der Bahn wissen manchmal mehr als der Zuglauf von Transitous: „Halt entfällt“, und ihre
// eigene Prognose (PREVIEW/REAL). abfahrten/ankuenfte: {Index des Abschnitts: Eintrag der Tafel} am
// Einstieg bzw. Ausstieg. Eine Prognose der Bahn hat Vorrang vor Transitous: Nach ihr richten sich der
// DB Navigator und die Zugbindung. Steht auf der Tafel nur der Fahrplan, bleibt Transitous.
// zwischen: {Index des Abschnitts: [{index: Halt im Zuglauf, eintrag}]} – Ankunft an den kommenden Halten des laufenden Zugs.
// Das Gleis laut Tafel der Bahn gilt vor dem von Transitous: Dessen Echtzeit-Gleis kann dem Fahrplan und der Bahn
// widersprechen (RE8 19078, Stuttgart Hbf, 1.1.2027: Transitous 10, Tafel der Bahn und DB Navigator 3). Kennt die Bahn nur ihr
// Plangleis, gilt das. Sagt die Tafel nichts zum Gleis, bleibt der Halt, wie er ist.
function mitGleis(h, eintrag) {
	const gleis = eintrag && !eintrag.ausfall && !eintrag.fehlt ? eintrag.gleis ?? eintrag.gleisPlan : null;
	return gleis && gleis !== h.gleis ? {...h, gleis} : h;
}

export function bahnEinarbeiten(abschnitte, laeufe, {abfahrten = {}, ankuenfte = {}, zwischen = {}} = {}) {
	return laeufe.map((lauf, i) => {
		const ab = abfahrten[i], an = ankuenfte[i], zw = [].concat(zwischen[i] ?? []);
		if (!lauf) return ab?.ausfall ? {halte: [], ausfall: true, echtzeit: false} : lauf;
		const {iAb, iAn} = stellenImLauf(lauf.halte, abschnitte[i]);
		if (ab?.ausfall && iAb < 0) return {...lauf, ausfall: true};
		const hatEchtzeit = (h) => h.echtzeit ?? Boolean(lauf.echtzeit);
		const prognose = (e) => e && !e.ausfall && e.zeit && e.zeitArt !== 'SCHEDULE';
		// Ist nur der Ausstieg gestrichen, fährt der Zug laut Bahn an einem anderen Halt noch (faehrt: aus einer Runde davor).
		const faehrt = an?.faehrt || (ab && !ab.ausfall) || zw.some((z) => !z.eintrag.ausfall && !z.eintrag.fehlt);
		const halte = lauf.halte.map((h, j) => {
			if (j === iAb && ab?.ausfall) return {...h, ausfall: true};
			if (j === iAn && an?.ausfall) return {...h, ausfall: true, ...(h.ausfall || faehrt ? {} : {unklar: true})};
			// Auf anderen Tafeln der Bahn steht der Zug, auf der des Ausstiegs auch nach Nachfragen nicht.
			if (j === iAn && an?.fehlt) return {...h, ausfall: true, fehlt: true};
			if (j === iAb && prognose(ab)) return {...mitGleis(h, ab), ab: ab.zeit, echtzeit: true, quelle: 'bahn'};
			if (j === iAn && prognose(an)) return {...mitGleis(h, an), an: an.zeit, echtzeit: true, quelle: 'bahn'};
			const z = zw.find((x) => x.index === j);
			if (z && j > iAb && j < iAn) {
				if (z.eintrag.ausfall || z.eintrag.fehlt) return {...h, ausfall: true};
				if (prognose(z.eintrag) && h.planAn) {
					const d = ms(z.eintrag.zeit) - ms(h.planAn);
					return {...mitGleis(h, z.eintrag), an: z.eintrag.zeit, ab: h.planAb ? new Date(ms(h.planAb) + d).toISOString() : h.ab, echtzeit: true, quelle: 'bahn'};
				}
				return mitGleis(h, z.eintrag);
			}
			// Ohne Prognose der Zeit sagt die Tafel trotzdem, an welchem Gleis.
			return mitGleis(h, j === iAb ? ab : j === iAn ? an : null);
		});
		return {...lauf, halte: zwischenSchaetzen(halte, iAb, iAn, hatEchtzeit)};
	});
}

// Halte zwischen Ein- und Ausstieg ohne Echtzeit: Die Verspätung der bekannten Halte davor und danach
// (Einstieg, Halte mit Echtzeit oder Wert der Bahn, Ausstieg) wird nach Planzeit anteilig übertragen;
// gibt es nur auf einer Seite einen, gilt dessen Verspätung. Markiert als geschätzt.
function zwischenSchaetzen(halte, iAb, iAn, hatEchtzeit) {
	if (iAb < 0 || iAn - iAb < 2) return halte;
	const bekannt = [];
	for (let j = iAb; j <= iAn; j++) {
		const h = halte[j];
		if (h.ausfall || !hatEchtzeit(h)) continue;
		const plan = j === iAb ? h.planAb : h.planAn, ist = j === iAb ? h.ab : h.an;
		if (plan && ist) bekannt.push({j, plan: ms(plan), versp: ms(ist) - ms(plan)});
	}
	if (!bekannt.length) return halte;
	return halte.map((h, j) => {
		if (j <= iAb || j >= iAn || h.ausfall || hatEchtzeit(h)) return h;
		const vor = bekannt.filter((x) => x.j < j).at(-1), nach = bekannt.find((x) => x.j > j);
		const plan = ms(h.planAn ?? h.planAb);
		const versp = vor && nach && nach.plan > vor.plan
			? vor.versp + (nach.versp - vor.versp) * Math.min(1, Math.max(0, (plan - vor.plan) / (nach.plan - vor.plan)))
			: (vor ?? nach).versp;
		const d = Math.round(versp / 60000) * 60000;
		const neu = (t) => t ? new Date(ms(t) + d).toISOString() : t;
		return {...h, an: neu(h.planAn), ab: neu(h.planAb), geschaetzt: true};
	});
}

// Im laufenden Zug die Zwischenhalte vor dem Ausstieg, die noch kommen (Indizes im Zuglauf).
// Für sie fragt die Runde die Ankunftstafel der Bahn. Vor der Abfahrt: keine.
// verspMs: Verspätung laut Bahn am Einstieg. Ohne Echtzeit bei Transitous stehen dort nur Planzeiten,
// und ein verspäteter Zug schiene an seinen Halten schon vorbei.
export function kommendeHalte(abschnitt, lauf, jetzt = Date.now(), verspMs = 0) {
	if (!lauf) return [];
	const {iAb, iAn} = stellenImLauf(lauf.halte, abschnitt);
	if (iAb < 0 || iAn < 0) return [];
	const erwartet = (ist, plan) => Math.max(ms(ist ?? plan), ms(plan) + verspMs);
	const abH = lauf.halte[iAb];
	if (erwartet(abH.ab, abH.planAb ?? abschnitt.planAb) > jetzt) return [];
	const kommend = [];
	for (let j = iAb + 1; j < iAn; j++) {
		const h = lauf.halte[j];
		if (!h.ausfall && erwartet(h.an, h.planAn ?? h.planAb) > jetzt) kommend.push(j);
	}
	return kommend;
}

// Die zuletzt von der Bahn bestätigte Verspätung eines Zugs in ms: am spätesten Halt mit einem Wert der
// Bahn (quelle 'bahn'), sonst null. Die nächste Runde verschiebt damit ihre Tafeln.
export function letzteBahnVersp(lauf) {
	const halte = (lauf?.halte ?? []).filter((h) => h.quelle === 'bahn' && !h.ausfall);
	// Am Einstieg setzt die Bahn nur die Abfahrt, am Ausstieg nur die Ankunft: die größere zählt.
	for (const h of halte.reverse()) {
		const d = [h.an && h.planAn ? ms(h.an) - ms(h.planAn) : null, h.ab && h.planAb ? ms(h.ab) - ms(h.planAb) : null].filter((x) => x != null);
		if (d.length) return Math.max(...d);
	}
	return null;
}

export const naechsterHalt = (abschnitt, lauf, jetzt = Date.now()) => kommendeHalte(abschnitt, lauf, jetzt)[0] ?? -1;

// Safety Net für die Alternativen: Züge ohne Echtzeit bei Transitous gelten mit ihrer Fahrplanzeit
// und scheinen weg, obwohl sie Verspätung haben; und Transitous kennt nicht jeden entfallenen Halt
// (RE8 19087, Würzburg, 19.12.2026). Die Suche beginnt deshalb früher, und die Runde fragt die
// Abfahrtstafel der Bahn am Suchort.
export const SAFETY_NET_VORLAUF_MIN = 15;
const SAFETY_NET_NACHLAUF_MIN = 30;

// Ab wann die Tafel zu fragen ist: je Gruppe erster Züge, die laut Fahrplan bis 30 Minuten nach der
// eigenen Ankunft fahren, kurz vor dem frühesten. Eine Tafel reicht sicher 20 Minuten weit; liegen
// die Züge weiter auseinander, wird eine zweite gefragt. Leer: keine Tafel nötig.
const TAFEL_SPANNE_MIN = 20;
export function tafelStarts(verbindungen, eigenAn) {
	const grenze = ms(eigenAn) + SAFETY_NET_NACHLAUF_MIN * 60000;
	const zeiten = (verbindungen || []).map((v) => v.abschnitte?.[0])
		.filter((a) => a && !istStadt(a) && !a.ausfall && ms(a.planAb) <= grenze)
		.map((a) => ms(a.planAb)).sort((a, b) => a - b);
	const starts = [];
	for (const t of zeiten) {
		if (!starts.length || t > starts.at(-1) + (TAFEL_SPANNE_MIN + 2) * 60000) starts.push(t - 2 * 60000);
	}
	return starts;
}
export const tafelNoetig = (verbindungen, eigenAn) => tafelStarts(verbindungen, eigenAn).length > 0;

// Der erste Zug jeder Verbindung mit der Abfahrtstafel der Bahn: Ausfall, oder Abfahrt laut Prognose.
// Ohne Echtzeit bei Transitous verschiebt sich die Ankunft um dieselbe Verspätung. Gefunden wird der Zug
// über Nummer und Planzeit, damit ein gleichnamiger anderer Zug nicht passt.
export function tafelAufVerbindungen(verbindungen, eintraege) {
	if (!eintraege?.length) return verbindungen;
	return verbindungen.map((v) => {
		const a = v.abschnitte?.[0];
		// Busse kennt die Tafel der Bahn nicht; ein Zug kann dieselbe Nummer haben.
		if (!a || istStadt(a)) return v;
		const nummern = zugnummern(a.zugLang ?? a.zug);
		const e = eintraege.find((x) => nummern.includes(x.nummer) && x.plan && Math.abs(ms(x.plan) - ms(a.planAb)) < 60000);
		if (!e) return v;
		// Das Gleis der Abfahrt sagt die Tafel auch, wenn sie zur Zeit nur den Fahrplan kennt.
		const abGleis = (halte) => halte?.length ? [mitGleis(halte[0], e), ...halte.slice(1)] : halte;
		let neu = a;
		if (e.ausfall) neu = {...a, ausfall: true};
		else if (!(e.zeit && e.zeitArt !== 'SCHEDULE')) {
			const halte = abGleis(a.halte);
			if (halte?.[0] === a.halte?.[0]) return v;
			neu = {...a, halte};
		} else {
			const d = ms(e.zeit) - ms(a.planAb);
			// Ohne Echtzeit bei Transitous gilt die Verspätung der Bahn für den ganzen Laufweg, geschätzt.
			const schieben = (t) => t ? new Date(ms(t) + d).toISOString() : t;
			const halte = abGleis(a.halte)?.map((h, j) => j === 0 ? {...h, ab: e.zeit, quelle: 'bahn'}
				: a.echtzeit ? h : {...h, an: schieben(h.planAn), ab: schieben(h.planAb), geschaetzt: true});
			neu = {...a, ab: e.zeit, quelleAb: 'bahn', an: a.echtzeit ? a.an : schieben(a.planAn),
				...(a.echtzeit ? {} : {quelleAn: 'geschaetzt'}), ...(halte ? {halte} : {})};
		}
		return {...v, abschnitte: [neu, ...v.abschnitte.slice(1)]};
	});
}

// Woher die Zeiten eines Abschnitts aus der Verbindungssuche stammen, und sein Laufweg mit Quelle je Halt.
// Schlüssel wie im Plan: db, transitous, geschaetzt, fahrplan. Alte Suchen ohne Halte: kein Laufweg.
function laufwegVon(a) {
	const echtAm = (h) => Boolean(h?.echtzeit ?? a.echtzeit);
	const quelle = (h) => h?.quelle === 'bahn' ? 'db' : h?.geschaetzt ? 'geschaetzt' : echtAm(h) ? 'transitous' : 'fahrplan';
	const halte = (a.halte ?? []).map((h, i, alle) => {
		const letzter = i === alle.length - 1;
		const plan = letzter ? h.planAn ?? h.planAb : h.planAb ?? h.planAn;
		return {id: h.id ?? null, name: h.name, plan, zeit: (letzter ? h.an ?? h.ab : h.ab ?? h.an) ?? plan,
			gleis: h.gleis ?? null, ausfall: Boolean(h.ausfall), quelle: quelle(h)};
	});
	const ohneHalt = {echtzeit: a.echtzeit};
	const ab = a.quelleAb === 'bahn' ? 'db' : quelle(a.halte?.[0] ?? ohneHalt);
	const an = a.quelleAn === 'geschaetzt' ? 'geschaetzt' : quelle(a.halte?.at(-1) ?? ohneHalt);
	return {
		// Wie im Plan vor der Abfahrt: Echtzeit zählt am Einstieg.
		echtzeit: ab !== 'fahrplan', richtung: a.richtung ?? null,
		verspAb: minuten(a.ab, a.planAb), verspAn: minuten(a.an, a.planAn),
		quelle: {ab, an}, halte,
	};
}

// Der Plan mit aktuellen Zeiten, die Stelle, an der die Reise gerade steht, und die Orte,
// von denen aus Alternativen gesucht werden: der Bahnhof, an dem man wartet, und die
// kommenden Halte des Zugs, in dem man sitzt.
export function planLage(reise, laeufe, jetzt = Date.now()) {
	const plan = reise.abschnitte.map((a, i) => abschnittLage(a, laeufe[i], jetzt, Boolean(reise.zustand?.unterwegs?.includes(a.tripId))));
	// Ein Anschluss ist abgefahren, bevor der eigene Zug ankam: Die Reise steht an diesem Umstieg.
	// Die Antwort auf die Rückfrage schlägt die Daten: „ja“ ist nie verpasst, „nein“ immer.
	const antwort = (i) => reise.zustand?.antworten?.[frageSchluessel(plan[i + 1].zug, plan[i + 1].planAb)];
	const iVerpasst = plan.findIndex((p, i) => i < plan.length - 1 && !korrigiert(reise, i + 1)
		&& (antwort(i) === 'nein' || (antwort(i) !== 'ja' && zuFrueh(p, plan[i + 1], jetzt))));
	const alleFertig = plan.every((p) => p.status === 'fertig');
	const beendet = alleFertig && iVerpasst < 0;
	const iAktuell = iVerpasst >= 0 ? iVerpasst : alleFertig ? plan.length - 1 : plan.findIndex((p) => p.status !== 'fertig');
	const aktuell = plan[iAktuell];
	const nun = new Date(jetzt).toISOString();
	const orte = [];
	if (!beendet) {
		// seit: Man ist mit dem Zug davor schon dort angekommen (am Start weiß die App das nicht).
		if (aktuell.status === 'kommt') {
			const unterwegs = iAktuell > 0 && ms(plan[iAktuell - 1].an) > jetzt;
			const da = unterwegs ? plan[iAktuell - 1].an : nun;
			// Nach einer Korrektur ist man hier, die Ankunft des Zugs davor war an einem anderen Bahnhof.
			orte.push({halt: wartetIn(reise.abschnitte, iAktuell), an: da, steht: true, 
				seit: iAktuell > 0 && !unterwegs && !korrigiert(reise, iAktuell) ? plan[iAktuell - 1].an : reise.abschnitte[iAktuell].wartet?.seit ?? null});
		}
		if (aktuell.status === 'fertig') orte.push({halt: aktuell.nach, an: nun, steht: true, seit: aktuell.an});
		for (const h of aktuell.kommende) {
			// Vom Reiseziel aus wird nicht gesucht, auch nicht vom letzten Ausstieg, wenn der Rest ein Fußweg ist.
			if (iAktuell === plan.length - 1 && (gleicherHalt(h, reise.zielHalt) || (aktuell.fussDanachMin && gleicherHalt(h, aktuell.nach)))) continue;
			// Unterwegs aus einem Bus auszusteigen bringt nichts.
			if (istStadt(aktuell) && !gleicherHalt(h, aktuell.nach)) continue;
			orte.push({halt: {id: h.id, name: h.name}, an: h.an, steht: false});
		}
		// Reißt ein Anschluss, braucht es dort eine Weiterfahrt, auch wenn er erst nach einem späteren Zug kommt.
		// Ist er gefährdet, wird dort ebenso gesucht: für den Plan B. Gesucht wird ab der erwarteten Ankunft
		// an diesem Bahnhof. Hält ein Zug laut Bahn nicht an seinem Ausstieg, reißt der Plan dort, auch am Ziel der Reise.
		// Es zählt die Stufe ohne Trend.
		const stufeBei = (i) => i < plan.length - 1 && !korrigiert(reise, i + 1) ? umstiegLage(plan[i], plan[i + 1], jetzt, 0).stufe : null;
		const kBruch = plan.findIndex((p, i) => i >= iAktuell && (p.haltFehlt || stufeBei(i) === 'nicht_erreichbar'));
		const kGefahr = plan.findIndex((p, i) => i >= iAktuell && (kBruch < 0 || i < kBruch) && stufeBei(i) === 'gefaehrdet');
		for (const k of [kGefahr, kBruch].filter((k) => k >= 0)) {
			// Hält der Zug dort laut Bahn nicht, reißt der Plan am letzten Halt davor (ohne einen: am Einstieg).
			const bei = !plan[k].haltFehlt ? {...plan[k].nach, an: plan[k].an}
				: plan[k].ersatz ?? {...plan[k].von, an: plan[k].ab};
			const da = orte.find((o) => gleicherHalt(o.halt, bei));
			if (da) da.bruch = k;
			else orte.push({halt: {id: bei.id, name: bei.name}, an: bei.an, steht: false, bruch: k});
		}
	}
	// Reihenfolge nach Wichtigkeit: wo der Plan reißt, wo man steht, dann der geplante Umstieg, dann die nächsten Halte.
	const rang = (o) => o.bruch != null ? -1 : o.steht ? 0 : iAktuell < plan.length - 1 && gleicherHalt(o.halt, aktuell.nach) ? 1 : 2;
	orte.sort((x, y) => rang(x) - rang(y) || ms(x.an) - ms(y.an));
	return {plan, iAktuell, beendet, orte};
}

// reise:   {abschnitte, startHalt, zielHalt, ticket: {art, ziel, planAn}, ankunft (Plan am Ziel), zustand}
// laeufe:  Zuglauf je Abschnitt des Plans (oder null)
// suchen:  [{halt: {id, name}, zeit, verbindungen}] – Verbindungssuchen ab kommenden Halten
// bahn:    {Stelle im Plan: {plan, zeit, gleis, gleisPlan, ausfall}} – Ankunft laut Bahn am Ausstieg des Zugs. Nicht nach
//          Namen: Dieselbe Linie kann zweimal vorkommen (S 1 zum Bahnhof und S 1 am Ziel).
// verlauf: frühere Lagen [{zeit, lage}]
// dticket: Die Person hat ein Deutschlandticket. Dann ist ein Regionalzug anstelle des gebuchten Fernzugs ohne Weiteres frei.
export function berechne({reise, laeufe, suchen, bahn, verlauf, dticket = false, jetzt = Date.now()}) {
	const {plan, iAktuell, beendet, orte} = planLage(reise, laeufe, jetzt);
	const letzter = plan.at(-1);
	const aktuell = plan[iAktuell];

	const zugVersp = aktuell.verspAn;
	const zugTendenz = tendenz(verlauf, jetzt, zugVersp, 'zugVersp');
	const wachstum = zugTendenz.richtung === 'wächst' ? zugTendenz.minuten : 0;

	const umstiege = plan.slice(0, -1).map((p, i) => korrigiert(reise, i + 1) ? null : umstiegLage(p, plan[i + 1], jetzt, i === iAktuell ? wachstum : 0,
		reise.zustand?.antworten?.[frageSchluessel(plan[i + 1].zug, plan[i + 1].planAb)]));
	plan.forEach((p, i) => { p.umstieg = umstiege[i] ?? null; });

	// Namen aus dem eigenen Plan sind lesbarer als die der Verbindungssuche ("Hauptbahnhof").
	const bekannte = [reise.startHalt, reise.zielHalt, ...reise.abschnitte.flatMap((a) => [a.von, a.nach]),
		...(laeufe || []).flatMap((l) => l?.halte ?? [])].filter((h) => h?.id);
	const namen = (id, name) => bekannte.find((h) => gleicherHalt(h, {id}))?.name ?? name;

	// Auf der letzten Meile gelten Busse nur ab dem Übergabebahnhof (meile.js).
	const meile = mitBus(reise) ? {uebergabe: uebergabe(reise)} : null;

	// Alle brauchbaren Optionen aus den Suchen.
	const optionen = [];
	// Woher man an einem Suchort kommt, und was dort der Plan ist.
	const lageAm = (ort) => {
		// Der Zug, mit dem man an diesem Halt ankommt: der aktuelle, oder bei einem späteren Bruch der Zug davor.
		const iBasis = ort.bruch != null && ort.bruch > iAktuell ? ort.bruch : iAktuell;
		const ankommend = plan[iBasis];
		const istUmstieg = gleicherHalt(ort.halt, ankommend.nach);
		const amStart = Boolean(ort.steht) && aktuell.status === 'kommt';
		const restPlan = folge(plan.slice(amStart ? iAktuell : iBasis + 1));
		// Man sitzt im Bus oder kommt mit einem an: Dann geht es an jeder Haltestelle weiter.
		const aufMeile = istStadt(aktuell) || istStadt(ankommend);
		return {iBasis, ankommend, istUmstieg, amStart, restPlan, aufMeile};
	};
	const optionAm = (v, ort) => {
		const {iBasis, ankommend, istUmstieg, amStart, restPlan} = lageAm(ort);
		if (!v.abschnitte.length || v.abschnitte.some((a) => a.ausfall || istFlix(a.zug))) return null;
		// Im eigenen Zug sitzen bleiben ist keine Alternative; das findet die Suche ab dem späteren Halt.
		if (!ort.steht && v.abschnitte.some((x) => x.tripId === ankommend.tripId)) return null;
		if (ms(v.abschnitte[0].ab) < ms(erreichtAb(v.abschnitte[0], ort.an, ort.seit))) return null;
		const o = option(v, {id: ort.halt.id, name: namen(ort.halt.id, ort.halt.name)}, ort.an, namen, ort.seit);
		o.istPlan = (istUmstieg || amStart) && folge(v.abschnitte) === restPlan;
		o.ab = {istUmstieg, amStart, iBasis};
		// Man steht schon dort: Eine eigene Ankunft gibt es nicht (am Start) oder sie steht in seit.
		if (ort.steht) o.hier = true;
		return o;
	};
	const gefunden = [];
	for (const s of suchen || []) {
		const ort = orte.find((o) => gleicherHalt(o.halt, s.halt));
		if (!ort?.an) continue;
		const {aufMeile} = lageAm(ort);
		const moeglich = meile ? s.verbindungen.filter((v) => v.abschnitte.length && meileErlaubt(v.abschnitte, {start: s.halt, ...meile, aufMeile})) : s.verbindungen;
		// Beim Ticket „Nur Nahverkehr“ zählen Verbindungen mit Fernzug nirgends, auch nicht aus einer Suche von vor dem Wechsel.
		const gueltig = nurNahverkehr(reise) ? moeglich.filter((v) => !v.abschnitte.some((a) => a.fern)) : moeglich;
		for (const v of gueltig) {
			const o = optionAm(v, ort);
			if (!o) continue;
			gefunden.push({v, ort, stand: s.zeit});
			o.spaeter = gueltig
				.filter((w) => w !== v && w.abschnitte.length && ms(w.abschnitte[0].ab) > ms(v.abschnitte[0].ab) && !w.abschnitte.some((a) => a.ausfall))
				.map((w) => ankunftAmZiel(w.abschnitte.at(-1))).sort((a, b) => ms(a) - ms(b))[0] ?? null;
			o.vollstaendig = s.verbindungen.length < (meile ? SUCHE_ANZAHL_BUS : SUCHE_ANZAHL);
			o.stand = s.zeit;
			optionen.push(o);
		}
	}
	// Hält der gefundene Zug auch an einem späteren Halt des eigenen, lässt sich dort ebenso umsteigen (ICE 1021 in
	// Düsseldorf oder Köln, 30.12.2026). Die Suche ab dort zeigt ihn nicht sicher: Sie liefert nur wenige Verbindungen.
	for (const {v, ort, stand} of gefunden) {
		for (const bei of orte) {
			if (bei.steht || ms(bei.an) <= ms(ort.an)) continue;
			if (optionen.some((o) => gleicherHalt(o.ausstieg, bei.halt) && folge(o.abschnitte) === folge(v.abschnitte))) continue;
			const w = spaeterEinsteigen(v, bei.halt);
			if (!w || (meile && !meileErlaubt(w.abschnitte, {start: bei.halt, ...meile, aufMeile: lageAm(bei).aufMeile}))) continue;
			const o = optionAm(w, bei);
			if (o) optionen.push({...o, spaeter: null, vollstaendig: false, stand});
		}
	}

	// Erwartete Ankunft: der Plan, solange jeder Anschluss hält. Sonst frühestens die nächste erlaubte Weiterfahrt.
	// Der Plan reißt an einem Umstieg, der ohne Trend nicht erreichbar ist. Ein späterer Zug, der laut Bahn nicht
	// an seinem Ausstieg hält, reißt den Plan dort, auch ohne Umstieg danach.
	const iBruch = beendet ? -1 : plan.findIndex((p, i) => i >= iAktuell
		&& (umstiege[i]?.stufeOhneTrend === 'nicht_erreichbar' || (i > iAktuell && p.haltFehlt)));
	const planAusfall = !beendet && aktuell.ausfall;
	const geplatzt = iBruch >= 0 || planAusfall;
	// Hält der Plan, ist aber ein kommender Umstieg gefährdet (ohne Trend), ist er in Gefahr.
	const iGefahr = beendet || geplatzt ? -1 : umstiege.findIndex((u, i) => i >= iAktuell && u?.stufeOhneTrend === 'gefaehrdet');
	// Plan B gibt es auch, wenn nur der Trend den Umstieg gefährdet: Sein Bahnhof wird ohnehin abgesucht.
	const iPlanB = beendet || geplatzt ? -1 : umstiege.findIndex((u, i) => i >= iAktuell && u?.stufe === 'gefaehrdet');
	let farbe = 'sicher', verpasst = null, bahnhof = null, bruch = null, fehltBei = null, grund = null;
	umstiege.forEach((u, i) => { if (i >= iAktuell && u) farbe = schlechtere(farbe, u.ampel); });
	if (geplatzt) {
		fehltBei = planAusfall ? (aktuell.haltFehlt ? aktuell : null) : plan[iBruch].haltFehlt ? plan[iBruch] : null;
		bahnhof = fehltBei?.ersatz ? {id: fehltBei.ersatz.id, name: fehltBei.ersatz.name}
			: planAusfall ? (aktuell.status === 'kommt' ? wartetIn(reise.abschnitte, iAktuell) : aktuell.nach) : plan[iBruch].nach;
		bruch = planAusfall ? null : umstiege[iBruch];
		if (bruch?.verpasst) verpasst = {bahnhof: bahnhof.name};
		grund = fehltBei ? `${fehltBei.zug} hält laut Bahn nicht in ${fehltBei.nach.name}`
			: planAusfall ? `${aktuell.zug} fällt aus` : bruch.ausfall ? `Anschluss in ${bahnhof.name} fällt aus`
			: bruch.verpasst ? `Anschluss in ${bahnhof.name} verpasst` : `Anschluss in ${bahnhof.name} voraussichtlich nicht erreichbar`;
		// Der Plan ist geplatzt: Die Karte zeigt das, auch wenn die schnellste Alternative sicher ist.
		farbe = 'unwahrscheinlich';
	}
	// Wo weitergefahren wird: am Bruch (frühestens), sonst am gefährdeten Umstieg (Plan B).
	const weiterBei = geplatzt ? bahnhof : iPlanB >= 0 ? plan[iPlanB].nach : null;
	// Hat man auf die Rückfrage „Nein“ gesagt, sitzt man nicht in diesem Zug: Er ist keine Weiterfahrt mehr.
	const neinGesagt = (o) => reise.zustand?.antworten?.[frageSchluessel(o.abschnitte[0].zug, o.abschnitte[0].planAb)] === 'nein';

	// Ticketstatus: gilt, prüfen (womöglich aufgehoben, bitte bestätigen), aufgehoben, Flexpreis, nur Nahverkehr.
	const ticket = reise.ticket;
	const zielHalt = reise.zielHalt;
	const {ticketBisZiel, iTicketEnde, hinterTicketziel, iTicketStart} = ticketImPlan(reise, plan, iAktuell);
	const schwelle = zugbindungAb(reise);
	const ticketZug = plan[iTicketEnde] ?? null;
	const ungeschuetzt = iTicketStart > 0 && ((iBruch >= 0 && iBruch < iTicketStart) || (planAusfall && iAktuell < iTicketStart));
	const bruchVorTicketziel = !ungeschuetzt && ((iBruch >= 0 && (ticketBisZiel || iTicketEnde < 0 || iBruch < iTicketEnde))
		|| (planAusfall && (ticketBisZiel || iTicketEnde < 0 || iAktuell <= iTicketEnde)));
	// Den Zug zum Ticketziel erreicht man nach dem Bruch nicht mehr: Seine Prognose sagt dann nichts über die eigene Ankunft.
	const ticketZugVerloren = (iBruch >= 0 && iTicketEnde > iBruch) || (planAusfall && iTicketEnde > iAktuell);
	// Bei getrennten Fahrscheinen bleibt die Zugbindung bestehen: Dort zählt die Prognose des Ticketzugs weiter.
	const ticketZugWeg = !ungeschuetzt && ticketZugVerloren;
	const bahnEintrag = ticketZug ? bahn?.[iTicketEnde] : null;
	const bahnVersp = bahnEintrag && !ticketZugWeg ? minuten(bahnEintrag.zeit, bahnEintrag.plan) : null;
	const ticketAusfall = plan.find((p) => p.aufTicket && p.ausfall && (!p.haltFehlt || p.gestrichen)) ?? (bahnEintrag?.ausfall ? ticketZug : null);
	// Ein fehlender Halt ist kein gemeldeter Ausfall (ein gestrichener schon): Die Zugbindung bestätigt man selbst im DB Navigator.
	const ticketFehlt = plan.slice(iAktuell).find((p, k) => p.aufTicket && p.haltFehlt
		&& (ticketBisZiel || iTicketEnde < 0 || iAktuell + k <= iTicketEnde));
	// Aufheben muss die Bahn die Zugbindung selbst: Das bestätigt man nach einem Blick in den DB Navigator mit dem Schalter.

	// Was die Zugbindung laut Daten gerade aufhebt, und der Zug, an dem es liegt.
	const kennung = (p) => `${p.zug}@${p.planAb}>${p.nach.name}`;
	let anlass = null;
	if (ohneZugbindung(ticket)) {
		// Ohne Zugbindung gibt es nichts aufzuheben.
	} else if (ticketAusfall) {
		anlass = {anlass: 'ausfall', grund: ticketAusfall.gestrichen ? haeltNicht(ticketAusfall, ticketAusfall.nach.name) : `${ticketAusfall.zug} fällt aus`, zug: kennung(ticketAusfall)};
	} else if (verpasst && bruchVorTicketziel) {
		// Laut Bahn fällt die Zugbindung auch, wenn der Anschluss nicht erreicht wurde.
		anlass = {anlass: 'verpasst', grund: `Anschluss in ${verpasst.bahnhof} verpasst`, zug: kennung(plan[iBruch + 1] ?? plan[iBruch])};
	} else if (bahnVersp != null && bahnVersp >= schwelle) {
		anlass = {anlass: 'prognose', grund: `Die Bahn erwartet ${ticketZug.zug} mit +${bahnVersp} Minuten in ${ticketZug.nach.name}`, zug: kennung(ticketZug), versp: bahnVersp};
	}
	// Eine Freigabe aus einer Runde davor gilt weiter, auch wenn der Zug, an dem sie lag, nach einer Wahl nicht mehr im
	// Plan steht. Steht er noch darin, und die Daten sagen es nicht mehr (Prognose gesunken, Ausfall zurückgenommen),
	// weiß die App nicht, ob die Bahn dabei bleibt: Dann ist es zu prüfen (offen), auch nach einer späteren Wahl.
	// Einen laut Daten verpassten Zug, in dem die Person doch sitzt, hat es nie gegeben.
	const erreicht = (p) => reise.zustand?.antworten?.[frageSchluessel(p.zug, p.planAb)] === 'ja';
	const imPlan = plan.find((p) => kennung(p) === reise.zustand?.freigabe?.zug);
	const gemerkt = imPlan && reise.zustand.freigabe.anlass === 'verpasst' && erreicht(imPlan) ? null : reise.zustand?.freigabe ?? null;
	const gemerktGilt = Boolean(gemerkt) && !gemerkt.offen && !imPlan;
	const freigabe = anlass && !(gemerktGilt && anlass.anlass === 'prognose') ? anlass
		: gemerkt && !gemerktGilt ? {...gemerkt, offen: true} : gemerkt;

	let ticketstand = 'gilt', ticketGrund = null;
	if (ohneZugbindung(ticket)) {
		ticketstand = ticket.art === 'nahverkehr' ? 'nahverkehr' : 'flex';
	} else if (reise.zustand?.handschalter) {
		ticketstand = 'aufgehoben'; ticketGrund = 'von Hand eingetragen: laut Bahn aufgehoben';
	} else if (anlass || gemerktGilt) {
		ticketstand = 'aufgehoben'; ticketGrund = freigabe.grund;
	} else if (ticketFehlt) {
		ticketstand = 'pruefen';
		ticketGrund = `${ticketFehlt.zug} hält laut Bahn nicht in ${ticketFehlt.nach.name}. ${PRUEFEN_TEXT}`;
	} else if (bruch && bruchVorTicketziel && !bruch.ausfall) {
		ticketstand = 'pruefen';
		ticketGrund = `Anschluss in ${bahnhof.name} voraussichtlich nicht erreichbar${umstiege[iBruch].lautBahn ? '' : ' (eigene Rechnung)'}. ${PRUEFEN_TEXT}`;
	} else if (gemerkt) {
		ticketstand = 'pruefen';
		ticketGrund = `${gemerkt.anlass === 'prognose' ? `Die Bahn hatte zeitweise +${gemerkt.versp} Minuten erwartet, jetzt weniger` : `Zeitweise gemeldet: ${gemerkt.grund}`}. ${PRUEFEN_TEXT}`;
	}

	// Ein verpasster Anschluss, den das Ticket schützt (nicht vor dem ersten Ticketzug bei getrennten Fahrscheinen,
	// vor dem Ticketziel), hebt die Zugbindung auf (Q22). Frühestens und Plan B rechnen am gefährdeten oder nicht
	// erreichbaren Anschluss schon so; Zustand der Zugbindung und Liste bleiben, bis er wirklich verpasst ist.
	const geschuetzt = (i) => !(iTicketStart > 0 && i < iTicketStart) && (ticketBisZiel || iTicketEnde < 0 || i < iTicketEnde);
	const heute = (o) => betriebstag(o.ankunft) <= betriebstag(reise.ankunft);

	// Oben zählt die schnellste Weiterfahrt, die das Ticket schon jetzt sicher erlaubt, oder am geschützten Anschluss
	// nach dem Verpassen. Ist eine schnellere nur mit aufgehobener Zugbindung möglich, steht sie als „falls aufgehoben“ daneben.
	// Ein Regionalzug, der den gebuchten Fernzug ganz ersetzt, kommt erst dran, wenn es sonst nichts gibt: Er gilt erst nach
	// aufgehobener Zugbindung. Am geschützten Anschluss ist sie das, sobald er verpasst ist.
	const rechte = rechteVon(reise, plan, iAktuell);
	const ersetzt = (o) => dticket || ohneZugbindung(ticket) || ticketstand === 'aufgehoben' ? null
		: ersetzterFernzug(reise, plan.slice(o.ab.amStart ? iAktuell : o.ab.iBasis + 1), o.abschnitte);
	const sicherErlaubt = (o) => erlaubnis(o, {...rechte, ticketstand}).erlaubt;
	const freiSobaldVerpasst = (o) => erlaubnis(o, {...rechte, ticketstand: 'aufgehoben'}).erlaubt;
	// Die Weiterfahrt am Umstieg i, im Bahnhof bei: alle, die in Frage kommen, und die beste erlaubte.
	// anschluss: der Zug, der dort nicht erreicht wird; abPuffer: Nur, was mindestens so lange nach der eigenen Ankunft fährt.
	const weiterfahrtBei = (i, bei, anschluss, abPuffer) => {
		const frei = anschluss && !anschluss.verpasst && geschuetzt(i) ? bei : null;
		const dort = !bei ? [] : optionen
			.filter((o) => gleicherHalt(o.ausstieg, bei) && !o.istPlan && o.abfahrtInMin >= 0 && o.ersterPufferMin >= abPuffer && !neinGesagt(o))
			.sort((a, b) => ms(a.ankunft) - ms(b.ankunft));
		// Der Umstieg in den ersten Zug muss mindestens knapp sein. Steht man schon am Bahnhof, zählt er ab der eigenen
		// Ankunft dort; dann reicht, dass der Zug noch nicht weg ist.
		const bequem = dort.filter((o) => o.ersterPufferMin >= KNAPP_AB_MIN);
		// Der letzte Bus des Tages zählt auch, wenn er nur knapp zu schaffen ist: „Heute fährt keiner mehr“ wäre falsch.
		const letzteKnapp = meile && !bequem.some(heute) ? dort.filter((o) => heute(o) && o.pufferMin >= 0) : [];
		const kandidaten = letzteKnapp.length ? letzteKnapp : bequem;
		const erlaubte = kandidaten.filter((o) => sicherErlaubt(o) || (frei && freiSobaldVerpasst(o)));
		return {frei, kandidaten, beste: (frei ? null : erlaubte.find((o) => !ersetzt(o))) ?? erlaubte[0] ?? null};
	};
	// Als Plan B nur, was nach dem gefährdeten Zug des Plans fährt.
	const nachDem = (i) => (umstiege[i]?.pufferMin ?? 0) + 1;
	const {frei: freiNachVerpassen, kandidaten, beste: amBruch} = geplatzt
		? weiterfahrtBei(iBruch, weiterBei, fehltBei ? null : bruch, 0)
		: weiterfahrtBei(iPlanB, weiterBei, umstiege[iPlanB] ?? null, nachDem(iPlanB));
	// Steht der Bruch erst bevor, kommt man oft schneller weiter, wenn man vorher anders fährt: mit einem früheren Regionalzug
	// zum selben ICE, oder ab einem Halt davor. Ohne Weiterfahrt am Bruch zählt jede solche Verbindung.
	// Nur an einem Umstieg: Fällt der eigene Zug aus, sagt sein Fahrplan nichts mehr über die Halte davor.
	const davor = !bruch || bruch.verpasst || fehltBei ? null : optionen
		.filter((o) => !o.istPlan && !gleicherHalt(o.ausstieg, weiterBei) && o.abfahrtInMin >= 0 && o.pufferMin >= KNAPP_AB_MIN && !neinGesagt(o) && sicherErlaubt(o) && !ersetzt(o))
		.sort((a, b) => ms(a.ankunft) - ms(b.ankunft))[0] ?? null;
	const weiterOption = davor && (!amBruch || minuten(amBruch.ankunft, davor.ankunft) >= SCHNELLER_EMPFEHLEN_MIN) ? davor : amBruch;
	const schnellste = kandidaten[0] ?? null;
	const zuegeVon = (o) => o.abschnitte.map((a) => a.zug).join(', ');
	const weiterfahrt = (o, frei = freiNachVerpassen) => !o ? null : {
		optionId: o.id, bahnhof: o.ausstieg, zuege: o.abschnitte.map((a) => a.zug),
		erster: {zug: o.abschnitte[0].zug, ab: o.abschnitte[0].ab, planAb: o.abschnitte[0].planAb},
		ankunft: o.ankunft, abweichungMin: minuten(o.ankunft, reise.ankunft), stufe: stufe(o.pufferMin),
		nachVerpassenFrei: !sicherErlaubt(o) || Boolean(frei && ersetzt(o)),
		...(!frei && ersetzt(o) ? {ersetzt: ersetzt(o)} : {}),
	};
	const weiter = geplatzt ? weiterfahrt(weiterOption) : null;
	const planB = geplatzt ? null : weiterfahrt(weiterOption);
	// Klappt der nächste Umstieg voraussichtlich, steht trotzdem schon da, womit es sonst weiterginge: dieselbe Auswahl wie
	// Plan B, damit nicht ein anderer Zug erscheint, sobald der Anschluss gefährdet ist. Gesucht wird dafür nichts extra.
	const iNaechster = beendet || geplatzt ? -1 : umstiege.findIndex((u, i) => i >= iAktuell && u);
	const haelt = ['sicher', 'knapp'].includes(umstiege[iNaechster]?.stufe);
	const daneben = haelt ? weiterfahrtBei(iNaechster, plan[iNaechster].nach, umstiege[iNaechster], nachDem(iNaechster)) : null;
	const sonst = daneben ? weiterfahrt(daneben.beste, daneben.frei) : null;
	const fallsFrei = schnellste && schnellste !== weiterOption && (!weiterOption || ms(schnellste.ankunft) < ms(weiterOption.ankunft))
		? {zuege: zuegeVon(schnellste), ab: schnellste.abschnitte[0].ab, ankunft: schnellste.ankunft, abweichungMin: minuten(schnellste.ankunft, reise.ankunft)}
		: null;
	// Ohne Weiterfahrt ist die Ankunft offen: keine Planzeit vortäuschen.
	const erwartet = geplatzt ? weiter?.ankunft ?? null : ankunftAmZiel(letzter);
	const hinweis = !geplatzt ? null
		: weiter ? `${grund}, schnellste Alternative: ${weiter.zuege.join(', ')}`
		: fallsFrei ? `${grund}, mit geltender Zugbindung noch keine Weiterfahrt gefunden`
		: `${grund}, noch keine Weiterfahrt gefunden`;
	const abweichung = erwartet ? minuten(erwartet, reise.ankunft) : null;
	const ankunftTendenz = tendenz(verlauf, jetzt, abweichung, 'abweichungMin');

	const besteWeiter = weiterOption ?? schnellste;
	// Fahrgastrechte reichen nur bis zum letzten Zug: Mit letzter Meile zählt dessen Ankunft, nicht die an der Haltestelle.
	// Reißt der Plan erst am Bus, ist der letzte Zug der des Plans; sonst der der Weiterfahrt.
	const iMeile = meileAb(plan);
	const nurBusGerissen = Boolean(meile) && geplatzt && (iMeile < 0 ? false : iBruch >= 0 ? iBruch >= iMeile - 1 : iAktuell >= iMeile) && !fehltBei;
	const zugAn = (o) => (o && letzterZug(o.abschnitte)?.an) ?? null;
	const rechteAnkunft = !meile ? {plan: reise.ankunft, erwartet, moeglich: besteWeiter?.ankunft ?? null} : {
		plan: letzterZug(reise.planUrsprung)?.planAn ?? letzterZug(reise.abschnitte)?.planAn ?? reise.ankunft,
		erwartet: geplatzt && !nurBusGerissen ? zugAn(weiterOption) : letzterZug(plan)?.an ?? null,
		moeglich: nurBusGerissen ? letzterZug(plan)?.an ?? reise.ankunft : zugAn(besteWeiter),
	};
	const rechteAbweichung = rechteAnkunft.erwartet ? minuten(rechteAnkunft.erwartet, rechteAnkunft.plan) : null;

	// Regionalzüge sind mit einem Fernverkehrsticket frei zu wählen, auch beim Sparpreis. Wer selbst einen späteren nimmt,
	// hat keine Verspätung im Sinn der Zugbindung: Dann zählt nur, was der gewählte Zug selbst zu spät ist.
	const freiGewaehlt = !geplatzt && letzter.gewaehlt && !letzter.fern && selbstGewaehlt(reise, plan);
	const ticketAbweichung = freiGewaehlt ? minuten(rechteAnkunft.erwartet, (letzterZug(plan) ?? letzter).planAn) : rechteAbweichung;

	// Nach einem geplatzten Anschluss vor dem Ticketziel gilt näherungsweise die Verspätung am Reiseziel.
	const eigeneVersp = ungeschuetzt ? (ticketZug ? minuten(ticketZug.an, ticket.planAn ?? ticketZug.planAn) : null)
		: ticketBisZiel || bruchVorTicketziel ? ticketAbweichung
		: ticketZug ? minuten(ticketZug.an, ticket.planAn ?? ticketZug.planAn) : ticketAbweichung;
	if (ticketstand === 'gilt' && eigeneVersp != null && eigeneVersp >= schwelle) {
		ticketstand = 'pruefen'; ticketGrund = `Deine Ankunft laut App: +${eigeneVersp} Minuten. ${PRUEFEN_TEXT}`;
	} else if (ticketstand === 'gilt' && eigeneVersp != null && eigeneVersp >= schwelle - 5) {
		ticketGrund = `Kurz davor: +${eigeneVersp} Minuten, ab ${schwelle} fällt die Zugbindung`;
	}

	// Alternativen: je Zugfolge nur einmal, mit dem besten Puffer. Die anderen Bahnhöfe, an denen man in denselben Zug
	// umsteigen kann, stehen dabei (auch), nach eigener Ankunft.
	const beste = new Map();
	for (const o of optionen) {
		if (o.istPlan) continue;
		const schluessel = folge(o.abschnitte);
		const alt = beste.get(schluessel);
		if (!alt || o.pufferMin > alt.pufferMin) beste.set(schluessel, o);
	}
	const fertigVon = (o) => {
		const recht = erlaubnis(o, {...rechte, ticketstand, freiNachVerpassen});
		const statt = recht.erlaubt ? ersetzt(o) : null;
		const umstiegeOption = o.abschnitte.length - (o.ab.amStart ? 1 : 0);
		const umstiegePlan = plan.length - 1 - o.ab.iBasis;
		const kostet = o.spaeter ? minuten(o.spaeter, o.ankunft) : null;
		return {
			id: o.id, ausstieg: o.ausstieg, eigenAn: o.eigenAn, seit: o.seit, ...(o.hier ? {hier: true} : {}), abschnitte: o.abschnitte,
			ankunft: o.ankunft, gewinnMin: erwartet ? minuten(erwartet, o.ankunft) : null,
			pufferMin: o.pufferMin, ...(o.pufferFussMin ? {pufferFussMin: o.pufferFussMin} : {}), ampel: o.ampel, dankVerspaetungMin: o.dankVerspaetungMin,
			zusatzUmstiege: Math.max(0, umstiegeOption - umstiegePlan),
			erlaubt: recht.erlaubt, vermerk: statt ? ersetztText(statt, Boolean(freiNachVerpassen) && gleicherHalt(o.ausstieg, freiNachVerpassen)) : recht.vermerk,
			...(statt ? {ersetzt: statt} : {}),
			// Was ein verpasster Anschluss kostet. Ohne spätere Verbindung am selben Tag: letzte Verbindung.
			folge: kostet != null ? {spaeterMin: kostet} : null,
			// Nur behaupten, wenn die Suche nicht an ihrer Obergrenze abgeschnitten wurde.
			letzte: o.spaeter ? tagOrt(o.spaeter) !== tagOrt(o.ankunft) : o.vollstaendig,
			stand: o.stand,
			stufe: stufe(o.pufferMin), versatzMin: minuten(o.ankunft, reise.ankunft),
		};
	};
	const fertig = [...beste].map(([schluessel, o]) => {
		const f = fertigVon(o);
		const auch = optionen.filter((x) => x !== o && !x.istPlan && x.pufferMin >= 0 && folge(x.abschnitte) === schluessel).map(fertigVon)
			.filter((x) => x.erlaubt === f.erlaubt && !x.ersetzt === !f.ersetzt).sort((a, b) => ms(a.eigenAn) - ms(b.eigenAn))
			// Der Laufweg steht schon an der Karte; er läge sonst mehrfach in jeder gespeicherten Lage.
			.map((x) => ({...x, abschnitte: x.abschnitte.map(({halte, ...a}) => a)}));
		return auch.length ? {...f, auch} : f;
	}).sort(nachRangUndAnkunft);
	// Hält der Plan, zählen nur Alternativen, die mindestens FRUEHER_AB_MIN früher ankommen. In Gefahr zählt jede.
	// Die Weiterfahrt, die erst nach verpasstem Anschluss frei ist, bleibt in Gefahr sichtbar, auch bei gewinnMin 0.
	// In Gefahr auch, wenn nur der Trend den Umstieg gefährdet: Das Kopfwort sagt dann „gefährdet“, die Liste darf
	// nicht „Du bist richtig unterwegs“ sagen. Gesucht wird dafür nicht zusätzlich (der Umstieg wird ohnehin abgesucht).
	const inGefahr = geplatzt || iGefahr >= 0 || iPlanB >= 0;
	const weiterIds = [weiter?.optionId, planB?.optionId].filter(Boolean);
	const frueher = (o) => o.gewinnMin != null && o.gewinnMin >= FRUEHER_AB_MIN;
	const bleibt = (o) => inGefahr && [o, ...(o.auch ?? [])].some((x) => weiterIds.includes(x.id));
	const erlaubtKandidaten = fertig.filter((o) => o.erlaubt && (inGefahr || frueher(o)));
	const zuletzt = (o) => bleibt(o) ? 0 : o.ersetzt ? 2 : 1;
	const erlaubte = [...erlaubtKandidaten].sort((a, b) => zuletzt(a) - zuletzt(b)).slice(0, MAX_ERLAUBT);
	const gesperrte = fertig.filter((o) => !o.erlaubt && (inGefahr ? o.gewinnMin == null || o.gewinnMin > 0 || bleibt(o) : frueher(o)));
	const gesperrtGezeigt = [...gesperrte.filter(bleibt), ...gesperrte.filter((o) => !bleibt(o))].slice(0, MAX_GESPERRT);
	const alternativen = [...erlaubte, ...gesperrtGezeigt].sort(nachRangUndAnkunft);
	const weitere = fertig.filter((o) => !alternativen.includes(o)).slice(0, MAX_WEITERE);

	// Hinweise zu Taxi und Hotel. Vorrang hat immer, was die Bahn selbst organisiert.
	const hinweise = [];
	if (ungeschuetzt) hinweise.push(`Der Anschluss an ${plan[iTicketStart].zug} ist nicht durch das Ticket geschützt: getrennte Fahrscheine.`);
	const planStunde = stundeOrt(rechteAnkunft.plan);
	if (planStunde < 5 && rechteAbweichung != null && rechteAbweichung >= 60) {
		hinweise.push('Planmäßige Ankunft zwischen 0 und 5 Uhr und mindestens 60 Minuten Verspätung: Ein Taxi kann erstattet werden (bis 120 €). Zuerst das Zugpersonal oder die Information ansprechen.');
	}
	// Wer um 23:50 ankommen sollte und um 0:15 ankommt, braucht weder Taxi noch Hotel.
	if (geplatzt && !nurBusGerissen && (!rechteAnkunft.moeglich
		|| (tagOrt(rechteAnkunft.moeglich) !== tagOrt(rechteAnkunft.plan) && minuten(rechteAnkunft.moeglich, rechteAnkunft.plan) >= 60))) {
		hinweise.push('Das Ziel ist heute womöglich nicht mehr erreichbar. Dann stehen Taxi oder Hotel im Raum. Zuerst das Zugpersonal oder die Information ansprechen, erst danach selbst buchen.');
	}

	// Kein Bus mehr am selben Betriebstag. Ohne Suchergebnis weiß die App es nicht; reißt der Plan schon bei den Zügen und
	// findet sich nichts, liegt es vielleicht an ihnen: Dann fehlt der Satz (kein), und nur der Weg bis zum Bahnhof bleibt.
	const gesucht = Boolean(weiterBei) && (suchen || []).some((s) => gleicherHalt(s.halt, weiterBei));
	const heuteNicht = Boolean(meile) && geplatzt && gesucht && (!besteWeiter || betriebstag(besteWeiter.ankunft) > betriebstag(reise.ankunft));
	const zugKommtHeute = besteWeiter && zugAn(besteWeiter) && betriebstag(zugAn(besteWeiter)) <= betriebstag(rechteAnkunft.plan);
	const letzteMeile = !heuteNicht ? null : {
		kein: nurBusGerissen || zugKommtHeute ? keinMehr(reise.planUrsprung?.some(istStadt) ? reise.planUrsprung : reise.abschnitte) : null,
		ziel: zielHalt.name,
		// Nur, wenn der Plan über ihn führt: Sonst lässt sich die Reise nicht dorthin kürzen (ohneLetzteMeile).
		bahnhof: gleicherHalt(zugteil(reise.abschnitte).at(-1)?.nach, meile.uebergabe) ? meile.uebergabe.name : null,
	};

	const stand = [...(laeufe || []).map((l) => l?.zeit), ...(suchen || []).map((s) => s.zeit)].filter(Boolean).sort()[0] ?? null;
	return {
		zeit: new Date(jetzt).toISOString(),
		beendet,
		inGefahr,
		ankunft: {
			plan: reise.ankunft, erwartet, abweichungMin: abweichung, ampel: beendet ? 'sicher' : farbe, hinweis,
			geplatzt, offen: geplatzt && !erwartet, weiter, planB, weiterAmpel: weiter ? weiterOption.ampel : null, fallsFrei,
			tendenz: ankunftTendenz.richtung,
		},
		sonst,
		abweichungMin: abweichung,
		zugVersp,
		zugTendenz: zugTendenz.richtung,
		ticket: {
			zustand: ticketstand, grund: ticketGrund, handschalter: Boolean(reise.zustand?.handschalter), bahnhof: bahnhof?.name ?? null,
			ziel: ticket.ziel?.name ?? zielHalt.name, eigeneVersp, bahnVersp, art: ticket.art,
			// Das Ticket endet vor dem Reiseziel und sein Zug ist am Ticketziel angekommen (liegt es nicht im Plan: man ist dahinter).
			// Ein angekommener Zug, den man verpasst hat oder nach einem Ausfall nicht erreicht, zählt nicht.
			zielErreicht: !ticketBisZiel && (iTicketEnde >= 0 ? !ticketZugVerloren && plan[iTicketEnde].status === 'fertig' : hinterTicketziel),
			// Der Zug des Tickets am Ticketziel; bei getrennten Fahrscheinen der erste Ticketzug und ob sein Anschluss ungeschützt ist.
			...(schwelle === ZUGBINDUNG_AB_MIN ? {} : {schwelle}),
			zug: ticketZug?.zug ?? null, ungeschuetzt, anschlussZug: iTicketStart > 0 ? plan[iTicketStart].zug : null,
		},
		freigabe,
		aktuell: iAktuell,
		plan: plan.map(({kommende, ...p}) => p),
		kommende: aktuell.kommende,
		verpasst,
		frage: offeneFrage({fragen: reise.zustand?.fragen, antworten: reise.zustand?.antworten, plan}, jetzt),
		// Nach verpasstem Anschluss: die Weiterfahrt, deren Frage unbeantwortet blieb und deren Zug abgefahren ist.
		// Die App nimmt an, dass man in ihr sitzt, bis die Reise mit ihrer Ankunft endet.
		angenommen: verpasst ? angenommeneWeiterfahrt({fragen: reise.zustand?.fragen, antworten: reise.zustand?.antworten}, jetzt) : null,
		alternativen,
		weitere,
		hinweise,
		// Mit letzter Meile endet der letzte Bus nicht immer am Ziel (Fußweg danach): Dann nennt der Plan es nicht.
		...(meile ? {reiseziel: zielHalt.name} : {}),
		...(letzteMeile ? {letzteMeile} : {}),
		aeltesteDaten: stand,
	};
}

// "Die nehme ich": Die gewählte Alternative ersetzt den Rest des Plans.
export function uebernehmen(reise, lage, alternative) {
	const i = lage.aktuell;
	const aktuell = reise.abschnitte[i];
	const amStart = (gleicherHalt(alternative.ausstieg, aktuell.von) || gleicherHalt(alternative.ausstieg, wartetIn(reise.abschnitte, i))) && lage.plan[i].status === 'kommt';
	// Führt die Wahl wieder zu einem gebuchten Zug (anderer Zubringer, derselbe ICE), steht er weiter auf dem Ticket: Fällt er
	// aus, hebt das die Zugbindung auf.
	const gebucht = (reise.planUrsprung ?? reise.abschnitte).filter((b) => b.aufTicket);
	const neu = alternative.abschnitte.map((a) => ({
		zug: a.zug, fern: a.fern, tripId: a.tripId, von: a.von, nach: a.nach,
		planAb: a.planAb, planAn: a.planAn, gleisAb: null, gleisAn: null, aufTicket: gebucht.some((b) => istGebuchter(a, b)), gewaehlt: true, ...stadtFelder(a),
	}));
	// Ein Fußweg zum alten Ziel gilt nicht mehr, wenn es danach anders weitergeht.
	const ohneWegDanach = (liste) => liste.map((a, j) => {
		if (j < liste.length - 1 || !a.fussDanachMin) return a;
		const {fussDanachMin, ...rest} = a;
		return rest;
	});
	// Ab dem korrigierten Startbahnhof: Auch der neue erste Zug hat keinen Umstieg vom Zug davor.
	if (amStart && aktuell.korrektur) Object.assign(neu[0], {korrektur: true}, aktuell.wartet && {wartet: aktuell.wartet});
	// Weiterfahrt ab einem späteren Umstieg, an dem der Plan reißt: Der Plan bleibt bis dorthin.
	const k = reise.abschnitte.findIndex((a, j) => j > i && gleicherHalt(reise.abschnitte[j - 1].nach, alternative.ausstieg));
	if (!amStart && k > i && !lage.kommende.some((h) => gleicherHalt(h, alternative.ausstieg))) return [...ohneWegDanach(reise.abschnitte.slice(0, k)), ...neu];
	const davor = reise.abschnitte.slice(0, i);
	if (!amStart) {
		// Der aktuelle Zug wird nur noch bis zum Ausstieg gefahren.
		const halt = lage.kommende.find((h) => gleicherHalt(h, alternative.ausstieg));
		davor.push({...aktuell, nach: alternative.ausstieg, planAn: halt?.planAn ?? aktuell.planAn, gleisAn: null});
	}
	return [...ohneWegDanach(davor), ...neu];
}

// Die Beobachtung beginnt zwei Stunden vor der Abfahrt. Davor gilt keine gespeicherte Lage, etwa
// nachdem ein vorn angehängtes Stück entfernt wurde und die Abfahrt dadurch später liegt.
export const BEOBACHTUNG_VORLAUF_MS = 2 * 3600_000;
export const sichtbareLage = (letzte, abfahrt, jetzt = Date.now()) =>
	letzte && jetzt >= new Date(abfahrt).getTime() - BEOBACHTUNG_VORLAUF_MS ? letzte : null;

// Alternativen nach dem Bahnhof, an dem man aussteigen müsste. Innerhalb einer Gruppe gilt die Ordnung der Liste:
// erst sicher/knapp, dann gefährdet/nicht erreichbar, jeweils nach Ankunft. Oben steht die Gruppe, deren erste
// Option in dieser Ordnung vorn liegt.
export function nachAusstieg(alternativen) {
	const gruppen = [];
	for (const o of [...alternativen].sort(nachRangUndAnkunft)) {
		const g = gruppen.find((x) => gleicherHalt(x.ausstieg, o.ausstieg));
		if (g) g.optionen.push(o);
		else gruppen.push({ausstieg: o.ausstieg, optionen: [o]});
	}
	return gruppen;
}

// Dieselbe Fahrt im Plan: gleicher Zug, gleiche Abfahrt am gleichen Halt (tripIds fehlen im gebuchten Plan manchmal).
export const gleicheFahrt = (a, b) => Boolean(a && b) && a.zug === b.zug && a.planAb === b.planAb && gleicherHalt(a.von, b.von);

// Ab welchem Abschnitt der aktuelle Plan von der gebuchten Verbindung abweicht; -1, wenn gar nicht.
// Ein gekürzter Zug (man steigt früher aus) zählt als Abweichung an seiner Stelle.
export function abweichungVomGebuchten(abschnitte, ursprung) {
	const n = Math.max(abschnitte.length, ursprung.length);
	for (let d = 0; d < n; d++) {
		if (!gleicheFahrt(abschnitte[d], ursprung[d]) || !gleicherHalt(abschnitte[d].nach, ursprung[d].nach)) return d;
	}
	return -1;
}

// Die gebuchte Verbindung neben dem aktuellen Plan, nachdem eine Alternative gewählt wurde: mit Live-Daten,
// und ob man noch zu ihr zurück kann. Das geht, solange man den gebuchten Weg nicht verlassen hat (im
// gekürzten Zug noch vor dem Ausstieg, oder der erste gewählte Zug ist noch nicht abgefahren) und die
// gebuchte Verbindung ab dort noch fahrbar ist.
// laeufe: Zuglauf je Abschnitt der gebuchten Verbindung; plan: der aktuelle Plan aus berechne.
export function gebuchtLage(reise, laeufe, plan, jetzt = Date.now()) {
	const ursprung = reise.planUrsprung;
	if (!ursprung?.length) return null;
	const d = abweichungVomGebuchten(reise.abschnitte, ursprung);
	if (d < 0) return null;
	const zuege = ursprung.map((a, i) => abschnittLage(a, laeufe?.[i] ?? null, jetzt));
	const umstiege = zuege.slice(0, -1).map((p, i) => umstiegLage(p, zuege[i + 1], jetzt, 0));
	const gekuerzt = gleicheFahrt(reise.abschnitte[d], ursprung[d]);
	const halte = zuege.map(({kommende, ...p}, i) => ({
		...p, umstieg: umstiege[i] ?? null,
		imPlan: i < d, bis: i === d && gekuerzt ? reise.abschnitte[d].nach.name : null,
	}));

	let zurueck = true, grund = null;
	// Fahrbar heißt: ab der Abweichung kein Ausfall und kein Anschluss, der nicht zu schaffen ist.
	const ausfall = zuege.slice(d).find((p) => p.ausfall);
	// Beim Umstieg in den ersten abweichenden Zug zählt auch der Anschluss dorthin.
	const bruch = umstiege.findIndex((u, i) => i >= (gekuerzt ? d : d - 1) && u.stufeOhneTrend === 'nicht_erreichbar');
	const fahrbar = !ausfall && bruch < 0;
	const hier = plan[d];
	if (gekuerzt ? hier && ms(hier.an) <= jetzt : ms(zuege[d].ab) <= jetzt || (hier && ms(hier.ab) <= jetzt)) {
		zurueck = false;
		grund = gekuerzt ? `Du bist in ${reise.abschnitte[d].nach.name} schon ausgestiegen.` : 'Der Zug ist schon abgefahren.';
	} else {
		if (ausfall) { zurueck = false; grund = ausfall.haltFehlt ? satz(`${haeltNicht(ausfall, ausfall.nach.name)}.`) : `${ausfall.zug} fällt aus.`; }
		else if (bruch >= 0) { zurueck = false; grund = `Der Anschluss in ${umstiege[bruch].bahnhof.name} ist nicht zu schaffen.`; }
	}
	const letzter = zuege.at(-1);
	return {zuege: halte, ab: d, ankunft: ankunftAmZiel(letzter), planAn: planAnkunft(letzter), abweichungMin: minuten(letzter.an, letzter.planAn), fahrbar, zurueck, grund};
}
