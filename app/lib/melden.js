// Wann sich die App per Push meldet. Reine Rechnung: aus der Lage und dem, was schon gemeldet wurde.
// Die Wörter kommen aus der Deutung, damit Push und Seite dasselbe sagen. Die Anlässe leitet dieses Modul
// aus der Lage selbst ab (nicht aus empfehlung().anlass, der nach einem Ereignis ohne Weiterfahrt wechselt).
import {kopf, empfehlung, ticketZustand, stufeVon, schnellsteAlternative} from './deutung.js';
import {PRUEFEN_TEXT, PRUEFEN_PUSH} from './lage.js';

// Liefert die neuen Meldungen und die fortgeschriebene Liste der schon gemeldeten Schlüssel.
export function meldungen(lage, gemeldet = []) {
	const schon = new Set(gemeldet);
	const neu = [];
	const melde = (schluessel, titel, text) => {
		if (schon.has(schluessel)) return;
		schon.add(schluessel);
		neu.push({schluessel, titel, text});
	};
	if (lage.beendet) return {neu, gemeldet: [...schon]};
	// Ist eine Rückfrage offen, steht sie auf der Seite anstelle der Empfehlung und geht als eigene Meldung hinaus.
	// Was den Umstieg betrifft, nach dem sie fragt (sein Bahnhof), bleibt ungemeldet und kommt mit der Empfehlung
	// der Runde nach der Antwort. Alles andere geht hinaus, mit der Empfehlung, die ohne die Frage gälte.
	// Ebenso nach der Ankunft einer Weiterfahrt, deren Frage unbeantwortet blieb: Die App nimmt an, dass man in ihr
	// saß, und meldet den verpassten Anschluss dort nicht mehr nach, bis die Reise endet.
	if (lage.frage) melde(`frage:${lage.frage.schluessel}`, 'Kurze Frage', lage.frage.text);
	const gefragt = (bahnhof) => Boolean(bahnhof) && [lage.frage?.bahnhof, lage.angenommen?.bahnhof].includes(bahnhof);

	const plan = lage.plan ?? [];
	const aktuell = lage.aktuell ?? 0;
	const rat = empfehlung({...lage, frage: null});
	const ratText = [rat.text, rat.zusatz].filter(Boolean).join(' ');
	const titel = kopf(lage).text;

	// 1 und 2 sagen, was am verpassten Anschluss zu tun ist (Kopfwort und Empfehlung beginnen damit). Fragt die
	// Rückfrage gerade nach diesem Umstieg, warten sie auf die Antwort.
	const amGefragten = Boolean(lage.verpasst) && gefragt(lage.verpasst.bahnhof);

	// 1: Ereignisse, die den Plan treffen: Ausfall, verpasster Anschluss, fehlender Halt.
	const hier = plan[aktuell];
	const fehlt = plan.slice(aktuell).find((p) => p.haltFehlt);
	let ereignis = false;
	if (!amGefragten) {
		if (hier?.ausfall && !hier.haltFehlt) { ereignis = true; melde(`ausfall:${hier.zug}`, titel, ratText); }
		if (lage.verpasst) { ereignis = true; melde(`verpasst:${lage.verpasst.bahnhof}`, titel, ratText); }
		if (fehlt) { ereignis = true; melde(`haltfehlt:${fehlt.zug}`, titel, ratText); }
	}

	// 2: Umstiege, die ohne Trend gefährdet oder nicht erreichbar sind. Ein Ereignis hat sie schon erklärt.
	// Sind es mehrere, nennen Titel und Text ohnehin den schlechtesten: Eine Meldung, für ihn (bei gleicher Stufe den ersten).
	// Der Umstieg, nach dem die Rückfrage fragt, zählt nicht.
	if (!ereignis && !amGefragten) {
		const unsicher = plan.slice(aktuell, -1).map((p) => p.umstieg).filter((u) => u && !gefragt(u.bahnhof?.name))
			.map((u) => ({u, stufe: u.stufeOhneTrend ?? stufeVon(u)}))
			.filter((x) => x.stufe === 'gefaehrdet' || x.stufe === 'nicht_erreichbar');
		// Fällt der Anschlusszug aus, ist das neu, auch wenn er vorher schon als nicht erreichbar gemeldet war. Titel und
		// Text nennen dann den Ausfall und erklären die übrigen Umstiege mit: Für sie folgt keine eigene Meldung.
		const weg = unsicher.find((y) => y.u.ausfall);
		const ausfall = weg && `anschlussausfall:${weg.u.bahnhof.name}`;
		if (weg && !schon.has(ausfall)) {
			melde(ausfall, titel, ratText);
			for (const y of unsicher) schon.add(`${y.stufe}:${y.u.bahnhof.name}`);
		} else {
			const x = unsicher.find((y) => y.stufe === 'nicht_erreichbar') ?? unsicher[0];
			if (x) melde(`${x.stufe}:${x.u.bahnhof.name}`, titel, ratText);
		}
	}

	// 3: Zugbindung.
	const t = lage.ticket;
	const zustand = ticketZustand(t);
	if (zustand === 'pruefen') melde(`ticket:pruefen:${t.bahnhof ?? 'ziel'}`, 'Zugbindung prüfen', t.grund?.replace(PRUEFEN_TEXT, PRUEFEN_PUSH));
	if (zustand === 'aufgehoben' && !t.handschalter) melde('ticket:aufgehoben', 'Zugbindung aufgehoben', `${t.grund}. Fernzüge sind frei.`);
	else if (zustand === 'gilt' && t?.grund?.startsWith('Kurz davor')) melde('ticket:kurz', 'Zugbindung kurz vor dem Fall', t.grund);

	// 4: schnellere erlaubte Verbindung, die die Empfehlung auch nennt: dieselbe Auswahl wie dort.
	if (rat.anlass === 'schneller') {
		const beste = schnellsteAlternative(lage);
		if (beste) melde(`schneller:${beste.abschnitte.map((a) => a.zug).join('>')}`, `${beste.gewinnMin} Minuten früher am Ziel`, ratText);
	}

	return {neu, gemeldet: [...schon].slice(-40)};
}
