import Link from 'next/link';
import {verlangt} from '../../lib/zugang.js';
import {anlegenAktion} from '../aktionen.js';

export default async function Neu({searchParams}) {
	await verlangt();
	const {fehler} = await searchParams;
	return (
		<>
			<div className="kopf"><h1>Neue Reise</h1><Link href="/">Zurück</Link></div>
			<p className="leise">Im DB Navigator die Verbindung öffnen, „Teilen“ wählen, den Text kopieren und hier einfügen. Geteilt wird die Verbindung, nicht das Ticket.</p>
			{fehler && <p className="karte fehler">Der Text ließ sich nicht lesen: {fehler}</p>}
			<form action={anlegenAktion}>
				<p><textarea name="text" required placeholder={'Hamburg Hbf → Stuttgart Hbf\n01.02.2027\n\nICE 123\nNach Stuttgart Hbf\nAb 9:28 Hamburg Hbf, Gleis 14\nAn 14:38 Stuttgart Hbf, Gleis 5'} /></p>
				<p><button>Reise anlegen</button></p>
			</form>
		</>
	);
}
