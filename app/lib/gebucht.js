// Die gebuchte Fahrt für den Rückblick: Die Runde führt sie bis zum Ende mit, mit ihren Zeiten, Umstiegen und der
// Stelle, an der sie gerissen wäre (Bruchstelle). Rein: ohne Netz und Datenbank.
import {abweichungVomGebuchten, umstiegLage} from './lage.js';
import {frageSchluessel} from './rueckfrage.js';
import {minuten} from './zeit.js';

const ms = (t) => new Date(t).getTime();
const ort = (h) => h ? {id: h.id ?? null, name: h.name} : null;
const echt = (quelle) => Boolean(quelle) && quelle !== 'fahrplan';
const gleicherZug = (a, b) => Boolean(a && b) && a.zug === b.zug && a.planAb === b.planAb;
// Fährt nie ab: ausgefallen, ohne Halt, an dem man noch aussteigen könnte (dann fuhr er ja).
const faehrtNie = (p) => p.ausfall && !p.haltFehlt && !p.ersatz;

// Ein Zug der gebuchten Fahrt, aus einem Eintrag von lage.plan bzw. lage.gebucht.zuege. Endet der Zug unterwegs (sein
// Ausstieg fällt aus, der Einstieg nicht), steigt man am letzten Halt davor aus, den er bediente: wie bei „hält nicht“,
// für das abschnittLage (lage.js) diesen Halt als ersatz bestimmt.
function zugVon(p) {
	const h = p.halte ?? [];
	const unterwegs = p.ausfall && !p.haltFehlt && h.length > 1 && !h[0].ausfall && h.at(-1).ausfall
		? h.slice(1, -1).filter((x) => !x.ausfall).at(-1) : null;
	return {
		zug: p.zug, tripId: p.tripId ?? null, von: p.von, nach: p.nach,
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

// Der erste gebuchte Abschnitt, an dem die Fahrt nicht weitergegangen wäre. Offen, solange es nicht feststeht. Sie folgt
// allein aus den Zeilen der Züge und Umstiege, damit beide immer dasselbe sagen.
function bruchstelle(zuege, umstiege, jetzt) {
	for (let i = 0; i < zuege.length; i++) {
		const p = zuege[i];
		if (p.ausfall || p.haltFehlt) {
			// Fuhr der Zug, steigt man am letzten bedienten Halt aus. Fuhr er nie, steht man am Einstieg: ab seiner Abfahrt,
			// frühestens aber ab der Ankunft des Zugs davor.
			const davor = i > 0 ? zuege[i - 1].an : null;
			const bei = p.ersatz ?? {...p.von, an: davor && ms(davor) > ms(p.ab) ? davor : p.ab};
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
// (lage.plan), nach einem Wechsel zählt lage.gebucht. Ohne beides: die gebuchten Züge laut Fahrplan.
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
		if (!antwort && umstiegWarFest(i)) return alt.umstiege[i];
		// Endet der Anschluss erst unterwegs, fährt er hier ab: Der Umstieg zählt nach seinem Puffer.
		const u = umstiegLage(p, n.ersatz ? {...n, ausfall: false} : n, jetzt, 0, antwort);
		// Fest, wenn beide Seiten feststehen, nach denen er beurteilt wird: die Ankunft davor und die Abfahrt danach.
		const fest = p.fest && n.abFest;
		return {
			bahnhof: ort(u.bahnhof), planMin: minuten(n.planAb, p.planAn), istMin: u.pufferMin, stufe: u.stufeOhneTrend,
			gehalten: antwort ? antwort === 'ja' : fest ? u.stufeOhneTrend !== 'nicht_erreichbar' : null,
			fest,
		};
	});
	return {
		zuege,
		umstiege,
		abweichung,
		bruch: bruchstelle(zuege, umstiege, jetzt),
		weiter: vorher?.weiter ?? null,
		suchen: vorher?.suchen ?? 0,
		fertig: false,
	};
}

// Wo und ab wann die nächste Verbindung gesucht wird: an einer festen Bruchstelle, wenn man die gebuchte Fahrt vor ihr
// verlassen hat oder an ihr gewechselt ist. Ist man auf ihr geblieben und gestrandet, ist der eigene Weg die Antwort.
export function suchPunkt(eintrag) {
	const b = eintrag?.bruch;
	if (!b || b.offen || eintrag.abweichung < 0 || eintrag.abweichung > b.index) return null;
	return {halt: b.bahnhof, ab: b.ab};
}
