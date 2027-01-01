// Der Login im echten Browser, gegen eine Ersatz-Pforte (mock-pforte.mjs) und eine Datenbank im Arbeitsspeicher.
// Braucht Playwright mit Chromium, das kein Paket der App ist. Vorher mit derselben Adresse der Pforte bauen (CSP):
//   PFORTE_URL=http://localhost:3998 npm run build && node test/pforte/browser.mjs
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const {chromium} = createRequire(import.meta.url)('playwright');
const APP = 'http://localhost:3100', PFORTE = 'http://localhost:3998';
const ordner = fileURLToPath(new URL('../..', import.meta.url));
const kinder = [];
const starten = (args, env) => {
	const {PFORTE_TEST_USER, DATABASE_URL, VERCEL, VERCEL_ENV, ...sauber} = process.env;
	const k = spawn(process.execPath, args, {cwd: ordner, env: {...sauber, ...env}, stdio: ['ignore', 'pipe', 'pipe']});
	k.stderr.on('data', (d) => process.env.LAUT && process.stderr.write(d));
	k.stdout.on('data', (d) => process.env.LAUT && process.stderr.write(d));
	kinder.push(k);
};
const bereit = async (adresse) => { for (let i = 0; i < 100; i++) { try { await fetch(adresse); return; } catch { await new Promise((ja) => setTimeout(ja, 100)); } } throw new Error(`${adresse} antwortet nicht`); };
const NEXT = 'node_modules/next/dist/bin/next';

starten(['test/pforte/mock-pforte.mjs'], {MOCK_PFORTE_APP: APP, MOCK_PFORTE_SLUG: 'weichenlotse'});
starten([NEXT, 'start', '-p', '3100'], {PFORTE_URL: PFORTE, PGLITE: 'speicher', TAKT_GEHEIMNIS: 'takt-geheimnis'});
starten([NEXT, 'start', '-p', '3101'], {PFORTE_TEST_USER: '{"id":"x","name":"X","role":"admin"}', DATABASE_URL: 'postgres://a:b@localhost:1/x'});

const modus = (frage = '') => fetch(`${PFORTE}/mode?${frage}`);
let gut = 0, schlecht = 0;
const pruefe = async (name, fn) => {
	await modus();
	try { await fn(); gut += 1; console.log(`ok    ${name}`); } catch (e) { schlecht += 1; console.log(`FEHLT ${name}\n      ${String(e.message).split('\n').slice(0, 6).map((z) => z.slice(0, 200)).join('\n      ')}`); }
};

const REISE = 'Hamburg Hbf → Stuttgart Hbf\n01.02.2027\n\nICE 123\nNach Stuttgart Hbf\nAb 9:28 Hamburg Hbf, Gleis 14\nAn 14:38 Stuttgart Hbf, Gleis 5';
const REGIO = 'Stuttgart Hbf → Ulm Hbf\n01.02.2027\n\nRE 5\nNach Ulm Hbf\nAb 9:02 Stuttgart Hbf, Gleis 3\nAn 10:02 Ulm Hbf, Gleis 2';
let browser;
try {
	await Promise.all([bereit(APP), bereit(PFORTE), bereit('http://localhost:3101')]);
	browser = await chromium.launch();
	const kontext = await browser.newContext({locale: 'de-DE'});
	kontext.setDefaultTimeout(5000);
	const seite = await kontext.newPage();
	const fehler = [];
	seite.on('console', (m) => { if (/Content Security Policy|hydrat/i.test(m.text())) fehler.push(m.text()); });
	seite.on('pageerror', (e) => fehler.push(String(e)));
	const ablaufen = () => kontext.clearCookies({name: '040labs_token'});
	const beenden = () => kontext.clearCookies();
	const anmelden = async (ziel = `${APP}/zugang`) => { await seite.goto(`${PFORTE}/login?return=${encodeURIComponent(ziel)}`); };
	// Nach dem Login ist auch der Merker von pforte-auth weg, sonst führte das nächste Mal nicht gleich zur Pforte.
	const angekommen = () => seite.waitForFunction(() => !sessionStorage.getItem('pforte-auth:redirected'));
	const text = seite.locator('textarea[name=text]');

	const PFADE = ['/', '/reisen', '/neu', '/zugang', '/admin', '/status', '/kurzbefehl', '/so-gehts', '/reise/abc', '/reise/abc/ticket', '/reise/abc/anhaengen', '/reise/abc/woanders', '/reise/abc/rueckblick', '/reise/abc/halt/0/0', '/api/halte?q=Ha', '/api/stand', '/gibt-es-nicht'];
	const GEHEIM = /Neue Reise|Einstellungen|Angemeldet als|Verwaltung|suchenHeute/;
	const holen = (pfad, kopf = {}) => fetch(APP + pfad, {headers: kopf, redirect: 'manual'});
	await pruefe('Server gibt ohne Zugang nichts heraus, auch nicht als RSC oder mit next-action', async () => {
		for (const pfad of PFADE) {
			assert.equal((await holen(pfad)).status, 401, pfad);
			for (const [kopf, mehr] of [[{RSC: '1'}], [{accept: 'text/html'}], [{accept: 'text/html', RSC: '1'}], [{'next-action': 'x'.repeat(42), origin: APP}, {method: 'POST', body: '[]'}]]) {
				const a = await fetch(APP + pfad, {headers: kopf, redirect: 'manual', ...mehr});
				assert.doesNotMatch(await a.text(), GEHEIM, `${pfad} ${JSON.stringify(kopf)}`);
			}
		}
		for (const pfad of ['/api/takt', '/api/reise']) assert.equal((await fetch(APP + pfad, {method: 'POST', body: REISE})).status, 401, pfad);
		assert.equal((await fetch(`${APP}/api/takt`, {headers: {'x-vercel-protection-bypass': 'takt-geheimnis'}})).status, 200);
	});
	await pruefe('Dateien ohne Daten gehen ohne Zugang', async () => {
		for (const pfad of ['/sw.js', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/apple-icon.png']) assert.equal((await holen(pfad)).status, 200, pfad);
	});
	await pruefe('Alte Adresse leitet um, Schnittstellen nicht', async () => {
		const {request} = await import('node:http');
		const alt = (pfad) => new Promise((ja, nein) => request({port: 3100, path: pfad, headers: {host: 'weichenlotse.vercel.app'}}, (r) => { r.resume(); ja([r.statusCode, r.headers.location]); }).on('error', nein).end());
		assert.deepEqual(await alt('/'), [307, 'https://weichenlotse.040labs.de/']);
		assert.deepEqual(await alt('/reise/abc/ticket?x=1'), [307, 'https://weichenlotse.040labs.de/reise/abc/ticket?x=1']);
		assert.deepEqual(await alt('/api/takt'), [401, undefined]);
		assert.deepEqual(await alt('/api/reise'), [405, undefined]);
	});
	await pruefe('Testnutzer mit echter Datenbank: abgelehnt', async () => {
		assert.equal((await fetch('http://localhost:3101/api/me')).status, 500);
		assert.equal((await fetch('http://localhost:3101/')).status, 500);
	});

	await pruefe('Ohne Anmeldung zur Pforte und zurück zur selben Adresse samt Parametern', async () => {
		await seite.goto(`${APP}/neu?text=${encodeURIComponent(REISE)}&x=1`);
		await seite.getByRole('link', {name: 'Anmelden'}).click();
		await text.waitFor();
		assert.equal(new URL(seite.url()).searchParams.get('x'), '1');
		assert.equal(await text.inputValue(), REISE);
	});
	await pruefe('Eine sehr lange Adresse übersteht den Login', async () => {
		await angekommen();
		await beenden();
		const lang = `${REISE}\n${'Größe → '.repeat(200)}`.trim();
		await seite.goto(`${APP}/neu?text=${encodeURIComponent(lang)}`);
		await seite.waitForURL(`${PFORTE}/**`);
		assert.ok(new URL(seite.url()).searchParams.get('return').length < 2048);
		await seite.getByRole('link', {name: 'Anmelden'}).click();
		await text.waitFor();
		assert.equal((await text.inputValue()).trim(), lang);
	});
	await pruefe('Neue Person sieht zuerst die Erklärung', async () => {
		await anmelden(`${APP}/neu`);
		await seite.goto(APP);
		await seite.waitForURL(/so-gehts/);
	});
	await pruefe('Gegenprobe mit Zugang: Seiten und Schnittstellen antworten', async () => {
		for (const pfad of ['/zugang', '/admin', '/neu']) {
			for (const headers of [{accept: 'text/html'}, {RSC: '1'}]) assert.match(await (await kontext.request.get(APP + pfad, {headers})).text(), GEHEIM, pfad);
		}
		assert.equal((await kontext.request.get(`${APP}/api/stand`)).status(), 200);
		await seite.goto(`${APP}/zugang`);
		await seite.getByText('Angemeldet als').waitFor();
		assert.match(await seite.locator('main').innerText(), /Angemeldet als Test/);
	});
	await pruefe('Zugang abgelaufen: Öffnen, Seitenwechsel und Speichern ohne sichtbaren Login', async () => {
		await ablaufen();
		await seite.goto(`${APP}/zugang`);
		await seite.getByRole('switch').waitFor();
		await ablaufen();
		await seite.getByRole('link', {name: 'Neue Reise'}).click();
		await text.waitFor();
		await text.fill(REISE);
		await ablaufen();
		await seite.getByRole('button', {name: 'Reise anlegen'}).click();
		await seite.waitForURL(/\/reise\/.+\/ticket/, {timeout: 20000});
	});
	let reise;
	await pruefe('Formular mit Auswahl: Ticketart kommt an', async () => {
		reise = seite.url();
		await seite.getByRole('radio', {name: /Flexpreis/}).check();
		await ablaufen();
		await seite.getByRole('button', {name: 'Speichern und beobachten'}).click();
		await seite.waitForURL(reise.replace('/ticket', ''));
		await seite.goto(reise);
		assert.equal(await seite.getByRole('radio', {name: /Flexpreis/}).isChecked(), true);
	});
	await pruefe('Ticketart „Nur Nahverkehr“: mit ICE gesperrt und begründet', async () => {
		assert.equal(await seite.getByRole('radio', {name: /Nur Nahverkehr/}).isDisabled(), true);
		await seite.getByText('ICE 123 ist ein Fernzug').waitFor();
		assert.equal(await seite.getByText('Welche Züge stehen auf dem Ticket?').isVisible(), true);
	});
	await pruefe('Ticketart „Nur Nahverkehr“: mit Deutschland-Ticket vorgeschlagen, ohne Zugauswahl, bleibt gespeichert', async () => {
		await seite.goto(`${APP}/zugang`);
		const schalter = seite.getByRole('switch', {name: /Deutschland-Ticket/});
		await schalter.click();
		await seite.waitForFunction(() => document.querySelector('[role=switch][aria-checked=true][aria-busy=false]'));
		await seite.goto(`${APP}/neu`);
		await text.fill(REGIO);
		await seite.getByRole('button', {name: 'Reise anlegen'}).click();
		await seite.waitForURL(/\/reise\/.+\/ticket/, {timeout: 20000});
		const adresse = seite.url(), zuege = seite.getByText('Welche Züge stehen auf dem Ticket?'), nah = seite.getByRole('radio', {name: /Nur Nahverkehr/});
		assert.equal(await nah.isChecked(), true);
		assert.equal(await zuege.isVisible(), false);
		await seite.getByRole('radio', {name: /Sparpreis/}).check();
		assert.equal(await zuege.isVisible(), true);
		await nah.check();
		await seite.getByRole('button', {name: 'Speichern und beobachten'}).click();
		await seite.waitForURL(adresse.replace('/ticket', ''));
		await seite.goto(adresse);
		assert.equal(await nah.isChecked(), true);
		await seite.goto(`${adresse.replace('/ticket', '')}/anhaengen?seite=danach`);
		await seite.getByText('Gesucht wird nur Nahverkehr').waitFor();
		assert.equal(await seite.locator('input[name=nah]').count(), 0);
	});
	await pruefe('Bahnhofssuche: abgelaufener Zugang wird erneuert, beendete Sitzung gemeldet', async () => {
		await seite.goto(`${reise.replace('/ticket', '')}/anhaengen?seite=danach`);
		const feld = seite.locator('.haltfeld input').first();
		await ablaufen();
		const antworten = [];
		seite.on('response', (r) => { if (r.url().includes('/api/halte')) antworten.push(r.status()); });
		await feld.fill('Ulm');
		await seite.waitForResponse((r) => r.url().includes('/api/halte') && r.status() === 200);
		assert.deepEqual(antworten, [401, 200]);
		await beenden();
		await feld.fill('Ulm Hbf');
		await seite.getByText('Keine Vorschläge: Du bist nicht mehr angemeldet').waitFor();
	});
	await pruefe('Sitzung zu Ende beim Speichern: Hinweis, Eingabe bleibt, neu anmelden führt zurück', async () => {
		await anmelden(`${APP}/neu`);
		await text.fill('Mein langer Text');
		await beenden();
		await seite.getByRole('button', {name: 'Reise anlegen'}).click();
		await seite.getByText('Du bist nicht mehr angemeldet').waitFor();
		assert.equal(await text.inputValue(), 'Mein langer Text');
		await seite.getByRole('button', {name: 'Anmelden'}).click();
		await seite.waitForURL(`${PFORTE}/**`);
		await seite.getByRole('link', {name: 'Anmelden'}).click();
		await seite.waitForURL(`${APP}/neu`);
	});
	await pruefe('Pforte aus beim Speichern: nicht „abgemeldet“, Eingabe bleibt, später klappt es', async () => {
		await text.fill(REISE);
		await ablaufen();
		await modus('down=1');
		await seite.getByRole('button', {name: 'Reise anlegen'}).click();
		await seite.getByText('gerade nicht prüfen').waitFor();
		assert.equal(await seite.getByText('nicht mehr angemeldet').count(), 0);
		assert.equal(await text.inputValue(), REISE);
		await modus();
		await seite.getByRole('button', {name: 'Reise anlegen'}).click();
		await seite.waitForURL(/\/reise\/.+\/ticket/, {timeout: 20000});
	});
	await pruefe('Netz weg beim Speichern: Seite und Eingabe bleiben', async () => {
		await seite.goto(`${APP}/neu`);
		await text.fill('Text ohne Netz');
		await kontext.setOffline(true);
		await seite.getByRole('button', {name: 'Reise anlegen'}).click();
		await seite.getByText('Das hat nicht geklappt').waitFor();
		assert.equal(await text.inputValue(), 'Text ohne Netz');
		await kontext.setOffline(false);
	});
	const zurueckkehren = () => seite.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await pruefe('Offene Seite, die sich auffrischt: bleibt stehen ohne Netz, bei gestörter Pforte und nach Sitzungsende', async () => {
		await seite.goto(`${APP}/admin`);
		const da = () => seite.getByRole('heading', {name: 'Reisen aller Personen'}).waitFor();
		await da();
		await kontext.setOffline(true);
		await zurueckkehren();
		await seite.getByText('Gerade keine Verbindung').waitFor();
		await da();
		await kontext.setOffline(false);
		await zurueckkehren();
		await seite.getByText('Gerade keine Verbindung').waitFor({state: 'detached'});
		await ablaufen(); await modus('down=1');
		await zurueckkehren();
		await seite.getByText('Gerade keine Verbindung').waitFor();
		await modus(); await beenden();
		await zurueckkehren();
		await seite.getByText('Du bist nicht mehr angemeldet').waitFor();
		await da();
		assert.equal(seite.url(), `${APP}/admin`);
	});
	await pruefe('Pforte aus beim Öffnen: „Gerade nicht erreichbar“, kein Login', async () => {
		await anmelden();
		await ablaufen(); await modus('down=1');
		await seite.goto(`${APP}/zugang`);
		await seite.getByRole('heading', {name: 'Gerade nicht erreichbar'}).waitFor();
		await modus();
		await seite.getByRole('button', {name: 'Erneut versuchen'}).click();
		await seite.getByText('Angemeldet als').waitFor();
	});
	await pruefe('Nicht freigeschaltet: „Kein Zugang“, keine Schleife', async () => {
		await modus('access=0'); await ablaufen();
		let geladen = 0;
		const zaehlen = (r) => { if (r.isNavigationRequest()) geladen += 1; };
		seite.on('request', zaehlen);
		await seite.goto(`${APP}/zugang`);
		await seite.getByRole('heading', {name: 'Kein Zugang'}).waitFor();
		await seite.waitForTimeout(1500);
		seite.off('request', zaehlen);
		assert.equal(geladen, 1);
	});
	await pruefe('Rolle user: App ja, Admin nein', async () => {
		await modus('role=user'); await anmelden();
		await seite.getByText('Angemeldet als').waitFor();
		assert.equal(await seite.getByRole('heading', {name: 'Verwaltung'}).count(), 0);
		assert.equal((await kontext.request.get(`${APP}/api/stand`)).status(), 403);
		assert.doesNotMatch(await (await kontext.request.get(`${APP}/admin`, {headers: {accept: 'text/html'}})).text(), /Reisen aller Personen/);
	});
	await pruefe('Aktion mit fremdem oder fehlendem Origin: tut nichts', async () => {
		await anmelden();
		const schalter = seite.getByRole('switch');
		await schalter.waitFor();
		const vorher = await schalter.getAttribute('aria-checked');
		const [r] = await Promise.all([seite.waitForRequest((x) => x.method() === 'POST' && Boolean(x.headers()['next-action'])), schalter.click()]);
		await seite.waitForTimeout(800);
		const nachher = await schalter.getAttribute('aria-checked');
		assert.notEqual(nachher, vorher);
		const cookie = (await kontext.cookies(APP)).map((c) => `${c.name}=${c.value}`).join('; ');
		const senden = (origin, body) => fetch(r.url(), {method: 'POST', body, headers: {cookie, 'next-action': r.headers()['next-action'], 'content-type': r.headers()['content-type'], accept: 'text/x-component', ...(origin ? {origin} : {})}});
		const zurueck = r.postData().replace(/true|false/, (w) => w === 'true' ? 'false' : 'true');
		const steht = async () => { await seite.reload(); return schalter.getAttribute('aria-checked'); };
		for (const origin of ['https://andere.040labs.de', null]) {
			await senden(origin, zurueck);
			assert.equal(await steht(), nachher, String(origin));
		}
		// Gegenprobe: mit eigenem Origin wirkt dieselbe Anfrage.
		await senden(APP, zurueck);
		assert.equal(await steht(), vorher);
	});
	await pruefe('Code für den Kurzbefehl entsteht und gilt', async () => {
		await seite.getByText('Ohne Safari, mit eigenem Code').click();
		await seite.getByRole('button', {name: 'Code erzeugen'}).click();
		const code = await seite.locator('code', {hasText: /^Bearer \S{20}/}).innerText();
		const antwort = await fetch(`${APP}/api/reise`, {method: 'POST', headers: {authorization: code}, body: REISE});
		assert.equal(antwort.status, 200);
	});
	await pruefe('Abmelden: scheitert es, bleibt die App offen; danach ist sie zu', async () => {
		await seite.route(`${PFORTE}/api/logout`, (r) => r.abort());
		await seite.getByRole('button', {name: 'Abmelden'}).click();
		await seite.getByText('Du bist noch angemeldet').waitFor();
		await seite.unroute(`${PFORTE}/api/logout`);
		await seite.getByRole('button', {name: 'Abmelden'}).click();
		await seite.waitForURL(`${PFORTE}/**`);
		await seite.goto(`${APP}/zugang`);
		await seite.waitForURL(`${PFORTE}/**`);
	});
	await pruefe('Keine Verstöße gegen die CSP und keine Skriptfehler', async () => assert.deepEqual(fehler, []));
} finally {
	await browser?.close();
	for (const k of kinder) k.kill();
}
console.log(`\n${gut} in Ordnung, ${schlecht} nicht`);
process.exit(schlecht ? 1 : 0);
