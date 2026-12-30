// Die Verspätungskurve im Rückblick: Wie hat sich die Verspätung über die Reise aufgebaut?
// Zwei Reihen in Minuten über der Uhrzeit:
// - zug: die tatsächliche Verspätung des Zugs, in dem man saß, gemessen an den Halten, die er schon passiert hatte.
// - ziel: die erwartete Verspätung am Ziel, wie sie die App in jeder Runde gerechnet hat.
import {minuten} from './zeit.js';
import {kopf, stufeVon, woandersVerlauf} from './deutung.js';
import {BEOBACHTUNG_VORLAUF_MS} from './lage.js';
import {ohneZugbindung, ZUGBINDUNG_AB_MIN} from './ticket.js';

const ms = (iso) => new Date(iso).getTime();

// Was im Protokoll als Ereignis in die Kurve kommt.
const EREIGNIS = {
	'gewählt': (d) => d?.zuege?.length ? `Weiterfahrt gewählt: ${d.zuege.join(', ')}` : `Umstieg in ${d?.ausstieg ?? 'eine Alternative'} gewählt`,
	'zurück': () => 'Zurück zur gebuchten Verbindung',
	korrigiert: (d) => woandersVerlauf(d),
	verpasst: (d) => `Anschluss verpasst${d?.bahnhof ? ` in ${d.bahnhof}` : ''}`,
	angehaengt: (d) => d?.seite === 'davor' ? 'Vorn angehängt' : `Angehängt${d?.zuege?.length ? `: ${d.zuege.join(', ')}` : ''}`,
	handschalter: (d) => d?.an ? 'Zugbindung von Hand aufgehoben' : null,
	ticket: (d) => d?.zu === 'aufgehoben' ? 'Zugbindung aufgehoben' : null,
	angekommen: (d) => d?.angenommen ? 'Ankunft angenommen, nicht bestätigt' : 'Angekommen',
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

// Ab so vielen Minuten zählt eine geänderte Ankunft als Sprung.
const SPRUNG_AB_MIN = 5;

// Wo die erwartete Ankunft springt, weil der Plan reißt oder wieder hält. Das geschieht, sobald ein Anschluss laut
// Prognose nicht mehr zu schaffen ist, oft lange bevor er verpasst ist. von/auf: Verspätung am Ziel, auf null: offen.
function spruengeAus(lagen) {
	const gefunden = [];
	let vor = null;
	for (const l of lagen) {
		const jetzt = {
			wert: l.ankunft.offen ? null : l.ankunft.abweichungMin ?? null, geplatzt: Boolean(l.ankunft.geplatzt), ziel: l.ankunft.plan ?? null,
			zuege: (l.plan ?? []).map((p) => p.tripId ?? p.zug).join('+'),
			bahnhof: (l.plan ?? []).slice(l.aktuell ?? 0, -1).find((p) => p.umstieg && stufeVon(p.umstieg) === 'nicht_erreichbar')?.umstieg.bahnhof?.name ?? null,
		};
		const gleichesZiel = vor && vor.ziel === jetzt.ziel;
		const gross = !gleichesZiel || vor.wert == null || jetzt.wert == null ? vor?.wert !== jetzt.wert : Math.abs(jetzt.wert - vor.wert) >= SPRUNG_AB_MIN;
		const dazu = {zeit: l.zeit, von: gleichesZiel ? vor.wert : null, auf: jetzt.wert};
		// War die Ankunft schon offen und findet sich nun eine Weiterfahrt, ist kein Anschluss gerissen.
		if (jetzt.geplatzt && gross && !(vor?.geplatzt && vor.wert == null)) {
			gefunden.push({...dazu, text: (kopf(l).text ?? 'Weiterfahrt wie geplant nicht möglich').replace(' (eigene Rechnung)', '')});
		} else if (!jetzt.geplatzt && vor?.geplatzt && gross && gleichesZiel && !l.beendet && vor.zuege === jetzt.zuege) {
			gefunden.push({...dazu, text: vor.bahnhof ? `Anschluss in ${vor.bahnhof} wieder erreichbar` : 'Geplante Verbindung fährt wieder'});
		}
		vor = jetzt;
	}
	return gefunden;
}

// Die Abweichung aus den Zeiten der Lage: Ältere Lagen speicherten sie auf Sekunden gerundet (+27 statt +26).
const mitAbweichung = (l) => l.ankunft?.erwartet && l.ankunft.plan
	? {...l, ankunft: {...l.ankunft, abweichungMin: minuten(l.ankunft.erwartet, l.ankunft.plan)}} : l;

// lagen:    verlauf() – je Runde {zeit, ankunft, ticket, zugVersp, zug, beendet}
// protokoll: protokollVon()
// zuege:    halteVerlauf() – je Zug {trip, zug, halte, zeit (Runde, aus der die Halte stammen)}
// abschnitte: der Plan der Reise; nur dessen Züge kommen in die Kurve (gefahren oder noch zu fahren)
// ziel:     Name des Reiseziels
export function verspaetungsKurve({lagen: alleLagen = [], protokoll = [], zuege = [], abschnitte = [], ziel: zielName = null}) {
	// Runden von vor der Beobachtung (Tage vorher etwas geändert) sagen nichts über die Fahrt.
	const beginn = abschnitte[0]?.planAb ? ms(abschnitte[0].planAb) - BEOBACHTUNG_VORLAUF_MS : -Infinity;
	const lagen = alleLagen.filter((l) => !l.zeit || ms(l.zeit) >= beginn).map(mitAbweichung);
	const runden = lagen.filter((l) => l.zeit && l.ankunft).map((l) => ({
		zeit: l.zeit,
		ziel: l.ankunft.offen ? null : l.ankunft.abweichungMin ?? null,
		erwartet: l.ankunft.erwartet ?? null,
		zielPlan: l.ankunft.plan ?? null,
	}));
	// Wechselt die geplante Ankunft (etwas angehängt), misst die Reihe ab da gegen ein anderes Ziel.
	const ziel = stuecke(runden, 'ziel', (p) => p.zielPlan);

	// Ein verpasster Zug fährt ohne einen: Er und alles danach gehört nicht in die Kurve, bis eine Weiterfahrt gewählt ist.
	const letzte = lagen.at(-1);
	const gefahrenBis = letzte?.verpasst ? letzte.aktuell ?? 0 : Infinity;
	const letzteRunde = runden.at(-1)?.zeit ?? null;
	// Je Zug des Plans, wann er abfuhr und ankam, soweit in seiner letzten Runde schon geschehen (auch laut Fahrplan).
	const fahrten = abschnitte.map((a, i) => {
		const z = i <= gefahrenBis ? zuege.find((x) => x.trip && x.trip === a.tripId) : null;
		const war = (h) => z && h?.zeit && !h.ausfall && ms(h.zeit) <= ms(z.zeit) ? h : null;
		return {zug: a.zug, ab: war(z?.halte?.[0]), an: z?.halte?.length > 1 ? war(z.halte.at(-1)) : null};
	});
	const spaeter = (a, b) => b && ms(b) > ms(a) ? b : a;
	const umstiege = fahrten.slice(0, -1).flatMap((f, i) => {
		if (!f.an) return [];
		const ab = fahrten[i + 1].ab;
		return [{bahnhof: abschnitte[i].nach?.name ?? f.an.name, von: f.an.zeit, bis: spaeter(f.an.zeit, ab ? ab.zeit : letzteRunde), min: ab ? Math.max(0, minuten(ab.zeit, f.an.zeit)) : null, laeuft: !ab}];
	});
	const balken = fahrten.filter((f) => f.ab).map((f) => ({zug: f.zug, von: f.ab.zeit, bis: spaeter(f.ab.zeit, f.an ? f.an.zeit : letzteRunde)}));

	// Halte: nur die, die der Zug in der Runde, aus der sie stammen, schon passiert hatte.
	const halte = [];
	abschnitte.forEach((a, i) => {
		const z = zuege.find((x) => x.trip && x.trip === a.tripId);
		if (!z || i > gefahrenBis) return;
		const stand = ms(z.zeit);
		(z.halte ?? []).forEach((h, j, alle) => {
			if (h.ausfall || !h.zeit || !h.plan || ms(h.zeit) > stand) return;
			// Ohne Echtzeit ist die Zeit nur der Fahrplan: Das ist keine gemessene Verspätung.
			if (h.quelle === 'fahrplan') return;
			const rand = j === 0 ? (i === 0 ? 'start' : 'umstieg') : j === alle.length - 1 ? (i === abschnitte.length - 1 ? 'ziel' : null) : null;
			// Ein- und Ausstieg heißen wie im Plan; Transitous nennt sie oft nur „Hauptbahnhof“.
			const name = (j === 0 ? a.von : j === alle.length - 1 ? a.nach : null)?.name ?? h.name;
			halte.push({zeit: h.zeit, wert: minuten(h.zeit, h.plan), name, zug: a.zug, trip: a.tripId,
				geschaetzt: Boolean(h.geschaetzt), quelle: h.quelle ?? null, rand});
		});
	});
	halte.sort((x, y) => ms(x.zeit) - ms(y.zeit));
	// Am Umstieg liegen Ankunft des einen und Abfahrt des anderen Zugs: Die Linie reißt beim Zugwechsel.
	const zug = stuecke(halte, 'wert', (p) => p.trip);

	const ereignisse = protokoll
		.map((p) => ({zeit: p.zeit, text: EREIGNIS[p.art]?.(p.daten) ?? null}))
		.filter((e) => e.zeit && e.text)
		// Was eine Runde zugleich vermerkt, steht in einer Zeile.
		.reduce((alle, e) => {
			const davor = alle.at(-1);
			if (davor && ms(e.zeit) - ms(davor.zeit) < 30_000) davor.text += `, ${e.text}`;
			else alle.push(e);
			return alle;
		}, []);

	// Die Zeitachse reicht so weit wie die Werte. Ein Ereignis davor (Tage vorher angehängt) steht nur in der Liste.
	const zeiten = [...runden.map((r) => r.zeit), ...halte.map((h) => h.zeit)].map(ms);
	const ersterWert = Math.min(...zeiten);
	if (zeiten.length) zeiten.push(...ereignisse.map((e) => ms(e.zeit)).filter((t) => t >= ersterWert));
	const ticket = lagen.at(-1)?.ticket;
	// Die Schwelle gilt nur für die Verspätung am Ziel, und nur, wenn das Ticket bis dorthin reicht:
	// Endet es früher, misst die Ziel-Reihe ein anderes Ziel als die Zugbindung.
	const ticketBisZiel = !ticket?.ziel || !zielName || ticket.ziel === zielName;
	return {
		ziel, zug, halte, ereignisse, umstiege, zuege: balken, spruenge: spruengeAus(lagen.filter((l) => l.zeit && l.ankunft)),
		// Die Zugbindung fällt ab +20 Minuten erwartet am Ticketziel (international ab +60); beim Flexpreis und bei „Nur Nahverkehr“ gibt es keine.
		schwelle: ticket?.art && !ohneZugbindung(ticket) && ticketBisZiel ? ticket.schwelle ?? ZUGBINDUNG_AB_MIN : null,
		von: zeiten.length ? new Date(Math.min(...zeiten)).toISOString() : null,
		bis: zeiten.length ? new Date(Math.max(...zeiten)).toISOString() : null,
		leer: !ziel.length && !halte.length,
	};
}
