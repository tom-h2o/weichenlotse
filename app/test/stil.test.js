import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { reiseTitel } from '../lib/deutung.js';

const css = readFileSync(new URL('../app/stil.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// Innerste Regeln, auch die in @media.
const regeln = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, b]) => ({ selektor: s.trim(), inhalt: b }));
const regel = (selektor) => regeln.filter(r => r.selektor === selektor).map(r => r.inhalt).join(';');

test('Grundschrift: 17px für alle Browser', () => {
	assert.match(regel('html'), /font-size:\s*17px/);
});

// macOS-Safari kennt das Schlüsselwort auch und löst es zu etwa 13px auf.
test('Dynamic Type gilt nur auf iOS und iPadOS', () => {
	const block = /@supports\s*\(-webkit-touch-callout:\s*none\)\s*\{\s*html\s*\{[^{}]*font:\s*-apple-system-body;?[^{}]*\}\s*\}/;
	assert.match(css, block);
	assert.equal(css.match(/-apple-system-body/g).length, 1);
});

test('body setzt keine px-Größe', () => {
	assert.ok(regel('body'));
	assert.doesNotMatch(regel('body'), /px/);
});

// Plan B, solange der Plan noch hält: ein Umriss in der Schriftfarbe des Blocks, keine weiße Fläche.
test('Verbindung im Umriss und gedimmte Lampe', () => {
	assert.match(regel('.verbindung.umriss'), /1\.5px solid var\(--text\)/);
	assert.match(regel('.verbindung.umriss'), /border-radius:\s*8px/);
	assert.doesNotMatch(regel('.verbindung.umriss'), /background/);
	assert.match(regel('.verbindung.gedimmt .signal'), /opacity:\s*\.5/);
	assert.match(regel('.verbindung.umriss > summary:focus-visible'), /outline-offset:\s*-\d+px/);
});

// Um die weiße Karte herum ist Blau, und der dunkle Rahmen wäre darauf kaum zu sehen.
test('Fokus auf der hellen Verbindung liegt innen, auf ihrem Weiß', () => {
	assert.match(regel('.hell > summary:focus-visible'), /outline-offset:\s*-\d+px/);
});

test('Fokus bleibt unter Kopfleiste und Leiste sichtbar', () => {
	assert.match(regel('.schale'), /scroll-padding-top:\s*calc\(env\(safe-area-inset-top\) \+ 4\.5rem\)/);
	assert.match(regel('.schale'), /scroll-padding-bottom:\s*calc\(6\.5rem \+ env\(safe-area-inset-bottom\)\)/);
});

// min(…rem, …px): Satz und Ankunft wachsen mit der Schrift, aber nur bis zu dieser Grenze.
test('px-Schriftgrößen gibt es nur in der Verspätungskurve und als Obergrenze, sonst nur die 17px der Grundschrift', () => {
	const falsch = regeln.filter(r => !r.selektor.includes('kurve') && /font(-size)?:[^;]*\dpx/.test(
		r.selektor === 'html' ? r.inhalt.replace(/font-size:\s*17px\s*(;|$)/, '') : r.inhalt.replace(/min\([\d.]+rem, \d+px(, (\d+vw|calc\(100cqw \/ var\(--blaetter\) \/ \.86\)))?\)/g, '')));
	assert.deepEqual(falsch.map(r => r.selektor), []);
});

// Erklärung (app/so-gehts): Bewegt werden nur transform und opacity, damit nichts das Layout neu rechnet (60 fps).
test('Erklärung: Keyframes sg-* ändern nur transform und opacity', () => {
	const bloecke = [...css.matchAll(/@keyframes\s+(sg-[\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)];
	// Jede Regel @keyframes sg-* wird geprüft (keine entgeht dem Muster).
	assert.equal(bloecke.length, css.match(/@keyframes\s+sg-/g).length);
	for (const [, name, inhalt] of bloecke) {
		const eigenschaften = [...inhalt.matchAll(/([\w-]+)\s*:/g)].map(([, e]) => e);
		assert.ok(eigenschaften.length, name);
		for (const e of eigenschaften) assert.ok(['transform', 'opacity'].includes(e), `${name}: ${e}`);
	}
});

// ---------- Farben und Schrift (Entwurf „Stellwerk“ vom 30.12.2026) ----------

const HELL = {
	grund: '#eceeea', leiste: '#e4e7e1', text: '#14191a', leise: '#4c554f', linie: '#c9cfc3', gleis: '#14191a', weg: '#aab1a6',
	umstieg: '#1d3a5f', 'umstieg-leise': '#c9d6e6', 'umstieg-blass': '#7b93b1', stoerung: '#b3261e', kreuz: '#ff7a70',
	'lampe-gruen': '#1fd07f', 'lampe-gelb': '#ffc400', 'lampe-rot': '#ff4a3d', 'lampe-aus': '#33424f', gehaeuse: '#0c1520',
};
const DUNKEL = {...HELL,
	grund: '#0b0e0d', leiste: '#121615', text: '#eceee9', leise: '#a3aca5', linie: '#28302d', gleis: '#c9d0ca', weg: '#4a534f',
	umstieg: '#1f4a7c', 'umstieg-leise': '#d3e0ef', 'umstieg-blass': '#7f9fc2', stoerung: '#ff8f86',
	// Heller als im Hellen: Auf dem dunklen Blau ist das Kreuz-Rot auch Schrift.
	kreuz: '#ffa39b',
};
test('Schild „eigene Rechnung“ am Umstieg: bricht in großer Schrift um, statt den Block über den Rand zu schieben', () => {
	// Sonst ist ein Schild eine Zeile. Hier steht es unter den Minuten in einer schmalen Spalte.
	assert.match(regel('.quelle'), /white-space:\s*nowrap/);
	assert.match(regel('.umstieg-stand .quelle'), /white-space:\s*normal/);
	assert.match(regel('.umstieg-stand > span'), /min-width:\s*0/);
});

test('Ticketzeile: Auf und zu gehört nach dem ersten Bild der Person, nicht der Rechnung', () => {
	// Hinge das Attribut open an der Lage, klappte die Zeile unter dem Finger zu, sobald der Handschalter umgelegt ist:
	// Der Schalter verschwände, und mit ihm der Fokus.
	const seite = readFileSync(new URL('../app/reise/[id]/page.js', import.meta.url), 'utf8');
	assert.doesNotMatch(seite, /<details[^>]*open=\{ansicht\.offen/);
	assert.match(seite, /<TicketZeile className=\{`ticket\$\{ansicht\.voll \? ' oben' : ''\}`\} offen=\{ansicht\.offen\}/);
	const zeile = readFileSync(new URL('../app/reise/[id]/ticketzeile.js', import.meta.url), 'utf8');
	assert.match(zeile, /^'use client';/);
	// Anfangs wie die Lage es sagt; wird sie später offen gebraucht, geht sie auf; zu macht sie nur die Person.
	assert.match(zeile, /useState\(offen\)/);
	assert.match(zeile, /if \(offen\) setAuf\(true\)/);
	assert.match(zeile, /<details className=\{className\} aria-label="Ticket" open=\{auf\} onToggle=\{\(e\) => setAuf\(e\.currentTarget\.open\)\}>/);
});

test('Fallblatt: die Ankunft der Reiseseite auf Blättern, bewegt wird nur transform', () => {
	// Nur die laufende Reise: Im Rückblick ändert sich nichts mehr, dort bleibt die Zeit Schrift.
	const datei = (name) => readFileSync(new URL(`../app/${name}`, import.meta.url), 'utf8');
	assert.match(datei('reise/[id]/page.js'), /<Ankunft \{\.\.\.ankunft\} blaetter>/);
	assert.doesNotMatch(datei('reise/[id]/rueckblick/page.js'), /blaetter/);
	assert.match(datei('ansage.js'), /blaetter && istUhrzeit\(zeit\) \? <Fallblatt zeit=\{zeit\} \/> : zeit/);
	const blatt = datei('fallblatt.js');
	assert.match(blatt, /^'use client';/);
	// VoiceOver liest die Zeit als einen Text, die Blätter sind stumm.
	assert.match(blatt, /<span className="sr-only">\{zeit\}<\/span>/);
	assert.match(blatt, /className="fallblatt" aria-hidden="true"/);
	// „Bewegung reduzieren“: Es blättert nichts, im Skript und im Stylesheet.
	assert.match(blatt, /prefers-reduced-motion: reduce/);
	assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.fb-vorn, \.fb-runter \{ animation: none; \}\s*\}/);
	// Das Blatt in der Farbe der Schrift, die Ziffer in der des Grunds, wie der Hauptknopf.
	assert.match(regel('.fb-blatt'), /background:\s*var\(--text\);\s*color:\s*var\(--grund\)/);
	const bloecke = [...css.matchAll(/@keyframes\s+(fb-[\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)];
	assert.deepEqual(bloecke.map(([, name]) => name), ['fb-vorn', 'fb-runter']);
	for (const [, name, inhalt] of bloecke) {
		for (const [, e] of inhalt.matchAll(/([\w-]+)\s*:/g)) assert.equal(e, 'transform', name);
	}
});

test('Ladebildschirm: Logo und Tafel mit dem Gruß, auch während die Anmeldung geprüft wird', () => {
	const datei = (name) => readFileSync(new URL(`../app/${name}`, import.meta.url), 'utf8');
	const laden = datei('laden.js');
	// Ohne Skript: Der Bildschirm steht, bevor die App im Browser läuft. Die Blätter fallen allein durch das Stylesheet.
	assert.doesNotMatch(laden, /'use client'|useEffect|useState/);
	assert.match(laden, /export function Laden\(\{name = null, text = WARTE_TEXT\.laden\}\)/);
	// VoiceOver liest den Gruß als einen Text, die Blätter sind stumm.
	assert.match(laden, /<span className="sr-only">\{grussText\(name\)\}<\/span>/);
	assert.match(laden, /className="gruss-reihe" aria-hidden="true"/);
	// Die App kennt den Namen aus dem Zugang, bevor die Seite fertig ist.
	assert.match(datei('layout.js'), /<Suspense fallback=\{<main><Laden name=\{name\} \/><\/main>\}>/);
	assert.match(datei('layout.js'), /const name = await bekannterName\(\);/);

	// Während die Anmeldung geprüft wird, kennt ihn nur das Gerät. Gemerkt wird er auf jeder Seite: Beim Öffnen springt die App an der Übersicht vorbei.
	const tor = datei('anmelden/tor.js');
	assert.match(tor, /<Laden name=\{name\} text=\{WARTE_TEXT\.anmelden\} \/>/);
	assert.match(tor, /localStorage\.getItem\(NAME\)/);
	assert.match(datei('layout.js'), /\{name && <NameMerken name=\{name\} \/>\}/);
	assert.match(datei('namemerken.js'), /^'use client';[\s\S]*localStorage\.setItem\(NAME, name\)/);
	// Wer sich abmeldet, wird auf diesem Gerät nicht mehr mit Namen begrüßt.
	assert.match(datei('zugang/abmelden.js'), /await abmelden\(\);\s*namenVergessen\(\);/);
	assert.match(datei('namemerken.js'), /export const namenVergessen = \(\) => \{ try \{ localStorage\.removeItem\(NAME\); \}/);
	// Die schlichte Warteseite des Pakets weicht dem Ladebildschirm; seine Meldungen (kein Zugang, nicht erreichbar) bleiben.
	assert.match(css, /\.tor > \[role="status"\]:not\(\.laden\) \{ display: none !important; \}/);
	assert.match(css, /\.tor:has\(> main\) > \.laden \{ display: none; \}/);
	// Darauf verlässt sich das Stylesheet: So zeichnet das Paket Warten und Meldungen.
	const paket = readFileSync(new URL('../node_modules/pforte-auth/dist/react.js', import.meta.url), 'utf8');
	assert.match(paket, /_jsx\("div", \{ role: "status", lang: lang, style: styles\.page, children: t\.wait \}\)/);
	assert.match(paket, /_jsxs\("main", \{ lang: currentTexts\(\)\.lang, style: styles\.page/);

	// Die Tafel: Die längste Reihe füllt höchstens die Breite (0,8 em je Blatt, 0,06 em Abstand), bei jeder Schriftgröße.
	assert.match(regel('.laden'), /container-type:\s*inline-size/);
	assert.match(regel('.gruss'), /font-size:\s*min\(2\.1rem, 46px, calc\(100cqw \/ var\(--blaetter\) \/ \.86\)\)/);
	assert.match(laden, /'--blaetter': Math\.max\(\.\.\.plan\.map\(\(reihe\) => reihe\.length\)\)/);
	// Auch das Logo bleibt auf dem schmalsten Bildschirm mit der größten Schrift im Bild.
	assert.match(regel('.logo.gross'), /width:\s*min\(7rem, 40vw\);\s*height:\s*min\(7rem, 40vw\)/);
	// Unter dem Ladebildschirm steht keine Fußzeile, auch nicht während die Anmeldung geprüft wird.
	assert.match(css, /main:has\(> \.tor\) \+ footer \{ display: none; \}/);
	// „Bewegung reduzieren“ gilt auch für das Logo: so genau wie die Regeln, die es bewegen.
	assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.logo\.bewegt \.logo-weg, \.logo\.bewegt \.logo-licht, \.logo\.bewegt \.logo-hof \{ animation: none; \} \}/);
	assert.match(regel('.gruss-reihe'), /gap:\s*\.06em/);
	assert.match(regel('.gruss .fb-blatt'), /width:\s*\.8em/);
	// „Bewegung reduzieren“: Die fallenden Blätter fehlen, der Gruß steht sofort.
	assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.gruss \.fb-vorn \{ display: none; \} \}/);
});

test('Leere Startseite: das Gleis als zwei Schienen mit Schwellen, das Logo bleibt eine Linie', () => {
	const logo = readFileSync(new URL('../app/logo.js', import.meta.url), 'utf8');
	const gleis = logo.slice(logo.indexOf('export const LogoGleis'));
	// Wie das Piktogramm eines Gleises: zwei schmale Schienen, kräftige Schwellen in derselben Farbe, um jede Schiene etwas
	// Luft. Je Gleis fünf Striche übereinander: Schwellen außen, Luft, Schienen, innen ausgespart, Schwellen in der Mitte.
	assert.equal(gleis.match(/className="schwellen/g).length, 4);
	assert.equal(gleis.match(/className="schwellen mitte/g).length, 2);
	assert.equal(gleis.match(/className="luft"/g).length, 2);
	assert.equal(gleis.match(/className="innen"/g).length, 2);
	// Das Zeichen selbst (Logo) hat keine Schienen.
	assert.doesNotMatch(logo.slice(0, logo.indexOf('// Nur das Gleis des Zeichens')), /schwellen|innen|luft/);
	assert.ok(logo.indexOf('// Nur das Gleis des Zeichens') > logo.indexOf('export function Logo'));
	assert.match(regel('.logo-gleis path'), /stroke-width:\s*46/);
	assert.match(regel('.logo-gleis .schwellen'), /stroke-width:\s*70;\s*stroke-dasharray:\s*12 14/);
	assert.doesNotMatch(regel('.logo-gleis .schwellen'), /opacity/);
	assert.match(regel('.logo-gleis .mitte'), /stroke-width:\s*25/);
	assert.match(regel('.logo-gleis .luft'), /stroke:\s*var\(--grund\);\s*stroke-width:\s*53/);
	assert.match(regel('.logo-gleis .innen'), /stroke:\s*var\(--grund\);\s*stroke-width:\s*32/);
});

test('Kopfleiste: „Start – Ziel“ bricht nach dem Strich um und trennt keine kurzen Namen', () => {
	// Der Strich hängt am ersten Namen: geschütztes Leerzeichen davor, gewöhnliches danach.
	assert.equal(reiseTitel('Köln Hbf', 'Tübingen Hbf'), 'Köln Hbf\u00a0– Tübingen Hbf');
	for (const seite of ['reise/[id]/page.js', 'reise/[id]/rueckblick/page.js', 'reise/[id]/ticket/page.js']) {
		const text = readFileSync(new URL(`../app/${seite}`, import.meta.url), 'utf8');
		assert.match(text, /<Kopf titel=\{reiseTitel\(reise\.start, reise\.ziel\)\}/, seite);
	}
	// Getrennt wird erst ab zwölf Buchstaben, mit mindestens vier auf jeder Seite: „Tübingen“ bleibt ganz.
	const h1 = regel('.kopf h1');
	assert.match(h1, /hyphenate-limit-chars:\s*12 4 4/);
	assert.match(h1, /-webkit-hyphenate-limit-before:\s*4;\s*-webkit-hyphenate-limit-after:\s*4/);
	// Nur, wo ein Name überhaupt auf die Zeile passt. Auf dem schmalsten Bildschirm mit der größten Schrift (6 rem breit)
	// muss „Tübingen“ brechen: dann mit Trennstrich, nicht mittendrin ohne.
	// Als Container Query an der Kopfleiste: Nur dort zählt rem in der eingestellten Schriftgröße.
	assert.match(css, /@container \(max-width: 7rem\) \{\s*\.kopf h1 \{ hyphenate-limit-chars: auto; -webkit-hyphenate-limit-before: auto; -webkit-hyphenate-limit-after: auto; \}\s*\}/);
	assert.match(regel('.kopf'), /container-type:\s*inline-size/);
});

// Die Variablen aus allen :root-Regeln, hell, und mit denen aus „prefers-color-scheme: dark“ überschrieben, dunkel.
const DUNKEL_BLOCK = /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^{}]*)\}\s*\}/g;
const lesen = (texte) => Object.fromEntries(texte.flatMap((t) => [...t.matchAll(/--([\w-]+):\s*([^;]+)/g)]).map(([, n, w]) => [n, w.trim()]));
const hell = lesen([...css.replace(DUNKEL_BLOCK, '').matchAll(/:root\s*\{([^{}]*)\}/g)].map((m) => m[1]));
const dunkel = {...hell, ...lesen([...css.matchAll(DUNKEL_BLOCK)].map((m) => m[1]))};

test('Farben: hell und dunkel wie im Entwurf', () => {
	const auswahl = (werte) => Object.fromEntries(Object.keys(HELL).map((n) => [n, werte[n]]));
	assert.deepEqual(auswahl(hell), HELL);
	assert.deepEqual(auswahl(dunkel), DUNKEL);
});

test('Kontrast: Schrift mindestens 4,5, Zeichen und Lampen mindestens 3', () => {
	const helligkeit = (f) => [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16) / 255)
		.map((x) => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
	const kontrast = (a, b) => { const [x, y] = [helligkeit(a), helligkeit(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
	for (const [art, f] of Object.entries({hell, dunkel})) {
		const farbe = (n) => { assert.match(String(f[n] ?? n), /^#[0-9a-f]{6}$/, `${art}: ${n}`); return f[n] ?? n; };
		const pruefen = (vorn, hinten, mindestens) => { const k = kontrast(farbe(vorn), farbe(hinten)); assert.ok(k >= mindestens, `${art}: ${vorn} auf ${hinten} hat ${k.toFixed(2)}`); };
		for (const v of ['text', 'leise', 'stoerung']) for (const h of ['grund', 'leiste']) pruefen(v, h, 4.5);
		pruefen('grund', 'text', 4.5);
		// Das Kreuz-Rot ist auf Blau auch Schrift: die Verspätung am Halt, der Halt, der entfällt.
		for (const v of ['#ffffff', 'umstieg-leise', 'kreuz']) pruefen(v, 'umstieg', 4.5);
		pruefen('umstieg-blass', 'umstieg', 3);
		for (const v of ['lampe-gruen', 'lampe-gelb', 'lampe-rot']) pruefen(v, 'gehaeuse', 3);
	}
});

test('Schrift: sechs eigene Dateien, body beginnt mit DINish', () => {
	const schnitte = [...css.matchAll(/@font-face\s*\{([^{}]*)\}/g)].map(([, b]) => b);
	assert.deepEqual(schnitte.map((b) => b.match(/font-weight:\s*(\d+)/)?.[1]).sort(), ['400', '400', '600', '600', '700', '700']);
	const dateien = schnitte.map((b) => {
		assert.match(b, /font-family:\s*'?DINish/);
		assert.match(b, /font-display:\s*swap/);
		assert.match(b, /unicode-range:\s*U\+/);
		return b.match(/url\('\.\/(schrift\/[\w-]+\.woff2)'\)/)?.[1];
	});
	assert.equal(new Set(dateien).size, 6);
	for (const d of [...dateien, 'schrift/OFL.txt']) assert.ok(readFileSync(new URL(`../app/${d}`, import.meta.url)).length > 1000, d);
	assert.match(regel('body'), /font-family:\s*'?DINish/);
	assert.match(regel('body'), /font-variant-numeric:\s*tabular-nums/);
});

test('themeColor und Manifest sind der Grund', () => {
	const datei = (name) => readFileSync(new URL(`../app/${name}`, import.meta.url), 'utf8');
	assert.deepEqual(datei('layout.js').match(/#[0-9a-f]{6}/g), [DUNKEL.grund, HELL.grund]);
	assert.deepEqual(datei('manifest.js').match(/#[0-9a-f]{6}/g), [HELL.grund, HELL.grund]);
});

// ---------- Formen ----------

test('Kein Glas, keine Verläufe, Schatten nur am Blatt', () => {
	assert.deepEqual(regeln.filter((r) => /backdrop-filter|gradient\(/.test(r.inhalt) && !r.selektor.includes('kurve')).map((r) => r.selektor), []);
	assert.deepEqual(regeln.filter((r) => /box-shadow:(?!\s*none)/.test(r.inhalt) && !r.selektor.includes('blatt')).map((r) => r.selektor), []);
});

test('Pfeile und Kreuz sind gezeichnet, nie Schriftzeichen: Die Schrift hat sie nicht', () => {
	const ordner = new URL('../app/', import.meta.url);
	// neu/page.js: Beispieltext, den der Parser so liest.
	const falsch = readdirSync(ordner, {recursive: true}).filter((d) => /\.(js|css)$/.test(d) && d !== 'neu/page.js').flatMap((d) => {
		const text = readFileSync(new URL(encodeURI(d), ordner), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
		return text.split('\n').filter((z) => /[→↑↓✕▸▾]/.test(z)).map((z) => `${d}: ${z.trim().slice(0, 80)}`);
	});
	assert.deepEqual(falsch, []);
});

test('„So funktioniert’s“ zeigt die echten Bausteine und zeichnet keinen nach', () => {
	const text = readFileSync(new URL('../app/so-gehts/szenen.js', import.meta.url), 'utf8');
	const klassen = [...text.matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})/g)].map((m) => m[1] ?? m[2]).join(' ');
	for (const k of ['klappe', 'empfehlung', 'rechnung', 'ampel', 'umstieg', 'zug', 'karte', 'versatz', 'quelle']) assert.doesNotMatch(klassen, new RegExp(`(^|[\\s'"\`])${k}(?![\\w-])`), k);
	assert.deepEqual(regeln.filter((r) => /\.klappe|\.gf-/.test(r.selektor)).map((r) => r.selektor), []);
});

test('Die Szenen überschreiben keine Farbe: Ihre Bausteine erben sonst falsche', () => {
	const text = readFileSync(new URL('../app/so-gehts/szenen.js', import.meta.url), 'utf8');
	const farben = new Set([...css.slice(css.indexOf(':root {')).split('color-scheme')[0].matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
	assert.ok(farben.has('--weg'));
	assert.deepEqual([...text.matchAll(/'(--[\w-]+)'/g)].map((m) => m[1]).filter((n) => farben.has(n)), []);
});

test('Gemeinsame Maße: Zeilen, Knöpfe, Felder und Blatt', () => {
	assert.match(regel('.zeile-auf, .liste > a'), /min-height:\s*52px/);
	assert.match(regel('button, .knopf'), /border-radius:\s*8px/);
	assert.match(regel('button, .knopf'), /min-height:\s*48px/);
	assert.match(regel('.blatt'), /border-radius:\s*12px 12px 0 0/);
});

// ---------- Die Strecke ----------

test('Container Queries liegen auf der Strecke, nicht auf main', () => {
	// Auf main würde die Leiste unten (position: fixed) in manchen Safari-Versionen mitscrollen.
	// Die Kopfleiste ist selbst angeheftet und hat nichts Festes in sich, der Ladebildschirm auch nicht.
	assert.deepEqual(regeln.filter((r) => /container-type/.test(r.inhalt)).map((r) => r.selektor).sort(), ['.kopf', '.laden', '.reiseflaeche', '.strecke', '.tabelle']);
	const grenzen = [...css.matchAll(/@container\s*([^{]*)\{/g)].map((m) => m[1].trim());
	assert.ok(grenzen.includes('(max-width: 19rem)'));
	for (const g of grenzen) assert.match(g, /^\(max-width: \d+rem\)$/, 'nach Schriftgröße, nicht nach Pixeln');
});

test('Rinne: 76 px, zwei Spuren', () => {
	for (const [name, wert] of Object.entries({rinne: '76px', x1: '26px', x2: '50px', strich: '9px'})) {
		assert.match(regel('.strecke'), new RegExp(`--${name}:\\s*${wert}`));
	}
});

test('Übersicht: Zeilen zum Antippen, das waagerechte Gleis ist weg', () => {
	assert.match(regel('.reisezeile'), /min-height:\s*68px/);
	assert.deepEqual(regeln.filter((r) => /\.(reise-karte|quergleis|querschild|quer-weiche|hin\b|rechteck|zugname)/.test(r.selektor)).map((r) => r.selektor), []);
	// Die Zeichen an den Zeiten kommen dort nicht vor, ihre Erklärung auch nicht. Der Hinweis auf die Quellen bleibt.
	assert.match(css, /main:has\(> \.kopf \.logo\) \+ footer details \{ display: none; \}/);
});

test('Übersicht: Jede Reise zeigt mit demselben Pfeil rechts, dass man sie öffnen kann', () => {
	const text = readFileSync(new URL('../app/start.js', import.meta.url), 'utf8');
	const [laufend, zeile] = text.split('export function ').slice(1);
	assert.match(laufend, /^Reiseflaeche[\s\S]*<WeiterSymbol \/>/);
	assert.match(zeile, /^Reisezeile[\s\S]*<WeiterSymbol \/>/);
	assert.match(regel('.reiseflaeche > svg, .reisezeile > svg'), /flex:\s*none;\s*width:\s*20px/);
	assert.match(regel('.reiseflaeche'), /display:\s*flex/);
	// Bei der größten Schrift auf schmalem Bildschirm braucht der Text die ganze Breite.
	assert.match(css, /@container \(max-width: 6rem\) \{\s*\.reiseflaeche > svg \{ display: none; \}\s*\}/);
});

test('Wege: „/“ ist das Öffnen der App, in der App führt jeder Weg zur Übersicht nach /reisen', () => {
	const app = new URL('../app/', import.meta.url);
	const dateien = readdirSync(app, {recursive: true}).filter((d) => d.endsWith('.js'));
	assert.ok(dateien.includes('route.js') && dateien.includes('reisen/page.js') && !dateien.includes('page.js'));
	// Ein Link nach „/“ spränge gleich wieder in die laufende Reise: Die Übersicht wäre nicht zu erreichen.
	for (const d of dateien) assert.doesNotMatch(readFileSync(new URL(encodeURI(d), app), 'utf8'), /(href(=|: )|redirect\(|'reisen', )["']\/["']/, d);
	assert.match(readFileSync(new URL('rahmen.js', app), 'utf8'), /tab\('reisen', '\/reisen', 'Reisen'\)/);
	assert.match(readFileSync(new URL('manifest.js', app), 'utf8'), /start_url: '\/'/);
});

test('Rückblick: Der Block hat Zeilen zum Lesen, der alte Aufbau ist weg', () => {
	assert.match(regel('.wechsel-zug'), /min-height:\s*(5[2-9]|6\d)px/);
	assert.deepEqual(regeln.filter((r) => /\.gf-/.test(r.selektor)).map((r) => r.selektor), []);
});

test('Große Schrift: Eine Uhrzeit bricht nicht mitten in den Ziffern', () => {
	assert.match(regel('.ankunft-zeit'), /white-space:\s*nowrap/);
	assert.match(regel('.ankunft-zeit'), /font-size:\s*min\([^)]*vw\)/, 'auch bei 320 px passt sie auf die Zeile');
	assert.match(regel('.abschnitte .wann'), /overflow-wrap:\s*normal/);
});

test('Bausteine kennen weder Datenbank noch Sitzung', () => {
	for (const datei of ['strecke.js', 'start.js', 'ansage.js', 'signal.js', 'teile.js', 'rahmen.js']) {
		const text = readFileSync(new URL(`../app/${datei}`, import.meta.url), 'utf8');
		const importe = [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
		assert.deepEqual(importe.filter((i) => /speicher|pforte|zugang|aktionen|runde|next\/(headers|navigation)/.test(i)), [], datei);
	}
});

test('Stylesheet: jede Klasse kommt in der App vor', () => {
	const app = new URL('../app/', import.meta.url);
	const js = readdirSync(app, {recursive: true}).filter((d) => d.endsWith('.js')).map((d) => readFileSync(new URL(encodeURI(d), app), 'utf8')).join('\n');
	// Aus Teilen zusammengesetzt: strecke.js `spur${n}`, so-gehts/szenen.js `sg-${art}`.
	const zusammengesetzt = /^(spur\d|sg-(zahl|folge|innen))$/;
	const klassen = new Set(regeln.flatMap((r) => [...r.selektor.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1])));
	// In einer Zeichenkette: Ein Wort im Text oder ein Name im Code zählt nicht.
	const inAnfuehrung = (k) => new RegExp(`['"\`][^'"\`\\n]*(?<![\\w-])${k}(?![\\w-])[^'"\`\\n]*['"\`]`).test(js);
	assert.deepEqual([...klassen].filter((k) => !zusammengesetzt.test(k) && !inAnfuehrung(k)), []);
});

test('Alte Farbnamen sind weg', () => {
	assert.doesNotMatch(css, /--(flaeche|akzent|sicher|knapp|unw|live|glas|schatten|rund|plus-schein)\b/);
});

test('Was nicht im Plan steht, bleibt lesbar: leise statt durchsichtig', () => {
	const r = regeln.filter((x) => x.selektor.includes('.nicht-im-plan'));
	assert.ok(r.length);
	assert.deepEqual(r.filter((x) => /opacity/.test(x.inhalt)).map((x) => x.selektor), []);
	assert.ok(r.some((x) => /color: var\(--leise\)/.test(x.inhalt)));
});

test('Umsteige-Zeichen: gezeichnet, vor den Minuten jedes Umstiegs', () => {
	const rahmen = readFileSync(new URL('../app/rahmen.js', import.meta.url), 'utf8');
	const strecke = readFileSync(new URL('../app/strecke.js', import.meta.url), 'utf8');
	assert.match(rahmen, /export const UmstiegSymbol = \(\) => <Symbol/);
	// In Stand, dem einen Baustein für die Minuten (Umstieg groß und kompakt, gebuchte Fahrt), und im Wechsel des Rückblicks.
	assert.equal(strecke.match(/\{zahl && <b><UmstiegSymbol \/>\{zahl\}/g)?.length, 2);
	// Es wächst mit der Zahl.
	assert.match(regel('.umstieg-stand b svg, .wechsel-zug > b svg'), /width:\s*\.\d+em;\s*height:\s*\.\d+em/);
	// Wo es bei sehr großer Schrift nicht mehr neben die Zahl passt, fehlt es: Sonst stünde es allein in einer Zeile oder ragte über den Rand.
	assert.match(css, /@container \(max-width: 7rem\) \{\s*\.umstieg-stand b svg, \.wechsel-zug > b svg \{ display: none; \}\s*\}/);
});

test('Bahnhofspunkt: auf der Spur des Gleises, in der Zeile des Namens, in jedem blauen Kopf', () => {
	const strecke = readFileSync(new URL('../app/strecke.js', import.meta.url), 'utf8');
	// Ohne Gleis kein Punkt.
	assert.match(strecke, /const Knoten = \(\{spur\}\) => spur == null \? null : <i className="knoten" \/>;/);
	// Umstieg groß und kompakt, „anders weiter“ und der Wechsel im Rückblick.
	assert.equal(strecke.match(/<span className="ort"><Knoten spur=\{(z\.)?spur\} \/>\{z\.ort\}<\/span>/g)?.length, 4);
	assert.match(regel('.ort'), /position:\s*relative/);
	assert.match(regel('.knoten'), /left:\s*calc\(var\(--x\) - var\(--rinne\)\)/);
	assert.match(regel('.knoten'), /background:\s*var\(--gleis\)/);
	// „Umsteigen in“ bleibt die leise Zeile darüber, der Name bleibt groß.
	assert.match(regel('.umstieg-kopf h2 > span:first-child'), /color:\s*var\(--leise\)/);
	assert.equal(regel('.umstieg-kopf h2 span'), '');
});

test('Quelle: ein kleines Schild hinter der Zeit', () => {
	const r = regel('.quelle');
	assert.match(r, /border:\s*1px solid/);
	assert.match(r, /border-radius:\s*4px/);
	assert.match(r, /white-space:\s*nowrap/);
	// Leise bleibt es: Die Zeit ist die Nachricht, das Schild sagt nur, woher sie kommt.
	assert.match(r, /color:\s*var\(--leise\)/);
	// Bei sehr großer Schrift dürfen Schild und Zeitenpaar umbrechen: Sonst ragt der aufgeklappte Laufweg über den Rand.
	// Das Paar bricht zwischen den beiden Zeiten, nie in einer Zeit.
	assert.match(css, /@container \(max-width: 7rem\) \{\s*\.quelle \{ white-space: normal; overflow-wrap: anywhere; \}\s*\.zeit-paar \{ white-space: normal; \}\s*\.planzeit \{ display: inline-block; \}\s*\}/);
});

test('Verspätung am Halt: klein und rot hinter der Zeit, im Laufweg', () => {
	const strecke = readFileSync(new URL('../app/strecke.js', import.meta.url), 'utf8');
	const teile = readFileSync(new URL('../app/teile.js', import.meta.url), 'utf8');
	assert.match(strecke, /<Zeit plan=\{h\.plan\} ist=\{h\.zeit\} \/><AmHalt min=\{verspaetungAmHalt\(h\)\} \/>/);
	assert.match(teile, /export function AmHalt\(\{min\}\)/);
	assert.match(regel('.am-halt'), /font-size:\s*\.\d+em/);
	assert.match(regel('.am-halt'), /white-space:\s*nowrap/);
	assert.match(regel('.am-halt.spaet'), /color:\s*var\(--stoerung\)/);
});
