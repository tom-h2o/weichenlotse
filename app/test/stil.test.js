import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../app/stil.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// Innerste Regeln, auch die in @media.
const regeln = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, b]) => ({ selektor: s.trim(), inhalt: b }));
const regel = (selektor) => regeln.filter(r => r.selektor === selektor).map(r => r.inhalt).join(';');

test('Grundschrift folgt Dynamic Type, mit 17px als Rückfall davor', () => {
	assert.match(regel('html'), /font-size:\s*17px;[^}]*font:\s*-apple-system-body/);
});

test('body setzt keine px-Größe', () => {
	assert.ok(regel('body'));
	assert.doesNotMatch(regel('body'), /px/);
});

test('Fokus bleibt unter Kopfleiste und Leiste sichtbar', () => {
	assert.match(regel('.schale'), /scroll-padding-top:\s*calc\(env\(safe-area-inset-top\) \+ 4\.5rem\)/);
	assert.match(regel('.schale'), /scroll-padding-bottom:\s*calc\(6\.5rem \+ env\(safe-area-inset-bottom\)\)/);
});

test('px-Schriftgrößen gibt es nur in der Verspätungskurve', () => {
	const falsch = regeln.filter(r => !r.selektor.includes('kurve') && /font(-size)?:[^;]*\dpx/.test(r.inhalt) && r.selektor !== 'html');
	assert.deepEqual(falsch.map(r => r.selektor), []);
});
