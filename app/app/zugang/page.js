import Link from 'next/link';
import {headers} from 'next/headers';
import {nutzer} from '../../lib/zugang.js';
import {zugaengeVon, hatDeutschlandticket} from '../../lib/speicher.js';
import {kurzbefehlLink} from '../../lib/kurzbefehl.js';
import {tag} from '../../lib/zeit.js';
import {Kopf, Leiste, WeiterSymbol} from '../rahmen.js';
import {Benachrichtigungen} from '../push.js';
import {DeutschlandticketSchalter} from './dticket.js';
import {Kurzbefehl} from './formulare.js';
import {Abmelden} from './abmelden.js';
import {CodeAnleitung} from './codeanleitung.js';

export const dynamic = 'force-dynamic';

// Reihenfolge: erst was unterwegs zählt (Meldungen, Ticket), dann Einrichtung, dann Konto und Verwaltung.
export default async function Zugang() {
	const {id: person, name, role} = await nutzer();
	const [zugaenge, dticket, fertigerKurzbefehl] = await Promise.all([
		zugaengeVon(person), hatDeutschlandticket(person), kurzbefehlLink(),
	]);
	const kurz = zugaenge.find((z) => z.zweck === 'kurzbefehl');
	return (
		<>
			<Kopf titel="Einstellungen" gross />

			<h2>Benachrichtigungen</h2>
			<div className="karte">
				<p>Die App meldet sich, wenn ein Zug ausfällt, ein Anschluss kippt, die Zugbindung fällt oder kurz davor steht, und wenn eine erlaubte Verbindung mindestens 15 Minuten früher ankommt. Am Abend vorher meldet sie sich nur, wenn schon ein Problem bekannt ist.</p>
				<Benachrichtigungen />
			</div>

			<h2>Deutschland-Ticket</h2>
			<div className="karte">
				<DeutschlandticketSchalter an={dticket} />
			</div>

			<h2>Kurzbefehl</h2>
			<div className="karte">
				<p>Legt eine Verbindung aus dem DB Navigator mit zwei Fingertipps hier an. Braucht keinen Code.</p>
				<p><Link className="knopf zweit" href="/kurzbefehl">{fertigerKurzbefehl ? 'Kurzbefehl hinzufügen' : 'Kurzbefehl einrichten'}</Link></p>
				<details>
					<summary className="zeile-auf"><span>Ohne Safari, mit eigenem Code</span></summary>
					<p className="leise">Nur nötig, wenn der Kurzbefehl die Reise direkt über die Schnittstelle <code>/api/reise</code> anlegen soll.{kurz ? ` Es gibt einen Code vom ${tag(kurz.angelegt)}; ein neuer ersetzt ihn.` : ''}</p>
					<Kurzbefehl />
					<CodeAnleitung adresse={`https://${(await headers()).get('host')}/api/reise`} />
				</details>
			</div>

			<h2 id="hilfe">Hilfe</h2>
			<nav className="liste" aria-labelledby="hilfe">
				<Link href={`/so-gehts?zurueck=${encodeURIComponent('/zugang')}`}><span><strong>So funktioniert’s</strong></span><WeiterSymbol /></Link>
			</nav>

			<h2 id="konto">Konto</h2>
			<div className="karte">
				<p>Angemeldet als <strong>{name}</strong>.</p>
				<p className="leise">Konto und Passkeys gelten für alle 040labs-Apps. Du verwaltest sie in der <a href="https://login.040labs.de">Pforte</a>.</p>
				<Abmelden />
			</div>

			{role === 'admin' && (
				<>
					<h2>Verwaltung</h2>
					<nav className="liste" aria-label="Verwaltung">
						<Link href="/admin"><span><strong>Admin</strong><span className="leise">Kurzbefehl-Link, Personen, alle Reisen</span></span><WeiterSymbol /></Link>
						<Link href="/status"><span><strong>Status</strong><span className="leise">Quellen, Zeitgeber und Push live prüfen</span></span><WeiterSymbol /></Link>
					</nav>
				</>
			)}
			<Leiste aktiv="einstellungen" />
		</>
	);
}
