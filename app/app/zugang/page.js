import Link from 'next/link';
import {headers} from 'next/headers';
import {verlangt} from '../../lib/zugang.js';
import {zugaengeVon, passkeysVon, hatDeutschlandticket} from '../../lib/speicher.js';
import {DeutschlandticketSchalter} from './dticket.js';
import {PasskeyAnlegen} from '../passkey.js';
import {Benachrichtigungen} from '../push.js';
import {passkeyLoeschenAktion, abmeldenAktion} from '../aktionen.js';
import {Kopf, Leiste} from '../rahmen.js';
import {tag} from '../../lib/zeit.js';
import {Kurzbefehl, Einladen} from './formulare.js';
import {CodeAnleitung} from './codeanleitung.js';
import {kurzbefehlLink} from '../../lib/kurzbefehl.js';
import {istAdmin} from '../../lib/admin.js';
import {WeiterSymbol} from '../rahmen.js';

export const dynamic = 'force-dynamic';

export default async function Zugang({searchParams}) {
	const person = await verlangt();
	const {neu} = await searchParams;
	const passkeys = await passkeysVon(person);
	const kurz = (await zugaengeVon(person)).find((z) => z.zweck === 'kurzbefehl');
	return (
		<>
			<Kopf titel="Einstellungen" gross />
			{neu && <p className="karte">Dieses Gerät ist jetzt als <strong>{person}</strong> angemeldet.</p>}
			<h2>Passkey</h2>
			<div className="karte">
				<p>{passkeys.length
					? 'Mit dem Passkey meldest du dich auf deinen Geräten per Face ID oder Touch ID wieder an.'
					: 'Lege jetzt einen Passkey an. Damit meldest du dich später per Face ID oder Touch ID wieder an, auch auf einem neuen Gerät oder nach gelöschten Safari-Daten.'}</p>
				{passkeys.map((p) => (
					<form key={p.id} action={passkeyLoeschenAktion.bind(null, p.id)} className="zeile" style={{margin: '.4rem 0'}}>
						<span className="leise">Passkey vom {tag(p.angelegt)}{p.zuletzt ? `, zuletzt benutzt ${tag(p.zuletzt)}` : ''}</span>
						<button className="zweit klein">Entfernen</button>
					</form>
				))}
				<PasskeyAnlegen vorhanden={passkeys.length > 0} />
			</div>
			<h2>Benachrichtigungen</h2>
			<div className="karte">
				<p>Die App meldet sich in vier Fällen: Zug fällt aus, Anschluss kippt, Zugbindung fällt oder steht kurz davor, und wenn eine erlaubte Verbindung mindestens 15 Minuten früher ankommt.</p>
				<Benachrichtigungen />
			</div>
			<h2>Deutschland-Ticket</h2>
			<div className="karte">
				<DeutschlandticketSchalter an={await hatDeutschlandticket(person)} />
			</div>
			<h2>Kurzbefehl</h2>
			<div className="karte">
				<p>Der einfache Kurzbefehl braucht keinen Code: <Link href="/kurzbefehl">{await kurzbefehlLink() ? 'fertig hinzufügen oder selbst bauen' : 'Anleitung in sieben Schritten'}</Link>.</p>
				<p className="leise">Nur wer die Reise ohne Safari direkt anlegen lassen will (Schnittstelle <code>/api/reise</code>), braucht einen eigenen Code.{kurz ? ` Es gibt einen vom ${tag(kurz.angelegt)}; ein neuer ersetzt ihn.` : ''}</p>
				<Kurzbefehl />
				<CodeAnleitung adresse={`https://${(await headers()).get('host')}/api/reise`} />
			</div>
			<h2>Weitere Person einladen</h2>
			<div className="karte">
				<p>Der Link gilt einmal und sieben Tage. Die Person sieht nur ihre eigenen Reisen.</p>
				<Einladen />
			</div>
			{istAdmin(person) && (
				<>
					<h2>Verwaltung</h2>
					<Link className="hinweis" href="/admin"><span><strong>Admin</strong><span className="leise">Kurzbefehl-Link, Personen, alle Reisen</span></span><WeiterSymbol /></Link>
					<Link className="hinweis" href="/status"><span><strong>Status</strong><span className="leise">Quellen, Zeitgeber und Push live prüfen</span></span><WeiterSymbol /></Link>
				</>
			)}
			<h2>Angemeldet als {person}</h2>
			<form action={abmeldenAktion}><button className="zweit">Abmelden</button></form>
			<Leiste aktiv="einstellungen" />
		</>
	);
}
