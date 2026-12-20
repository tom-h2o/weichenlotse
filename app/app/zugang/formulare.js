'use client';
import {useActionState} from 'react';
import {kurzbefehlAktion, einladenAktion} from '../aktionen.js';
import Kopieren from '../kopieren.js';


export function Kurzbefehl() {
	const [stand, los, laeuft] = useActionState(kurzbefehlAktion, null);
	return (
		<form action={los}>
			{stand?.code && (
				<>
					<p className="leise">Nur jetzt sichtbar. Im Kurzbefehl als Header „Authorization“ eintragen:</p>
					<p><code className="code">Bearer {stand.code}</code></p>
					<p><Kopieren text={`Bearer ${stand.code}`} /></p>
				</>
			)}
			<p><button className={stand?.code ? 'zweit' : ''} disabled={laeuft}>{stand?.code ? 'Noch einen neuen erzeugen' : 'Code erzeugen'}</button></p>
		</form>
	);
}

export function Einladen() {
	const [stand, los, laeuft] = useActionState(einladenAktion, null);
	const link = stand?.token ? `${window.location.origin}/einladung/${stand.token}` : null;
	return (
		<form action={los}>
			{stand?.fehler && <p className="fehler karte">{stand.fehler}</p>}
			{link && (
				<>
					<p className="leise">Einladung für {stand.fuer}, nur jetzt sichtbar:</p>
					<p><code className="code">{link}</code></p>
					<p><Kopieren text={link} /></p>
				</>
			)}
			<label className="feld" htmlFor="name">Name
				<input id="name" name="name" autoCapitalize="none" autoCorrect="off" required />
			</label>
			<p><button disabled={laeuft}>Einladung erzeugen</button></p>
		</form>
	);
}
