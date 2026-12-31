// Das Fallblatt an der großen Ankunftszeit der Reiseseite: Ändert sich die Zeit, während die Seite offen ist, blättern die
// Ziffern wie an der alten Bahnhofstafel. Hier steht, welche Blätter fallen und wie lange; gezeichnet wird in app/fallblatt.js.

// So lange fällt ein Blatt. Die nächste Ziffer, die sich ändert, beginnt um den Versatz später.
export const BLATT_MS = 240;
export const VERSATZ_MS = 140;

// Blätter gibt es nur für eine Uhrzeit. „offen“ und alles andere steht als Text da.
export const istUhrzeit = (text) => /^\d\d:\d\d$/.test(text ?? '');

const istZiffer = (z) => /^\d$/.test(z ?? '');

// Die Blätter, die nacheinander fallen, bis „nach“ dasteht. Eine Tafel blättert nur vorwärts: von 7 nach 2 über 8, 9, 0, 1.
export function blattFolge(von, nach) {
	if (!istZiffer(nach) || von === nach) return [];
	if (!istZiffer(von)) return [nach];
	const folge = [];
	for (let z = (Number(von) + 1) % 10; ; z = (z + 1) % 10) {
		folge.push(String(z));
		if (String(z) === nach) return folge;
	}
}

// Je Stelle der neuen Zeit: das Zeichen und nach wie vielen Millisekunden sein Blättern beginnt. Nur Ziffern, die sich
// ändern, zählen den Versatz weiter: Sie beginnen von links nach rechts nacheinander.
export function blattPlan(alt, neu) {
	let geaendert = 0;
	return [...neu].map((zeichen, i) => ({zeichen, verzug: istZiffer(zeichen) && zeichen !== alt?.[i] ? VERSATZ_MS * geaendert++ : 0}));
}

// Wie lange der ganze Wechsel dauert.
export function fallblattDauer(alt, neu) {
	return Math.max(0, ...blattPlan(alt, neu).map(({zeichen, verzug}, i) => {
		const blaetter = blattFolge(alt?.[i], zeichen).length;
		return blaetter ? verzug + blaetter * BLATT_MS : 0;
	}));
}

// ---------- Der Gruß auf dem Ladebildschirm (app/laden.js) ----------
// Eine Tafel aus Blättern, die auf „HALLO“ und den Vornamen blättert. Flott: Der Ladebildschirm ist oft nach einer Sekunde weg.

export const BUCHSTABE_MS = 90;
export const BUCHSTABE_VERSATZ_MS = 45;
// So lange steht die leere Tafel, bevor das erste Blatt fällt.
export const GRUSS_VORLAUF_MS = 100;
// So viele Blätter hat eine Reihe höchstens. Mit mehr würden sie auf einem schmalen Bildschirm zu klein.
export const GRUSS_HOECHSTENS = 11;

// Was unter der Tafel steht.
export const WARTE_TEXT = {laden: 'Verbindungen werden geprüft …', anmelden: 'Anmeldung wird geprüft …'};

const GRUSS = 'Hallo';
const gross = (text) => text.toLocaleUpperCase('de');

// Der Vorname, wenn er auf die Tafel passt. Ein längerer bleibt weg, statt abgeschnitten zu werden.
function vorname(name) {
	const erster = (name ?? '').trim().split(/\s+/)[0];
	return erster && [...gross(erster)].length <= GRUSS_HOECHSTENS ? erster : null;
}

// Die Reihen der Tafel, in Großbuchstaben. Ohne Namen (beim allerersten Start) nur der Gruß.
export const gruss = (name) => [GRUSS, vorname(name)].filter(Boolean).map(gross);

// Derselbe Gruß als Text, für VoiceOver.
export const grussText = (name) => [GRUSS, vorname(name)].filter(Boolean).join(' ');

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ';
const BLAETTER = 4;

// Die Blätter, die fallen, bis der Buchstabe dasteht: höchstens vier, in der Reihenfolge der Tafel (vor T kommen Q, R, S).
export function buchstabenFolge(ziel) {
	const i = ABC.indexOf(ziel);
	return i < 0 ? [ziel] : [...ABC.slice(Math.max(0, i - BLAETTER + 1), i + 1)];
}

// Je Reihe und Blatt: das Zeichen, seine Blätter und nach wie vielen Millisekunden das erste fällt. Von links nach rechts
// eines nach dem anderen, die zweite Reihe schließt an die erste an.
export function grussPlan(zeilen) {
	let n = 0;
	return zeilen.map((zeile) => [...zeile].map((zeichen) => ({zeichen, folge: buchstabenFolge(zeichen), verzug: GRUSS_VORLAUF_MS + BUCHSTABE_VERSATZ_MS * n++})));
}

// Wie lange es dauert, bis der Gruß steht.
export const grussDauer = (zeilen) => Math.max(0, ...grussPlan(zeilen).flat().map(({folge, verzug}) => verzug + folge.length * BUCHSTABE_MS));
