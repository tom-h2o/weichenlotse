// Die Verspätungskurve im Rückblick: Wie hat sich die Verspätung über die Reise aufgebaut?
// Zwei Reihen in Minuten über der Uhrzeit:
// - zug: die tatsächliche Verspätung des Zugs, in dem man saß, gemessen an den Halten, die er schon passiert hatte.
// - ziel: die erwartete Verspätung am Ziel, wie sie die App in jeder Runde gerechnet hat.
import {minuten} from './zeit.js';

const ms = (iso) => new Date(iso).getTime();

// Was im Protokoll als Ereignis in die Kurve kommt.
const EREIGNIS = {
	'gewählt': (d) => `Umstieg in ${d?.ausstieg ?? 'eine Alternative'} gewählt`,
	'zurück': () => 'Zurück zur gebuchten Verbindung',
	verpasst: (d) => `Anschluss verpasst${d?.bahnhof ? ` in ${d.bahnhof}` : ''}`,
	angehaengt: (d) => d?.seite === 'davor' ? 'Vorn angehängt' : `Angehängt${d?.zuege?.length ? `: ${d.zuege.join(', ')}` : ''}`,
	handschalter: (d) => d?.an ? 'Zugbindung von Hand aufgehoben' : null,
	ticket: (d) => d?.zu === 'aufgehoben' || d?.zu === 'eigene' ? 'Zugbindung aufgehoben' : null,
	angekommen: () => 'Angekommen',
};

// Teilt eine Reihe in Stücke: Sie reißt, wo ein Wert fehlt oder sich ihr Bezug ändert.
function stuecke(punkte, wert, bezug) {
	const alle = [];
	let jetzt = null, alt;
	for (const p of punkte) {
		if (p[wert] == null) { jetzt = null; continue; }
		const b = bezug(p);
		if (!jetzt || b !== alt) { jetzt = []; alle.push(jetzt); alt = b; }
		jetzt.push(p);
	}
	return alle;
}

// lagen:    verlauf() – je Runde {zeit, ankunft, ticket, zugVersp, zug, beendet}
// protokoll: protokollVon()
// zuege:    halteVerlauf() – je Zug {trip, zug, halte, zeit (Runde, aus der die Halte stammen)}
// abschnitte: der Plan der Reise; nur dessen Züge kommen in die Kurve (gefahren oder noch zu fahren)
// ziel:     Name des Reiseziels
export function verspaetungsKurve({lagen = [], protokoll = [], zuege = [], abschnitte = [], ziel: zielName = null}) {
	const runden = lagen.filter((l) => l.zeit && l.ankunft).map((l) => ({
		zeit: l.zeit,
		ziel: l.ankunft.offen ? null : l.ankunft.abweichungMin ?? null,
		erwartet: l.ankunft.erwartet ?? null,
		zielPlan: l.ankunft.plan ?? null,
	}));
	// Wechselt die geplante Ankunft (etwas angehängt), misst die Reihe ab da gegen ein anderes Ziel.
	const ziel = stuecke(runden, 'ziel', (p) => p.zielPlan);

	// Halte: nur die, die der Zug in der Runde, aus der sie stammen, schon passiert hatte.
	const halte = [];
	abschnitte.forEach((a, i) => {
		const z = zuege.find((x) => x.trip && x.trip === a.tripId);
		if (!z) return;
		const stand = ms(z.zeit);
		(z.halte ?? []).forEach((h, j, alle) => {
			if (h.ausfall || !h.zeit || !h.plan || ms(h.zeit) > stand) return;
			// Ohne Echtzeit ist die Zeit nur der Fahrplan: Das ist keine gemessene Verspätung.
			if (h.quelle === 'fahrplan') return;
			const rand = j === 0 ? (i === 0 ? 'start' : 'umstieg') : j === alle.length - 1 ? (i === abschnitte.length - 1 ? 'ziel' : null) : null;
			halte.push({zeit: h.zeit, wert: minuten(h.zeit, h.plan), name: h.name, zug: a.zug, trip: a.tripId,
				geschaetzt: Boolean(h.geschaetzt), quelle: h.quelle ?? null, rand});
		});
	});
	halte.sort((x, y) => ms(x.zeit) - ms(y.zeit));
	// Am Umstieg liegen Ankunft des einen und Abfahrt des anderen Zugs: Die Linie reißt beim Zugwechsel.
	const zug = stuecke(halte, 'wert', (p) => p.trip);

	const ereignisse = protokoll
		.map((p) => ({zeit: p.zeit, text: EREIGNIS[p.art]?.(p.daten) ?? null}))
		.filter((e) => e.zeit && e.text);

	const zeiten = [...runden.map((r) => r.zeit), ...halte.map((h) => h.zeit), ...ereignisse.map((e) => e.zeit)].map(ms);
	const ticket = lagen.at(-1)?.ticket;
	// Die Schwelle gilt nur für die Verspätung am Ziel, und nur, wenn das Ticket bis dorthin reicht:
	// Endet es früher, misst die Ziel-Reihe ein anderes Ziel als die Zugbindung.
	const ticketBisZiel = !ticket?.ziel || !zielName || ticket.ziel === zielName;
	return {
		ziel, zug, halte, ereignisse,
		// Die Zugbindung fällt ab +20 Minuten erwartet am Ticketziel; beim Flexpreis gibt es keine.
		schwelle: ticket?.art && ticket.art !== 'flexpreis' && ticketBisZiel ? 20 : null,
		von: zeiten.length ? new Date(Math.min(...zeiten)).toISOString() : null,
		bis: zeiten.length ? new Date(Math.max(...zeiten)).toISOString() : null,
		leer: !ziel.length && !halte.length,
	};
}
