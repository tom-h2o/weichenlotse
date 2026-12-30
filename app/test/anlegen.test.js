// Eine Reise anlegen, wenn die Fahrplanauskunft ausfällt oder das Tageskontingent der Suche aufgebraucht ist.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
delete process.env.ANTHROPIC_API_KEY;
import {test} from 'node:test';
import assert from 'node:assert/strict';
const s = await import('../lib/speicher.js');
const {anlegen} = await import('../lib/anlegen.js');
const {quelleFuer, live, fehlerText} = await import('../lib/woanders-quelle.js');
const {woandersFehler, woandersKontingent} = await import('../lib/deutung.js');

const TEXT = `Kiel Hbf → Mannheim Hbf
03.02.2027  

ICE 73
Nach Zürich HB
Ab 5:29 Kiel Hbf, Gleis 4
An 10:38 Mannheim Hbf, Gleis 5

Verbindung ansehen:
https://www.bahn.de/buchung/start?vbid=00000000`;
const netz = {kaputt: false, halte: true, suchen: 0};
globalThis.fetch = async (url) => {
	if (netz.kaputt) throw new Error('ECONNREFUSED');
	const u = new URL(String(url));
	if (u.pathname.endsWith('/geocode')) return new Response(JSON.stringify(netz.halte ? [{type: 'STOP', id: `x_${u.searchParams.get('text')}`, name: u.searchParams.get('text'), lat: 1, lon: 2}] : []));
	netz.suchen += 1;
	return new Response(JSON.stringify({itineraries: []}));
};

test('Fällt die Auskunft aus, steht das da, und nicht „Bahnhof nicht gefunden“', async () => {
	netz.kaputt = true;
	await assert.rejects(anlegen('anna', TEXT), /Fahrplanauskunft antwortet gerade nicht/);
	netz.kaputt = false;
	netz.halte = false;
	await assert.rejects(anlegen('anna', TEXT), /Bahnhof nicht gefunden/);
	netz.halte = true;
});

test('Tageskontingent aufgebraucht: Die Reise entsteht ohne Suche, „Ich bin woanders“ sucht nicht und sagt es', async () => {
	await s.suchenHeuteSetzen(0);
	await anlegen('anna', TEXT);
	assert.ok(netz.suchen > 0);
	netz.suchen = 0;
	await s.suchenHeuteSetzen(s.TAGESBUDGET);
	const reise = await s.reiseLaden(await anlegen('anna', TEXT));
	assert.ok(reise.abschnitte.length && reise.abschnitte.every((a) => a.tripId === null));
	const suche = () => live(() => quelleFuer(reise).verbindungen('x', Date.now()));
	assert.equal(await suche(), 'fehler');
	assert.equal(netz.suchen, 0);
	assert.equal(await fehlerText(), woandersKontingent);
	await s.suchenHeuteSetzen(s.TAGESBUDGET - 1);
	assert.deepEqual(await suche(), []);
	assert.equal(await s.suchenFrei(), 0);
	await s.suchenHeuteSetzen(0);
	assert.equal(await fehlerText(), woandersFehler);
});

test('Vorbelegung: Die geteilte Buchung gilt für alle ihre Züge, auch den Regionalzug am Ende', async () => {
	const zwei = TEXT.replace('Kiel Hbf → Mannheim Hbf', 'Kiel Hbf → Speyer Hbf').replace('\nVerbindung ansehen:', `
RE 4
Nach Karlsruhe Hbf
Ab 10:55 Mannheim Hbf, Gleis 7
An 11:20 Speyer Hbf, Gleis 2

Verbindung ansehen:`);
	const reise = await s.reiseLaden(await anlegen('anna', zwei));
	assert.deepEqual(reise.abschnitte.map((a) => [a.zug, a.fern, a.aufTicket]), [['ICE 73', true, true], ['RE 4', false, true]]);
	assert.equal(reise.ticket.ziel, null);
	assert.equal(reise.ticket.planAn, reise.abschnitte[1].planAn);
});
