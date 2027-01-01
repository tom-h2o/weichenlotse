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

// „heute“, „gestern“ und „morgen“ nach dem deutschen Kalender, sonst der Tag mit Datum. jetzt in ms.
export function tagWort(iso, jetzt) {
	const tage = (Date.parse(tagOrt(iso)) - Date.parse(tagOrt(jetzt))) / (24 * 3600_000);
	return {'-1': 'gestern', 0: 'heute', 1: 'morgen'}[tage] ?? tag(iso);
}

// Abstand zweier Zeiten in Minuten, wie auf der Uhr abgelesen: Die Seite zeigt Zeiten ohne Sekunden, manche Quelle
// liefert sie mit. Sonst stünde zweimal 11:44 da, einmal mit +26 und einmal mit +27.
const uhrMinute = (iso) => Math.floor(new Date(iso).getTime() / 60000);
export const minuten = (spaeter, frueher) => spaeter && frueher ? uhrMinute(spaeter) - uhrMinute(frueher) : null;

// Eine Dauer in Minuten zum Lesen: „45 min“, „4 h 5 min“, „2 h“.
export const dauer = (min) => min < 60 ? `${min} min` : [`${Math.floor(min / 60)} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ');

// Eine Zeit und der Fußweg danach. Ohne Fußweg dieselbe Zeit, unverändert.
export const mitFuss = (iso, min) => iso && min > 0 ? new Date(new Date(iso).getTime() + min * 60000).toISOString() : iso;

// Striche einer Zeitachse (ms) auf vollen Viertel- oder Stunden der deutschen Uhr, höchstens einer je 64 Pixel.
export function zeitStriche(von, bis, breite) {
	const max = Math.max(2, Math.floor(breite / 64));
	const schritt = [15, 30, 60, 120, 180, 240, 360].map((m) => m * 60000).find((s) => (bis - von) / s <= max) ?? 720 * 60000;
	const off = versatzMin(new Date(von)) * 60000;
	const striche = [];
	for (let t = Math.ceil((von + off) / schritt) * schritt - off; t <= bis; t += schritt) striche.push(t);
	return striche;
}
