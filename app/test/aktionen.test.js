// Die Aktionen der Bildschirme und der Takt, mit nachgestelltem Next und nachgestellter Fahrplanauskunft.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
delete process.env.DB_CLIENT_ID;
process.env.ZUGANGSCODES = 'anna:anna-code-fuer-tests-123';
process.env.PRUEFCODE = '';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import {EventEmitter} from 'node:events';
import {kopf, danachFertig} from './next-ersatz.js';
const s = await import('../lib/speicher.js');
const {ticketAktion, neuBerechnenAktion, pushAnmeldenAktion} = await import('../app/aktionen.js');
const {GET: takt} = await import('../app/api/takt/route.js');
kopf.authorization = 'Bearer anna-code-fuer-tests-123';
console.log = () => {};

const T = (min) => new Date(Date.now() + min * 60000).toISOString();
const H = (k) => ({id: `x_de:01:${k}`, name: `Bahnhof ${k}`});
const netz = {suchen: 0, laufend: 0, meiste: 0, langsam: 0, faelltAus: false};
globalThis.fetch = async (url) => {
	const u = new URL(String(url));
	const j = (d) => new Response(JSON.stringify(d), {status: 200});
	if (!u.pathname.endsWith('/v5/trip')) { netz.suchen += 1; return j({itineraries: []}); }
	netz.laufend += 1; netz.meiste = Math.max(netz.meiste, netz.laufend);
	await new Promise((ja) => setTimeout(ja, netz.langsam));
	netz.laufend -= 1;
	const halt = (k, min) => ({stopId: H(k).id, name: H(k).name, scheduledArrival: T(min), arrival: T(min), scheduledDeparture: T(min), departure: T(min)});
	return j({legs: [{tripId: u.searchParams.get('tripId'), displayName: 'ICE 1', mode: 'HIGHSPEED_RAIL', realTime: true, cancelled: netz.faelltAus, from: halt('A', -30), intermediateStops: [halt('B', 20)], to: halt('E', 60)}]});
};
async function anlegen(status) {
	const abschnitte = [{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('E'), planAb: T(-30), planAn: T(60)}];
	const id = await s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: 'A', ziel: 'E', abfahrt: T(-30), ankunft: T(60),
		daten: {abschnitte, startHalt: H('A'), zielHalt: H('E'), ticket: {art: 'sparpreis', ziel: null, planAn: T(60)}, planUrsprung: abschnitte}});
	if (status) await s.reiseAendern(id, {status});
	return id;
}
const formular = () => { const f = new FormData(); f.append('zug', '0'); f.append('art', 'flexpreis'); return f; };

test('Ticket speichern: Ein Entwurf wird beobachtet, eine beendete Reise bleibt beendet', async () => {
	for (const [vorher, nachher] of [[null, 'bereit'], ['bereit', 'bereit'], ['beendet', 'beendet']]) {
		const id = await anlegen(vorher);
		await assert.rejects(ticketAktion(id, formular()), {ziel: `/reise/${id}`});
		const reise = await s.reiseLaden(id);
		assert.deepEqual([reise.status, reise.ticket.art], [nachher, 'flexpreis']);
	}
});

test('Neu berechnen: Von fünf Aufrufen zugleich rechnet einer, die anderen warten', async () => {
	const id = await anlegen('bereit');
	netz.suchen = 0;
	await neuBerechnenAktion(id);
	const je = netz.suchen;
	assert.ok(je > 0);

	const zweite = await anlegen('bereit');
	netz.suchen = 0;
	const r = await Promise.all(Array.from({length: 5}, () => neuBerechnenAktion(zweite)));
	assert.equal(r.filter((x) => x.ok).length, 1);
	assert.ok(r.filter((x) => !x.ok).every((x) => x.warten > 0 && x.warten <= 60));
	assert.equal(netz.suchen, je);
	// Die Sperre überlebt die Runde und jede Runde, die davor begann.
	assert.ok((await neuBerechnenAktion(zweite)).warten > 0);
	await s.reiseAendern(zweite, {zustand: {runde: 1}});
	assert.ok((await neuBerechnenAktion(zweite)).warten > 0);
	await globalThis.__pglite.query(`update reisen set zustand = zustand || jsonb_build_object('vonHand', now() - interval '61 seconds') where id = $1`, [zweite]);
	assert.deepEqual(await neuBerechnenAktion(zweite), {ok: true});
});

test('Push anmelden: nur Adressen der Push-Dienste', async () => {
	const abo = (endpoint) => pushAnmeldenAktion({endpoint, keys: {p256dh: 'p', auth: 'a'}});
	for (const gut of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) {
		assert.deepEqual(await abo(gut), {ok: true}, gut);
	}
	for (const schlecht of ['https://127.0.0.1/x', 'https://169.254.169.254/latest', 'https://beispiel.de/x', 'https://fcm.googleapis.com.beispiel.de/x', 'https://boesegoogleapis.com/x',
		'https://fcm.googleapis.com:8443/x', 'https://a:b@fcm.googleapis.com/x', 'http://fcm.googleapis.com/x', 'kein link', '']) {
		assert.deepEqual(await abo(schlecht), {ok: false}, schlecht);
	}
	for (const a of await s.abosVon('anna')) await s.aboLoeschen(a.endpoint, 'anna');
});

test('Takt: mehrere Reisen nebeneinander, höchstens drei, und alle kommen dran', async () => {
	await globalThis.__pglite.query(`delete from reisen`);
	const ids = [];
	for (let k = 0; k < 7; k++) ids.push(await anlegen('bereit'));
	Object.assign(netz, {meiste: 0, langsam: 30});
	assert.equal((await takt()).status, 202);
	await danachFertig();
	netz.langsam = 0;
	assert.equal(netz.meiste, 3);
	for (const id of ids) assert.equal((await s.letzteLagen(id)).length, 1);
});

// Der Push-Dienst antwortet mit diesem Status; gezählt wird jede Nachricht.
const dienst = {status: 201, anfragen: 0};
https.request = (optionen, fertig) => {
	const anfrage = new EventEmitter();
	return Object.assign(anfrage, {setTimeout: () => anfrage, write: () => true, destroy: () => {}, end: () => {
		dienst.anfragen += 1;
		const antwort = Object.assign(new EventEmitter(), {statusCode: dienst.status, headers: {}, setEncoding: () => {}});
		queueMicrotask(() => { fertig?.(antwort); anfrage.emit('response', antwort); antwort.emit('end'); });
	}});
};
const {runde} = await import('../lib/runde.js');
const meldungen = async (id) => (await s.protokollVon(id)).filter((p) => p.art === 'gemeldet').map((p) => p.daten.geraete);

test('Push: Was auf keinem Gerät ankam, geht in der nächsten Runde noch einmal hinaus', async () => {
	await s.aboAnlegen('anna', {endpoint: 'https://fcm.googleapis.com/fcm/send/anna', auth: 'tBHItJI5svbpez7KI4CCXg',
		p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM'});
	netz.faelltAus = true;
	const jetzt = Date.now();
	const rechne = async (id, min) => runde(await s.reiseLaden(id), {jetzt: jetzt + min * 60000});
	const id = await anlegen('bereit');
	dienst.status = 500;
	await rechne(id, 0);
	const je = dienst.anfragen;
	assert.ok(je > 0);
	assert.deepEqual(await meldungen(id), [], 'noch kein Vermerk');
	dienst.status = 201;
	await rechne(id, 5);
	assert.equal(dienst.anfragen, 2 * je);
	assert.deepEqual(await meldungen(id), Array(je).fill(1));
	await rechne(id, 10);
	assert.equal(dienst.anfragen, 2 * je, 'angekommen: keine Wiederholung');

	// Bleibt der Dienst weg, endet das Wiederholen nach einer halben Stunde, und der Rückblick sagt es.
	const zweite = await anlegen('bereit');
	dienst.status = 500;
	for (let min = 0; min <= 40; min += 10) await rechne(zweite, min);
	assert.deepEqual(await meldungen(zweite), Array(je).fill(0));
	assert.equal(dienst.anfragen, 2 * je + 4 * je);
	netz.faelltAus = false;
});
