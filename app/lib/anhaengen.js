// Züge vor den Start oder hinter das Ziel einer Reise hängen, etwa ein Stück mit dem
// Deutschland-Ticket, das im geteilten Text fehlte. Angehängte Züge stehen nie auf dem Ticket.
import {gleicherHalt} from './quellen.js';
import {fuerDichBeendet} from './gebucht.js';
import {istStadt, artAus, stadtFelder, satz} from './verkehr.js';
import {ankunftAmZiel, planAnkunft, nurAmEnde, uebergabe, zugteil, FUSS_AM_ENDE_BIS_MIN} from './meile.js';
import {mitFuss} from './zeit.js';
import {nurNahverkehr} from './ticket.js';

const SEITEN = new Set(['davor', 'danach']);
const gueltig = (iso) => typeof iso === 'string' && !Number.isNaN(Date.parse(iso));
const ms = (iso) => new Date(iso).getTime();

const ARTEN = new Set(['BUS', 'TRAM', 'SUBWAY'].map(artAus));
const ganzeMinuten = (m) => Number.isInteger(m) && m > 0 && m < 1000 ? m : null;
const ORT = /^-?\d{1,3}(\.\d+)?,-?\d{1,3}(\.\d+)?$/;
const istOrt = (ort) => typeof ort === 'string' && ORT.test(ort) && Math.abs(ort.split(',')[0]) <= 90 && Math.abs(ort.split(',')[1]) <= 180;
const mitOrt = (h, ort) => istOrt(ort) ? {...h, ort} : h;

// Ein Abschnitt aus verbindungen() im Format der gespeicherten Reise. Er kommt über das Formular zurück: Art und
// Fußwege gelten nur, wenn sie eine sein können. meile: Die Verbindung hat einen Bus oder endet mit einem Fußweg; dann
// behalten die Halte ihre Koordinaten für spätere Suchen (suchOrt).
export function ausSuche(a, {meile = false} = {}) {
	const art = ARTEN.has(a.art) ? a.art : null;
	const halt = (id, name, ort) => meile ? mitOrt({id: id ?? null, name}, ort) : {id: id ?? null, name};
	return {
		zug: a.zug, zugLang: a.zug, fern: !art && Boolean(a.fern), tripId: a.tripId ?? null, richtung: null,
		...stadtFelder({art, fussMin: ganzeMinuten(a.fussMin), fussDanachMin: ganzeMinuten(a.fussDanachMin)}),
		von: halt(a.vonId, a.von, a.vonOrt), nach: halt(a.nachId, a.nach, a.nachOrt),
		planAb: a.planAb, planAn: a.planAn, gleisAb: null, gleisAn: null,
		aufTicket: false, angehaengt: true,
	};
}

// Eine ganze Verbindung der Suche.
export function verbindungAusSuche(roh) {
	const meile = roh.some((a) => istStadt(a) || a?.fussDanachMin > 0);
	return roh.map((a) => ausSuche(a, {meile}));
}

// Die Suchen hinter dem Ziel: [{von, optionen}] für verbindungen(). Züge ab der Halt-ID wie immer; dazu eine mit Bussen ab
// den Koordinaten, damit der Weg zur Haltestelle mitkommt (ab Koordinaten fehlten sonst Züge der nächsten Minuten).
// Endet die Reise schon mit einem Bus, kommt nur noch Bus, Straßenbahn oder U-Bahn in Frage.
export function danachSuchen(reise, ziel, {nurNah = false, ort = null} = {}) {
	const start = reise.zielHalt, von = start.ort ?? ort ?? start.id;
	if (istStadt(reise.abschnitte.at(-1))) return [{von, optionen: {nurStadt: true, start, ziel}}];
	return [{von: start.id, optionen: {nurNah, wege: true, start, ziel}}, {von, optionen: {nurNah, mitBus: true, start, ziel}}];
}

// Die Treffer mehrerer Suchen: jede Verbindung einmal, die früheste Ankunft zuerst.
export function zusammen(listen, anzahl) {
	const einmal = new Map();
	for (const v of listen.flat()) {
		const schluessel = v.abschnitte.map((a) => `${a.tripId}@${a.vonId}>${a.nachId}`).join('+');
		if (!einmal.has(schluessel)) einmal.set(schluessel, v);
	}
	const an = (v) => ms(ankunftAmZiel(v.abschnitte.at(-1)));
	return [...einmal.values()].sort((a, b) => an(a) - an(b) || ms(b.abschnitte[0].planAb) - ms(a.abschnitte[0].planAb)).slice(0, anzahl);
}

// Ist der erste Zug einer gesuchten Verbindung (Format von verbindungen()) schon weg? Mit Echtzeit, wenn bekannt:
// Ein verspäteter Zug ist noch erreichbar.
export function schonAbgefahren(roh, jetzt = Date.now()) {
	const a = roh?.[0];
	if (!a) return false;
	const ab = a.ab ?? a.planAb;
	return gueltig(ab) && ms(ab) < jetzt;
}

// Wo das Ticket beginnt und endet: zwischen den angehängten Stücken, bis zum letzten Zug mit Haken.
export function ticketGrenzen(abschnitte) {
	const iStart = abschnitte.findIndex((a) => !a.angehaengt);
	const eigene = abschnitte.filter((a) => !a.angehaengt);
	const ende = abschnitte.filter((a) => a.aufTicket && !a.angehaengt).at(-1) ?? eigene.at(-1) ?? abschnitte.at(-1);
	const letzter = abschnitte.at(-1);
	return {
		start: iStart > 0 ? abschnitte[iStart].von : null,
		ziel: ende === letzter || gleicherHalt(ende.nach, letzter.nach) ? null : ende.nach,
		planAn: ende.planAn,
	};
}

// Passt die Verbindung an dieses Ende der Reise? Liefert einen Fehlertext oder null.
export function pruefeVerbindung(reise, seite, abschnitte) {
	if (!SEITEN.has(seite)) return 'Unbekannte Seite.';
	if (!Array.isArray(abschnitte) || !abschnitte.length) return 'Keine Verbindung gewählt.';
	if (nurNahverkehr(reise) && abschnitte.some((x) => x?.fern)) return 'Mit „Nur Nahverkehr“ lässt sich kein Fernzug anhängen.';
	if (abschnitte.some((a) => !a?.tripId || !gueltig(a.planAb) || !gueltig(a.planAn) || !a.von?.name || !a.nach?.name)) {
		return 'Die Verbindung ist unvollständig.';
	}
	if (seite === 'danach') {
		const erster = abschnitte[0], letzter = reise.abschnitte.at(-1);
		// Zum Bus führt ein Fußweg an eine andere Haltestelle; ein Zug fährt im Bahnhof selbst ab.
		if (!gleicherHalt(erster.von, reise.zielHalt) && !(istStadt(erster) && erster.fussMin > 0)) return satz(`Die Verbindung beginnt nicht in ${reise.zielHalt.name}.`);
		if (!nurAmEnde([...(istStadt(letzter) ? [letzter] : []), ...abschnitte])) {
			return abschnitte.at(-1).fussDanachMin > FUSS_AM_ENDE_BIS_MIN ? 'Der Fußweg am Ende ist zu lang.' : 'Nach einem Bus, einer Straßenbahn oder U-Bahn lässt sich kein Zug mehr anhängen.';
		}
		if (ms(erster.planAb) < ms(mitFuss(planAnkunft(letzter), erster.fussMin))) return istStadt(letzter) || istStadt(erster) ? `Die Verbindung fährt ab, bevor du in ${erster.von.name} bist.` : 'Die Verbindung fährt ab, bevor der letzte Zug ankommt.';
	} else {
		if (abschnitte.some((a) => istStadt(a) || a.fussMin || a.fussDanachMin)) return 'Vorn lassen sich nur Züge anhängen.';
		if (!gleicherHalt(abschnitte.at(-1).nach, reise.startHalt)) return `Die Verbindung endet nicht in ${reise.startHalt.name}.`;
		if (ms(abschnitte.at(-1).planAn) > ms(reise.abschnitte[0].planAb)) return 'Die Verbindung kommt erst an, wenn der erste Zug schon fährt.';
	}
	return null;
}

// Das Ticket bleibt, wie es ist: Anhängen verschiebt nur seine Grenze zum angehängten Stück. Seine Planankunft ist die
// gebuchte, auch wenn inzwischen eine Alternative gewählt ist: Gegen sie rechnen Zugbindung und Entschädigung.
function ticketNach(reise, seite, art, abschnitte) {
	const t = reise.ticket;
	// „Nur Nahverkehr“ deckt das angehängte Stück mit.
	if (nurNahverkehr(reise)) return t;
	if (art === 'anhaengen') {
		return seite === 'danach'
			? {...t, ziel: t.ziel ?? reise.zielHalt, planAn: t.planAn ?? (reise.planUrsprung ?? reise.abschnitte).at(-1).planAn}
			: {...t, start: t.start ?? reise.startHalt};
	}
	return seite === 'danach'
		? {...t, ziel: t.ziel && gleicherHalt(t.ziel, abschnitte.at(-1).nach) ? null : t.ziel}
		: {...t, start: null};
}

// zielHalt: das neue Ziel, wenn vom letzten Ausstieg noch ein Fußweg dorthin führt.
function ergebnis(reise, abschnitte, planUrsprung, seite, art, ziel = null) {
	const erster = abschnitte[0], letzter = abschnitte.at(-1);
	const startHalt = seite === 'davor' ? erster.von : reise.startHalt;
	const zielHalt = seite === 'danach' ? ziel ?? letzter.nach : reise.zielHalt;
	return {
		daten: {abschnitte, startHalt, zielHalt, planUrsprung, ticket: ticketNach(reise, seite, art, abschnitte)},
		spalten: {
			start: startHalt.name, ziel: zielHalt.name,
			abfahrt: seite === 'davor' ? erster.planAb : reise.abfahrt,
			ankunft: seite === 'danach' ? planAnkunft(planUrsprung.at(-1)) : reise.ankunft,
		},
	};
}

// Die Auskunft nennt Bahnhöfe teils nur „Hauptbahnhof“: Bekannte Halte der Reise behalten ihren
// Namen, das neue Ende bekommt den Namen, den die Person gewählt hat, wenn er dazu passt.
function benennen(abschnitte, bekannte) {
	const name = (h) => ({...h, name: bekannte.find((b) => b?.name && gleicherHalt(b, h))?.name ?? h.name});
	return abschnitte.map((a) => ({...a, von: name(a.von), nach: name(a.nach)}));
}

// Das gewählte Ziel aus dem Formular: {id, name, ort}. null, wenn etwas fehlt.
export function zielAusFormular({id, name, ort}) {
	const text = (x) => String(x ?? '').trim();
	return text(id) && text(name) && text(id).length <= 200 ? mitOrt({id: text(id), name: text(name).slice(0, 120)}, text(ort)) : null;
}

// abschnitte: schon im gespeicherten Format (ausSuche). endName: der Name des gewählten Bahnhofs. ziel: die gewählte
// Haltestelle {id, name, ort}; sie bleibt das Ziel der Reise, wenn der letzte Bus woanders hält und ein Fußweg folgt.
export function anhaengen(reise, seite, abschnitte, endName = null, ziel = null) {
	const ende = seite === 'danach' ? abschnitte.at(-1)?.nach : abschnitte[0]?.von;
	const gewaehlt = endName && ende && gleicherHalt({name: endName}, {name: ende.name}) ? [{...ende, name: endName}] : [];
	const bekannte = [reise.startHalt, reise.zielHalt, ...reise.abschnitte.flatMap((a) => [a.von, a.nach]), ...gewaehlt];
	const neu = benennen(abschnitte, bekannte).map((a) => ({...a, aufTicket: false, angehaengt: true}));
	const ursprung = reise.planUrsprung ?? reise.abschnitte;
	return seite === 'davor'
		? ergebnis(reise, [...neu, ...reise.abschnitte], [...neu, ...ursprung], seite, 'anhaengen')
		: ergebnis(reise, [...reise.abschnitte, ...neu], [...ursprung, ...neu], seite, 'anhaengen', neu.at(-1).fussDanachMin ? ziel : null);
}

// Wie viele angehängte Züge an diesem Ende stehen.
export function angehaengtAmEnde(abschnitte, seite) {
	const liste = seite === 'davor' ? abschnitte : [...abschnitte].reverse();
	const i = liste.findIndex((a) => !a.angehaengt);
	return i < 0 ? 0 : i;
}

// Nimmt das ganze angehängte Stück an diesem Ende wieder ab. null, wenn dort nichts hängt.
export function entfernen(reise, seite) {
	const n = angehaengtAmEnde(reise.abschnitte, seite);
	if (!n) return null;
	const ursprung = reise.planUrsprung ?? reise.abschnitte;
	const nU = angehaengtAmEnde(ursprung, seite);
	const abschnitte = seite === 'davor' ? reise.abschnitte.slice(n) : reise.abschnitte.slice(0, -n);
	const planUrsprung = seite === 'davor' ? ursprung.slice(nU) : ursprung.slice(0, ursprung.length - nU);
	return ergebnis(reise, abschnitte, planUrsprung, seite, 'entfernen');
}

// Nimmt nur die letzte Meile ab: Die Reise endet wieder am Bahnhof, an dem der letzte Zug ankommt, auch wenn davor
// angehängte Züge stehen. null, wenn es keine gibt oder der Plan nicht über diesen Bahnhof führt.
export function ohneLetzteMeile(reise) {
	const bahnhof = uebergabe(reise);
	const abschnitte = zugteil(reise.abschnitte), planUrsprung = zugteil(reise.planUrsprung ?? reise.abschnitte);
	if (!bahnhof || !abschnitte.length || !planUrsprung.length || !gleicherHalt(abschnitte.at(-1).nach, bahnhof)) return null;
	return ergebnis(reise, abschnitte, planUrsprung, 'danach', 'entfernen');
}

// Was an der Reise gerade erlaubt ist: vorn nur vor der ersten Abfahrt, Entfernen nur,
// solange das angehängte Stück noch nicht fährt, nach dem Ende (für die Person: fuerDichBeendet) gar nichts mehr.
export function darf(reise, jetzt = Date.now()) {
	if (fuerDichBeendet(reise)) return {davor: false, danach: false, entfernenDavor: false, entfernenDanach: false, aendernDavor: false, aendernDanach: false};
	const a = reise.abschnitte;
	const nDavor = angehaengtAmEnde(a, 'davor'), nDanach = angehaengtAmEnde(a, 'danach');
	const r = {
		davor: jetzt < ms(a[0].planAb),
		danach: true,
		entfernenDavor: nDavor > 0 && jetzt < ms(a[0].planAb),
		entfernenDanach: nDanach > 0 && jetzt < ms(a[a.length - nDanach].planAb),
	};
	return {...r, aendernDavor: r.entfernenDavor, aendernDanach: r.entfernenDanach};
}

// Etiketten an einem Zug. Deutschlandticket nur an angehängten Nahverkehrszügen: Fernzüge deckt es nicht.
export function etiketten(a, {dticket = false, ticketseite = false} = {}) {
	if (!a.angehaengt) return [];
	return [ticketseite ? 'angehängt, eigener Fahrschein' : 'angehängt', ...(dticket && !a.fern ? ['Deutschlandticket'] : [])];
}

// Die Reise ohne das angehängte Stück an diesem Ende: Grundlage für die Suche beim Ändern.
export function ohneEnde(reise, seite) {
	const r = entfernen(reise, seite);
	return r && {...reise, ...r.daten, ...r.spalten};
}

// Tauscht das angehängte Stück an diesem Ende gegen eine andere Verbindung.
export function ersetzen(reise, seite, abschnitte, endName = null, ziel = null) {
	const basis = ohneEnde(reise, seite);
	return basis && anhaengen(basis, seite, abschnitte, endName, ziel);
}
