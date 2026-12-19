// Beobachtet ein bis zwei Züge einer Strecke von außen und schreibt alle 5 Minuten mit:
// Verspätung, Prognosen je Halt und Alternativen ab den kommenden Halten.
// Fragt bahn.de (über den Community-Client) und Transitous parallel ab. Ist ein Zugang
// zur offiziellen Schnittstelle OpenBoards gesetzt (siehe bahnhofstafel.mjs), schreibt es
// zusätzlich deren Prognose am Zielbahnhof mit, als Vergleich für die 20-Minuten-Regel.
//
//   node beobachten.mjs                    läuft im 5-Minuten-Takt, bis die Züge am Ziel sind
//   node beobachten.mjs --einmal           eine einzige Runde
//   STRECKE=hamburg-goeppingen node beobachten.mjs
//   NUR=transitous node beobachten.mjs       nur eine der beiden Quellen
//   ZUEGE="ICE 882,ICE 682" node beobachten.mjs   bestimmte Züge statt der nächsten zwei
import {mkdir, appendFile, readFile, writeFile} from 'node:fs/promises';
import {QUELLEN, STRECKEN, messen} from './quellen.mjs';
import {hatZugang, offizielleProgAmZiel} from './bahnhofstafel.mjs';

const STRECKE = process.env.STRECKE || 'muenchen-hamburg';
const TAKT_MIN = Number(process.env.TAKT_MIN || 5);
const ANZAHL_ZUEGE = Number(process.env.ANZAHL_ZUEGE || 2);
const MAX_SUCHHALTE = 5;
const MAX_STUNDEN = Number(process.env.MAX_STUNDEN || 10);
// Auch schon abgefahrene Züge finden: Die Suche beginnt so viele Minuten vor jetzt.
const VORLAUF_MIN = Number(process.env.VORLAUF_MIN || 90);
const WUNSCHZUEGE = (process.env.ZUEGE || '').split(',').map((z) => z.trim()).filter(Boolean);
const ZUSTAND_GILT_STUNDEN = 14;
const EINMAL = process.argv.includes('--einmal');
// Nur bestimmte Quellen abfragen, zum Beispiel NUR=transitous.
const NUR = (process.env.NUR || '').split(',').map((q) => q.trim()).filter(Boolean);
const AKTIVE_QUELLEN = Object.entries(QUELLEN).filter(([name]) => !NUR.length || NUR.includes(name));

const ordner = new URL('./daten/', import.meta.url);
const zustandDatei = new URL(`zustand-${STRECKE}.json`, ordner);
const tag = () => new Date().toISOString().slice(0, 10);
const zugnummer = (name) => (name || '').match(/\d+/)?.[0] ?? null;
const uhr = (iso) => iso ? new Date(iso).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'}) : '--:--';

const strecke = STRECKEN[STRECKE];
if (!strecke) {
	console.error(`Unbekannte Strecke "${STRECKE}". Bekannt: ${Object.keys(STRECKEN).join(', ')}`);
	process.exit(1);
}

async function zustandLaden() {
	try {
		const z = JSON.parse(await readFile(zustandDatei, 'utf8'));
		// Eine Auswahl von gestern zeigt auf Fahrten, die es nicht mehr gibt.
		if (Date.now() - new Date(z.gewaehltAm ?? 0) < ZUSTAND_GILT_STUNDEN * 3600_000) return z;
	} catch {
		// keine Datei: neu wählen
	}
	return {zuege: {}, gewaehltAm: new Date().toISOString()};
}

// Sucht je Quelle die zu beobachtenden Züge: die ersten durchgehenden Fernzüge der Strecke.
async function zuegeWaehlen(quelle, name) {
	const {von, nach} = strecke[name];
	const start = new Date(Date.now() - VORLAUF_MIN * 60000);
	const r = await messen(() => quelle.verbindungen(von, nach, start, 8));
	if (!r.ok) return {abfrage: {ok: false, ms: r.ms, fehler: r.fehler, status: r.status}, zuege: []};
	// Durchgehende Züge zuerst, damit der beobachtete Zug bis zum Ziel der Strecke fährt.
	const erste = [...r.daten.verbindungen]
		.sort((a, b) => a.abschnitte.length - b.abschnitte.length)
		.map((v) => v.abschnitte[0])
		.filter((a) => a?.tripId && zugnummer(a.zug));
	const gewaehlt = [];
	for (const a of erste) {
		if (gewaehlt.some((g) => g.nummer === zugnummer(a.zug))) continue;
		if (WUNSCHZUEGE.length && !WUNSCHZUEGE.some((w) => zugnummer(w) === zugnummer(a.zug))) continue;
		gewaehlt.push({nummer: zugnummer(a.zug), zug: a.zug, tripId: a.tripId, planAb: a.planAb, ziel: a.nach});
	}
	return {abfrage: {ok: true, ms: r.ms, gefunden: erste.length}, zuege: gewaehlt};
}

// Eine Runde für einen Zug bei einer Quelle: den Zug holen, dann Alternativen ab den kommenden Halten.
async function zugRunde(quelle, name, zug) {
	const {nach} = strecke[name];
	const r = await messen(() => quelle.zug(zug.tripId));
	if (!r.ok) return {zug: zug.zug, abfrage: {ok: false, ms: r.ms, fehler: r.fehler, status: r.status}};

	const {halte, ausfall} = r.daten;
	const jetzt = Date.now();
	// Der Zug fährt oft über das Ziel der Strecke hinaus, etwa bis Hamburg-Altona.
	const zielIndex = halte.findIndex((h) => h.name === zug.ziel);
	const ziel = halte[zielIndex] ?? halte.at(-1);
	const kommende = halte
		.slice(0, zielIndex >= 0 ? zielIndex : -1)
		.filter((h) => !h.ausfall && new Date(h.an ?? h.planAn ?? h.ab ?? h.planAb) > jetzt)
		.slice(0, MAX_SUCHHALTE);

	const alternativen = [];
	for (const h of kommende) {
		// Transitous sucht ab Halt-ID, die Bahn ab Bahnhofsnummer.
		const a = await messen(() => quelle.verbindungen(h.id, nach, h.an ?? h.planAn ?? h.ab ?? h.planAb, 3));
		alternativen.push(a.ok
			? {ab: h.name, ok: true, ms: a.ms, verbindungen: a.daten.verbindungen, roh: a.daten.roh}
			: {ab: h.name, ok: false, ms: a.ms, fehler: a.fehler, status: a.status});
	}

	const passiert = halte.filter((h) => new Date(h.ab ?? h.planAb ?? h.an ?? h.planAn) <= jetzt);
	return {
		zug: zug.zug,
		abfrage: {ok: true, ms: r.ms},
		ausfall,
		halte,
		roh: r.daten.roh,
		alternativen,
		kurz: {
			halte: halte.length,
			passiert: passiert.length,
			// Die offene Frage aus dem Konzept: Liefert eine Abfrage Ist-Zeiten der passierten Halte?
			passiertMitIstZeit: passiert.filter((h) => h.abVersp != null || h.anVersp != null).length,
			ziel: ziel?.name ?? null,
			verspZiel: ziel?.anVersp ?? null,
			ankunftZiel: ziel?.an ?? ziel?.planAn ?? null,
			planAnkunftZiel: ziel?.planAn ?? null,
			angekommen: new Date(ziel?.an ?? ziel?.planAn ?? 8e15) <= jetzt,
		},
	};
}

async function runde(zustand) {
	const eintrag = {zeit: new Date().toISOString(), strecke: STRECKE, quellen: {}};
	await Promise.all(AKTIVE_QUELLEN.map(async ([name, quelle]) => {
		const q = {name: quelle.name};
		if (!zustand.zuege[name]?.length) {
			const wahl = await zuegeWaehlen(quelle, name);
			q.auswahl = wahl.abfrage;
			zustand.zuege[name] = wahl.zuege.slice(0, ANZAHL_ZUEGE);
		}
		q.zuege = [];
		for (const zug of zustand.zuege[name] || []) q.zuege.push(await zugRunde(quelle, name, zug));
		eintrag.quellen[name] = q;
	}));

	// Offizielle Bahn-Prognose am Zielbahnhof für die beobachteten Züge, falls ein Zugang
	// gesetzt ist. Als Zugliste dient die erfolgreiche Quelle, bevorzugt Transitous.
	if (hatZugang) {
		const trefferQuelle = eintrag.quellen.transitous || Object.values(eintrag.quellen)[0];
		const zuege = (trefferQuelle?.zuege || []).filter((z) => z.abfrage.ok);
		eintrag.offiziell = await offizielleProgAmZiel(STRECKE, zuege);
	}

	await mkdir(ordner, {recursive: true});
	await appendFile(new URL(`${STRECKE}-${tag()}.jsonl`, ordner), JSON.stringify(eintrag) + '\n');
	await writeFile(zustandDatei, JSON.stringify(zustand, null, 2));

	console.log(`\n${uhr(eintrag.zeit)}  ${STRECKE}`);
	for (const [name, q] of Object.entries(eintrag.quellen)) {
		if (q.auswahl && !q.auswahl.ok) console.log(`  ${q.name}: Zugsuche fehlgeschlagen (${q.auswahl.status ?? ''} ${q.auswahl.fehler})`);
		else if (!q.zuege.length) console.log(`  ${q.name}: keinen passenden Zug gefunden`);
		for (const z of q.zuege) {
			if (!z.abfrage.ok) {
				console.log(`  ${q.name}: ${z.zug} nicht abrufbar (${z.abfrage.status ?? ''} ${z.abfrage.fehler})`);
				continue;
			}
			const k = z.kurz;
			const alt = z.alternativen.filter((a) => a.ok).length;
			console.log(`  ${q.name}: ${z.zug}  ${k.ziel} ${uhr(k.ankunftZiel)} (${k.verspZiel == null ? 'keine Prognose' : (k.verspZiel >= 0 ? '+' : '') + k.verspZiel + ' min'})`
				+ `  Halte ${k.passiert}/${k.halte} passiert, davon ${k.passiertMitIstZeit} mit Ist-Zeit`
				+ `  Alternativen ab ${alt}/${z.alternativen.length} Halten${z.ausfall ? '  AUSFALL' : ''}`);
		}
	}
	if (eintrag.offiziell?.aktiv) {
		if (eintrag.offiziell.fehler) console.log(`  offiziell (${eintrag.offiziell.bahnhof ?? '?'}): ${eintrag.offiziell.fehler}`);
		for (const [zug, o] of Object.entries(eintrag.offiziell.zuege || {})) {
			if (!o.ok) console.log(`  offiziell: ${zug} nicht abrufbar (${o.status ?? ''} ${o.fehler})`);
			else if (o.fehler) console.log(`  offiziell: ${zug} ${o.fehler}`);
			else console.log(`  offiziell (${eintrag.offiziell.bahnhof}): ${zug} ${o.verspAn == null ? 'keine Prognose' : (o.verspAn >= 0 ? '+' : '') + o.verspAn + ' min'}  Gleis ${o.gleis ?? '?'}${o.ausfall ? '  AUSFALL' : ''}${o.gleisWechsel ? ` (statt ${o.gleisPlan})` : ''}`);
		}
	}
	return eintrag;
}

const zustand = await zustandLaden();
const ende = Date.now() + MAX_STUNDEN * 3600_000;
for (;;) {
	const eintrag = await runde(zustand);
	if (EINMAL) break;
	// Eine Quelle, die nie antwortet, darf das Ende nicht verhindern.
	const alle = Object.values(eintrag.quellen).flatMap((q) => q.zuege).filter((z) => z.kurz);
	if (alle.length && alle.every((z) => z.kurz.angekommen)) {
		console.log('\nAlle beobachteten Züge sind am Ziel. Ende.');
		break;
	}
	if (Date.now() > ende) {
		console.log(`\n${MAX_STUNDEN} Stunden erreicht. Ende.`);
		break;
	}
	await new Promise((weiter) => setTimeout(weiter, TAKT_MIN * 60000));
}
