// Kleine Bausteine, die mehrere Bildschirme teilen.
import {uhr} from '../lib/zeit.js';
import {QUELLEN} from '../lib/deutung.js';

export function Abweichung({min}) {
	if (min == null) return null;
	if (min === 0) return <span>pünktlich</span>;
	return <span className="stark">{min > 0 ? '+' : '−'}{Math.abs(min)} min</span>;
}

// Abweichung neben einer großen Uhrzeit: +8 min, −3 min, pünktlich.
export function Versatz({min}) {
	if (min == null) return null;
	return <span className="stark">{min === 0 ? 'pünktlich' : `${min > 0 ? '+' : '−'}${Math.abs(min)} min`}</span>;
}

// "12:30" oder, wenn es vom Plan abweicht, "12:41" kräftig und daneben leise die Planzeit durchgestrichen.
export function Zeit({plan, ist}) {
	if (!ist || uhr(ist) === uhr(plan)) return <>{uhr(plan)}</>;
	return (
		<span className="zeit-paar">
			<strong>{uhr(ist)}</strong>
			<s className="planzeit"><span className="sr-only">statt </span>{uhr(plan)}</s>
		</span>
	);
}

// Abweichung an einem Halt, klein hinter seiner Zeit: Verspätung rot. Pünktlich: nichts, dann steht die Zeit allein.
export function AmHalt({min}) {
	if (!min) return null;
	return <span className={`am-halt${min > 0 ? ' spaet' : ''}`}>{min > 0 ? '+' : '−'}{Math.abs(min)} min</span>;
}

// Woher eine Zeit stammt: ein kleines Schild hinter der Zeit.
export function Quelle({q}) {
	return QUELLEN[q] ? <span className={`quelle ${q}`}>{QUELLEN[q]}</span> : null;
}
