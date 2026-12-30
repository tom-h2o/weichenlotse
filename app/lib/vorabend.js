// Am Vorabend einer Reise einmal nachsehen, ob schon etwas nicht stimmt: Ein Zug fällt aus, hält nicht am Ausstieg, fährt
// früher ab, oder ein Anschluss passt nicht mehr. Gemeldet wird nur ein Problem. Ohne Lage und Verlauf: Die Beobachtung
// beginnt erst zwei Stunden vor der Abfahrt.
import {planLage, umstiegLage, bahnEinarbeiten} from './lage.js';
import {messen, abrufeNehmen, zuglauf, hatBahnZugang, dhid, zugnummern} from './quellen.js';
import {fahrtFinden} from './anlegen.js';
import {tafelHolen} from './runde.js';
import {istStadt, haeltNicht} from './verkehr.js';
import {senden} from './push.js';
import {suchenFrei, abrufeZaehlen, vermerken, vorabendMerken} from './speicher.js';
import {minuten, uhr} from './zeit.js';

// Antwortet eine Quelle nicht, versucht es der nächste Takt noch einmal, höchstens so oft.
export const VERSUCHE_MAX = 3;
// So viele Minuten früher muss der erste Zug abfahren, damit es zählt.
const FRUEHER_AB_MIN = 2;

// Was am Plan nicht stimmt: [{art, zug, planAb, text}], das Erste zuerst. zug und planAb: der Zug, an dem es liegt.
export function vorabendProbleme(reise, laeufe, jetzt) {
	const {plan} = planLage(reise, laeufe, jetzt);
	const probleme = [];
	const dazu = (art, p, text) => probleme.push({art, zug: p.zug, planAb: p.planAb, text});
	plan.forEach((p, i) => {
		const davor = plan[i - 1];
		if (p.haltFehlt) dazu('halt_fehlt', p, haeltNicht(p, p.nach.name));
		else if (p.ausfall) dazu('ausfall', p, `${p.zug} fällt aus`);
		else if (i === 0 && p.verspAb != null && p.verspAb <= -FRUEHER_AB_MIN) dazu('frueher', p, `${p.zug} fährt schon um ${uhr(p.ab)} ab statt um ${uhr(p.planAb)}`);
		// Reißt der Umstieg, weil einer der beiden Züge ausfällt, steht das schon da.
		if (davor && !davor.ausfall && !(p.ausfall && !p.haltFehlt) && umstiegLage(davor, p, jetzt, 0).stufeOhneTrend === 'nicht_erreichbar') {
			dazu('umstieg', p, `Anschluss an ${p.zug} in ${davor.nach.name} voraussichtlich nicht erreichbar`);
		}
	});
	return probleme;
}

// Titel und Text der Meldung. beginn: ab wann die App die Reise beobachtet und Alternativen sucht.
export function vorabendMeldung(reise, probleme, beginn) {
	const [erstes, ...rest] = probleme;
	return {
		titel: `Morgen: ${erstes.text}`,
		text: [...rest.map((p) => `${p.text}.`), `${reise.start} → ${reise.ziel} um ${uhr(reise.abfahrt)}. Andere Verbindungen zeigt der DB Navigator schon jetzt, diese App sucht sie ab ${uhr(beginn)}.`].join(' '),
	};
}

// Was davon noch gilt: Steht der Zug nach einer Änderung nicht mehr im Plan, zählt es nicht.
export const vorabendGilt = (reise) => (reise.zustand?.vorabend?.probleme ?? [])
	.filter((p) => reise.abschnitte.some((a) => a.zug === p.zug && a.planAb === p.planAb));

// Zuglauf eines Abschnitts. Kennt Transitous die Fahrt nicht (mehr), sucht die Prüfung sie einmal neu; die ID schreibt
// erst die Runde in die Reise.
async function laufVon(a, frei) {
	const holen = async (id) => { const r = await messen((signal) => zuglauf(id, signal)); return r.ok ? {lauf: r.daten} : {fehlt: r.status === 404}; };
	const r = a.tripId ? await holen(a.tripId) : {fehlt: true};
	if (r.lauf || !r.fehlt || !frei()) return r.lauf ?? null;
	const fahrt = await fahrtFinden(a);
	return fahrt?.tripId ? (await holen(fahrt.tripId)).lauf ?? null : null;
}

// Was die Tafeln der Bahn über Ein- und Ausstieg sagen. Ob sie bis morgen reichen, ist offen: Ohne Treffer zählt Transitous.
// Die Planzeit muss passen: Derselbe Zug von heute sagt nichts über morgen.
const PLAN_SPIEL_MIN = 30;
async function tafelnVon(a) {
	if (!hatBahnZugang() || istStadt(a)) return [null, null];
	const nummern = zugnummern(a.zugLang ?? a.zug).reverse();
	return Promise.all([['departures', a.von, a.planAb], ['arrivals', a.nach, a.planAn]].map(async ([art, halt, zeit]) => {
		const ort = dhid(halt?.id);
		const r = ort ? await tafelHolen(art, ort, new Date(zeit).getTime() - 5 * 60000) : null;
		return r?.ok ? nummern.map((n) => r.daten.find((e) => e.nummer === n && Math.abs(minuten(e.plan, zeit)) <= PLAN_SPIEL_MIN)).find(Boolean) ?? null : null;
	}));
}

// Prüft eine Reise und meldet ein Problem. Gibt den Vermerk zurück, der in zustand.vorabend steht:
// {zeit, versuche, fertig, probleme}.
export async function vorabendPruefen(reise, {jetzt = Date.now(), beginn}) {
	let budget = await suchenFrei();
	const frei = () => budget-- > 0;
	const [zuglaeufe, tafeln] = await Promise.all([
		Promise.all(reise.abschnitte.map((a) => laufVon(a, frei))),
		Promise.all(reise.abschnitte.map(tafelnVon)),
	]);
	await abrufeZaehlen({suchen: 0, ...abrufeNehmen()});
	const jeStelle = (k) => Object.fromEntries(tafeln.map((t, i) => [i, t[k]]).filter(([, e]) => e));
	const laeufe = bahnEinarbeiten(reise.abschnitte, zuglaeufe, {abfahrten: jeStelle(0), ankuenfte: jeStelle(1), zwischen: {}});
	const probleme = vorabendProbleme(reise, laeufe, jetzt);
	const versuche = (reise.zustand?.vorabend?.versuche ?? 0) + 1;
	let fertig = versuche >= VERSUCHE_MAX || zuglaeufe.every(Boolean);
	if (probleme.length) {
		const m = vorabendMeldung(reise, probleme, beginn);
		const r = await senden(reise.person, {...m, adresse: `/reise/${reise.id}`, kennung: `${reise.id}:vorabend`}).catch(() => null);
		// Kam sie auf keinem Gerät an, versucht es der nächste Takt noch einmal. Ohne angemeldetes Gerät gibt es nichts zu wiederholen.
		fertig = versuche >= VERSUCHE_MAX || Boolean(r?.gesendet) || r?.geraete === 0;
		if (fertig) await vermerken(reise.id, 'vorabend', {texte: probleme.map((p) => p.text), geraete: r?.gesendet ?? 0});
	}
	const vermerk = {zeit: new Date(jetzt).toISOString(), versuche, fertig, probleme};
	await vorabendMerken(reise.id, vermerk);
	return vermerk;
}
