// Nur für Admins: Kurzbefehl-Link, Personen, Reisen und Verbrauch auf einen Blick.
import Link from 'next/link';
import {verlangtAdmin} from '../../lib/zugang.js';
import {istAdmin} from '../../lib/admin.js';
import {personenUebersicht, alleReisen, liveReisen, abrufeJeTag, offeneEinladungen, suchenHeute, TAGESBUDGET, claudeGelesen} from '../../lib/speicher.js';
import {kurzbefehlLink} from '../../lib/kurzbefehl.js';
import {uhr, tag} from '../../lib/zeit.js';
import {einladungLoeschenAktion} from '../aktionen.js';
import {Kopf, Leiste, WeiterSymbol} from '../rahmen.js';
import Auffrischen from '../auffrischen.js';
import {versatz} from '../../lib/deutung.js';
import {LinkFormular} from './formulare.js';

export const dynamic = 'force-dynamic';

const STATUS = {entwurf: 'Ticket fehlt', bereit: 'beobachtet', beendet: 'beendet'};
const mal = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
// Offen, wenn die Seite in den letzten zwei Minuten geladen wurde: Offene Seiten laden sich jede Minute neu.
const offen = (p) => Boolean(p?.zuletzt) && Date.now() - new Date(p.zuletzt) < 2 * 60_000;
const zahl = (n) => n.toLocaleString('de-DE');
const wann = (z) => z ? `${tag(z)}, ${uhr(z)}` : 'nie';

export default async function Admin() {
	await verlangtAdmin();
	const [personen, reisen, einladungen, suchen, claude, link, live, abrufe] = await Promise.all([
		personenUebersicht(), alleReisen(), offeneEinladungen(), suchenHeute(), claudeGelesen(), kurzbefehlLink(), liveReisen(), abrufeJeTag(),
	]);
	return (
		<>
			<Kopf titel="Admin" zurueck={{href: '/zugang', label: 'Zurück zu den Einstellungen'}} />
			<nav className="liste" aria-label="Status">
				<Link href="/status"><span><strong>Status prüfen</strong><span className="leise">Datenbank, Quellen, Zeitgeber, Push</span></span><WeiterSymbol /></Link>
			</nav>

			<Auffrischen />
			<h2>Gerade unterwegs</h2>
			<div className="karte">
				{!live.length && <p className="leise">Gerade wird keine Reise beobachtet.</p>}
				{live.map((r) => (
					<div className="eintrag" key={r.id}>
						<div className="zeile"><strong>{r.person}{offen(personen.find((p) => p.person === r.person)) && <span className="plakette">App offen</span>}</strong><span className="leise">{r.letzte ? `Stand ${uhr(r.letzte)}` : 'noch keine Runde'}</span></div>
						<div>{r.start} → {r.ziel}</div>
						<div className="leise">
							{r.angekommen ? `mit ${r.zug} angekommen` : r.unterwegs ? `in ${r.zug}` : `${r.zug ?? 'Abfahrt'}${r.ausfall ? ' fällt aus' : ' noch nicht abgefahren'}`}
							{r.unterwegs && r.zugVersp != null && `, ${versatz(r.zugVersp)} min`}
							{r.erwartet && ` · an ${uhr(r.erwartet)}${r.abweichungMin == null ? '' : ` (${versatz(r.abweichungMin)})`}`}
						</div>
					</div>
				))}
			</div>

			<div className="kacheln">
				<div className="karte"><span className="gross">{suchen}</span><span className="leise"> von {TAGESBUDGET} Suchen heute</span></div>
				<div className="karte"><span className="gross">{reisen.length}</span><span className="leise"> Reisen</span></div>
				<div className="karte"><span className="gross">{claude}</span><span className="leise"> von Claude gelesen</span></div>
			</div>

			<h2>Abrufe je Tag</h2>
			<div className="karte">
				<table>
					<thead><tr><th>Tag</th><th>Suchen</th><th>Zugläufe</th><th>DB-Tafeln</th></tr></thead>
					<tbody>
						{abrufe.map((a) => <tr key={a.tag}><td>{tag(`${a.tag}T12:00:00Z`)}</td><td>{zahl(a.suchen)}</td><td>{zahl(a.laeufe)}</td><td>{zahl(a.tafeln)}</td></tr>)}
					</tbody>
				</table>
				<p className="leise">Suchen und Zugläufe gehen an Transitous, nur Suchen zählen zum Tageskontingent von {TAGESBUDGET}. Zugläufe und DB-Tafeln werden seit dem 22.12.2026 gezählt.</p>
			</div>

			<h2>Kurzbefehl für alle</h2>
			<div className="karte">
				<p>{link ? 'Alle sehen unter Einstellungen den Knopf „Kurzbefehl hinzufügen“.' : 'Noch kein Link: Alle sehen nur die Anleitung zum Selbstbauen.'}</p>
				<LinkFormular link={link} />
			</div>

			<h2>Personen</h2>
			<div className="karte">
				{!personen.length && <p className="leise">Noch niemand.</p>}
				{personen.map((p) => (
					<div className="eintrag" key={p.person}>
						<div className="zeile"><strong>{p.person}{istAdmin(p.person) && <span className="plakette">Admin</span>}</strong><span className="leise">{wann(p.zuletzt)}</span></div>
						<div className="leise">{mal(p.reisen, 'Reise', 'Reisen')} · {mal(p.passkeys, 'Passkey', 'Passkeys')} · {mal(p.geraete, 'Gerät', 'Geräte')} mit Push</div>
					</div>
				))}
			</div>

			{einladungen.length > 0 && <h2>Offene Einladungen</h2>}
			{einladungen.length > 0 && (
				<div className="karte">
					{einladungen.map((e) => (
						<form className="eintrag zeile" key={e.person} action={einladungLoeschenAktion.bind(null, e.person)}>
							<span><strong>{e.person}</strong><span className="leise"> von {e.von}, gilt bis {tag(e.gueltigBis)}</span></span>
							<button className="zweit klein">Löschen</button>
						</form>
					))}
				</div>
			)}

			<h2>Reisen aller Personen</h2>
			<div className="karte">
				{!reisen.length && <p className="leise">Noch keine Reise.</p>}
				{reisen.map((r) => (
					<div className="eintrag" key={r.id}>
						<div className="zeile"><strong>{r.start} → {r.ziel}</strong><span className="plakette">{STATUS[r.status] ?? r.status}</span></div>
						<div className="leise">
							{r.person} · {tag(r.abfahrt)} {uhr(r.abfahrt)} · {mal(r.runden, 'Runde', 'Runden')}
							{r.luecken > 0 && <> · <span className="spaet">{mal(r.luecken, 'Lücke', 'Lücken')} im Takt</span></>}
							{r.letzte && ` · zuletzt ${uhr(r.letzte)}`}
							{r.gelesenVon === 'claude' && ' · von Claude gelesen'}
						</div>
					</div>
				))}
			</div>
			<Leiste aktiv="einstellungen" />
		</>
	);
}
