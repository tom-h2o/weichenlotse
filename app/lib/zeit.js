// Zeiten: Die Bahn rechnet in deutscher Ortszeit, gespeichert wird als ISO-Zeitpunkt.
const ZONE = 'Europe/Berlin';

// Abstand der deutschen Ortszeit zu UTC in Minuten an einem Zeitpunkt.
function versatzMin(zeitpunkt) {
	const t = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
		timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
	}).formatToParts(zeitpunkt).map((p) => [p.type, p.value]));
	return (Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute) - Math.floor(zeitpunkt.getTime() / 60000) * 60000) / 60000;
}

// Deutsche Ortszeit (Jahr, Monat, Tag, Stunde, Minute) als Zeitpunkt.
export function ortszeit(jahr, monat, tag, stunde, minute) {
	const roh = Date.UTC(jahr, monat - 1, tag, stunde, minute);
	const erster = new Date(roh - versatzMin(new Date(roh)) * 60000);
	return new Date(roh - versatzMin(erster) * 60000);
}

export const uhr = (iso) => iso
	? new Date(iso).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: ZONE})
	: '--:--';

// Datum mit Jahr, etwa für Formulare: 19.12.2026
export const datum = (iso) => iso
	? new Date(iso).toLocaleDateString('de-DE', {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: ZONE})
	: '';

export const tag = (iso) => iso
	? new Date(iso).toLocaleDateString('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit', timeZone: ZONE})
	: '';

export const stundeOrt = (iso) => Number(new Date(iso).toLocaleTimeString('de-DE', {hour: '2-digit', hourCycle: 'h23', timeZone: ZONE}).slice(0, 2));
export const tagOrt = (iso) => new Date(iso).toLocaleDateString('sv-SE', {timeZone: ZONE});

export const minuten = (spaeter, frueher) => spaeter && frueher ? Math.round((new Date(spaeter) - new Date(frueher)) / 60000) : null;
