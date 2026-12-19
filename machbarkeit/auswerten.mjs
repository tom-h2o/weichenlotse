// Fasst eine Mitschrift zusammen: Wie verlässlich hat jede Quelle geantwortet,
// und wie hat sich die Prognose für das Ziel über die Zeit verändert?
//   node auswerten.mjs daten/muenchen-hamburg-2026-12-19.jsonl
import {readFile} from 'node:fs/promises';

const datei = process.argv[2];
if (!datei) {
	console.error('Aufruf: node auswerten.mjs <Datei.jsonl>');
	process.exit(1);
}
const runden = (await readFile(datei, 'utf8')).split('\n').filter(Boolean).map((z) => JSON.parse(z));
const uhr = (iso) => iso ? new Date(iso).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin'}) : '--:--';

const quellen = {};
for (const r of runden) {
	for (const [name, q] of Object.entries(r.quellen)) {
		const s = quellen[name] ??= {abfragen: 0, fehler: 0, ms: [], fehlertexte: new Set(), zuege: {}};
		const zaehlen = (a) => {
			s.abfragen++;
			if (a.ok) s.ms.push(a.ms);
			else {
				s.fehler++;
				s.fehlertexte.add(`${a.status ?? ''} ${a.fehler}`.trim().slice(0, 120));
			}
		};
		if (q.auswahl) zaehlen(q.auswahl);
		for (const z of q.zuege) {
			zaehlen(z.abfrage);
			for (const a of z.alternativen || []) zaehlen(a);
			if (z.kurz) (s.zuege[z.zug] ??= []).push({zeit: r.zeit, ...z.kurz, alternativen: (z.alternativen || []).filter((a) => a.ok).length});
		}
	}
}

// Transitous gegen die offizielle Bahn-Prognose am Ziel, Runde für Runde.
const vergleich = [];
for (const r of runden) {
	if (!r.offiziell?.zuege) continue;
	for (const [zug, o] of Object.entries(r.offiziell.zuege)) {
		if (!o.ok || o.verspAn == null) continue;
		const tr = r.quellen.transitous?.zuege?.find((z) => z.zug === zug);
		if (tr?.kurz?.verspZiel != null) vergleich.push({zeit: r.zeit, zug, transitous: tr.kurz.verspZiel, offiziell: o.verspAn});
	}
}

console.log(`${runden.length} Runden von ${uhr(runden[0]?.zeit)} bis ${uhr(runden.at(-1)?.zeit)}\n`);
for (const [name, s] of Object.entries(quellen)) {
	const ms = s.ms.sort((a, b) => a - b);
	console.log(`${name}: ${s.abfragen} Abfragen, ${s.fehler} Fehler, typische Antwortzeit ${ms.length ? ms[Math.floor(ms.length / 2)] : '-'} ms`);
	for (const f of s.fehlertexte) console.log(`  Fehler: ${f}`);
	for (const [zug, verlauf] of Object.entries(s.zuege)) {
		console.log(`  ${zug} nach ${verlauf[0].ziel}`);
		for (const v of verlauf) {
			console.log(`    ${uhr(v.zeit)}  Prognose ${uhr(v.ankunftZiel)} (${v.verspZiel ?? '?'} min)  passiert ${v.passiert}/${v.halte}, mit Ist-Zeit ${v.passiertMitIstZeit}  Alternativen ab ${v.alternativen} Halten`);
		}
	}
	console.log();
}

if (vergleich.length) {
	const abw = vergleich.map((v) => Math.abs(v.transitous - v.offiziell));
	const schnitt = (abw.reduce((a, b) => a + b, 0) / abw.length).toFixed(1);
	console.log(`Transitous gegen offizielle Prognose am Ziel: ${vergleich.length} Vergleiche, mittlere Abweichung ${schnitt} min, größte ${Math.max(...abw)} min`);
	for (const v of vergleich) {
		const d = v.transitous - v.offiziell;
		console.log(`  ${uhr(v.zeit)}  ${v.zug}: Transitous ${v.transitous} min, offiziell ${v.offiziell} min${d ? `  (${d > 0 ? '+' : ''}${d})` : ''}`);
	}
}
