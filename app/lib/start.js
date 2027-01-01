// Was beim Öffnen der App kommt, und die Übersicht: laufende Reisen als Fläche, geplante und gefahrene als Zeile. Satz,
// Ankunft und Umstieg kommen aus denselben Funktionen wie auf der Reiseseite (deutung.js, strecke.js), damit beide
// dasselbe sagen. Die Strecke selbst steht nur auf der Reiseseite.
import {ankunftZeilen, ankunftsKarte, empfehlung, ohneBeantworteteFrage, standZeile, umstiegBild, zusammen} from './deutung.js';
import {strecke} from './strecke.js';
import {BEOBACHTUNG_VORLAUF_MS, sichtbareLage} from './lage.js';
import {fuerDichBeendet} from './gebucht.js';
import {istAngenommen} from './rueckfrage.js';
import {vorabendGilt} from './vorabend.js';
import {dauer, minuten, tagWort, uhr} from './zeit.js';

const ms = (iso) => new Date(iso).getTime();
const beginn = (r) => ms(r.abfahrt) - BEOBACHTUNG_VORLAUF_MS;

// Der nächste Umstieg in einer Zeile, oder null: Es kommt keiner mehr. Minuten nur, wenn es knapp ist.
function naechsterUmstieg(lage, blick) {
	const i = strecke(lage, blick).find((z) => z.art === 'umstieg' && z.groesse === 'gross')?.i;
	if (i == null) return null;
	const {wort, minuten: min} = umstiegBild(lage, i), p = lage.plan[i];
	return zusammen(`Nächster Umstieg ${uhr(p.an ?? p.planAn)} ${p.nach.name}, ${wort}${wort === 'knapp' && min ? `, ${min}` : ''}`);
}

function flaeche(r, {zeit, lage: roh}, jetzt) {
	const lage = ohneBeantworteteFrage(roh, r.zustand?.antworten);
	const blick = {ursprung: r.planUrsprung, jetzt};
	const [start] = strecke(lage, blick);
	const rat = empfehlung(lage), umstieg = ['sicher', 'knapp'].includes(rat.anlass) ? naechsterUmstieg(lage, blick) : null;
	const ankunft = ankunftZeilen(lage), {planZeile} = ankunftsKarte(lage), stand = standZeile(zeit, jetzt);
	return {
		id: r.id, href: `/reise/${r.id}`,
		// Fährt schon der erste Zug nicht mehr mit, gibt es keine Abfahrt, die noch stimmt.
		ab: start.zeit ? `ab ${start.zeit} ${start.ort}` : `ab ${start.ort}`,
		ziel: r.ziel,
		ankunft: {oben: [planZeile?.geplant ?? planZeile?.abweichung?.text, ankunft.davor].filter(Boolean).join(', ') || 'Ankunft', zeit: ankunft.zeit},
		// Ist etwas zu tun, steht der Satz der Reiseseite da, sonst nur, wo man als Nächstes umsteigt.
		umstieg, satz: rat.text && !umstieg ? zusammen(rat.text) : null,
		stand: stand.alt ? stand.text : null,
	};
}

const aufzaehlen = (liste) => liste.length < 2 ? liste.join('') : `${liste.slice(0, -1).join(', ')} und ${liste.at(-1)}`;

// In den Zeilen reicht der Ort: „Münster(Westf)Hbf“ ist Münster. Jeder andere Bahnhof behält seinen ganzen Namen.
const ort = (name) => name.replace(/\s*(\([^)]*\))?\s*Hbf$/, '');

function zeile(r, jetzt) {
	const umstiege = r.abschnitte.slice(0, -1).map((a) => ort(a.nach.name));
	return {
		id: r.id, href: `/reise/${r.id}`, route: `${ort(r.start)} – ${ort(r.ziel)}`,
		zeile: [`${tagWort(r.abfahrt, jetzt)} ${uhr(r.abfahrt)}`, umstiege.length && `über ${aufzaehlen(umstiege)}`].filter(Boolean).join(', '),
		vermerk: null, stoerung: null,
	};
}

function geplant(r, jetzt) {
	if (r.status === 'entwurf') return {...zeile(r, jetzt), href: `/reise/${r.id}/ticket`, vermerk: 'Ticket zuordnen'};
	const problem = vorabendGilt(r).map((p) => p.text).join('. ');
	if (problem) return {...zeile(r, jetzt), stoerung: problem};
	return {...zeile(r, jetzt), vermerk: beginn(r) > jetzt ? `Beobachtung ab ${uhr(beginn(r))}` : 'wird gleich beobachtet'};
}

// Verglichen wird mit der Ankunft laut Plan. Wie es mit der gebuchten Fahrt gegangen wäre, steht im Rückblick.
function gefahren(r, jetzt) {
	const {ankunft} = r.zustand ?? {};
	const min = minuten(ankunft, r.ankunft);
	const abstand = min === 0 ? 'pünktlich' : `${dauer(Math.abs(min))} ${min > 0 ? 'später' : 'früher'}`;
	const an = ankunft ? `${istAngenommen(r.zustand) ? 'vermutlich an' : 'an'} ${uhr(ankunft)}, ${abstand}` : 'Ankunft unbekannt';
	return {...zeile(r, jetzt), href: `/reise/${r.id}/rueckblick`, zeile: `${tagWort(r.abfahrt, jetzt)}, ${an}`};
}

const wirdBeobachtet = (r, jetzt) => !fuerDichBeendet(r) && r.status !== 'entwurf' && beginn(r) <= jetzt;

// Für welche Reisen die Seite eine Lage braucht. Sie liest nur die letzte gespeicherte, gerechnet wird hier nichts.
export const zuLaden = (reisen, jetzt) => reisen.filter((r) => wirdBeobachtet(r, jetzt)).map((r) => r.id);

// Wohin das Öffnen der App führt: in die laufende Reise, bei mehreren in die zuletzt geöffnete (Kennung oder null), sonst
// in die Übersicht. Wer angekommen ist, braucht die Reise nicht mehr zuerst, auch wenn sie noch nicht abgeschlossen ist.
export function beimOeffnen(reisen, lagen, zuletzt, jetzt) {
	const aktiv = reisen.filter((r) => wirdBeobachtet(r, jetzt) && !sichtbareLage(lagen[r.id] ?? null, r.abfahrt, jetzt)?.lage.beendet);
	const r = aktiv.length === 1 ? aktiv[0] : aktiv.find((x) => x.id === zuletzt);
	return r ? `/reise/${r.id}` : '/reisen';
}

// reisen: wie reisenVon (gefahrene mit der jüngsten zuerst); lagen: {id: {zeit, lage} oder null}; jetzt in ms.
export function startseite(reisen, lagen, jetzt) {
	const letzte = (r) => wirdBeobachtet(r, jetzt) ? sichtbareLage(lagen[r.id] ?? null, r.abfahrt, jetzt) : null;
	const offen = reisen.filter((r) => !fuerDichBeendet(r)).sort((a, b) => ms(a.abfahrt) - ms(b.abfahrt));
	return {
		laufend: offen.filter(letzte).map((r) => flaeche(r, letzte(r), jetzt)),
		geplant: offen.filter((r) => !letzte(r)).map((r) => geplant(r, jetzt)),
		gefahren: reisen.filter(fuerDichBeendet).map((r) => gefahren(r, jetzt)),
	};
}
