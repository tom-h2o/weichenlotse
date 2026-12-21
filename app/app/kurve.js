'use client';
// Verspätungskurve: erwartete Verspätung am Ziel je Runde und tatsächliche Verspätung des Zugs an den Halten.
// Eine Achse in Minuten, Uhrzeit in deutscher Ortszeit. Fadenkreuz mit Tooltip bei Zeiger, Finger und Tastatur.
import {useEffect, useMemo, useRef, useState} from 'react';

const ZONE = 'Europe/Berlin';
const HOEHE = 240;
const RAND = {links: 34, rechts: 40, unten: 52};
// Oben: Luft für eine Sprungmarke, darüber je Reihe von Umstiegen zwei Zeilen.
const OBEN = 14, UMSTIEG_ZEILE = 30;
export const ms = (iso) => new Date(iso).getTime();
export const uhr = (t) => new Date(t).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit', timeZone: ZONE});
export const vz = (m) => m == null ? '–' : `${m > 0 ? '+' : m < 0 ? '−' : '±'}${Math.abs(m)}`;

// Abstand der Ortszeit zu UTC in ms, für Achsenstriche auf vollen Viertel- oder Stunden der Uhr.
function versatz(t) {
	const s = new Date(t).toLocaleString('en-US', {timeZone: ZONE, hourCycle: 'h23'});
	return new Date(s + ' UTC').getTime() - Math.floor(t / 60000) * 60000;
}

export function zeitStriche(von, bis, breite) {
	const max = Math.max(2, Math.floor(breite / 64));
	const schritt = [15, 30, 60, 120, 180, 240, 360].map((m) => m * 60000).find((s) => (bis - von) / s <= max) ?? 720 * 60000;
	const off = versatz(von);
	const striche = [];
	for (let t = Math.ceil((von + off) / schritt) * schritt - off; t <= bis; t += schritt) striche.push(t);
	return striche;
}

// Unten nur so viel Platz wie nötig (etwas Luft unter null), oben bis zum nächsten runden Strich.
export function wertSkala(min, max) {
	const schritt = [5, 10, 15, 20, 30, 60].find((s) => (max - Math.min(min, 0)) / s <= 4) ?? 120;
	const unten = Math.min(min, 0) - Math.max(3, schritt * 0.15), oben = Math.ceil(max / schritt) * schritt;
	const striche = [];
	for (let w = Math.ceil(unten / schritt) * schritt; w <= oben; w += schritt) striche.push(w);
	return {unten, oben, striche};
}

// Zeichen einer Reihe für Legende und Tooltip: kurze Linie, bei den Halten mit Punkt.
const Zeichen = ({art}) => (
	<svg className="zeichen" width="16" height="8" viewBox="0 0 16 8" aria-hidden="true">
		<line x1="1" x2="15" y1="4" y2="4" className={`kurve-linie ${art}`} style={{animation: 'none', strokeDasharray: 'none'}} />
		{art === 'zug' && <circle cx="8" cy="4" r="3" className="kurve-zeichen-punkt" />}
	</svg>
);

// Stufenlinie: Ein Wert gilt, bis die nächste Runde ihn ändert.
const stufen = (punkte) => punkte.map(([x, y], i) => i ? `H${x.toFixed(1)}V${y.toFixed(1)}` : `M${x.toFixed(1)},${y.toFixed(1)}`).join('');

const kurz = (name, max) => {
	const n = name.replace(/,? (Hbf|Hauptbahnhof|Bahnhof)$/, '');
	return n.length > max ? `${n.slice(0, max - 1).trimEnd()}…` : n;
};
const umstiegText = (u) => u.laeuft ? 'läuft' : `${u.min} min`;

// Beschriftungen nebeneinander legen, höchstens in so vielen Reihen; was nicht passt, bleibt weg (Tooltip und Liste haben es).
function reihen(texte, breite, anzahl) {
	const ende = Array(anzahl).fill(-Infinity);
	return texte.flatMap((t) => {
		const halb = t.text.length * 3.2 + 2;
		const mitte = Math.min(breite - halb, Math.max(halb, t.x));
		const reihe = ende.findIndex((e) => mitte - halb > e + 6);
		if (reihe < 0) return [];
		ende[reihe] = mitte + halb;
		return [{...t, x: mitte, reihe}];
	});
}

const sprungText = (s) => s.auf == null ? 'Ankunft am Ziel offen' : s.von == null ? `Ankunft am Ziel ${vz(s.auf)}` : `Ankunft am Ziel springt von ${vz(s.von)} auf ${vz(s.auf)}`;

export const pfad = (punkte) => punkte.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');

export default function Kurve({kurve}) {
	const huelle = useRef(null);
	const [breite, setBreite] = useState(340);
	const [zeiger, setZeiger] = useState(null);
	useEffect(() => {
		const el = huelle.current;
		if (!el) return;
		const ro = new ResizeObserver(([e]) => setBreite(Math.max(260, Math.round(e.contentRect.width))));
		ro.observe(el);
		return () => ro.disconnect();
	}, []);

	const g = useMemo(() => {
		const von = ms(kurve.von), bis = Math.max(ms(kurve.bis), von + 30 * 60000);
		const werte = [...kurve.ziel.flat().map((p) => p.ziel), ...kurve.halte.map((h) => h.wert), 0];
		if (kurve.schwelle != null) werte.push(kurve.schwelle);
		const {unten: yMin, oben: yMax, striche: yStriche} = wertSkala(Math.min(...werte), Math.max(...werte, 10));
		const innen = breite - RAND.links - RAND.rechts, hoch = HOEHE - OBEN - RAND.unten;
		const x = (t) => RAND.links + ((ms(t) - von) / (bis - von)) * innen;
		const mitte = (a, b) => (x(a) + x(b)) / 2;
		const umstiege = reihen(kurve.umstiege.map((u) => ({x: mitte(u.von, u.bis), text: `Umstieg ${kurz(u.bahnhof, 18)}`, unten: umstiegText(u)})), breite, 2);
		const zuege = reihen(kurve.zuege.map((z) => ({x: mitte(z.von, z.bis), text: z.zug.replace(/\s*\(.*\)$/, '')})), breite, 1);
		const kopf = umstiege.length ? (Math.max(...umstiege.map((u) => u.reihe)) + 1) * UMSTIEG_ZEILE : 0;
		const oben = kopf + OBEN, hoehe = HOEHE + kopf;
		const y = (w) => oben + (1 - (w - yMin) / (yMax - yMin)) * hoch;
		// Alle Stellen, an denen das Fadenkreuz einrastet: Runden und Halte.
		const stellen = [...kurve.ziel.flat().map((p) => ms(p.zeit)), ...kurve.halte.map((h) => ms(h.zeit))]
			.sort((a, b) => a - b).filter((t, i, a) => i === 0 || t !== a[i - 1]);
		return {von, bis, x, y, oben, kopf, hoehe, boden: hoehe - RAND.unten, umstiege, zuege, yStriche, xStriche: zeitStriche(von, bis, innen), innen, hoch, stellen};
	}, [kurve, breite]);

	// Was an einer Stelle gilt: letzte Runde und letzter Halt bis dahin.
	const stand = (t) => {
		const runde = kurve.ziel.flat().filter((p) => ms(p.zeit) <= t).at(-1) ?? null;
		const halt = kurve.halte.filter((h) => ms(h.zeit) <= t).at(-1) ?? null;
		return {t, runde, halt, genau: kurve.halte.find((h) => ms(h.zeit) === t) ?? null,
			umstieg: kurve.umstiege.find((u) => ms(u.von) < t && (ms(u.bis) > t || (u.laeuft && ms(u.bis) === t))) ?? null};
	};
	const naechste = (px) => {
		const t = g.von + ((px - RAND.links) / g.innen) * (g.bis - g.von);
		return g.stellen.reduce((best, s) => Math.abs(s - t) < Math.abs(best - t) ? s : best, g.stellen[0]);
	};
	const bewegen = (e) => {
		const r = e.currentTarget.getBoundingClientRect();
		setZeiger(stand(naechste(((e.clientX - r.left) / r.width) * breite)));
	};
	const taste = (e) => {
		if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(e.key)) return;
		e.preventDefault();
		if (e.key === 'Escape') return setZeiger(null);
		const i = zeiger ? g.stellen.indexOf(zeiger.t) : -1;
		const j = e.key === 'Home' ? 0 : e.key === 'End' ? g.stellen.length - 1
			: Math.min(g.stellen.length - 1, Math.max(0, i < 0 ? g.stellen.length - 1 : i + (e.key === 'ArrowRight' ? 1 : -1)));
		setZeiger(stand(g.stellen[j]));
	};

	const zielLinien = kurve.ziel.map((s) => s.map((p) => [g.x(p.zeit), g.y(p.ziel)]));
	const zugLinien = kurve.zug.map((s) => s.map((p) => [g.x(p.zeit), g.y(p.wert)]));
	const nullY = g.y(0);
	const letztesZiel = kurve.ziel.at(-1)?.at(-1) ?? null;
	const letzterHalt = kurve.halte.at(-1) ?? null;
	// Endbeschriftungen: nur der Wert neben dem Endpunkt; liegen sie zu dicht, trägt der Tooltip den zweiten.
	const enden = [];
	if (letztesZiel) enden.push({art: 'ziel', x: g.x(letztesZiel.zeit), y: g.y(letztesZiel.ziel), wert: letztesZiel.ziel});
	if (letzterHalt) enden.push({art: 'zug', x: g.x(letzterHalt.zeit), y: g.y(letzterHalt.wert), wert: letzterHalt.wert});
	const endenSichtbar = enden.length === 2 && Math.abs(enden[0].y - enden[1].y) < 16 && Math.abs(enden[0].x - enden[1].x) < 40 ? enden.slice(0, 1) : enden;
	// Sprünge: Nummer am neuen Wert, oder am alten, wenn die Ankunft offen wurde. Liegen Nummern übereinander, teilen sie sich eine Marke.
	const marken = [];
	kurve.spruenge.forEach((s, i) => {
		const px = g.x(s.zeit), py = g.y(s.auf ?? s.von ?? 0), davor = marken.at(-1);
		if (davor && Math.abs(px - davor.x) < 20 && Math.abs(py - davor.y) < 20) davor.bis = i + 1;
		else marken.push({x: px, y: py, ab: i + 1, bis: i + 1});
	});
	const liste = [...kurve.spruenge.map((s, i) => ({...s, nummer: i + 1})), ...kurve.ereignisse].sort((a, b) => ms(a.zeit) - ms(b.zeit));
	const zx = zeiger ? g.x(zeiger.t) : null;
	const tipLinks = zx != null && zx > breite / 2;

	const beschreibung = `Verspätung im Verlauf von ${uhr(g.von)} bis ${uhr(g.bis)}.`
		+ (letztesZiel ? ` Zuletzt erwartet am Ziel ${vz(letztesZiel.ziel)} Minuten.` : '')
		+ (letzterHalt ? ` Zuletzt gemessen: ${letzterHalt.zug} in ${letzterHalt.name} ${vz(letzterHalt.wert)} Minuten.` : '')
		+ kurve.umstiege.map((u) => ` Umstieg in ${u.bahnhof}: ${umstiegText(u)}.`).join('')
		+ kurve.spruenge.map((s) => ` ${uhr(s.zeit)} ${s.text}, ${sprungText(s)}.`).join('');

	return (
		<div className="kurve" ref={huelle}>
			<div className="kurve-legende" aria-hidden="true">
				<span><Zeichen art="ziel" />Erwartet am Ziel</span>
				<span><Zeichen art="zug" />Dein Zug an den Halten</span>
			</div>
			<div className="kurve-flaeche">
				<svg width={breite} height={g.hoehe} viewBox={`0 0 ${breite} ${g.hoehe}`} role="img" aria-label={beschreibung}>
					<defs>
						<linearGradient id="kurve-wasch" x1="0" x2="0" y1="0" y2="1">
							<stop offset="0" stopColor="var(--reihe-ziel)" stopOpacity=".18" />
							<stop offset="1" stopColor="var(--reihe-ziel)" stopOpacity=".02" />
						</linearGradient>
					</defs>
					{/* Umstiege: Band von der Ankunft bis zur Abfahrt; danach gilt die orange Reihe für einen anderen Zug */}
					{kurve.umstiege.map((u, i) => (
						<g key={`u${i}`} className="kurve-umstieg">
							<rect x={g.x(u.von)} y={g.kopf} width={Math.max(1, g.x(u.bis) - g.x(u.von))} height={g.boden - g.kopf} />
							<line x1={g.x(u.von)} x2={g.x(u.von)} y1={g.kopf} y2={g.boden} />
							{!u.laeuft && <line x1={g.x(u.bis)} x2={g.x(u.bis)} y1={g.kopf} y2={g.boden} />}
						</g>
					))}
					{g.umstiege.map((u, i) => (
						<g key={`ut${i}`}>
							<text x={u.x} y={u.reihe * UMSTIEG_ZEILE + 11} className="kurve-name" textAnchor="middle">{u.text}</text>
							<text x={u.x} y={u.reihe * UMSTIEG_ZEILE + 24} className="kurve-achse" textAnchor="middle">{u.unten}</text>
						</g>
					))}
					{/* Züge unter der Zeitachse */}
					{kurve.zuege.map((z, i) => <rect key={`zb${i}`} x={g.x(z.von)} y={g.boden + 26} width={Math.max(4, g.x(z.bis) - g.x(z.von))} height="4" rx="2" className="kurve-balken" />)}
					{g.zuege.map((z, i) => <text key={`zt${i}`} x={z.x} y={g.boden + 44} className="kurve-name" textAnchor="middle">{z.text}</text>)}
					{/* Raster und Achsen: zurückhaltend */}
					{g.yStriche.map((w) => (
						<g key={w}>
							<line x1={RAND.links} x2={breite - RAND.rechts} y1={g.y(w)} y2={g.y(w)} className={w === 0 ? 'kurve-null' : 'kurve-raster'} />
							<text x={RAND.links - 6} y={g.y(w)} className="kurve-achse" textAnchor="end" dominantBaseline="middle">{w > 0 ? `+${w}` : w < 0 ? `−${-w}` : '0'}</text>
						</g>
					))}
					{g.xStriche.map((t) => (
						<text key={t} x={g.x(t)} y={g.boden + 16} className="kurve-achse" textAnchor="middle">{uhr(t)}</text>
					))}
					{kurve.schwelle != null && (
						<g>
							<line x1={RAND.links} x2={breite - RAND.rechts} y1={g.y(kurve.schwelle)} y2={g.y(kurve.schwelle)} className="kurve-schwelle" />
							<text x={breite - RAND.rechts} y={g.y(kurve.schwelle) - 5} className="kurve-achse kurve-halo" textAnchor="end">Zugbindung fällt (am Ziel)</text>
						</g>
					)}
					{/* Erwartet am Ziel: Fläche bis null, darüber die Linie */}
					{zielLinien.map((s, i) => s.length > 1 && (
						<path key={`f${i}`} d={`${stufen(s)}L${s.at(-1)[0].toFixed(1)},${nullY.toFixed(1)}L${s[0][0].toFixed(1)},${nullY.toFixed(1)}Z`} fill="url(#kurve-wasch)" />
					))}
					{zielLinien.map((s, i) => s.length > 1
						? <path key={`l${i}`} d={stufen(s)} className="kurve-linie ziel" pathLength="1" />
						: <circle key={`l${i}`} cx={s[0][0]} cy={s[0][1]} r="3" className="kurve-punkt ziel" />)}
					{/* Dein Zug: Linie je Zug, Punkt an jedem Halt */}
					{zugLinien.map((s, i) => s.length > 1 && <path key={`z${i}`} d={pfad(s)} className="kurve-linie zug" pathLength="1" />)}
					{kurve.halte.map((h, i) => (
						<circle key={`h${i}`} cx={g.x(h.zeit)} cy={g.y(h.wert)} r={h.rand ? 5 : 4}
							className={`kurve-halt${h.geschaetzt ? ' geschaetzt' : ''}${zeiger?.genau === h ? ' aktiv' : ''}`} />
					))}
					{endenSichtbar.map((e) => (
						<text key={e.art} x={e.x + 9} y={e.y} className="kurve-ende" dominantBaseline="middle">{vz(e.wert)}</text>
					))}
					{letztesZiel && <circle cx={g.x(letztesZiel.zeit)} cy={g.y(letztesZiel.ziel)} r="4" className="kurve-punkt ziel" />}
					{marken.map((m) => {
						const text = m.ab === m.bis ? `${m.ab}` : `${m.ab}–${m.bis}`, halb = m.ab === m.bis ? 8 : 14;
						return (
							<g key={m.ab} className="kurve-sprung">
								<rect x={m.x - halb} y={m.y - 8} width={2 * halb} height="16" rx="8" />
								<text x={m.x} y={m.y} textAnchor="middle" dominantBaseline="central">{text}</text>
							</g>
						);
					})}
					{zeiger && (
						<g className="kurve-zeiger" aria-hidden="true">
							<line x1={zx} x2={zx} y1={g.oben} y2={g.boden} />
							{zeiger.runde && <circle cx={zx} cy={g.y(zeiger.runde.ziel)} r="4" className="kurve-punkt ziel" />}
						</g>
					)}
					<rect x={RAND.links} y={0} width={g.innen} height={g.hoehe} fill="transparent" tabIndex={0}
						aria-label="Verlauf ansehen: Pfeiltasten links und rechts"
						onPointerMove={bewegen} onPointerDown={bewegen} onPointerLeave={(e) => e.pointerType === 'mouse' && setZeiger(null)}
						onKeyDown={taste} onBlur={() => setZeiger(null)} className="kurve-fang" />
				</svg>
				{zeiger && (
					<div className="kurve-tip" style={{left: tipLinks ? undefined : zx + 10, right: tipLinks ? breite - zx + 10 : undefined}}>
						<div className="kurve-tip-zeit">{uhr(zeiger.t)}</div>
						{zeiger.runde && (
							<div className="kurve-tip-zeile"><Zeichen art="ziel" /><strong>{vz(zeiger.runde.ziel)} min</strong> am Ziel
								{zeiger.runde.erwartet && <span className="kurve-tip-neben">Ankunft {uhr(zeiger.runde.erwartet)}</span>}</div>
						)}
						{zeiger.umstieg && <div className="kurve-tip-zeile">Umstieg in {zeiger.umstieg.bahnhof}<span className="kurve-tip-neben">{umstiegText(zeiger.umstieg)}</span></div>}
						{zeiger.halt && !zeiger.umstieg && (
							<div className="kurve-tip-zeile"><Zeichen art="zug" /><strong>{vz(zeiger.halt.wert)} min</strong> {zeiger.halt.zug}
								<span className="kurve-tip-neben">{zeiger.genau ? 'in' : 'zuletzt in'} {zeiger.halt.name}{zeiger.halt.geschaetzt ? ', geschätzt' : zeiger.halt.quelle === 'db' ? ', laut DB' : ''}</span></div>
						)}
					</div>
				)}
			</div>
			{liste.length > 0 && (
				<ol className="kurve-ereignisse">
					{liste.map((e, i) => (
						<li key={i} className={e.nummer ? 'sprung' : ''}>
							<span className="nummer">{e.nummer ?? ''}</span>
							<span>{e.nummer ? <><strong>{uhr(e.zeit)} {e.text}</strong><br />{sprungText(e)}</> : <>{uhr(e.zeit)} {e.text}</>}</span>
						</li>
					))}
				</ol>
			)}
		</div>
	);
}
