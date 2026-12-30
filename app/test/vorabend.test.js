// Die Prüfung am Vorabend, ein gestrichener Halt über mehrere Runden, und die Ticketart vom letzten Mal: mit
// nachgestellten Quellen und der Datenbank im Arbeitsspeicher.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
delete process.env.DB_CLIENT_ID;
const {test} = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const s = await import('../lib/speicher.js');
const {runde} = await import('../lib/runde.js');
const {vorabendPruefen, vorabendProbleme, vorabendMeldung, vorabendGilt, VERSUCHE_MAX} = await import('../lib/vorabend.js');
const {vermerkText} = await import('../lib/vermerke.js');
const {empfehlung} = await import('../lib/deutung.js');
console.log = () => {};

// Winterzeit: 19 Uhr in Deutschland ist 18 Uhr UTC. Die Reise geht am 12.1. um 7:00 los (6:00 UTC).
const T = (tag, stunde, minute = 0) => new Date(Date.UTC(2027, 0, tag, stunde, minute)).toISOString();
const ort = (k, name) => ({id: `x_de:0${k}:${k}00`, name});
const A = ort(1, 'Astadt'), M = ort(2, 'Mdorf'), C = ort(3, 'Cstadt'), E = ort(4, 'Estadt');
const q = {};
const st = (h, an, ab, mehr = {}) => ({stopId: h.id, name: h.name, ...(an && {scheduledArrival: an, arrival: an}), ...(ab && {scheduledDeparture: ab, departure: ab}), ...mehr});
const fahrten = {
	t1: () => ({displayName: 'ICE 1', mode: 'HIGHSPEED_RAIL', cancelled: Boolean(q.ausfall), from: st(A, null, T(12, 6), q.frueh ? {departure: T(12, 5, 55)} : {}),
		intermediateStops: [st(M, T(12, 7), T(12, 7, 2))], to: st(C, T(12, 8), null, q.ohneC ? {cancelled: true} : {})}),
	t9: () => ({displayName: 'RE 9', mode: 'REGIONAL_RAIL', from: st(A, null, T(12, 6, 10)), intermediateStops: [], to: st(E, T(12, 8, 30), null)}),
	t2: () => ({displayName: 'RE 2', mode: 'REGIONAL_RAIL', from: st(C, null, T(12, 8, 15), q.re2 ? {departure: q.re2} : {}), intermediateStops: [], to: st(E, T(12, 9), null)}),
};
globalThis.fetch = async (url) => {
	const u = new URL(String(url));
	if (q.aus) return new Response('kaputt', {status: 503});
	if (u.host === 'apis.deutschebahn.com') {
		const art = u.pathname.split('/').at(-1);
		return new Response(JSON.stringify({[art]: (q.tafel ?? []).filter((e) => e.art === art).map((e) => ({transport: {category: 'ICE', journeyNumber: 1}, timeSchedule: e.plan, time: e.plan, timeType: 'PREVIEW', canceled: true}))}), {status: 200});
	}
	if (u.pathname.endsWith('/v5/trip')) {
		q.laeufe = (q.laeufe ?? 0) + 1;
		const id = u.searchParams.get('tripId');
		return new Response(JSON.stringify({legs: [{tripId: id, realTime: true, ...fahrten[id]()}]}), {status: 200});
	}
	return new Response(JSON.stringify({itineraries: q.re9 ? [{legs: [{tripId: 't9', realTime: true, ...fahrten.t9()}]}] : []}), {status: 200});
};
const abschnitt = (zug, tripId, von, nach, ab, an) => ({zug, fern: zug.startsWith('ICE'), aufTicket: true, tripId, von, nach, planAb: ab, planAn: an});
async function anlegen(person = 'anna', {status = 'bereit', art = 'sparpreis', um = T(12, 6)} = {}) {
	for (const k of Object.keys(q)) delete q[k];
	const abschnitte = [abschnitt('ICE 1', 't1', A, C, T(12, 6), T(12, 8)), abschnitt('RE 2', 't2', C, E, T(12, 8, 15), T(12, 9))];
	const id = await s.reiseAnlegen({person, gelesenVon: 'parser', rohText: '', start: A.name, ziel: E.name, abfahrt: um, ankunft: T(12, 9),
		daten: {abschnitte, startHalt: A, zielHalt: E, ticket: {art, ziel: null, planAn: T(12, 9)}, planUrsprung: abschnitte}});
	if (status !== 'entwurf') await s.reiseAendern(id, {status});
	return id;
}
const pruefe = async (id, um = T(11, 18, 5)) => vorabendPruefen(await s.reiseLaden(id), {jetzt: Date.parse(um), beginn: T(12, 4)});
const dran = async (um) => (await s.vorabendReisen(new Date(um))).map((r) => r.id);

test('Dran ist eine Reise von morgen ab 19 Uhr deutscher Zeit, bis sie geprüft ist', async () => {
	const id = await anlegen('vera'), entwurf = await anlegen('vera', {status: 'entwurf'});
	assert.deepEqual(await dran(T(11, 17, 55)), [], '18:55 Uhr');
	assert.deepEqual(await dran(T(11, 18, 0)), [id], '19:00 Uhr');
	assert.deepEqual(await dran(T(11, 22, 55)), [id], '23:55 Uhr');
	assert.deepEqual(await dran(T(10, 18, 5)), [], 'zwei Tage vorher');
	assert.deepEqual(await dran(T(12, 0, 30)), [], 'am Reisetag');
	// Kurz nach Mitternacht los: Dann läuft ab 22:10 Uhr schon die Beobachtung.
	const nachts = await anlegen('vera', {um: T(11, 23, 10)});
	assert.ok((await dran(T(11, 18, 5))).includes(nachts));
	assert.ok(!(await dran(T(11, 21, 15))).includes(nachts));
	await pruefe(id);
	assert.ok(!(await dran(T(11, 18, 10))).includes(id));
	assert.ok(!(await dran(T(11, 18, 10))).includes(entwurf));
});

test('Alles in Ordnung: keine Meldung, kein Vermerk, nur der Zeitpunkt', async () => {
	const id = await anlegen();
	const fassung = (await s.reiseLaden(id)).fassung;
	assert.deepEqual(await pruefe(id), {zeit: T(11, 18, 5), versuche: 1, fertig: true, probleme: []});
	const r = await s.reiseLaden(id);
	assert.equal(r.fassung, fassung);
	assert.equal(r.zustand.vorabend.fertig, true);
	assert.deepEqual(await s.protokollVon(id), []);
	assert.deepEqual(await s.letzteLagen(id, 1), [], 'keine Lage: Die Beobachtung beginnt erst morgen');
});

test('Ein Problem wird gemeldet, vermerkt und steht auf der Seite, solange der Zug im Plan ist', async () => {
	const id = await anlegen();
	q.ausfall = true;
	const v = await pruefe(id);
	assert.deepEqual(v.probleme, [{art: 'ausfall', zug: 'ICE 1', planAb: T(12, 6), text: 'ICE 1 fällt aus'}]);
	const [p] = await s.protokollVon(id);
	assert.equal(vermerkText(p), 'Am Vorabend gemeldet: ICE 1 fällt aus (Push nicht zugestellt)');
	const r = await s.reiseLaden(id);
	assert.equal(vorabendGilt(r).length, 1);
	assert.equal(vorabendGilt({...r, abschnitte: r.abschnitte.slice(1)}).length, 0);
	assert.deepEqual(vorabendGilt({abschnitte: [], zustand: {}}), []);
	assert.deepEqual(vorabendMeldung(r, v.probleme, T(12, 4)), {titel: 'Morgen: ICE 1 fällt aus',
		text: 'Astadt → Estadt um 07:00. Andere Verbindungen zeigt der DB Navigator schon jetzt, diese App sucht sie ab 05:00.'});
	// Die Runde am Reisetag behält den Vermerk und rechnet wie immer.
	delete q.ausfall;
	const {lage} = await runde(await s.reiseLaden(id), {jetzt: Date.parse(T(12, 5))});
	assert.equal(lage.plan[0].ausfall, false);
	assert.equal((await s.reiseLaden(id)).zustand.vorabend.fertig, true);
});

test('Halt entfällt, Anschluss passt nicht mehr, Zug fährt früher', async () => {
	const id = await anlegen();
	q.ohneC = true;
	assert.deepEqual((await pruefe(id)).probleme.map((p) => p.text), ['ICE 1 hält laut Bahn nicht in Cstadt']);
	const zwei = await anlegen();
	q.re2 = T(12, 7, 58);
	assert.deepEqual((await pruefe(zwei)).probleme.map((p) => [p.art, p.text]), [['umstieg', 'Anschluss an RE 2 in Cstadt voraussichtlich nicht erreichbar']]);
	const drei = await anlegen();
	q.frueh = true;
	assert.deepEqual((await pruefe(drei)).probleme.map((p) => p.text), ['ICE 1 fährt schon um 06:55 ab statt um 07:00']);
	const r = await s.reiseLaden(drei);
	assert.deepEqual(vorabendProbleme(r, [null, null], Date.parse(T(11, 18))), [], 'ohne Daten nichts behaupten');
});

test('Tafel der Bahn: Ein Ausfall am nächsten Tag zählt, derselbe Zug von heute nicht', async () => {
	Object.assign(process.env, {DB_CLIENT_ID: 'test', DB_API_KEY: 'test'});
	try {
		const heute = await anlegen();
		q.tafel = [{art: 'departures', plan: T(11, 6)}, {art: 'arrivals', plan: T(11, 8)}];
		assert.deepEqual((await pruefe(heute)).probleme, []);
		const morgen = await anlegen();
		q.tafel = [{art: 'departures', plan: T(12, 6)}];
		assert.deepEqual((await pruefe(morgen)).probleme.map((p) => p.text), ['ICE 1 fällt aus']);
	} finally {
		delete process.env.DB_CLIENT_ID;
		delete process.env.DB_API_KEY;
	}
});

test('Antworten die Quellen nicht, versucht es der nächste Takt wieder, höchstens dreimal', async () => {
	const id = await anlegen();
	q.aus = true;
	for (let k = 1; k <= VERSUCHE_MAX; k++) {
		assert.ok((await dran(T(11, 18, 5))).includes(id), `vor Versuch ${k}`);
		const v = await pruefe(id);
		assert.deepEqual([v.versuche, v.fertig, v.probleme], [k, k === VERSUCHE_MAX, []]);
	}
	assert.ok(!(await dran(T(11, 18, 5))).includes(id));
});

test('Gestrichener Halt: Fehlt in der nächsten Runde der Zuglauf, bleibt er gestrichen', async () => {
	const id = await anlegen();
	q.ohneC = true;
	const eins = (await runde(await s.reiseLaden(id), {jetzt: Date.parse(T(12, 6, 30))})).lage;
	assert.equal(eins.plan[0].haltFehlt, true);
	assert.equal(eins.ticket.zustand, 'aufgehoben');
	q.aus = true;
	const zwei = (await runde(await s.reiseLaden(id), {jetzt: Date.parse(T(12, 6, 35))})).lage;
	assert.equal(zwei.plan[0].haltFehlt, true);
	assert.equal(zwei.plan[0].ersatz.name, 'Mdorf');
	assert.equal(empfehlung(zwei).text, empfehlung(eins).text);
	assert.equal(zwei.ticket.zustand, 'aufgehoben');
});

test('Regionalzug statt ICE: Ohne Deutschlandticket mit Hinweis, mit ihm empfohlen', async () => {
	const re9 = async () => {
		const id = await anlegen('dora');
		q.re9 = true;
		const {lage} = await runde(await s.reiseLaden(id), {jetzt: Date.parse(T(12, 5))});
		return {o: lage.alternativen.find((x) => x.abschnitte[0].zug === 'RE 9'), rat: empfehlung(lage).anlass};
	};
	const ohne = await re9();
	assert.deepEqual([ohne.o.erlaubt, ohne.o.ersetzt, ohne.rat], [true, 'ICE 1', 'abfahrt']);
	await s.deutschlandticketSetzen('dora', true);
	const mit = await re9();
	assert.deepEqual([mit.o.erlaubt, mit.o.ersetzt, mit.o.vermerk, mit.rat], [true, undefined, null, 'schneller']);
});

test('Ticketart: Vorschlag ist die der letzten beobachteten Reise, mit Fernzug nie „Nur Nahverkehr“', async () => {
	assert.equal(await s.letzteTicketart('carl'), null);
	await anlegen('carl', {art: 'flexpreis'});
	assert.equal(await s.letzteTicketart('carl'), 'flexpreis');
	await anlegen('carl', {art: 'nahverkehr'});
	await anlegen('carl', {art: 'sparpreis', status: 'entwurf'});
	assert.equal(await s.letzteTicketart('carl'), 'nahverkehr');
	assert.equal(await s.letzteTicketart('carl', {fern: true}), 'flexpreis');
	assert.equal(await s.letzteTicketart('anders'), null);
});
