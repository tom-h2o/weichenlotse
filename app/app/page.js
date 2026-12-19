import Link from 'next/link';
import {verlangt} from '../lib/zugang.js';
import {reisenVon, passkeysVon} from '../lib/speicher.js';
import {uhr, tag} from '../lib/zeit.js';
import {abmeldenAktion} from './aktionen.js';
import {Logo} from './logo.js';

export const dynamic = 'force-dynamic';

const STATUS = {entwurf: 'Ticket noch zuordnen', bereit: 'wird beobachtet', beendet: 'beendet'};

export default async function Start() {
	const person = await verlangt();
	const reisen = await reisenVon(person);
	const ohnePasskey = (await passkeysVon(person)).length === 0;
	const jetzt = Date.now();
	const offen = reisen.filter((r) => r.status !== 'beendet').sort((a, b) => new Date(a.abfahrt) - new Date(b.abfahrt));
	const vorbei = reisen.filter((r) => r.status === 'beendet');
	const karte = (r) => (
		<Link key={r.id} className="karte" href={r.status === 'entwurf' ? `/reise/${r.id}/ticket` : r.status === 'beendet' ? `/reise/${r.id}/rueckblick` : `/reise/${r.id}`}>
			<div className="zeile"><strong>{r.start} → {r.ziel}</strong><span className="leise">{tag(r.abfahrt)}</span></div>
			<div className="zeile leise">
				<span>{uhr(r.abfahrt)} bis {uhr(r.ankunft)} · {r.abschnitte.map((a) => a.zug).join(', ')}</span>
				<span>{r.status === 'bereit' && new Date(r.abfahrt) - jetzt > 2 * 3600_000 ? 'Beobachtung ab 2 Stunden vorher' : STATUS[r.status]}</span>
			</div>
		</Link>
	);
	return (
		<>
			<div className="kopf"><h1><Logo />Weichenlotse</h1><Link href="/neu">Neue Reise</Link></div>
			{ohnePasskey && <Link className="karte" href="/zugang"><strong>Passkey anlegen</strong><div className="leise">Damit du dich später per Face ID wieder anmelden kannst.</div></Link>}
			{!reisen.length && <p className="karte">Noch keine Reise. Teile im DB Navigator eine Verbindung und füge den Text unter „Neue Reise“ ein.</p>}
			{offen.length > 0 && <h2>Reisen</h2>}
			{offen.map(karte)}
			{vorbei.length > 0 && <h2>Rückblick</h2>}
			{vorbei.map(karte)}
			<p style={{marginTop: '2rem'}}><Link href="/kurzbefehl">Kurzbefehl einrichten</Link> · <Link href="/zugang">Zugang</Link></p>
			<form action={abmeldenAktion}><button className="zweit klein">Abmelden ({person})</button></form>
		</>
	);
}
