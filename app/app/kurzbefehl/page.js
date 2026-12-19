import Link from 'next/link';
import {headers} from 'next/headers';
import {verlangt} from '../../lib/zugang.js';
import {Anleitung} from './anleitung.js';

export const dynamic = 'force-dynamic';

export default async function Kurzbefehl() {
	await verlangt();
	const adresse = `https://${(await headers()).get('host')}/neu?text=`;
	return (
		<>
			<div className="kopf"><h1>Kurzbefehl einrichten</h1><Link href="/">Reisen</Link></div>
			<p className="leise">Einmal einrichten, dauert etwa drei Minuten. Danach landet eine Verbindung aus dem DB Navigator mit zwei Fingertipps hier.</p>
			<Anleitung adresse={adresse} />
		</>
	);
}
