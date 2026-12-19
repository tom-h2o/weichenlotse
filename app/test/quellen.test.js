import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planParameter, echtzeitAmHalt, tafelEintrag, dhid} from '../lib/quellen.js';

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

test('tafelEintrag: echte Antworten der Bahn (19.12.2026)', () => {
	// RE8 ab Würzburg, Halt entfällt.
	const re8 = tafelEintrag({cancelled: true, time: '2026-12-19T21:37:00+01:00', timeSchedule: '2026-12-19T21:37:00+01:00', timeType: 'SCHEDULE',
		platform: {name: '2'}, platformSchedule: {name: '2'}, transport: {category: 'ARV', journeyNumber: 19087}});
	assert.equal(re8.ausfall, true);
	assert.equal(re8.nummer, '19087');
	assert.equal(re8.zeitArt, 'SCHEDULE');
	// ICE 552 ab Hannover, +26 laut Prognose.
	const ice = tafelEintrag({time: '2026-12-19T21:06:00+01:00', timeSchedule: '2026-12-19T20:40:00+01:00', timeType: 'PREVIEW', transport: {category: 'ICE', journeyNumber: 552}});
	assert.equal(ice.ausfall, false);
	assert.equal(ice.zeit, '2026-12-19T21:06:00+01:00');
	assert.equal(ice.zeitArt, 'PREVIEW');
});

// Gesehen am 19.12.2026: Frankfurt (Main) Hbf heißt bei Transitous "de-DELFI_de:06412:10_G";
// mit dem Anhang "_G" fand die Tafel der Bahn nichts.
test('dhid: Kennungen von Transitous auf die DHID des Bahnhofs kürzen', () => {
	assert.equal(dhid('de-DELFI_de:06412:10_G'), 'de:06412:10');
	assert.equal(dhid('de-DELFI_de:08222:2417:5:5'), 'de:08222:2417');
	assert.equal(dhid('at-Railway-Current-Reference-Data-2026_de:02000:10950:3:254905'), 'de:02000:10950');
	assert.equal(dhid('de-DELFI_de:03351:50'), 'de:03351:50');
	assert.equal(dhid('irgendwas'), null);
	assert.equal(dhid(null), null);
});
