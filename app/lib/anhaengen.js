// Züge vor den Start oder hinter das Ziel einer Reise hängen, etwa ein Stück mit dem
// Deutschland-Ticket, das im geteilten Text fehlte. Angehängte Züge stehen nie auf dem Ticket.
import {gleicherHalt} from './quellen.js';
import {fuerDichBeendet} from './gebucht.js';

const SEITEN = new Set(['davor', 'danach']);
const gueltig = (iso) => typeof iso === 'string' && !Number.isNaN(Date.parse(iso));
const ms = (iso) => new Date(iso).getTime();

// Ein Abschnitt aus verbindungen() im Format der gespeicherten Reise.
export const ausSuche = (a) => ({
	zug: a.zug, zugLang: a.zug, fern: Boolean(a.fern), tripId: a.tripId ?? null, richtung: null,
	von: {id: a.vonId ?? null, name: a.von}, nach: {id: a.nachId ?? null, name: a.nach},
	planAb: a.planAb, planAn: a.planAn, gleisAb: null, gleisAn: null,
	aufTicket: false, angehaengt: true,
});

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
	if (abschnitte.some((a) => !a?.tripId || !gueltig(a.planAb) || !gueltig(a.planAn) || !a.von?.name || !a.nach?.name)) {
		return 'Die Verbindung ist unvollständig.';
	}
	if (seite === 'danach') {
		if (!gleicherHalt(abschnitte[0].von, reise.zielHalt)) return `Die Verbindung beginnt nicht in ${reise.zielHalt.name}.`;
		if (ms(abschnitte[0].planAb) < ms(reise.abschnitte.at(-1).planAn)) return 'Die Verbindung fährt ab, bevor der letzte Zug ankommt.';
	} else {
		if (!gleicherHalt(abschnitte.at(-1).nach, reise.startHalt)) return `Die Verbindung endet nicht in ${reise.startHalt.name}.`;
		if (ms(abschnitte.at(-1).planAn) > ms(reise.abschnitte[0].planAb)) return 'Die Verbindung kommt erst an, wenn der erste Zug schon fährt.';
	}
	return null;
}

// Das Ticket bleibt, wie es ist: Anhängen verschiebt nur seine Grenze zum angehängten Stück. Seine Planankunft ist die
// gebuchte, auch wenn inzwischen eine Alternative gewählt ist: Gegen sie rechnen Zugbindung und Entschädigung.
function ticketNach(reise, seite, art, abschnitte) {
	const t = reise.ticket;
	if (art === 'anhaengen') {
		return seite === 'danach'
			? {...t, ziel: t.ziel ?? reise.zielHalt, planAn: t.planAn ?? (reise.planUrsprung ?? reise.abschnitte).at(-1).planAn}
			: {...t, start: t.start ?? reise.startHalt};
	}
	return seite === 'danach'
		? {...t, ziel: t.ziel && gleicherHalt(t.ziel, abschnitte.at(-1).nach) ? null : t.ziel}
		: {...t, start: null};
}

function ergebnis(reise, abschnitte, planUrsprung, seite, art) {
	const erster = abschnitte[0], letzter = abschnitte.at(-1);
	const startHalt = seite === 'davor' ? erster.von : reise.startHalt;
	const zielHalt = seite === 'danach' ? letzter.nach : reise.zielHalt;
	return {
		daten: {abschnitte, startHalt, zielHalt, planUrsprung, ticket: ticketNach(reise, seite, art, abschnitte)},
		spalten: {
			start: startHalt.name, ziel: zielHalt.name,
			abfahrt: seite === 'davor' ? erster.planAb : reise.abfahrt,
			ankunft: seite === 'danach' ? planUrsprung.at(-1).planAn : reise.ankunft,
		},
	};
}

// Die Auskunft nennt Bahnhöfe teils nur „Hauptbahnhof“: Bekannte Halte der Reise behalten ihren
// Namen, das neue Ende bekommt den Namen, den die Person gewählt hat, wenn er dazu passt.
function benennen(abschnitte, bekannte) {
	const name = (h) => ({...h, name: bekannte.find((b) => b?.name && gleicherHalt(b, h))?.name ?? h.name});
	return abschnitte.map((a) => ({...a, von: name(a.von), nach: name(a.nach)}));
}

// abschnitte: schon im gespeicherten Format (ausSuche). endName: der gewählte Bahnhof.
export function anhaengen(reise, seite, abschnitte, endName = null) {
	const ende = seite === 'danach' ? abschnitte.at(-1)?.nach : abschnitte[0]?.von;
	const gewaehlt = endName && ende && gleicherHalt({name: endName}, {name: ende.name}) ? [{...ende, name: endName}] : [];
	const bekannte = [reise.startHalt, reise.zielHalt, ...reise.abschnitte.flatMap((a) => [a.von, a.nach]), ...gewaehlt];
	const neu = benennen(abschnitte, bekannte).map((a) => ({...a, aufTicket: false, angehaengt: true}));
	const ursprung = reise.planUrsprung ?? reise.abschnitte;
	return seite === 'davor'
		? ergebnis(reise, [...neu, ...reise.abschnitte], [...neu, ...ursprung], seite, 'anhaengen')
		: ergebnis(reise, [...reise.abschnitte, ...neu], [...ursprung, ...neu], seite, 'anhaengen');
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
export function ersetzen(reise, seite, abschnitte, endName = null) {
	const basis = ohneEnde(reise, seite);
	return basis && anhaengen(basis, seite, abschnitte, endName);
}
