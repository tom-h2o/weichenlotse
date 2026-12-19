// Wann sich die App per Push meldet. Reine Rechnung: aus der Lage und dem, was schon gemeldet wurde.
// Vier Fälle: Zug fällt aus, Anschluss kippt, Zugbindung fällt, ist zu prüfen oder steht kurz davor, schnellere erlaubte Verbindung.
import {uhr} from './zeit.js';

export const SCHNELLER_AB_MIN = 15;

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

	// 1 und 2: Ausfall oder geplatzter Anschluss. Der Hinweis nennt den Grund und, falls gefunden, die Weiterfahrt.
	const hinweis = lage.ankunft.hinweis;
	const t = lage.ticket;
	const ankunft = lage.ankunft.erwartet ? `Ankunft jetzt ${uhr(lage.ankunft.erwartet)}` : 'Ankunft noch offen';
	const falls = lage.ankunft.fallsFrei ? ` Falls aufgehoben: ${lage.ankunft.fallsFrei.zuege}, an ${uhr(lage.ankunft.fallsFrei.ankunft)}.` : '';
	if (hinweis) {
		const grund = hinweis.split(',')[0];
		// Laut Bahn nicht erreichbar: eine Meldung mit der Bitte, die Zugbindung zu prüfen, einmal je Bahnhof.
		if (t.zustand === 'pruefen' && !schon.has(`bruch:${grund}`)) {
			schon.add(`bruch:${grund}`);
			melde(`ticket:pruefen:${t.bahnhof}`, 'Zugbindung prüfen',
				`${t.grund?.split('. Im DB Navigator')[0] ?? `Anschluss in ${t.bahnhof} laut Bahn nicht erreichbar`}. Im DB Navigator nachsehen, ob die Zugbindung aufgehoben ist. ${ankunft}.${falls}`);
		}
		melde(`bruch:${grund}`, grund, `${hinweis.slice(grund.length + 2) || 'Bitte in die App schauen'}. ${ankunft}.${falls}`);
	}

	// 3: Zugbindung. "eigene" heißt: nach eigener Rechnung über der Schwelle, die Bahn sagt es noch nicht.
	if (t.zustand === 'pruefen') melde(`ticket:pruefen:${t.bahnhof}`, 'Zugbindung prüfen', `${t.grund}`);
	if (t.zustand === 'aufgehoben' && !t.handschalter) melde('ticket:aufgehoben', 'Zugbindung aufgehoben', `${t.grund}. Fernzüge sind frei.`);
	else if (t.zustand === 'eigene') melde('ticket:eigene', 'Zugbindung fällt voraussichtlich', `${t.grund}. Die Bahn meldet es noch nicht.`);
	else if (t.zustand === 'gilt' && t.grund?.startsWith('Kurz davor')) melde('ticket:kurz', 'Zugbindung kurz vor dem Fall', t.grund);

	// 4: schnellere erlaubte Verbindung, die mindestens "knapp" erreichbar ist. Nur die beste je Runde.
	const beste = lage.alternativen
		.filter((o) => o.erlaubt && o.gewinnMin >= SCHNELLER_AB_MIN && (o.ampel === 'sicher' || o.ampel === 'knapp'))
		.sort((a, b) => b.gewinnMin - a.gewinnMin)[0];
	if (beste) {
		const zuege = beste.abschnitte.map((a) => a.zug);
		melde(`schneller:${zuege.join('>')}`, `${beste.gewinnMin} Minuten früher am Ziel`,
			`Ab ${beste.ausstieg.name} mit ${zuege.join(', ')}, Ankunft ${uhr(beste.ankunft)}, Umstieg ${beste.ampel}.`);
	}
	return {neu, gemeldet: [...schon].slice(-40)};
}
