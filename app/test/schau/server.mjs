// Die App mit den erfundenen Reisen aus test/zustaende.js, zum Ansehen und für die Bilder: node test/schau/server.mjs
// Nur auf dem eigenen Rechner. Die Datenbank liegt im Arbeitsspeicher, die Fahrplanauskunft ist nachgestellt, nichts
// verlässt die Maschine. PFORTE_TEST_USER gilt nur in diesem Prozess und gehört nie in eine echte Umgebung.
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const APP = fileURLToPath(new URL('../..', import.meta.url));
process.chdir(APP);
for (const name of ['DATABASE_URL', 'DB_CLIENT_ID', 'DB_API_KEY', 'PFORTE_URL', 'VAPID_PRIVATE_KEY']) delete process.env[name];
Object.assign(process.env, {PGLITE: 'speicher', PFORTE_TEST_USER: '{"id":"dev-1","name":"Test","role":"admin"}'});
const PORT = Number(process.env.PORT ?? 3100);
const MIN = 60000;

// ---------- Nachgestellte Fahrplanauskunft: jeder Zug fährt so, wie ihn seine Lage kennt ----------

const laeufe = new Map(), suchen = new Map();
const punkt = (h, i, letzter) => ({
	stopId: h.id, name: h.name, track: h.gleis ?? undefined, cancelled: h.ausfall || undefined,
	...(i > 0 && {arrival: h.an ?? h.zeit, scheduledArrival: h.plan}), ...(i < letzter && {departure: h.zeit, scheduledDeparture: h.plan}),
});
const leg = (a) => {
	const halte = a.halte?.length ? a.halte : [{...a.von, plan: a.planAb, zeit: a.ab, gleis: a.gleisAb}, {...a.nach, plan: a.planAn, zeit: a.an, an: a.an, gleis: a.gleisAn}];
	const p = halte.map((h, i) => punkt(h, i, halte.length - 1));
	return {tripId: a.tripId, displayName: a.zug, headsign: a.richtung ?? undefined, mode: a.art === 'bus' ? 'BUS' : a.fern ? 'HIGHSPEED_RAIL' : 'REGIONAL_RAIL',
		realTime: true, cancelled: Boolean(a.ausfall && !a.haltFehlt), from: p[0], intermediateStops: p.slice(1, -1), to: p.at(-1)};
};
function merken(lage) {
	for (const a of [...lage.plan, ...(lage.gebucht?.zuege ?? [])]) if (a.tripId && !laeufe.has(a.tripId)) laeufe.set(a.tripId, leg(a));
	for (const o of [...lage.alternativen, ...lage.weitere]) {
		for (const a of o.abschnitte) if (!laeufe.has(a.tripId)) laeufe.set(a.tripId, leg(a));
		suchen.set(o.ausstieg.id, [...suchen.get(o.ausstieg.id) ?? [], {legs: o.abschnitte.map(leg)}]);
	}
}
const json = (daten) => new Response(JSON.stringify(daten), {status: 200, headers: {'content-type': 'application/json'}});
const echt = globalThis.fetch;
globalThis.fetch = async (adresse, optionen) => {
	const u = new URL(typeof adresse === 'string' ? adresse : adresse.url ?? String(adresse));
	if (u.hostname === 'localhost') return echt(adresse, optionen);
	if (u.pathname.endsWith('/v5/trip')) return json({legs: [laeufe.get(u.searchParams.get('tripId'))].filter(Boolean)});
	if (u.pathname.endsWith('/v5/plan')) return json({itineraries: suchen.get(u.searchParams.get('fromPlace')) ?? []});
	if (u.pathname.endsWith('/v5/stoptimes')) return json({stopTimes: []});
	return json([]);
};

// ---------- Die Reisen, verschoben auf die aktuelle Minute ----------

const {ZUSTAENDE, verschieben} = await import('../zustaende.js');
const s = await import('../../lib/speicher.js');
const leise = console.log;
console.log = () => {};
const start = Math.floor(Date.now() / MIN) * MIN;
const ids = {};
await s.erklaerungMerken('dev-1');
for (const [i, {name, reise: roh, lage: rohLage, jetzt}] of ZUSTAENDE.entries()) {
	// Jede Reise bekommt eigene Bahnhöfe und Fahrten: Dieselbe Nummer hat in jedem Zustand eine andere Verspätung.
	const eigen = (wert) => wert && JSON.parse(JSON.stringify(verschieben(wert, start - jetzt)).replaceAll('x_de:01:', `x_de:${i + 10}:`).replace(/"tripId":"/g, `$&${name}~`));
	const {start: von, ziel, abfahrt, ankunft, zustand, status, ...daten} = eigen(roh);
	const id = ids[name] = await s.reiseAnlegen({person: 'dev-1', gelesenVon: 'parser', rohText: '', start: von, ziel, abfahrt, ankunft, daten});
	await s.reiseAendern(id, {status: 'bereit', zustand});
	const lage = eigen(rohLage);
	if (!lage) continue;
	merken(lage);
	await s.lageSpeichern(id, 0, lage, null);
	// Eine Stunde voraus: Die Seite hält die Lage für frisch und rechnet keine neue.
	await globalThis.__pglite.query('update lagen set zeit = $2 where reise = $1', [id, new Date(start + 60 * MIN).toISOString()]);
}
// Rechnet die App nach einem Tipp doch eine neue Lage, löst sie die vorbereitete ab. Sonst bliebe die mit der späteren
// Uhrzeit stehen, und kein Knopf zeigte Wirkung.
await globalThis.__pglite.exec(`
	create function vorbereitete_weg() returns trigger language plpgsql as $$
	begin delete from lagen where reise = new.reise and zeit > now(); return new; end $$;
	create trigger vorbereitete_weg before insert on lagen for each row execute function vorbereitete_weg();`);
console.log = leise;

const {default: next} = await import(createRequire(import.meta.url).resolve('next'));
const app = next({dev: true, dir: APP, port: PORT, hostname: 'localhost'});
await app.prepare();
const bedienen = app.getRequestHandler();
createServer((q, r) => bedienen(q, r)).listen(PORT, () => console.log('BEREIT', JSON.stringify(ids)));
