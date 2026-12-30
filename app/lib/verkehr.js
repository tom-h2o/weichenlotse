// Bus, Straßenbahn und U-Bahn neben den Zügen: Art, Name und die Wörter dafür. Rein, ohne Importe.
// Ein Abschnitt ohne art ist ein Zug. An Zügen steht das Feld nie: Reisen ohne Bus bleiben, wie sie sind.

const ART_AUS_MODE = {BUS: 'bus', TRAM: 'tram', SUBWAY: 'ubahn'};
export const ART_NAME = {bus: 'Bus', tram: 'Straßenbahn', ubahn: 'U-Bahn'};
export const STADT_MODES = 'BUS,TRAM,SUBWAY';

export const artAus = (mode) => ART_AUS_MODE[mode] ?? null;
// Die Art aus einem Namen, wie ihn der DB Navigator schreibt: „Bus 66“, „STR 4“, „U 6“. Ein Zug: null.
export function artAusName(zug) {
	const name = String(zug ?? '').trim();
	if (/^(?!flix)\S*bus(?![a-zäöüß])/i.test(name)) return 'bus';
	if (/^(str|tram|straßenbahn)(?![a-zäöüß])/i.test(name)) return 'tram';
	return /^(u-bahn|u\s*\d)/i.test(name) ? 'ubahn' : null;
}
export const istStadt = (a) => Boolean(a?.art);

// Der Name mit der Art davor: „Bus 932“, „Straßenbahn 4“, „U6“ (eine U-Bahn-Linie ohne U: „U-Bahn 4“).
export function nameMitArt(linie, art) {
	const wort = ART_NAME[art];
	if (!wort) return linie ?? null;
	const l = String(linie ?? '').trim().replace(art === 'tram' ? /^(tram|str)\.?\s*(?=\d)/i : /^$/, '');
	if (!l) return wort;
	if (l.toLowerCase().includes(wort.toLowerCase()) || (art === 'ubahn' && /^U\s*\d/i.test(l))) return l;
	return `${wort} ${l}`;
}

// Die Art in einem Wort, wo bei Zügen „Fernzug“ oder „Regionalzug“ steht.
// Steht sie schon im Namen („Bus 932“), bleibt sie weg: ''.
export const artText = (a) => {
	const wort = ART_NAME[a?.art];
	return !wort ? (a?.fern ? 'Fernzug' : 'Regionalzug') : String(a.zug ?? '').toLowerCase().includes(wort.toLowerCase()) ? '' : wort;
};

// Die Wörter zu einem Namen. Sie folgen aus dem Namen, weil Fragen und Protokoll nur ihn kennen.
// im: „im Bus 932“, „in der U6“; zum: „zum Bus 932“, „zur U6“; den: „den Bus 932“, „die U6“; wer: „der Bus 932“; mit: „mit dem Bus 932“; wort: Bus, Bahn oder Zug; beispiel: für das Eingabefeld.
export function woerter(zug) {
	const name = String(zug ?? '');
	if (/^\S*bus\b/i.test(name)) return {wort: 'Bus', im: `im ${name}`, zum: `zum ${name}`, den: `den ${name}`, wer: `der ${name}`, mit: `mit dem ${name}`, der: 'der Bus', er: 'er', anderer: 'Anderer Bus', inAnderen: 'in einen anderen Bus', beispiel: 'z. B. 932'};
	if (/^(U-Bahn|U\s*\d|Straßenbahn)/.test(name)) return {wort: 'Bahn', im: `in der ${name}`, zum: `zur ${name}`, den: `die ${name}`, wer: `die ${name}`, mit: `mit der ${name}`, der: 'die Bahn', er: 'sie', anderer: 'Andere Bahn', inAnderen: 'in eine andere Bahn', beispiel: 'z. B. U6'};
	return {wort: 'Zug', im: `im ${name}`, zum: `zum ${name}`, den: `den ${name}`, wer: `der ${name}`, mit: `mit dem ${name}`, der: 'der Zug', er: 'er', anderer: 'Anderer Zug', inAnderen: 'in einen anderen Zug', beispiel: 'z. B. RE 4'};
}

// „Heute fährt kein Bus mehr …“: das Wort für die letzte Meile aus ihren Abschnitten.
export function keinMehr(abschnitte) {
	const arten = new Set((abschnitte ?? []).map((a) => a.art).filter(Boolean));
	return arten.size === 1 && arten.has('ubahn') ? 'keine U-Bahn' : arten.size === 1 && arten.has('tram') ? 'keine Straßenbahn' : 'kein Bus';
}

// „ICE 1 hält laut Bahn nicht in Ulm“. Über Busse weiß die Bahn nichts.
export const haeltNicht = (a, ort) => `${a.zug} hält ${istStadt(a) ? '' : 'laut Bahn '}nicht in ${ort}`;

// Haltestellen enden oft auf einen Punkt („Lehlestr.“): Am Satzende steht er nur einmal.
export const satz = (text) => text.replace(/\.\.(?=\s|$)/g, '.');

// Der Fußweg in Worten: neben Minuten zum Umsteigen, und am Ende hinter dem letzten Fahrzeug. Ohne Weg ''.
export const dazuFuss = (min) => min > 0 ? `, dazu ${min} min zu Fuß` : '';
export const dannFuss = (letzter) => letzter?.fussDanachMin > 0 ? `, dann ${letzter.fussDanachMin} min zu Fuß` : '';

// Wie dannFuss, mit der Haltestelle, an der man aussteigt: „ bis Schubartstr., dann 9 min zu Fuß“, hinter dem Namen der Fahrt.
export const bisHalt = (letzter) => letzter?.fussDanachMin > 0 ? ` bis ${letzter.nach?.name ?? letzter.nach}${dannFuss(letzter)}` : '';

// Die Felder eines Abschnitts, die ein Zug nicht hat, zum Mitnehmen in eine andere Form. Nur, was gesetzt ist.
export const stadtFelder = (a) => ({
	...(a?.art ? {art: a.art} : {}),
	...(a?.fussMin > 0 ? {fussMin: a.fussMin} : {}),
	...(a?.fussDanachMin > 0 ? {fussDanachMin: a.fussDanachMin} : {}),
});

// Der Fußweg zwischen zwei Abschnitten in Minuten: nach dem einen (dessen Weg zum Ziel, an das etwas angehängt wurde)
// und vor dem anderen.
export const fussZwischen = (dieser, naechster) => (dieser?.fussDanachMin ?? 0) + (naechster?.fussMin ?? 0);
