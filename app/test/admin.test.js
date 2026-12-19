import {test} from 'node:test';
import assert from 'node:assert/strict';
import {istAdmin} from '../lib/admin.js';
import {pruefeLink} from '../lib/kurzbefehl.js';

test('Admin ist, wer in der Liste steht, egal wie geschrieben', () => {
	assert.equal(istAdmin('thomas', ' Thomas , charlotte'), true);
	assert.equal(istAdmin('charlotte', ' Thomas , charlotte'), true);
	assert.equal(istAdmin('peter', ' Thomas , charlotte'), false);
});

test('ohne Liste oder ohne Person gibt es keinen Admin', () => {
	assert.equal(istAdmin('thomas', ''), false);
	assert.equal(istAdmin('thomas', undefined), false);
	assert.equal(istAdmin(null, 'thomas'), false);
});

test('Kurzbefehl-Link: leer, gültig, ungültig', () => {
	assert.equal(pruefeLink(''), null);
	assert.equal(pruefeLink('   '), null);
	assert.equal(pruefeLink(' https://www.icloud.com/shortcuts/abc123 '), 'https://www.icloud.com/shortcuts/abc123');
	assert.equal(pruefeLink('https://icloud.com/shortcuts/0f9e8d'), 'https://icloud.com/shortcuts/0f9e8d');
	assert.equal(pruefeLink('https://example.com'), false);
	assert.equal(pruefeLink('https://www.icloud.com/shortcuts/abc/../x'), false);
});
