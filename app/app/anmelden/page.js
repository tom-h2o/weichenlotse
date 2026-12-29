// Steht ohne Zugang an der Stelle jeder Seite (proxy.js) und enthält selbst keine Daten.
import {Tor} from './tor.js';

export const dynamic = 'force-dynamic';

export default function Anmelden() {
	return <Tor />;
}
