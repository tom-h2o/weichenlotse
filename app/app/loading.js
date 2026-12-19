// Ladebildschirm: erscheint, solange eine Seite ihre Daten holt.
import {Logo} from './logo.js';

export default function Laden() {
	return (
		<div className="laden" role="status">
			<Logo gross bewegt />
			<p>Weichenlotse</p>
			<p className="leise">Verbindungen werden geprüft …</p>
		</div>
	);
}
