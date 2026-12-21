// Wer für wen einen Einladungslink erzeugen darf. Läuft gegen eine Datenbank im Arbeitsspeicher (PGlite).
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
process.env.ADMIN = 'Thomas';
process.env.ZUGANGSCODES = 'Fritz:0123456789abcdef0123';
process.env.PRUEFCODE = 'pruefcode-0123456789';
const {test} = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const {createHash} = await import('node:crypto');
const s = await import('../lib/speicher.js');
const {einladen} = await import('../lib/einladung.js');

const h = (token) => createHash('sha256').update(token).digest('hex');
await s.zugangAnlegen('h-charlotte', 'charlotte', 'app');
await s.zugangAnlegen('h-bob', 'bob', 'app');

test('Neuer Name: jede Person darf einladen, der Link lässt sich einlösen', async () => {
	const token = await einladen('bob', 'peter');
	assert.equal(await s.einladungEinloesen(h(token)), 'peter');
});

test('Eingelöst heißt vergeben, auch ohne Reise oder Zugang', async () => {
	assert.equal(await einladen('bob', 'peter'), null);
});

test('Name einer anderen Person: kein Link', async () => {
	assert.equal(await einladen('bob', 'charlotte'), null);
	assert.deepEqual(await s.offeneEinladungen(), []);
});

test('Name eines Admins ist geschützt, auch bevor es das Konto gibt', async () => {
	assert.equal(await einladen('bob', 'thomas'), null);
});

test('Namen mit fest eingetragenem Code sind geschützt, Groß/Klein egal', async () => {
	assert.equal(await einladen('bob', 'fritz'), null);
	assert.equal(await einladen('bob', 'pruefer'), null);
});

test('Für sich selbst: Link für ein weiteres Gerät', async () => {
	assert.ok(await einladen('charlotte', 'charlotte'));
	assert.ok(await einladen('Fritz', 'fritz'));
});

test('Admin darf auch für vorhandene Personen', async () => {
	assert.ok(await einladen('thomas', 'charlotte'));
});

test('Offene Einladung einer anderen Person: der Name ist vergeben', async () => {
	const token = await einladen('charlotte', 'emma');
	assert.equal(await einladen('bob', 'emma'), null);
	assert.equal(await s.einladungOffen(h(token)), 'emma');
});

test('Ein neuer Link ersetzt den offenen alten', async () => {
	const alt = await einladen('bob', 'nina');
	const neu = await einladen('bob', 'nina');
	assert.equal(await s.einladungOffen(h(alt)), null);
	assert.equal(await s.einladungOffen(h(neu)), 'nina');
});
