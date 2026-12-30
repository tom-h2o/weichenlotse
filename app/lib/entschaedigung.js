// Fahrgastrechte nach der Reise: wie viel Prozent des Fahrpreises, ohne Preis und ohne Euro-Beträge.
// Maßgeblich ist die Ankunft am Ziel des Tickets gegenüber dem Fahrplan.
import {gleicherHalt} from './quellen.js';
import {minuten, datum, uhr} from './zeit.js';
import {istStadt} from './verkehr.js';
import {letzterZug} from './meile.js';
import {gebuchtAnkunft} from './gebucht.js';
import {nurNahverkehr} from './ticket.js';

export const STUFEN = [{ab: 120, prozent: 50}, {ab: 60, prozent: 25}];
const prozent = (m) => m == null ? 0 : STUFEN.find((s) => m >= s.ab)?.prozent ?? 0;

// Deutschlandticket: 1,50 € je Fall ab 60 min, ausgezahlt ab 4 € Summe.
export const DTICKET = {jeFall: 1.5, ab: 60, auszahlungAb: 4};

// Wann man mit der gebuchten Fahrt am Ticketziel angekommen wäre: {zeit}, null ohne Angabe. Wer sie nicht verlassen hat: null.
function gebuchteAnkunft(reise, ticketBisZiel, stadt) {
	const eintrag = reise.zustand?.gebuchtFahrt;
	const a = eintrag?.abweichung >= 0 ? gebuchtAnkunft(eintrag) : null;
	if (!a || a.eigenerWeg) return null;
	const b = eintrag.bruch;
	if (!ticketBisZiel) {
		// Bis zum Bruch zählen die gebuchten Züge, danach das Weiterkommen.
		const i = eintrag.zuege.findIndex((p) => gleicherHalt(p.nach, reise.ticket.ziel));
		if (i < 0) return {zeit: null};
		const da = !b || b.index > i ? eintrag.zuege[i] : a.zeit && eintrag.weiter?.abschnitte.find((p) => gleicherHalt(p.nach, reise.ticket.ziel));
		return {zeit: da ? da.an : null};
	}
	if (a.offen || a.unbestimmt || !a.zeit) return {zeit: null};
	return {zeit: stadt ? letzterZug(b ? eintrag.weiter.abschnitte : eintrag.zuege)?.an ?? null : a.zeit};
}

// reise: {start, ziel, abfahrt, ankunft, zielHalt, ticket: {art, start?, ziel?, planAn?}}
// plan:  der Plan der letzten Runde (die Züge, mit denen man gefahren ist)
// ankunft: die vermerkte Ankunft am Reiseziel (zustand.ankunft)
// Wer freiwillig anders fährt, bekommt höchstens die Verspätung ersetzt, die die gebuchte Fahrt gehabt hätte
// (zustand.gebuchtFahrt). Ist die nicht bekannt, zählt die eigene Ankunft, und der Hinweis sagt es.
// Ticket „Nur Nahverkehr“ mit Deutschlandticket: ein Fall für die ganze Reise, keine Prozente (nurDticket). Ohne
// Deutschlandticket ist es ein anderer Fahrschein: Prozente, mit einem Hinweis auf feste Beträge.
export function entschaedigung({reise, plan, ankunft, dticket = false}) {
	if (!ankunft || !plan?.length) return null;
	const ticket = reise.ticket ?? {};
	const ticketBisZiel = !ticket.ziel || gleicherHalt(ticket.ziel, reise.zielHalt);
	const iEnde = ticketBisZiel ? plan.length - 1 : plan.findIndex((p) => gleicherHalt(p.nach, ticket.ziel));
	const ende = plan[iEnde] ?? null;
	// Mit letzter Meile zählt der letzte Zug: Für Stadtbusse gelten die Fahrgastrechte der Bahn nicht.
	const zug = plan.some(istStadt) ? letzterZug(plan) : null;
	let ist = ticketBisZiel ? zug?.an ?? ankunft : ende?.an ?? null;
	const nah = nurNahverkehr(reise);
	const nurDticket = nah && dticket;
	// „Nur Nahverkehr“ hat keine eigene Planankunft: Es zählt die gebuchte des letzten Zugs.
	let soll = ticket.planAn ?? (nah && zug ? letzterZug(reise.planUrsprung)?.planAn : null) ?? (ticketBisZiel ? reise.ankunft : ende?.planAn) ?? null;
	let hinweis = nah ? 'Das gilt für einzelne Fahrkarten. Für Zeitkarten und Ländertickets gibt es feste Beträge.' : null;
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
			ist = zug ? zug.an : ankunft;
			soll = (zug && letzterZug(reise.planUrsprung)?.planAn) ?? reise.ankunft;
			hinweis = 'Gerechnet bis zum Reiseziel, das Ticketziel lag nicht mehr auf dem Weg.';
		}
	}
	const eigene = minuten(ist, soll);
	const gebucht = gebuchteAnkunft(reise, ticketBisZiel, Boolean(zug));
	const gebuchtMin = gebucht?.zeit ? minuten(gebucht.zeit, soll) : null;
	const verspMin = eigene != null && gebuchtMin != null ? Math.min(eigene, gebuchtMin) : eigene;
	if (verspMin !== eigene) hinweis = [`Mit der gebuchten Fahrt wärst du um ${uhr(gebucht.zeit)} angekommen. Es zählt höchstens deren Verspätung.`, hinweis].filter(Boolean).join(' ');
	else if (gebucht && gebuchtMin == null && eigene >= 60) hinweis = ['Gerechnet mit deiner Ankunft. Wann du mit der gebuchten Fahrt angekommen wärst, ist nicht bekannt.', hinweis].filter(Boolean).join(' ');
	const ticketZuege = plan.filter((p) => nah ? !istStadt(p) : !p.angehaengt);
	const zielName = ticket.ziel?.name ?? (nah && zug ? zug.nach.name : reise.ziel);

	// Angehängte Nahverkehrszüge mit Deutschlandticket: davor und danach je ein eigener Fall.
	const faelle = [];
	if (nurDticket) {
		// Mit einem Fernzug auf dem Weg gilt das Deutschlandticket nicht für die ganze Fahrt: kein Fall.
		if (ticketZuege.length && !ticketZuege.some((p) => p.fern)) {
			faelle.push({zuege: ticketZuege.map((p) => p.zug), ziel: zielName, planAn: soll, istAn: ist, verspMin, anspruch: verspMin != null && verspMin >= DTICKET.ab});
		}
	} else if (dticket) {
		const iErster = plan.findIndex((p) => !p.angehaengt);
		const iLetzter = plan.length - 1 - [...plan].reverse().findIndex((p) => !p.angehaengt);
		const stuecke = iErster < 0 ? [plan] : [plan.slice(0, iErster), plan.slice(iLetzter + 1)];
		for (const stueck of stuecke) {
			// Nur bis zum letzten Zug: Ein Stück ganz ohne Zug ist kein Fall.
			const s = stueck.slice(0, stueck.findLastIndex((p) => !istStadt(p)) + 1);
			if (!s.length || s.some((p) => p.fern || !p.angehaengt)) continue;
			const letzter = s.at(-1);
			const an = letzter === plan.at(-1) && !letzter.fussDanachMin ? ankunft : letzter.an;
			const m = minuten(an, letzter.planAn);
			faelle.push({zuege: s.map((p) => p.zug), ziel: letzter.nach.name, planAn: letzter.planAn, istAn: an, verspMin: m, anspruch: m != null && m >= DTICKET.ab});
		}
	}

	return {
		ticket: {ziel: zielName, planAn: soll, istAn: ist, verspMin, prozent: nurDticket ? 0 : prozent(verspMin), art: ticket.art, hinweis},
		nurDticket,
		dticket: faelle,
		formular: {
			datum: datum(reise.abfahrt),
			start: ticket.start?.name ?? ticketZuege[0]?.von?.name ?? reise.start,
			ziel: zielName,
			zuege: ticketZuege.map((p) => p.zug),
			planAn: soll, istAn: ist,
		},
	};
}

// Die Zeile „Entschädigung“ im Rückblick: offen, wenn es etwas zu holen gibt. Ist die Verspätung unbekannt, steht auch
// kein „kein Anspruch“ da.
export function entschaedigungZeile({ticket, dticket, nurDticket}) {
	const offen = ticket.prozent > 0 || dticket.some((d) => d.anspruch);
	return {offen, wort: offen || (ticket.verspMin == null && !nurDticket) ? null : 'kein Anspruch'};
}
