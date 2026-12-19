import {anmeldenAktion} from '../aktionen.js';
import {Logo} from '../logo.js';

export default async function Anmelden({searchParams}) {
	const {fehler} = await searchParams;
	return (
		<>
			<h1><Logo />Weichenlotse</h1>
			<p className="leise">Zugang über einen Einladungslink oder mit persönlichem Code.</p>
			{fehler && <p className="karte fehler">{fehler === '2' ? 'Der Einladungslink ist nicht mehr gültig.' : 'Dieser Code ist nicht bekannt.'}</p>}
			<form action={anmeldenAktion} className="karte">
				<p><label htmlFor="code">Zugangscode</label></p>
				<p><input id="code" name="code" type="password" autoComplete="current-password" required /></p>
				<p><button>Anmelden</button></p>
			</form>
		</>
	);
}
