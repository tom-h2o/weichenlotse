// Bilder der erfundenen Reisen und die Prüfung, dass nichts über den Rand läuft. Braucht den Server aus server.mjs.
// node test/schau/foto.mjs <ordner> [--dunkel] [--nur sicher,knapp|seiten] [--breite 320] [--schrift 53] [--nur-pruefen] [--schirm] [--fein]
// --schirm: nur, was ohne Scrollen zu sehen ist; --fein: doppelte Auflösung, für Bilder, die jemand ansieht.
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {join} from 'node:path';

const {values: w, positionals: [ordner]} = parseArgs({allowPositionals: true, options: {
	dunkel: {type: 'boolean'}, nur: {type: 'string'}, breite: {type: 'string'}, schrift: {type: 'string'},
	'nur-pruefen': {type: 'boolean'}, schirm: {type: 'boolean'}, fein: {type: 'boolean'}, server: {type: 'string'},
}});
if (!ordner) { console.error('Zielordner fehlt'); process.exit(2); }
mkdirSync(ordner, {recursive: true});
const {chromium} = createRequire(import.meta.url)('playwright');
const ids = JSON.parse(readFileSync(w.server ?? process.env.SCHAU_LOG, 'utf8').match(/BEREIT (.*)/)[1]);
const reise = (name, rest = '') => `/reise/${ids[name]}${rest}`;
const SEITEN = {
	start: '/', neu: '/neu', einstellungen: '/zugang', kurzbefehl: '/kurzbefehl', 'so-gehts': '/so-gehts', status: '/status', admin: '/admin',
	ticket: reise('knapp', '/ticket'), anhaengen: reise('knapp', '/anhaengen?seite=danach'), halt: reise('knapp', '/halt/0/1'),
	woanders: reise('knapp', '/woanders'), verlauf: reise('knapp', '/rueckblick'),
};
const alle = w.nur === 'seiten' ? SEITEN : Object.fromEntries(Object.keys(ids).map((n) => [n, reise(n)]));
const nur = w.nur && w.nur !== 'seiten' ? w.nur.split(',') : null;
const auftraege = Object.entries({...alle, ...(nur ? SEITEN : {})}).filter(([n]) => !nur || nur.includes(n));
const breite = Number(w.breite ?? 390);

const browser = await chromium.launch();
const kontext = await browser.newContext({viewport: {width: breite, height: 844}, deviceScaleFactor: w.fein ? 2 : 1, isMobile: true, hasTouch: true,
	colorScheme: w.dunkel ? 'dark' : 'light', locale: 'de-DE', timezoneId: 'Europe/Berlin'});
const fehler = [];
async function aufnehmen([name, pfad]) {
	const seite = await kontext.newPage();
	seite.on('pageerror', (e) => fehler.push(`${name}: Fehler im Browser: ${e.message.split('\n')[0]}`));
	const antwort = await seite.goto(`http://localhost:${process.env.PORT ?? 3100}${pfad}`, {waitUntil: 'load', timeout: 60000});
	if (!antwort.ok()) fehler.push(`${name}: Antwort ${antwort.status()}`);
	await seite.evaluate(() => document.fonts.ready);
	await seite.addStyleTag({content: `nextjs-portal{display:none!important}${w.schrift ? `html{font-size:${w.schrift}px!important}` : ''}
		${w.schirm ? '' : 'html,body{height:auto!important;overflow:visible!important}body{position:relative}.leiste{position:absolute!important}.schale{position:static!important;height:auto!important;overflow:visible!important}'}`});
	await seite.waitForTimeout(150);
	const zuBreit = await seite.evaluate(() => {
		const rand = document.documentElement.clientWidth;
		const abgeschnitten = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (p.scrollWidth > p.clientWidth && /auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX) && p !== document.body && !p.classList.contains('schale')) return true; return false; };
		const schuld = [...document.querySelectorAll('body *')].filter((e) => {
			const r = e.getBoundingClientRect();
			return r.width > 1 && r.height > 1 && (r.right > rand + 1 || r.left < -1) && !e.closest('nextjs-portal, .sr-only') && !abgeschnitten(e);
		}).slice(0, 3).map((e) => `<${e.tagName.toLowerCase()} class="${e.getAttribute('class') ?? ''}"> „${e.textContent.trim().slice(0, 30)}“ ${Math.round(e.getBoundingClientRect().right - rand)} px`);
		if (document.documentElement.scrollWidth > rand + 1 && !schuld.length) schuld.push(`Seite ${document.documentElement.scrollWidth} statt ${rand} px`);
		return schuld;
	});
	for (const x of zuBreit) fehler.push(`${name}: über den Rand: ${x}`);
	if (!w['nur-pruefen']) {
		const zusatz = [w.dunkel && 'dunkel', w.breite, w.schrift && `s${w.schrift}`].filter(Boolean).map((x) => `-${x}`).join('');
		await seite.screenshot({path: join(ordner, `${name}${zusatz}.png`), fullPage: !w.schirm});
	}
	await seite.close();
}
await Promise.all(Array.from({length: 4}, async () => { while (auftraege.length) { const a = auftraege.shift(); await aufnehmen(a).catch((e) => fehler.push(`${a[0]}: ${e.message.split('\n')[0]}`)); } }));
await browser.close();
for (const f of fehler) console.log(f);
console.log(fehler.length ? `${fehler.length} Befunde` : 'ohne Befund');
process.exit(fehler.length ? 1 : 0);
