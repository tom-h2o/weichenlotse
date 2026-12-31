// Die Startseite: laufende Reisen als Fläche mit Gleis, geplante und gefahrene als Zeile. Satz, Ankunft, Umstieg und
// Weiche kommen aus denselben Funktionen wie auf der Reiseseite (deutung.js, strecke.js), damit beide dasselbe sagen.
import {ankunftZeilen, ankunftsKarte, bruchGrund, empfehlung, ohneBeantworteteFrage, standZeile, umstiegBild, weiterStelle, zusammen} from './deutung.js';
import {strecke} from './strecke.js';
import {BEOBACHTUNG_VORLAUF_MS, sichtbareLage} from './lage.js';
import {fuerDichBeendet} from './gebucht.js';
import {fortschritt} from './halt.js';
import {istAngenommen} from './rueckfrage.js';
import {vorabendGilt} from './vorabend.js';
import {minuten, tagWort, uhr} from './zeit.js';

const ms = (iso) => new Date(iso).getTime();
const beginn = (r) => ms(r.abfahrt) - BEOBACHTUNG_VORLAUF_MS;

// Was auf dem blauen Schild steht. Minuten nur, wo sie noch etwas sagen: nicht nach „verpasst“ oder „geschafft“.
const MIT_MINUTEN = new Set(['sicher', 'knapp', 'gefährdet']);
function schildText({minuten: min, wort}) {
	if (min && wort === 'zu spät') return `${min} zu spät`;
	// Auf der Reiseseite steht „Rückfrage oben“ daneben. Hier steht das Wort allein: „offen“ hieße alles Mögliche.
	if (wort === 'offen') return 'Frage offen';
	return min && MIT_MINUTEN.has(wort) ? `${wort}, ${min}` : wort;
}

// Das waagerechte Gleis. Kleine Rechtecke: vorbei (liegt hinter dir), vor und nach dem Schild. zug und hier: worin man
// sitzt und wie weit; hier null: Man steht dort, wo das Schild hängt. weiche: ob es hinter oder vor dem Schild anders weitergeht.
function gleisVon(lage, {ursprung, jetzt}) {
	const plan = lage.plan, a = lage.aktuell ?? 0;
	const gerade = {zug: null, hier: null, schild: null, weiche: null, danach: null, vorbei: 0, vor: 0, nach: 0};
	const umstiege = plan.flatMap((p, i) => (p.umstieg && plan[i + 1] ? [i] : []));
	const zahl = (von, bis = Infinity) => umstiege.filter((i) => i >= von && i < bis).length;
	if (lage.beendet) return {gleis: {...gerade, vorbei: umstiege.length, zug: plan.at(-1).zug, hier: 1}, sprich: null};

	const stelle = weiterStelle(lage);
	const kreuz = (i) => i != null && umstiege.includes(i) && umstiegBild(lage, i).zeichen === 'kreuz';
	const amUmstieg = stelle?.art === 'umstieg' ? stelle.i : null;
	const i = !stelle ? strecke(lage, {ursprung, jetzt}).find((z) => z.art === 'umstieg' && z.groesse === 'gross')?.i ?? null
		: [stelle.iBruch, amUmstieg].find(kreuz) ?? null;
	// Liegt es an keinem Umstieg, etwa weil der erste Zug ausfällt, hängt das Schild dort, wo es anders weitergeht.
	const anderswo = Boolean(stelle) && i == null;
	const bild = i == null ? null : umstiegBild(lage, i);
	const schild = anderswo ? {ort: stelle.ort, text: bruchGrund(lage), zeichen: 'kreuz'}
		: bild && {ort: plan[i].nach.name, text: schildText(bild), zeichen: bild.zeichen};

	// Am Umstieg steht man, wenn der Zug davor da ist, der nächste aber noch nicht zählt.
	const wartetDort = i != null && (i === a - 1 || (i === a && plan[a].status === 'fertig'));
	const wo = wartetDort ? i : a;
	const fruehestensDort = stelle && (stelle.art === 'ab' || (stelle.art === 'umstieg' && stelle.i < wo));
	const weiche = !stelle ? null : anderswo || amUmstieg === i ? 'hinter' : 'vor';
	// Geht es schon früher anders weiter, zählen nur die Umstiege bis zur Weiche: Die danach nutzt man nicht mehr.
	const bis = !anderswo && weiche !== 'vor' ? i : stelle.art === 'umstieg' ? stelle.i + 1 : stelle.i;
	const weiter = stelle ? stelle.weiter?.zuege ?? [] : null;
	const gleis = {
		vorbei: zahl(0, wo),
		zug: fruehestensDort ? null : plan[wo].zug,
		hier: wartetDort || (anderswo && stelle.art === 'ab') ? null : plan[wo].status === 'kommt' ? 0 : fortschritt(plan[wo].halte, jetzt)?.anteil ?? 0,
		vor: schild ? zahl(wo, bis) : 0,
		schild,
		weiche,
		// Ist der Anschluss weg und noch offen, womit man fährt (Rückfrage), steht kein Zug da.
		danach: weiter ? weiter[0] ?? null : !bild || bild.zeichen === 'kreuz' ? null : plan[i + 1].zug,
		nach: weiter ? Math.max(0, weiter.length - 1) : i == null ? 0 : zahl(i + 1),
	};
	return {gleis, sprich: bild ? `Umstieg in ${schild.ort}: ${bild.sprich}` : schild?.text ?? null};
}

function flaeche(r, {zeit, lage: roh}, jetzt) {
	const lage = ohneBeantworteteFrage(roh, r.zustand?.antworten);
	const blick = {ursprung: r.planUrsprung, jetzt};
	const [start] = strecke(lage, blick);
	const rat = empfehlung(lage), ankunft = ankunftZeilen(lage), {planZeile} = ankunftsKarte(lage), stand = standZeile(zeit, jetzt);
	return {
		id: r.id, href: `/reise/${r.id}`,
		// Fährt schon der erste Zug nicht mehr mit, gibt es keine Abfahrt, die noch stimmt.
		ab: start.zeit ? `ab ${start.zeit} ${start.ort}` : `ab ${start.ort}`,
		ziel: r.ziel,
		ankunft: {oben: [planZeile?.geplant ?? planZeile?.abweichung?.text, ankunft.davor].filter(Boolean).join(', ') || 'Ankunft', zeit: ankunft.zeit},
		stand: stand.alt ? stand.text : null,
		// „sicher“ und „knapp“ stehen schon auf dem Schild.
		satz: rat.text && !['sicher', 'knapp'].includes(rat.anlass) ? zusammen(rat.text) : null,
		...gleisVon(lage, blick),
	};
}

const aufzaehlen = (liste) => liste.length < 2 ? liste.join('') : `${liste.slice(0, -1).join(', ')} und ${liste.at(-1)}`;

function zeile(r, jetzt) {
	const umstiege = r.abschnitte.slice(0, -1).map((a) => a.nach.name);
	return {
		id: r.id, href: `/reise/${r.id}`, tag: tagWort(r.abfahrt, jetzt), zeit: uhr(r.abfahrt), route: `${r.start} – ${r.ziel}`,
		ueber: umstiege.length ? `über ${aufzaehlen(umstiege)}` : null, an: null, vermerk: null, stoerung: null,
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
	const abstand = min === 0 ? 'pünktlich' : `${Math.abs(min)} min ${min > 0 ? 'später' : 'früher'}`;
	return {...zeile(r, jetzt), href: `/reise/${r.id}/rueckblick`, ueber: null,
		an: ankunft ? `${istAngenommen(r.zustand) ? 'vermutlich an' : 'an'} ${uhr(ankunft)}, ${abstand}` : 'Ankunft unbekannt'};
}

const wirdBeobachtet = (r, jetzt) => !fuerDichBeendet(r) && r.status !== 'entwurf' && beginn(r) <= jetzt;

// Für welche Reisen die Seite eine Lage braucht. Sie liest nur die letzte gespeicherte, gerechnet wird hier nichts.
export const zuLaden = (reisen, jetzt) => reisen.filter((r) => wirdBeobachtet(r, jetzt)).map((r) => r.id);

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
