// Die Rückfrage nach unsicheren Umstiegen („Sitzt du im RE 2?“). Rein: ohne Netz und Datenbank.
// Zustand in reise.zustand: fragen {schluessel: Frage}, antworten {schluessel: 'ja' | 'nein' | …}.
const ms = (t) => new Date(t).getTime();
const NACHLAUF_MIN = 5;
// Wie KNAPP_AB_MIN in lage.js: So kurz vor der Abfahrt fällt eine Weiterfahrt für den, der am Bahnhof steht, aus
// der Rechnung. Danach reicht die Spanne über zwei Runden (alle fünf Minuten).
const FESTHALTEN_VOR_MIN = 4;
const FESTHALTEN_NACH_MIN = 10;

export const frageSchluessel = (zug, planAb) => `${zug}@${planAb}`;

// Merkt die Fragen, die diese Lage aufwirft. Gefragt wird nach einem Umstieg, der in der letzten Runde vor der
// Abfahrt des Anschlusses gefährdet oder nicht erreichbar war: Bis zur Abfahrt folgt die Frage der Lage (neue
// Abfahrtszeit, oder sie entfällt, wenn der Umstieg wieder hält). Danach bleibt sie, wie sie war.
export function fragenMerken(fragen, lage, jetzt, antworten = {}) {
	const neu = {...fragen};
	lage.plan.forEach((p, i) => {
		const n = lage.plan[i + 1];
		if (!n || i < lage.aktuell || !p.umstieg) return;
		if (ms(n.ab) <= jetzt) return;
		const k = frageSchluessel(n.zug, n.planAb);
		// Fällt der Anschlusszug aus oder hält der eigene Zug nicht am Umstieg, sitzt niemand im Anschluss: keine Frage.
		const unsicher = ['gefaehrdet', 'nicht_erreichbar'].includes(p.umstieg.stufeOhneTrend) && !p.umstieg.ausfall && !p.haltFehlt;
		if (unsicher) {
			neu[k] = {...neu[k], art: 'umstieg', zug: n.zug, bahnhof: p.umstieg.bahnhof?.name ?? p.nach?.name ?? null, ab: n.ab};
		} else if (neu[k]?.art === 'umstieg' && !antworten?.[k]) delete neu[k];
	});
	const w = lage.verpasst ? lage.ankunft?.weiter : null;
	const aktuell = w?.erster ? frageSchluessel(w.erster.zug, w.erster.planAb) : null;
	// Unbeantwortete Fragen nach einer Weiterfahrt, die nicht mehr die aktuelle ist, fallen weg. Außer ihr Zug fährt
	// gerade: Wer am Bahnhof steht, verliert ihn kurz vor der Abfahrt aus den Weiterfahrten (Umstieg unter vier
	// Minuten). Diese Frage wird festgehalten und gilt, bis sie beantwortet ist; ohne verpassten Anschluss entfällt sie.
	const faehrtGerade = (f) => ms(f.ab) - FESTHALTEN_VOR_MIN * 60000 <= jetzt && jetzt <= ms(f.ab) + FESTHALTEN_NACH_MIN * 60000;
	for (const [k, f] of Object.entries(neu)) {
		if (f.art !== 'weiter' || k === aktuell || antworten?.[k]) continue;
		if (lage.verpasst && (f.fest || faehrtGerade(f))) neu[k] = {...f, fest: true};
		else delete neu[k];
	}
	if (w?.erster) {
		// Die Option selbst, damit „Ja“ sie auch übernehmen kann, wenn sie in der Liste nicht mehr steht.
		const o = [...(lage.alternativen ?? []), ...(lage.weitere ?? [])].find((x) => x.id === w.optionId);
		neu[aktuell] = {
			art: 'weiter', option: w.optionId, zug: w.erster.zug, bahnhof: w.bahnhof?.name ?? w.bahnhof ?? null, ab: w.erster.ab, ankunft: w.ankunft,
			wahl: o ? {id: o.id, ausstieg: o.ausstieg, abschnitte: o.abschnitte, ankunft: o.ankunft, ampel: o.ampel, erlaubt: o.erlaubt} : neu[aktuell]?.wahl ?? null,
		};
	}
	return neu;
}

// Die älteste Frage ohne Antwort, deren Abfahrt erreicht ist und deren Zug noch nicht angekommen ist.
export function offeneFrage({fragen, antworten, plan}, jetzt) {
	const imPlan = (f) => (plan ?? []).find((p) => p.zug === f.zug);
	// Beim Umstieg zählt die Abfahrt des Anschlusses laut Plan dieser Runde, nicht die gemerkte.
	const ab = (f) => ms(f.art === 'umstieg' ? imPlan(f)?.ab ?? f.ab : f.ab);
	const offen = Object.entries(fragen ?? {})
		.filter(([k, f]) => !antworten?.[k] && ab(f) <= jetzt)
		.filter(([, f]) => {
			const im = imPlan(f);
			// Die Weiterfahrt liegt meist nicht im Plan: Ihre Frage endet mit ihrer Ankunft.
			return f.art === 'umstieg' ? Boolean(im) && im.status !== 'fertig' : jetzt < ms(f.ankunft) && im?.status !== 'fertig';
		})
		.sort((a, b) => ab(a[1]) - ab(b[1]));
	if (!offen.length) return null;
	const [schluessel, f] = offen[0];
	return {schluessel, art: f.art, zug: f.zug, bahnhof: f.bahnhof, text: `Sitzt du im ${f.zug}?`};
}

// Bleibt die Frage nach der Weiterfahrt unbeantwortet, endet die Reise mit deren Ankunft. Es zählt die gemerkte
// Frage, nicht die Weiterfahrt der Lage: Die wechselt, sobald der Zug abfährt. Bei mehreren die früheste, deren
// Zug abgefahren ist; eine mit „Nein“ beantwortete zählt nicht.
export function angenommeneAnkunft({fragen, antworten}, lage, jetzt) {
	if (!lage.verpasst) return null;
	const f = Object.entries(fragen ?? {})
		.filter(([k, f]) => f.art === 'weiter' && !antworten?.[k] && ms(f.ab) <= jetzt)
		.map(([, f]) => f)
		.sort((a, b) => ms(a.ab) - ms(b.ab))[0];
	if (!f) return null;
	return jetzt >= ms(f.ankunft) + NACHLAUF_MIN * 60000 ? f.ankunft : null;
}

// Was die Runde tut, wenn die Frage nach der Weiterfahrt unbeantwortet blieb: die Reise endet mit deren Ankunft.
// neu: die Ankunft ist noch nicht vermerkt; vermerk: Daten für das Protokoll.
export function annahme(zustand, lage, planAnkunft, jetzt) {
	const ankunft = angenommeneAnkunft(zustand, lage, jetzt);
	if (!ankunft) return null;
	return {ankunft, neu: !zustand.ankunft, vermerk: {ankunft, abweichungMin: Math.round((ms(ankunft) - ms(planAnkunft)) / 60000), angenommen: true}};
}

// Eine Option der Lage nach ihrer Kennung: aus der Liste oder aus „Alle Verbindungen anzeigen“.
export const optionInLage = (lage, id) => [...(lage?.alternativen ?? []), ...(lage?.weitere ?? [])].find((o) => o.id === id) ?? null;

// Was eine Antwort auf die Rückfrage bewirkt. Null: Die Antwort gilt nicht (unbekannte Frage oder Antwort).
// antwort: 'ja', 'nein' oder 'anders' („Anderer Zug …“).
// speichern: die Antwort, die abgelegt wird; option: die Weiterfahrt, die „Ja“ als Plan übernimmt;
// anker: wohin die Seite danach springt.
// „Ja“ auf die Weiterfahrt übernimmt sie wie „Die nehme ich“. Lässt sie sich nicht finden, wird nichts
// abgelegt: Die Frage bleibt offen, und die Reise endet mit der Ankunft dieser Weiterfahrt.
// „Anderer Zug …“ heißt: nicht in diesem Zug. Das gilt wie „Nein“, dann geht es zu den Alternativen ab dort.
export function antwortFolge(fragen, schluessel, antwort, lage) {
	const frage = fragen && Object.hasOwn(fragen, schluessel) ? fragen[schluessel] : null;
	if (!frage || !['ja', 'nein', 'anders'].includes(antwort)) return null;
	if (antwort === 'anders') return {frage, speichern: 'nein', option: null, anker: 'alternativen'};
	if (frage.art !== 'weiter' || antwort !== 'ja') return {frage, speichern: antwort, option: null};
	const option = lage ? optionInLage(lage, frage.option) ?? frage.wahl ?? null : null;
	return {frage, speichern: option ? 'ja' : null, option};
}
