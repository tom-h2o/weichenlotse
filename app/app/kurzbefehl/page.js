import {headers} from 'next/headers';
import {verlangt} from '../../lib/zugang.js';
import {kurzbefehlLink} from '../../lib/kurzbefehl.js';
import {Anleitung} from './anleitung.js';
import {Kopf, Leiste, PlusSymbol} from '../rahmen.js';

export const dynamic = 'force-dynamic';

export default async function Kurzbefehl() {
	await verlangt();
	const adresse = `https://${(await headers()).get('host')}/neu?text=`;
	const link = await kurzbefehlLink();
	return (
		<>
			<Kopf titel="Kurzbefehl einrichten" zurueck={{href: '/zugang', label: 'Zurück zu den Einstellungen'}} />
			{link ? (
				<>
					<div className="karte">
						<p><strong>Fertig gebaut, nur noch hinzufügen.</strong> Danach landet eine Verbindung aus dem DB Navigator mit zwei Fingertipps hier.</p>
						<p><a className="knopf" href={link}><PlusSymbol />Kurzbefehl hinzufügen</a></p>
						<ol className="kb-liste">
							<li>Die App <strong>Kurzbefehle</strong> öffnet sich. Unten auf <strong>Kurzbefehl hinzufügen</strong> tippen.</li>
							<li>Im <strong>DB Navigator</strong> eine Verbindung öffnen, <strong>Teilen</strong> tippen und <strong>Weichenlotse</strong> wählen.</li>
						</ol>
						<p className="leise">Der Kurzbefehl öffnet Safari. Safari braucht eine eigene Anmeldung, auch wenn du in der App vom Home-Bildschirm schon angemeldet bist.</p>
					</div>
					<h2>Oder selbst bauen</h2>
					<details>
						<summary className="zeile-auf"><span>Anleitung in sieben Schritten zeigen</span></summary>
						<Anleitung adresse={adresse} />
					</details>
				</>
			) : (
				<>
					<p className="leise">Einmal einrichten, dauert etwa drei Minuten. Danach landet eine Verbindung aus dem DB Navigator mit zwei Fingertipps hier.</p>
					<Anleitung adresse={adresse} />
				</>
			)}
			<Leiste aktiv="einstellungen" />
		</>
	);
}
