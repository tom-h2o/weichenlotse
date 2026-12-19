import Link from 'next/link';
import {verlangt} from '../../lib/zugang.js';
import {zugaengeVon} from '../../lib/speicher.js';
import {tag} from '../../lib/zeit.js';
import {Kurzbefehl, Einladen} from './formulare.js';

export const dynamic = 'force-dynamic';

export default async function Zugang({searchParams}) {
	const person = await verlangt();
	const {neu} = await searchParams;
	const kurz = (await zugaengeVon(person)).find((z) => z.zweck === 'kurzbefehl');
	return (
		<>
			<div className="kopf"><h1>Zugang</h1><Link href="/">Reisen</Link></div>
			{neu && <p className="karte">Dieses Gerät ist jetzt als <strong>{person}</strong> angemeldet.</p>}
			<h2>Kurzbefehl</h2>
			<div className="karte">
				<p>Der einfache Kurzbefehl braucht keinen Code: <Link href="/kurzbefehl">Anleitung in sieben Schritten</Link>.</p>
				<p className="leise">Nur wer die Reise ohne Safari direkt anlegen lassen will (Schnittstelle <code>/api/reise</code>), braucht einen eigenen Code.{kurz ? ` Es gibt einen vom ${tag(kurz.angelegt)}; ein neuer ersetzt ihn.` : ''}</p>
				<Kurzbefehl />
			</div>
			<h2>Weitere Person einladen</h2>
			<div className="karte">
				<p>Der Link gilt einmal und sieben Tage. Die Person sieht nur ihre eigenen Reisen.</p>
				<Einladen />
			</div>
		</>
	);
}
