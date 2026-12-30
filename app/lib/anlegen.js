// Aus dem geteilten Text wird eine Reise: lesen, Bahnhöfe und Züge bei Transitous finden, ablegen.
import {lesen, ohneLink, Lesefehler} from './parser.js';
import {messen, haltSuchen, verbindungen, gleicherZug, gleicherHalt} from './quellen.js';
import {reiseAnlegen, suchenZaehlen, suchenFrei} from './speicher.js';
import {mitClaudeLesen, hatClaude} from './claude.js';
import {ticketGrenzen} from './anhaengen.js';
import {gleicheFahrt} from './lage.js';
import {istStadt} from './verkehr.js';
import {NAHVERKEHR_TICKET} from './ticket.js';

// Sucht zu einem Abschnitt die Fahrt bei Transitous. Liefert null, wenn der Fahrplan des Tages noch fehlt.
// Ein Bus wird unter Bussen gesucht, ein Zug unter Zügen: Beide können dieselbe Nummer haben.
export async function fahrtFinden(a) {
	if (!a.von?.id || !a.nach?.id) return null;
	const r = await messen((signal) => verbindungen(a.von.id, a.nach.id, new Date(a.planAb).getTime() - 5 * 60000, 6, signal, ...(istStadt(a) ? [{nurStadt: true}] : [])));
	await suchenZaehlen(1);
	if (!r.ok) return null;
	const treffer = r.daten.flatMap((v) => v.abschnitte)
		.find((x) => (x.art ?? null) === (a.art ?? null) && gleicherZug(x.zug, a.zug) && Math.abs(new Date(x.planAb) - new Date(a.planAb)) <= 10 * 60000);
	// zugLang ist der Name bei Transitous, bei Regionalzügen mit Zugnummer: "MEX16 (19149)".
	return treffer ? {tripId: treffer.tripId, fern: treffer.fern, zugLang: treffer.zug} : null;
}

export async function anlegen(person, text) {
	const roh = ohneLink(text);
	let gelesen, gelesenVon = 'parser';
	try {
		gelesen = lesen(roh);
	} catch (e) {
		if (!(e instanceof Lesefehler) || !hatClaude()) throw e;
		// Rückfall: Der feste Parser kennt das Format nicht, Claude liest den Text.
		gelesen = await mitClaudeLesen(roh);
		gelesenVon = 'claude';
	}

	const namen = [...new Set(gelesen.abschnitte.flatMap((a) => [a.von, a.nach]))];
	const halte = {};
	for (const name of namen) {
		const r = await messen((signal) => haltSuchen(name, signal));
		// Antwortet die Auskunft nicht, sagt das nichts über den Bahnhof.
		if (!r.ok) throw new Error('Die Fahrplanauskunft antwortet gerade nicht. Bitte versuche es gleich noch einmal.');
		halte[name] = r.daten ? {id: r.daten.id, name, ort: r.daten.ort} : {id: null, name, ort: null};
	}
	const fehlend = namen.filter((n) => !halte[n].id);
	if (fehlend.length) throw new Lesefehler(`Bahnhof nicht gefunden: ${fehlend.join(', ')}`);

	// Ist das Tageskontingent aufgebraucht, entsteht die Reise ohne Fahrt-IDs. Die Runden tragen sie nach.
	let frei = await suchenFrei();
	const abschnitte = [];
	for (const a of gelesen.abschnitte) {
		const abschnitt = {...a, von: halte[a.von], nach: halte[a.nach], aufTicket: a.fern, tripId: null};
		const fahrt = frei > 0 ? await fahrtFinden(abschnitt) : null;
		frei -= 1;
		if (fahrt) Object.assign(abschnitt, fahrt);
		abschnitte.push(abschnitt);
	}
	const erster = abschnitte[0], letzter = abschnitte.at(-1);
	// Vorbelegung: Das Ticket reicht bis zum Ausstieg des letzten Fernzugs.
	const letzterFern = abschnitte.filter((a) => a.fern).at(-1) ?? letzter;
	return reiseAnlegen({
		person, gelesenVon, rohText: roh,
		start: erster.von.name, ziel: letzter.nach.name, abfahrt: erster.planAb, ankunft: letzter.planAn,
		daten: {
			abschnitte, startHalt: erster.von, zielHalt: letzter.nach,
			ticket: {art: 'sparpreis', ziel: gleicherHalt(letzterFern.nach, letzter.nach) ? null : letzterFern.nach, planAn: letzterFern.planAn},
			planUrsprung: abschnitte,
		},
	});
}

// Die gebuchte Verbindung: Für sie gilt das Ticket, auch wenn inzwischen eine Alternative gewählt ist.
export const gebuchteZuege = (reise) => reise.planUrsprung?.length ? reise.planUrsprung : reise.abschnitte;

// Die Ticketzuordnung aus dem Formular: welche Züge auf dem Ticket stehen und welche Ticketart.
// aufTicket: Stellen in gebuchteZuege(reise). Züge im Plan, die nicht gebucht sind, stehen nie auf dem Ticket.
// Bei „Nur Nahverkehr“ gibt es nichts anzukreuzen: Das Ticket gilt für alle Züge.
export function ticketZuordnen(reise, aufTicket, art) {
	const nah = art === 'nahverkehr';
	// Angehängte Züge fahren mit eigenem Fahrschein und stehen nie auf dem Ticket.
	const imPlan = (u) => reise.abschnitte.find((a) => gleicheFahrt(a, u));
	const planUrsprung = gebuchteZuege(reise).map((u, i) => ({...u, tripId: u.tripId ?? imPlan(u)?.tripId ?? null, aufTicket: !u.angehaengt && (nah || aufTicket.includes(i))}));
	const abschnitte = reise.abschnitte.map((a) => ({...a, aufTicket: planUrsprung.find((u) => gleicheFahrt(a, u))?.aufTicket ?? false}));
	return {
		abschnitte, startHalt: reise.startHalt, zielHalt: reise.zielHalt, planUrsprung,
		ticket: nah ? NAHVERKEHR_TICKET : {art: art === 'flexpreis' ? 'flexpreis' : 'sparpreis', ...ticketGrenzen(planUrsprung)},
	};
}
