import Link from 'next/link';
import {verlangt} from '../lib/zugang.js';
import {reisenVon, passkeysVon} from '../lib/speicher.js';
import {fuerDichBeendet} from '../lib/gebucht.js';
import {uhr, tag} from '../lib/zeit.js';
import {Logo} from './logo.js';
import {Wartet} from './wartet.js';
import Ziehen from './ziehen.js';
import {Kopf, Leiste, SchluesselSymbol, WeiterSymbol, PlusSymbol} from './rahmen.js';

export const dynamic = 'force-dynamic';

const VORLAUF_MS = 2 * 3600_000;

function Status({r, jetzt}) {
	if (r.status === 'entwurf') return <span className="plakette offen">Ticket zuordnen</span>;
	if (fuerDichBeendet(r)) return <span className="plakette">Reise beendet</span>;
	const beginn = new Date(r.abfahrt).getTime() - VORLAUF_MS;
	if (beginn > jetzt) return <span className="plakette">Beobachtung ab {uhr(new Date(beginn))}</span>;
	return <span className="plakette live">live</span>;
}

export default async function Start() {
	const person = await verlangt();
	const reisen = await reisenVon(person);
	const ohnePasskey = (await passkeysVon(person)).length === 0;
	const jetzt = Date.now();
	const offen = reisen.filter((r) => !fuerDichBeendet(r)).sort((a, b) => new Date(a.abfahrt) - new Date(b.abfahrt));
	const vorbei = reisen.filter(fuerDichBeendet);
	const karte = (r) => (
		<Link key={r.id} className="karte reise-karte" href={r.status === 'entwurf' ? `/reise/${r.id}/ticket` : fuerDichBeendet(r) ? `/reise/${r.id}/rueckblick` : `/reise/${r.id}`}>
			<div className="oben"><span className="route">{r.start} → {r.ziel}</span><Status r={r} jetzt={jetzt} /></div>
			<div className="wann">{tag(r.abfahrt)} · {uhr(r.abfahrt)} – {uhr(r.ankunft)}</div>
			<div className="leise">{r.abschnitte.map((a) => a.zug).join(', ')}</div>
			<Wartet />
		</Link>
	);
	return (
		<>
			<Ziehen />
			<Kopf titel={<><Logo />Weichenlotse</>} gross />
			{ohnePasskey && (
				<Link className="hinweis" href="/zugang#konto">
					<SchluesselSymbol />
					<span><strong>Passkey anlegen</strong><span className="leise">Später per Face ID wieder anmelden</span></span>
					<WeiterSymbol />
				</Link>
			)}
			{!reisen.length && (
				<div className="karte leer">
					<strong>Noch keine Reise</strong>
					<p className="leise">Teile im DB Navigator eine Verbindung und füge den Text hier ein.</p>
					<Link className="knopf" href="/neu"><PlusSymbol />Erste Reise anlegen</Link>
				</div>
			)}
			{offen.length > 0 && <h2>Reisen</h2>}
			{offen.map(karte)}
			{vorbei.length > 0 && <h2>Rückblick</h2>}
			{vorbei.map(karte)}
			<Leiste aktiv="reisen" />
		</>
	);
}
