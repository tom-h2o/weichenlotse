// Fahrgastrechte nach der Reise: wie viel Prozent des Fahrpreises, ohne Preis und ohne Euro-Beträge.
// Maßgeblich ist die Ankunft am Ziel des Tickets gegenüber dem Fahrplan.
import {gleicherHalt} from './quellen.js';
import {minuten, datum} from './zeit.js';

export const STUFEN = [{ab: 120, prozent: 50}, {ab: 60, prozent: 25}];
const prozent = (m) => m == null ? 0 : STUFEN.find((s) => m >= s.ab)?.prozent ?? 0;

// Deutschlandticket: 1,50 € je Fall ab 60 min, ausgezahlt ab 4 € Summe.
export const DTICKET = {jeFall: 1.5, ab: 60, auszahlungAb: 4};

// reise: {start, ziel, abfahrt, ankunft, zielHalt, ticket: {art, start?, ziel?, planAn?}}
// plan:  der Plan der letzten Runde (die Züge, mit denen man gefahren ist)
// ankunft: die vermerkte Ankunft am Reiseziel (zustand.ankunft)
export function entschaedigung({reise, plan, ankunft, dticket = false}) {
	if (!ankunft || !plan?.length) return null;
	const ticket = reise.ticket ?? {};
	const ticketBisZiel = !ticket.ziel || gleicherHalt(ticket.ziel, reise.zielHalt);
	const iEnde = ticketBisZiel ? plan.length - 1 : plan.findIndex((p) => gleicherHalt(p.nach, ticket.ziel));
	const ende = plan[iEnde] ?? null;
	let ist = ticketBisZiel ? ankunft : ende?.an ?? null;
	let soll = ticket.planAn ?? (ticketBisZiel ? reise.ankunft : ende?.planAn) ?? null;
	let hinweis = null;
	// Das Ticketziel liegt nicht mehr auf dem gefahrenen Weg: Zeit an diesem Halt, sonst das Reiseziel.
	if (!ticketBisZiel && iEnde < 0) {
		let treffer = null;
		for (const p of plan) {
			const h = (p.halte ?? []).find((x) => gleicherHalt(x, ticket.ziel));
			if (h) { treffer = {p, h}; break; }
		}
		if (treffer) {
			ist = treffer.h.zeit ?? null;
			soll = ticket.planAn ?? treffer.h.plan ?? null;
			hinweis = `Gerechnet mit der Zeit von ${treffer.p.zug} in ${treffer.h.name}.`;
		} else {
			ist = ankunft;
			soll = reise.ankunft;
			hinweis = 'Gerechnet bis zum Reiseziel, das Ticketziel lag nicht mehr auf dem Weg.';
		}
	}
	const verspMin = minuten(ist, soll);
	const ticketZuege = plan.filter((p) => !p.angehaengt);

	// Angehängte Nahverkehrszüge mit Deutschlandticket: davor und danach je ein eigener Fall.
	const faelle = [];
	if (dticket) {
		const iErster = plan.findIndex((p) => !p.angehaengt);
		const iLetzter = plan.length - 1 - [...plan].reverse().findIndex((p) => !p.angehaengt);
		const stuecke = iErster < 0 ? [plan] : [plan.slice(0, iErster), plan.slice(iLetzter + 1)];
		for (const s of stuecke) {
			if (!s.length || s.some((p) => p.fern || !p.angehaengt)) continue;
			const letzter = s.at(-1);
			const an = letzter === plan.at(-1) ? ankunft : letzter.an;
			const m = minuten(an, letzter.planAn);
			faelle.push({zuege: s.map((p) => p.zug), ziel: letzter.nach.name, planAn: letzter.planAn, istAn: an, verspMin: m, anspruch: m != null && m >= DTICKET.ab});
		}
	}

	return {
		ticket: {ziel: ticket.ziel?.name ?? reise.ziel, planAn: soll, istAn: ist, verspMin, prozent: prozent(verspMin), art: ticket.art, hinweis},
		dticket: faelle,
		formular: {
			datum: datum(reise.abfahrt),
			start: ticket.start?.name ?? ticketZuege[0]?.von?.name ?? reise.start,
			ziel: ticket.ziel?.name ?? reise.ziel,
			zuege: ticketZuege.map((p) => p.zug),
			planAn: soll, istAn: ist,
		},
	};
}
