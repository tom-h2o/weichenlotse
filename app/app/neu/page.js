import Link from 'next/link';
import {verlangt} from '../../lib/zugang.js';
import {anlegenAktion} from '../aktionen.js';
import {ohneLink} from '../../lib/parser.js';
import {Kopf, Leiste} from '../rahmen.js';
import {Formular} from '../aktion.js';

export default async function Neu({searchParams}) {
	await verlangt();
	const {fehler, text} = await searchParams;
	// Der Kurzbefehl übergibt den geteilten Text in der Adresse; angelegt wird erst per Knopf.
	const vorab = text ? ohneLink(String(text).slice(0, 4000)) : '';
	return (
		<>
			<Kopf titel="Neue Reise" zurueck={{href: '/reisen', label: 'Zurück zu den Reisen'}} />
			{vorab
				? <p className="karte">Text aus dem Kurzbefehl übernommen. Kurz prüfen, dann anlegen.</p>
				: <p className="leise">Im DB Navigator die Verbindung öffnen, „Teilen“ wählen, den Text kopieren und hier einfügen. Geteilt wird die Verbindung, nicht das Ticket. Schneller geht es mit dem <Link href="/kurzbefehl">Kurzbefehl im Teilen-Menü</Link>.</p>}
			{fehler && <p className="karte fehler">Der Text ließ sich nicht lesen: {fehler}</p>}
			<Formular action={anlegenAktion}>
				<p><textarea name="text" required defaultValue={vorab} placeholder={'Hamburg Hbf → Stuttgart Hbf\n01.02.2027\n\nICE 123\nNach Stuttgart Hbf\nAb 9:28 Hamburg Hbf, Gleis 14\nAn 14:38 Stuttgart Hbf, Gleis 5'} /></p>
				<p><button>Reise anlegen</button></p>
			</Formular>
			<Leiste aktiv="neu" />
		</>
	);
}
