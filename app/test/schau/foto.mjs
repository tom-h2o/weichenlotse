// Bilder der erfundenen Reisen und die Prüfung, dass nichts über den Rand läuft. Braucht den Server aus server.mjs.
// node test/schau/foto.mjs <ordner> [--dunkel] [--nur sicher,knapp] [--breite 320] [--schrift 53] [--nur-pruefen] [--schirm] [--fein] [--offen]
// --nur: Namen aus zustaende.js, gefahrene.js und unten, oder die Gruppen zustaende, gefahren, start, szenen, seiten.
// --schirm: nur, was ohne Scrollen zu sehen ist; --fein: doppelte Auflösung, für Bilder, die jemand ansieht;
// --offen: Alles, was sich aufklappen lässt, ist aufgeklappt.
// Bei 390 px Breite ohne --schrift misst es dazu den ersten Bildschirm der Zustände, in denen der Plan reißt.
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {join} from 'node:path';

const {values: w, positionals: [ordner]} = parseArgs({allowPositionals: true, options: {
	dunkel: {type: 'boolean'}, nur: {type: 'string'}, breite: {type: 'string'}, schrift: {type: 'string'},
	'nur-pruefen': {type: 'boolean'}, schirm: {type: 'boolean'}, fein: {type: 'boolean'}, offen: {type: 'boolean'}, server: {type: 'string'},
}});
if (!ordner) { console.error('Zielordner fehlt'); process.exit(2); }
mkdirSync(ordner, {recursive: true});
const {chromium} = createRequire(import.meta.url)('playwright');
const {GEFAHRENE} = await import('../gefahrene.js');
const ids = JSON.parse(readFileSync(w.server ?? process.env.SCHAU_LOG, 'utf8').match(/BEREIT (.*)/)[1]);
const reise = (name, rest = '') => `/reise/${ids[name]}${rest}`;
const SEITEN = {
	neu: '/neu', einstellungen: '/zugang', kurzbefehl: '/kurzbefehl', 'so-gehts': '/so-gehts', status: '/status', admin: '/admin',
	ticket: reise('knapp', '/ticket'), anhaengen: reise('knapp', '/anhaengen?seite=danach'), halt: reise('knapp', '/halt/0/1'),
	wo_bist_du: reise('knapp', '/woanders'), verlauf: reise('knapp', '/rueckblick'),
};
// Auf jeder Startseite stehen nur diese Reisen. Der Server weist sie zu, darum entstehen diese Bilder zuletzt und einzeln.
const START = {
	start: ['knapp', 'gleich', 'vor_beobachtung', 'vor_beobachtung_problem', 'entwurf', 'riss_gewechselt', 'gehalten_spaet', 'angenommen', 'ohne_ankunft'],
	start_riss: ['nicht_erreichbar', 'vorher', 'ausfall_start'], start_lang: ['spaeterer_riss', 'halt_fehlt', 'drei_umstiege'],
	start_warten: ['abfahrt', 'wartet', 'rueckfrage'], start_alt: ['alter_stand', 'keine_weiterfahrt'], start_leer: [],
};
const gefahren = GEFAHRENE.map((g) => g.name);
const pfade = (namen, rest) => Object.fromEntries(namen.map((n) => [n, reise(n, rest)]));
const GRUPPEN = {
	zustaende: pfade(Object.keys(ids).filter((n) => !gefahren.includes(n) && n !== 'entwurf')), gefahren: pfade(gefahren, '/rueckblick'), seiten: SEITEN,
	start: Object.fromEntries(Object.keys(START).map((n) => [n, '/reisen'])),
	// Das Endbild jeder Szene von „So funktioniert’s“, wie bei „Bewegung reduzieren“.
	szenen: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`szene${n}`, '/so-gehts'])),
};
const ALLE = Object.assign({}, ...Object.values(GRUPPEN));
const gewollt = (w.nur ?? Object.keys(GRUPPEN).join()).split(',').flatMap((n) => (n in GRUPPEN ? Object.keys(GRUPPEN[n]) : [n]));
const unbekannt = gewollt.filter((n) => !ALLE[n]);
if (unbekannt.length) { console.error(`Unbekannt: ${unbekannt.join(', ')}`); process.exit(2); }
const [startseiten, auftraege] = [true, false].map((s) => gewollt.filter((n) => (n in START) === s).map((n) => [n, ALLE[n]]));
const breite = Number(w.breite ?? 390);
// Was auf dem iPhone (390 × 844) ohne Scrollen zu sehen sein muss, wenn der Plan reißt: am Umstieg Gleise und Minuten
// (sie stehen in einer Reihe); schlägt die App schon vorher einen anderen Weg vor, die Überschrift des Blocks.
const STAND = {sel: '.umstieg-stand', was: 'Gleise und Minuten des Umstiegs'}, BLOCK = {sel: 'h2', was: 'die Überschrift des Umstiegs'};
const ERSTER_SCHIRM = {verpasst: STAND, nicht_erreichbar: STAND, gewaehlt_gerissen: STAND, vorher: BLOCK, nach_verpassen_frei: BLOCK};

const browser = await chromium.launch();
const kontext = await browser.newContext({viewport: {width: breite, height: 844}, deviceScaleFactor: w.fein ? 2 : 1, isMobile: true, hasTouch: true,
	colorScheme: w.dunkel ? 'dark' : 'light', locale: 'de-DE', timezoneId: 'Europe/Berlin'});
const fehler = [];
const SERVER = `http://localhost:${process.env.PORT ?? 3100}`;
async function aufnehmen([name, pfad]) {
	const seite = await kontext.newPage();
	const szene = Number(name.match(/^szene(\d)$/)?.[1] ?? 0);
	if (szene) await seite.emulateMedia({reducedMotion: 'reduce'});
	seite.on('pageerror', (e) => fehler.push(`${name}: Fehler im Browser: ${e.message.split('\n')[0]}`));
	const antwort = await seite.goto(`${SERVER}${pfad}`, {waitUntil: 'load', timeout: 60000});
	if (!antwort.ok()) fehler.push(`${name}: Antwort ${antwort.status()}`);
	// Der Ladebildschirm steht, bis die Seite fertig gerechnet ist.
	await seite.waitForFunction(() => !document.querySelector('.laden'), null, {timeout: 20000});
	await seite.evaluate(() => document.fonts.ready);
	// Der erste Bildschirm, bevor die Seite für das Bild gestreckt wird: Reißt der Plan, steht der Umstieg über der Leiste.
	const soll = breite === 390 && !w.schrift ? ERSTER_SCHIRM[name] : null;
	if (soll) {
		const m = await seite.evaluate((sel) => {
			const e = document.querySelector(`.strecke li.blau ${sel}`), leiste = document.querySelector('.leiste');
			return e && leiste ? {unten: Math.round(e.getBoundingClientRect().bottom), leiste: Math.round(leiste.getBoundingClientRect().top)} : null;
		}, soll.sel);
		if (!m) fehler.push(`${name}: erster Bildschirm: ${soll.was} fehlt auf der Seite`);
		else if (m.unten > m.leiste) fehler.push(`${name}: erster Bildschirm: ${soll.was} endet bei ${m.unten} px, Leiste bei ${m.leiste} px`);
	}
	await seite.addStyleTag({content: `nextjs-portal{display:none!important}${w.schrift ? `html{font-size:${w.schrift}px!important}` : ''}
		${w.schirm ? '' : 'html,body{height:auto!important;overflow:visible!important}body{position:relative}.leiste{position:absolute!important}.schale{position:static!important;height:auto!important;overflow:visible!important}'}`});
	for (let i = 1; i < szene; i++) await seite.locator('.sg-zone.rechts').dispatchEvent('click');
	if (w.offen) await seite.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; });
	await seite.waitForTimeout(w.offen ? 900 : 150);
	const zuBreit = await seite.evaluate(() => {
		const rand = document.documentElement.clientWidth;
		const abgeschnitten = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (p.scrollWidth > p.clientWidth && /auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX) && p !== document.body && !p.classList.contains('schale')) return true; return false; };
		const schuld = [...document.querySelectorAll('body *')].filter((e) => {
			const r = e.getBoundingClientRect();
			return r.width > 1 && r.height > 1 && (r.right > rand + 1 || r.left < -1) && !e.closest('nextjs-portal, .sr-only, details:not([open]) > :not(summary)') && !abgeschnitten(e);
		}).slice(0, 3).map((e) => `<${e.tagName.toLowerCase()} class="${e.getAttribute('class') ?? ''}"> „${e.textContent.trim().slice(0, 30)}“ ${Math.round(e.getBoundingClientRect().right - rand)} px`);
		if (document.documentElement.scrollWidth > rand + 1 && !schuld.length) schuld.push(`Seite ${document.documentElement.scrollWidth} statt ${rand} px`);
		return schuld;
	});
	for (const x of zuBreit) fehler.push(`${name}: über den Rand: ${x}`);
	// Ein Wort, das mitten im Wort umbricht, braucht einen Trennstrich. Nur Fließtext darf bei größter Schrift ohne (siehe stil.css).
	const zerrissen = await seite.evaluate(() => {
		const raus = [];
		const texte = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let t = texte.nextNode(); t; t = texte.nextNode()) {
			const e = t.parentElement;
			if (e.closest('p, li, td, footer, .schalter-zeile, .ticket, .antworten, .verbindung-text > .ganz, script, style, .sr-only, .code, .kb-url, details:not([open]) > :not(summary)') || getComputedStyle(e).hyphens === 'auto') continue;
			for (const m of t.data.matchAll(/[\p{L}\p{N}:]+/gu)) {
				const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
				if (new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size > 1) raus.push(`${m[0]} in <${e.tagName.toLowerCase()} class="${e.className}"> in .${e.parentElement.className}`);
			}
		}
		return [...new Set(raus)].slice(0, 5);
	});
	for (const x of zerrissen) fehler.push(`${name}: zerrissen ohne Trennstrich: ${x}`);
	if (!w['nur-pruefen']) {
		const zusatz = [w.dunkel && 'dunkel', w.breite, w.schrift && `s${w.schrift}`, w.offen && 'offen'].filter(Boolean).map((x) => `-${x}`).join('');
		await seite.screenshot({path: join(ordner, `${name}${zusatz}.png`), fullPage: !w.schirm});
	}
	await seite.close();
}
// Übersetzt der Entwicklungsserver gerade, lädt er die Seite neu: dann ein zweiter Versuch.
const sicher = (a) => aufnehmen(a).catch((e) => { if (!/context was destroyed/.test(e.message)) throw e; return aufnehmen(a); })
	.catch((e) => fehler.push(`${a[0]}: ${e.message.split('\n')[0]}`));
await Promise.all(Array.from({length: 4}, async () => { while (auftraege.length) await sicher(auftraege.shift()); }));
for (const a of startseiten) {
	await fetch(`${SERVER}/__schau/start?namen=${START[a[0]].join()}`);
	await sicher(a);
}
if (startseiten.length) await fetch(`${SERVER}/__schau/start`);
await browser.close();
for (const f of fehler) console.log(f);
console.log(fehler.length ? `${fehler.length} Befunde` : 'ohne Befund');
process.exit(fehler.length ? 1 : 0);
