'use client';
// „Reise löschen“ mit Rückfrage: Gelöscht ist gelöscht, auch der Rückblick.
import {loeschenAktion} from './aktionen.js';

export function ReiseLoeschen({id}) {
	const fragen = (e) => { if (!window.confirm('Reise wirklich löschen? Verlauf und Rückblick gehen mit verloren.')) e.preventDefault(); };
	return (
		<form action={loeschenAktion.bind(null, id)} onSubmit={fragen} className="loeschen">
			<button className="gefahr klein">Reise löschen</button>
		</form>
	);
}
