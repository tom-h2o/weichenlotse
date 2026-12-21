// Deutung: aus der berechneten Lage entstehen die Wörter und Zahlen, die Seite und Push zeigen.
// Rein, ohne Netz und Datenbank. Gespeicherte Lagen von vor dem Umbau (ohne Stufe, ohne Weiterfahrt)
// lassen sich ebenso deuten.
import {uhr} from './zeit.js';

export const STUFE_TEXT = {
	sicher: 'Anschluss sicher',
	knapp: 'Anschluss knapp',
	gefaehrdet: 'Anschluss gefährdet',
	nicht_erreichbar: 'Anschluss voraussichtlich nicht erreichbar',
};
const STUFE_KURZ = {knapp: 'knapp', gefaehrdet: 'gefährdet', nicht_erreichbar: 'voraussichtlich nicht erreichbar'};
const STUFEN_RANG = {sicher: 0, knapp: 1, gefaehrdet: 2, nicht_erreichbar: 3};
const FARBE = {sicher: 'sicher', knapp: 'knapp', gefaehrdet: 'unwahrscheinlich', nicht_erreichbar: 'unwahrscheinlich'};

// Die Stufe eines Umstiegs. Alte Lagen haben nur die Ampel: unwahrscheinlich heißt gefährdet,
// außer der Anschluss ist verpasst oder fällt aus.
export const stufeVon = (u) => u.stufe ?? (u.ampel === 'unwahrscheinlich' ? (u.verpasst || u.ausfall ? 'nicht_erreichbar' : 'gefaehrdet') : u.ampel);

// Gespeicherte Lagen von vor dem Umbau kennen noch den Ticketzustand eigene: er gilt wie pruefen.
export const ticketZustand = (t) => t?.zustand === 'eigene' ? 'pruefen' : t?.zustand;

export const versatz = (min) => min > 0 ? `+${min}` : min < 0 ? `−${-min}` : '±0';

// Das Wort über der Ankunft: der Grund, wenn der Plan nicht an einem Umstieg bricht,
// sonst die Stufe des schlechtesten kommenden Umstiegs. Kein kommender Umstieg: kein Wort.
export function kopf(lage) {
	const plan = lage.plan ?? [];
	const aktuell = lage.aktuell ?? 0;
	const rot = (text) => ({text, farbe: 'unwahrscheinlich'});
	if (!lage.beendet) {
		const hier = plan[aktuell];
		if (hier?.ausfall && !hier.haltFehlt) return rot(`${hier.zug} fällt aus`);
		if (lage.verpasst) return rot(`Anschluss in ${lage.verpasst.bahnhof} verpasst`);
		const fehlt = plan.slice(aktuell).find((p) => p.haltFehlt);
		if (fehlt) return rot(`${fehlt.zug} hält laut Bahn nicht in ${fehlt.nach.name}`);
	}
	const kommende = lage.beendet ? [] : plan.slice(aktuell, -1).map((p) => p.umstieg).filter(Boolean);
	// Ein Umstieg ohne bekannten Puffer sagt nichts und zählt nicht mit.
	const bekannte = kommende.map((u) => ({u, stufe: stufeVon(u)})).filter((x) => x.stufe in STUFEN_RANG);
	if (!bekannte.length) return {text: null, farbe: 'sicher'};
	const schlechtester = bekannte.reduce((a, b) => STUFEN_RANG[b.stufe] > STUFEN_RANG[a.stufe] ? b : a);
	if (schlechtester.stufe === 'sicher') return {text: bekannte.length === 1 ? STUFE_TEXT.sicher : 'Anschlüsse sicher', farbe: 'sicher'};
	const eigene = schlechtester.u.lautBahn === false ? ' (eigene Rechnung)' : '';
	return {text: `Anschluss in ${schlechtester.u.bahnhof.name} ${STUFE_KURZ[schlechtester.stufe]}${eigene}`, farbe: FARBE[schlechtester.stufe]};
}

// Die Ankunftskarte: geplant, Abstand, und was rechts steht, ohne etwas als gewählt auszugeben, was es nicht ist.
export function ankunftsKarte(lage) {
	const a = lage.ankunft;
	const geplatzt = Boolean(a.geplatzt);
	const gewaehlt = !geplatzt && (lage.plan ?? []).some((p) => p.gewaehlt);
	let rechts, unter = null;
	if (!geplatzt) {
		rechts = {art: gewaehlt ? 'gewaehlt' : 'erwartet', zeit: a.erwartet ?? null};
		if (gewaehlt) unter = 'mit gewählter Verbindung';
	} else if (a.weiter || a.erwartet) {
		rechts = {art: 'fruehestens', zeit: a.erwartet ?? a.weiter.ankunft};
		if (a.weiter) {
			const w = a.weiter;
			unter = `mit ${w.zuege.join(', ')} ab ${w.bahnhof.name} ${uhr(w.erster.ab)} · noch nicht gewählt${w.nachVerpassenFrei ? ', nach verpasstem Anschluss frei' : ''}`;
		}
	} else {
		rechts = {art: 'offen', zeit: null};
		unter = 'noch keine Weiterfahrt gefunden';
	}
	const mit = (min) => min == null ? '' : ` (${versatz(min)})`;
	return {
		kopf: kopf(lage),
		geplant: a.plan,
		versatzMin: a.abweichungMin ?? null,
		rechts,
		unter,
		planB: !geplatzt && a.planB ? `Falls es nicht klappt: frühestens ${uhr(a.planB.ankunft)}${mit(a.planB.abweichungMin)}` : null,
		fallsFrei: a.fallsFrei ? `Falls die Zugbindung aufgehoben ist: ${a.fallsFrei.zuege}, an ${uhr(a.fallsFrei.ankunft)}${mit(a.fallsFrei.abweichungMin)}` : null,
		tendenz: a.tendenz === 'wächst' || a.tendenz === 'schrumpft' ? a.tendenz : null,
	};
}

const ERKLAERUNG = 'Freigegeben werden Fernzüge, wenn die Bahn die Zugbindung aufhebt (ab +20 am Ticketziel oder bei verpasstem Anschluss). Deine Ankunft enthält Umwege, die Zahl der Bahn nur diesen Zug.';

// Die beiden Zahlen der Zugbindung: deine Ankunft und die Prognose der Bahn für den Zug des Tickets. Flexpreis: nichts.
export function zugbindungZeilen(lage) {
	const t = lage.ticket;
	if (!t || t.zustand === 'flex') return null;
	return {
		deine: {label: `Deine Ankunft in ${t.ziel}`, min: t.eigeneVersp ?? null},
		bahn: {label: `${t.zug ?? 'Zug'} laut Bahn`, min: t.bahnVersp ?? null},
		erklaerung: t.ungeschuetzt
			? `Der Anschluss an ${t.anschlussZug} ist nicht durch dein Ticket geschützt: Er hebt die Zugbindung nicht auf.`
			: ERKLAERUNG,
	};
}
