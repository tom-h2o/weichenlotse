// Befunde aus dem Fehlerbericht vom 21.12.2026, die erst über mehrere Runden oder in der Datenbank entstehen.
// Die Quellen sind nachgestellt, die Datenbank liegt im Arbeitsspeicher.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
delete process.env.DB_CLIENT_ID;
const {test} = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const s = await import('../lib/speicher.js');
const {runde, datenVon} = await import('../lib/runde.js');
const {abrufeNehmen} = await import('../lib/quellen.js');
const {tagOrt} = await import('../lib/zeit.js');
console.log = () => {};

const t0 = Date.now();
const T = (min) => new Date(t0 + min * 60000).toISOString();
const ort = (k, name) => ({id: `x_de:0${k}:${k}00`, name});
const A = ort(1, 'Astadt'), M = ort(2, 'Mdorf'), C = ort(3, 'Cstadt'), E = ort(4, 'Estadt');
const q = {versp: 0, ausfall: false, suchen: 0, sperre: null};
const st = (h, an, ab, v = 0) => ({stopId: h.id, name: h.name,
	...(an != null && {scheduledArrival: T(an), arrival: T(an + v)}), ...(ab != null && {scheduledDeparture: T(ab), departure: T(ab + v)})});
const fahrten = {
	t1: () => ({displayName: 'ICE 1', mode: 'HIGHSPEED_RAIL', from: st(A, null, -60), intermediateStops: [st(M, 60, 62, q.versp)], to: st(C, 120, null, q.versp)}),
	t2: () => ({displayName: 'RE 2', mode: 'REGIONAL_RAIL', cancelled: q.ausfall, from: st(C, null, 140), intermediateStops: [], to: st(E, 180, null)}),
	t4: () => ({displayName: 'RE 4', mode: 'REGIONAL_RAIL', from: st(C, null, 150), intermediateStops: [], to: st(E, 200, null)}),
};
const fahrt = (id) => ({tripId: id, realTime: true, ...fahrten[id]()});
globalThis.fetch = async (url) => {
	const u = new URL(String(url));
	await q.sperre;
	const j = (d) => new Response(JSON.stringify(d), {status: 200});
	if (u.pathname.endsWith('/v5/trip')) return j({legs: [fahrt(u.searchParams.get('tripId'))]});
	q.suchen += 1;
	return j({itineraries: [{legs: [fahrt('t2')]}]});
};
const abschnitt = (zug, tripId, von, nach, ab, an, mehr = {}) => ({zug, fern: zug.startsWith('ICE'), aufTicket: true, tripId, von, nach, planAb: T(ab), planAn: T(an), ...mehr});
const RE4 = abschnitt('RE 4', 't4', C, E, 150, 200, {aufTicket: false, gewaehlt: true});
async function anlegen({ohneId = false} = {}) {
	Object.assign(q, {versp: 0, ausfall: false, suchen: 0, sperre: null});
	const abschnitte = [abschnitt('ICE 1', 't1', A, C, -60, 120), abschnitt('RE 2', ohneId ? null : 't2', C, E, 140, 180)];
	const id = await s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: A.name, ziel: E.name, abfahrt: T(-60), ankunft: T(180),
		daten: {abschnitte, startHalt: A, zielHalt: E, ticket: {art: 'sparpreis', ziel: null, planAn: T(180)}, planUrsprung: abschnitte}});
	await s.reiseAendern(id, {status: 'bereit'});
	return id;
}
const rechne = async (id, min = 0) => runde(await s.reiseLaden(id), {jetzt: t0 + min * 60000});
// Die Lagen der Runden davor um so viele Minuten älter machen.
const altern = (id, min) => globalThis.__pglite.query(`update lagen set zeit = zeit - make_interval(mins => $2) where reise = $1`, [id, min]);

// ---------- 6 ----------
test('6: Wachsende Verspätung wird auch bei einer Runde je Minute erkannt', async () => {
	for (const abstand of [1, 5]) {
		const id = await anlegen();
		let r;
		for (let min = 0; min <= 20; min += abstand) {
			q.versp = Math.round(min * 0.6);
			if (min) await altern(id, abstand);
			r = await rechne(id);
		}
		assert.equal(r.lage.zugTendenz, 'wächst', `alle ${abstand} min`);
		assert.equal(r.lage.plan[0].umstieg.stufe, 'gefaehrdet', `alle ${abstand} min`);
	}
});

// ---------- 7 ----------
// Eine Runde, die auf ihre Quellen wartet, während die Person etwas tut.
async function waehrend(id, tun) {
	let auf;
	q.sperre = new Promise((r) => { auf = r; });
	const lauf = runde(await s.reiseLaden(id));
	await new Promise((r) => setTimeout(r, 50));
	await tun(await s.reiseLaden(id));
	q.sperre = null;
	auf();
	return lauf;
}
const nimmRE4 = (id) => (r) => s.reiseAendern(id, {daten: {...datenVon(r), abschnitte: [r.abschnitte[0], RE4]}, zustand: {...r.zustand, suchen: {}, verfolgt: [{name: 'bisheriger Plan', tripId: 't2'}]}});
for (const ohneId of [true, false]) {
	test(`7: Wahl während einer Runde bleibt (${ohneId ? 'Runde trägt eine Fahrt-ID nach' : 'alle Fahrten bekannt'})`, async () => {
		const id = await anlegen({ohneId});
		const r = await waehrend(id, nimmRE4(id));
		assert.equal(r.verworfen, true);
		const n = await s.reiseLaden(id);
		assert.deepEqual(n.abschnitte.map((a) => a.zug), ['ICE 1', 'RE 4']);
		assert.equal(n.zustand.verfolgt.length, 1);
		assert.equal((await s.letzteLagen(id, 1)).length, 0, 'keine Lage mit dem alten Plan');
		assert.deepEqual((await rechne(id)).lage.plan.map((p) => p.zug), ['ICE 1', 'RE 4']);
	});
}
test('7: Auch Antwort und Handschalter verwerfen eine Runde, die sie noch nicht kannte', async () => {
	for (const tun of [(id) => s.antwortSetzen(id, 'RE 2@x', 'nein'), (id) => s.handschalterSetzen(id, true)]) {
		const id = await anlegen();
		assert.equal((await waehrend(id, () => tun(id))).verworfen, true);
	}
});
test('7: Ohne Eingriff wird nichts verworfen, nachgetragene Fahrten bleiben', async () => {
	const id = await anlegen({ohneId: true});
	assert.ok(!(await rechne(id)).verworfen);
	assert.equal((await s.reiseLaden(id)).abschnitte[1].tripId, 't2');
	assert.equal((await s.letzteLagen(id, 1)).length, 1);
	assert.ok(!(await rechne(id)).verworfen);
});

// ---------- 8 ----------
test('8: Ruhige Reise, eine Runde je Minute: gesucht wird nur alle Viertelstunde', async () => {
	const id = await anlegen();
	const je = [];
	for (let min = 0; min <= 30; min += 1) {
		const vorher = q.suchen;
		await rechne(id, min);
		if (q.suchen > vorher) je.push([min, q.suchen - vorher]);
	}
	assert.deepEqual(je.map(([, n]) => n), [2, 2, 2]);
	assert.ok(je[1][0] >= 13 && je[1][0] <= 15, `zweite Suche nach ${je[1][0]} min`);
});
test('8: Unruhige Reise: alle fünf Minuten, im Takt der Runden', async () => {
	for (const abstand of [1, 5]) {
		const id = await anlegen();
		q.versp = 17;
		for (let min = 0; min < 20; min += abstand) await rechne(id, min);
		assert.ok(q.suchen >= 6 && q.suchen <= 10, `${q.suchen} Suchen alle ${abstand} min`);
	}
});
test('8: Kontingent aufgebraucht: Die Lage sagt es', async () => {
	const id = await anlegen();
	assert.equal((await rechne(id)).lage.suchpause, false);
	const heute = await s.suchenHeute();
	await s.suchenZaehlen(600 - heute);
	assert.equal((await rechne(id, 20)).lage.suchpause, true);
	await globalThis.__pglite.query(`update zaehler set suchen = 0`);
});

// ---------- 4 über Runden ----------
test('4: Die Freigabe wird mit der Reise gemerkt und überlebt die Wahl', async () => {
	const id = await anlegen();
	q.ausfall = true;
	assert.equal((await rechne(id)).lage.ticket.zustand, 'aufgehoben');
	const r = await s.reiseLaden(id);
	assert.equal(r.zustand.freigabe.anlass, 'ausfall');
	await nimmRE4(id)(r);
	assert.equal((await rechne(id, 5)).lage.ticket.zustand, 'aufgehoben');
});

// ---------- 3 über Runden ----------
test('3: Letzter Zug fällt aus, nichts gewählt: offen bis acht Stunden nach der Planankunft, dann ohne Ankunft beendet', async () => {
	const id = await anlegen();
	q.ausfall = true;
	assert.equal((await rechne(id, 200)).beendet, false);
	assert.equal((await rechne(id, 180 + 7 * 60)).beendet, false);
	assert.equal((await rechne(id, 180 + 8 * 60 + 1)).beendet, true);
	const r = await s.reiseLaden(id);
	assert.equal(r.status, 'beendet');
	assert.equal(r.zustand.ankunft, undefined);
	assert.deepEqual((await s.protokollVon(id)).map((p) => p.art).filter((a) => a === 'ohne-ankunft'), ['ohne-ankunft']);
});
test('3: Der Zeitgeber schließt auch Reisen, die niemand mehr öffnet, und beobachtet eine späte Weiterfahrt weiter', async () => {
	const alt = await anlegen(), spaet = await anlegen();
	const r = await s.reiseLaden(spaet);
	await s.reiseAendern(spaet, {daten: {...datenVon(r), abschnitte: [r.abschnitte[0], {...RE4, planAb: T(700), planAn: T(760)}]}});
	const dann = new Date(t0 + (180 + 8 * 60 + 1) * 60000);
	assert.deepEqual((await s.aktiveReisen(dann)).map((x) => x.id).filter((x) => [alt, spaet].includes(x)), [spaet]);
	const zu = await s.verwaisteReisen(dann);
	assert.ok(zu.some((x) => x.id === alt) && !zu.some((x) => x.id === spaet));
});

// ---------- 2 ----------
test('2: Abmelden macht den Code ungültig, der Kurzbefehl behält seinen', async () => {
	await s.zugangAnlegen('hier', 'berta', 'app');
	await s.zugangAnlegen('kurz', 'berta', 'kurzbefehl');
	await s.zugangBeenden('hier');
	await s.zugangBeenden('kurz');
	assert.equal(await s.personZuHash('hier'), null);
	assert.equal(await s.personZuHash('kurz'), 'berta');
});
test('2: Andere Anmeldungen beenden lässt diese, den Kurzbefehl und andere Personen stehen', async () => {
	for (const [h, p, zweck] of [['c1', 'clara', 'app'], ['c2', 'clara', 'passkey'], ['c3', 'clara', 'app'], ['ck', 'clara', 'kurzbefehl'], ['d1', 'dora', 'app']]) await s.zugangAnlegen(h, p, zweck);
	assert.equal(await s.andereZugaenge('clara', 'c1'), 2);
	await s.andereZugaengeBeenden('clara', 'c1');
	assert.deepEqual(await Promise.all(['c1', 'c2', 'c3', 'ck', 'd1'].map(s.personZuHash)), ['clara', null, null, 'clara', 'dora']);
	assert.equal(await s.andereZugaenge('clara', 'c1'), 0);
});
test('2: Eine Anmeldung läuft nach 400 Tagen ab, der Code des Kurzbefehls nicht', async () => {
	await s.zugangAnlegen('alt', 'emma', 'app');
	await s.zugangAnlegen('altkurz', 'emma', 'kurzbefehl');
	const alter = (tage) => globalThis.__pglite.query(`update zugaenge set angelegt = now() - make_interval(days => $1) where person = 'emma'`, [tage]);
	await alter(399);
	assert.equal(await s.personZuHash('alt'), 'emma');
	await alter(401);
	assert.equal(await s.personZuHash('alt'), null);
	assert.equal(await s.personZuHash('altkurz'), 'emma');
});

// ---------- 11 ----------
test('11: Alle Antworten tragen die Sicherheits-Header, ohne X-Powered-By', async () => {
	const {default: config} = await import('../next.config.mjs');
	assert.equal(config.poweredByHeader, false);
	const [{source, headers}] = await config.headers();
	assert.equal(source, '/:path*');
	const h = Object.fromEntries(headers.map((x) => [x.key, x.value]));
	assert.match(h['Content-Security-Policy'], /default-src 'self'/);
	assert.match(h['Content-Security-Policy'], /frame-ancestors 'none'/);
	assert.equal(h['X-Frame-Options'], 'DENY');
	assert.match(h['Strict-Transport-Security'], /max-age=\d{8}/);
	assert.equal(h['X-Content-Type-Options'], 'nosniff');
});

// ---------- 3: Gedächtnis für Ausfälle ----------
test('3: Die Runde merkt sich, in welchem Zug man sitzt', async () => {
	const id = await anlegen();
	await rechne(id);
	assert.deepEqual((await s.reiseLaden(id)).zustand.unterwegs, ['t1']);
});
test('3: Halt am Ausstieg entfällt laut Tafel, dann früher ausgestiegen: Der Zug gilt dort nicht als ausgefallen', async () => {
	const id = await anlegen();
	const r = await s.reiseLaden(id);
	await s.reiseAendern(id, {zustand: {...r.zustand, ausgefallen: {[`t1>${C.id}`]: {ab: false, an: true}}}});
	assert.equal((await rechne(id)).lage.plan[0].ausfall, true);
	const r2 = await s.reiseLaden(id);
	await s.reiseAendern(id, {daten: {...datenVon(r2), abschnitte: [{...r2.abschnitte[0], nach: M, planAn: T(60)}]}});
	assert.equal((await rechne(id)).lage.plan[0].ausfall, false);
});
test('3: Ein Ausfall bleibt bekannt, wenn die Tafel nicht mehr gefragt wird oder der Zuglauf fehlt', async () => {
	process.env.DB_CLIENT_ID = 'test'; process.env.DB_API_KEY = 'test';
	const vorher = globalThis.fetch;
	const eintrag = {transport: {category: 'RE', journeyNumber: 2}, timeSchedule: T(140), time: T(140), timeType: 'PREVIEW', cancelled: true};
	let laufWeg = false;
	globalThis.fetch = async (url, o) => {
		const u = String(url);
		if (u.endsWith('/departures')) return new Response(JSON.stringify({departures: JSON.parse(o.body).stopPlaceOrStation.dhids[0] === 'de:03:300' ? [eintrag] : []}));
		if (u.endsWith('/arrivals')) return new Response(JSON.stringify({arrivals: []}));
		if (laufWeg && u.includes('tripId=t2')) return new Response('', {status: 500});
		return vorher(url, o);
	};
	try {
		const id = await anlegen();
		// Die Halt-IDs der Fixtures sind keine echten DHIDs mit Land: hier passend machen.
		const r = await s.reiseLaden(id);
		const mitId = (h) => h.name === 'Cstadt' ? {...h, id: 'x_de:03:300'} : h;
		await s.reiseAendern(id, {daten: {...datenVon(r), abschnitte: r.abschnitte.map((a) => ({...a, von: mitId(a.von), nach: mitId(a.nach)}))}});
		assert.equal((await rechne(id, 130)).lage.plan[1].ausfall, true, 'laut Tafel');
		const spaet = await rechne(id, 180 + 120);
		assert.equal(spaet.lage.plan[1].ausfall, true, 'Tafel liegt zu weit zurück');
		assert.equal(spaet.lage.beendet, false);
		laufWeg = true;
		assert.equal((await rechne(id, 180 + 125)).lage.beendet, false, 'ohne Zuglauf');
	} finally {
		globalThis.fetch = vorher;
		delete process.env.DB_CLIENT_ID; delete process.env.DB_API_KEY;
	}
});

// ---------- Admin: live, Nutzung, Abrufe ----------
test('Admin: Live-Reisen mit Zug, Verspätung und letzter Runde, ohne beendete und künftige', async () => {
	const id = await anlegen(), zu = await anlegen(), bald = await anlegen();
	q.versp = 7;
	await rechne(id);
	await s.reiseAendern(zu, {status: 'beendet'});
	await s.reiseAendern(bald, {spalten: {start: A.name, ziel: E.name, abfahrt: T(300), ankunft: T(500)}});
	const live = await s.liveReisen();
	const r = live.find((x) => x.id === id);
	assert.ok(!live.some((x) => [zu, bald].includes(x.id)));
	assert.equal(r.person, 'anna');
	assert.equal(r.zug, 'ICE 1');
	assert.equal(r.zugVersp, 7);
	assert.equal(r.unterwegs, true);
	assert.ok(r.letzte && r.erwartet);
	await rechne(id, 130);
	const da = (await s.liveReisen()).find((x) => x.id === id);
	assert.deepEqual([da.unterwegs, da.angekommen, da.zug], [false, false, 'RE 2']);
});
test('Admin: zuletzt benutzt zählt das Öffnen der App', async () => {
	await s.zugangAnlegen('nina1', 'nina', 'app');
	await globalThis.__pglite.query(`update zugaenge set angelegt = now() - interval '9 days' where person = 'nina'`);
	const alter = async () => Date.now() - new Date((await s.personenUebersicht()).find((p) => p.person === 'nina').zuletzt);
	assert.ok(await alter() > 8 * 86400_000);
	await s.benutztMerken('nina');
	await s.benutztMerken('nina');
	assert.ok(await alter() < 60_000);
});
test('Admin: Abrufe je Tag, getrennt nach Suchen, Zugläufen und Tafeln der Bahn', async () => {
	await globalThis.__pglite.query('delete from zaehler');
	const id = await anlegen();
	abrufeNehmen();
	await rechne(id);
	const [heute] = await s.abrufeJeTag();
	assert.equal(heute.suchen, q.suchen);
	assert.equal(heute.laeufe, 2);
	assert.equal(heute.tafeln, 0);
	assert.equal(heute.tag, tagOrt(new Date()), 'der Tag beginnt um Mitternacht deutscher Zeit');
	await s.abrufeZaehlen({laeufe: 1, tafeln: 20});
	const [danach] = await s.abrufeJeTag();
	assert.deepEqual([danach.suchen, danach.laeufe, danach.tafeln], [q.suchen, 3, 20]);
	assert.equal(await s.suchenHeute(), q.suchen);
});
