// Die Vermerke im Protokoll einer Reise als Sätze für den Rückblick.
import {TICKET_WORT, woandersVerlauf} from './deutung.js';
import {uhr} from './zeit.js';
import {woerter} from './verkehr.js';

const zuege = (d) => d?.zuege?.length ? `: ${d.zuege.join(', ')}` : '';

const ART = {
	'ticket-zugeordnet': () => 'Ticket zugeordnet',
	ticket: (d) => `Zugbindung: ${TICKET_WORT[d.zu] ?? d.zu}${d.grund ? ` (${d.grund})` : ''}`,
	handschalter: (d) => d.an ? 'Von Hand eingetragen: laut Bahn aufgehoben' : 'Handschalter zurückgenommen',
	'zurück': (d) => `Zurück zur gebuchten Verbindung${zuege(d)}`,
	'gewählt': (d) => `Genommen: Umstieg in ${d.ausstieg} in ${d.zuege.join(', ')}, Ankunft ${uhr(d.ankunft)} laut Anzeige`,
	korrigiert: (d) => woandersVerlauf(d),
	verpasst: (d) => `Anschluss verpasst in ${d.bahnhof}`,
	angekommen: (d) => d.angenommen ? `Angekommen um ${uhr(d.ankunft)} (angenommen, nicht bestätigt)` : `Angekommen um ${uhr(d.ankunft)}`,
	'ohne-ankunft': () => 'Beobachtung beendet, ohne Ankunft laut Daten',
	antwort: (d) => `Rückfrage: ${d.zug} – ${d.antwort === 'ja' ? 'drin' : d.anders ? woerter(d.zug).anderer.replace('A', 'a') : 'nicht erreicht'}`,
	'antwort-zurueck': (d) => `Rückfrage: Antwort zu ${d.zug} zurückgenommen`,
	angehaengt: (d) => `${d?.seite === 'davor' ? 'Davor' : 'Danach'} angehängt${zuege(d)}`,
	geaendert: (d) => `${d?.seite === 'davor' ? 'Vorn' : 'Hinten'} geändert${zuege(d)}`,
	entfernt: (d) => `Angehängtes Stück ${d?.seite === 'davor' ? 'vorn' : 'hinten'} entfernt`,
	'letzte-meile-weg': (d) => `Nur noch bis ${d.bahnhof} geplant`,
	vorabend: (d) => `Am Vorabend gemeldet: ${(d.texte ?? []).join('; ')}${d.geraete === 0 ? ' (Push nicht zugestellt)' : ''}`,
	// geraete: auf wie vielen Geräten sie ankam. Bei 0 war keines angemeldet, oder der Versand scheiterte.
	gemeldet: (d) => d?.geraete === 0 ? 'Push-Meldung nicht zugestellt' : 'Push-Meldung verschickt',
};

export const vermerkText = (p) => ART[p.art]?.(p.daten ?? {}) ?? p.art;
