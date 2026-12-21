// Kleine Bausteine, die mehrere Bildschirme teilen.
import {uhr} from '../lib/zeit.js';

const AMPEL_TEXT = {sicher: 'sicher', knapp: 'knapp', unwahrscheinlich: 'unwahrscheinlich', unbekannt: 'unklar'};
export const Ampel = ({farbe}) => <span className={`ampel ${farbe}`}>{AMPEL_TEXT[farbe] ?? farbe}</span>;

export function Abweichung({min}) {
	if (min == null) return null;
	if (min === 0) return <span>pünktlich</span>;
	return <span className={min > 0 ? 'spaet' : 'frueh'}>{min > 0 ? `+${min}` : min} min</span>;
}

// Abweichung als Plakette neben einer großen Uhrzeit: +8 min, −3 min, pünktlich.
export function Versatz({min}) {
	if (min == null) return null;
	return <span className={`versatz ${min > 0 ? 'spaet' : min < 0 ? 'frueh' : 'puenktlich'}`}>{min === 0 ? 'pünktlich' : `${min > 0 ? '+' : '−'}${Math.abs(min)} min`}</span>;
}

// "12:30" oder, wenn es vom Plan abweicht, "12:41" und daneben die Planzeit durchgestrichen.
export function Zeit({plan, ist}) {
	if (!ist || uhr(ist) === uhr(plan)) return <>{uhr(plan)}</>;
	return (
		<span className="zeit-paar">
			<span className={new Date(ist) > new Date(plan) ? 'spaet' : 'frueh'}>{uhr(ist)}</span>
			<s className="planzeit"><span className="sr-only">statt </span>{uhr(plan)}</s>
		</span>
	);
}

export const STUFE_KURZ = {sicher: 'sicher', knapp: 'knapp', gefaehrdet: 'gefährdet', nicht_erreichbar: 'nicht erreichbar', unbekannt: 'unklar'};

// Alte Lagen haben keine Stufe: aus der Ampel ableiten.
const stufeAusAmpel = (u) => u.ampel === 'unwahrscheinlich' ? (u.verpasst || u.ausfall ? 'nicht_erreichbar' : 'gefaehrdet') : u.ampel;

// Umstieg zwischen zwei Zügen: Puffer und Stufe in einer Zeile, der Bahnhof darunter.
export function Umstieg({u}) {
	const stufe = u.stufe ?? stufeAusAmpel(u);
	const text = u.verpasst ? 'Anschluss ist abgefahren' : u.ausfall ? 'Anschluss fällt aus' : `${u.pufferMin} min`;
	return (
		<div className="umstieg">
			<span className="umstieg-text"><strong>Umstieg</strong> · {text}<span className="leise">{u.bahnhof.name}</span>
				{(u.lautBahn === false || u.trend) && <span className="leise">{[u.lautBahn === false && '(eigene Rechnung)', u.trend && 'gerechnet mit wachsender Verspätung'].filter(Boolean).join(' · ')}</span>}</span>
			<span className={`ampel ${u.ampel}`}>{STUFE_KURZ[stufe] ?? stufe}</span>
		</div>
	);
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
