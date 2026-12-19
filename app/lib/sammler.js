// Eine Runde des Sammlers: die Züge einer Fahrt abfragen, Alternativen ab den kommenden
// Halten suchen, die Prognose der Bahn am Ausstiegsbahnhof holen und alles ablegen.
import {messen, minuten, zugnummer, verbindungen, zuglauf, ankunftstafel, hatBahnZugang} from './quellen.js';
import {hatSpeicher, zustandLaden, zustandSpeichern, rundeSpeichern} from './speicher.js';

const MAX_SUCHHALTE = 5;
// Alternativen jede dritte Runde (alle 15 Minuten), bei Verspätung oder Ausfall jede Runde.
const ALTERNATIVEN_JEDE = 3;
const UNRUHE_AB_MIN = 5;
// Die Tafel der Bahn zeigt 30 Minuten ab dem Startzeitpunkt und ordnet nach Planzeit ein.
const TAFEL_VORLAUF_MIN = 10;
const NACHLAUF_MIN = 10;

const wann = (h) => new Date(h.an ?? h.planAn ?? h.ab ?? h.planAb).getTime();
const gleicherZug = (a, b) => zugnummer(a) && zugnummer(a) === zugnummer(b);

// Sucht zu den gebuchten Zügen die Fahrt-IDs von Transitous.
async function abschnitteFinden(fahrt) {
	const start = new Date(fahrt.abfahrt).getTime() - 10 * 60000;
	const r = await messen((signal) => verbindungen(fahrt.von.ort, fahrt.nach.ort, start, 8, signal));
	if (!r.ok) return {abfrage: {ok: false, ms: r.ms, fehler: r.fehler, status: r.status}, abschnitte: [], fehlen: fahrt.zuege.map((z) => z.zug)};
	const alle = r.daten.verbindungen;
	const abfrage = {ok: true, ms: r.ms, gefunden: alle.length};

	if (!fahrt.zuege.length) {
		// Kein Zug vorgegeben: der erste durchgehende Zug der Strecke.
		const a = [...alle].sort((x, y) => x.abschnitte.length - y.abschnitte.length)[0]?.abschnitte[0];
		return {abfrage, abschnitte: a ? [{zug: a.zug, tripId: a.tripId, bis: a.nach, eva: fahrt.nach.eva ?? null}] : [], fehlen: a ? [] : ['durchgehender Zug']};
	}
	const abschnitte = [], fehlen = [];
	for (const wunsch of fahrt.zuege) {
		const a = alle.flatMap((v) => v.abschnitte).find((x) => gleicherZug(x.zug, wunsch.zug));
		if (a) abschnitte.push({zug: a.zug, tripId: a.tripId, bis: wunsch.bis ?? a.nach, eva: wunsch.eva ?? null});
		else fehlen.push(wunsch.zug);
	}
	return {abfrage, abschnitte, fehlen};
}

async function zugRunde(abschnitt, fahrt, mitAlternativen) {
	const r = await messen((signal) => zuglauf(abschnitt.tripId, signal));
	if (!r.ok) return {zug: abschnitt.zug, abfrage: {ok: false, ms: r.ms, fehler: r.fehler, status: r.status}};

	const {halte, ausfall, echtzeit} = r.daten;
	const jetzt = Date.now();
	const zielIndex = halte.findIndex((h) => h.name === abschnitt.bis);
	const ziel = halte[zielIndex] ?? halte.at(-1);
	const kommende = halte
		.slice(0, zielIndex >= 0 ? zielIndex + 1 : halte.length)
		.filter((h) => !h.ausfall && wann(h) > jetzt)
		.slice(0, MAX_SUCHHALTE);

	const alternativen = [];
	if (mitAlternativen) {
		for (const h of kommende) {
			const a = await messen((signal) => verbindungen(h.id, fahrt.nach.ort, wann(h), 3, signal));
			alternativen.push(a.ok
				? {ab: h.name, ok: true, ms: a.ms, verbindungen: a.daten.verbindungen, roh: a.daten.roh}
				: {ab: h.name, ok: false, ms: a.ms, fehler: a.fehler, status: a.status});
		}
	}

	const passiert = halte.filter((h) => new Date(h.ab ?? h.planAb ?? h.an ?? h.planAn) <= jetzt);
	return {
		zug: abschnitt.zug,
		abfrage: {ok: true, ms: r.ms},
		ausfall, echtzeit, halte,
		roh: r.daten.roh,
		alternativen,
		kurz: {
			zug: abschnitt.zug,
			halte: halte.length,
			passiert: passiert.length,
			ziel: ziel?.name ?? null,
			zielGefunden: zielIndex >= 0,
			planAnkunftZiel: ziel?.planAn ?? null,
			ankunftZiel: ziel?.an ?? ziel?.planAn ?? null,
			verspZiel: ziel?.anVersp ?? null,
			angekommen: ziel ? wann(ziel) + NACHLAUF_MIN * 60000 <= jetzt : false,
			ausfall, echtzeit,
			alternativenGesucht: alternativen.length,
			alternativenOk: alternativen.filter((a) => a.ok).length,
		},
	};
}

// Die Prognose der Bahn für die Ankunft eines Zugs an seinem Ausstiegsbahnhof.
async function bahnPrognose(abschnitt, kurz) {
	if (!abschnitt.eva || !kurz?.planAnkunftZiel) return null;
	const ab = new Date(kurz.planAnkunftZiel).getTime() - TAFEL_VORLAUF_MIN * 60000;
	const r = await messen((signal) => ankunftstafel(abschnitt.eva, ab, signal));
	if (!r.ok) return {ok: false, ms: r.ms, fehler: r.fehler, status: r.status};
	const treffer = r.daten.eintraege.find((e) => e.nummer === zugnummer(abschnitt.zug));
	return treffer
		? {ok: true, ms: r.ms, ...treffer}
		: {ok: true, ms: r.ms, fehler: 'Zug nicht auf der Tafel gefunden', tafelGroesse: r.daten.eintraege.length};
}

export async function runde(fahrt) {
	const start = Date.now();
	const zustand = (await zustandLaden(fahrt.id)) ?? {runde: 0, abschnitte: [], fehlen: null, unruhig: false, beendet: false};
	if (zustand.beendet) return {aktiv: false, fahrt: fahrt.id, grund: 'am Ziel'};

	zustand.runde += 1;
	const eintrag = {zeit: new Date().toISOString(), fahrt: fahrt.id, runde: zustand.runde, zuege: [], bahn: {}};

	// Solange noch Züge fehlen, wird weiter gesucht, etwa wenn der Fahrplan des Tages spät erscheint.
	if (zustand.fehlen === null || zustand.fehlen.length) {
		const suche = await abschnitteFinden(fahrt);
		eintrag.suche = {...suche.abfrage, fehlen: suche.fehlen};
		if (suche.abschnitte.length >= zustand.abschnitte.length) zustand.abschnitte = suche.abschnitte;
		if (suche.abfrage.ok) zustand.fehlen = suche.fehlen;
	}

	const mitAlternativen = zustand.unruhig || zustand.runde % ALTERNATIVEN_JEDE === 1;
	for (const abschnitt of zustand.abschnitte) {
		const z = await zugRunde(abschnitt, fahrt, mitAlternativen);
		eintrag.zuege.push(z);
		if (hatBahnZugang() && z.kurz) eintrag.bahn[abschnitt.zug] = await bahnPrognose(abschnitt, z.kurz);
	}

	const kurze = eintrag.zuege.map((z) => z.kurz).filter(Boolean);
	zustand.unruhig = kurze.some((k) => k.ausfall || Math.abs(k.verspZiel ?? 0) >= UNRUHE_AB_MIN)
		|| Object.values(eintrag.bahn).some((b) => b?.ausfall || Math.abs(b?.verspAn ?? 0) >= UNRUHE_AB_MIN);
	// Ende, wenn der letzte Zug der Fahrt an seinem Ausstieg angekommen ist.
	const letzter = eintrag.zuege.at(-1)?.kurz;
	zustand.beendet = Boolean(letzter?.angekommen && !zustand.fehlen?.length);

	const kurz = {
		runde: zustand.runde,
		suche: eintrag.suche ?? null,
		zuege: kurze,
		bahn: Object.fromEntries(Object.entries(eintrag.bahn).map(([zug, b]) => [zug, b && {
			ok: b.ok, ms: b.ms, fehler: b.fehler ?? null, planAn: b.planAn ?? null, an: b.an ?? null,
			verspAn: b.verspAn ?? null, gleis: b.gleis ?? null, gleisPlan: b.gleisPlan ?? null, ausfall: b.ausfall ?? null,
		}])),
		abfragefehler: eintrag.zuege.filter((z) => !z.abfrage.ok).map((z) => ({zug: z.zug, ...z.abfrage})),
		unruhig: zustand.unruhig,
		beendet: zustand.beendet,
	};
	const dauerMs = Date.now() - start;
	await rundeSpeichern(fahrt.id, dauerMs, kurz, eintrag);
	await zustandSpeichern(fahrt.id, zustand);
	return {aktiv: true, fahrt: fahrt.id, gespeichert: hatSpeicher, dauerMs, ...kurz};
}
