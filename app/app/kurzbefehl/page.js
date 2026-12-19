import {headers} from 'next/headers';
import {verlangt} from '../../lib/zugang.js';
import {Anleitung} from './anleitung.js';
import {Kopf, Leiste} from '../rahmen.js';

export const dynamic = 'force-dynamic';

export default async function Kurzbefehl() {
	await verlangt();
	const adresse = `https://${(await headers()).get('host')}/neu?text=`;
	return (
		<>
			<Kopf titel="Kurzbefehl einrichten" zurueck={{href: '/zugang', label: 'Zurück zu den Einstellungen'}} />
			<p className="leise">Einmal einrichten, dauert etwa drei Minuten. Danach landet eine Verbindung aus dem DB Navigator mit zwei Fingertipps hier.</p>
			<Anleitung adresse={adresse} />
			<Leiste aktiv="einstellungen" />
		</>
	);
}
