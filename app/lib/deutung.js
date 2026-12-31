// Deutung: aus der berechneten Lage entstehen die Wörter und Zahlen, die Seite und Push zeigen.
// Rein, ohne Netz und Datenbank. Gespeicherte Lagen von vor dem Umbau (ohne Stufe, ohne Weiterfahrt)
// lassen sich ebenso deuten.
import {uhr, tag, minuten} from './zeit.js';
import {istStadt, woerter, haeltNicht, dazuFuss, dannFuss, fussZwischen, satz, bisHalt} from './verkehr.js';
import {ankunftAmZiel, planAnkunft} from './meile.js';
import {gleicherHalt} from './quellen.js';
import {optionInLage, aenderbar, antwortFenster, gefragteFahrt, frageSchluessel} from './rueckfrage.js';
import {abweichungVomGebuchten, gleicheFahrt, FREI_NACH_VERPASSEN, REICHWEITE, SCHNELLER_EMPFEHLEN_MIN} from './lage.js';
import {gebuchtAnkunft, vergleich, weiterGilt, faehrtNie} from './gebucht.js';
import {ohneZugbindung, ZUGBINDUNG_AB_MIN} from './ticket.js';

const STUFE_KURZ = {knapp: 'knapp', gefaehrdet: 'gefährdet', nicht_erreichbar: 'voraussichtlich nicht erreichbar'};
const STUFEN_RANG = {sicher: 0, knapp: 1, gefaehrdet: 2, nicht_erreichbar: 3};
const FARBE = {sicher: 'sicher', knapp: 'knapp', gefaehrdet: 'unwahrscheinlich', nicht_erreichbar: 'unwahrscheinlich'};

// Die Stufe eines Umstiegs. Alte Lagen haben nur die Ampel: unwahrscheinlich heißt gefährdet,
// außer der Anschluss ist verpasst oder fällt aus.
export const stufeVon = (u) => u.stufe ?? (u.ampel === 'unwahrscheinlich' ? (u.verpasst || u.ausfall ? 'nicht_erreichbar' : 'gefaehrdet') : u.ampel);

// Das Stufenwort eines Umstiegs oder einer Alternative.
const STUFE_WORT = {sicher: 'sicher', knapp: 'knapp', gefaehrdet: 'gefährdet', nicht_erreichbar: 'nicht erreichbar', unbekannt: 'unklar'};

// Die Minuten eines Umstiegs, mit dem Fußweg zur Haltestelle: „13 min, dazu 4 min zu Fuß“.
export const pufferText = (u) => `${u.pufferMin < 0 ? `−${-u.pufferMin}` : u.pufferMin} min${dazuFuss(u.fussMin)}`;

// Bis zu welchem Abschnitt der Plan noch gilt: der Index, an dem er sicher reißt. Ein nur errechnetes „nicht
// erreichbar“ reißt ihn nicht. null: Er gilt ganz.
function bruchVon(lage) {
	const aktuell = lage.aktuell ?? 0;
	const k = lage.beendet ? -1 : (lage.plan ?? []).findIndex((p, i) => i >= aktuell
		&& (p.umstieg?.verpasst || p.umstieg?.ausfall || p.haltFehlt || (i === aktuell && p.ausfall)));
	return k < 0 ? null : k;
}

// Der Fall eines Umstiegs: Die erste zutreffende Zeile gilt.
// Erst der Ausgang eines vergangenen Umstiegs, zuletzt die Vorhersage (stufe).
function umstiegFall(lage, i) {
	const u = lage.plan[i].umstieg;
	const naechster = lage.plan[i + 1];
	if (u.verpasst) return 'verpasst';
	if (u.bestaetigt) return 'geschafft';
	if (lage.frage?.art === 'umstieg' && lage.frage.zug === naechster.zug) return 'offen';
	// Fällt der Anschluss aus, ist er nicht „vorbei“: Er kann erst am Ausstieg ausfallen und schon abgefahren sein.
	if (naechster.status !== 'kommt' && !u.ausfall) return 'vorbei';
	// Am Bruch durch den ausgefallenen eigenen Zug gibt es keinen Umstieg mehr vorherzusagen.
	if (lage.plan[i].ausfall && !lage.plan[i].haltFehlt && bruchVon(lage) === i) return 'unklar';
	return u.ausfall ? 'ausfall' : 'stufe';
}
const AUSGANG_NOTIZ = {geschafft: 'laut deiner Antwort', offen: 'Rückfrage oben'};
// Wie sicher die Vorhersage ist, die Bahn nennt sie nicht immer selbst. Dass die App selbst gerechnet hat, steht als Schild
// am Stand (eigen), wie „Transitous“ am Zug; Push und Verlauf sagen es im Satz (kopf).
export const EIGENE_RECHNUNG = 'eigene Rechnung';
const vorhersageNotizen = (u) => [u.trend && 'gerechnet mit wachsender Verspätung'].filter(Boolean);

// Das Zeichen neben dem Wort: eine einzige leuchtende Lampe, ein Kreuz oder ein Haken. Unbekannt: keins.
const ZEICHEN = {sicher: 'gruen', knapp: 'gelb', gefaehrdet: 'rot', nicht_erreichbar: 'kreuz'};

// Der Umstieg im Bild: Minuten ohne Vorzeichen, ein Wort, ein Zeichen, und alles in einem Satz für VoiceOver (sprich).
// „zu spät“ steht nur für eine Minuszahl. eigen: Die Vorhersage hat die App gerechnet, nicht die Bahn.
export const umstiegBild = (lage, i) => bildVon(lage.plan[i].umstieg, umstiegFall(lage, i));
// Dasselbe ohne Lage, für die gebuchte Verbindung: Dort gibt es nur die Vorhersage.
export const vorhersageBild = (u) => bildVon(u, u.verpasst ? 'verpasst' : u.ausfall ? 'ausfall' : 'stufe');

// Das Wort unter den Minuten, wenn der Anschluss schon weg ist oder war: am Umstieg und im Rückblick.
export const ZU_SPAET = 'zu spät';

function bildVon(u, fall) {
	const zuSpaet = u.pufferMin < 0;
	const bild = (wort, zeichen, {notiz = null, minuten: zeigen = true, sprich = wort, eigen = false} = {}) => {
		const n = zeigen && u.pufferMin != null ? Math.abs(u.pufferMin) : null;
		return {minuten: n == null ? null : `${n} min`, wort, zeichen, notiz, eigen,
			sprich: n == null ? sprich : `${n} ${n === 1 ? 'Minute' : 'Minuten'}${zuSpaet ? ' ' : ', '}${sprich}`};
	};
	if (fall === 'verpasst') return zuSpaet ? bild(ZU_SPAET, 'kreuz', {sprich: 'zu spät, verpasst'}) : bild('verpasst', 'kreuz');
	if (fall === 'ausfall') return bild('fällt aus', 'kreuz', {minuten: false, sprich: 'Anschluss fällt aus'});
	const stufe = stufeVon(u);
	if (fall === 'unklar' || (fall === 'stufe' && !ZEICHEN[stufe])) return bild('unklar', null, {minuten: false});
	// Saß man trotz Minus im Zug, waren die Minuten falsch: Dann steht nur der Ausgang da.
	if (fall !== 'stufe') return bild(fall, fall === 'geschafft' ? 'haken' : null, {notiz: AUSGANG_NOTIZ[fall] ?? null, minuten: !zuSpaet});
	const notiz = [u.fussMin > 0 && `dazu ${u.fussMin} min zu Fuß`, ...vorhersageNotizen(u)].filter(Boolean).join(' · ') || null;
	const eigen = u.lautBahn === false;
	return zuSpaet ? bild(ZU_SPAET, 'kreuz', {notiz, eigen, sprich: 'zu spät, voraussichtlich nicht erreichbar'}) : bild(STUFE_WORT[stufe], ZEICHEN[stufe], {notiz, eigen});
}

// Auf welcher Spur jeder Zug des Plans fährt: 0, was gebucht ist (auch wenn man früher aussteigt), 1, was davon abweicht.
// Ohne bekannte Buchung weicht nichts ab.
export const spuren = (abschnitte, ursprung) => abschnitte.map((p) => ursprung && !ursprung.some((u) => gleicheFahrt(p, u)) ? 1 : 0);

const faellt = (p) => Boolean(p?.ausfall && !p.haltFehlt);

// Warum der Plan am Abschnitt i reißt, in einem Satz, wenn man es dort sonst nicht sieht.
function grundAm(lage, i) {
	const p = lage.plan[i], naechster = lage.plan[i + 1];
	if (faellt(p)) return `${p.zug} fällt aus`;
	if (p.haltFehlt) return haeltNicht(p, p.nach.name);
	if (p.umstieg.ausfall) return `${naechster.zug} fällt aus`;
	const {minuten: min, wort} = umstiegBild(lage, i);
	return `${naechster.zug} in ${p.umstieg.bahnhof.name}: ${wort === 'zu spät' ? `${min} zu spät` : 'nicht erreichbar'}`;
}

// Wo es anders weitergeht, wenn der Plan reißt (ankunft.geplatzt): dort, wo die vorgeschlagene Weiterfahrt beginnt.
// art: umstieg (am Umstieg hinter Zug i), ab (vor dem Einstieg in Zug i) oder halt (an einem anderen Halt von Zug i).
// danachAb: der erste Zug, der dann nicht mehr auf dem Weg liegt; iBruch: der Zug, hinter dem oder in dem der Plan reißt;
// sicher: Das steht fest, es ist nicht nur errechnet; grund: warum, wenn man es an der Stelle nicht schon sieht.
// null: Der Plan hält, oder eine Rückfrage ist offen.
export function weiterStelle(lage) {
	const plan = lage.plan ?? [], aktuell = lage.aktuell ?? 0, hier = plan[aktuell];
	if (!lage.ankunft?.geplatzt || lage.beendet || lage.frage || !hier) return null;
	const iBruch = hier.ausfall || hier.haltFehlt ? aktuell : plan.findIndex((p, i) => i >= aktuell
		&& ((p.umstieg && (p.umstieg.stufeOhneTrend ?? stufeVon(p.umstieg)) === 'nicht_erreichbar') || (i > aktuell && p.haltFehlt)));
	if (iBruch < 0) return null;
	// Fährt heute kein Bus mehr, ist der erste von morgen keine Weiterfahrt.
	const weiter = lage.letzteMeile?.kein ? null : lage.ankunft.weiter ?? null;
	const wartet = hier.status === 'kommt';
	const [art, i, ort] = weiter ? stelleDerWeiterfahrt() : stelleOhneWeiterfahrt();
	const bruch = plan[iBruch];
	// Am gerissenen Umstieg steht es schon, ebenso am Umstieg in den Zug, der ausfällt, und am Zug, der nicht hält.
	const steht = art === 'umstieg' ? i === iBruch || (i === iBruch - 1 && faellt(bruch))
		: art === 'halt' && i === iBruch && Boolean(bruch.ausfall || bruch.haltFehlt);
	return {art, i, ort, danachAb: art === 'ab' ? i : i + 1, iBruch, sicher: bruchVon(lage) === iBruch, weiter, grund: steht ? null : grundAm(lage, iBruch)};

	function stelleDerWeiterfahrt() {
		const dort = weiter.bahnhof;
		const u = plan.findIndex((p, k) => k >= Math.max(0, wartet ? aktuell - 1 : aktuell) && k <= iBruch && p.umstieg && gleicherHalt(p.nach, dort));
		if (u >= 0) return ['umstieg', u, dort.name];
		if (wartet && gleicherHalt(hier.von, dort)) return ['ab', aktuell, dort.name];
		const h = plan.findIndex((p, k) => k >= aktuell && k <= iBruch && (p.halte ?? []).some((x) => gleicherHalt(x, dort)));
		if (h >= 0) return ['halt', h, dort.name];
		// Der Bus fährt ein Stück entfernt von dort ab, wo man wartet: Kein Zug hält da, es geht vor dem Einstieg weiter.
		return wartet ? ['ab', aktuell, dort.name] : ['halt', iBruch, dort.name];
	}
	function stelleOhneWeiterfahrt() {
		const p = plan[iBruch];
		if (iBruch === aktuell && wartet && faellt(p)) return aktuell > 0 ? ['umstieg', aktuell - 1, plan[aktuell - 1].nach.name] : ['ab', 0, p.von.name];
		if (p.umstieg && !p.haltFehlt) return ['umstieg', iBruch, p.nach.name];
		return ['halt', iBruch, (p.ersatz ?? (p.halte ?? []).slice(0, -1).findLast((x) => !x.ausfall) ?? p.von).name];
	}
}

// Warum der Plan reißt, auch wenn man es an der Stelle schon sieht: für die Startseite, die nur ein Schild zeigt.
export const bruchGrund = (lage) => grundAm(lage, weiterStelle(lage).iBruch);

// Die Züge hinter der Weiche: nicht mehr auf dem Weg, aber noch nachzulesen. Steht der Riss fest, sind sie nicht mehr im
// Plan; ist er nur errechnet, bekommt man den Anschluss vielleicht doch, und der Satz schickt noch zu ihm.
function danachVon(lage) {
	const stelle = weiterStelle(lage);
	const zuege = stelle ? lage.plan.slice(stelle.danachAb) : [];
	if (!zuege.length) return null;
	const gebucht = lage.gebucht?.zuege;
	return {
		ab: stelle.danachAb,
		titel: !gebucht || zuege.every((p) => gebucht.some((u) => gleicheFahrt(p, u))) ? 'Danach gebucht' : 'Danach geplant',
		zuege: zuege.map((p) => p.zug),
		vermerk: stelle.sicher ? 'nicht mehr im Plan' : `nur, falls du ${woerter(lage.plan[stelle.iBruch + 1].zug).den} noch bekommst`,
	};
}

// Was vom aktuellen Plan noch gilt. Nach einem sicheren Riss (bruch: Index des Abschnitts) sind die Züge danach
// nicht mehr im Plan; ein nur errechnetes „nicht erreichbar“ reißt nicht. vorschlag: die Weiterfahrt an dieser Stelle.
// danach: die Züge hinter der Weiche, auch beim errechneten Riss.
export function planAnzeige(lage) {
	const plan = lage.plan ?? [];
	const bruch = bruchVon(lage);
	const abschnitte = plan.map((p, i) => {
		const imPlan = bruch == null || i <= bruch;
		return {imPlan, vermerk: imPlan ? null : 'nicht mehr im Plan', fahrt: imPlan && p.status === 'läuft' && !p.ausfall};
	});
	const w = bruch == null ? null : lage.ankunft?.weiter;
	const vorschlag = w ? `Vorgeschlagen: ${w.zuege.join(', ')} ab ${w.bahnhof.name} ${uhr(w.erster.ab)}, an ${uhr(w.ankunft)} · noch nicht gewählt` : null;
	return {bruch, abschnitte, vorschlag, danach: danachVon(lage)};
}

// Gespeicherte Lagen von vor dem Umbau kennen noch den Ticketzustand eigene: er gilt wie pruefen.
export const ticketZustand = (t) => t?.zustand === 'eigene' ? 'pruefen' : t?.zustand;

// Eine schon beantwortete Rückfrage steht nicht mehr da, auch wenn die Runde nach der Antwort scheiterte
// und die Seite die Lage von davor zeigt. Dann gilt die Empfehlung dieser Lage.
export const ohneBeantworteteFrage = (lage, antworten) =>
	lage?.frage && antworten?.[lage.frage.schluessel] ? {...lage, frage: null} : lage;

// Die leise Zeile zur letzten Antwort auf eine Rückfrage, solange deren Zug noch nicht angekommen ist: was die App
// sich gemerkt hat, und ob sich das ändern lässt. „Du sitzt im …“ nach der Weiterfahrt nur, solange ihr Zug im Plan
// steht: Nach „Zurück zur gebuchten Verbindung“ stimmt es nicht mehr. Bei mehreren die mit der spätesten Abfahrt. null: keine Zeile.
export function antwortZeile(zustand, lage) {
	if (lage.frage) return null;
	const {fragen, antworten} = zustand ?? {};
	const ab = (k, f) => new Date(gefragteFahrt(lage.plan, k, f)?.ab ?? f.ab).getTime();
	const [schluessel, f] = Object.entries(fragen ?? {})
		.filter(([k, f]) => antworten?.[k] && antwortFenster(k, f, lage, ms(lage.zeit))
			&& !(f.art === 'weiter' && antworten[k] === 'ja' && !gefragteFahrt(lage.plan, k, f)))
		.sort((a, b) => ab(...b) - ab(...a))[0] ?? [];
	if (!f) return null;
	const text = antworten[schluessel] === 'ja' ? `Du sitzt ${woerter(f.zug).im}.` : `Du bist nicht ${woerter(f.zug).im}.`;
	return {schluessel, text, aendern: aenderbar(fragen, antworten, schluessel)};
}

// Die offene Rückfrage auf der Seite: die Frage, warum die App fragt, und die drei Antworten.
export function frageAnsicht(frage) {
	const um = frage.ab ? ` um ${uhr(frage.ab)}` : '';
	const grund = frage.art === 'weiter' ? `Nach dem verpassten Anschluss war ${frage.zug}${um} die Weiterfahrt.`
		: frage.art === 'umstieg' ? `${frage.zug} ist${um} abgefahren, der Umstieg war unsicher.` : null;
	const bahnhof = frage.bahnhof?.name ?? frage.bahnhof;
	const w = woerter(frage.zug);
	return {
		text: frage.text,
		kontext: grund && `${grund} Mit deiner Antwort rechnet die App weiter.`,
		ja: 'Ja, drin',
		nein: bahnhof ? `Nein, noch in ${bahnhof}` : 'Nein',
		// Für Seiten von vor dem Eingabefeld.
		anders: `${w.anderer} …`,
		feld: w.beispiel,
		feldLabel: w.anderer,
		uebernehmen: 'Übernehmen',
	};
}

// Eine eingetippte Zugangabe im Satz: getrimmt, höchstens 20 Zeichen.
const ZUG_KURZ = 20;
function zugKurz(eingabe) {
	const zeichen = [...String(eingabe ?? '').trim()];
	return zeichen.length > ZUG_KURZ ? `${zeichen.slice(0, ZUG_KURZ).join('')}…` : zeichen.join('');
}

// Der eingetippte Zug fährt in keiner Verbindung ab dem Bahnhof der Frage.
export function ZUG_FEHLT_TEXT(eingabe, bahnhof, waehlbar = true) {
	return `${zugKurz(eingabe)} fährt in keiner gefundenen Verbindung${bahnhof ? ` ab ${bahnhof}` : ''}.${waehlbar ? ' Wähle unten.' : ''}`;
}

// „Ich bin woanders“: die Zeile unter „Mehr“ auf der Reiseseite (Name und leiser Zusatz), das Blatt, und was nach einer
// Korrektur dasteht. bahnhofLabel: das Feld unter der Überschrift amBahnhof.
export const WOANDERS_KNOPF = 'Ich bin woanders';
export const WOANDERS_ZUSATZ = 'Zug oder Bahnhof berichtigen';
export const woandersTexte = {
	titel: 'Wo bist du?', imZug: 'Im Zug', amBahnhof: 'Am Bahnhof', bahnhofLabel: 'Bahnhof', feldLabel: 'Zug', feld: 'z. B. RE 4',
	eingestiegen: 'Eingestiegen in', uebernehmen: 'Übernehmen',
};
// Auf einer Reise mit letzter Meile kann man auch im Bus sitzen oder an einer Haltestelle stehen.
export const woandersTexteMitBus = {...woandersTexte, imZug: 'Im Zug oder Bus', amBahnhof: 'Am Bahnhof oder an der Haltestelle', bahnhofLabel: 'Bahnhof oder Haltestelle',
	feldLabel: 'Zug oder Bus', feld: 'z. B. RE 4 oder 932'};
export const woandersFehler = 'Die Fahrplanauskunft antwortet gerade nicht. Dein Plan bleibt, wie er ist.';
export const KONTINGENT_LEER = 'Das Tageskontingent der Verbindungssuche (Transitous) ist aufgebraucht. Ab 0 Uhr wird wieder gesucht.';
export const woandersKontingent = `${KONTINGENT_LEER} Dein Plan bleibt, wie er ist.`;
// Die Reise hat sich zwischen Runde und Speichern geändert (etwa durch eine Runde nebenher): nichts übernommen.
export const woandersGeaendert = 'Die Reise hat sich gerade geändert. Bitte noch einmal versuchen.';
// Weitere Texte der Seite: Auswahl, Suche am Bahnhof, Wartetexte der Knöpfe.
export const woandersSeite = {
	ungeprueft: 'Richtung nicht geprüft', wahlTitel: 'Welche Fahrt?', zeigen: 'Verbindungen zeigen',
	ohneHalt: 'Wähle den Bahnhof aus den Vorschlägen.', stattdessen: 'Stattdessen „Am Bahnhof“ wählen',
	keineVerbindung: 'Von dort keine passende Verbindung gefunden.', keinBahnhof: 'Keinen Bahnhof mit diesem Namen gefunden.',
	sucht: 'Sucht …', wirdUebernommen: 'Wird übernommen …', nichtBeobachtet: 'Diese Reise wird gerade nicht beobachtet.',
	nochmal: 'Nochmal versuchen',
};
const haltname = (halt) => halt?.name ?? halt ?? null;

// Eine Verbindung „Am Bahnhof“ (Format von verbindungen()): Ankunft am Ziel (Echtzeit vor Plan), Abweichung zur
// geplanten Ankunft der Lage, Umstiege, und wie bei den Alternativen erlaubt oder gesperrt. e: {erlaubt, vermerk}.
export function woandersVerbindungZeilen(v, e, lage, ziel) {
	const letzter = v.abschnitte.at(-1);
	const ankunft = ankunftAmZiel(letzter);
	const umstiege = v.abschnitte.length - 1;
	const zurHaltestelle = v.abschnitte[0].fussMin > 0 ? ` · ${v.abschnitte[0].fussMin} min zu Fuß bis zum Einstieg` : '';
	return {
		an: `an ${ziel} ${uhr(ankunft)}`,
		versatzMin: lage?.ankunft?.plan ? minuten(ankunft, lage.ankunft.plan) : null,
		umstiege: `${umstiege === 0 ? 'ohne Umstieg' : umstiege === 1 ? '1 Umstieg' : `${umstiege} Umstiege`}${zurHaltestelle}`,
		...(letzter.fussDanachMin > 0 ? {fuss: bisHalt(letzter)} : {}),
		grund: e.erlaubt ? e.vermerk || null : `Mit diesem Ticket nicht erlaubt: ${e.vermerk}`,
		wort: e.erlaubt ? null : 'nicht erlaubt',
		knopf: e.erlaubt ? {text: 'Die nehme ich', zweit: false} : {text: 'Trotzdem nehmen (Ticket gilt nicht)', zweit: true},
	};
}

// Keine passende Fahrt: Der Zug ist ab dem Bahnhof nicht in Richtung Ziel gefahren. Die Eingabe gekürzt wie oben;
// ohne Eingabe (Auswahl, Zuglauf ohne Namen) „Der Zug“.
export function woandersKeinZug(eingabe, halt, ziel) {
	const ab = haltname(halt) ? ` ab ${haltname(halt)}` : '';
	const richtung = haltname(ziel) ? ` in Richtung ${haltname(ziel)}` : '';
	return `${zugKurz(eingabe) || 'Der Zug'} ist${ab} nicht${richtung} gefahren.`;
}

// Eine Zeile der Auswahl, wenn mehrere Fahrten passen. k: Abfahrt aus fahrtenSuchen; die Zeit mit Echtzeit.
export function woandersWahlZeile(k, halt) {
	const richtung = k.richtung ? `, Richtung ${k.richtung}` : '';
	const ab = haltname(halt) ? `ab ${haltname(halt)} ` : 'ab ';
	return `${k.zug}${richtung} · ${ab}${uhr(k.ab ?? k.planAb)}`;
}

// Der Eintrag im Verlauf (Protokoll 'korrigiert'): {art: 'zug', zug, halt} oder {art: 'bahnhof', halt}.
export function woandersVerlauf(d) {
	if (d?.art === 'zug' && d.zug && d.halt) return `Korrigiert: ${woerter(d.zug).im} ab ${d.halt}`;
	if (d?.art === 'bahnhof' && d.halt) return `Korrigiert: am Bahnhof ${d.halt}`;
	return 'Korrigiert';
}

// Der Satz über den Alternativen nach einem eingetippten Zug ohne Treffer (Suchparameter zug). Der Bahnhof ist der,
// an dem der Plan nach dem „Nein“ reißt: der Bahnhof der beantworteten Frage. Ohne Eingabe: null.
export function zugFehltZeile(lage, zug) {
	if (typeof zug !== 'string' || !zug.trim()) return null;
	return ZUG_FEHLT_TEXT(zug, lage?.verpasst?.bahnhof ?? null, Boolean(lage?.alternativen?.length || lage?.weitere?.length));
}

// Unter „Danach anhängen“: die Fahrten einer Verbindung in einer Zeile und der Umstieg, mit den Fußwegen.
export const fahrtenZeile = (abschnitte) => `${abschnitte.map((a) => a.zug).join(', dann ')}${bisHalt(abschnitte.at(-1))}`;
export const umstiegBeimAnhaengen = (min, fussMin, ort) => `${min - (fussMin ?? 0)} min Umstieg in ${ort}${dazuFuss(fussMin)}`;

export const versatz = (min) => min > 0 ? `+${min}` : min < 0 ? `−${-min}` : '±0';
// Dasselbe neben einer Uhrzeit: „+8 min“, „pünktlich“.
const versatzText = (min) => min === 0 ? 'pünktlich' : `${versatz(min)} min`;

// Was über der Ankunft zu sagen ist: der Grund, wenn der Plan nicht an einem Umstieg bricht,
// sonst die Stufe des schlechtesten kommenden Umstiegs. Kein kommender Umstieg: null.
function anlassDerAnkunft(lage) {
	const plan = lage.plan ?? [];
	const aktuell = lage.aktuell ?? 0;
	if (!lage.beendet) {
		const hier = plan[aktuell];
		if (hier?.ausfall && !hier.haltFehlt) return {art: 'ausfall', zug: hier.zug};
		if (lage.verpasst) return {art: 'verpasst', bahnhof: lage.verpasst.bahnhof};
		const fehlt = plan.slice(aktuell).find((p) => p.haltFehlt);
		if (fehlt) return {art: 'halt_fehlt', satz: haeltNicht(fehlt, fehlt.nach.name)};
		// Fällt ein kommender Anschlusszug aus, ist das der Grund, nicht die Stufe des Umstiegs.
		const k = plan.findIndex((p, i) => i >= aktuell && i < plan.length - 1 && p.umstieg?.ausfall);
		if (k >= 0) return {art: 'ausfall', zug: plan[k + 1].zug};
	}
	const kommende = lage.beendet ? [] : plan.slice(aktuell, -1).map((p) => p.umstieg).filter(Boolean);
	// Ein Umstieg ohne bekannten Puffer sagt nichts und zählt nicht mit.
	const bekannte = kommende.map((u) => ({u, stufe: stufeVon(u)})).filter((x) => x.stufe in STUFEN_RANG);
	if (!bekannte.length) return null;
	const schlechtester = bekannte.reduce((a, b) => STUFEN_RANG[b.stufe] > STUFEN_RANG[a.stufe] ? b : a);
	if (schlechtester.stufe === 'sicher') return {art: 'sicher', text: bekannte.length === 1 ? 'Anschluss sicher' : 'Anschlüsse sicher'};
	return {art: 'stufe', stufe: schlechtester.stufe, bahnhof: schlechtester.u.bahnhof.name, eigene: schlechtester.u.lautBahn === false};
}

const farbeDesAnlasses = (x) => !x || x.art === 'sicher' ? 'sicher' : x.art === 'stufe' ? FARBE[x.stufe] : 'unwahrscheinlich';

// Das Kopfwort in einem Satz, für Push und Rückblick.
export function kopf(lage) {
	const x = anlassDerAnkunft(lage);
	const text = !x ? null
		: x.art === 'sicher' ? x.text
		: x.art === 'ausfall' ? `${x.zug} fällt aus`
		: x.art === 'verpasst' ? `Anschluss in ${x.bahnhof} verpasst`
		: x.art === 'halt_fehlt' ? x.satz
		: `Anschluss in ${x.bahnhof} ${STUFE_KURZ[x.stufe]}${x.eigene ? ' (eigene Rechnung)' : ''}`;
	return {text, farbe: farbeDesAnlasses(x)};
}

// Ab diesem Alter der Lage ist ihr Stand hervorgehoben.
export const STAND_ALT_MIN = 7;

// Von wann die Daten sind, ob sie alt sind, und der ruhige Satz, wenn das Laden scheiterte.
export function standZeile(zeit, jetzt, fehler) {
	return {
		text: `Stand ${uhr(zeit)}`,
		alt: jetzt - ms(zeit) > STAND_ALT_MIN * 60000,
		fehler: fehler ? 'Neuere Daten ließen sich gerade nicht laden.' : null,
	};
}

// Im Blatt, wenn es den Halt nach einer Neuberechnung nicht mehr gibt. Die volle Seite leitet stattdessen um.
export const HALT_FEHLT_TITEL = 'Halt';
export const HALT_FEHLT_TEXT = 'Diesen Halt gibt es im aktuellen Plan nicht mehr.';

// Nach dem letzten Bus des Tages. Fahrgastrechte gibt es dafür nicht, also auch keinen Hinweis darauf.
const keinBusMehr = (lage) => satz(`Heute fährt ${lage.letzteMeile.kein} mehr bis ${lage.letzteMeile.ziel}.`);

// Der Knopf, der die letzte Meile abnimmt, wenn man heute nicht mehr bis zur Haltestelle kommt: Bis zum Bahnhof fahren
// oft noch Züge. Nicht, wenn man schon im Bus sitzt oder saß.
export function nurBisBahnhof(lage) {
	const m = lage.letzteMeile;
	if (!m?.bahnhof || (lage.plan ?? []).slice(0, (lage.aktuell ?? 0) + 1).some((p) => istStadt(p) && p.status !== 'kommt')) return null;
	return `Nur bis ${m.bahnhof} planen`;
}

// Die Ankunftskarte: geplant, Abstand, und was rechts steht, ohne etwas als gewählt auszugeben, was es nicht ist.
export function ankunftsKarte(lage) {
	const a = lage.ankunft;
	const geplatzt = Boolean(a.geplatzt);
	const gewaehlt = !geplatzt && (lage.plan ?? []).some((p) => p.gewaehlt);
	let rechts, unter = null, fallsErreicht = null;
	if (!geplatzt) {
		rechts = {art: gewaehlt ? 'gewaehlt' : 'erwartet', zeit: a.erwartet ?? null};
		if (gewaehlt) unter = 'mit gewählter Verbindung';
		// Die Ankunft des Plans gilt nur, wenn man im gefragten Zug sitzt.
		if (lage.frage?.art === 'umstieg') unter = `falls du ${woerter(lage.frage.zug).im} sitzt`;
	} else if (lage.letzteMeile?.kein) {
		// Die nächste Weiterfahrt geht erst am nächsten Tag: Ihre Uhrzeit allein sähe nach heute aus.
		rechts = {art: 'offen', zeit: null};
		const w = a.weiter;
		unter = `${keinBusMehr(lage)}${w ? ` Erst wieder ${tag(w.erster.ab)} um ${uhr(w.erster.ab)}: ${w.zuege.join(', ')} ab ${w.bahnhof.name}, an ${uhr(w.ankunft)}.` : ''}`;
	} else if (a.weiter || a.erwartet) {
		// Schickt der Satz noch zum gebuchten Zug, ist die Zeit der Weiterfahrt eine Vorhersage und keine Untergrenze:
		// „voraussichtlich“, und darunter, wann man mit dem gebuchten Zug ankäme.
		const gebucht = empfehlung(lage).anlass === 'nicht_erreichbar' ? nichtErreichbar(lage)?.zug.zug : null;
		rechts = {art: gebucht ? 'voraussichtlich' : 'fruehestens', zeit: a.erwartet ?? a.weiter.ankunft};
		// Am Ziel, nicht am letzten Halt: Endet die Reise mit einem Fußweg, zählt er mit, wie bei jeder anderen Ankunft.
		const letzter = lage.plan?.at(-1), mitGebuchtem = letzter && ankunftAmZiel(letzter);
		if (gebucht && mitGebuchtem) fallsErreicht = `${uhr(mitGebuchtem)}, falls du ${woerter(gebucht).den} noch bekommst`;
		if (a.weiter) {
			const w = a.weiter;
			unter = `mit ${w.zuege.join(', ')} ab ${w.bahnhof.name} ${uhr(w.erster.ab)} · noch nicht gewählt${w.nachVerpassenFrei ? ', nach verpasstem Anschluss frei' : ''}`;
		}
	} else {
		rechts = {art: 'offen', zeit: null};
		unter = 'noch keine Weiterfahrt gefunden';
	}
	const mit = (min) => min == null ? '' : ` (${versatz(min)})`;
	// Plan B nennt seinen ersten Zug; alte Lagen kennen nur die Ankunft.
	const planB = (b) => `Falls es nicht klappt: ${b.erster
		? `${b.erster.zug} um ${uhr(b.erster.ab)}, an ${uhr(b.ankunft)}`
		: `frühestens ${uhr(b.ankunft)}`}${mit(b.abweichungMin)}`;
	// „geplant“ nur, wenn die große Zeit in der angezeigten Uhrzeit abweicht oder offen ist; „pünktlich“ nur bei bekanntem
	// Versatz 0 und nie neben „frühestens“ oder „voraussichtlich“.
	const offen = rechts.art === 'offen' || rechts.zeit == null;
	const geplantZeigen = a.plan != null && (offen || uhr(rechts.zeit) !== uhr(a.plan));
	const puenktlich = a.abweichungMin === 0 && !offen && rechts.art !== 'fruehestens' && rechts.art !== 'voraussichtlich';
	// Über der großen Zeit steht die Rechnung: geplant, darunter die Abweichung, darunter groß das Ergebnis.
	// So liest niemand die Abweichung als Zuschlag auf die große Zeit.
	const min = a.abweichungMin;
	const abweichung = puenktlich ? {text: 'pünktlich', art: 'puenktlich'}
		: geplantZeigen && !offen && min ? {text: `${min > 0 ? '+' : '−'}${Math.abs(min)} min`, art: min > 0 ? 'spaet' : 'frueh'}
			: null;
	const planZeile = puenktlich ? {geplant: null, abweichung}
		: geplantZeigen ? {geplant: `geplant ${uhr(a.plan)}`, abweichung}
			: null;
	return {
		kopf: kopf(lage),
		geplantZeigen,
		puenktlich,
		planZeile,
		geplant: a.plan,
		versatzMin: a.abweichungMin ?? null,
		rechts,
		unter,
		fallsErreicht,
		planB: !geplatzt && a.planB ? planB(a.planB) : null,
		fallsFrei: a.fallsFrei ? `Falls die Zugbindung aufgehoben ist: ${a.fallsFrei.zuege}, an ${uhr(a.fallsFrei.ankunft)}${mit(a.fallsFrei.abweichungMin)}` : null,
		tendenz: a.tendenz === 'wächst' || a.tendenz === 'schrumpft' ? a.tendenz : null,
	};
}

// Die Ankunft auf der Reiseseite: die große Zeit, „frühestens“ oder „voraussichtlich“ davor, der Ort und daneben, was
// geplant war. „geplant“ steht immer vor der Abweichung: So schlägt sie niemand auf die große Zeit auf.
export function ankunftZeilen(lage) {
	const {rechts, planZeile} = ankunftsKarte(lage);
	const offen = rechts.art === 'offen' || !rechts.zeit;
	return {
		davor: offen ? null : {fruehestens: 'frühestens', voraussichtlich: 'voraussichtlich'}[rechts.art] ?? null,
		zeit: offen ? 'offen' : uhr(rechts.zeit),
		ort: lage.reiseziel ?? lage.plan.at(-1).nach.name,
		neben: [planZeile?.geplant, planZeile?.abweichung?.text].filter(Boolean).join(', ') || null,
	};
}

// Ab wann die Zugbindung fällt: 20 Minuten, bei internationalen Tickets 60. Alte Lagen ohne Angabe: 20.
const schwelleVon = (t) => t?.schwelle ?? ZUGBINDUNG_AB_MIN;
const erklaerung = (t) => `Freigegeben werden Fernzüge, wenn die Bahn die Zugbindung aufhebt (ab +${schwelleVon(t)} am Ticketziel${t?.schwelle ? ', weil dein Ticket über die Grenze geht,' : ''} oder bei verpasstem Anschluss). Deine Ankunft enthält Umwege, die Zahl der Bahn nur diesen Zug.`;

const TICKET_TEXT = {
	gilt: 'Zugbindung gilt',
	pruefen: 'Zugbindung womöglich aufgehoben',
	aufgehoben: 'Zugbindung aufgehoben',
	flex: 'Flexpreis: keine Zugbindung',
	nahverkehr: 'Nur Nahverkehr: keine Zugbindung',
};
// So nah an der Schwelle der Zugbindung steht die Ticketkarte voll da.
const NAH_MIN = 5;
export const ZUGBINDUNG_NAH_MIN = ZUGBINDUNG_AB_MIN - NAH_MIN;
const vonSchwelle = (min, t) => min > 0 ? `${versatz(min)} von ${schwelleVon(t)} min` : `${versatz(min)} min`;

// Was leise neben dem Namen steht: wohin du schaust, was frei ist, wie weit es bis zur Schwelle noch ist.
const TICKET_STAND = {pruefen: 'im DB Navigator prüfen', aufgehoben: 'Fernzüge frei'};

// Wie das Ticket dasteht: als eine Zeile, über der Strecke (voll) oder darunter. Es zählt der größere der beiden Werte.
// offen: Die Zeile steht aufgeklappt da, weil hinter dem Schalter eine schnellere Verbindung wartet.
export function ticketAnsicht(lage) {
	const t = lage.ticket;
	if (t.zielErreicht) {
		const zeile = `Ticketziel ${t.ziel} erreicht. Den Rest der Reise deckt dieses Ticket nicht ab.`;
		return {voll: false, zielErreicht: true, zeile, name: zeile, stand: null, offen: false};
	}
	const zustand = ticketZustand(t);
	const groesste = Math.max(t.eigeneVersp ?? -Infinity, t.bahnVersp ?? -Infinity);
	const voll = zustand === 'pruefen' || zustand === 'aufgehoben' || (zustand === 'gilt' && groesste >= schwelleVon(t) - NAH_MIN);
	const name = TICKET_TEXT[zustand] ?? zustand;
	const nah = zustand === 'gilt' && groesste > 0 ? `jetzt ${versatz(groesste)}, fällt ab +${schwelleVon(t)} min` : null;
	return {voll, zielErreicht: false, zeile: nah ? `${name} · ${nah}` : name, name, stand: nah ?? TICKET_STAND[zustand] ?? null,
		offen: zustand === 'pruefen' && Boolean(lage.ankunft?.fallsFrei)};
}

// Die beiden Zahlen der Zugbindung: deine Ankunft und die Prognose der Bahn für den Zug des Tickets. Ohne Zugbindung: nichts.
export function zugbindungZeilen(lage) {
	const t = lage.ticket;
	if (!t || ohneZugbindung(t) || t.zustand === 'flex') return null;
	const feld = (label, min) => ({label, min, wert: min == null ? 'liegt nicht vor' : vonSchwelle(min, t)});
	return {
		deine: feld(`Am Ticketziel ${t.ziel}`, t.eigeneVersp ?? null),
		bahn: feld(`${t.zug ?? 'Zug'} laut Bahn`, t.bahnVersp ?? null),
		// Fehlt der Wert der Bahn, zeigt die Seite statt seines Felds diese Zeile.
		bahnFehlt: t.bahnVersp == null ? 'Bahn-Prognose fehlt' : null,
		erklaerung: t.ungeschuetzt
			? `Der Anschluss an ${t.anschlussZug} ist nicht durch dein Ticket geschützt: Er hebt die Zugbindung nicht auf.`
			: erklaerung(t),
	};
}

export {SCHNELLER_EMPFEHLEN_MIN};

// Die erlaubte Alternative, die mindestens so viel früher ankommt und mindestens knapp erreichbar ist.
// Empfehlung und Push wählen beide hier, damit sie dieselbe nennen. Ein Regionalzug anstelle des gebuchten Fernzugs steht
// nur in der Liste: Er gilt erst, wenn die Zugbindung aufgehoben ist (ersetzt).
export const schnellsteAlternative = (lage) => (lage.alternativen ?? [])
	.filter((o) => o.erlaubt && !o.ersetzt && o.gewinnMin != null && o.gewinnMin >= SCHNELLER_EMPFEHLEN_MIN && o.versatzMin != null && (o.stufe === 'sicher' || o.stufe === 'knapp'))
	.sort((x, y) => ms(x.ankunft) - ms(y.ankunft))[0];

// Die Anlässe der Empfehlung, die einen Zug zum Nehmen nennen.
const MIT_HANDLUNG = ['verpasst', 'ausfall', 'halt_fehlt', 'nicht_erreichbar', 'vorher', 'schneller'];

// Kommende Umstiege mit Stufe; der Umstieg i führt in plan[i + 1].
function kommendeUmstiege(lage) {
	const plan = lage.plan ?? [], aktuell = lage.aktuell ?? 0;
	return plan.slice(aktuell, -1).map((p, k) => ({u: p.umstieg, i: aktuell + k}))
		.filter((x) => x.u).map((x) => ({...x, stufe: stufeVon(x.u), zug: plan[x.i + 1]}));
}
const nichtErreichbar = (lage) => kommendeUmstiege(lage).find((x) => x.stufe === 'nicht_erreichbar');

// Die Handlung zum Satz der Empfehlung, als Knopf darunter: nur für eine Option der Lage, die das Ticket erlaubt.
// null: kein Knopf. Der Text nennt den ersten Zug, in den man einsteigt. zweit: Der Satz schickt zuerst noch zum
// geplanten Anschluss, der Knopf ist nur der zweite Weg.
export function handlung(lage) {
	const {anlass} = empfehlung(lage);
	if (!MIT_HANDLUNG.includes(anlass) || (anlass !== 'schneller' && lage.ankunft.weiter?.ersetzt)) return null;
	const option = anlass === 'schneller' ? schnellsteAlternative(lage) : optionInLage(lage, lage.ankunft.weiter?.optionId);
	if (!option?.erlaubt) return null;
	const {zug} = option.abschnitte[0];
	const zweit = anlass === 'nicht_erreichbar';
	return {optionId: option.id, zug, text: zweit ? `Gleich ${zug} nehmen` : `${zug} nehmen`, zweit};
}

// Die Zeile, wenn unter „Alternativen“ keine erlaubte steht; während einer Rückfrage immer. null: keine Zeile.
export function alternativenLeer(lage) {
	if (lage.frage) return 'Erst die Frage oben beantworten, dann rechnet die App weiter.';
	const alternativen = lage.alternativen ?? [];
	if (alternativen.some((o) => o.erlaubt)) return null;
	if (lage.letzteMeile?.kein) return keinBusMehr(lage);
	if (!(lage.inGefahr ?? lage.ankunft.geplatzt)) return 'Keine schnellere Verbindung. Du bist richtig unterwegs.';
	// Am Anschluss wird sie frei, sobald er verpasst ist: Dann gibt es sie, nur jetzt noch nicht.
	const dann = lage.ankunft.weiter ?? lage.ankunft.planB;
	if (dann?.nachVerpassenFrei) return `Noch ist nichts anderes erlaubt. ${dann.erster.zug} um ${uhr(dann.erster.ab)} ab ${dann.bahnhof.name} ist frei, sobald der Anschluss verpasst ist.`;
	return alternativen.length ? 'Keine erlaubte Weiterfahrt gefunden.' : 'Keine Weiterfahrt gefunden.';
}

// Ab diesem Alter der Suche, gemessen an der Runde, steht dabei, wann eine Alternative gefunden wurde.
export const ALT_GEFUNDEN_MIN = 10;

// Die Zwischenüberschrift über den Alternativen, die das Ticket nicht erlaubt, aus welchem Grund auch immer. Ohne
// Zugbindung (Flexpreis) liegt es daran, wie weit das Ticket reicht, beim Sparpreis manchmal auch.
export const GESPERRT_TITEL = 'Nur ohne Zugbindung';
export const gesperrtTitel = (ticket, vermerke = []) => ohneZugbindung(ticket) || vermerke.some((v) => v?.startsWith(REICHWEITE))
	? 'Mit deinem Ticket nicht erlaubt' : GESPERRT_TITEL;

// Wann man am Ausstieg ist, neben dessen Namen. null: Man steht schon dort, ohne bekannte Ankunft.
export const ausstiegZeit = (o) => o.seit ? `seit ${uhr(o.seit)}` : o.hier ? null : `an ${uhr(o.eigenAn)}`;

// Erlaubte in ihrer Ordnung, nicht erlaubte nach Ankunft.
export const nachErlaubnis = (liste) => ({
	erlaubt: liste.filter((o) => o.erlaubt),
	gesperrt: liste.filter((o) => !o.erlaubt).sort((a, b) => ms(a.ankunft) - ms(b.ankunft)),
});

// Was eine Alternative über sich sagt: Grund, Ankunft am Ziel, Versatz gegen den Plan, Detailzeile,
// eigene Zeit am Ausstieg und der Knopf. Nicht erlaubte nennen ihren Ausstieg selbst, sie stehen in keiner Gruppe.
export function alternativeZeilen(o, lage) {
	const details = [
		`${o.pufferMin} min Puffer${dazuFuss(o.pufferFussMin)}`,
		o.zusatzUmstiege > 0 && `${o.zusatzUmstiege} ${o.zusatzUmstiege === 1 ? 'zusätzlicher Umstieg' : 'zusätzliche Umstiege'}`,
		// Überholt der nächste Zug diesen, kostet das Verpassen nichts.
		o.folge?.spaeterMin > 0 && `bei verpasstem Anschluss ${o.folge.spaeterMin} min später`,
		o.letzte && stufeVon(o) !== 'sicher' && 'letzte gefundene Verbindung heute',
		o.stand && minuten(lage.zeit, o.stand) >= ALT_GEFUNDEN_MIN && `gefunden um ${uhr(o.stand)}`,
	].filter(Boolean).join(' · ');
	return {
		grund: o.erlaubt ? o.vermerk || null : `Mit diesem Ticket nicht erlaubt: ${o.vermerk}`,
		knopf: o.erlaubt ? {text: 'Die nehme ich', zweit: false} : {text: 'Trotzdem nehmen (Ticket gilt nicht)', zweit: true},
		ausstieg: o.erlaubt ? null : [`Aussteigen in ${o.ausstieg.name}`, ausstiegZeit(o)].filter(Boolean).join(', '),
		an: `an ${lage.reiseziel ?? lage.plan.at(-1)?.nach?.name} ${uhr(o.ankunft)}`,
		// Der Weg von der letzten Haltestelle zum Ziel, hinter den Fahrten.
		fuss: bisHalt(o.abschnitte?.at(-1)),
		versatzMin: o.versatzMin ?? minuten(o.ankunft, lage.ankunft.plan),
		details,
		// seit: Man steht schon an diesem Bahnhof.
		eigen: o.seit ? `Du bist seit ${uhr(o.seit)} in ${o.ausstieg.name}` : o.hier ? `Du bist schon in ${o.ausstieg.name}` : `Du bist um ${uhr(o.eigenAn)} in ${o.ausstieg.name}`,
		// Die anderen Bahnhöfe, an denen man in denselben Zug umsteigen kann.
		auch: (o.erlaubt ? o.auch ?? [] : []).map((x) => ({
			id: x.id,
			text: `Auch in ${x.ausstieg.name} möglich: ${[ausstiegZeit(x), `${x.pufferMin} min Puffer`].filter(Boolean).join(', ')}${x.stufe === 'sicher' ? '' : ` (${STUFE_WORT[x.stufe] ?? x.stufe})`}`,
			knopf: `${ms(x.eigenAn) < ms(o.eigenAn) ? 'Schon' : 'Erst'} in ${x.ausstieg.name} umsteigen`,
		})),
	};
}

// Eine Verbindung als Zeile. vorgeschlagen: die, die Satz und Push nennen (ankunft.weiter oder planB). Hell steht sie,
// wenn der Plan reißt und die App sie empfiehlt: nicht den Regionalzug, der erst nach aufgehobener Zugbindung gilt. Hält
// der Plan noch (gefährdet), steht Plan B nur im Umriss: Die weiße Fläche hieße „nimm die“, der Satz sagt das Gegenteil.
// Ist sie erst nach dem verpassten Anschluss frei, steht genau das da, nicht „nicht erlaubt“.
// hinweis.zuerst und gedimmt: Sie ersetzt einen Zug des Tickets. Die Bedingung steht dann vor der Ampel, die Lampe halb.
export function verbindungZeile(o, lage, {vorgeschlagen = false} = {}) {
	const w = vorgeschlagen ? lage.ankunft.weiter ?? lage.ankunft.planB : null;
	const bald = Boolean(w?.nachVerpassenFrei);
	const [erster, ...danach] = o.abschnitte;
	const stufe = stufeVon(o), gleis = erster.halte?.[0]?.gleis;
	const wort = o.erlaubt || bald ? STUFE_WORT[stufe] ?? stufe : 'nicht erlaubt';
	const empfohlen = vorgeschlagen && !w?.ersetzt, reisst = Boolean(lage.ankunft.weiter);
	const zuerst = !bald && Boolean(o.vermerk && o.erlaubt && o.ersetzt);
	return {
		hell: empfohlen && reisst,
		umriss: empfohlen && !reisst,
		gedimmt: zuerst,
		zeichen: o.erlaubt || bald ? ZEICHEN[stufe] ?? null : null,
		titel: `${erster.zug} um ${uhr(erster.ab ?? erster.planAb)}`,
		dann: danach.length ? `dann ${danach.map((a) => a.zug).join(', ')}` : null,
		unter: `${wort}, ${pufferText({pufferMin: o.pufferMin, fussMin: o.pufferFussMin})}${gleis ? `, Gleis ${gleis}` : ''}`,
		an: uhr(o.ankunft),
		versatz: versatzText(o.versatzMin ?? minuten(o.ankunft, lage.ankunft.plan)),
		hinweis: bald ? {text: FREI_NACH_VERPASSEN, zuerst: false} : o.vermerk ? {text: o.vermerk, zuerst} : null,
	};
}

const AUSWEGE_MAX = 3;
const abfahrtVon = (a) => a.ab ?? a.planAb;

// Steht eine Option nur als anderer Bahnhof bei denselben Zügen (auch), fehlt ihr der Laufweg: Er steht an der Karte.
function mitLaufweg(lage, o) {
	const karte = [...(lage.alternativen ?? []), ...(lage.weitere ?? [])].find((x) => x.auch?.includes(o));
	if (!karte) return o;
	return {...o, abschnitte: o.abschnitte.map((a) => {
		const halte = karte.abschnitte.find((x) => x.zug === a.zug && gleicherHalt(x.nach, a.nach))?.halte;
		const ab = (halte ?? []).findIndex((h) => gleicherHalt(h, a.von));
		return ab < 0 ? a : {...a, halte: halte.slice(ab)};
	})};
}

// Womit es am gerissenen oder gefährdeten Umstieg weitergeht: zuerst die Verbindung, die Satz und Push nennen, dann
// erlaubte vom selben Bahnhof in der Ordnung der Liste. Ist der Anschluss nur gefährdet, zählt nur, was nach ihm fährt:
// Wer ihn verpasst, hat jeden früheren Zug auch verpasst. i: der Umstieg, um den es geht. null: nichts zu zeigen.
export function auswege(lage) {
	if (lage.beendet || lage.frage || lage.letzteMeile?.kein) return null;
	const stelle = weiterStelle(lage);
	const gefahr = stelle ? null : kommendeUmstiege(lage).find((x) => x.stufe === 'gefaehrdet');
	if (!stelle && !gefahr) return null;
	const w = stelle ? stelle.weiter : lage.ankunft.planB ?? null;
	const bei = w?.bahnhof ?? gefahr?.u.bahnhof ?? {name: stelle.ort};
	const erste = w ? optionInLage(lage, w.optionId) : null;
	const danach = (o) => !gefahr || ms(abfahrtVon(o.abschnitte[0])) > ms(abfahrtVon(gefahr.zug));
	const weitere = (lage.alternativen ?? []).filter((o) => o.erlaubt && o.id !== erste?.id && gleicherHalt(o.ausstieg, bei) && danach(o));
	const optionen = [...(erste ? [mitLaufweg(lage, erste)] : []), ...weitere].slice(0, AUSWEGE_MAX);
	return optionen.length ? {i: stelle?.i ?? gefahr.i, titel: stelle ? 'Stattdessen' : 'Falls es nicht klappt', optionen, vorgeschlagen: erste?.id ?? null} : null;
}

// Was an der Weiche steht, wenn dort keine Verbindung steht. null: Es steht eine da, oder der Plan hält.
export const stelleLeer = (lage) => !weiterStelle(lage) || auswege(lage) ? null
	: lage.letzteMeile?.kein ? keinBusMehr(lage) : alternativenLeer(lage);

// Solange der nächste Umstieg klappt: womit es sonst weiterginge.
export function sonstZeile(lage) {
	const s = lage.sonst;
	if (!s || lage.frage || lage.beendet) return null;
	return `Sonst ${s.erster.zug} um ${uhr(s.erster.ab)}, an ${uhr(s.ankunft)}${s.ersetzt ? ', gilt erst, wenn die Zugbindung aufgehoben ist' : ''}`;
}

// Wohin „Sonst …“ führt: die Kennung der Zeile in der Liste, in der die Verbindung steht, auch wenn sie dort nur als
// anderer Bahnhof bei denselben Zügen (auch) vorkommt. null: Sie steht in keiner.
export function sonstZiel(lage) {
	const id = lage.sonst?.optionId;
	if (id == null) return null;
	return [...(lage.alternativen ?? []), ...(lage.weitere ?? [])].find((o) => o.id === id || o.auch?.some((x) => x.id === id))?.id ?? null;
}

// Der Abschnitt „Alternativen“ unter der Strecke: was nicht schon am Umstieg steht. null: nichts übrig und nichts zu sagen.
// Fand die App einen eingetippten Zug nicht (zugFehlt), steht hier alles, was zur Wahl steht, auch was der Umstieg schon
// zeigt: Dorthin führt der Anker, und der Satz sagt „Wähle unten“. Ruht die Suche, bleibt der Abschnitt für ihren Hinweis.
export function alternativenRest(lage, {zugFehlt = null} = {}) {
	const wege = zugFehlt ? null : auswege(lage);
	const schon = new Set((wege?.optionen ?? []).map((o) => o.id));
	const alternativen = (lage.alternativen ?? []).filter((o) => !schon.has(o.id))
		.map((o) => o.auch ? {...o, auch: o.auch.filter((x) => !schon.has(x.id))} : o);
	const leer = wege || stelleLeer(lage) ? null : alternativenLeer(lage);
	if (!alternativen.length && !lage.weitere?.length && !leer && !zugFehlt && !lage.suchpause) return null;
	return {titel: wege ? 'Weitere Alternativen' : 'Alternativen', alternativen, leer};
}

const KEINE_WEITERFAHRT = 'Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.';
const gleisText = (p) => p?.gleisAb ? `, Gleis ${p.gleisAb}` : '';
const ms = (iso) => new Date(iso).getTime();

// Die eine Zeile, die sagt, was jetzt zu tun ist; die erste passende Zeile der Vorrangfolge gilt.
// zusatz (Q14): ein Hinweis, der an jede Zeile gehört, wenn die Zugbindung zu prüfen ist.
export function empfehlung(lage) {
	const ohne = (text, anlass) => ({text, zusatz: null, anlass});
	if (lage.beendet) return ohne(null, null);
	if (lage.frage) return ohne(lage.frage.text, 'frage');

	const plan = lage.plan ?? [];
	const aktuell = lage.aktuell ?? 0;
	const hier = plan[aktuell];
	const a = lage.ankunft ?? {};
	const w = a.weiter ?? null;

	const empfohlen = w?.ankunft ?? a.planB?.ankunft ?? a.erwartet ?? null;
	const f = a.fallsFrei;
	const zusatz = ticketZustand(lage.ticket) === 'pruefen' && f?.ab && (!empfohlen || ms(f.ankunft) < ms(empfohlen))
		? `Im DB Navigator prüfen, ob die Zugbindung aufgehoben ist. Dann wäre ${f.zuege} um ${uhr(f.ab)} schneller.`
		: null;
	const mit = (text, anlass) => ({text: satz(text), zusatz, anlass});
	// Fehlt eine Weiterfahrt, entfällt der Teil „Nimm …“ und es gilt der Satz der Zeile 12. Eine Lage von vor dem
	// Umbau kennt die Weiterfahrt nicht als Feld, nur ihre Ankunft: Dann nicht behaupten, es gebe keine.
	const alteWeiterfahrt = a.weiter === undefined && a.geplatzt && a.erwartet;
	const keinBus = lage.letzteMeile?.kein ? keinBusMehr(lage) : null;
	const ohneWeiter = (vorn = null) => keinBus ? mit([vorn, keinBus].filter(Boolean).join(' '), 'kein_bus') : alteWeiterfahrt
		? mit([vorn, `Die Weiterfahrt steht unten, frühestens an ${uhr(a.erwartet)}.`].filter(Boolean).join(' '), 'weiter_unten')
		: mit([vorn, KEINE_WEITERFAHRT].filter(Boolean).join(' '), 'keine_weiterfahrt');
	const frei = w?.nachVerpassenFrei ? ', nach verpasstem Anschluss frei' : '';
	const erst = w?.ersetzt ? ` Er ersetzt deinen ${w.ersetzt} und gilt erst, wenn die Zugbindung aufgehoben ist.` : '';
	const nimm = (vorn, anlass, zusatzFrei = '') => w && !keinBus
		? mit(`${vorn} ${w.ersetzt ? 'Möglich wäre' : 'Nimm'} ${w.erster.zug} um ${uhr(w.erster.ab)} ab ${w.bahnhof.name}${zusatzFrei}.${erst}`, anlass)
		: ohneWeiter(vorn);

	if (hier?.ausfall && !hier.haltFehlt) return nimm(`${hier.zug} fällt aus.`, 'ausfall');
	if (lage.verpasst) {
		// lage.verpasst nennt nur den Bahnhof: der Umstieg dort bestimmt den Zug.
		const i = plan.findIndex((p) => p.umstieg?.bahnhof?.name === lage.verpasst.bahnhof);
		return nimm(`${plan[(i >= 0 ? i : aktuell) + 1]?.zug ?? 'Der Anschluss'} ist weg.`, 'verpasst');
	}
	const kommende = kommendeUmstiege(lage);
	const nicht = kommende.find((x) => x.stufe === 'nicht_erreichbar');

	const fehlt = plan.slice(aktuell).find((p) => p.haltFehlt);
	if (fehlt) {
		const vorn = `${haeltNicht(fehlt, fehlt.nach.name)}.`;
		if (!w || keinBus) return ohneWeiter(vorn);
		if (fehlt.ersatz && gleicherHalt(w.bahnhof, fehlt.ersatz)) {
			return mit(`${vorn} In ${fehlt.ersatz.name} aussteigen, dann ${w.erster.zug} um ${uhr(w.erster.ab)}.${erst}`, 'halt_fehlt');
		}
		// Die Weiterfahrt beginnt anderswo, an einem früheren Bruch: Dann gilt dessen Zeile.
		if (!nicht) return nimm(vorn, 'halt_fehlt');
	}

	if (nicht) {
		// Der Anschlusszug fällt aus: nicht zu ihm schicken.
		if (nicht.u.ausfall) return nimm(`${nicht.zug.zug} fällt aus.`, 'ausfall', frei);
		const dort = woerter(nicht.zug.zug);
		const hin = `In ${nicht.u.bahnhof.name} ${dort.zum} gehen${gleisText(nicht.zug)}.`;
		if (keinBus) return mit(`${hin} Ist ${dort.er} weg, fährt heute ${lage.letzteMeile.kein} mehr bis ${lage.letzteMeile.ziel}.`, 'kein_bus');
		if (!w) return ohneWeiter();
		// Besser schon vorher anders fahren, statt es am Anschluss zu versuchen.
		if (!gleicherHalt(w.bahnhof, nicht.u.bahnhof)) {
			const vorn = `${nicht.zug.zug} ist in ${nicht.u.bahnhof.name} voraussichtlich nicht zu erreichen.`;
			return hier?.status === 'kommt' && gleicherHalt(w.bahnhof, hier.von) ? nimm(vorn, 'vorher')
				: mit(`${vorn} In ${w.bahnhof.name} aussteigen, dann ${w.erster.zug} um ${uhr(w.erster.ab)}.`, 'vorher');
		}
		return mit(`${hin} Ist ${dort.er} weg: ${w.erster.zug} um ${uhr(w.erster.ab)}${frei}.${erst}`, 'nicht_erreichbar');
	}
	const gefahr = kommende.find((x) => x.stufe === 'gefaehrdet');
	if (gefahr) {
		const zeit = gefahr.u.pufferMin != null ? ` ${gefahr.u.pufferMin} min zum Umsteigen${dazuFuss(gefahr.u.fussMin)}.` : '';
		return mit(`In ${gefahr.u.bahnhof.name} zügig ${woerter(gefahr.zug.zug).zum}${gleisText(gefahr.zug)}.${zeit}`, 'gefaehrdet');
	}
	if (a.geplatzt) return ohneWeiter();

	const schneller = schnellsteAlternative(lage);
	if (schneller) {
		const erster = schneller.abschnitte[0];
		const amStart = hier?.status === 'kommt' && hier.von?.id === schneller.ausstieg?.id;
		const wo = amStart ? `ab ${schneller.ausstieg.name} ${erster.zug} um ${uhr(erster.ab)}` : `in ${schneller.ausstieg.name} aussteigen, ${erster.zug} um ${uhr(erster.ab)}`;
		return mit(`Schneller: ${wo}. An ${uhr(schneller.ankunft)}, ${versatz(schneller.versatzMin)} statt ${versatz(a.abweichungMin)}.`, 'schneller');
	}

	if (hier?.status === 'kommt') {
		if (aktuell === 0) return mit(`Um ${uhr(hier.ab)} in ${hier.zug} einsteigen${gleisText(hier)}.`, 'abfahrt');
		return mit(`In ${hier.von.name} auf ${hier.zug} warten${gleisText(hier)}, ab ${uhr(hier.ab)}.`, 'warten');
	}
	const naechster = kommende[0];
	if (!naechster) return mit(`Bis ${hier.nach.name} sitzen bleiben${dannFuss(hier)}.`, 'sicher');
	const bis = `Bis ${naechster.u.bahnhof.name} sitzen bleiben, dann`;
	if (naechster.stufe === 'knapp') return mit(`${bis} zügig in ${naechster.zug.zug}${gleisText(naechster.zug)}. ${naechster.u.pufferMin} min${dazuFuss(naechster.u.fussMin)}.`, 'knapp');
	if (naechster.u.fussMin > 0) return mit(`${bis} ${naechster.u.fussMin} min zu Fuß ${woerter(naechster.zug.zug).zum}${gleisText(naechster.zug)}.`, 'sicher');
	return mit(`${bis} ${naechster.zug.zug}${gleisText(naechster.zug)}.`, 'sicher');
}

// Der Rückblick „Was die App angezeigt hat“: je Runde das Kopfwort der Ankunftskarte wie auf der Seite, nur die Runden,
// in denen sich etwas geändert hat (Ankunft, Kopfwort, Zugbindung, Verspätung des Zugs).
// lagen: verlauf() – je Runde {zeit, ankunft, ticket, zugVersp, zug, beendet, aktuell, verpasst, plan}.
export function anzeigeWechsel(lagen) {
	const zeilen = lagen.map((l) => ({
		zeit: l.zeit, erwartet: l.ankunft?.erwartet ?? null, abweichungMin: l.ankunft?.abweichungMin ?? null,
		zugVersp: l.zugVersp ?? null, zug: l.zug ?? null,
		kopf: l.plan ? kopf(l) : {text: null, farbe: l.ankunft?.ampel ?? 'unbekannt'},
		ticket: ticketZustand(l.ticket) ?? null,
	}));
	return zeilen.filter((z, i) => {
		const v = zeilen[i - 1];
		return !v || uhr(v.erwartet) !== uhr(z.erwartet) || v.kopf.text !== z.kopf.text || v.kopf.farbe !== z.kopf.farbe
			|| v.ticket !== z.ticket || v.zugVersp !== z.zugVersp;
	});
}

// Die Zugbindung in einem Wort, nach ticketZustand.
export const TICKET_WORT = {gilt: 'gilt', pruefen: 'womöglich aufgehoben, zu prüfen', eigene: 'womöglich aufgehoben, zu prüfen', aufgehoben: 'aufgehoben', flex: 'Flexpreis', nahverkehr: 'keine, nur Nahverkehr'};

export const anzeigeTitel = (anzahl) => ({titel: 'Was die App angezeigt hat', wort: `${anzahl} Wechsel`});

// Je Wechsel aus anzeigeWechsel: Uhrzeit, Kopfwort und darunter nur, was sich zur Zeile davor geändert hat.
// Die erste Zeile zeigt alles, was vorhanden ist.
export function wechselZeilen(wechsel) {
	return wechsel.map((w, i) => {
		const v = wechsel[i - 1];
		const unten = [];
		if (v ? uhr(v.erwartet) !== uhr(w.erwartet) : w.erwartet) {
			unten.push(!w.erwartet ? 'Ankunft offen' : `Ankunft ${uhr(w.erwartet)}${w.abweichungMin != null ? ` (${versatz(w.abweichungMin)})` : ''}`);
		}
		if (w.zugVersp != null && (!v || v.zugVersp !== w.zugVersp || v.zug !== w.zug)) unten.push(`${w.zug ?? 'Zug'} ${versatz(w.zugVersp)}`);
		if (TICKET_WORT[w.ticket] && v?.ticket !== w.ticket) unten.push(`Zugbindung ${TICKET_WORT[w.ticket]}`);
		return {zeit: w.zeit, kopf: w.kopf, unten};
	});
}

// Der Hinweis, wenn das Tageskontingent der Verbindungssuche aufgebraucht ist: von wann die gezeigten Alternativen sind
// und ab wann wieder gesucht wird. null, solange gesucht wird.
export function suchpauseText(lage) {
	if (!lage.suchpause) return null;
	const zeiten = [...(lage.alternativen ?? []), ...(lage.weitere ?? [])].map((o) => o.stand).filter(Boolean).sort();
	const von = uhr(zeiten[0]), bis = uhr(zeiten.at(-1));
	const alter = !zeiten.length ? 'Bis dahin kommen keine neuen Alternativen dazu.'
		: `Die Alternativen ${von === bis ? `stammen von ${von} Uhr` : `wurden zwischen ${von} und ${bis} Uhr gefunden`} und können überholt sein.`;
	return `${KONTINGENT_LEER} ${alter} Verspätungen und deine Ankunft bleiben aktuell.`;
}

// Woher eine Zeit stammt: das Zeichen hinter der Zeit, erklärt in der Fußzeile.
export const QUELLEN = {db: 'Bahn', transitous: 'Transitous', geschaetzt: 'geschätzt', fahrplan: 'Fahrplan'};
// Die Zeile in der Fußzeile, hinter der die Legende aufklappt.
export const LEGENDE_TITEL = 'Was die Zeichen an den Zeiten heißen';
export const QUELLEN_LEGENDE = 'Zeichen an den Zeiten: „Bahn“ ist die Prognose der Deutschen Bahn. „Transitous“ ist Echtzeit von Transitous. „geschätzt“ ist aus den Halten davor und danach gerechnet. „Fahrplan“ heißt: ohne Echtzeit. „eigene Rechnung“ hat die App selbst gerechnet.';

// Jeder Zwischenhalt trägt sein eigenes Zeichen, auch wenn es mit dem des Zugs übereinstimmt. Alte Halte ohne Quelle: null.
export const quelleAmHalt = (halt) => halt.quelle ?? null;

// Die Verspätung an einem Halt in Minuten, gegen seinen eigenen Plan, wie auf der Uhr abgelesen. Negativ: früher.
// null: pünktlich, Zeit unbekannt, oder der Halt entfällt.
export const verspaetungAmHalt = (halt) => halt.ausfall ? null : minuten(halt.zeit, halt.plan) || null;

export const zwischenhalteText = (anzahl, richtung) =>
	`${anzahl} ${anzahl === 1 ? 'Zwischenhalt' : 'Zwischenhalte'}${richtung ? `, Richtung ${richtung}` : ''}`;

// Die Zeile unter dem Zug, die seinen Laufweg aufklappt. fahrt: Fortschritt, wenn man in ihm sitzt. null: Laufweg unbekannt.
export function laufwegText(p, fahrt) {
	const anzahl = p.halte?.length ?? 0;
	if (anzahl < 2) return null;
	if (fahrt?.naechster) return `Nächster Halt ${fahrt.naechster.name}, an ${uhr(fahrt.naechster.zeit)}`;
	return anzahl > 2 ? zwischenhalteText(anzahl - 2, p.richtung) : `ohne Zwischenhalt${p.richtung ? `, Richtung ${p.richtung}` : ''}`;
}

// Der Titel einer Reise in der Kopfleiste. Der Strich hängt am ersten Namen: Umgebrochen wird danach, nicht davor.
export const reiseTitel = (start, ziel) => `${start}\u00a0– ${ziel}`;

// Hält in großer Schrift zusammen, was zusammengehört: „RE 5“, „Gleis 3“, „um 21:59“, „4 min“. Nur zum Anzeigen.
export const zusammen = (text) => text.replace(/(?<![\p{L}\d])([A-ZÄÖÜ]{1,4}|Gleis|Fern|Bus|[Uu]m) (?=\d)|(?<=\d) (?=min\b)/gu, (_, wort = '') => `${wort}\u00a0`);

// Was am Zug nicht stimmt, rot neben dem Zugschild. Hält er nur am Umstieg nicht, fährt er trotzdem.
export function zugStoerung(p) {
	if (!p.ausfall) return null;
	if (!p.haltFehlt) return 'fällt aus';
	const wer = istStadt(p) ? `Laut Transitous hält ${woerter(p.zug).der}` : 'Laut Bahn hält der Zug';
	return satz(`${wer} nicht in ${p.nach.name}.${p.ersatz ? ` Letzter Halt davor: ${p.ersatz.name}.` : ''}`);
}

export function zugOhneDaten(p) {
	if (p.gefunden !== false) return null;
	const zu = !istStadt(p) ? 'diesem Zug' : woerter(p.zug).wort === 'Bus' ? 'diesem Bus' : 'dieser Bahn';
	return `Keine Live-Daten zu ${zu}, gezeigt ist der Fahrplan.`;
}

// Ein angekommener Zug in einer leisen Zeile: „ICE 73, an Karlsruhe 21:32, +9 min“.
export const zugVorbei = (p) => [p.zug, `an ${p.nach.name} ${uhr(p.an ?? p.planAn)}`, p.verspAn != null && versatzText(p.verspAn)].filter(Boolean).join(', ');

// ---------- Rückblick: Die gebuchte Fahrt ----------

export const GEBUCHT_TITEL = 'Die gebuchte Fahrt';
export const WEITER_TITEL = 'So wärst du weitergekommen';
export const GEBUCHT_UNBESTIMMT = 'Wann du mit der gebuchten Fahrt angekommen wärst, ließ sich nicht bestimmen.';
export const GEBUCHT_ALT = 'Für diese Reise wurde die gebuchte Fahrt noch nicht mitverfolgt.';
// Die kleinen Wörter des Abschnitts, für die Seite.
export const GEBUCHT_WORTE = {geplant: 'geplant', tatsaechlich: 'tatsächlich', umstieg: 'Umstieg', lautFahrplan: 'laut Fahrplan', prognose: 'Prognose', angenommen: '(angenommen)'};
export const MIT_GEBUCHT = 'Mit der gebuchten Fahrt';
const LAUT_FAHRPLAN = GEBUCHT_WORTE.lautFahrplan;
const PROGNOSE = GEBUCHT_WORTE.prognose;

export const minText = (m) => `${m < 0 ? '−' : ''}${Math.abs(m)} min`;
const plusText = (m) => m > 0 ? `+${m} min` : m < 0 ? `−${-m} min` : '±0 min';
const echteQuelle = (q) => Boolean(q) && q !== 'fahrplan';

// Die Optionen unter „Andere Optionen“: ohne den früheren Eintrag „bisheriger Plan“, der nur auf die Ankunft des
// letzten Zugs schaute (eine Ankunft, die es so nie gegeben hätte). Den zeigt jetzt „Die gebuchte Fahrt“.
export const andereOptionen = (verfolgt) => (verfolgt ?? []).filter((e) => e.name !== 'bisheriger Plan');

// War die vermerkte Ankunft nur angenommen (Rückfrage ohne Antwort)?
export const ankunftAngenommen = (protokoll) => Boolean((protokoll ?? []).find((p) => p.art === 'angekommen')?.daten?.angenommen);

// Ein Umstieg zwischen zwei gebuchten Zügen: geplante und tatsächliche Minuten. Stammen beide Seiten nur aus dem
// Fahrplan, gibt es keine tatsächlichen Minuten zu nennen. Steht er noch nicht fest, ist es eine Prognose.
function umstiegAnsicht({bahnhof, planMin, istMin: gerechnet, stufe, fest}, ankommend, abfahrend) {
	// Aus den Zeiten, die daneben stehen (gespeicherte Minuten waren früher auf Sekunden gerundet).
	const fuss = fussZwischen(ankommend, abfahrend);
	const istMin = gerechnet == null ? null : minuten(abfahrend.ab, ankommend.an) - fuss;
	const ist = istMin != null && (echteQuelle(ankommend.quelleAn) || echteQuelle(abfahrend.quelleAb)) ? istMin : null;
	const wort = fest ? GEBUCHT_WORTE.tatsaechlich : PROGNOSE;
	const name = bahnhof?.name ?? ankommend.nach?.name;
	const teile = [planMin != null && `${minText(planMin)} geplant`, ist != null && `${minText(ist)} ${wort}`].filter(Boolean);
	return {
		bahnhof: name, geplant: planMin != null ? minText(planMin) : null, tatsaechlich: ist != null ? minText(ist) : null, istWort: wort, fuss: dazuFuss(fuss),
		reisst: ist != null && (ist < 0 || (ist === 0 && stufe === 'nicht_erreichbar')), text: `Umstieg ${name}${teile.length ? `: ${teile.join(' · ')}${dazuFuss(fuss)}` : ''}`,
	};
}

// Eine Zeit mit ihrer Planzeit: die Uhrzeit, die Abweichung, und ob sie nur aus dem Fahrplan stammt.
const zeitAnsicht = (ist, plan, quelle) => ({zeit: uhr(ist ?? plan), min: minuten(ist ?? plan, plan), lautFahrplan: quelle === 'fahrplan'});

// Ein gebuchter Zug als Zeile. z: Form der Züge in gebucht.js (zugVon). sicher: Die Zeiten stehen fest (sonst Prognose).
function zugAnsicht(z, sicher) {
	const nie = faehrtNie(z);
	const ab = nie ? null : zeitAnsicht(z.ab, z.planAb, z.quelleAb);
	// Fällt der Ausstieg aus, endet die Fahrt am letzten bedienten Halt (ersatz): dessen Zeit, ohne Planzeit zum Vergleich.
	const ende = z.ausfall || z.haltFehlt;
	const an = nie ? null : !ende ? zeitAnsicht(z.an, z.planAn, z.quelleAn)
		: z.ersatz?.an ? {zeit: uhr(z.ersatz.an), min: null, lautFahrplan: z.quelleAn === 'fahrplan'} : null;
	return {
		zug: z.zug, strecke: `${z.von.name} – ${z.nach.name}`,
		geplant: `${uhr(z.planAb)} – ${uhr(z.planAn)}`,
		tatsaechlich: !ab ? null : an ? `${ab.zeit} – ${an.zeit}` : `ab ${ab.zeit}`,
		ist: {ab, an},
		lautFahrplan: {ab: z.quelleAb === 'fahrplan', an: z.quelleAn === 'fahrplan'},
		prognose: !nie && !sicher,
		// Das Wort vor den Zeiten, wie bei den Umstiegen (umstiegAnsicht): fest „tatsächlich“, sonst „Prognose“.
		istWort: !nie && !sicher ? PROGNOSE : GEBUCHT_WORTE.tatsaechlich,
		// Der Fußweg vom letzten Ausstieg zum Ziel.
		danach: z.fussDanachMin > 0 ? `dann ${z.fussDanachMin} min zu Fuß` : null,
		ausfall: z.haltFehlt ? `hält nicht in ${z.nach.name}` : z.ausfall ? 'fällt aus' : null,
		notiz: z.ersatz?.name ? `fuhr nur bis ${z.ersatz.name}` : null,
		bruch: null, bruchArt: null, umstieg: null, gewechselt: null,
	};
}

// Die Fahrten, zu denen die letzte noch gültige Antwort „Anderer Zug“ war, als frageSchluessel: Der Name allein reicht
// nicht, denn der Zug, den man stattdessen nahm, kann genauso heißen.
export function andersGeantwortet(protokoll) {
	const letzte = new Map();
	for (const p of protokoll ?? []) {
		if ((p.art === 'antwort' || p.art === 'antwort-zurueck') && p.daten?.schluessel) letzte.set(p.daten.schluessel, p);
	}
	return [...letzte.values()].filter((p) => p.art === 'antwort' && p.daten.anders).map((p) => p.daten.schluessel);
}

// Wo man von der gebuchten Fahrt abgewichen ist: an dem gebuchten Zug, an dessen Stelle etwas anderes kam. d: erster
// abweichender Abschnitt (abweichungVomGebuchten). Ohne geänderten Plan zählt eine noch gültige Antwort „Anderer Zug“
// auf die Rückfrage nach einem gebuchten Zug. {index, text} oder null.
function wechselStelle(reise, ursprung, d, protokoll) {
	const abschnitte = reise.abschnitte ?? [];
	if (d >= 0 && d < ursprung.length) {
		// Gekürzt: Man ist aus demselben Zug früher ausgestiegen, weiter ging es mit dem nächsten Abschnitt.
		const gekuerzt = gleicheFahrt(abschnitte[d], ursprung[d]);
		const neu = gekuerzt ? abschnitte[d + 1] : abschnitte[d];
		return {index: d, text: neu ? `hier bist du gewechselt: ${neu.zug} ab ${neu.von.name}`
			: gekuerzt ? `hier bist du gewechselt: ausgestiegen in ${abschnitte[d].nach.name}` : 'hier bist du gewechselt'};
	}
	if (d >= 0) return null;
	const anders = andersGeantwortet(protokoll);
	const index = ursprung.findIndex((a) => anders.includes(frageSchluessel(a.zug, a.planAb)));
	return index < 0 ? null : {index, text: `hier bist du gewechselt: ${woerter(ursprung[index].zug).inAnderen}`};
}

// Eine Zeile mit Uhrzeit und Abweichung zur geplanten Ankunft der gebuchten Fahrt.
function ankunftZeile(label, zeit, planAn, {zusatz = null, angenommen = false} = {}) {
	const versatzMin = minuten(zeit, planAn);
	return {
		label, zeit: uhr(zeit), versatzMin, zusatz, angenommen,
		text: `${label}: ${uhr(zeit)}${zusatz ? ` ${zusatz}` : ''} (${plusText(versatzMin)})${angenommen ? ` ${GEBUCHT_WORTE.angenommen}` : ''}`,
	};
}

// Was am Ende des Abschnitts steht: ob die gebuchte Fahrt gehalten hat, wann man mit ihr angekommen wäre, und der
// Vergleich mit der tatsächlichen Ankunft (nur wenn man abgewichen ist; vergleich in gebucht.js).
function ergebnisZeilen(e, g, {ankunft, angenommen}) {
	if (g.eigenerWeg) return [{text: `Ab ${e.bruch.bahnhof?.name ?? 'dort'} bist du deinen eigenen Weg weitergefahren.`}];
	if (g.unbestimmt) return [{text: GEBUCHT_UNBESTIMMT}];
	if (g.offen) return [{label: MIT_GEBUCHT, wert: 'wird noch verfolgt', text: `${MIT_GEBUCHT}: wird noch verfolgt`}];
	const planAn = planAnkunft(e.zuege.at(-1));
	// Abgeschlossen, ohne dass die Ankunft feststand (Obergrenze): die letzte Prognose, nicht als bestätigt ausgegeben.
	const prognose = Boolean(gebuchtAnkunft({...e, fertig: false})?.offen);
	const zusatz = g.quelle === 'fahrplan' ? LAUT_FAHRPLAN : prognose ? PROGNOSE : null;
	const gebucht = ankunftZeile(MIT_GEBUCHT, g.zeit, planAn, {zusatz});
	const zeilen = e.bruch ? [] : [{text: 'Die gebuchte Fahrt hat gehalten.'}];
	const v = vergleich(e, ankunft, angenommen);
	if (!v) return minuten(g.zeit, planAn) !== 0 || e.bruch ? [...zeilen, gebucht] : zeilen;
	const differenz = v.diffMin < 0 ? `Durch das Umplanen ${-v.diffMin} min früher`
		: v.diffMin > 0 ? `Durch das Umplanen ${v.diffMin} min später` : 'Gleich schnell wie die gebuchte Fahrt';
	return [...zeilen, gebucht, ankunftZeile('Tatsächlich angekommen', v.tatsaechlich, planAn, {angenommen: v.angenommen}),
		{text: differenz, differenzMin: v.diffMin}];
}

// Alte Reisen ohne Eintrag: die gebuchten Züge mit den letzten bekannten Zeiten der letzten Lage (ohne Wechsel aus
// lage.plan, nach einem Wechsel aus lage.gebucht), sonst laut Fahrplan. Ohne Bruchstelle und ohne Vergleich.
function alteZuege(ursprung, d, lage) {
	const quelle = (d < 0 ? lage?.plan : lage?.gebucht?.zuege) ?? [];
	const zuege = ursprung.map((a) => {
		const p = quelle.find((x) => x.zug === a.zug && x.planAb === a.planAb);
		const q = (eigen) => !p ? 'fahrplan' : eigen ?? (p.echtzeit ? 'transitous' : 'fahrplan');
		return {
			...a, ab: p?.ab ?? a.planAb, an: p?.an ?? a.planAn, quelleAb: q(p?.quelleAb), quelleAn: q(p?.quelleAn),
			ausfall: Boolean(p?.ausfall), haltFehlt: Boolean(p?.haltFehlt), ersatz: p?.ersatz ?? null,
		};
	});
	const umstiege = zuege.slice(0, -1).map((p, i) => ({
		bahnhof: p.nach, planMin: minuten(zuege[i + 1].planAb, p.planAn) - fussZwischen(p, zuege[i + 1]), istMin: minuten(zuege[i + 1].ab, p.an), fest: true,
	}));
	return {zuege, umstiege};
}

// Das Weiterkommen mit den Namen des Plans („Stuttgart Hbf“ statt „Hauptbahnhof“). Ein Zug, mit dem man wirklich fuhr,
// hat die Zeiten der Fahrt: Es ist derselbe Zug, auch wenn ihn die beiden Abfragen verschieden kannten.
function weiterWieGefahren(eintrag, reise, ankunft, lage) {
	const w = eintrag.weiter;
	if (!w?.abschnitte?.length) return eintrag;
	const plan = lage?.plan ?? [];
	const bekannte = [reise.startHalt, reise.zielHalt, ...[...(reise.planUrsprung ?? []), ...(reise.abschnitte ?? [])].flatMap((a) => [a.von, a.nach])].filter((h) => h?.id);
	const benannt = (h) => ({...h, name: bekannte.find((b) => gleicherHalt(b, {id: h.id}))?.name ?? h.name});
	const abschnitte = w.abschnitte.map((a) => {
		const p = plan.find((x) => x.gefunden && !x.ausfall && !x.haltFehlt && gleicheFahrt(x, a) && gleicherHalt(x.nach, a.nach));
		const zeiten = p && {ab: p.ab, an: p === plan.at(-1) && !p.fussDanachMin ? ankunft ?? p.an : p.an, quelleAb: p.quelleAb ?? a.quelleAb, quelleAn: p.quelleAn ?? a.quelleAn};
		return {...a, ...zeiten, von: benannt(a.von), nach: benannt(a.nach)};
	});
	return {...eintrag, weiter: {...w, abschnitte, ankunft: ankunftAmZiel(abschnitte.at(-1))}};
}

// Der Abschnitt „Die gebuchte Fahrt“ im Rückblick. eintrag: zustand.gebuchtFahrt (gebucht.js) oder null bei alten
// Reisen; ankunft: zustand.ankunft; angenommen: Die Ankunft ist nur angenommen (sonst aus dem Vermerk im Protokoll);
// protokoll: protokollVon; letzteLage: die zuletzt gespeicherte Lage (nur für alte Reisen).
// Eine beendete Reise gilt als abgeschlossen: Dann wird nichts mehr verfolgt, es gilt das Bekannte.
// {zuege: [{zug, strecke, geplant, tatsaechlich, istWort, ist, lautFahrplan, prognose, ausfall, notiz, bruch, bruchArt, umstieg,
// gewechselt}], weiter: null | {titel, zeilen (wie zuege, mit text), umstiege}, ergebnis: {zeilen: [{text, …}]}, hinweis: null | text}
export function gebuchtAnsicht({eintrag, reise, ankunft = null, protokoll = [], angenommen = ankunftAngenommen(protokoll), letzteLage = null}) {
	const ursprung = reise.planUrsprung?.length ? reise.planUrsprung : reise.abschnitte;
	if (!eintrag?.zuege?.length) {
		const d = reise.planUrsprung?.length ? abweichungVomGebuchten(reise.abschnitte, reise.planUrsprung) : -1;
		const alt = alteZuege(ursprung, d, letzteLage);
		const zuege = alt.zuege.map((z) => zugAnsicht(z, true));
		zuege.forEach((z, i) => { z.umstieg = alt.umstiege[i] ? umstiegAnsicht(alt.umstiege[i], alt.zuege[i], alt.zuege[i + 1]) : null; });
		const w = wechselStelle(reise, ursprung, d, protokoll);
		if (w && zuege[w.index]) zuege[w.index].gewechselt = w.text;
		return {zuege, weiter: null, ergebnis: {zeilen: []}, hinweis: GEBUCHT_ALT};
	}

	const e = weiterWieGefahren(reise.status === 'beendet' ? {...eintrag, fertig: true} : eintrag, reise, ankunft, letzteLage);
	const g = gebuchtAnkunft(e);
	const zuege = e.zuege.map((z) => zugAnsicht(z, z.fest && z.abFest));
	zuege.forEach((z, i) => { z.umstieg = e.umstiege[i] ? umstiegAnsicht(e.umstiege[i], e.zuege[i], e.zuege[i + 1]) : null; });
	const b = e.bruch;
	if (b && zuege[b.index]) {
		const z = e.zuege[b.index];
		const text = b.art === 'umstieg' ? 'Anschluss verpasst' : z.haltFehlt ? `hält nicht in ${z.nach.name}` : 'fällt aus';
		const vor = b.art === 'umstieg' ? 'Anschluss voraussichtlich verpasst' : z.haltFehlt ? `hält voraussichtlich nicht in ${z.nach.name}` : 'fällt voraussichtlich aus';
		Object.assign(zuege[b.index], {bruch: b.offen ? vor : text, bruchArt: b.art, ausfall: null});
	}
	const w = wechselStelle(reise, ursprung, e.abweichung, protokoll);
	if (w && zuege[w.index]) zuege[w.index].gewechselt = w.text;

	const wv = weiterGilt(e) && !g.unbestimmt ? e.weiter : null;
	const weiter = wv && {
		titel: WEITER_TITEL,
		// Die Züge wie die gebuchten, dazu der Weg in einer Zeile.
		zeilen: wv.abschnitte.map((a) => ({
			...zugAnsicht(a, a.fest && a.abFest),
			text: `${a.zug} ${a.von.name} ${uhr(a.ab)} – ${a.nach.name} ${uhr(a.an)}`,
		})),
		umstiege: wv.abschnitte.slice(0, -1).map((a, i) => wv.umstiege?.[i] ? umstiegAnsicht(wv.umstiege[i], a, wv.abschnitte[i + 1]) : null),
	};
	return {zuege, weiter, ergebnis: {zeilen: ergebnisZeilen(e, g, {ankunft, angenommen})}, hinweis: null};
}
