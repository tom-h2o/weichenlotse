import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dauer, minuten, uhr, zeitStriche} from '../lib/zeit.js';

test('minuten: gezählt wird wie auf der Uhr, Sekunden verschieben nichts', () => {
	assert.equal(minuten('2026-12-24T10:44:50Z', '2026-12-24T10:18:00Z'), 26, '11:44 statt 11:18 sind 26 min');
	assert.equal(minuten('2026-12-24T10:44:50Z', '2026-12-24T10:44:05Z'), 0, '11:44 und 11:44 sind gleich');
	assert.equal(minuten('2026-12-24T09:42:00Z', '2026-12-24T09:42:40Z'), 0);
	assert.equal(minuten('2026-12-24T09:41:59Z', '2026-12-24T09:42:00Z'), -1);
	assert.equal(minuten(null, '2026-12-24T09:42:00Z'), null);
});

test('zeitStriche: auf vollen Stunden, auch wenn der Anfang Sekunden hat', () => {
	const von = Date.parse('2026-12-24T02:30:41.500Z'), bis = Date.parse('2026-12-24T10:45:00Z');
	const striche = zeitStriche(von, bis, 270).map((t) => uhr(t));
	assert.ok(striche.length >= 2);
	assert.ok(striche.every((s) => s.endsWith(':00')), striche.join(' '));
});

test('dauer: ab einer Stunde mit Stunden', () => {
	assert.deepEqual([0, 45, 59, 60, 61, 120, 245].map(dauer), ['0 min', '45 min', '59 min', '1 h', '1 h 1 min', '2 h', '4 h 5 min']);
});
