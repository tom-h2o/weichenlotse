// Die gebuchte Fahrt für den Rückblick: Die Runde führt sie bis zum Ende mit, mit ihren Zeiten, Umstiegen und der
// Stelle, an der sie gerissen wäre (Bruchstelle). Rein: ohne Netz und Datenbank.
import {abschnittLage, abweichungVomGebuchten, umstiegLage} from './lage.js';
import {frageSchluessel} from './rueckfrage.js';
import {minuten, mitFuss} from './zeit.js';
import {ankunftAmZiel, wartetIn} from './meile.js';
import {stadtFelder, fussZwischen} from './verkehr.js';

const ms = (t) => new Date(t).getTime();
const ort = (h) => h ? {id: h.id ?? null, name: h.name} : null;
const echt = (quelle) => Boolean(quelle) && quelle !== 'fahrplan';
const gleicherZug = (a, b) => Boolean(a && b) && a.zug === b.zug && a.planAb === b.planAb;
// Fährt nie ab: ausgefallen, ohne Halt, an dem man noch aussteigen könnte (dann fuhr er ja).
export const faehrtNie = (p) => p.ausfall && !p.haltFehlt && !p.ersatz;

// Ein Zug der gebuchten Fahrt, aus einem Eintrag von lage.plan bzw. lage.gebucht.zuege. Endet der Zug unterwegs (sein
// Ausstieg fällt aus, der Einstieg nicht), steigt man am letzten Halt davor aus, den er bediente: wie bei „hält nicht“,
// für das abschnittLage (lage.js) diesen Halt als ersatz bestimmt.
function zugVon(p) {
	const h = p.halte ?? [];
	const unterwegs = p.ausfall && !p.haltFehlt && h.length > 1 && !h[0].ausfall && h.at(-1).ausfall
		? h.slice(1, -1).filter((x) => !x.ausfall).at(-1) : null;
	return {
		zug: p.zug, tripId: p.tripId ?? null, ...stadtFelder(p), von: p.von, nach: p.nach,
		planAb: p.planAb, ab: p.ab ?? p.planAb, planAn: p.planAn, an: p.an ?? p.planAn,
		quelleAb: p.quelleAb ?? 'fahrplan', quelleAn: p.quelleAn ?? 'fahrplan',
		ausfall: Boolean(p.ausfall), haltFehlt: Boolean(p.haltFehlt),
		ersatz: p.ersatz ?? (unterwegs ? {id: unterwegs.id ?? null, name: unterwegs.name, an: unterwegs.an} : null),
	};
}

// Ist eine Zeit nicht in dieser Runde als echt bestätigt, steht sie so lange danach fest: Dann kommt nichts Besseres mehr.
export const GNADENFRIST_MIN = 60;
const nachFrist = (zeit, jetzt) => ms(zeit) + GNADENFRIST_MIN * 60000 <= jetzt;

// Der Zug dieser Runde, mit dem, was schon feststeht. daten: Die Runde hatte einen Zuglauf mit Ein- und Ausstieg; ohne
// ihn gilt das zuletzt Bekannte, ein gemeldeter Ausfall kommt hinzu. Eine Zeit, die schon vorbei war und aus echten
// Daten stammte, bleibt, wenn die Quelle später nur noch den Fahrplan kennt (Transitous verliert die Echtzeit Stunden
// später oft).
// Fest wird eine Zeit nur durch die Quelle dieser Runde: echt (Bahn, Transitous, geschätzt) und schon vorbei. Eine
// behaltene Zeit aus früheren Runden kann eine Vorhersage gewesen sein; sie steht erst nach der Gnadenfrist fest.
// Ankunft und Abfahrt stehen je für sich fest: fest (die Ankunft bzw. der Ausfall; danach bleibt der Zug, wie er war)
// und abFest (die Abfahrt, nach der der Umstieg in ihn beurteilt wird; danach bleibt sie). Eine bestätigte Ankunft
// sagt nichts über die Abfahrt. Ein Ausfall (ausfall, haltFehlt, ersatz) steht fest, wenn die Quelle dieser Runde ihn
// meldet und die Zeit am Ersatzhalt bzw. am Einstieg vorbei ist, sonst ebenso nach der Gnadenfrist. Fährt der Zug nie,
// gibt es keine Abfahrt abzuwarten: Mit dem Ausfall steht auch sie fest.
function zugFortfuehren(alt, neu, daten, jetzt) {
	const gleich = gleicherZug(alt, neu);
	if (gleich && alt.fest && alt.abFest) return alt;
	let z = !gleich || daten ? {...neu}
		: {...alt, ausfall: alt.ausfall || neu.ausfall, haltFehlt: alt.haltFehlt || neu.haltFehlt, ersatz: alt.ersatz ?? neu.ersatz};
	if (gleich) {
		if (alt.abFest || (!echt(z.quelleAb) && echt(alt.quelleAb) && ms(alt.ab) <= jetzt)) Object.assign(z, {ab: alt.ab, quelleAb: alt.quelleAb});
		if (!echt(z.quelleAn) && echt(alt.quelleAn) && ms(alt.an) <= jetzt) Object.assign(z, {an: alt.an, quelleAn: alt.quelleAn});
	}
	const bestaetigt = (zeit, quelle) => daten && echt(quelle) && ms(zeit) <= jetzt;
	let fest;
	// Steht nur die Ankunft fest, bleibt alles andere, wie es war; allein die Abfahrt kann sich noch ändern.
	if (gleich && alt.fest) [z, fest] = [{...alt, ab: z.ab, quelleAb: z.quelleAb}, true];
	else if (z.ausfall || z.haltFehlt) {
		const zeit = z.ersatz?.an ?? z.ab;
		fest = ((neu.ausfall || neu.haltFehlt) && ms(zeit) <= jetzt) || nachFrist(zeit, jetzt);
	} else fest = bestaetigt(neu.an, neu.quelleAn) || nachFrist(z.an, jetzt);
	const abFest = Boolean(gleich && alt.abFest) || (faehrtNie(z) ? fest : bestaetigt(neu.ab, neu.quelleAb) || nachFrist(z.ab, jetzt));
	return {...z, fest, abFest};
}

// Ein Umstieg als Zeile, bewertet wie auf der Reiseseite (umstiegLage). Fest, wenn beide Seiten feststehen, nach denen
// er beurteilt wird: die Ankunft davor und die Abfahrt danach. gehalten: nach der Antwort, sonst erst, wenn er feststeht.
function umstiegZeile(p, n, jetzt, antwort = null) {
	// Endet der Anschluss erst unterwegs, fährt er hier ab: Der Umstieg zählt nach seinem Puffer.
	const u = umstiegLage(p, n.ersatz ? {...n, ausfall: false} : n, jetzt, 0, antwort);
	const fest = p.fest && n.abFest;
	return {
		bahnhof: ort(u.bahnhof), planMin: minuten(n.planAb, mitFuss(p.planAn, fussZwischen(p, n))), istMin: u.pufferMin, ...(u.fussMin ? {fussMin: u.fussMin} : {}), stufe: u.stufeOhneTrend,
		gehalten: antwort ? antwort === 'ja' : fest ? u.stufeOhneTrend !== 'nicht_erreichbar' : null,
		fest,
	};
}

// Der erste gebuchte Abschnitt, an dem die Fahrt nicht weitergegangen wäre. Offen, solange es nicht feststeht. Sie folgt
// allein aus den Zeilen der Züge und Umstiege, damit beide immer dasselbe sagen.
function bruchstelle(zuege, umstiege, jetzt) {
	for (let i = 0; i < zuege.length; i++) {
		const p = zuege[i];
		if (p.ausfall || p.haltFehlt) {
			// Fuhr der Zug, steigt man am letzten bedienten Halt aus. Fuhr er nie, steht man am Einstieg: ab seiner Abfahrt,
			// frühestens aber ab der Ankunft des Zugs davor.
			const davor = i > 0 ? zuege[i - 1].an : null;
			const bei = p.ersatz ?? {...wartetIn(zuege, i), an: davor && ms(davor) > ms(p.ab) ? davor : p.ab};
			return {index: i, art: 'ausfall', bahnhof: ort(bei), ab: bei.an, offen: ms(bei.an) > jetzt};
		}
		const u = umstiege[i];
		const reisst = u && (u.gehalten === false || (u.gehalten == null && u.stufe === 'nicht_erreichbar'));
		// Fährt der Anschluss nie, ist das sein Ausfall, nicht der Umstieg: im nächsten Durchlauf.
		if (reisst && !faehrtNie(zuege[i + 1])) return {index: i + 1, art: 'umstieg', bahnhof: u.bahnhof, ab: p.an, offen: !u.fest};
	}
	return null;
}

// Führt den Eintrag der gebuchten Fahrt eine Runde weiter. Ohne Wechsel ist der Plan der Runde die gebuchte Fahrt
// (lage.plan), nach einem Wechsel zählt lage.gebucht. Ohne beides: die gebuchten Züge laut Fahrplan. Was der Aufrufer
// setzt (weiter, suchen, ohneSuche), bleibt.
// antworten: {frageSchluessel: 'ja' | 'nein' | 'anders'} – „anders“ („Anderer Zug …“) steht in zustand.antworten als
// „nein“ und muss vom Aufrufer aus dem Protokoll (Vermerk „antwort“ mit anders) kommen. Antworten zählen nur für
// Umstiege vor dem ersten Wechsel: „ja“ hält, „nein“ reißt, „anders“ lässt die Daten entscheiden.
// Das Urteil bleibt, wo es fällt: Ein Zug steht fest, wenn die Quelle dieser Runde seine Ankunft als echt und vorbei
// bestätigt (bzw. seinen Ausfall meldet und dessen Zeit vorbei ist), sonst nach der Gnadenfrist (zugFortfuehren). Ein
// Umstieg steht fest, wenn der ankommende Zug feststeht und die Abfahrt des nächsten ebenso. Was feststeht (fest: true),
// ändert spätere Daten nicht mehr; nur eine Antwort auf die Rückfrage schlägt auch dann die Daten. Die Bruchstelle folgt aus
// diesen Zeilen: Eine offene verschwindet, wenn die Daten besser werden, eine feste bleibt.
export function gebuchtFortfuehren(vorher, {reise, lage, antworten = {}, jetzt}) {
	if (vorher?.fertig) return vorher;
	const ursprung = reise.planUrsprung?.length ? reise.planUrsprung : reise.abschnitte;
	const abweichung = reise.planUrsprung?.length ? abweichungVomGebuchten(reise.abschnitte, reise.planUrsprung) : -1;
	const quelle = abweichung < 0 ? lage?.plan : lage?.gebucht?.zuege;
	const roh = quelle?.length === ursprung.length ? quelle : ursprung;
	const alt = vorher?.zuege?.length === roh.length ? vorher : null;
	const umstiegWarFest = (i) => Boolean(alt?.umstiege?.[i]?.fest && gleicherZug(alt.zuege[i], roh[i]) && gleicherZug(alt.zuege[i + 1], roh[i + 1]));
	const zuege = roh.map((p, i) => zugFortfuehren(alt?.zuege[i], zugVon(p), Boolean(p.gefunden), jetzt));

	const zaehlt = (i) => abweichung < 0 || i < abweichung;
	const umstiege = zuege.slice(0, -1).map((p, i) => {
		const n = zuege[i + 1];
		const a = zaehlt(i) ? antworten?.[frageSchluessel(n.zug, n.planAb)] : null;
		const antwort = a === 'ja' || a === 'nein' ? a : null;
		return !antwort && umstiegWarFest(i) ? alt.umstiege[i] : umstiegZeile(p, n, jetzt, antwort);
	});
	return {
		zuege,
		umstiege,
		abweichung,
		bruch: bruchstelle(zuege, umstiege, jetzt),
		weiter: vorher?.weiter ?? null,
		suchen: vorher?.suchen ?? 0,
		...(vorher?.ohneSuche ? {ohneSuche: true} : {}),
		fertig: false,
	};
}

// Wo und ab wann die nächste Verbindung gesucht wird: an einer festen Bruchstelle, wenn man die gebuchte Fahrt vor ihr
// verlassen hat oder an ihr gewechselt ist. Ist man auf ihr geblieben und gestrandet, ist der eigene Weg die Antwort.
export function suchPunkt(eintrag) {
	const b = eintrag?.bruch;
	if (!b || b.offen || eintrag.abweichung < 0 || eintrag.abweichung > b.index) return null;
	return {index: b.index, halt: b.bahnhof, ab: b.ab};
}

// ---------- Weiterkommen ab der Bruchstelle ----------

// Je Reise höchstens eine Suche an der Bruchstelle plus eine Wiederholung, wenn die Quelle nicht antwortet.
export const SUCHEN_HOECHSTENS = 2;
const halt = (name, id) => ({id: id ?? null, name});
const suchSchluessel = (punkt) => ({index: punkt.index, halt: punkt.halt?.id ?? punkt.halt?.name ?? null, ab: punkt.ab});

// Die Verbindung, mit der man ab der Bruchstelle weitergekommen wäre: die früheste Ankunft unter den Verbindungen
// (Format von verbindungen() in quellen.js), deren erster Zug nicht vor punkt.ab abfährt (mit Verspätung). Nach einer
// Bruchstelle ist die Zugbindung aufgehoben: Das Ticket schränkt nicht ein
// (bei „Nur Nahverkehr“ sucht die Runde schon ohne Fernzüge). Gemeldete Ausfälle scheiden aus.
// punkt: suchPunkt(eintrag); er steht in fuer, damit ein Weiterkommen für eine andere Bruchstelle nicht zählt.
// ziel: das gesuchte Ziel ({id, name}); es steht als fuer.ziel dabei. Der letzte Zug kann an einem Halt daneben enden
// (Fußwege fallen in verbindungen() weg), deshalb zählt für ein geändertes Ziel fuer.ziel, nicht sein Ausstieg.
// Die Züge haben die Form der gebuchten (zugVon); ihre Umstiege bewertet erst weiterFortfuehren.
// gueltig: welche Verbindungen auf der letzten Meile zählen (meileErlaubt); ohne sie jede.
export function weiterWaehlen(verbindungen, punkt, ziel = null, gueltig = () => true) {
	if (!punkt?.ab) return null;
	const ab = (a) => a.ab ?? a.planAb;
	const an = (v) => ms(ankunftAmZiel(v.abschnitte.at(-1)));
	const moeglich = (verbindungen ?? []).filter((v) => v.abschnitte?.length && !v.abschnitte.some((a) => a.ausfall)
		&& ms(ab(v.abschnitte[0])) >= ms(mitFuss(punkt.ab, v.abschnitte[0].fussMin)) && gueltig(v));
	const beste = moeglich.reduce((b, v) => !b || an(v) < an(b) ? v : b, null);
	if (!beste) return null;
	const abschnitte = beste.abschnitte.map((a) => {
		const quelle = a.echtzeit ? 'transitous' : 'fahrplan';
		return {
			zug: a.zug, tripId: a.tripId ?? null, ...stadtFelder(a), von: halt(a.von, a.vonId), nach: halt(a.nach, a.nachId),
			planAb: a.planAb, ab: ab(a), planAn: a.planAn, an: a.an ?? a.planAn, quelleAb: quelle, quelleAn: quelle,
			ausfall: false, haltFehlt: false, ersatz: null, fest: false, abFest: false,
		};
	});
	return {fuer: {...suchSchluessel(punkt), ziel: ort(ziel)}, abschnitte, umstiege: [], ankunft: ankunftAmZiel(abschnitte.at(-1)), unbestimmt: false, angekommen: false};
}

// Führt das Weiterkommen eine Runde weiter, mit allen Zügen und Umstiegen, nach denselben Regeln wie die gebuchte
// Fahrt (zugFortfuehren, umstiegZeile): Fest wird nur, was die Quelle dieser Runde als echt und vorbei bestätigt, sonst
// nach der Gnadenfrist; was fest ist, bleibt. laeufe: Zuglauf je Abschnitt (zuglauf() in quellen.js) oder null.
// unbestimmt: Ein Zug fällt fest aus (auch unterwegs oder ohne Halt am Ausstieg), oder ein Umstieg ist fest gerissen.
// Ein nur angekündigter Ausfall zählt noch nicht: Fährt der Zug doch, geht es weiter (wie eine offene Bruchstelle). Dann gibt es keine weitere Suche: Eine Ankunft ließe sich nicht ehrlich bestimmen.
// angekommen: Die Ankunft des letzten Zugs und alle Umstiege stehen fest. Danach bleibt das Weiterkommen, wie es ist.
export function weiterFortfuehren(weiter, laeufe, jetzt) {
	if (!weiter || weiter.unbestimmt || weiter.angekommen) return weiter;
	const abschnitte = weiter.abschnitte.map((alt, i) => {
		const neu = abschnittLage(alt, laeufe?.[i] ?? null, jetzt);
		return zugFortfuehren(alt, zugVon(neu), Boolean(neu.gefunden), jetzt);
	});
	const umstiege = abschnitte.slice(0, -1).map((p, i) => weiter.umstiege?.[i]?.fest ? weiter.umstiege[i] : umstiegZeile(p, abschnitte[i + 1], jetzt));
	const letzter = abschnitte.at(-1);
	const unbestimmt = abschnitte.some((z) => (z.ausfall || z.haltFehlt) && z.fest) || umstiege.some((u) => u.gehalten === false);
	return {
		...weiter, abschnitte, umstiege, ankunft: ankunftAmZiel(letzter), unbestimmt,
		angekommen: !unbestimmt && letzter.fest && umstiege.every((u) => u.fest),
	};
}

// Zählt das Weiterkommen des Eintrags? Nur an einer festen Bruchstelle, an der gesucht wird, und nur, wenn es für
// genau diesen Suchpunkt gewählt wurde (gleiche Stelle, gleicher Halt, gleiche Zeit). Sonst gilt es als nicht da.
export function weiterGilt(eintrag) {
	const w = eintrag?.weiter, punkt = suchPunkt(eintrag);
	if (!w?.fuer || !punkt) return false;
	const s = suchSchluessel(punkt);
	return w.fuer.index === s.index && w.fuer.halt === s.halt && w.fuer.ab === s.ab;
}

// ---------- Ankunft mit der gebuchten Fahrt und Vergleich ----------

// Wann man mit der gebuchten Fahrt angekommen wäre: {zeit, quelle, unbestimmt, offen, eigenerWeg}.
// - Ohne Bruchstelle: die Ankunft ihres letzten Zugs; offen, bis sie und alle Umstiege feststehen.
// - Bruchstelle offen: offen.
// - Bruchstelle fest, auf der gebuchten Fahrt geblieben (kein suchPunkt): eigenerWeg, der tatsächliche Weg ist die Antwort.
// - Sonst die Ankunft des Weiterkommens (weiterGilt); unbestimmt, wenn es riss oder fiel aus. Ohne Weiterkommen:
//   unbestimmt, wenn keine Suche mehr kommt (SUCHEN_HOECHSTENS erreicht, oder eintrag.ohneSuche: Tagesbudget aufgebraucht,
//   Suche fand nichts), sonst offen.
// Ist der Eintrag abgeschlossen (fertig, etwa nach der Obergrenze), ist nichts mehr offen: Es gilt das Bekannte, ohne
// bekannte Zeit ist die Ankunft unbestimmt.
export function gebuchtAnkunft(eintrag) {
	if (!eintrag) return null;
	const a = ankunftOhneAbschluss(eintrag);
	if (!eintrag.fertig || !a.offen) return a;
	return {...a, offen: false, unbestimmt: a.zeit == null};
}

function ankunftOhneAbschluss(eintrag) {
	const leer = {zeit: null, quelle: null, unbestimmt: false, offen: false, eigenerWeg: false};
	const b = eintrag.bruch;
	if (!b) {
		const letzter = eintrag.zuege.at(-1);
		return {...leer, zeit: ankunftAmZiel(letzter), quelle: letzter.quelleAn, offen: !letzter.fest || eintrag.umstiege.some((u) => !u.fest)};
	}
	if (b.offen) return {...leer, offen: true};
	if (!suchPunkt(eintrag)) return {...leer, eigenerWeg: true};
	if (weiterGilt(eintrag)) {
		const w = eintrag.weiter;
		if (w.unbestimmt) return {...leer, unbestimmt: true};
		return {...leer, zeit: w.ankunft, quelle: w.abschnitte.at(-1).quelleAn, offen: !w.angekommen};
	}
	const keineSucheMehr = Boolean(eintrag.ohneSuche) || (eintrag.suchen ?? 0) >= SUCHEN_HOECHSTENS;
	return keineSucheMehr ? {...leer, unbestimmt: true} : {...leer, offen: true};
}

// Der Eintrag ist abgeschlossen, wenn die Ankunft mit der gebuchten Fahrt feststeht (angekommen, unbestimmt oder der
// eigene Weg) oder die Obergrenze schluss (Zeitpunkt in ms) überschritten ist.
export function gebuchtFertig(eintrag, jetzt, schluss) {
	return jetzt > schluss || !(gebuchtAnkunft(eintrag)?.offen ?? false);
}

// Ist die Reise für die Person zu Ende? Mit ihrer Ankunft (zustand.eigeneReiseFertig, gesetzt von der Runde), auch wenn
// die Runden im Hintergrund noch die gebuchte Fahrt zu Ende verfolgen und die Reise deshalb noch nicht beendet ist.
export const fuerDichBeendet = (reise) => reise?.status === 'beendet' || Boolean(reise?.zustand?.eigeneReiseFertig);

// Gebuchte gegen tatsächliche Ankunft: nur, wenn man von der gebuchten Fahrt abgewichen ist und beide Ankünfte
// feststehen. diffMin = tatsächlich − gebucht (negativ: Durch das Umplanen war man früher da). angenommen: Die
// tatsächliche Ankunft ist nur angenommen, nicht bestätigt.
export function vergleich(eintrag, ankunft, angenommen) {
	const g = gebuchtAnkunft(eintrag);
	if (!g || eintrag.abweichung < 0 || !ankunft || g.offen || g.zeit == null) return null;
	return {gebucht: g.zeit, tatsaechlich: ankunft, diffMin: minuten(ankunft, g.zeit), angenommen: Boolean(angenommen)};
}
