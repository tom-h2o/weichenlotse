import Link from 'next/link';
import {headers} from 'next/headers';
import {verlangt, andereAnmeldungen} from '../../lib/zugang.js';
import {zugaengeVon, passkeysVon, hatDeutschlandticket} from '../../lib/speicher.js';
import {kurzbefehlLink} from '../../lib/kurzbefehl.js';
import {istAdmin} from '../../lib/admin.js';
import {tag} from '../../lib/zeit.js';
import {passkeyLoeschenAktion, abmeldenAktion, andereAbmeldenAktion} from '../aktionen.js';
import {Kopf, Leiste, WeiterSymbol} from '../rahmen.js';
import {PasskeyAnlegen} from '../passkey.js';
import {Benachrichtigungen} from '../push.js';
import {DeutschlandticketSchalter} from './dticket.js';
import {Kurzbefehl, Einladen} from './formulare.js';
import {CodeAnleitung} from './codeanleitung.js';

export const dynamic = 'force-dynamic';

// Reihenfolge: erst was unterwegs zählt (Meldungen, Ticket), dann Einrichtung, dann Konto und Verwaltung.
export default async function Zugang({searchParams}) {
	const person = await verlangt();
	const {neu} = await searchParams;
	const [passkeys, zugaenge, dticket, fertigerKurzbefehl, andere] = await Promise.all([
		passkeysVon(person), zugaengeVon(person), hatDeutschlandticket(person), kurzbefehlLink(), andereAnmeldungen(person),
	]);
	const kurz = zugaenge.find((z) => z.zweck === 'kurzbefehl');
	return (
		<>
			<Kopf titel="Einstellungen" gross />
			{neu && <p className="karte">Dieses Gerät ist jetzt als <strong>{person}</strong> angemeldet.</p>}

			<h2>Benachrichtigungen</h2>
			<div className="karte">
				<p>Die App meldet sich, wenn ein Zug ausfällt, ein Anschluss kippt, die Zugbindung fällt oder kurz davor steht, und wenn eine erlaubte Verbindung mindestens 15 Minuten früher ankommt.</p>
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
				<details className="selbst">
					<summary>Ohne Safari, mit eigenem Code</summary>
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
				<p>Angemeldet als <strong>{person}</strong>.</p>
				<p className="leise">{passkeys.length
					? 'Mit dem Passkey meldest du dich auf deinen Geräten per Face ID oder Touch ID wieder an.'
					: 'Lege einen Passkey an. Damit meldest du dich später per Face ID oder Touch ID wieder an, auch auf einem neuen Gerät oder nach gelöschten Safari-Daten.'}</p>
				{passkeys.map((p) => (
					<form key={p.id} action={passkeyLoeschenAktion.bind(null, p.id)} className="zeile eintrag">
						<span className="leise">Passkey vom {tag(p.angelegt)}{p.zuletzt ? `, zuletzt benutzt ${tag(p.zuletzt)}` : ''}</span>
						<button className="zweit klein">Entfernen</button>
					</form>
				))}
				<PasskeyAnlegen vorhanden={passkeys.length > 0} />
				{andere > 0 && (
					<form action={andereAbmeldenAktion} className="trenner">
						<p className="leise">Es gibt {andere === 1 ? 'eine weitere Anmeldung' : `${andere} weitere Anmeldungen`}, etwa auf anderen Geräten. Der Kurzbefehl behält seinen Code.</p>
						<button className="zweit">Andere Geräte abmelden</button>
					</form>
				)}
				<form action={abmeldenAktion} className="trenner"><button className="zweit">Abmelden</button></form>
			</div>

			<h2>Weitere Person einladen</h2>
			<div className="karte">
				<p>Der Link gilt einmal und sieben Tage. Die Person sieht nur ihre eigenen Reisen.</p>
				<Einladen />
			</div>

			{istAdmin(person) && (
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
