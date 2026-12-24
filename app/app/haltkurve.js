'use client';
// Kurve an einem Halt: erwartete Verspätung dort, je Runde. Punkte der Bahn und von Transitous voll, geschätzte hohl.
import {useEffect, useMemo, useRef, useState} from 'react';
import {ms, uhr, vz, wertSkala, pfad} from './kurve.js';
import {zeitStriche} from '../lib/zeit.js';

const HOEHE = 200;
const RAND = {links: 34, rechts: 40, oben: 14, unten: 26};
const QUELLE = {db: 'laut DB', transitous: 'Transitous', geschaetzt: 'geschätzt'};

export default function HaltKurve({punkte, vorbei}) {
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
		const von = ms(punkte[0].zeit), bis = Math.max(ms(punkte.at(-1).zeit), von + 30 * 60000);
		const werte = punkte.map((p) => p.wert);
		const {unten, oben, striche} = wertSkala(Math.min(...werte), Math.max(...werte, 10));
		const innen = breite - RAND.links - RAND.rechts, hoch = HOEHE - RAND.oben - RAND.unten;
		const x = (t) => RAND.links + ((ms(t) - von) / (bis - von)) * innen;
		const y = (w) => RAND.oben + (1 - (w - unten) / (oben - unten)) * hoch;
		return {von, bis, x, y, yStriche: striche, xStriche: zeitStriche(von, bis, innen), innen};
	}, [punkte, breite]);

	const naechster = (px) => {
		const t = g.von + ((px - RAND.links) / g.innen) * (g.bis - g.von);
		return punkte.reduce((best, p) => Math.abs(ms(p.zeit) - t) < Math.abs(ms(best.zeit) - t) ? p : best, punkte[0]);
	};
	const bewegen = (e) => {
		const r = e.currentTarget.getBoundingClientRect();
		setZeiger(naechster(((e.clientX - r.left) / r.width) * breite));
	};
	const taste = (e) => {
		if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(e.key)) return;
		e.preventDefault();
		if (e.key === 'Escape') return setZeiger(null);
		const i = zeiger ? punkte.indexOf(zeiger) : punkte.length;
		const j = e.key === 'Home' ? 0 : e.key === 'End' ? punkte.length - 1
			: Math.min(punkte.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)));
		setZeiger(punkte[j]);
	};

	const linie = punkte.map((p) => [g.x(p.zeit), g.y(p.wert)]);
	// Liegen die Runden eng, werden die Punkte kleiner: Die Linie soll durchgehend lesbar bleiben.
	const dicht = punkte.length > 1 && g.innen / (punkte.length - 1) < 14;
	const letzter = punkte.at(-1);
	const zx = zeiger ? g.x(zeiger.zeit) : null;
	const tipLinks = zx != null && zx > breite / 2;
	const beschreibung = `Erwartete Verspätung an diesem Halt von ${uhr(g.von)} bis ${uhr(ms(letzter.zeit))}: zuerst ${vz(punkte[0].wert)}, ${vorbei ? 'tatsächlich' : 'zuletzt'} ${vz(letzter.wert)} Minuten.`;

	return (
		<div className="kurve" ref={huelle}>
			<div className="kurve-legende" aria-hidden="true">
				<span><svg className="zeichen" width="16" height="8" viewBox="0 0 16 8"><line x1="1" x2="15" y1="4" y2="4" className="kurve-linie ziel" /><circle cx="8" cy="4" r="3" className="kurve-zeichen-punkt ziel" /></svg>Prognose der Bahn oder Transitous</span>
				<span><svg className="zeichen" width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="3.5" className="kurve-zeichen-punkt hohl" /></svg>geschätzt</span>
			</div>
			<div className="kurve-flaeche">
				<svg width={breite} height={HOEHE} viewBox={`0 0 ${breite} ${HOEHE}`} role="img" aria-label={beschreibung}>
					{g.yStriche.map((w) => (
						<g key={w}>
							<line x1={RAND.links} x2={breite - RAND.rechts} y1={g.y(w)} y2={g.y(w)} className={w === 0 ? 'kurve-null' : 'kurve-raster'} />
							<text x={RAND.links - 6} y={g.y(w)} className="kurve-achse" textAnchor="end" dominantBaseline="middle">{w > 0 ? `+${w}` : w < 0 ? `−${-w}` : '0'}</text>
						</g>
					))}
					{g.xStriche.map((t) => <text key={t} x={g.x(t)} y={HOEHE - 8} className="kurve-achse" textAnchor="middle">{uhr(t)}</text>)}
					{linie.length > 1 && <path d={pfad(linie)} className="kurve-linie ziel" pathLength="1" />}
					{punkte.map((p, i) => (
						<circle key={i} cx={g.x(p.zeit)} cy={g.y(p.wert)} r={zeiger === p ? 5.5 : dicht ? 2.5 : 3.5}
							className={`kurve-runde${p.quelle === 'geschaetzt' ? ' geschaetzt' : ''}${zeiger === p ? ' aktiv' : ''}`} />
					))}
					<text x={g.x(letzter.zeit) + 9} y={g.y(letzter.wert)} className="kurve-ende" dominantBaseline="middle">{vz(letzter.wert)}</text>
					{zeiger && <line x1={zx} x2={zx} y1={RAND.oben} y2={HOEHE - RAND.unten} className="kurve-zeiger-linie" />}
					<rect x={RAND.links} y={0} width={g.innen} height={HOEHE} fill="transparent" tabIndex={0}
						aria-label="Runden ansehen: Pfeiltasten links und rechts"
						onPointerMove={bewegen} onPointerDown={bewegen} onPointerLeave={(e) => e.pointerType === 'mouse' && setZeiger(null)}
						onKeyDown={taste} onBlur={() => setZeiger(null)} className="kurve-fang" />
				</svg>
				{zeiger && (
					<div className="kurve-tip" style={{left: tipLinks ? undefined : zx + 10, right: tipLinks ? breite - zx + 10 : undefined}}>
						<div className="kurve-tip-zeit">Runde {uhr(ms(zeiger.zeit))}</div>
						<div className="kurve-tip-zeile"><strong>{vz(zeiger.wert)} min</strong> {QUELLE[zeiger.quelle] ?? ''}
							<span className="kurve-tip-neben">erwartet {uhr(ms(zeiger.erwartet))}</span></div>
					</div>
				)}
			</div>
		</div>
	);
}
