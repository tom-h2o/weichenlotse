import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pruefeLink} from '../lib/kurzbefehl.js';

test('Kurzbefehl-Link: leer, gültig, ungültig', () => {
	assert.equal(pruefeLink(''), null);
	assert.equal(pruefeLink('   '), null);
	assert.equal(pruefeLink(' https://www.icloud.com/shortcuts/abc123 '), 'https://www.icloud.com/shortcuts/abc123');
	assert.equal(pruefeLink('https://icloud.com/shortcuts/0f9e8d'), 'https://icloud.com/shortcuts/0f9e8d');
	assert.equal(pruefeLink('https://example.com'), false);
	assert.equal(pruefeLink('https://www.icloud.com/shortcuts/abc/../x'), false);
});
