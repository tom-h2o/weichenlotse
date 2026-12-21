// Die Rückfrage nach unsicheren Umstiegen („Sitzt du im RE 2?“). Rein: ohne Netz und Datenbank.
// Zustand in reise.zustand: fragen {schluessel: Frage}, antworten {schluessel: 'ja' | 'nein' | …}.
const ms = (t) => new Date(t).getTime();
const NACHLAUF_MIN = 5;

export const frageSchluessel = (zug, planAb) => `${zug}@${planAb}`;

// Merkt die Fragen, die diese Lage aufwirft. Schon gemerkte Umstiegsfragen bleiben, wie sie waren.
export function fragenMerken(fragen, lage, jetzt) {
	const neu = {...fragen};
	lage.plan.forEach((p, i) => {
		const n = lage.plan[i + 1];
		if (!n || i < lage.aktuell || !p.umstieg) return;
		if (!['gefaehrdet', 'nicht_erreichbar'].includes(p.umstieg.stufeOhneTrend)) return;
		if (ms(n.ab) <= jetzt) return;
		const k = frageSchluessel(n.zug, n.planAb);
		neu[k] ??= {art: 'umstieg', zug: n.zug, bahnhof: p.umstieg.bahnhof?.name ?? p.nach?.name ?? null, ab: n.ab};
	});
	const w = lage.verpasst ? lage.ankunft?.weiter : null;
	if (w?.erster) {
		neu[frageSchluessel(w.erster.zug, w.erster.planAb)] = {
			art: 'weiter', option: w.optionId, zug: w.erster.zug, bahnhof: w.bahnhof, ab: w.erster.ab, ankunft: w.ankunft,
		};
	}
	return neu;
}

// Die älteste Frage ohne Antwort, deren Abfahrt erreicht ist und deren Zug noch nicht angekommen ist.
export function offeneFrage({fragen, antworten, plan}, jetzt) {
	const offen = Object.entries(fragen ?? {})
		.filter(([k, f]) => !antworten?.[k] && ms(f.ab) <= jetzt)
		.filter(([, f]) => {
			const im = (plan ?? []).find((p) => p.zug === f.zug);
			return f.art === 'umstieg' ? Boolean(im) && im.status !== 'fertig' : im?.status !== 'fertig';
		})
		.sort((a, b) => ms(a[1].ab) - ms(b[1].ab));
	if (!offen.length) return null;
	const [schluessel, f] = offen[0];
	return {schluessel, art: f.art, zug: f.zug, bahnhof: f.bahnhof, text: `Sitzt du im ${f.zug}?`};
}

// Bleibt die Frage nach der Weiterfahrt unbeantwortet, endet die Reise mit deren Ankunft.
export function angenommeneAnkunft({fragen, antworten}, lage, jetzt) {
	const w = lage.verpasst ? lage.ankunft?.weiter : null;
	if (!w?.erster) return null;
	const k = frageSchluessel(w.erster.zug, w.erster.planAb);
	const f = fragen?.[k];
	if (!f || f.art !== 'weiter' || antworten?.[k]) return null;
	return jetzt >= ms(f.ankunft) + NACHLAUF_MIN * 60000 ? f.ankunft : null;
}
