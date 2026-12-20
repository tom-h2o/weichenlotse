'use client';
// Verspätungskurve: erwartete Verspätung am Ziel je Runde und tatsächliche Verspätung des Zugs an den Halten.
// Eine Achse in Minuten, Uhrzeit in deutscher Ortszeit. Fadenkreuz mit Tooltip bei Zeiger, Finger und Tastatur.
import {useEffect, useMemo, useRef, useState} from 'react';

const ZONE = 'Europe/Berlin';
const HOEHE = 240;
const RAND = {links: 34, rechts: 40, oben: 24, unten: 26};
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
		const innen = breite - RAND.links - RAND.rechts, hoch = HOEHE - RAND.oben - RAND.unten;
		const x = (t) => RAND.links + ((ms(t) - von) / (bis - von)) * innen;
		const y = (w) => RAND.oben + (1 - (w - yMin) / (yMax - yMin)) * hoch;
		// Alle Stellen, an denen das Fadenkreuz einrastet: Runden und Halte.
		const stellen = [...kurve.ziel.flat().map((p) => ms(p.zeit)), ...kurve.halte.map((h) => ms(h.zeit))]
			.sort((a, b) => a - b).filter((t, i, a) => i === 0 || t !== a[i - 1]);
		return {von, bis, x, y, yStriche, xStriche: zeitStriche(von, bis, innen), innen, hoch, stellen};
	}, [kurve, breite]);

	// Was an einer Stelle gilt: letzte Runde und letzter Halt bis dahin.
	const stand = (t) => {
		const runde = kurve.ziel.flat().filter((p) => ms(p.zeit) <= t).at(-1) ?? null;
		const halt = kurve.halte.filter((h) => ms(h.zeit) <= t).at(-1) ?? null;
		return {t, runde, halt, genau: kurve.halte.find((h) => ms(h.zeit) === t) ?? null};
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
	// Umstiege beschriften, wenn Platz ist.
	let letzteMarke = -Infinity;
	const marken = kurve.halte.map((h, i) => ({...h, unten: (kurve.halte[i + 1]?.trip === h.trip ? kurve.halte[i + 1].wert : -Infinity) > h.wert}))
		.filter((h) => h.rand === 'umstieg').filter((h) => {
		const px = g.x(h.zeit);
		if (px - letzteMarke < 70) return false;
		letzteMarke = px;
		return true;
	});
	const zx = zeiger ? g.x(zeiger.t) : null;
	const tipLinks = zx != null && zx > breite / 2;

	const beschreibung = `Verspätung im Verlauf von ${uhr(g.von)} bis ${uhr(g.bis)}.`
		+ (letztesZiel ? ` Zuletzt erwartet am Ziel ${vz(letztesZiel.ziel)} Minuten.` : '')
		+ (letzterHalt ? ` Zuletzt gemessen: ${letzterHalt.zug} in ${letzterHalt.name} ${vz(letzterHalt.wert)} Minuten.` : '');

	return (
		<div className="kurve" ref={huelle}>
			<div className="kurve-legende" aria-hidden="true">
				<span><Zeichen art="ziel" />Erwartet am Ziel</span>
				<span><Zeichen art="zug" />Dein Zug an den Halten</span>
			</div>
			<div className="kurve-flaeche">
				<svg width={breite} height={HOEHE} viewBox={`0 0 ${breite} ${HOEHE}`} role="img" aria-label={beschreibung}>
					<defs>
						<linearGradient id="kurve-wasch" x1="0" x2="0" y1="0" y2="1">
							<stop offset="0" stopColor="var(--reihe-ziel)" stopOpacity=".18" />
							<stop offset="1" stopColor="var(--reihe-ziel)" stopOpacity=".02" />
						</linearGradient>
					</defs>
					{/* Raster und Achsen: zurückhaltend */}
					{g.yStriche.map((w) => (
						<g key={w}>
							<line x1={RAND.links} x2={breite - RAND.rechts} y1={g.y(w)} y2={g.y(w)} className={w === 0 ? 'kurve-null' : 'kurve-raster'} />
							<text x={RAND.links - 6} y={g.y(w)} className="kurve-achse" textAnchor="end" dominantBaseline="middle">{w > 0 ? `+${w}` : w < 0 ? `−${-w}` : '0'}</text>
						</g>
					))}
					{g.xStriche.map((t) => (
						<text key={t} x={g.x(t)} y={HOEHE - 8} className="kurve-achse" textAnchor="middle">{uhr(t)}</text>
					))}
					{kurve.schwelle != null && (
						<g>
							<line x1={RAND.links} x2={breite - RAND.rechts} y1={g.y(kurve.schwelle)} y2={g.y(kurve.schwelle)} className="kurve-schwelle" />
							<text x={breite - RAND.rechts} y={g.y(kurve.schwelle) - 5} className="kurve-achse kurve-halo" textAnchor="end">Zugbindung fällt (am Ziel)</text>
						</g>
					)}
					{kurve.ereignisse.map((e, i) => (
						<g key={i} className="kurve-ereignis">
							<line x1={g.x(e.zeit)} x2={g.x(e.zeit)} y1={RAND.oben} y2={HOEHE - RAND.unten} />
							<circle cx={g.x(e.zeit)} cy={RAND.oben - 11} r="8" />
							<text x={g.x(e.zeit)} y={RAND.oben - 11} textAnchor="middle" dominantBaseline="central">{i + 1}</text>
						</g>
					))}
					{/* Erwartet am Ziel: Fläche bis null, darüber die Linie */}
					{zielLinien.map((s, i) => s.length > 1 && (
						<path key={`f${i}`} d={`${pfad(s)}L${s.at(-1)[0].toFixed(1)},${nullY.toFixed(1)}L${s[0][0].toFixed(1)},${nullY.toFixed(1)}Z`} fill="url(#kurve-wasch)" />
					))}
					{zielLinien.map((s, i) => s.length > 1
						? <path key={`l${i}`} d={pfad(s)} className="kurve-linie ziel" pathLength="1" />
						: <circle key={`l${i}`} cx={s[0][0]} cy={s[0][1]} r="3" className="kurve-punkt ziel" />)}
					{/* Dein Zug: Linie je Zug, Punkt an jedem Halt */}
					{zugLinien.map((s, i) => s.length > 1 && <path key={`z${i}`} d={pfad(s)} className="kurve-linie zug" pathLength="1" />)}
					{kurve.halte.map((h, i) => (
						<circle key={`h${i}`} cx={g.x(h.zeit)} cy={g.y(h.wert)} r={h.rand ? 5 : 4}
							className={`kurve-halt${h.geschaetzt ? ' geschaetzt' : ''}${zeiger?.genau === h ? ' aktiv' : ''}`} />
					))}
					{marken.map((h, i) => (
						<text key={`m${i}`} x={g.x(h.zeit)} y={g.y(h.wert) + (h.unten && g.y(h.wert) + 19 < HOEHE - RAND.unten - 4 ? 19 : -10)} className="kurve-marke" textAnchor="middle">{h.name}</text>
					))}
					{endenSichtbar.map((e) => (
						<text key={e.art} x={e.x + 9} y={e.y} className="kurve-ende" dominantBaseline="middle">{vz(e.wert)}</text>
					))}
					{letztesZiel && <circle cx={g.x(letztesZiel.zeit)} cy={g.y(letztesZiel.ziel)} r="4" className="kurve-punkt ziel" />}
					{zeiger && (
						<g className="kurve-zeiger" aria-hidden="true">
							<line x1={zx} x2={zx} y1={RAND.oben} y2={HOEHE - RAND.unten} />
							{zeiger.runde && <circle cx={zx} cy={g.y(zeiger.runde.ziel)} r="4" className="kurve-punkt ziel" />}
						</g>
					)}
					<rect x={RAND.links} y={0} width={g.innen} height={HOEHE} fill="transparent" tabIndex={0}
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
						{zeiger.halt && (
							<div className="kurve-tip-zeile"><Zeichen art="zug" /><strong>{vz(zeiger.halt.wert)} min</strong> {zeiger.halt.zug}
								<span className="kurve-tip-neben">{zeiger.genau ? 'in' : 'zuletzt in'} {zeiger.halt.name}{zeiger.halt.geschaetzt ? ', geschätzt' : zeiger.halt.quelle === 'db' ? ', laut DB' : ''}</span></div>
						)}
					</div>
				)}
			</div>
			{kurve.ereignisse.length > 0 && (
				<ol className="kurve-ereignisse">
					{kurve.ereignisse.map((e, i) => <li key={i}><span className="nummer">{i + 1}</span>{uhr(e.zeit)} {e.text}</li>)}
				</ol>
			)}
		</div>
	);
}
