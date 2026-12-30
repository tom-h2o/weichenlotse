// Die Ticketarten: sparpreis (mit Zugbindung), flexpreis (ohne) und nahverkehr (ohne, aber nie in Fernzügen, etwa das
// Deutschland-Ticket). Bei nahverkehr gilt das Ticket für die ganze Reise, auch für angehängte Züge: ziel, start und
// planAn bleiben leer. Rein, ohne Netz.
import {dhid} from './quellen.js';

export const nurNahverkehr = (reise) => reise?.ticket?.art === 'nahverkehr';
export const ohneZugbindung = (ticket) => ticket?.art === 'flexpreis' || ticket?.art === 'nahverkehr';
export const NAHVERKEHR_TICKET = {art: 'nahverkehr', start: null, ziel: null, planAn: null};

// Der erste Fernzug unter den gebuchten Zügen der Reise. Mit ihm gibt es kein „Nur Nahverkehr“. Sonst null.
export const ersterFernzug = (reise) => (reise.planUrsprung ?? reise.abschnitte).find((a) => a.fern) ?? null;

// Die Fernzüge, für die das Ticket gebucht ist. Sie sind trotz Zugbindung nie gesperrt.
export const gebuchteFernzuege = (reise) => (reise.planUrsprung ?? reise.abschnitte).filter((a) => a.fern && a.aufTicket);

// Ist zug (aus einem Plan oder einer Verbindung) der gebuchte Zug, ganz oder auf einem Teil seiner Strecke? Später einsteigen
// und früher aussteigen geht, weiter fahren als gebucht nicht. Der Fahrplan kann sich seit der Buchung um Minuten ändern.
const FAHRPLAN_SPIEL_MS = 5 * 60000;
const ms = (t) => new Date(t).getTime();
export const istGebuchter = (zug, gebucht) => (zug.zug === gebucht.zug || Boolean(zug.tripId && zug.tripId === gebucht.tripId))
	&& ms(zug.planAb) >= ms(gebucht.planAb) - FAHRPLAN_SPIEL_MS && ms(zug.planAn) <= ms(gebucht.planAn) + FAHRPLAN_SPIEL_MS;

// Der gebuchte Fernzug, den eine Verbindung ganz ersetzt: Er liegt noch vor einem (rest: die Züge des Plans, die mit ihr
// entfallen), und sie benutzt ihn nicht. Beim Sparpreis gilt sie dann erst, wenn die Zugbindung aufgehoben ist: Regionalzüge
// deckt er nur vor und nach dem gebuchten Fernzug. Wer aus ihm früher aussteigt, hat ihn benutzt. Sonst null.
export const ersetzterFernzug = (reise, rest, abschnitte) => gebuchteFernzuege(reise)
	.find((b) => rest.some((p) => p.status === 'kommt' && istGebuchter(p, b)) && !abschnitte.some((a) => istGebuchter(a, b)))?.zug ?? null;

// Ab so vielen Minuten erwarteter Verspätung am Ticketziel fällt die Zugbindung; bei internationalen Tickets später.
export const ZUGBINDUNG_AB_MIN = 20;
export const ZUGBINDUNG_AUSLAND_AB_MIN = 60;
// Das Land steht am Halt, seit die App es beim Anlegen speichert. Davor verrät es oft die Halt-ID („de:05314:61101“).
// Basel Bad Bf liegt in der Schweiz, gehört für die Bahn aber zum Tarif in Deutschland.
const imAusland = (halt) => {
	const land = halt?.land ?? dhid(halt?.id)?.slice(0, 2).toUpperCase() ?? null;
	return Boolean(land) && land !== 'DE' && !/^basel bad/i.test(halt.name ?? '');
};
export const zugbindungAb = (reise) => [reise.ticket?.start ?? reise.startHalt, reise.ticket?.ziel ?? reise.zielHalt].some(imAusland)
	? ZUGBINDUNG_AUSLAND_AB_MIN : ZUGBINDUNG_AB_MIN;
