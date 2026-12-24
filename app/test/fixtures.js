// Ein kleiner erfundener Fahrplan. Zeiten als Minuten nach 12:00 UTC.
export const z = (min) => new Date(Date.UTC(2027, 1, 3, 12, 0) + min * 60000).toISOString();
export const H = (k) => ({id: `x_de:01:${k}`, name: `Bahnhof ${k}`});
export const halt = (k, plan, versp = 0) => ({...H(k), planAn: z(plan), an: z(plan + versp), planAb: z(plan + 2), ab: z(plan + 2 + versp), gleis: null, ausfall: false});

// Reise A → C mit Fernzug, Umstieg in C (plan an 120), weiter mit Regionalzug C → E (ab 135, an 180).
export const reise = (ticketBisC = true, art = 'sparpreis') => ({
	abschnitte: [
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('C'), planAb: z(2), planAn: z(120)},
		{zug: 'RE 2', fern: false, aufTicket: false, tripId: 't2', von: H('C'), nach: H('E'), planAb: z(135), planAn: z(180)},
	],
	startHalt: H('A'), zielHalt: H('E'), ankunft: z(180),
	ticket: {art, ziel: ticketBisC ? H('C') : null, planAn: z(120)}, zustand: {},
});
export const laeufe = (versp, anschlussVersp = 0) => [
	{halte: [halt('A', 0, 0), halt('B', 60, versp), halt('C', 120, versp)], ausfall: false, echtzeit: true},
	{halte: [halt('C', 133, anschlussVersp), halt('E', 180, anschlussVersp)], ausfall: false, echtzeit: true},
];
export const leg = (zug, tripId, fern, von, ab, nach, an) => ({zug, tripId, fern, von: H(von).name, vonId: H(von).id, nach: H(nach).name, nachId: H(nach).id, planAb: z(ab), ab: z(ab), planAn: z(an), an: z(an), ausfall: false});
// Suchen ab B und ab C: der geplante Regionalzug, ein späterer, und ab B ein schnellerer Fernzug.
export const suchen = (anC) => [
	{halt: H('B'), zeit: z(30), verbindungen: [{abschnitte: [leg('ICE 9', 't9', true, 'B', 75, 'E', 150)]}]},
	{halt: H('C'), zeit: z(30), verbindungen: [
		{abschnitte: [leg('RE 2', 't2', false, 'C', 135, 'E', 180)]},
		{abschnitte: [leg('RE 4', 't4', false, 'C', 165, 'E', 210)]},
	]},
];
export const jetzt = new Date(z(30)).getTime();

// Zubringer mit eigenem Fahrschein: S 3 Z → A angehängt (ab 0, an 20), dann ICE 1 A → C (ab 25, an 120).
export const reiseZubringer = (zustand = {}) => ({
	abschnitte: [
		{zug: 'S 3', fern: false, aufTicket: false, angehaengt: true, tripId: 's3', von: H('Z'), nach: H('A'), planAb: z(0), planAn: z(20)},
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: H('C'), planAb: z(25), planAn: z(120)},
	],
	startHalt: H('Z'), zielHalt: H('C'), ankunft: z(120),
	ticket: {art: 'sparpreis', start: H('A'), ziel: null, planAn: z(120)}, zustand,
});
export const laeufeZubringer = (versp, ausfall = false) => [
	{halte: [halt('Z', -2, versp), halt('A', 20, versp)], ausfall, echtzeit: true},
	{halte: [halt('A', 23), halt('C', 120)], ausfall: false, echtzeit: true},
];

// Letzte Meile: ICE 1 A → C (ab 2, an 120), 4 min zu Fuß zur Haltestelle K, Bus 932 K → L (ab 137, an 150). C hat Koordinaten.
export const C_ORT = {...H('C'), ort: '48.7,9.6'};
export const reiseBus = (mehr = {}) => {
	const abschnitte = [
		{zug: 'ICE 1', fern: true, aufTicket: true, tripId: 't1', von: H('A'), nach: C_ORT, planAb: z(2), planAn: z(120)},
		{zug: 'Bus 932', art: 'bus', fussMin: 4, fern: false, aufTicket: false, angehaengt: true, tripId: 'b1', von: H('K'), nach: H('L'), planAb: z(137), planAn: z(150)},
	];
	return {
		status: 'bereit', start: 'Bahnhof A', ziel: 'Bahnhof L', abfahrt: z(2), abschnitte, planUrsprung: abschnitte,
		startHalt: H('A'), zielHalt: H('L'), ankunft: z(150), ticket: {art: 'sparpreis', ziel: C_ORT, planAn: z(120)}, zustand: {}, ...mehr,
	};
};
export const laeufeBus = (versp, {bus = 0, echtzeit = true, ausfall = false} = {}) => [
	{halte: [halt('A', 0, 0), halt('B', 60, versp), halt('C', 120, versp)], ausfall: false, echtzeit: true},
	{zug: 'Bus 932', art: 'bus', halte: [halt('K', 135, bus), halt('M', 142, bus), halt('L', 150, bus)], ausfall, echtzeit},
];
export const busLeg = (zug, tripId, von, ab, nach, an, fussMin = 4, mehr = {}) => ({...leg(zug, tripId, false, von, ab, nach, an), art: 'bus', ...(fussMin ? {fussMin} : {}), ...mehr});
