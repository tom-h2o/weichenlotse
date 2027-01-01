// Das Öffnen der App („/“): Umleitung in die laufende Reise oder zur Übersicht, mit Datenbank und Merker vom Gerät.
import {test} from 'node:test';
import assert from 'node:assert/strict';
process.env.PGLITE = 'speicher';
import {kopf, anmelden} from './next-ersatz.js';
const s = await import('../lib/speicher.js');
const {GET} = await import('../app/route.js');
const {ZULETZT} = await import('../lib/zuletzt.js');
const {zustand} = await import('./zustaende.js');

const MIN = 60000;
const wohin = async () => { try { await GET(); } catch (e) { return e.ziel; } return null; };
async function anlegen(person, inMinuten) {
	const {reise: {start, ziel, abschnitte}} = zustand('sicher');
	const iso = (min) => new Date(Date.now() + min * MIN).toISOString();
	const id = await s.reiseAnlegen({person, gelesenVon: 'test', rohText: '', start, ziel, abfahrt: iso(inMinuten), ankunft: iso(inMinuten + 180), daten: {abschnitte}});
	await s.reiseAendern(id, {status: 'bereit'});
	return id;
}

test('„/“ führt in die laufende Reise, bei mehreren in die zuletzt geöffnete, sonst zur Übersicht', async () => {
	anmelden('anna');
	assert.equal(await wohin(), '/reisen', 'ohne Reise');
	await anlegen('anna', 600);
	assert.equal(await wohin(), '/reisen', 'nur eine geplante');
	const a = await anlegen('anna', -10);
	assert.equal(await wohin(), `/reise/${a}`);
	const b = await anlegen('anna', 30);
	assert.equal(await wohin(), '/reisen', 'zwei laufende, keine zuletzt geöffnet');
	kopf.cookie = `${ZULETZT}=${b}`;
	assert.equal(await wohin(), `/reise/${b}`);
	// Der Merker gehört dem Gerät: Wer sich dort anders anmeldet, kommt nicht in fremde Reisen.
	anmelden('bea');
	assert.equal(await wohin(), '/reisen');
	anmelden(null);
	assert.equal(await wohin(), '/anmelden');
});
