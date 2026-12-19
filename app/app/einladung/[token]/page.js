// Einladungslink: gilt einmal. Eingelöst wird erst per Knopf, damit eine Link-Vorschau ihn nicht verbraucht.
import {eingeladen} from '../../../lib/zugang.js';
import {einloesenAktion} from '../../aktionen.js';
import {Logo} from '../../logo.js';

export const dynamic = 'force-dynamic';
export const metadata = {robots: 'noindex', referrer: 'no-referrer'};

export default async function Einladung({params}) {
	const {token} = await params;
	const wer = await eingeladen(token);
	return (
		<>
			<h1><Logo />Weichenlotse</h1>
			{!wer && <p className="karte fehler">Dieser Einladungslink ist nicht mehr gültig. Er gilt nur einmal und sieben Tage.</p>}
			{wer && (
				<form action={einloesenAktion.bind(null, token)} className="karte">
					<p>Zugang für <strong>{wer}</strong> auf diesem Gerät einrichten.</p>
					<p className="leise">Das Gerät bleibt danach angemeldet. Der Link ist dann verbraucht.</p>
					<p><button>Zugang einrichten</button></p>
				</form>
			)}
		</>
	);
}
