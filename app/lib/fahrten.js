// Die Fahrten, die der Sammler mitschreibt. Solange die App keine Eingabe hat, stehen sie hier.
//
// abfahrt: geplante Abfahrt am Start, mit Zeitzone.
// zuege:   die gebuchten Züge in Reihenfolge. "bis" ist der Ausstiegsbahnhof, "eva" dessen
//          Bahnhofsnummer für die Prognose der Bahn (OpenBoards).
// Ohne "zuege" nimmt der Sammler den ersten durchgehenden Zug der Strecke.
export const ORTE = {
	hamburg: {name: 'Hamburg Hbf', ort: '53.5528,10.0067', eva: '8002549'},
	muenchen: {name: 'München Hbf', ort: '48.1403,11.5583', eva: '8000261'},
	stuttgart: {name: 'Stuttgart Hbf', ort: '48.7840,9.1820', eva: '8000096'},
	goeppingen: {name: 'Göppingen', ort: '48.7000,9.6520', eva: '8000127'},
};

export const FAHRTEN = [
	// Fahrten kommen künftig aus der Datenbank.
];

const VORLAUF_STUNDEN = 2;
const MAX_STUNDEN = 12;

// Die Fahrt, die gerade zu beobachten ist: ab 2 Stunden vor Abfahrt.
// Das Ende setzt der Sammler selbst bei Ankunft; MAX_STUNDEN ist nur die Notbremse.
export function aktiveFahrt(jetzt = Date.now()) {
	return FAHRTEN.find((f) => {
		const ab = new Date(f.abfahrt).getTime();
		return jetzt >= ab - VORLAUF_STUNDEN * 3600_000 && jetzt <= ab + MAX_STUNDEN * 3600_000;
	}) ?? null;
}

// Für die Prüfung nach dem Bereitstellen: der nächste durchgehende Zug München–Hamburg.
export const testfahrt = (jetzt = Date.now()) => ({
	id: 'test',
	von: ORTE.muenchen,
	nach: ORTE.hamburg,
	abfahrt: new Date(jetzt - 80 * 60000).toISOString(),
	zuege: [],
});
