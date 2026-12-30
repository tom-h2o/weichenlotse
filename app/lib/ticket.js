// Die Ticketarten: sparpreis (mit Zugbindung), flexpreis (ohne) und nahverkehr (ohne, aber nie in Fernzügen, etwa das
// Deutschland-Ticket). Bei nahverkehr gilt das Ticket für die ganze Reise, auch für angehängte Züge: ziel, start und
// planAn bleiben leer. Rein, ohne Netz.
export const nurNahverkehr = (reise) => reise?.ticket?.art === 'nahverkehr';
export const ohneZugbindung = (ticket) => ticket?.art === 'flexpreis' || ticket?.art === 'nahverkehr';
export const NAHVERKEHR_TICKET = {art: 'nahverkehr', start: null, ziel: null, planAn: null};

// Der erste Fernzug unter den gebuchten Zügen der Reise. Mit ihm gibt es kein „Nur Nahverkehr“. Sonst null.
export const ersterFernzug = (reise) => (reise.planUrsprung ?? reise.abschnitte).find((a) => a.fern) ?? null;
