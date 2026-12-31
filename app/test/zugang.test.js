// Zugang über die Pforte: Aktionen und Schnittstellen mit und ohne Zugang, fremder Origin, Testnutzer, Kurzbefehl, Zeitgeber.
// Den ganzen Ablauf im Browser prüft test/pforte/browser.mjs.
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
process.env.TAKT_GEHEIMNIS = 'takt-geheimnis';
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {kopf, anmelden, danachFertig} from './next-ersatz.js';
const s = await import('../lib/speicher.js');
const {nutzer, verlangtAdmin, kurzbefehlCode, bekannterName} = await import('../lib/zugang.js');
const aktionen = await import('../app/aktionen.js');
const {GET: halte} = await import('../app/api/halte/route.js');
const {GET: stand} = await import('../app/api/stand/route.js');
const {GET: me} = await import('../app/api/me/route.js');
const {POST: reise} = await import('../app/api/reise/route.js');
const {GET: takt} = await import('../app/api/takt/route.js');
const {ausfuehren} = await import('../lib/zugang-browser.js');
console.log = () => {};
console.error = () => {};
globalThis.fetch = async () => { throw new Error('kein Netz im Test'); };

const anfrage = (pfad, mehr) => new Request(`http://localhost:3000${pfad}`, mehr);
beforeEach(() => {
	for (const k of Object.keys(kopf)) delete kopf[k];
	delete process.env.DATABASE_URL;
	anmelden('anna');
});

test('Ohne Zugang tut keine Aktion etwas, und jede sagt es', async () => {
	anmelden(null);
	const namen = Object.keys(aktionen);
	assert.ok(namen.length > 20);
	for (const name of namen) assert.deepEqual(await aktionen[name]('x', 'y', new FormData()), {keinZugang: true}, name);
	// Gegenprobe mit Zugang
	anmelden('anna');
	assert.deepEqual(await aktionen.deutschlandticketAktion(true), undefined);
	assert.equal(await s.hatDeutschlandticket('anna'), true);
});

test('Fremder oder fehlender Origin: Aktionen tun nichts', async () => {
	for (const origin of ['https://andere.040labs.de', 'null', undefined]) {
		if (origin) kopf.origin = origin; else delete kopf.origin;
		assert.deepEqual(await aktionen.deutschlandticketAktion(false), {keinZugang: true}, origin);
	}
	assert.equal(await s.hatDeutschlandticket('anna'), true);
});

test('Hinter Vercel zählt die öffentliche Adresse', async () => {
	Object.assign(kopf, {host: 'intern:1234', 'x-forwarded-host': 'localhost', 'x-forwarded-proto': 'https', origin: 'https://localhost'});
	assert.equal((await aktionen.deutschlandticketAktion(true))?.keinZugang, undefined);
});

test('Seiten: ohne Zugang zur Anmeldung, Adminseiten nur mit der Rolle admin', async () => {
	assert.equal((await nutzer()).id, 'anna');
	await assert.rejects(verlangtAdmin(), {ziel: '404'});
	await assert.rejects(aktionen.codeLoeschenAktion('anna'), {ziel: '404'});
	anmelden('chef', 'admin');
	assert.equal(await verlangtAdmin(), 'chef');
	anmelden(null);
	await assert.rejects(nutzer(), {ziel: '/anmelden'});
	await danachFertig();
	assert.equal((await s.personenUebersicht()).find((p) => p.person === 'chef').name, 'Name chef');
});

test('bekannterName: der Name für den Gruß beim Laden, ohne Zugang keiner und keine Umleitung', async () => {
	assert.equal(await bekannterName(), 'Name anna');
	anmelden(null);
	assert.equal(await bekannterName(), null);
});

test('Schnittstellen: 401 ohne Zugang, /api/stand nur für Admins', async () => {
	assert.equal((await halte(anfrage('/api/halte?q=a'))).status, 200);
	assert.equal((await stand(anfrage('/api/stand'))).status, 403);
	anmelden('chef', 'admin');
	assert.equal((await stand(anfrage('/api/stand'))).status, 200);
	anmelden(null);
	for (const antwort of [await halte(anfrage('/api/halte?q=Ha')), await stand(anfrage('/api/stand')), await me(anfrage('/api/me'))]) {
		assert.equal(antwort.status, 401);
		assert.equal((await antwort.json()).error, 'no_token');
	}
});

test('Der Testnutzer kommt nie an eine echte Datenbank', async () => {
	process.env.DATABASE_URL = 'postgres://echt';
	assert.deepEqual(await aktionen.deutschlandticketAktion(false), {keinZugang: true});
	await assert.rejects(nutzer(), {ziel: '/anmelden'});
	assert.equal((await halte(anfrage('/api/halte?q=Ha'))).status, 500);
	const antwort = await me(anfrage('/api/me'));
	assert.deepEqual([antwort.status, await antwort.json()], [500, {error: 'misconfigured', pforteUrl: null}]);
});

test('Kurzbefehl: nur mit gültigem Code, ein neuer ersetzt den alten, der Admin kann ihn löschen', async () => {
	const status = async (code) => {
		if (code) kopf.authorization = `Bearer ${code}`; else delete kopf.authorization;
		return (await reise(anfrage('/api/reise', {method: 'POST', body: 'unlesbar'}))).status;
	};
	assert.equal(await status(null), 401, 'das Cookie reicht hier nicht');
	assert.equal(await status('falscher-code-1234567'), 401);
	const alt = await kurzbefehlCode('anna');
	assert.equal(await status(alt), 422, 'Zugang ja, Text unlesbar');
	const neu = await kurzbefehlCode('anna');
	assert.deepEqual([await status(alt), await status(neu)], [401, 422]);
	anmelden('chef', 'admin');
	await aktionen.codeLoeschenAktion('anna');
	assert.equal(await status(neu), 401);
});

test('Takt: nur der Zeitgeber', async () => {
	anmelden('chef', 'admin');
	assert.equal((await takt()).status, 401);
	kopf['x-vercel-protection-bypass'] = 'falsch';
	assert.equal((await takt()).status, 401);
	kopf['x-vercel-protection-bypass'] = 'takt-geheimnis';
	assert.equal((await takt()).status, 200);
	await danachFertig();
});

test('Browser: erneuert nach keinZugang und wiederholt genau einmal', async () => {
	const netz = (meDanach, token) => {
		const rufe = []; let erneuert = false;
		globalThis.fetch = async (adresse) => {
			rufe.push(adresse);
			if (adresse === '/api/me') {
				const status = erneuert ? meDanach : 401;
				return Response.json({pforteUrl: 'https://login.040labs.de'}, {status});
			}
			if (token instanceof Error) throw token;
			erneuert = token === 204;
			return new Response(null, {status: token});
		};
		return rufe;
	};
	const aktion = (nein) => { const f = async (w) => { f.rufe += 1; return f.rufe <= nein ? {keinZugang: true} : w; }; f.rufe = 0; return f; };

	const gut = aktion(1);
	netz(200, 204);
	assert.equal(await ausfuehren(gut, 'wert'), 'wert');
	assert.equal(gut.rufe, 2);

	for (const [me, token, grund] of [[401, 401, 'abgemeldet'], [401, 503, 'unklar'], [401, new TypeError('Netz'), 'unklar'], [403, 204, 'gesperrt']]) {
		const a = aktion(9);
		netz(me, token);
		await assert.rejects(ausfuehren(a), {grund});
		assert.equal(a.rufe, 1, 'nicht wiederholt');
	}
	const immer = aktion(9);
	netz(200, 204);
	await assert.rejects(ausfuehren(immer), {grund: 'unklar'});
	assert.equal(immer.rufe, 2);
});

test('Aktionen laufen im Browser nur über Formular oder ausfuehren', () => {
	const quelle = readFileSync(new URL('../app/aktionen.js', import.meta.url), 'utf8');
	assert.doesNotMatch(quelle, /export (async )?function/, 'jede Aktion steckt in mitZugang');
	assert.equal(quelle.match(/^export /gm).length, quelle.match(/^export const \w+ = mitZugang\(/gm).length);
});
