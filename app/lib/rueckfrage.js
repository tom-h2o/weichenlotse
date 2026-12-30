// Die Rückfrage nach unsicheren Umstiegen („Sitzt du im RE 2?“). Rein: ohne Netz und Datenbank.
// Zustand in reise.zustand: fragen {schluessel: Frage}, antworten {schluessel: 'ja' | 'nein' | …}.
import {gleicherHalt} from './quellen.js';
import {ankunftAmZiel} from './meile.js';
import {istStadt, stadtFelder, woerter} from './verkehr.js';
const ms = (t) => new Date(t).getTime();
const NACHLAUF_MIN = 5;
// So weit nach jetzt darf die Abfahrt eines Zugs liegen, in dem man sitzen kann: Er steht noch oder ist verspätet.
export const FENSTER_VOR_MIN = 10;
// Liegt die Abfahrt (Echtzeit vor Plan) im Fenster von seit bis jetzt + 10 min? e: Abfahrt, Abschnitt oder Halt.
export function imFenster(e, {seit, jetzt}) {
	const t = e?.ab ?? e?.planAb;
	if (!t) return false;
	return ms(t) >= ms(seit) && ms(t) <= jetzt + FENSTER_VOR_MIN * 60000;
}
// Die Weiterfahrt der Lage wechselt, sobald ihr Zug abgefahren ist. Die Runde läuft alle fünf Minuten: Die Spanne
// um die Abfahrt reicht über zwei Runden, damit eine davon die Frage festhält.
const FESTHALTEN_VOR_MIN = 4;
const FESTHALTEN_NACH_MIN = 10;

export const frageSchluessel = (zug, planAb) => `${zug}@${planAb}`;

// Die gefragte Fahrt im Plan: über Name und Planabfahrt. Ein Bus trägt nur seine Linie im Namen, der nächste heißt genauso;
// bei Zügen genügt sonst der Name.
export const gefragteFahrt = (plan, schluessel, frage) => (plan ?? []).find((p) => frageSchluessel(p.zug, p.planAb) === schluessel)
	?? (plan ?? []).find((p) => p.zug === frage.zug && !istStadt(p));

// Merkt die Fragen, die diese Lage aufwirft. Gefragt wird nach einem Umstieg, der in der letzten Runde vor der
// Abfahrt des Anschlusses gefährdet oder nicht erreichbar war: Bis zur Abfahrt folgt die Frage der Lage (neue
// Abfahrtszeit, oder sie entfällt, wenn der Umstieg wieder hält). Danach bleibt sie, wie sie war.
export function fragenMerken(fragen, lage, jetzt, antworten = {}) {
	const neu = {...fragen};
	lage.plan.forEach((p, i) => {
		const n = lage.plan[i + 1];
		if (!n || i < lage.aktuell || !p.umstieg) return;
		if (ms(n.ab) <= jetzt) return;
		const k = frageSchluessel(n.zug, n.planAb);
		// Fällt der Anschlusszug aus oder hält der eigene Zug nicht am Umstieg, sitzt niemand im Anschluss: keine Frage.
		const unsicher = ['gefaehrdet', 'nicht_erreichbar'].includes(p.umstieg.stufeOhneTrend) && !p.umstieg.ausfall && !p.haltFehlt;
		if (unsicher) {
			neu[k] = {...neu[k], art: 'umstieg', zug: n.zug, bahnhof: p.umstieg.bahnhof?.name ?? p.nach?.name ?? null, ab: n.ab};
		} else if (neu[k]?.art === 'umstieg' && !antworten?.[k]) delete neu[k];
	});
	const w = lage.verpasst ? lage.ankunft?.weiter : null;
	const aktuell = w?.erster ? frageSchluessel(w.erster.zug, w.erster.planAb) : null;
	// Unbeantwortete Fragen nach einer Weiterfahrt, die nicht mehr die aktuelle ist, fallen weg. Außer ihr Zug fährt
	// gerade: Mit der Abfahrt verschwindet er aus den Weiterfahrten. Diese Frage wird festgehalten und gilt, bis sie
	// beantwortet ist; ohne verpassten Anschluss entfällt sie.
	const faehrtGerade = (f) => ms(f.ab) - FESTHALTEN_VOR_MIN * 60000 <= jetzt && jetzt <= ms(f.ab) + FESTHALTEN_NACH_MIN * 60000;
	for (const [k, f] of Object.entries(neu)) {
		if (f.art !== 'weiter' || k === aktuell || antworten?.[k]) continue;
		if (lage.verpasst && (f.fest || faehrtGerade(f))) neu[k] = {...f, fest: true};
		else delete neu[k];
	}
	if (w?.erster) {
		// Die Option selbst, damit „Ja“ sie auch übernehmen kann, wenn sie in der Liste nicht mehr steht.
		const o = optionInLage(lage, w.optionId);
		neu[aktuell] = {
			art: 'weiter', option: w.optionId, zug: w.erster.zug, bahnhof: w.bahnhof?.name ?? w.bahnhof ?? null, ab: w.erster.ab, ankunft: w.ankunft,
			wahl: o ? {id: o.id, ausstieg: o.ausstieg, abschnitte: o.abschnitte.map(({halte, ...a}) => a), ankunft: o.ankunft, ampel: o.ampel, erlaubt: o.erlaubt} : neu[aktuell]?.wahl ?? null,
		};
	}
	return neu;
}

// Die älteste Frage ohne Antwort, deren Abfahrt erreicht ist und deren Zug noch nicht angekommen ist.
// ab: beim Umstieg die Abfahrt des Anschlusses laut Plan dieser Runde, sonst die gemerkte.
// Nach einer Weiterfahrt fragt nur die angenommene: Ist sie angekommen, folgt keine Frage nach einer späteren mehr,
// die Reise endet mit ihrer Ankunft.
export function offeneFrage({fragen, antworten, plan}, jetzt) {
	const abfahrt = (k, f) => f.art === 'umstieg' ? gefragteFahrt(plan, k, f)?.ab ?? f.ab : f.ab;
	const ab = (k, f) => ms(abfahrt(k, f));
	const angenommen = angenommeneWeiterfahrt({fragen, antworten}, jetzt);
	const offen = Object.entries(fragen ?? {})
		.filter(([k, f]) => !antworten?.[k] && ab(k, f) <= jetzt)
		.filter(([k, f]) => f.art !== 'weiter' || !angenommen || k === angenommen.schluessel)
		.filter(([k, f]) => {
			const im = gefragteFahrt(plan, k, f);
			// Die Weiterfahrt liegt meist nicht im Plan: Ihre Frage endet mit ihrer Ankunft.
			return f.art === 'umstieg' ? Boolean(im) && im.status !== 'fertig' : jetzt < ms(f.ankunft) && im?.status !== 'fertig';
		})
		.sort((a, b) => ab(...a) - ab(...b));
	if (!offen.length) return null;
	const [schluessel, f] = offen[0];
	return {schluessel, art: f.art, zug: f.zug, bahnhof: f.bahnhof, ab: abfahrt(schluessel, f), text: `Sitzt du ${woerter(f.zug).im}?`};
}

// Die Weiterfahrt, in der die App einen ohne Antwort annimmt. Es zählt die gemerkte Frage, nicht die Weiterfahrt
// der Lage: Die wechselt, sobald der Zug abfährt. Bei mehreren die früheste, deren Zug abgefahren ist; eine mit
// „Nein“ beantwortete zählt nicht.
export function angenommeneWeiterfahrt({fragen, antworten}, jetzt) {
	const [schluessel, f] = Object.entries(fragen ?? {})
		.filter(([k, f]) => f.art === 'weiter' && !antworten?.[k] && ms(f.ab) <= jetzt)
		.sort((a, b) => ms(a[1].ab) - ms(b[1].ab))[0] ?? [];
	return f ? {schluessel, zug: f.zug, bahnhof: f.bahnhof, ab: f.ab, ankunft: f.ankunft} : null;
}

// Stammt die Ankunft aus der angenommenen Weiterfahrt? Dann ist sie nicht bestätigt.
export const istAngenommen = ({fragen, antworten, ankunft} = {}) =>
	Boolean(ankunft) && angenommeneWeiterfahrt({fragen, antworten}, Infinity)?.ankunft === ankunft;

// Bleibt die Frage nach der Weiterfahrt unbeantwortet, endet die Reise mit deren Ankunft.
export function angenommeneAnkunft({fragen, antworten}, lage, jetzt) {
	if (!lage.verpasst) return null;
	const f = angenommeneWeiterfahrt({fragen, antworten}, jetzt);
	if (!f) return null;
	return jetzt >= ms(f.ankunft) + NACHLAUF_MIN * 60000 ? f.ankunft : null;
}

// Was die Runde tut, wenn die Frage nach der Weiterfahrt unbeantwortet blieb: die Reise endet mit deren Ankunft.
// neu: die Ankunft ist noch nicht vermerkt; vermerk: Daten für das Protokoll.
export function annahme(zustand, lage, planAnkunft, jetzt) {
	const ankunft = angenommeneAnkunft(zustand, lage, jetzt);
	if (!ankunft) return null;
	return {ankunft, neu: !zustand.ankunft, vermerk: {ankunft, abweichungMin: Math.round((ms(ankunft) - ms(planAnkunft)) / 60000), angenommen: true}};
}

// Eine Option der Lage nach ihrer Kennung: aus der Liste oder aus „Alle Verbindungen anzeigen“.
// Alle Optionen der Lage, auch dieselben Züge an einem anderen Bahnhof (auch).
const alleOptionen = (lage) => [...(lage?.alternativen ?? []), ...(lage?.weitere ?? [])].flatMap((o) => [o, ...(o.auch ?? [])]);
export const optionInLage = (lage, id) => alleOptionen(lage).find((o) => o.id === id) ?? null;

// Lässt sich die Antwort zurücknehmen? Nicht, wenn sie einen Plan übernommen hat („Ja“ auf die Weiterfahrt).
export function aenderbar(fragen, antworten, schluessel) {
	if (!Object.hasOwn(fragen ?? {}, schluessel) || !Object.hasOwn(antworten ?? {}, schluessel)) return false;
	return fragen[schluessel].art === 'umstieg' || antworten[schluessel] === 'nein';
}

// Gilt die Antwort auf diese Frage noch, sodass die Seite sie zeigt und „Ändern“ sie löschen darf? Bis der Zug laut
// Plan angekommen ist. Die Weiterfahrt liegt meist nicht im Plan: Dann bis zu ihrer gemerkten Ankunft.
export function antwortFenster(schluessel, frage, lage, jetzt) {
	if (!frage || !lage) return false;
	const im = gefragteFahrt(lage.plan, schluessel, frage);
	if (im) return im.status !== 'fertig';
	return frage.art === 'weiter' && jetzt < ms(frage.ankunft);
}

// Was eine Antwort auf die Rückfrage bewirkt. Null: Die Antwort gilt nicht (unbekannte Frage oder Antwort).
// antwort: 'ja', 'nein' oder 'anders' („Anderer Zug …“).
// speichern: die Antwort, die abgelegt wird; option: die Weiterfahrt, die „Ja“ als Plan übernimmt;
// anker: wohin die Seite danach springt.
// „Ja“ auf die Weiterfahrt übernimmt sie wie „Die nehme ich“. Lässt sie sich nicht finden, wird nichts
// abgelegt: Die Frage bleibt offen, und die Reise endet mit der Ankunft dieser Weiterfahrt.
// „Anderer Zug …“ heißt: nicht in diesem Zug. Das gilt wie „Nein“, dann geht es zu den Alternativen ab dort.
export function antwortFolge(fragen, schluessel, antwort, lage) {
	const frage = fragen && Object.hasOwn(fragen, schluessel) ? fragen[schluessel] : null;
	if (!frage || !['ja', 'nein', 'anders'].includes(antwort)) return null;
	if (antwort === 'anders') return {frage, speichern: 'nein', option: null, anker: 'alternativen'};
	if (frage.art !== 'weiter' || antwort !== 'ja') return {frage, speichern: antwort, option: null};
	const option = lage ? optionInLage(lage, frage.option) ?? frage.wahl ?? null : null;
	return {frage, speichern: option ? 'ja' : null, option};
}

// Schlüssel eines Zugnamens zum Abgleich mit einer Eingabe: klein, ohne Leerzeichen; der ganze Name, der Teil vor
// „(“ und die Nummer in Klammern. „RE4 (26414)“ → re4(26414), re4, 26414. Bei Bus, Straßenbahn und U-Bahn zählt auch die
// Linie allein, wie sie am Fahrzeug steht: „Bus 932“ → bus932, 932; „Straßenbahn 4“ → straßenbahn4, 4, tram4.
const KURZ = {bus: null, straßenbahn: 'tram', 'u-bahn': 'u'};
const glatt = (text) => String(text ?? '').toLowerCase().replace(/\s+/g, '');
export function zugSchluessel(name) {
	const ganz = glatt(name);
	if (!ganz) return [];
	const teile = ganz.includes('(') ? [ganz.split('(')[0], ganz.match(/\(([^)]+)\)/)?.[1]] : [];
	const [, art, linie] = ganz.match(/^(bus|straßenbahn|u-bahn)(.+)$/) ?? [];
	if (linie) teile.push(linie, KURZ[art] && `${KURZ[art]}${linie}`);
	return [...new Set([ganz, ...teile].filter(Boolean))];
}

// Die Eingabe aus dem Feld „Anderer Zug“: getrimmt, höchstens 40 Zeichen, nach Codepunkten gekürzt und ohne
// einzelne Ersatzzeichen, damit encodeURIComponent sie immer annimmt.
const ZUG_EINGABE_MAX = 40;
export const zugEingabe = (roh) => [...String(roh ?? '').toWellFormed().trim()].slice(0, ZUG_EINGABE_MAX).join('');

// Ist die Eingabe der gefragte Zug selbst? Dann gilt sie als „Ja, drin“.
export function eingabeIstGefragterZug(frage, eingabe) {
	const gesucht = glatt(eingabe);
	return Boolean(gesucht && frage?.zug) && zugSchluessel(frage.zug).includes(gesucht);
}

// Der eingetippte Zug unter den Verbindungen ab dem Bahnhof der Frage: der erste Zug jeder Option der Lage. Sie führen
// alle zum Ziel, die Richtung stimmt damit. Derselbe erste Zug zählt einmal. Ein Treffer: die Option. Mehrere
// (Stundentakt): {mehrere: [Optionen nach Abfahrt]}, die Person wählt. Kein Treffer: null.
// fenster {seit, spaeter}: Es zählt, was zwischen seit (seitAm am Bahnhof) und jetzt + 10 min abfuhr (Echtzeit vor
// Plan). spaeter: Passt keiner hinein, gilt der nächste, der erst danach fährt (man nennt den Zug, den man nehmen wird).
// Nach „Nein“ rechnet die Lage ab „jetzt“: Ein Zug, der dort schon abgefahren ist und in dem man sitzt, fehlt in
// ihr. Deshalb zählen auch die gespeicherten Verbindungen der Suche ab diesem Bahnhof (suchen, bahnhof), sofern
// ihr erster Zug nach der eigenen Ankunft dort fuhr. suchenVorher: die Suchen von vor dem Neurechnen. Die Runde
// sucht danach ab „jetzt“ neu oder lässt den Bahnhof fallen; ein Zug, der vor längerem fuhr, steht nur noch dort.
// Kennen beide eine Verbindung, gilt die neuere. Der gefragte Zug selbst (schluessel) trifft nie. Mit Bahnhof zählen
// nur Optionen, die dort abfahren.
export function zugFinden(lage, eingabe, jetzt, {suchen = null, suchenVorher = null, bahnhof = null, schluessel = null, fenster = null} = {}) {
	const gesucht = glatt(eingabe);
	if (!gesucht || !lage) return null;
	const gefragt = schluessel ? (lage.plan ?? []).find((p) => frageSchluessel(p.zug, p.planAb) === schluessel)?.tripId : null;
	const istGefragt = (a) => Boolean(schluessel) && (frageSchluessel(a.zug, a.planAb) === schluessel || (gefragt && a.tripId === gefragt));
	const folge = (o) => o.abschnitte.map((a) => a.tripId).join('+');
	const ort = bahnhof ? {name: bahnhof?.name ?? bahnhof} : null;
	const optionen = alleOptionen(lage).filter((o) => !ort || gleicherHalt(o.ausstieg, ort));
	const bekannt = new Set(optionen.map(folge));
	// Erst zusammenführen, dann aussortieren: Sagt die neuere Suche „fällt aus“, zählt die ältere nicht.
	const roh = [...ausSuche(lage, suchen, bahnhof), ...ausSuche(lage, suchenVorher, bahnhof)]
		.filter((o) => !bekannt.has(folge(o)) && bekannt.add(folge(o)))
		.filter((o) => o.gilt).map(({gilt, ...o}) => o);
	const kandidaten = [...optionen, ...roh]
		.filter((o) => o.abschnitte?.length && !istGefragt(o.abschnitte[0]) && zugSchluessel(o.abschnitte[0].zug).includes(gesucht));
	const ab = (o) => ms(o.abschnitte[0].ab ?? o.abschnitte[0].planAb);
	const fahrt = (o) => o.abschnitte[0].tripId ?? frageSchluessel(o.abschnitte[0].zug, o.abschnitte[0].planAb);
	const zuege = kandidaten.filter((o, n) => kandidaten.findIndex((x) => fahrt(x) === fahrt(o)) === n).sort((a, b) => ab(a) - ab(b));
	let passend = fenster ? zuege.filter((o) => imFenster(o.abschnitte[0], {seit: fenster.seit, jetzt})) : zuege;
	if (!passend.length && fenster?.spaeter) passend = zuege.filter((o) => ab(o) > jetzt + FENSTER_VOR_MIN * 60000).slice(0, 1);
	return passend.length > 1 ? {mehrere: passend} : passend[0] ?? null;
}

// Die gespeicherten Verbindungen ab dem Bahnhof als Optionen, so weit „Die nehme ich“ sie braucht.
// Ohne Bewertung: Ampel und Erlaubnis sind unbekannt. gilt: nicht ausgefallen und nach der eigenen Ankunft dort
// abgefahren; aussortiert wird erst nach dem Zusammenführen.
function ausSuche(lage, suchen, bahnhof) {
	if (!bahnhof) return [];
	const halt = {name: bahnhof?.name ?? bahnhof};
	const suche = Object.values(suchen ?? {}).find((s) => gleicherHalt(s?.halt, halt));
	if (!suche) return [];
	const bekannte = (lage.plan ?? []).flatMap((p) => [p.von, p.nach]).filter(Boolean);
	const name = (id, n) => bekannte.find((h) => gleicherHalt(h, {id, name: n}))?.name ?? n;
	const seit = (lage.plan ?? []).find((p) => gleicherHalt(p.nach, suche.halt))?.an;
	return (suche.verbindungen ?? [])
		.filter((v) => v.abschnitte?.length)
		.map((v) => ({
			gilt: !v.abschnitte.some((a) => a.ausfall) && (!seit || ms(v.abschnitte[0].ab ?? v.abschnitte[0].planAb) >= ms(seit)),
			id: `${v.abschnitte.map((a) => a.tripId).join('+')}@${name(suche.halt.id, suche.halt.name)}`,
			ausstieg: {id: suche.halt.id, name: name(suche.halt.id, suche.halt.name)},
			abschnitte: v.abschnitte.map((a) => ({
				zug: a.zug, fern: a.fern, tripId: a.tripId, ...stadtFelder(a),
				von: {id: a.vonId, name: name(a.vonId, a.von)}, nach: {id: a.nachId, name: name(a.nachId, a.nach)},
				planAb: a.planAb, ab: a.ab, planAn: a.planAn, an: a.an, quelleAb: a.quelleAb ?? null,
			})),
			ankunft: ankunftAmZiel(v.abschnitte.at(-1)),
			ampel: null,
			erlaubt: null,
		}));
}

// Die Lage, auf der ein eingetippter Zug übernommen werden darf: nur die einer Runde, die nach dem Speichern der
// Antwort gerechnet und gespeichert hat. Schlug sie fehl oder wurde sie verworfen (die Reise änderte sich
// währenddessen), ist die letzte gespeicherte Lage eine von davor: null. Ebenso, wenn die Reise damit endet.
export function lageNachRunde(ergebnis) {
	if (!ergebnis || ergebnis.verworfen || ergebnis.beendet || !ergebnis.lage) return null;
	return ergebnis.lage;
}
