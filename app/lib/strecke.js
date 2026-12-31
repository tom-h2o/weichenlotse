// Die Reise als Strecke: von oben nach unten je Zeile ein Stück Gleis. Rein, ohne Netz und Datenbank; gezeichnet wird
// sie in app/strecke.js. Jede Zeile hat art, spur (0 links: gebucht, 1 rechts: davon abgewichen, null: Hier führt kein
// Gleis weiter) und blass (schon gefahren, oder ein Weg, den die App nicht empfiehlt).
import {uhr, minuten} from './zeit.js';
import {dazuFuss, dannFuss, bisHalt, fussZwischen, istStadt, ART_NAME} from './verkehr.js';
import {planAnkunft} from './meile.js';
import {gleicherHalt} from './quellen.js';
import {fortschritt} from './halt.js';
import {spuren, umstiegBild, stufeVon, weiterStelle, planAnzeige, auswege, stelleLeer, verbindungZeile, alternativeZeilen, sonstZeile, sonstZiel, ankunftZeilen, laufwegText, zugStoerung} from './deutung.js';

// Der Link zum Halt-Blatt: Zug i, Halt j. Kennt die App den Laufweg nicht, gibt es das Blatt nicht.
export const ersterHalt = (p, i) => p.halte?.length >= 2 ? {i, j: 0} : null;
export const letzterHalt = (p, i) => p.halte?.length >= 2 ? {i, j: p.halte.length - 1} : null;

// Der Fußweg am Ende, mit der Haltestelle, wenn die Reise an einem anderen Ort endet.
export const fussAmEnde = (letzter, ort) => (letzter.nach?.name === ort ? dannFuss(letzter).replace(/^, /, '') : bisHalt(letzter).trim()) || null;

// Eine Verbindung mit allem, was ihre Zeile zeigt und was beim Aufklappen erscheint.
export const verbindung = (o, lage, vorgeschlagen = false) => ({o, zeile: verbindungZeile(o, lage, {vorgeschlagen}), einzelheiten: alternativeZeilen(o, lage)});

// Was auf dem Schild steht. Bus, Straßenbahn und U-Bahn haben selten ein Gleis: Da hilft die Linie, nach der man sucht.
function tafel(p, gleis) {
	if (gleis || !istStadt(p)) return {oben: 'Gleis', unten: gleis ?? '–'};
	const [, wort, linie] = p.zug.match(/^(\S*bus|Straßenbahn|U-Bahn)\s+(.+)$/i) ?? [];
	// „U6“ nennt die Art nicht, „Bus“ und „SEV-Bus“ keine Linie.
	const art = ART_NAME[p.art];
	return linie ? {oben: wort, unten: linie} : {oben: art, unten: p.zug.replace(new RegExp(`-?${art}$`, 'i'), '') || '–'};
}

// Beide Seiten eines Umstiegs, erwartete Zeiten. schilder false: Kein Gleis ist bekannt, dann stehen nur die Zeiten da.
export function umstiegSeiten(dieser, naechster, i, an, ab, bild) {
	const gleisAn = dieser.gleisAn ?? null, gleisAb = naechster.gleisAb ?? null;
	const ort = naechster.von.name === dieser.nach.name ? null : naechster.von.name;
	return {
		an: {zeit: uhr(an), gleis: gleisAn, halt: letzterHalt(dieser, i), tafel: tafel(dieser, gleisAn)},
		ab: {zeit: uhr(ab), gleis: gleisAb, halt: ersterHalt(naechster, i + 1), ort, tafel: tafel(naechster, gleisAb)},
		schilder: Boolean(gleisAn || gleisAb),
		notiz: [ort && `ab ${ort}`, bild.notiz].filter(Boolean).join(' · ') || null,
	};
}

// lage: die Lage, wie die Reiseseite sie zeigt; ursprung: die gebuchten Züge (planUrsprung); jetzt in ms.
export function strecke(lage, {ursprung, jetzt}) {
	const plan = lage.plan;
	const spur = spuren(plan, ursprung);
	const stelle = weiterStelle(lage);
	const {abschnitte, danach} = planAnzeige(lage);
	const wege = auswege(lage);
	const ausweg = wege && {titel: wege.titel, verbindungen: wege.optionen.map((o) => verbindung(o, lage, o.id === wege.vorgeschlagen))};
	// Der erste Zug, der nicht mehr auf dem Gleis steht.
	const ende = stelle?.danachAb ?? plan.length;
	const zeilen = [];

	// Die Weiche, an der der Plan vom gebuchten abweicht oder dorthin zurückkehrt. Rot endet das gebuchte Gleis nur, wenn
	// es wirklich nicht mehr geht: Wer freiwillig etwas Schnelleres nimmt, hat nichts verpasst.
	const abweichung = (von, nach, blass = false) => von === nach ? null
		: {von, nach, stumpf: nach === 0 ? null : lage.gebucht?.fahrbar === false ? 'rot' : 'blass', blass, text: nach === 0 ? 'Ab hier wieder wie gebucht' : 'Ab hier anders als gebucht'};
	// Die Weiche, an der es anders weitergeht, weil der Plan reißt.
	const riss = stelle && {von: stelle.art === 'ab' ? spur[stelle.i - 1] ?? 0 : spur[stelle.i], nach: stelle.weiter ? 1 : null, stumpf: 'rot', blass: Boolean(stelle.weiter?.ersetzt), text: null};

	const umstiege = plan.map((p, i) => p.umstieg && plan[i + 1] ? {i, u: p.umstieg, naechster: plan[i + 1]} : null).filter(Boolean);
	const gefragt = (p) => lage.frage?.zug === p.zug;
	const vorbei = ({u, naechster}) => naechster.status !== 'kommt' && !u.verpasst && !u.ausfall && !gefragt(naechster);
	const naechster = umstiege.find((x) => !vorbei(x))?.i;
	// Steht ein Ausweg da, zählt sein Umstieg: Wer am Bahnhof wartet, für den spricht der Satz schon vom nächsten.
	const gefaehrdet = !stelle && wege ? wege.i : umstiege.find((x) => !vorbei(x) && stufeVon(x.u) === 'gefaehrdet')?.i;
	const gross = [naechster, gefaehrdet, stelle?.art === 'umstieg' ? stelle.i : undefined];

	const erster = plan[0];
	// Fährt schon der erste Zug nicht mehr mit, hat der Start keine Abfahrt: Die steht an der Verbindung darunter.
	zeilen.push({art: 'start', zeit: ende > 0 ? uhr(erster.ab ?? erster.planAb) : null, ort: erster.von.name, gleis: ende > 0 ? erster.gleisAb ?? null : null,
		halt: ende > 0 ? ersterHalt(erster, 0) : null, spur: 0, blass: erster.status !== 'kommt'});

	for (let i = 0; i < ende; i++) {
		const p = plan[i], schonDa = p.status !== 'kommt';
		const vorher = zeilen.at(-1);
		// Liegt die Abweichung in keinem Umstieg, der noch groß oder kompakt dasteht, bekommt sie eine eigene Zeile.
		const weiche = vorher.weiche ? null : abweichung(i > 0 ? spur[i - 1] : 0, spur[i], schonDa);
		if (weiche) zeilen.push({art: 'weiche', i, weiche, spur: weiche.von, blass: schonDa});
		// Nach „Ich bin woanders“ führt kein Umstieg zu diesem Zug: Dann nennt eine eigene Zeile seine Abfahrt.
		if (i > 0 && !plan[i - 1].umstieg) zeilen.push({art: 'ab', i, zeit: uhr(p.ab ?? p.planAb), ort: p.von.name, gleis: p.gleisAb ?? null, halt: ersterHalt(p, i), spur: spur[i], blass: schonDa});
		// Er fährt, und man sitzt darin: nicht, wenn die App genau das gerade fragt. Hält er nur am Umstieg nicht, fährt er doch.
		const faehrt = p.status === 'läuft' && abschnitte[i].imPlan && (!p.ausfall || p.haltFehlt) && !gefragt(p);
		const fahrt = faehrt ? fortschritt(p.halte, jetzt) : null;
		zeilen.push({art: 'zug', i, p, vergangen: p.status === 'fertig', hier: fahrt?.anteil ?? null, laufweg: laufwegText(p, fahrt), vermerk: abschnitte[i].vermerk, spur: spur[i], blass: p.status === 'fertig'});

		const x = umstiege.find((y) => y.i === i);
		const hierWeiter = stelle?.art === 'umstieg' && stelle.i === i;
		if (!x || (i + 1 >= ende && !hierWeiter)) continue;
		const groesse = gross.includes(i) ? 'gross' : vorbei(x) ? 'vergangen' : 'kompakt';
		const bild = umstiegBild(lage, i);
		zeilen.push({
			art: 'umstieg', i, groesse, ort: p.nach.name, bild,
			...umstiegSeiten(p, x.naechster, i, p.an ?? p.planAn, x.naechster.ab ?? x.naechster.planAb, bild),
			sonst: i === naechster && lage.sonst && gleicherHalt(lage.sonst.bahnhof, p.nach) ? sonstZeile(lage) : null, sonstZiel: sonstZiel(lage),
			grund: hierWeiter ? stelle.grund : null,
			ausweg: hierWeiter || (!stelle && i === gefaehrdet) ? ausweg : null,
			leer: hierWeiter ? stelleLeer(lage) : null,
			weiche: hierWeiter ? riss : groesse === 'vergangen' ? null : abweichung(spur[i], spur[i + 1]),
			spur: spur[i], blass: groesse === 'vergangen',
		});
	}

	if (stelle && stelle.art !== 'umstieg') {
		zeilen.push({art: 'block', ueberschrift: stelle.art === 'ab' ? 'Ab' : 'Umsteigen in', ort: stelle.ort, grund: stelle.grund, ausweg, leer: stelleLeer(lage), weiche: riss, spur: riss.von, blass: false});
	}
	// Hinter der Weiche: bis zum Ziel auf der rechten Spur, blass, wenn die App diese Verbindung nicht empfiehlt.
	const weiter = stelle ? {spur: riss.nach, blass: riss.blass} : {spur: spur.at(-1), blass: false};
	if (danach) zeilen.push({art: 'danach', i: danach.ab, titel: danach.titel, zuege: danach.zuege, vermerk: danach.vermerk, abschnitte: plan.slice(danach.ab), ...weiter});

	// Am Ziel kommt man mit dem letzten Zug des Plans an, oder mit dem der Weiterfahrt. Reißt der Plan und ist noch eine
	// Frage offen, gehört die Zeit schon zur Weiterfahrt: Dann stehen Gleis und Halt des gebuchten Zugs nicht daneben.
	const {davor, zeit, ort} = ankunftZeilen(lage);
	const option = stelle?.weiter ? wege?.optionen.find((o) => o.id === wege.vorgeschlagen) : null;
	const letzter = stelle ? option?.abschnitte.at(-1) ?? null : lage.ankunft.geplatzt ? null : plan.at(-1);
	zeilen.push({art: 'ziel', davor, zeit, ort, gleis: (stelle ? letzter?.halte?.at(-1)?.gleis : letzter?.gleisAn) ?? null, fuss: letzter && fussAmEnde(letzter, ort),
		halt: stelle || !letzter ? null : letzterHalt(letzter, plan.length - 1), ...weiter});
	return zeilen;
}

// Vor der Beobachtung: der Plan mit den Zeiten aus dem Ticket, ohne Ampel, denn noch weiß niemand, ob es klappt.
// probleme: was die Prüfung am Vorabend fand (vorabendGilt). Ausfall und fehlender Halt stehen am Zug, im Wortlaut der
// Beobachtung; ein gerissener Umstieg und eine frühere Abfahrt stehen nur im Satz über der Strecke.
export function streckeGeplant(abschnitte, probleme = []) {
	const gerade = {spur: 0, blass: false};
	const stoerungVon = (p) => {
		const fund = probleme.find((x) => x.zug === p.zug && x.planAb === p.planAb && (x.art === 'ausfall' || x.art === 'halt_fehlt'));
		return fund ? zugStoerung({...p, ausfall: true, haltFehlt: fund.art === 'halt_fehlt'}) : null;
	};
	const erster = abschnitte[0], letzter = abschnitte.at(-1);
	return [
		{art: 'start', zeit: uhr(erster.planAb), ort: erster.von.name, gleis: erster.gleisAb ?? null, halt: null, ...gerade},
		...abschnitte.flatMap((p, i) => {
			const naechster = abschnitte[i + 1];
			const zug = {art: 'zug', i, p, vergangen: false, hier: null, laufweg: null, stoerung: stoerungVon(p), ...gerade};
			if (!naechster) return [zug];
			const fuss = fussZwischen(p, naechster), min = minuten(naechster.planAb, p.planAn) - fuss;
			const bild = {minuten: `${min} min`, wort: 'geplant', zeichen: null, notiz: dazuFuss(fuss).replace(/^, /, '') || null, sprich: `${min} ${min === 1 ? 'Minute' : 'Minuten'}, geplant`};
			return [zug, {
				art: 'umstieg', i, groesse: 'kompakt', ort: p.nach.name, bild, ...umstiegSeiten(p, naechster, i, p.planAn, naechster.planAb, bild),
				sonst: null, sonstZiel: null, grund: null, ausweg: null, leer: null, weiche: null, ...gerade,
			}];
		}),
		{art: 'ziel', davor: null, zeit: uhr(planAnkunft(letzter)), ort: letzter.nach.name, gleis: letzter.gleisAn ?? null, fuss: fussAmEnde(letzter, letzter.nach.name), halt: null, ...gerade},
	];
}
