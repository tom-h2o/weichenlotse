import {anmeldenAktion} from '../aktionen.js';
import {PasskeyAnmelden} from '../passkey.js';
import {Logo} from '../logo.js';

export default async function Anmelden({searchParams}) {
	const {fehler} = await searchParams;
	return (
		<>
			<h1><Logo />Weichenlotse</h1>
			<p className="leise">Neu hier? Dann brauchst du einen Einladungslink.</p>
			{fehler && <p className="karte fehler">{fehler === '2' ? 'Der Einladungslink ist nicht mehr gültig.' : 'Dieser Code ist nicht bekannt.'}</p>}
			<div className="karte">
				<p>Schon eingerichtet? Dann genügt Face ID oder Touch ID.</p>
				<PasskeyAnmelden />
			</div>
			<details className="karte">
				<summary>Mit Zugangscode anmelden</summary>
				<form action={anmeldenAktion}>
					<p><label htmlFor="code">Zugangscode</label></p>
					<p><input id="code" name="code" type="password" autoComplete="current-password" required /></p>
					<p><button className="zweit">Anmelden</button></p>
				</form>
			</details>
		</>
	);
}
