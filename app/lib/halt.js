// Ein einzelner Halt über die Runden: erwartete Verspätung je Runde, Tendenz, Fortschritt im Zug.
import {minuten} from './zeit.js';

const ms = (iso) => new Date(iso).getTime();
// Ab so viel Minuten Änderung zeigt die App eine Richtung, wie bei der Ankunft.
const TENDENZ_AB_MIN = 3;
const richtung = (d) => d >= TENDENZ_AB_MIN ? 'steigt' : d <= -TENDENZ_AB_MIN ? 'sinkt' : 'gleich';

// runden: [{zeit (der Runde), plan, erwartet, quelle, ausfall}], aufsteigend nach zeit.
// Ist der Zug am Halt durch, endet der Verlauf mit der ersten Runde danach: Ihr Wert ist der tatsächliche.
export function haltVerlauf(runden, jetzt) {
	const alle = runden.map((x) => ({
		zeit: x.zeit, plan: x.plan, erwartet: x.erwartet, quelle: x.quelle ?? 'fahrplan', ausfall: Boolean(x.ausfall),
		wert: x.ausfall ? null : minuten(x.erwartet, x.plan),
	}));
	const ende = alle.findIndex((x) => !x.ausfall && x.erwartet && ms(x.zeit) >= ms(x.erwartet));
	const bis = ende < 0 ? alle : alle.slice(0, ende + 1);
	const zeilen = bis.map((x, i) => {
		const v = bis[i - 1];
		return {...x, wechsel: !v || v.wert !== x.wert || v.quelle !== x.quelle || v.ausfall !== x.ausfall};
	});
	// In die Kurve kommen nur echte Prognosen: Fahrplan sagt nichts über die Verspätung.
	const punkte = zeilen.filter((x) => x.wert != null && x.quelle !== 'fahrplan');
	const letzter = punkte.at(-1) ?? null;
	// Zum Vergleich der Stand vor rund einer halben Stunde, mindestens zehn Minuten zurück.
	const vorher = !letzter ? null : punkte
		.filter((p) => ms(letzter.zeit) - ms(p.zeit) >= 10 * 60000)
		.sort((a, b) => Math.abs(ms(letzter.zeit) - ms(a.zeit) - 30 * 60000) - Math.abs(ms(letzter.zeit) - ms(b.zeit) - 30 * 60000))[0] ?? null;
	return {
		runden: alle.length,
		aenderungen: zeilen.filter((x) => x.wechsel).length,
		zeilen, punkte,
		vorbei: ende >= 0,
		ausfall: Boolean(zeilen.at(-1)?.ausfall),
		jetzt: letzter,
		vorher: vorher && {...vorher, vorMin: Math.round((jetzt - ms(vorher.zeit)) / 60000)},
		tendenz: vorher && letzter ? richtung(letzter.wert - vorher.wert) : null,
	};
}

// Pfeile an den Halten: Prognose jetzt gegen die Runde, die rund eine Viertelstunde zurückliegt (9 bis 25 min).
// alt: [{zeit, trip, name, plan, erwartet, quelle}] aus früheren Runden; halte: die Halte des Zugs jetzt.
export function haltTendenzen(alt, trip, halte, jetzt) {
	const passend = alt.filter((a) => a.trip === trip && jetzt - ms(a.zeit) >= 9 * 60000 && jetzt - ms(a.zeit) <= 25 * 60000);
	return halte.map((h) => {
		if (!h.quelle || h.quelle === 'fahrplan' || h.ausfall) return null;
		const a = passend
			.filter((x) => x.name === h.name && ms(x.plan) === ms(h.plan) && x.quelle && x.quelle !== 'fahrplan' && !x.ausfall)
			.sort((x, y) => Math.abs(jetzt - ms(x.zeit) - 15 * 60000) - Math.abs(jetzt - ms(y.zeit) - 15 * 60000))[0];
		if (!a) return null;
		const r = richtung(minuten(h.zeit, h.plan) - minuten(a.erwartet, a.plan));
		return r === 'gleich' ? null : r;
	});
}

// Wo der Zug gerade ist, zwischen Einstieg und Ausstieg: aus den erwarteten Zeiten, ohne GPS.
export function fortschritt(halte, jetzt) {
	const da = (halte ?? []).filter((h) => !h.ausfall && h.zeit);
	if (da.length < 2) return null;
	const von = ms(da[0].zeit), bis = ms(da.at(-1).zeit);
	if (!(bis > von)) return null;
	const anteil = (t) => Math.min(1, Math.max(0, (t - von) / (bis - von)));
	// Der nächste Halt ist der erste, dessen Ankunft noch kommt. Alte Lagen haben nur die Zeit am Halt.
	const ankunft = (h) => h.an ?? h.zeit;
	const naechster = da.find((h) => ms(ankunft(h)) > jetzt) ?? null;
	return {
		anteil: anteil(jetzt),
		striche: da.map((h) => ({name: h.name, anteil: anteil(ms(h.zeit)), vorbei: ms(h.zeit) <= jetzt})),
		naechster: naechster && {name: naechster.name, zeit: ankunft(naechster)},
	};
}
