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
