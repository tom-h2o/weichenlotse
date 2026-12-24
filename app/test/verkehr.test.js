import {test} from 'node:test';
import assert from 'node:assert/strict';
import {artAus, nameMitArt, artText, woerter, keinMehr, stadtFelder, fussZwischen, haeltNicht, dazuFuss, dannFuss, satz} from '../lib/verkehr.js';

test('Art aus mode: nur Bus, Straßenbahn und U-Bahn; Züge, Fernbusse und Rufbusse haben keine', () => {
	assert.deepEqual(['BUS', 'TRAM', 'SUBWAY', 'REGIONAL_RAIL', 'SUBURBAN', 'COACH', 'ODM', undefined].map(artAus), ['bus', 'tram', 'ubahn', null, null, null, null, null]);
});

test('Name: die Art steht davor, außer sie steckt schon darin', () => {
	assert.equal(nameMitArt('932', 'bus'), 'Bus 932');
	assert.equal(nameMitArt('Bus 932', 'bus'), 'Bus 932');
	assert.equal(nameMitArt('4', 'tram'), 'Straßenbahn 4');
	assert.equal(nameMitArt('U6', 'ubahn'), 'U6');
	assert.equal(nameMitArt('U 6', 'ubahn'), 'U 6');
	assert.equal(nameMitArt('4', 'ubahn'), 'U-Bahn 4');
	assert.equal(nameMitArt(null, 'bus'), 'Bus');
	assert.equal(nameMitArt('MEX16 (19185)', null), 'MEX16 (19185)');
	assert.equal(nameMitArt(null, null), null);
});

test('Wörter folgen aus dem Namen', () => {
	assert.equal(woerter('Bus 932').im, 'im Bus 932');
	assert.equal(woerter('U6').im, 'in der U6');
	assert.equal(woerter('Straßenbahn 4').zum, 'zur Straßenbahn 4');
	assert.equal(woerter('RE 4').im, 'im RE 4');
	assert.deepEqual(['Bus 1', 'U-Bahn 4', 'ICE 1', 'S 1', null].map((n) => woerter(n).wort), ['Bus', 'Bahn', 'Zug', 'Zug', 'Zug']);
	assert.equal(artText({art: 'ubahn', zug: 'U6'}), 'U-Bahn');
	assert.equal(artText({art: 'bus', zug: 'Stadtbus 4'}), '');
	assert.equal(nameMitArt('Tram 4', 'tram'), 'Straßenbahn 4');
	assert.equal(nameMitArt('Stadtbus 4', 'bus'), 'Stadtbus 4');
	assert.equal(woerter('MetroBus 5').wort, 'Bus');
	assert.equal(artText({art: 'bus', zug: 'Bus 932'}), '', 'steht schon im Namen');
	assert.equal(artText({fern: true}), 'Fernzug');
	assert.equal(artText({}), 'Regionalzug');
});

test('letzte Meile in Worten, Felder und Fußwege', () => {
	assert.equal(keinMehr([{}, {art: 'bus'}]), 'kein Bus');
	assert.equal(keinMehr([{art: 'ubahn'}]), 'keine U-Bahn');
	assert.equal(keinMehr([{art: 'ubahn'}, {art: 'bus'}]), 'kein Bus');
	assert.deepEqual(stadtFelder({zug: 'RE 1', fussMin: 0}), {});
	assert.deepEqual(stadtFelder({art: 'bus', fussMin: 4, fussDanachMin: 9}), {art: 'bus', fussMin: 4, fussDanachMin: 9});
	assert.equal(fussZwischen({fussDanachMin: 3}, {fussMin: 4}), 7);
	assert.equal(fussZwischen({}, {}), 0);
	assert.equal(haeltNicht({zug: 'ICE 1'}, 'Ulm'), 'ICE 1 hält laut Bahn nicht in Ulm');
	assert.equal(haeltNicht({zug: 'Bus 932', art: 'bus'}, 'Ulm'), 'Bus 932 hält nicht in Ulm');
	assert.equal(dazuFuss(4), ', dazu 4 min zu Fuß');
	assert.equal(dazuFuss(undefined), '');
	assert.equal(dannFuss({fussDanachMin: 9}), ', dann 9 min zu Fuß');
	assert.equal(dannFuss({}), '');
	assert.equal(satz('Kein Bus bis Lehlestr.. Erst morgen.'), 'Kein Bus bis Lehlestr. Erst morgen.');
});
