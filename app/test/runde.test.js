// Eine ganze Runde mit nachgestellten Quellen: Transitous und die Tafeln der Bahn, Datenbank im Arbeitsspeicher.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
process.env.DB_CLIENT_ID = 'test';
process.env.DB_API_KEY = 'test';
const {test} = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const s = await import('../lib/speicher.js');
const {runde} = await import('../lib/runde.js');
console.log = () => {};

const HAMBURG = {id: 'de-DELFI_de:02000:10950', name: 'Hamburg Hbf'};
const KOELN = {id: 'de-DELFI_de:05315:11201', name: 'Köln Hbf'};
const BONN = {id: 'de-DELFI_de:05314:61101', name: 'Bonn Hbf'};
const plus = (iso, min) => new Date(Date.parse(iso) + min * 60000).toISOString();
const antwort = (daten) => new Response(JSON.stringify(daten), {status: 200});

// tafeln: {DHID: [{nummer, plan, zeit}]}. Wie bei der Bahn: Einträge der 30 Minuten ab timeStart, nach tatsächlicher Zeit.
function quellen(tafeln) {
	globalThis.fetch = async (url, optionen) => {
		if (String(url).includes('/v5/trip')) {
			const halt = (h, an, ab) => ({stopId: h.id, name: h.name, scheduledArrival: an, arrival: an, scheduledDeparture: ab, departure: ab});
			return antwort({legs: [{tripId: 't921', displayName: 'ICE 921', mode: 'HIGHSPEED_RAIL', realTime: true,
				from: halt(HAMBURG, null, '2026-12-21T21:46:00Z'), intermediateStops: [halt(KOELN, '2026-12-22T02:02:00Z', '2026-12-22T02:49:00Z')],
				to: halt(BONN, '2026-12-22T03:11:00Z', null)}]});
		}
		if (String(url).includes('/v5/plan')) return antwort({itineraries: []});
		const art = String(url).split('/').at(-1);
		const {stopPlaceOrStation, timeWindow} = JSON.parse(optionen.body);
		const start = Date.parse(timeWindow.timeStart);
		const liste = (tafeln[`${art} ${stopPlaceOrStation.dhids[0]}`] ?? []).filter((e) => Date.parse(e.zeit) >= start && Date.parse(e.zeit) < start + 30 * 60000);
		return antwort({[art]: liste.map((e) => ({transport: {category: 'ICE', journeyNumber: e.nummer}, timeSchedule: e.plan, time: e.zeit, timeType: 'PREVIEW'}))});
	};
}
// Andere Züge alle 10 Minuten: Eine leere Tafel hieße für die Runde, dass dort nichts los ist.
const andere = (ab) => Array.from({length: 30}, (_, k) => ({nummer: 1000 + k, plan: plus(ab, k * 10 - 60), zeit: plus(ab, k * 10 - 60)}));
const PLAN_AB = '2026-12-21T21:46:00Z', PLAN_AN = '2026-12-22T03:11:00Z';
const ice = (plan, min) => ({nummer: 921, plan, zeit: plus(plan, min)});
const abfahrt = (min) => ({'departures de:02000:10950': [ice(PLAN_AB, min), ...andere(PLAN_AB)]});
const ankunft = (min) => ({'arrivals de:05314:61101': [...(min == null ? [] : [ice(PLAN_AN, min)]), ...andere(PLAN_AN)]});

async function rechne(tafeln) {
	quellen(tafeln);
	const abschnitt = {zug: 'ICE 921', fern: true, aufTicket: true, tripId: 't921', von: HAMBURG, nach: BONN, planAb: '2026-12-21T21:46:00Z', planAn: '2026-12-22T03:11:00Z'};
	const id = await s.reiseAnlegen({person: 'anna', gelesenVon: 'parser', rohText: '', start: HAMBURG.name, ziel: BONN.name, abfahrt: abschnitt.planAb, ankunft: abschnitt.planAn,
		daten: {abschnitte: [abschnitt], startHalt: HAMBURG, zielHalt: BONN, ticket: {art: 'sparpreis', ziel: null, planAn: abschnitt.planAn}, planUrsprung: [abschnitt]}});
	return (await runde(await s.reiseLaden(id), {jetzt: Date.parse('2026-12-21T21:51:00Z')})).lage;
}

// ICE 921, 21.12.2026: Hamburg +20, in Köln lange Standzeit, Bonn wieder pünktlich.
test('Zug holt die Verspätung auf: Der Ausstieg wird auf der Tafel gefunden und gilt nicht als fehlend', async () => {
	const lage = await rechne({...abfahrt(20), ...ankunft(0)});
	assert.equal(lage.plan[0].haltFehlt, false);
	assert.equal(lage.plan[0].quelleAn, 'db');
	assert.equal(lage.ankunft.abweichungMin, 0);
	assert.equal(lage.ticket.zustand, 'gilt');
});

test('Zug holt eine große Verspätung ganz oder teilweise auf: auch dann gefunden', async () => {
	for (const an of [0, 25, 45, 70]) {
		const lage = await rechne({...abfahrt(75), ...ankunft(an)});
		assert.equal(lage.plan[0].haltFehlt, false, `+${an}`);
		assert.equal(lage.ankunft.abweichungMin, an);
	}
});

test('Verspätung bleibt oder wächst: weiter gefunden', async () => {
	for (const an of [20, 60, 100]) {
		const lage = await rechne({...abfahrt(20), ...ankunft(an)});
		assert.equal(lage.ankunft.abweichungMin, an);
	}
});

test('Zug steht wirklich nicht auf der Tafel: Halt fehlt', async () => {
	const lage = await rechne({...abfahrt(20), ...ankunft(null)});
	assert.equal(lage.plan[0].haltFehlt, true);
});

test('Nachts steht nach dem aufgeholten Zug nichts mehr auf der Tafel: trotzdem gefunden', async () => {
	const lage = await rechne({...abfahrt(20), 'arrivals de:05314:61101': [ice(PLAN_AN, 0)]});
	assert.equal(lage.plan[0].quelleAn, 'db');
});
