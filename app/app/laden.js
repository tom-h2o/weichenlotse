// Ladebildschirm: nur beim Start der App und während die Anmeldung geprüft wird (anmelden/tor.js). Beim Wechsel zwischen
// Ansichten bleibt die alte Ansicht stehen, bis die neue fertig ist; der angetippte Link zeigt dann einen laufenden Strich.
// Unter dem Logo blättert eine Tafel auf „HALLO“ und den Vornamen (lib/fallblatt.js). Ohne Skript: Der Bildschirm steht,
// bevor die App im Browser läuft. Die Blätter fallen allein durch das Stylesheet, jedes mit seinem Verzug.
import {Logo} from './logo.js';
import {BUCHSTABE_MS, WARTE_TEXT, gruss, grussText, grussPlan} from '../lib/fallblatt.js';

const ab = (ms) => ({animationDelay: `${ms}ms`});

// Ein Blatt der Tafel. Alle Hälften liegen von Anfang an übereinander. Oben liegt das Ziel zuunterst, darüber klappt eine
// Hälfte nach der anderen nach vorn weg. Unten liegt das leere Blatt zuunterst, darüber klappt eine nach der anderen herunter.
function Buchstabe({zeichen, folge, verzug}) {
	const stand = ['\u00a0', ...folge];
	const letztes = stand.length - 1;
	return (
		<span className="fb-blatt">
			<span className="fb-halter">{zeichen}</span>
			{stand.map((z, i) => (i === letztes
				? <span key={`o${i}`} className="fb-lage fb-oben">{z}</span>
				: <span key={`o${i}`} className="fb-lage fb-oben fb-vorn" style={ab(verzug + i * BUCHSTABE_MS)}>{z}</span>)).reverse()}
			{stand.map((z, i) => (i === 0
				? <span key={`u${i}`} className="fb-lage fb-unten">{z}</span>
				: <span key={`u${i}`} className="fb-lage fb-unten fb-runter" style={ab(verzug + (i - .5) * BUCHSTABE_MS)}>{z}</span>))}
		</span>
	);
}

// name: wie die Person heißt, wenn es schon feststeht. text: was unter der Tafel steht.
export function Laden({name = null, text = WARTE_TEXT.laden}) {
	const plan = grussPlan(gruss(name));
	return (
		<div className="laden" role="status">
			<Logo gross bewegt />
			<p className="gruss" style={{'--blatt-ms': `${BUCHSTABE_MS}ms`, '--blaetter': Math.max(...plan.map((reihe) => reihe.length))}}>
				<span className="sr-only">{grussText(name)}</span>
				{plan.map((reihe, i) => (
					<span key={i} className="gruss-reihe" aria-hidden="true">{reihe.map((b, j) => <Buchstabe key={j} {...b} />)}</span>
				))}
			</p>
			<p className="leise">{text}</p>
		</div>
	);
}
