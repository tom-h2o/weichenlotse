// Liest den Text, den der DB Navigator beim Teilen einer Verbindung erzeugt:
//
//   Hamburg Hbf → Stuttgart Hbf
//   24.12.2026
//
//   ICE 1173
//   Nach Stuttgart Hbf
//   Ab 5:29 Hamburg Hbf, Gleis 14
//   An 10:38 Stuttgart Hbf, Gleis 5
//
// Der Link am Ende führt zu bahn.de und wird nicht gebraucht.
import {ortszeit} from './zeit.js';
import {artAusName, nameMitArt} from './verkehr.js';

const HALT = /^(Ab|An)\s+(\d{1,2})[:.](\d{2})\s+(.+?)(?:,\s*(?:Gleis|Gl\.)\s*(.+))?$/i;
const FERN = /^(ICE|IC|EC|ECE|RJX|RJ|TGV|NJ|EN|ES|THA|EST)\b/i;

export const istFernzug = (zug) => FERN.test((zug || '').trim());

// Name und Art eines gelesenen Abschnitts. Ohne die Art sucht die App einen Bus unter den Zügen und findet ihn nie.
export function zugAus(name) {
	const art = artAusName(name);
	return art ? {zug: nameMitArt(name, art), fern: false, art} : {zug: name, fern: istFernzug(name)};
}

export class Lesefehler extends Error {}

export function lesen(text) {
	const zeilen = String(text || '').split(/\r?\n/).map((z) => z.trim());
	const kopf = zeilen.find((z) => /→|->/.test(z));
	const datum = zeilen.map((z) => z.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\b/)).find(Boolean);
	if (!kopf) throw new Lesefehler('Keine Zeile mit Start → Ziel gefunden.');
	if (!datum) throw new Lesefehler('Kein Datum gefunden.');
	const [start, ziel] = kopf.split(/→|->/).map((s) => s.trim());

	let [tag, monat, jahr] = [Number(datum[1]), Number(datum[2]), Number(datum[3])];
	let tageDrauf = 0, letzteMinute = -1;
	// Das Datum steht nur einmal im Text. Springt die Uhrzeit zurück, ist es der Folgetag.
	const zeitpunkt = (stunde, minute) => {
		const m = stunde * 60 + minute;
		if (m < letzteMinute) tageDrauf += 1;
		letzteMinute = m;
		return ortszeit(jahr, monat, tag + tageDrauf, stunde, minute).toISOString();
	};

	const abschnitte = [];
	let offen = null;
	zeilen.forEach((zeile, i) => {
		const h = zeile.match(HALT);
		if (!h) return;
		const [, art, stunde, minute, bahnhof, gleis] = h;
		if (art.toLowerCase() === 'ab') {
			if (offen) throw new Lesefehler(`Zu "${offen.zug}" fehlt die Ankunft.`);
			// Über der Abfahrt stehen der Zug und, falls vorhanden, die Richtung.
			const davor = [];
			for (let k = i - 1; k >= 0 && zeilen[k] && davor.length < 3; k--) davor.unshift(zeilen[k]);
			const richtung = davor.find((z) => /^Nach\s+/i.test(z))?.replace(/^Nach\s+/i, '') ?? null;
			const zug = davor.find((z) => !/^Nach\s+/i.test(z) && !HALT.test(z)) ?? null;
			if (!zug) throw new Lesefehler(`Zur Abfahrt ${stunde}:${minute} ab ${bahnhof} fehlt der Zug.`);
			offen = {zug, richtung, von: bahnhof.trim(), planAb: zeitpunkt(Number(stunde), Number(minute)), gleisAb: gleis?.trim() ?? null};
		} else {
			if (!offen) throw new Lesefehler(`Zur Ankunft ${stunde}:${minute} in ${bahnhof} fehlt die Abfahrt.`);
			abschnitte.push({...offen, nach: bahnhof.trim(), planAn: zeitpunkt(Number(stunde), Number(minute)), gleisAn: gleis?.trim() ?? null, ...zugAus(offen.zug)});
			offen = null;
		}
	});
	if (offen) throw new Lesefehler(`Zu "${offen.zug}" fehlt die Ankunft.`);
	if (!abschnitte.length) throw new Lesefehler('Keinen Zug mit Abfahrt und Ankunft gefunden.');
	return {start, ziel, abschnitte};
}

// Der Link enthält eine Kennung der Verbindung auf bahn.de und wird nicht gespeichert.
export const ohneLink = (text) => String(text || '').split(/\r?\n/).filter((z) => !/https?:\/\//.test(z) && !/^Verbindung ansehen/i.test(z.trim())).join('\n').trim();
