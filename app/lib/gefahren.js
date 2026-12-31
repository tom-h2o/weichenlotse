// Der Rückblick: der Satz, die Ankunft und die Strecke, wie sie gefahren wurde. Rein, ohne Netz und Datenbank. Die Zeilen
// haben die Form aus strecke.js; dazu kommt „wechsel“, der große Block mit dem gebuchten und dem genommenen Zug.
import {MIT_GEBUCHT, andersGeantwortet, ankunftAngenommen, gebuchtAnsicht, laufwegText, minText, spuren} from './deutung.js';
import {ersterHalt, fussAmEnde, letzterHalt, umstiegSeiten} from './strecke.js';
import {abweichungVomGebuchten, gleicheFahrt} from './lage.js';
import {angenommeneWeiterfahrt, frageSchluessel, istAngenommen} from './rueckfrage.js';
import {fuerDichBeendet} from './gebucht.js';
import {gleicherHalt} from './quellen.js';
import {dazuFuss, fussZwischen, woerter} from './verkehr.js';
import {minuten, uhr} from './zeit.js';

const UNTERWEGS = 'Die Reise läuft noch, eine Ankunft steht noch nicht fest.';
const OHNE_ANKUNFT = 'Die Beobachtung ist beendet. Laut Daten kam kein Zug des Plans am Ziel an, etwa weil er ausfiel.';
// Bis dahin gilt eine Ankunft noch als „wie gebucht“.
const WIE_GEBUCHT_MIN = 5;

const abVon = (p) => p.ab ?? p.planAb;
const anVon = (p) => p.an ?? p.planAn;
const spaeterFrueher = (min) => `${Math.abs(min)} min ${min > 0 ? 'später' : 'früher'}`;
const umstiegMin = (a, b) => minuten(abVon(b), anVon(a)) - fussZwischen(a, b);

// ---------- Die Züge ----------

// Die Züge des zuletzt gefahrenen Plans, mit den Zeiten der letzten Lage. Kennt sie eine Fahrt nicht, gilt der Fahrplan.
function zuegeDesPlans(reise, lage) {
	return reise.abschnitte.map((a) => {
		const p = lage?.plan?.find((x) => gleicheFahrt(x, a) && gleicherHalt(x.nach, a.nach));
		return {p: p ?? a, vermerk: p ? null : 'laut Fahrplan', angenommen: false};
	});
}

// Die Züge bis zu dem Halt, an dem man den Plan verlassen hat; liegt er unterwegs, endet der Zug dort.
function bisZu(zuege, dort) {
	const ende = zuege.findLastIndex(({p}) => gleicherHalt(p.nach, dort));
	if (ende >= 0) return zuege.slice(0, ende + 1);
	const halt = (p) => (p.halte ?? []).findIndex((h, j) => j > 0 && gleicherHalt(h, dort));
	const i = zuege.findLastIndex(({p}) => halt(p) > 0);
	if (i < 0) {
		// Ohne gemerkte Züge ist nur der Abfahrtsbahnhof bekannt, und der kann einen Fußweg entfernt sein.
		const riss = gleicherHalt(zuege[0].p.von, dort) ? -1 : zuege.findIndex(({p}) => p.umstieg?.verpasst || p.umstieg?.ausfall);
		return zuege.slice(0, riss + 1);
	}
	const {p} = zuege[i], h = p.halte[halt(p)];
	const kurz = {...p, nach: {id: h.id ?? null, name: h.name}, an: h.zeit, planAn: h.plan ?? h.zeit, gleisAn: h.gleis ?? null, halte: p.halte.slice(0, halt(p) + 1), fussDanachMin: 0, umstieg: null};
	return [...zuege.slice(0, i), {...zuege[i], p: kurz}];
}

// Was gefahren wurde. gefahren: die Züge des Plans, die man nahm; weiter: die danach nur angenommenen; ende: warum der Plan
// nicht bis zum Ziel reichte: „angenommen“ (nie geantwortet), „anders“ (in einem Zug, den die App nicht kennt) oder null.
function fahrtVon({reise, protokoll, lage, angenommen}) {
	const plan = zuegeDesPlans(reise, lage);
	if (angenommen) {
		const w = angenommeneWeiterfahrt(reise.zustand, Infinity);
		const wahl = reise.zustand.fragen?.[w?.schluessel]?.wahl;
		const weiter = (wahl?.abschnitte ?? []).map((p) => ({p, vermerk: null, angenommen: true}));
		return {plan, gefahren: bisZu(plan, wahl?.ausstieg ?? {name: w?.bahnhof}), weiter, ende: 'angenommen'};
	}
	const anders = andersGeantwortet(protokoll);
	const i = plan.findIndex(({p}) => anders.includes(frageSchluessel(p.zug, p.planAb)));
	return i < 0 ? {plan, gefahren: plan, weiter: [], ende: null} : {plan, gefahren: plan.slice(0, i), weiter: [], ende: 'anders'};
}

// Führt vom einen zum anderen ein Umstieg? Nicht, wenn man von einem anderen Bahnhof weiterfuhr („Ich bin woanders“).
const verbunden = (a, b) => gleicherHalt(a.p.nach, b.p.von) || fussZwischen(a.p, b.p) > 0 || Boolean(a.p.umstieg && !b.angenommen);

// Die erste Abweichung von der gebuchten Fahrt. d: der gebuchte Zug, an dessen Stelle etwas anderes kam; bei: der Zug, der
// kam; gekuerzt: Man stieg früher aus dem gebuchten Zug; bruch: Er war an dieser Stelle weg, fiel aus oder hielt nicht;
// amRiss: Man nahm genau dort, wo die gebuchte Fahrt riss, einen anderen Zug.
function abweichungVon(zuege, ursprung, eintrag) {
	const d = eintrag ? abweichungVomGebuchten(zuege.map(({p}) => p), ursprung) : -1;
	if (d < 0 || d >= ursprung.length) return null;
	const gekuerzt = gleicheFahrt(zuege[d]?.p, ursprung[d]);
	const bei = gekuerzt ? d + 1 : d;
	const bruch = eintrag.bruch && !eintrag.bruch.offen && eintrag.bruch.index === d ? eintrag.bruch.art : null;
	const haltFehlt = Boolean(bruch && eintrag.zuege[d]?.haltFehlt);
	const dort = zuege[bei] && (bei > 0 ? verbunden(zuege[bei - 1], zuege[bei]) : gleicherHalt(zuege[bei].p.von, ursprung[d].von));
	return {d, bei, zug: ursprung[d], gekuerzt, haltFehlt, bruch, amRiss: Boolean(bruch && dort && !gekuerzt && !haltFehlt)};
}

// ---------- Der große Block ----------

// Um wie viel man einen Zug verpasst hat: die Minuten ohne Minus, dazu spaet. Das Wort „zu spät“ steht dann darunter,
// wie am Umstieg der Reiseseite. Sonst keine Minuten.
const zuSpaet = (min) => min < 0 ? {minuten: minText(-min), spaet: true} : {minuten: null, spaet: false};

// Der gebuchte Zug an der ersten Abweichung.
function gebuchterZug({d, zug, gekuerzt, haltFehlt, bruch}, ort, gebucht) {
	const wort = haltFehlt ? 'gebucht, hielt dort nicht' : bruch === 'ausfall' ? 'gebucht, fiel aus' : bruch ? 'gebucht, war weg'
		: !gekuerzt && !gleicherHalt(zug.von, ort) ? `gebucht ab ${zug.von.name}` : 'gebucht';
	const min = bruch === 'umstieg' ? gebucht.zuege[d - 1]?.umstieg?.tatsaechlich : null;
	const fehlen = min?.startsWith('−') ? -Number.parseInt(min.slice(1), 10) : 0;
	return {text: gekuerzt || haltFehlt ? `${zug.zug} bis ${zug.nach.name}` : `${zug.zug} ${uhr(zug.planAb)}`, wort, zeichen: bruch ? 'kreuz' : null, ...zuSpaet(fehlen)};
}

// Der Zug des Plans, den man an einer späteren Stelle nicht mehr nahm. Er kann selbst schon gewählt gewesen sein.
function verlassenerZug({plan, gefahren}, ursprung) {
	const davor = gefahren.at(-1)?.p;
	const gekuerzt = davor && !gleicherHalt(plan[gefahren.length - 1].p.nach, davor.nach);
	const p = plan[gekuerzt ? gefahren.length - 1 : gefahren.length]?.p;
	if (!p) return null;
	const wort = ursprung.some((u) => gleicheFahrt(p, u)) ? 'gebucht' : 'gewählt';
	if (gekuerzt) return {text: `${p.zug} bis ${p.nach.name}`, wort, zeichen: null, minuten: null, spaet: false};
	const grund = davor?.umstieg?.ausfall || (!davor && p.ausfall) ? 'fiel aus' : davor?.umstieg?.verpasst ? 'war weg' : null;
	const min = grund === 'war weg' ? umstiegMin(davor, p) : 0;
	return {text: `${p.zug} ${uhr(p.planAb)}`, wort: [wort, grund].filter(Boolean).join(', '), zeichen: grund ? 'kreuz' : null, ...zuSpaet(min)};
}

function genommenerZug(f, davor, ende) {
	if (!f) return ende === 'anders' ? {text: 'Anderer Zug', wort: 'genommen', zeichen: 'haken', minuten: null, spaet: false} : null;
	const min = davor && verbunden(davor, f) ? umstiegMin(davor.p, f.p) : -1;
	return {text: `${f.p.zug} ${uhr(abVon(f.p))}`, ...(f.angenommen ? {wort: 'angenommen', zeichen: null} : {wort: 'genommen', zeichen: 'haken'}), minuten: min >= 0 ? minText(min) : null, spaet: false};
}

// ---------- Die Strecke ----------

function kompakterUmstieg(a, b, i, weiche, spur) {
	const min = umstiegMin(a.p, b.p);
	const notiz = dazuFuss(fussZwischen(a.p, b.p)).replace(/^, /, '') || null;
	// Laut den Daten war er weg, gefahren ist man trotzdem damit.
	const bild = min < 0 ? {minuten: null, wort: 'geschafft', zeichen: null, notiz, sprich: 'geschafft'}
		: {minuten: `${min} min`, wort: null, zeichen: null, notiz, sprich: `${min} ${min === 1 ? 'Minute' : 'Minuten'}`};
	return {
		art: 'umstieg', i, groesse: 'kompakt', ort: a.p.nach.name, bild, ...umstiegSeiten(a.p, b.p, i, anVon(a.p), abVon(b.p), bild),
		sonst: null, sonstZiel: null, grund: null, ausweg: null, leer: null, weiche, spur, blass: a.angenommen,
	};
}

function streckeVon({fahrt, zuege, stelle, ursprung, eintrag, gebucht, ankunft, ort}) {
	const {gefahren, ende} = fahrt;
	// Ohne die mitverfolgte gebuchte Fahrt (alte Reisen) weicht nur ab, was die App angenommen hat.
	const spur = eintrag ? spuren(zuege.map(({p}) => p), ursprung) : zuege.map((f) => f.angenommen ? 1 : 0);
	const spurVor = (i) => i > 0 ? spur[i - 1] : 0;
	const amEnde = (i) => ende != null && i === gefahren.length;

	const block = (i) => {
		const davor = zuege[i - 1], f = zuege[i];
		const hier = !davor ? f?.p.von ?? fahrt.plan[0].p.von : !f || verbunden(davor, f) ? davor.p.nach : f.p.von;
		const alt = i === stelle?.bei ? gebuchterZug(stelle, hier, gebucht) : verlassenerZug(fahrt, ursprung);
		const nach = f ? spur[i] : ende === 'anders' ? 1 : null;
		const nurAngenommen = amEnde(i) && ende === 'angenommen';
		return {
			art: 'wechsel', i: i - 1, spur: spurVor(i), ueberschrift: davor && !nurAngenommen && gleicherHalt(davor.p.nach, hier) ? 'Umgestiegen in' : 'Ab', ort: hier.name,
			gebucht: alt, genommen: genommenerZug(f, davor, ende),
			weiche: {von: spurVor(i), nach, stumpf: alt?.zeichen || nach == null ? 'rot' : 'blass', blass: nurAngenommen},
		};
	};
	const istBlock = (i) => (i === stelle?.bei && (zuege[i] || amEnde(i))) || amEnde(i);

	const erster = zuege[0]?.p ?? fahrt.plan[0].p, ohneAbfahrt = istBlock(0);
	const zeilen = [{art: 'start', zeit: ohneAbfahrt ? null : uhr(abVon(erster)), ort: erster.von.name, gleis: ohneAbfahrt ? null : erster.gleisAb ?? null,
		halt: ohneAbfahrt ? null : ersterHalt(erster, 0), spur: 0, blass: false}];
	for (let i = 0; i <= zuege.length; i++) {
		const davor = zuege[i - 1], f = zuege[i];
		if (istBlock(i)) zeilen.push(block(i));
		else if (davor && f) {
			const [von, nach] = [spur[i - 1], spur[i]];
			// Wieder in der gebuchten Fahrt, oder danach noch einmal abgewichen: Der große Block steht nur beim ersten Mal.
			const weiche = von === nach ? null : {von, nach, stumpf: nach === 0 ? null : 'blass', blass: f.angenommen, text: nach === 0 ? 'Ab hier wieder wie gebucht' : 'Ab hier anders als gebucht'};
			if (verbunden(davor, f)) zeilen.push(kompakterUmstieg(davor, f, i - 1, weiche, von));
			else {
				if (weiche) zeilen.push({art: 'weiche', i, weiche, spur: von, blass: f.angenommen});
				zeilen.push({art: 'ab', i, zeit: uhr(abVon(f.p)), ort: f.p.von.name, gleis: f.p.gleisAb ?? null, halt: ersterHalt(f.p, i), spur: nach, blass: f.angenommen});
			}
		}
		if (f) zeilen.push({art: 'zug', i, p: f.p, vergangen: false, hier: null, laufweg: laufwegText(f.p, null), vermerk: f.vermerk, spur: spur[i], blass: f.angenommen});
	}

	const bekannt = !ende || zuege.length > gefahren.length;
	const letzter = bekannt ? zuege.at(-1) : null, angenommen = ende === 'angenommen';
	zeilen.push({
		art: 'ziel', davor: null, zeit: uhr(ankunft), ort, gleis: letzter?.p.gleisAn ?? null,
		fuss: [angenommen && 'angenommen', letzter && fussAmEnde(letzter.p, ort)].filter(Boolean).join(', ') || null,
		halt: letzter ? letzterHalt(letzter.p, zuege.length - 1) : null, spur: bekannt ? spur.at(-1) : angenommen ? null : 1, blass: angenommen,
	});
	return zeilen;
}

// ---------- Der Satz ----------

// Mit der gebuchten Fahrt angekommen, ohne Riss: um wie viele Minuten später (0: wie gebucht). Sonst null.
function mitGebuchterFahrt({fahrt, eintrag, reise, ankunft}) {
	const d = abweichungVomGebuchten(reise.abschnitte, reise.planUrsprung?.length ? reise.planUrsprung : reise.abschnitte);
	if (fahrt.ende || d >= 0 || eintrag?.bruch) return null;
	const min = minuten(ankunft, reise.ankunft);
	return min > WIE_GEBUCHT_MIN ? min : 0;
}

function satzVon({zuege, stelle, fahrt, eintrag, gebucht, reise, ankunft, ort}) {
	const angekommen = `um ${uhr(ankunft)} in ${ort} angekommen`;
	if (fahrt.ende === 'angenommen') return `Du bist vermutlich ${angekommen}`;
	const d = abweichungVomGebuchten(reise.abschnitte, reise.planUrsprung?.length ? reise.planUrsprung : reise.abschnitte);
	const genommen = zuege[stelle?.bei ?? d]?.p;
	const spaeter = mitGebuchterFahrt({fahrt, eintrag, reise, ankunft});
	if (spaeter != null) return spaeter ? `Du bist mit der gebuchten Fahrt ${spaeter} min später angekommen` : 'Du bist wie gebucht angekommen';
	if (d < 0 || !genommen) return `Du bist ${angekommen}`;
	const {mit} = woerter(genommen.zug);
	// Aus den Zeilen von gebuchtAnsicht: Sie schließt die gebuchte Fahrt einer beendeten Reise vorher ab.
	const min = gebucht.ergebnis.zeilen.find((x) => x.differenzMin != null)?.differenzMin ?? null;
	if (stelle?.amRiss) {
		const {wer} = woerter(stelle.zug.zug);
		const wo = stelle.bei > 0 ? zuege[stelle.bei - 1].p.nach.name : genommen.von.name;
		const riss = `In ${wo} ${stelle.bruch === 'ausfall' ? `fiel ${wer} aus` : `war ${wer} weg`}.`;
		return min == null ? `${riss} Du bist ${mit} gefahren` : `${riss} M${mit.slice(1)} warst du ${min === 0 ? 'gleich schnell' : spaeterFrueher(min)} da`;
	}
	const vergleich = min == null ? '' : min === 0 ? ', gleich schnell wie mit der gebuchten Fahrt' : `, ${spaeterFrueher(min)} als mit der gebuchten Fahrt`;
	return `Ab ${genommen.von.name} bist du ${mit} gefahren${vergleich}`;
}

// protokoll: protokollVon; letzteLage: die zuletzt gespeicherte Lage oder null. Ohne Ankunft steht nicht fest, was
// gefahren wurde: Dann gibt es nur den Satz und die gebuchte Fahrt.
export function rueckblick({reise, protokoll = [], letzteLage = null}) {
	const zustand = reise.zustand ?? {}, ankunft = zustand.ankunft ?? null, eintrag = zustand.gebuchtFahrt?.zuege?.length ? zustand.gebuchtFahrt : null;
	const angenommen = ankunftAngenommen(protokoll) || istAngenommen(zustand);
	const gebucht = gebuchtAnsicht({eintrag, reise, ankunft, protokoll, angenommen, letzteLage});
	if (!ankunft) return {satz: fuerDichBeendet(reise) ? OHNE_ANKUNFT : UNTERWEGS, ankunft: null, zeilen: [], gebucht, gebuchtWort: null};

	const ort = reise.ziel ?? reise.zielHalt?.name;
	const ursprung = reise.planUrsprung?.length ? reise.planUrsprung : reise.abschnitte;
	const fahrt = fahrtVon({reise, protokoll, lage: letzteLage, angenommen});
	const zuege = [...fahrt.gefahren, ...fahrt.weiter];
	const stelle = abweichungVon(zuege, ursprung, eintrag);
	const wissen = {fahrt, zuege, stelle, ursprung, eintrag, gebucht, reise, ankunft, ort};

	const versatz = minuten(ankunft, reise.ankunft);
	// Sagt der Satz den Abstand schon („24 min später“), steht neben der Zeit, was geplant war: nicht dieselbe Zahl noch einmal.
	const abstand = mitGebuchterFahrt(wissen) ? `geplant ${uhr(reise.ankunft)}` : versatz === 0 ? 'wie geplant' : `${spaeterFrueher(versatz)} als geplant`;
	const mitGebucht = gebucht.ergebnis.zeilen.find((x) => x.label === MIT_GEBUCHT && x.zeit)?.zeit;
	return {
		satz: satzVon(wissen),
		ankunft: {zeit: uhr(ankunft), ort, neben: angenommen ? `vermutlich, ${abstand}` : abstand, angenommen},
		zeilen: streckeVon(wissen),
		gebucht,
		gebuchtWort: !eintrag ? null : !stelle && !eintrag.bruch ? 'hat gehalten' : mitGebucht ? `wäre ${mitGebucht} angekommen` : null,
	};
}
