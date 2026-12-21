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
	// Ist eine Rückfrage offen, steht sie auf der Seite anstelle der Empfehlung: Dann geht nur sie hinaus.
	// Alles andere bleibt ungemeldet und kommt mit der Empfehlung der Runde nach der Antwort.
	if (lage.frage) {
		melde(`frage:${lage.frage.schluessel}`, 'Kurze Frage', lage.frage.text);
		return {neu, gemeldet: [...schon].slice(-40)};
	}

	const plan = lage.plan ?? [];
	const aktuell = lage.aktuell ?? 0;
	const rat = empfehlung(lage);
	const ratText = [rat.text, rat.zusatz].filter(Boolean).join(' ');
	const titel = kopf(lage).text;

	// 1: Ereignisse, die den Plan treffen: Ausfall, verpasster Anschluss, fehlender Halt.
	const hier = plan[aktuell];
	const fehlt = plan.slice(aktuell).find((p) => p.haltFehlt);
	let ereignis = false;
	if (hier?.ausfall && !hier.haltFehlt) { ereignis = true; melde(`ausfall:${hier.zug}`, titel, ratText); }
	if (lage.verpasst) { ereignis = true; melde(`verpasst:${lage.verpasst.bahnhof}`, titel, ratText); }
	if (fehlt) { ereignis = true; melde(`haltfehlt:${fehlt.zug}`, titel, ratText); }

	// 2: Umstiege, die ohne Trend gefährdet oder nicht erreichbar sind. Ein Ereignis hat sie schon erklärt.
	if (!ereignis) {
		for (const p of plan.slice(aktuell, -1)) {
			const u = p.umstieg;
			if (!u) continue;
			const stufe = u.stufeOhneTrend ?? stufeVon(u);
			if (stufe === 'gefaehrdet' || stufe === 'nicht_erreichbar') melde(`${stufe}:${u.bahnhof.name}`, titel, ratText);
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
