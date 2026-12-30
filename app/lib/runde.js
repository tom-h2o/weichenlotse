// Eine Runde für eine Reise: Zugläufe holen, Alternativen ab den kommenden Halten suchen,
// die Prognose der Bahn holen, die Lage berechnen und alles ablegen.
import {meldungen} from './melden.js';
import {senden} from './push.js';
import {messen, abrufeNehmen, zuglauf, verbindungen, tafel, hatBahnZugang, dhid, zugnummern, gleicherHalt} from './quellen.js';
import {berechne, planLage, stellenImLauf, bahnEinarbeiten, kommendeHalte, letzteBahnVersp, SUCHE_ANZAHL, SUCHE_ANZAHL_BUS, SAFETY_NET_VORLAUF_MIN, tafelStarts, tafelAufVerbindungen, gebuchtLage, gleicheFahrt, abweichungVomGebuchten} from './lage.js';
import {fragenMerken, annahme} from './rueckfrage.js';
import {fahrtFinden} from './anlegen.js';
import {istStadt} from './verkehr.js';
import {mitFuss} from './zeit.js';
import {mitBus, uebergabe, meileErlaubt, suchOrt, ankunftAmZiel} from './meile.js';
import {reiseAendern, fassungVon, lageSpeichern, letzteLagen, verspaetungenSeit, vermerken, suchenFrei, TAGESBUDGET, abrufeZaehlen, protokollVon, NACHLAUF_STUNDEN, hatDeutschlandticket} from './speicher.js';
import {gebuchtFortfuehren, suchPunkt, SUCHEN_HOECHSTENS, weiterWaehlen, weiterFortfuehren, weiterGilt, gebuchtFertig} from './gebucht.js';
import {nurNahverkehr} from './ticket.js';

export {TAGESBUDGET};
// So lange wird eine Push-Meldung wiederholt, die auf keinem Gerät ankam.
const PUSH_WIEDERHOLEN_MIN = 30;
const MAX_SUCHORTE = 5;
// Ruhig: alle Orte alle 15 Minuten. Unruhig: die nächsten zwei alle 5 Minuten. Es zählt das Alter der letzten Suche,
// nicht die Zahl der Runden: Mit offener Seite läuft jede Minute eine. Je eine Minute Luft, weil der Zeitgeber schwankt.
const SUCHE_ALT_MS = 14 * 60000;
const SUCHE_ALT_UNRUHIG_MS = 4 * 60000;
const ORTE_BEI_UNRUHE = 2;
const UNRUHE_AB_MIN = 5;
const TAFEL_VORLAUF_MIN = 10;
// Eine Tafel reicht etwa eine halbe Stunde, gerechnet mit der tatsächlichen Zeit: ICE 552 mit +38 stand
// ab 23:27 nicht auf der Bonner Tafel (plan 23:37). Fehlt der Zug auf einer Tafel mit Einträgen, wird
// in Schritten später nachgefragt.
const NACHFRAGEN_MIN = [30, 60, 90];
// Ein Zug kann seine Verspätung unterwegs aufholen: ICE 921 fuhr am 21.12.2026 in Hamburg mit +20 ab und kam laut
// Bahn pünktlich nach Bonn, weil er in Köln lange steht. Gefragt wird deshalb zuerst zur Planzeit plus Verspätung
// (dort steht er meist), dann ab der Planzeit bis dahin, dann später. Minuten nach der Planzeit.
const FRAGE_SCHRITT_MIN = 30;
function fragezeiten(verspMin) {
	const davor = [];
	for (let m = 0; m < verspMin; m += FRAGE_SCHRITT_MIN) davor.push(m);
	return [verspMin, ...davor, ...NACHFRAGEN_MIN.map((m) => verspMin + m)];
}
const NACHLAUF_MIN = 5;
// Kennt Transitous eine Fahrt-ID nicht mehr, sucht die Runde die Fahrt neu, je ID höchstens so oft.
const FAHRT_NEU_SUCHEN_MIN = 30;
// Für die Tendenz zählt der Stand vor rund einer Viertelstunde (9 bis 25 Minuten).
const TENDENZ_FENSTER_MS = 30 * 60000;
// Die Tafeln der Bahn werden für alle Züge der Reise gefragt: Die Bahn hat ihre Prognose für den
// Ausstieg oft Stunden vorher (ICE 552: Köln +26 schon um 18:45 für 23:14). Die Grenze von zwölf
// Stunden fängt nur Unsinn ab; beobachtet wird ohnehin erst zwei Stunden vor der Abfahrt.
const ABFAHRT_VORSCHAU_MIN = 12 * 60;
// Nach der Planzeit weiter fragen: Ein verspäteter Zug ist noch nicht ab- oder angekommen.
const TAFEL_RUECKBLICK_MIN = 90;

// Open Boards erlaubt 10 Anfragen pro Sekunde; mehr als fünf gleichzeitig fragt die App nicht, auch
// nicht, wenn zwei Runden zugleich laufen (etwa zweimal dieselbe Seite). Bei 429 einmal nachfragen.
const TAFELN_GLEICHZEITIG = 5;
const NOCHMAL_NACH_MS = 1200;

const schluessel = (halt) => dhid(halt.id) ?? halt.name;

// Lässt höchstens n Aufgaben zugleich laufen, die übrigen warten.
function schranke(n) {
	let laufend = 0;
	const wartend = [];
	return async (aufgabe) => {
		while (laufend >= n) await new Promise((weiter) => wartend.push(weiter));
		laufend += 1;
		try { return await aufgabe(); } finally { laufend -= 1; wartend.shift()?.(); }
	};
}
const tafelSchranke = schranke(TAFELN_GLEICHZEITIG);

export async function tafelHolen(art, ort, ab) {
	const r = await tafelSchranke(() => messen((signal) => tafel(art, ort, ab, signal)));
	if (r.status !== 429) return r;
	await new Promise((weiter) => setTimeout(weiter, NOCHMAL_NACH_MS));
	return tafelSchranke(() => messen((signal) => tafel(art, ort, ab, signal)));
}

// Verfolgt eine nicht genommene Option bis zu ihrer Ankunft, für den Rückblick.
async function verfolgen(eintrag, jetzt) {
	if (eintrag.angekommen) return eintrag;
	const r = await messen((signal) => zuglauf(eintrag.tripId, signal));
	if (!r.ok) return eintrag;
	// Hält ein Bus dort zweimal, zählt der Halt, der der zuletzt bekannten Ankunft am nächsten liegt.
	const abstand = (x) => Math.abs(new Date(mitFuss(x.an ?? x.planAn, eintrag.fussDanachMin) ?? 0) - new Date(eintrag.ankunft));
	const h = r.daten.halte.filter((x) => gleicherHalt(x, eintrag.ausstieg ?? eintrag.ziel)).sort((a, b) => abstand(a) - abstand(b))[0];
	const an = h ? mitFuss(h.an ?? h.planAn, eintrag.fussDanachMin) ?? eintrag.ankunft : eintrag.ankunft;
	return {...eintrag, ankunft: an, ausfall: r.daten.ausfall || Boolean(h?.ausfall), angekommen: new Date(an).getTime() <= jetzt};
}

// Für den Rückblick: die anderen gezeigten Optionen werden weiterverfolgt. ohne: die gewählte Option,
// auch an einem anderen Bahnhof derselben Karte. Den bisherigen Plan verfolgt der Eintrag der gebuchten Fahrt (gebucht.js).
export function weiterverfolgen(reise, lage, ohne = null) {
	return [
		...(reise.zustand.verfolgt || []),
		...(lage.alternativen ?? []).filter((o) => o.id !== ohne && !o.auch?.some((x) => x.id === ohne)).slice(0, 2).map((o) => ({
			name: `ab ${o.ausstieg.name}`, zuege: o.abschnitte.map((a) => a.zug), tripId: o.abschnitte.at(-1).tripId,
			ziel: reise.zielHalt, ankunft: o.ankunft, beiWahl: o.ankunft, angekommen: false,
			// Endet sie mit einem Fußweg, hält das Fahrzeug nicht am Ziel.
			...(o.abschnitte.at(-1).fussDanachMin ? {ausstieg: o.abschnitte.at(-1).nach, fussDanachMin: o.abschnitte.at(-1).fussDanachMin} : {}),
		})),
	].filter((e) => e.tripId).slice(-3);
}

// Eine Suche von einem Halt zum Ziel der Reise. Mit letzter Meile auch mit Bussen (suchOrt). Beim Ticket „Nur
// Nahverkehr“ ohne Fernzüge: Sie nähmen den Regionalzügen sonst die wenigen Plätze im Ergebnis.
function suchen(reise, halt, laeufe, ab) {
	const ziel = reise.zielHalt.id;
	const nurNah = nurNahverkehr(reise);
	if (!mitBus(reise)) return messen((signal) => verbindungen(halt.id, ziel, ab, SUCHE_ANZAHL, signal, {nurNah}));
	return messen((signal) => verbindungen(suchOrt(halt, reise, laeufe), ziel, ab, SUCHE_ANZAHL_BUS, signal, {nurNah, mitBus: true, start: halt, ziel: reise.zielHalt}));
}

// Die Antworten auf die Rückfrage für die gebuchte Fahrt: „Anderer Zug …“ steht in zustand.antworten als „nein“. Ob es
// „anders“ war, sagt nur der letzte Vermerk „antwort“ zu dieser Frage im Protokoll.
export function gebuchtAntworten(antworten, protokoll) {
	const anders = {};
	for (const v of protokoll ?? []) if (v.art === 'antwort' && v.daten?.schluessel) anders[v.daten.schluessel] = Boolean(v.daten.anders);
	return Object.fromEntries(Object.entries(antworten ?? {}).map(([k, a]) => [k, a === 'nein' && anders[k] ? 'anders' : a]));
}

// Die Zugläufe für das Weiterkommen der gebuchten Fahrt aus der Runde davor: nur für Abschnitte, die noch nicht
// feststehen. Gilt es nicht mehr oder ist es abgeschlossen, wird nichts geholt.
function weiterLaeufeHolen(eintrag) {
	const w = !eintrag?.fertig && weiterGilt(eintrag) && !eintrag.weiter.unbestimmt && !eintrag.weiter.angekommen ? eintrag.weiter : null;
	return Promise.all((w?.abschnitte ?? []).map(async (a) => {
		if (!a.tripId || (a.fest && a.abFest)) return null;
		const r = await messen((signal) => zuglauf(a.tripId, signal));
		return r.ok ? r.daten : null;
	}));
}

// Führt die gebuchte Fahrt eine Runde weiter (gebucht.js) und sucht, wenn nötig, ab der Bruchstelle: erst wenn sie
// feststeht, bei einem Ausfall auch das, wonach gesucht wird (endet der Zug unterwegs, sein Ausfall dort, sonst die
// Ankunft des Zugs davor), und höchstens SUCHEN_HOECHSTENS-mal je Reise (ein Fehlversuch der Quelle wird in einer
// späteren Runde wiederholt). Findet die Suche nichts oder ist das Tagesbudget aufgebraucht, gibt es keine (ohneSuche).
// Ein Weiterkommen für eine andere Stelle oder ein anderes Ziel (Anhängen, Entfernen, Ersetzen) fällt weg; das Ziel ist
// das gesuchte (weiter.fuer.ziel), nicht der Ausstieg des letzten Zugs, der neben dem Ziel liegen kann. Ein Weiterkommen
// von vor dieser Regel (ohne fuer.ziel) bleibt. laeufeWeiter: die Zugläufe für das bisherige Weiterkommen
// (weiterLaeufeHolen). darfSuchen: Nur der Takt sucht (gebuchtSuchen in runde), sonst wird nur weitergeführt.
// Gibt den Eintrag zurück und, wenn gesucht wurde, die Suche.
async function gebuchtMitfuehren(vorher, {reise, lage, antworten, laeufe, laeufeWeiter, budget, darfSuchen, jetzt}) {
	let e = gebuchtFortfuehren(vorher, {reise, lage, antworten, jetzt});
	if (e.fertig) return {eintrag: e, suche: null};
	const zielGleich = (fuer) => !fuer?.ziel || gleicherHalt(fuer.ziel, reise.zielHalt);
	if (e.weiter && (!weiterGilt(e) || !zielGleich(e.weiter.fuer))) e = {...e, weiter: null};
	if (e.weiter) return {eintrag: {...e, weiter: weiterFortfuehren(e.weiter, laeufeWeiter, jetzt)}, suche: null};
	if (!darfSuchen) return {eintrag: e, suche: null};
	const punkt = suchPunkt(e);
	const b = e.bruch;
	const hier = e.zuege[b?.index];
	const davorFest = b?.art !== 'ausfall' || (hier.ersatz ? hier.fest : b.index === 0 || e.zuege[b.index - 1].fest);
	if (!punkt || !davorFest || e.ohneSuche || e.suchen >= SUCHEN_HOECHSTENS) return {eintrag: e, suche: null};
	if (budget <= 0 || !punkt.halt?.id) return {eintrag: {...e, ohneSuche: true}, suche: null};
	const r = await suchen(reise, punkt.halt, laeufe, new Date(punkt.ab).getTime());
	const suche = {halt: punkt.halt.name, ok: r.ok, ms: r.ms, ...(r.ok ? {anzahl: r.daten.length} : {fehler: r.fehler, status: r.status})};
	e = {...e, suchen: e.suchen + 1};
	if (!r.ok) return {eintrag: e, suche};
	// Bricht die gebuchte Fahrt erst auf der letzten Meile, zählt jede Haltestelle.
	const regel = {start: punkt.halt, uebergabe: uebergabe(reise), aufMeile: istStadt(e.zuege[punkt.index])};
	const weiter = weiterWaehlen(r.daten, punkt, reise.zielHalt, mitBus(reise) ? (v) => meileErlaubt(v.abschnitte, regel) : undefined);
	return {eintrag: weiter ? {...e, weiter: weiterFortfuehren(weiter, null, jetzt)} : {...e, ohneSuche: true}, suche};
}

// Ändert die Person die Reise, während die Runde rechnet (Wahl, Antwort, Ticket), gilt die Runde nicht: Sie kennt den
// neuen Plan nicht. Dann schreibt und meldet sie nichts und gibt verworfen: true zurück.
// alleOrte: von Hand ausgelöst, sucht sofort von allen Orten, egal wie alt die letzte Suche ist.
// gebuchtSuchen: Die Runde darf an der Bruchstelle der gebuchten Fahrt suchen. Nur der Takt (api/takt) setzt es; eine
// Runde, die die Person auslöst (Seite, Korrektur, Antwort, Auffrischen), führt die gebuchte Fahrt nur weiter.
// beendet: Die Reise ist für die Person zu Ende (fuerDichBeendet), auch wenn ihr Status noch nicht „beendet“ ist.
export async function runde(reise, {jetzt = Date.now(), alleOrte = false, gebuchtSuchen = false} = {}) {
	const start = Date.now();
	const zustand = {runde: 0, unruhig: false, suchen: {}, verfolgt: [], ...reise.zustand};
	zustand.runde += 1;
	let suchenGemacht = 0;
	let budget = await suchenFrei();

	// Fehlende Fahrten nachtragen, etwa wenn der Fahrplan des Tages beim Anlegen noch fehlte.
	let abschnitte = reise.abschnitte;
	if (abschnitte.some((a) => !a.tripId) && budget > 0) {
		abschnitte = await Promise.all(abschnitte.map(async (a) => {
			if (a.tripId) return a;
			const fahrt = await fahrtFinden(a);
			budget -= 1;
			return fahrt ? {...a, ...fahrt} : a;
		}));
		if (abschnitte.some((a, i) => a.tripId !== reise.abschnitte[i].tripId)) {
			await reiseAendern(reise.id, {daten: {...datenVon(reise), abschnitte}}, {nurFassung: reise.fassung, nachtrag: true});
		}
		reise = {...reise, abschnitte};
	}

	// Ausgefallene Züge aus der Runde davor: {tripId>Ausstieg: {ab, an}}, mit dem, was die Tafel der Bahn an Ein- und Ausstieg sagte.
	const ausgefallen = zustand.ausgefallen ?? {};
	const ausfallSchluessel = (a) => `${a.tripId}>${a.nach.id ?? a.nach.name}`;
	// Die Zugläufe für das Weiterkommen der gebuchten Fahrt laufen neben allen anderen Abfragen der Runde.
	const laeufeWeiterHolen = weiterLaeufeHolen(zustand.gebuchtFahrt);
	// Die Zugläufe aller Abschnitte des Plans. veraltet: Transitous kennt die Fahrt-ID nicht mehr (404).
	const veraltet = [];
	const zuglaeufe = await Promise.all(reise.abschnitte.map(async (a, i) => {
		if (!a.tripId) return null;
		const r = await messen((signal) => zuglauf(a.tripId, signal));
		if (r.ok) return {...r.daten, zeit: new Date().toISOString()};
		if (r.status === 404) veraltet.push(i);
		// Fehlt der Zuglauf in dieser Runde, bleibt ein bekannter Ausfall ein Ausfall: Sonst käme der Zug laut Fahrplan an.
		// Ebenso ein gestrichener Ausstieg: Der Zug fährt, hält dort aber nicht (davor: der letzte Halt, an dem man aussteigen kann).
		const war = ausgefallen[ausfallSchluessel(a)];
		if (war?.davor) return {echtzeit: false, halte: [{...a.von, planAb: a.planAb, ab: a.planAb},
			{id: war.davor.id, name: war.davor.name, planAn: war.davor.an, an: war.davor.an}, {...a.nach, planAn: a.planAn, an: a.planAn, ausfall: true}]};
		return war ? {halte: [], ausfall: true, echtzeit: false} : null;
	}));

	// Ein neuer Fahrplanstand bei Transitous gibt Fahrten neue IDs (ICE 1173, 24.12.2026). Mit der alten gäbe es keinen
	// Zuglauf mehr: Die Prognose der Bahn fiele weg, und derselbe Zug stünde als fremde Alternative da. Die Runde sucht die
	// Fahrt neu, je Fahrt-ID höchstens alle FAHRT_NEU_SUCHEN_MIN, und schreibt die neue ID in Plan und gebuchte Fahrt.
	const neuGesucht = zustand.fahrtNeuGesucht ?? {};
	const neueIds = {};
	for (const i of veraltet) {
		const a = reise.abschnitte[i];
		if (budget <= 0 || jetzt - (neuGesucht[a.tripId] ?? -Infinity) < FAHRT_NEU_SUCHEN_MIN * 60000) continue;
		neuGesucht[a.tripId] = jetzt;
		const fahrt = await fahrtFinden(a);
		budget -= 1;
		if (!fahrt?.tripId || fahrt.tripId === a.tripId) continue;
		const r = await messen((signal) => zuglauf(fahrt.tripId, signal));
		if (!r.ok) continue;
		console.log('fahrt neu', a.zug, a.tripId, '→', fahrt.tripId);
		neueIds[a.tripId] = fahrt;
		zuglaeufe[i] = {...r.daten, zeit: new Date().toISOString()};
	}
	zustand.fahrtNeuGesucht = Object.fromEntries(Object.entries(neuGesucht).filter(([id]) => !neueIds[id]));
	if (Object.keys(neueIds).length) {
		const neu = (a) => neueIds[a.tripId] ? {...a, ...neueIds[a.tripId]} : a;
		const geaendert = {...reise, abschnitte: reise.abschnitte.map(neu), planUrsprung: reise.planUrsprung?.map(neu) ?? reise.planUrsprung};
		await reiseAendern(reise.id, {daten: datenVon(geaendert)}, {nurFassung: reise.fassung, nachtrag: true});
		reise = geaendert;
	}

	// Die Tafeln der Bahn: Abfahrt am Einstieg und Ankunft am Ausstieg der Züge der Reise.
	// Sie kennen „Halt entfällt“ und haben eine Prognose, wo Transitous am Halt keine Echtzeit hat.
	const abfahrten = {}, ankuenfte = {}, zwischen = {};
	const tafelFehler = [];
	const fragen = async (art, a, i, ort, zeit, ablegen, versp = 0) => {
		// Die Tafel kennt die Zugnummer; bei "MEX16 (19149)" ist das die letzte Zahl.
		const nummern = zugnummern(a.zugLang ?? a.zug).reverse();
		const start = zeit - TAFEL_VORLAUF_MIN * 60000;
		let gesehen = 0;
		const zeiten = fragezeiten(versp / 60000);
		for (const [k, spaeter] of zeiten.entries()) {
			const r = await tafelHolen(art, ort, start + spaeter * 60000);
			if (!r.ok) { tafelFehler.push({zug: a.zug, art, ort, fehler: r.fehler, status: r.status}); return null; }
			const treffer = nummern.map((n) => r.daten.find((e) => e.nummer === n)).find(Boolean);
			if (treffer) {
				console.log('tafel', art, a.zug, ort, `${treffer.zeitArt} plan ${treffer.plan} zeit ${treffer.zeit}${treffer.ausfall ? ' Ausfall' : ''}${spaeter !== zeiten[0] ? ` (nachgefragt ab +${spaeter})` : ''}`);
				ablegen(treffer);
				return {treffer, gesehen};
			}
			gesehen += r.daten.length;
			// Eine leere Tafel heißt: falscher Bahnhof oder nichts los; später fragen hilft dann nicht. Die Zeiten
			// ab der Planzeit kommen aber noch dran: Nachts kann der aufgeholte Zug der letzte sein.
			if (!r.daten.length && k >= zeiten.length - 1 - NACHFRAGEN_MIN.length) break;
		}
		console.log('tafel', art, a.zug, ort, `ohne Treffer unter ${gesehen}`);
		return {treffer: null, gesehen};
	};
	// Erst die Abfahrt am Einstieg, dann die Ankunft am Ausstieg, solange der Zug im Fenster liegt.
	// Die Verspätung laut Bahn an der Abfahrt verschiebt die Ankunftstafel: Sie reicht nur eine halbe Stunde.
	// zwischenAuch(versp): danach noch die kommenden Halte. Gibt die Verspätung in ms zurück.
	// Zuletzt bestätigte Verspätung je Zug aus der Runde davor: Liegt die Abfahrt schon länger zurück,
	// fragt die Runde sie nicht mehr, und ohne Echtzeit bei Transitous wüsste sie sonst nichts.
	const gemerkt = zustand.bahnVersp ?? {};
	// Züge, deren Ausstieg in einer Runde davor gefehlt hat: Nach dem letzten Zwischenhalt bestätigt sonst keine Tafel mehr, dass sie fahren.
	const fehlteVorher = zustand.haltFehlt ?? {};
	zustand.haltFehlt = {};
	const fenster = async (a, i, ablegenAb, ablegenAn, zwischenAuch = null) => {
		// Busse, Straßen- und U-Bahnen kennt die Bahn nicht; ein Zug mit derselben Nummer träfe sie sonst.
		if (istStadt(a)) return 0;
		const ab = new Date(a.planAb).getTime(), an = new Date(a.planAn).getTime();
		const vorne = jetzt + ABFAHRT_VORSCHAU_MIN * 60000, hinten = jetzt - TAFEL_RUECKBLICK_MIN * 60000;
		const ortAb = dhid(a.von?.id), ortAn = dhid(a.nach?.id);
		let abfahrt = null;
		if (ortAb && ab >= hinten && ab <= vorne) await fragen('departures', a, i, ortAb, ab, (e) => { abfahrt = e; ablegenAb(e); });
		const ausAbfahrt = abfahrt && !abfahrt.ausfall && abfahrt.zeit && abfahrt.plan && abfahrt.zeitArt !== 'SCHEDULE'
			? new Date(abfahrt.zeit) - new Date(abfahrt.plan) : null;
		const versp = Math.max(0, (a.tripId && gemerkt[a.tripId]) ?? ausAbfahrt ?? 0);
		const ankunft = ortAn && an + versp >= hinten && an <= vorne ? fragen('arrivals', a, i, ortAn, an, ablegenAn, versp) : null;
		const [rAn, ...rZw] = await Promise.all([ankunft, ...(zwischenAuch ? zwischenAuch(versp) : [])]);
		// Halt fehlt: Die Tafel am Ausstieg ist nicht leer, der Zug steht auch nach allen Nachfragen nicht darauf,
		// fährt laut Bahn aber (Abfahrt oder ein Zwischenhalt auf der Tafel). So zeigt die Bahn einen Halt,
		// den der Zug auslässt (ICE 552 endet in Koblenz statt in Bonn).
		const faehrt = (e) => e && !e.ausfall;
		const sonstGesehen = faehrt(abfahrt) || rZw.some((r) => faehrt(r?.treffer))
			|| (a.tripId && (gemerkt[a.tripId] != null || fehlteVorher[a.tripId]));
		if (rAn && !rAn.treffer && rAn.gesehen > 0 && sonstGesehen) {
			console.log('tafel', 'arrivals', a.zug, ortAn, 'Halt fehlt laut Bahn');
			if (a.tripId) zustand.haltFehlt[a.tripId] = true;
			ablegenAn({fehlt: true});
		}
		// Nur der Ausstieg ist gestrichen: Die Bahn zeigt den Zug anderswo noch, oder er war schon unterwegs.
		if (rAn?.treffer?.ausfall && (faehrt(abfahrt) || rZw.some((r) => faehrt(r?.treffer))
			|| (ab + versp < jetzt && a.tripId && (gemerkt[a.tripId] != null || ausgefallen[ausfallSchluessel(a)]?.davor)))) ablegenAn({...rAn.treffer, faehrt: true});
		return versp;
	};
	if (hatBahnZugang()) {
		await Promise.all(reise.abschnitte.map((a, i) => fenster(a, i, (e) => { abfahrten[i] = e; }, (e) => { ankuenfte[i] = e; },
			// Im laufenden Zug alle kommenden Halte: Dort entscheidet sich, ob man aussteigt, und von dort wird gesucht.
			(versp) => kommendeHalte(a, zuglaeufe[i], jetzt, versp).flatMap((j) => {
				const h = zuglaeufe[i].halte[j];
				const ort = dhid(h.id);
				if (!ort || !h.planAn) return [];
				return [fragen('arrivals', a, i, ort, new Date(h.planAn).getTime(), (e) => { (zwischen[i] ??= []).push({index: j, eintrag: e}); }, versp)];
			}))));
	}
	// Die Tafel wird nur um die Planzeit herum gefragt. Danach gilt, was sie zuletzt über einen Ausfall sagte.
	reise.abschnitte.forEach((a, i) => {
		const war = a.tripId ? ausgefallen[ausfallSchluessel(a)] : null;
		if (war?.ab) abfahrten[i] ??= {ausfall: true};
		if (war?.an) ankuenfte[i] ??= {ausfall: true, ...(war.davor ? {faehrt: true} : {})};
	});
	const laeufe = bahnEinarbeiten(reise.abschnitte, zuglaeufe, {abfahrten, ankuenfte, zwischen});
	zustand.bahnVersp = {};
	reise.abschnitte.forEach((a, i) => {
		const v = letzteBahnVersp(laeufe[i]) ?? gemerkt[a.tripId];
		if (a.tripId && v != null) zustand.bahnVersp[a.tripId] = v;
	});

	// Fährt ein Zug des Weiterkommens auch im Plan, gilt dessen Zuglauf mit den Werten der Bahn: Sonst hätte derselbe Zug
	// zwei Abfahrten (MEX16, 24.12.2026: 11:00 laut Transitous, 11:05 laut Bahn).
	const laeufeWeiter = (await laeufeWeiterHolen).map((l, k) => {
		const i = reise.abschnitte.findIndex((a) => gleicheFahrt(a, zustand.gebuchtFahrt.weiter.abschnitte[k]));
		return laeufe[i] ?? l;
	});

	// Nach einer gewählten Alternative: die gebuchte Verbindung mit Live-Daten, zum Vergleich und für den Weg zurück.
	// Züge, die noch im Plan sind, haben ihren Zuglauf schon; die anderen werden eigens gefragt.
	let laeufeGebucht = null;
	const ursprung = reise.planUrsprung;
	if (ursprung?.length && abweichungVomGebuchten(reise.abschnitte, ursprung) >= 0) {
		const gAb = {}, gAn = {}, gZw = {};
		const roh = await Promise.all(ursprung.map(async (a, k) => {
			const i = reise.abschnitte.findIndex((b) => gleicheFahrt(a, b));
			if (i >= 0) return laeufe[i];
			if (!a.tripId) return null;
			const tafeln = hatBahnZugang() ? [fenster(a, k, (e) => { gAb[k] = e; }, (e) => { gAn[k] = e; })] : [];
			const [r] = await Promise.all([messen((signal) => zuglauf(a.tripId, signal)), ...tafeln]);
			if (!r.ok) return null;
			// Fährt derselbe Zug auch im Plan, kennt die Runde schon Werte der Bahn: Ankunft am Ausstieg
			// des Plans (ICE 552: Köln) und an dessen kommenden Halten. Sie gelten auch hier.
			const j = reise.abschnitte.findIndex((b) => b.tripId && b.tripId === a.tripId);
			if (j >= 0) {
				const lauf = r.daten;
				const bekannt = [...(zwischen[j] ?? []).map((z) => ({halt: zuglaeufe[j]?.halte[z.index], eintrag: z.eintrag})),
					...(ankuenfte[j] ? [{halt: reise.abschnitte[j].nach, eintrag: ankuenfte[j]}] : [])];
				gZw[k] = bekannt.map((b) => ({index: b.halt ? stellenImLauf(lauf.halte, {nach: b.halt, planAn: b.halt.planAn}).iAn : -1, eintrag: b.eintrag}))
					.filter((b) => b.index >= 0);
			}
			return {...r.daten, zeit: new Date().toISOString()};
		}));
		laeufeGebucht = bahnEinarbeiten(ursprung, roh, {abfahrten: gAb, ankuenfte: gAn, zwischen: gZw});
	}

	// Von welchen Orten aus diese Runde gesucht wird.
	const {orte, plan, iAktuell} = planLage(reise, laeufe, jetzt);
	const bekannt = new Set(orte.map((o) => schluessel(o.halt)));
	for (const k of Object.keys(zustand.suchen)) if (!bekannt.has(k)) delete zustand.suchen[k];
	const moegliche = orte.slice(0, MAX_SUCHORTE);
	const dran = moegliche.filter((o, i) => {
		const letzte = zustand.suchen[schluessel(o.halt)];
		if (alleOrte || !letzte) return true;
		return jetzt - new Date(letzte.zeit).getTime() >= (zustand.unruhig && i < ORTE_BEI_UNRUHE ? SUCHE_ALT_UNRUHIG_MS : SUCHE_ALT_MS);
	});
	const gesucht = [];
	for (const ort of dran) {
		if (budget <= 0) break;
		// Früher beginnen: Ein Zug ohne Echtzeit, der laut Fahrplan vor der Ankunft fährt, kann verspätet sein.
		const ab = new Date(ort.an).getTime() - SAFETY_NET_VORLAUF_MIN * 60000;
		const r = await suchen(reise, ort.halt, laeufe, ab);
		suchenGemacht += 1; budget -= 1;
		if (r.ok) {
			zustand.suchen[schluessel(ort.halt)] = {halt: ort.halt, zeit: new Date(jetzt).toISOString(), verbindungen: r.daten};
			gesucht.push({halt: ort.halt.name, ok: true, ms: r.ms, anzahl: r.daten.length});
		} else {
			gesucht.push({halt: ort.halt.name, ok: false, ms: r.ms, fehler: r.fehler, status: r.status});
		}
	}

	// Safety Net, jede Runde: Fährt der erste Zug einer gefundenen Verbindung um die eigene Ankunft herum,
	// zeigt die Abfahrtstafel der Bahn, ob er verspätet ist oder ausfällt. Die gespeicherte
	// Suche bleibt, wie Transitous sie lieferte; korrigiert wird nur, was in die Lage geht.
	const safetyNet = [];
	const suchenFuerLage = await Promise.all(Object.values(zustand.suchen).map(async (s) => {
		const ort = orte.find((o) => gleicherHalt(o.halt, s.halt));
		const bahnhof = dhid(s.halt.id);
		const starts = hatBahnZugang() && ort?.an && bahnhof ? tafelStarts(s.verbindungen, ort.an) : [];
		if (!starts.length) return s;
		const eintraege = [];
		for (const r of await Promise.all(starts.map((t) => tafelHolen('departures', bahnhof, t)))) {
			if (!r.ok) { tafelFehler.push({art: 'departures', ort: bahnhof, safetyNet: true, fehler: r.fehler, status: r.status}); continue; }
			eintraege.push(...r.daten);
			// Wie weit eine Tafel reicht, ist ungeprüft: die Spanne der Planzeiten mitschreiben.
			const plan = r.daten.map((e) => e.plan).filter(Boolean).sort();
			console.log('safety net tafel', s.halt.name, r.daten.length, plan[0] ?? '-', plan.at(-1) ?? '-');
		}
		const korrigiert = tafelAufVerbindungen(s.verbindungen, eintraege);
		const geaendert = korrigiert.filter((v, k) => v !== s.verbindungen[k]).map((v) => v.abschnitte[0]);
		safetyNet.push({halt: s.halt.name, geaendert: geaendert.map((a) => ({zug: a.zug, planAb: a.planAb, ab: a.ab, ausfall: a.ausfall}))});
		if (geaendert.length) console.log('safety net', s.halt.name, JSON.stringify(safetyNet.at(-1).geaendert));
		return {...s, verbindungen: korrigiert};
	}));

	if (tafelFehler.length) console.log('tafel fehler', JSON.stringify(tafelFehler).slice(0, 1500));

	// Das Protokoll nur, wenn eine Antwort „nein“ auch „Anderer Zug …“ gewesen sein kann.
	const mitNein = Object.values(zustand.antworten ?? {}).includes('nein');
	const [verlauf, [letzte], protokoll, dticket] = await Promise.all([verspaetungenSeit(reise.id, jetzt - TENDENZ_FENSTER_MS), letzteLagen(reise.id, 1),
		mitNein ? protokollVon(reise.id) : [], hatDeutschlandticket(reise.person)]);
	const vorher = letzte?.lage ?? null;
	const lage = berechne({reise: {...reise, zustand}, laeufe, suchen: suchenFuerLage, bahn: ankuenfte, verlauf, dticket, jetzt});
	// Es war zu suchen, aber das Tageskontingent ist aufgebraucht: Die Alternativen können alt sein oder fehlen.
	lage.suchpause = dran.length > 0 && budget <= 0 && gesucht.length < dran.length;
	lage.gebucht = laeufeGebucht ? gebuchtLage(reise, laeufeGebucht, lage.plan, jetzt) : null;
	// Die gebuchte Fahrt für den Rückblick. Ihre Suche zählt aufs Tagesbudget, aber nicht zu den Suchen ab den Halten.
	const {eintrag: gebuchtFahrt, suche: gebuchtSuche} = await gebuchtMitfuehren(zustand.gebuchtFahrt ?? null, {
		reise, lage, antworten: gebuchtAntworten(zustand.antworten, protokoll), laeufe: [...laeufe, ...(laeufeGebucht ?? [])], laeufeWeiter, budget, darfSuchen: gebuchtSuchen, jetzt,
	});
	zustand.gebuchtFahrt = gebuchtFahrt;
	if (gebuchtSuche) { suchenGemacht += 1; budget -= 1; }
	lage.quellen = {
		zuglaeufe: zuglaeufe.map((l, i) => ({zug: reise.abschnitte[i].zug, ok: Boolean(l), gefunden: plan[i].gefunden})),
		gesucht, tafelFehler, safetyNet, suchenHeute: TAGESBUDGET - budget, budget: TAGESBUDGET,
		...(gebuchtSuche ? {gebuchtSuche} : {}),
	};

	await abrufeZaehlen({suchen: suchenGemacht, ...abrufeNehmen()});
	if (await fassungVon(reise.id) !== reise.fassung) return {lage, iAktuell, dauerMs: Date.now() - start, beendet: false, verworfen: true};

	zustand.freigabe = lage.freigabe;
	zustand.ausgefallen = {};
	lage.plan.forEach((p, i) => {
		if (p.tripId && p.ausfall && (!p.haltFehlt || p.gestrichen)) zustand.ausgefallen[ausfallSchluessel(p)] = {
			ab: Boolean(abfahrten[i]?.ausfall), an: Boolean(ankuenfte[i]?.ausfall), ...(p.gestrichen ? {davor: p.ersatz} : {}),
		};
	});

	// In welchen Zügen man saß: Fällt einer erst unterwegs aus, steht man nicht mehr am Einstieg.
	zustand.unterwegs = lage.plan.filter((p) => p.tripId && (zustand.unterwegs?.includes(p.tripId) || (p.status === 'läuft' && !p.ausfall))).map((p) => p.tripId);

	// Nicht genommene Optionen weiterverfolgen, bis sie angekommen wären.
	zustand.verfolgt = await Promise.all((zustand.verfolgt || []).map((e) => verfolgen(e, jetzt)));
	lage.verfolgt = zustand.verfolgt;

	zustand.unruhig = Boolean(lage.verpasst) || lage.ankunft.ampel !== 'sicher' || lage.plan.some((p) => p.ausfall
		|| (p.status !== 'fertig' && Math.abs(p.verspAn ?? 0) >= UNRUHE_AB_MIN));

	// Ist die Reise für die Person schon zu Ende (eine Runde davor), rechnet diese Runde nur noch für die gebuchte Fahrt im
	// Hintergrund: keine Vermerke, keine Meldungen, keine gespeicherte Lage.
	const imHintergrund = Boolean(zustand.eigeneReiseFertig);
	if (!imHintergrund) {
		// Wechsel, die im Rückblick zählen.
		if (vorher?.ticket?.zustand !== lage.ticket.zustand && (vorher || lage.ticket.zustand !== 'gilt')) {
			await vermerken(reise.id, 'ticket', {von: vorher?.ticket?.zustand ?? null, zu: lage.ticket.zustand, grund: lage.ticket.grund});
		}
		if (lage.verpasst && !vorher?.verpasst) await vermerken(reise.id, 'verpasst', lage.verpasst);

		// Push: nur was neu ist. Scheitert der Versand, läuft die Runde trotzdem weiter.
		const meldung = meldungen(lage, zustand.gemeldet);
		zustand.gemeldet = meldung.gemeldet;
		const offen = zustand.pushOffen ?? {};
		zustand.pushOffen = {};
		for (const m of meldung.neu) {
			const r = await senden(reise.person, {titel: m.titel, text: m.text, adresse: `/reise/${reise.id}`, kennung: `${reise.id}:${m.schluessel}`}).catch(() => null);
			// Kam sie auf keinem Gerät an, gilt sie als nicht gemeldet: Die nächste Runde versucht es wieder, solange der
			// Anlass besteht und höchstens PUSH_WIEDERHOLEN_MIN lang. Ohne angemeldetes Gerät gibt es nichts zu wiederholen.
			const seit = offen[m.schluessel] ?? jetzt;
			if (!r?.gesendet && r?.geraete !== 0 && jetzt - seit < PUSH_WIEDERHOLEN_MIN * 60000) {
				zustand.pushOffen[m.schluessel] = seit;
				zustand.gemeldet = zustand.gemeldet.filter((k) => k !== m.schluessel && !m.mit?.includes(k));
				continue;
			}
			await vermerken(reise.id, 'gemeldet', {titel: m.titel, text: m.text, geraete: r?.gesendet ?? 0});
		}
	}

	// Ende: Der letzte Zug ist angekommen, und alle verfolgten Optionen auch.
	const letzter = lage.plan.at(-1);
	const angekommenUm = ankunftAmZiel(letzter);
	const amZiel = lage.beendet && new Date(angekommenUm).getTime() + NACHLAUF_MIN * 60000 <= jetzt;
	if (amZiel && !zustand.ankunft) {
		zustand.ankunft = angekommenUm;
		await vermerken(reise.id, 'angekommen', {ankunft: angekommenUm, abweichungMin: lage.abweichungMin});
	}
	// Rückfrage: Fragen merken. Bleibt die Frage nach der Weiterfahrt unbeantwortet, endet die Reise mit deren Ankunft.
	zustand.fragen = fragenMerken(zustand.fragen ?? {}, lage, jetzt, zustand.antworten);
	const angenommen = annahme(zustand, lage, reise.ankunft, jetzt);
	if (angenommen?.neu) {
		zustand.ankunft = angenommen.ankunft;
		await vermerken(reise.id, 'angekommen', angenommen.vermerk);
	}
	// Kam man laut Daten nie an (Zug ausgefallen, nichts gewählt), endet die Reise irgendwann ohne Ankunft.
	const schluss = Math.max(new Date(reise.ankunft), new Date(reise.abschnitte.at(-1).planAn)) + NACHLAUF_STUNDEN * 3600_000;
	const ohneAnkunft = !zustand.ankunft && !lage.beendet && jetzt > schluss;
	// Für die Person endet die Reise hier (fuerDichBeendet in gebucht.js), und das bleibt so. Die gebuchte Fahrt hält sie im
	// Hintergrund offen, bis feststeht, wann man mit ihr angekommen wäre; nach schluss gilt das Bekannte.
	if ((amZiel && zustand.verfolgt.every((e) => e.angekommen)) || angenommen || ohneAnkunft) zustand.eigeneReiseFertig = true;
	const fertig = Boolean(zustand.eigeneReiseFertig) && gebuchtFertig(zustand.gebuchtFahrt, jetzt, schluss);
	if (fertig) zustand.gebuchtFahrt = {...zustand.gebuchtFahrt, fertig: true};

	if (await reiseAendern(reise.id, {zustand, status: fertig ? 'beendet' : undefined}, {nurFassung: reise.fassung}) == null) {
		return {lage, iAktuell, dauerMs: Date.now() - start, beendet: false, verworfen: true};
	}
	if (ohneAnkunft) await vermerken(reise.id, 'ohne-ankunft', null);
	if (!imHintergrund) await lageSpeichern(reise.id, Date.now() - start, lage, {laeufe, abfahrten, ankuenfte, zwischen, gesucht: dran.map((o) => zustand.suchen[schluessel(o.halt)] ?? null)});
	// beendet: für die Person, auch wenn die Runden die gebuchte Fahrt noch im Hintergrund verfolgen.
	return {lage, iAktuell, dauerMs: Date.now() - start, beendet: Boolean(zustand.eigeneReiseFertig)};
}

export const datenVon = (reise) => ({
	abschnitte: reise.abschnitte, startHalt: reise.startHalt, zielHalt: reise.zielHalt,
	ticket: reise.ticket, planUrsprung: reise.planUrsprung,
});
