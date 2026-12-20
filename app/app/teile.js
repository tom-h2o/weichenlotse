// Kleine Bausteine, die mehrere Bildschirme teilen.
import {uhr} from '../lib/zeit.js';

const AMPEL_TEXT = {sicher: 'sicher', knapp: 'knapp', unwahrscheinlich: 'unwahrscheinlich', unbekannt: 'unklar'};
export const Ampel = ({farbe}) => <span className={`ampel ${farbe}`}>{AMPEL_TEXT[farbe] ?? farbe}</span>;

export function Abweichung({min}) {
	if (min == null) return null;
	if (min === 0) return <span>pünktlich</span>;
	return <span className={min > 0 ? 'spaet' : 'frueh'}>{min > 0 ? `+${min}` : min} min</span>;
}

// "12:30" oder, wenn es vom Plan abweicht, "12:41 (Plan 12:30)".
export function Zeit({plan, ist}) {
	if (!ist || uhr(ist) === uhr(plan)) return <>{uhr(plan)}</>;
	return <><span className={new Date(ist) > new Date(plan) ? 'spaet' : 'frueh'}>{uhr(ist)}</span> <span className="leise">(Plan {uhr(plan)})</span></>;
}

export const spaeterText = (min) => min === 0 ? 'wie geplant'
	: min > 0 ? `${min} Minuten später als geplant` : `${-min} Minuten früher als geplant`;

// Woher eine Zeit stammt, klein hinter der Zeit.
export const QUELLEN = {
	db: ['DB', 'Prognose der Deutschen Bahn'],
	transitous: ['Transitous', 'Echtzeit von Transitous'],
	geschaetzt: ['geschätzt', 'aus der Verspätung der Halte davor und danach geschätzt'],
	fahrplan: ['Fahrplan', 'keine Echtzeit, nur der Fahrplan'],
};
export function Quelle({q}) {
	const [kurz, lang] = QUELLEN[q] ?? [];
	return kurz ? <span className={`quelle ${q}`} title={lang}>{kurz}</span> : null;
}
