// Offizielle Schnittstelle OpenBoards der Bahn aus dem DB API Marketplace.
// Liefert die Ankunftstafel eines Bahnhofs mit Plan- und Echtzeit, Gleis und
// Gleiswechsel direkt von der Bahn. Keine Verbindungssuche, nur Bahnhof für Bahnhof.
//
// Braucht einen eigenen Zugang: im DB API Marketplace eine Anwendung anlegen und
// OpenBoards im Plan "Free" abonnieren. Dann lokal in der Datei .env setzen:
//   DB_CLIENT_ID=...
//   DB_API_KEY=...
// Die Schlüssel gehören nur auf den eigenen Rechner, nicht in den Code und nicht in den Chat.
import {messen} from './quellen.mjs';

const BASIS = 'https://apis.deutschebahn.com/db-api-marketplace/apis/open-boards/v1';
const USER_AGENT = process.env.USER_AGENT || 'bahn-machbarkeitstest (privates Hobbyprojekt)';
// Die Tafel zeigt ab dem Startzeitpunkt 30 Minuten und ordnet Züge nach ihrer Planzeit ein.
const VORLAUF_MIN = 10;

export const hatZugang = Boolean(process.env.DB_CLIENT_ID && process.env.DB_API_KEY);

// EVA-Nummern der Bahnhöfe, auf die es ankommt: Ziel der Strecke und mögliche Umstiege.
export const BAHNHOEFE = {
	'muenchen-hamburg': {ziel: {eva: '8002549', name: 'Hamburg Hbf'}, umstiege: []},
	'hamburg-goeppingen': {
		ziel: {eva: '8000127', name: 'Göppingen'},
		umstiege: [{eva: '8000096', name: 'Stuttgart Hbf'}],
	},
};

const minuten = (ist, plan) => ist && plan ? Math.round((new Date(ist) - new Date(plan)) / 60000) : null;

const eintrag = (a) => ({
	zug: `${a.transport?.category ?? ''} ${a.transport?.journeyNumber ?? ''}`.trim(),
	nummer: a.transport?.journeyNumber != null ? String(a.transport.journeyNumber) : null,
	linie: a.transport?.line?.name ?? null,
	art: a.transport?.type ?? null,
	planAn: a.timeSchedule ?? null,
	an: a.time ?? null,
	verspAn: minuten(a.time, a.timeSchedule),
	zeitArt: a.timeType ?? null,
	gleisPlan: a.platformSchedule?.name ?? null,
	gleis: a.platform?.name ?? null,
	gleisWechsel: Boolean(a.platform?.name && a.platformSchedule?.name && a.platform.name !== a.platformSchedule.name),
	// In den bisher gesehenen Antworten fiel kein Zug aus; der Feldname ist deshalb ungeprüft.
	ausfall: Boolean(a.cancelled ?? a.canceled ?? false),
	fahrtId: a.journeyId ?? null,
});

// Die Ankunftstafel eines Bahnhofs für die 30 Minuten ab einem Zeitpunkt.
export async function ankunftstafel(eva, ab) {
	const antwort = await fetch(`${BASIS}/arrivals`, {
		method: 'POST',
		headers: {
			'DB-Client-Id': process.env.DB_CLIENT_ID,
			'DB-Api-Key': process.env.DB_API_KEY,
			'Content-Type': 'application/json',
			'accept': 'application/json',
			'User-Agent': USER_AGENT,
		},
		body: JSON.stringify({
			stopPlaceOrStation: {evaNumbers: [eva]},
			timeWindow: {timeStart: new Date(ab).toISOString()},
			maxViaStops: 0,
			maxEntriesPerTransportType: 50,
			languages: ['deu'],
		}),
	});
	if (!antwort.ok) {
		const e = new Error(`HTTP ${antwort.status}: ${(await antwort.text()).slice(0, 200)}`);
		e.status = antwort.status;
		throw e;
	}
	const daten = await antwort.json();
	return (daten.arrivals || []).map(eintrag);
}

// Die offizielle Prognose eines Bahnhofs rund um eine Planzeit.
export const prognose = (eva, planzeit) => ankunftstafel(eva, new Date(planzeit).getTime() - VORLAUF_MIN * 60000);

const zugnummer = (name) => (name || '').match(/\d+/)?.[0] ?? null;

// Für die beobachteten Züge die offizielle Ankunftsprognose am Zielbahnhof holen und
// per Zugnummer zuordnen. Das ist die Quelle für die 20-Minuten-Regel der Zugbindung.
export async function offizielleProgAmZiel(streckenName, zuege) {
	if (!hatZugang) return {aktiv: false};
	const ziel = BAHNHOEFE[streckenName]?.ziel;
	if (!ziel) return {aktiv: true, fehler: 'kein Zielbahnhof hinterlegt'};
	const ergebnis = {aktiv: true, bahnhof: ziel.name, zuege: {}};
	for (const zug of zuege) {
		// Die Planzeit bestimmt, in welchem Zeitfenster der Zug steht, nicht die Prognose.
		const wann = zug.kurz?.planAnkunftZiel ?? zug.kurz?.ankunftZiel;
		if (!wann) continue;
		const r = await messen(() => prognose(ziel.eva, wann));
		if (!r.ok) { ergebnis.zuege[zug.zug] = {ok: false, status: r.status, fehler: r.fehler, ms: r.ms}; continue; }
		const treffer = r.daten.find((h) => h.nummer === zugnummer(zug.zug));
		ergebnis.zuege[zug.zug] = treffer
			? {ok: true, ms: r.ms, ...treffer}
			: {ok: true, ms: r.ms, fehler: 'Zug nicht auf der Tafel gefunden', tafelGroesse: r.daten.length};
	}
	return ergebnis;
}
