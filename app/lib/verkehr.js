// Bus, Straßenbahn und U-Bahn neben den Zügen: Art, Name und die Wörter dafür. Rein, ohne Importe.
// Ein Abschnitt ohne art ist ein Zug. An Zügen steht das Feld nie: Reisen ohne Bus bleiben, wie sie sind.

const ART_AUS_MODE = {BUS: 'bus', TRAM: 'tram', SUBWAY: 'ubahn'};
const ART_NAME = {bus: 'Bus', tram: 'Straßenbahn', ubahn: 'U-Bahn'};
export const STADT_MODES = 'BUS,TRAM,SUBWAY';

export const artAus = (mode) => ART_AUS_MODE[mode] ?? null;
export const istStadt = (a) => Boolean(a?.art);

// Der Name mit der Art davor: „Bus 932“, „Straßenbahn 4“, „U6“ (eine U-Bahn-Linie ohne U: „U-Bahn 4“).
export function nameMitArt(linie, art) {
	const wort = ART_NAME[art];
	if (!wort) return linie ?? null;
	const l = String(linie ?? '').trim();
	if (!l) return wort;
	if (l.toLowerCase().includes(wort.toLowerCase()) || (art === 'ubahn' && /^U\s*\d/i.test(l))) return l;
	return `${wort} ${l}`;
}

// Die Art in einem Wort, wo bei Zügen „Fernzug“ oder „Regionalzug“ steht.
export const artText = (a) => ART_NAME[a?.art] ?? (a?.fern ? 'Fernzug' : 'Regionalzug');

// Die Wörter zu einem Namen. Sie folgen aus dem Namen, weil Fragen und Protokoll nur ihn kennen.
// im: „im Bus 932“, „in der U6“; zum: „zum Bus 932“, „zur U6“; wort: Bus, Bahn oder Zug.
export function woerter(zug) {
	const name = String(zug ?? '');
	if (/^Bus\b/.test(name)) return {wort: 'Bus', im: `im ${name}`, zum: `zum ${name}`, anderer: 'Anderer Bus', zuDiesem: 'zu diesem Bus'};
	if (/^(U-Bahn|U\s*\d|Straßenbahn)/.test(name)) return {wort: 'Bahn', im: `in der ${name}`, zum: `zur ${name}`, anderer: 'Andere Bahn', zuDiesem: 'zu dieser Bahn'};
	return {wort: 'Zug', im: `im ${name}`, zum: `zum ${name}`, anderer: 'Anderer Zug', zuDiesem: 'zu diesem Zug'};
}

// „Heute fährt kein Bus mehr …“: das Wort für die letzte Meile aus ihren Abschnitten.
export function keinMehr(abschnitte) {
	const arten = new Set((abschnitte ?? []).map((a) => a.art).filter(Boolean));
	return arten.size === 1 && arten.has('ubahn') ? 'keine U-Bahn' : arten.size === 1 && arten.has('tram') ? 'keine Straßenbahn' : 'kein Bus';
}

// Die Felder eines Abschnitts, die ein Zug nicht hat, zum Mitnehmen in eine andere Form. Nur, was gesetzt ist.
export const stadtFelder = (a) => ({
	...(a?.art ? {art: a.art} : {}),
	...(a?.fussMin > 0 ? {fussMin: a.fussMin} : {}),
	...(a?.fussDanachMin > 0 ? {fussDanachMin: a.fussDanachMin} : {}),
});

// Der Fußweg zwischen zwei Abschnitten in Minuten: nach dem einen (dessen Weg zum Ziel, an das etwas angehängt wurde)
// und vor dem anderen.
export const fussZwischen = (dieser, naechster) => (dieser?.fussDanachMin ?? 0) + (naechster?.fussMin ?? 0);
