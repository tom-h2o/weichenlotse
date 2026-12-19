// Eine Runde für eine Reise: Zugläufe holen, Alternativen ab den kommenden Halten suchen,
// die Prognose der Bahn holen, die Lage berechnen und alles ablegen.
import {meldungen} from './melden.js';
import {senden} from './push.js';
import {messen, zuglauf, verbindungen, tafel, hatBahnZugang, dhid, zugnummern, gleicherHalt} from './quellen.js';
import {berechne, planLage, bahnEinarbeiten, naechsterHalt, SUCHE_ANZAHL, gebuchtLage, gleicheFahrt, abweichungVomGebuchten} from './lage.js';
import {fahrtFinden} from './anlegen.js';
import {reiseAendern, lageSpeichern, letzteLagen, vermerken, suchenHeute, suchenZaehlen} from './speicher.js';

// Transitous bittet um Abstimmung ab etwa 720 Verbindungssuchen in 24 Stunden.
const TAGESBUDGET = 600;
const MAX_SUCHORTE = 5;
// Ruhig: alle Orte jede dritte Runde (alle 15 Minuten). Unruhig: die nächsten zwei jede Runde.
const ALLE_ORTE_JEDE = 3;
const ORTE_BEI_UNRUHE = 2;
const UNRUHE_AB_MIN = 5;
const TAFEL_VORLAUF_MIN = 10;
const NACHLAUF_MIN = 5;
// Die Tafeln der Bahn werden für alle Züge der Reise gefragt: Die Bahn hat ihre Prognose für den
// Ausstieg oft Stunden vorher (ICE 552: Köln +26 schon um 18:45 für 23:14). Die Grenze von zwölf
// Stunden fängt nur Unsinn ab; beobachtet wird ohnehin erst zwei Stunden vor der Abfahrt.
const ABFAHRT_VORSCHAU_MIN = 12 * 60;
// Nach der Planzeit weiter fragen: Ein verspäteter Zug ist noch nicht ab- oder angekommen.
const TAFEL_RUECKBLICK_MIN = 90;

const schluessel = (halt) => dhid(halt.id) ?? halt.name;

// Verfolgt eine nicht genommene Option bis zu ihrer Ankunft, für den Rückblick.
async function verfolgen(eintrag, jetzt) {
	if (eintrag.angekommen) return eintrag;
	const r = await messen((signal) => zuglauf(eintrag.tripId, signal));
	if (!r.ok) return eintrag;
	const h = r.daten.halte.find((x) => gleicherHalt(x, eintrag.ziel));
	const an = h?.an ?? h?.planAn ?? eintrag.ankunft;
	return {...eintrag, ankunft: an, ausfall: r.daten.ausfall || Boolean(h?.ausfall), angekommen: new Date(an).getTime() <= jetzt};
}

// alleOrte: von Hand ausgelöst, sucht sofort von allen Orten statt erst in der nächsten vollen Runde.
export async function runde(reise, {jetzt = Date.now(), alleOrte = false} = {}) {
	const start = Date.now();
	const zustand = {runde: 0, unruhig: false, suchen: {}, verfolgt: [], ...reise.zustand};
	zustand.runde += 1;
	let suchenGemacht = 0;
	let budget = TAGESBUDGET - await suchenHeute();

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
			await reiseAendern(reise.id, {daten: {...datenVon(reise), abschnitte}});
		}
		reise = {...reise, abschnitte};
	}

	// Die Zugläufe aller Abschnitte des Plans.
	const zuglaeufe = await Promise.all(reise.abschnitte.map(async (a) => {
		if (!a.tripId) return null;
		const r = await messen((signal) => zuglauf(a.tripId, signal));
		return r.ok ? {...r.daten, zeit: new Date().toISOString()} : null;
	}));

	// Die Tafeln der Bahn: Abfahrt am Einstieg und Ankunft am Ausstieg der Züge der Reise.
	// Sie kennen „Halt entfällt“ und haben eine Prognose, wo Transitous am Halt keine Echtzeit hat.
	const abfahrten = {}, ankuenfte = {}, zwischen = {};
	const tafelFehler = [];
	const fragen = async (art, a, i, ort, zeit, ablegen) => {
		const r = await messen((signal) => tafel(art, ort, zeit - TAFEL_VORLAUF_MIN * 60000, signal, {mitRoh: true}));
		if (!r.ok) { tafelFehler.push({zug: a.zug, art, fehler: r.fehler, status: r.status}); return; }
		// Die Tafel kennt die Zugnummer; bei "MEX16 (19149)" ist das die letzte Zahl.
		const nummern = zugnummern(a.zugLang ?? a.zug).reverse();
		const treffer = nummern.map((n) => r.daten.find((e) => e.nummer === n)).find(Boolean);
		// Zum Prüfen, wie die Tafel Ausfälle und Prognosen meldet. Die Feldnamen sind noch ungeprüft.
		console.log('tafel', art, a.zug, treffer ? JSON.stringify(treffer.roh).slice(0, 1500) : `ohne Treffer unter ${r.daten.length}`);
		if (!treffer) return;
		const {roh, ...eintrag} = treffer;
		ablegen(eintrag);
	};
	// Abfahrt am Einstieg und Ankunft am Ausstieg, solange der Zug im Fenster liegt.
	const fenster = (a, i, ablegenAb, ablegenAn) => {
		const ab = new Date(a.planAb).getTime(), an = new Date(a.planAn).getTime();
		const vorne = jetzt + ABFAHRT_VORSCHAU_MIN * 60000, hinten = jetzt - TAFEL_RUECKBLICK_MIN * 60000;
		const auftraege = [];
		const ortAb = dhid(a.von?.id), ortAn = dhid(a.nach?.id);
		if (ortAb && ab >= hinten && ab <= vorne) auftraege.push(fragen('departures', a, i, ortAb, ab, ablegenAb));
		if (ortAn && an >= hinten && an <= vorne) auftraege.push(fragen('arrivals', a, i, ortAn, an, ablegenAn));
		return auftraege;
	};
	if (hatBahnZugang()) {
		await Promise.all(reise.abschnitte.flatMap((a, i) => {
			const auftraege = fenster(a, i, (e) => { abfahrten[i] = e; }, (e) => { ankuenfte[i] = e; });
			// Im laufenden Zug auch der nächste Halt: Dort entscheidet sich, ob man aussteigt.
			const j = naechsterHalt(a, zuglaeufe[i], jetzt);
			const naechster = j >= 0 ? zuglaeufe[i].halte[j] : null;
			const ortNaechster = dhid(naechster?.id);
			if (ortNaechster && naechster.planAn) {
				auftraege.push(fragen('arrivals', a, i, ortNaechster, new Date(naechster.planAn).getTime(), (e) => { zwischen[i] = {index: j, eintrag: e}; }));
			}
			return auftraege;
		}));
	}
	const laeufe = bahnEinarbeiten(reise.abschnitte, zuglaeufe, {abfahrten, ankuenfte, zwischen});

	// Nach einer gewählten Alternative: die gebuchte Verbindung mit Live-Daten, zum Vergleich und für den Weg zurück.
	// Züge, die noch im Plan sind, haben ihren Zuglauf schon; die anderen werden eigens gefragt.
	let laeufeGebucht = null;
	const ursprung = reise.planUrsprung;
	if (ursprung?.length && abweichungVomGebuchten(reise.abschnitte, ursprung) >= 0) {
		const gAb = {}, gAn = {};
		const roh = await Promise.all(ursprung.map(async (a, k) => {
			const i = reise.abschnitte.findIndex((b) => gleicheFahrt(a, b));
			if (i >= 0) return laeufe[i];
			if (!a.tripId) return null;
			const tafeln = hatBahnZugang() ? fenster(a, k, (e) => { gAb[k] = e; }, (e) => { gAn[k] = e; }) : [];
			const [r] = await Promise.all([messen((signal) => zuglauf(a.tripId, signal)), ...tafeln]);
			return r.ok ? {...r.daten, zeit: new Date().toISOString()} : null;
		}));
		laeufeGebucht = bahnEinarbeiten(ursprung, roh, {abfahrten: gAb, ankuenfte: gAn});
	}

	// Von welchen Orten aus diese Runde gesucht wird.
	const {orte, plan, iAktuell} = planLage(reise, laeufe, jetzt);
	const bekannt = new Set(orte.map((o) => schluessel(o.halt)));
	for (const k of Object.keys(zustand.suchen)) if (!bekannt.has(k)) delete zustand.suchen[k];
	const moegliche = orte.slice(0, MAX_SUCHORTE);
	const alle = alleOrte || zustand.runde % ALLE_ORTE_JEDE === 1;
	const dran = moegliche.filter((o, i) => alle || !zustand.suchen[schluessel(o.halt)] || (zustand.unruhig && i < ORTE_BEI_UNRUHE));
	const gesucht = [];
	for (const ort of dran) {
		if (budget <= 0) break;
		const r = await messen((signal) => verbindungen(ort.halt.id, reise.zielHalt.id, ort.an, SUCHE_ANZAHL, signal));
		suchenGemacht += 1; budget -= 1;
		if (r.ok) {
			zustand.suchen[schluessel(ort.halt)] = {halt: ort.halt, zeit: new Date().toISOString(), verbindungen: r.daten};
			gesucht.push({halt: ort.halt.name, ok: true, ms: r.ms, anzahl: r.daten.length});
		} else {
			gesucht.push({halt: ort.halt.name, ok: false, ms: r.ms, fehler: r.fehler, status: r.status});
		}
	}

	// Die Prognose der Bahn je Zug am Ausstieg, für die Zugbindung.
	const bahn = {};
	for (const [i, e] of Object.entries(ankuenfte)) bahn[reise.abschnitte[i].zug] = e;

	const verlauf = await letzteLagen(reise.id, 6);
	const vorher = verlauf[0]?.lage ?? null;
	const lage = berechne({reise: {...reise, zustand}, laeufe, suchen: Object.values(zustand.suchen), bahn, verlauf, jetzt});
	lage.bahn = bahn;
	lage.gebucht = laeufeGebucht ? gebuchtLage(reise, laeufeGebucht, lage.plan, jetzt) : null;
	lage.quellen = {
		zuglaeufe: zuglaeufe.map((l, i) => ({zug: reise.abschnitte[i].zug, ok: Boolean(l), gefunden: plan[i].gefunden})),
		gesucht, tafelFehler, suchenHeute: TAGESBUDGET - budget, budget: TAGESBUDGET,
	};

	// Nicht genommene Optionen weiterverfolgen, bis sie angekommen wären.
	zustand.verfolgt = await Promise.all((zustand.verfolgt || []).map((e) => verfolgen(e, jetzt)));
	lage.verfolgt = zustand.verfolgt;

	zustand.unruhig = Boolean(lage.verpasst) || lage.ankunft.ampel !== 'sicher' || lage.plan.some((p) => p.ausfall
		|| (p.status !== 'fertig' && Math.abs(p.verspAn ?? 0) >= UNRUHE_AB_MIN));

	// Wechsel, die im Rückblick zählen.
	if (vorher?.ticket?.zustand !== lage.ticket.zustand && (vorher || lage.ticket.zustand !== 'gilt')) {
		await vermerken(reise.id, 'ticket', {von: vorher?.ticket?.zustand ?? null, zu: lage.ticket.zustand, grund: lage.ticket.grund});
	}
	if (lage.verpasst && !vorher?.verpasst) await vermerken(reise.id, 'verpasst', lage.verpasst);

	// Push: nur was neu ist. Scheitert der Versand, läuft die Runde trotzdem weiter.
	const meldung = meldungen(lage, zustand.gemeldet);
	zustand.gemeldet = meldung.gemeldet;
	for (const m of meldung.neu) {
		const r = await senden(reise.person, {titel: m.titel, text: m.text, adresse: `/reise/${reise.id}`, kennung: `${reise.id}:${m.schluessel}`}).catch(() => null);
		await vermerken(reise.id, 'gemeldet', {titel: m.titel, text: m.text, geraete: r?.gesendet ?? 0});
	}

	// Ende: Der letzte Zug ist angekommen, und alle verfolgten Optionen auch.
	const letzter = lage.plan.at(-1);
	const amZiel = lage.beendet && new Date(letzter.an).getTime() + NACHLAUF_MIN * 60000 <= jetzt;
	if (amZiel && !zustand.ankunft) {
		zustand.ankunft = letzter.an;
		await vermerken(reise.id, 'angekommen', {ankunft: letzter.an, abweichungMin: lage.abweichungMin});
	}
	const fertig = amZiel && zustand.verfolgt.every((e) => e.angekommen);

	await suchenZaehlen(suchenGemacht);
	await lageSpeichern(reise.id, Date.now() - start, lage, {laeufe, abfahrten, ankuenfte, zwischen, gesucht: dran.map((o) => zustand.suchen[schluessel(o.halt)] ?? null), bahn});
	await reiseAendern(reise.id, {zustand, status: fertig ? 'beendet' : undefined});
	return {lage, iAktuell, dauerMs: Date.now() - start, beendet: fertig};
}

export const datenVon = (reise) => ({
	abschnitte: reise.abschnitte, startHalt: reise.startHalt, zielHalt: reise.zielHalt,
	ticket: reise.ticket, planUrsprung: reise.planUrsprung,
});
