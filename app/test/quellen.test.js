import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planParameter, echtzeitAmHalt} from '../lib/quellen.js';

test('planParameter: Standard wie bisher, ohne arriveBy', () => {
	const p = planParameter('a', 'b', '2027-01-01T10:00:00Z', 4);
	assert.equal(p.transitModes, 'HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN');
	assert.equal(p.arriveBy, undefined);
	assert.equal(p.fromPlace, 'a');
	assert.equal(p.toPlace, 'b');
	assert.equal(p.numItineraries, '4');
	assert.equal(p.time, '2027-01-01T10:00:00.000Z');
});

test('planParameter: nur Nahverkehr und Suche nach Ankunft', () => {
	assert.equal(planParameter('a', 'b', 0, 6, {nurNah: true}).transitModes, 'REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN');
	assert.equal(planParameter('a', 'b', 0, 6, {ankunft: true}).arriveBy, 'true');
});

test('echtzeitAmHalt: NO_RT_DATA heißt nur Fahrplan, ohne Angabe zählt der Zug', () => {
	assert.equal(echtzeitAmHalt({departureTimestampReason: 'NO_RT_DATA'}), false);
	assert.equal(echtzeitAmHalt({arrivalTimestampReason: 'PREDICTED'}), true);
	assert.equal(echtzeitAmHalt({departureTimestampReason: 'PROPAGATED'}), true);
	assert.equal(echtzeitAmHalt({}), undefined);
});
