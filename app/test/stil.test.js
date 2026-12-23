import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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

test('Fokus bleibt unter Kopfleiste und Leiste sichtbar', () => {
	assert.match(regel('.schale'), /scroll-padding-top:\s*calc\(env\(safe-area-inset-top\) \+ 4\.5rem\)/);
	assert.match(regel('.schale'), /scroll-padding-bottom:\s*calc\(6\.5rem \+ env\(safe-area-inset-bottom\)\)/);
});

test('px-Schriftgrößen gibt es nur in der Verspätungskurve, sonst nur die 17px der Grundschrift', () => {
	const falsch = regeln.filter(r => !r.selektor.includes('kurve') && /font(-size)?:[^;]*\dpx/.test(
		r.selektor === 'html' ? r.inhalt.replace(/font-size:\s*17px\s*(;|$)/, '') : r.inhalt));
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
