// Ladebildschirm: nur beim Start der App. Beim Wechsel zwischen Ansichten bleibt die alte Ansicht stehen,
// bis die neue fertig ist; der angetippte Link zeigt dann einen laufenden Strich (Wartet).
import {Logo} from './logo.js';

export function Laden() {
	return (
		<div className="laden" role="status">
			<Logo gross bewegt />
			<p>Weichenlotse</p>
			<p className="leise">Verbindungen werden geprüft …</p>
		</div>
	);
}
