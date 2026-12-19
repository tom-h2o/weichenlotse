// Rückblick: was die App wann angezeigt hat, was gewählt wurde, wann man ankam
// und wann man mit den anderen Optionen angekommen wäre.
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, verlauf, protokollVon, halteVerlauf} from '../../../../lib/speicher.js';
import {verspaetungsKurve} from '../../../../lib/kurve.js';
import Kurve from '../../../kurve.js';
import {uhr, tag, minuten} from '../../../../lib/zeit.js';
import {Ampel, spaeterText} from '../../../teile.js';
import {loeschenAktion} from '../../../aktionen.js';
import {Kopf, Leiste} from '../../../rahmen.js';

export const dynamic = 'force-dynamic';

const TICKET = {gilt: 'gilt', pruefen: 'laut Bahn wohl aufgehoben, zu prüfen', eigene: 'eigene Rechnung: aufgehoben', aufgehoben: 'aufgehoben', flex: 'Flexpreis'};
const ART = {
	'ticket-zugeordnet': () => 'Ticket zugeordnet',
	ticket: (d) => `Zugbindung: ${TICKET[d.zu] ?? d.zu}${d.grund ? ` (${d.grund})` : ''}`,
	handschalter: (d) => d.an ? 'Von Hand eingetragen: laut Bahn aufgehoben' : 'Handschalter zurückgenommen',
	'zurück': (d) => `Zurück zur gebuchten Verbindung${d?.zuege?.length ? `: ${d.zuege.join(', ')}` : ''}`,
	'gewählt': (d) => `Genommen: Umstieg in ${d.ausstieg} in ${d.zuege.join(', ')}, Ankunft ${uhr(d.ankunft)} laut Anzeige`,
	verpasst: (d) => `Anschluss verpasst in ${d.bahnhof}`,
	angekommen: (d) => `Angekommen um ${uhr(d.ankunft)}`,
	angehaengt: (d) => `${d?.seite === 'davor' ? 'Davor' : 'Danach'} angehängt${d?.zuege?.length ? `: ${d.zuege.join(', ')}` : ''}`,
	gemeldet: () => 'Push-Meldung verschickt',
};

export default async function Rueckblick({params}) {
	const person = await verlangt();
	const {id} = await params;
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	const [lagen, protokoll, zuege] = await Promise.all([verlauf(id), protokollVon(id), halteVerlauf(id)]);
	const kurve = verspaetungsKurve({lagen, protokoll, zuege, abschnitte: reise.abschnitte, ziel: reise.ziel});

	// Nur die Zeilen, in denen sich die Anzeige geändert hat.
	const wechsel = lagen.filter((l, i) => {
		const v = lagen[i - 1];
		return !v || uhr(v.ankunft?.erwartet) !== uhr(l.ankunft?.erwartet) || v.ankunft?.ampel !== l.ankunft?.ampel || v.ticket?.zustand !== l.ticket?.zustand || v.zugVersp !== l.zugVersp;
	});
	const ankunft = reise.zustand.ankunft ?? null;
	const verfolgt = reise.zustand.verfolgt ?? [];
	return (
		<>
			<Kopf titel={`${reise.start} → ${reise.ziel}`} zurueck={{href: '/', label: 'Zurück zu den Reisen'}} />
			<p className="leise">{tag(reise.abfahrt)}, geplant {uhr(reise.abfahrt)} bis {uhr(reise.ankunft)}{reise.status !== 'beendet' && <> · <Link href={`/reise/${id}`}>zur laufenden Reise</Link></>}</p>

			<div className="karte">
				{ankunft
					? <><div className="gross">Angekommen um {uhr(ankunft)}</div><div>{spaeterText(minuten(ankunft, reise.ankunft))}</div></>
					: <div>Die Reise läuft noch, eine Ankunft steht noch nicht fest.</div>}
			</div>

			<h2>Verspätung im Verlauf</h2>
			<div className="karte">
				{kurve.leer
					? <span className="leise">Noch keine Werte. Die Kurve entsteht, sobald die App die Reise beobachtet.</span>
					: <>
						<Kurve kurve={kurve} />
						{kurve.halte.length > 0 && (
							<details className="kurve-tabelle">
								<summary>Halte als Tabelle</summary>
								<table>
									<thead><tr><th>Zeit</th><th>Halt</th><th>Verspätung</th></tr></thead>
									<tbody>
										{kurve.halte.map((h, i) => (
											<tr key={i}><td>{uhr(h.zeit)}</td><td>{h.name}<br /><span className="leise">{h.zug}{h.geschaetzt ? ', geschätzt' : h.quelle === 'db' ? ', laut DB' : ''}</span></td>
												<td>{h.wert > 0 ? '+' : ''}{h.wert} min</td></tr>
										))}
									</tbody>
								</table>
							</details>
						)}
					</>}
			</div>

			<h2>Andere Optionen</h2>
			{!verfolgt.length && <p className="karte leise">Keine Alternative weiterverfolgt. Das geschieht, sobald unterwegs „Die nehme ich“ gewählt wird.</p>}
			{verfolgt.length > 0 && (
				<div className="karte">
					<table>
						<thead><tr><th>Option</th><th>bei der Wahl</th><th>tatsächlich</th></tr></thead>
						<tbody>
							{verfolgt.map((e, i) => (
								<tr key={i}>
									<td>{e.name}<br /><span className="leise">{e.zuege.join(', ')}</span></td>
									<td>{uhr(e.beiWahl)}</td>
									<td>{e.ausfall ? 'ausgefallen' : uhr(e.ankunft)}{!e.angekommen && !e.ausfall && <span className="leise"> (noch unterwegs)</span>}
										{ankunft && e.angekommen && !e.ausfall && <><br /><span className="leise">{minuten(e.ankunft, ankunft) === 0 ? 'gleich' : minuten(e.ankunft, ankunft) > 0 ? `${minuten(e.ankunft, ankunft)} min später als genommen` : `${-minuten(e.ankunft, ankunft)} min früher als genommen`}</span></>}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}

			<h2>Entscheidungen und Wechsel</h2>
			<div className="karte">
				{!protokoll.length && <span className="leise">Nichts vermerkt.</span>}
				{protokoll.length > 0 && (
					<table><tbody>
						{protokoll.map((p, i) => <tr key={i}><td>{uhr(p.zeit)}</td><td>{ART[p.art]?.(p.daten ?? {}) ?? p.art}</td></tr>)}
					</tbody></table>
				)}
			</div>

			<h2>Was die App angezeigt hat</h2>
			<div className="karte">
				{!wechsel.length && <span className="leise">Noch keine Runde gerechnet.</span>}
				{wechsel.length > 0 && (
					<table>
						<thead><tr><th>Uhrzeit</th><th>Ankunft</th><th>Zug</th><th>Ampel</th><th>Zugbindung</th></tr></thead>
						<tbody>
							{wechsel.map((l, i) => (
								<tr key={i}>
									<td>{uhr(l.zeit)}</td>
									<td>{l.ankunft?.erwartet ? <>{uhr(l.ankunft.erwartet)} <span className="leise">({l.ankunft.abweichungMin >= 0 ? '+' : ''}{l.ankunft.abweichungMin})</span></> : 'offen'}</td>
									<td>{l.zugVersp != null ? <>{l.zugVersp >= 0 ? '+' : ''}{l.zugVersp}<br /><span className="leise">{l.zug}</span></> : ''}</td>
									<td><Ampel farbe={l.ankunft?.ampel ?? 'unbekannt'} /></td>
									<td>{TICKET[l.ticket?.zustand] ?? ''}</td>
								</tr>
							))}
						</tbody>
					</table>
				)}
				<p className="leise">{lagen.length} Runden gerechnet, gezeigt sind nur die Wechsel.</p>
			</div>
			<form action={loeschenAktion.bind(null, id)}><button className="zweit klein">Reise löschen</button></form>
			<Leiste aktiv="reisen" />
		</>
	);
}
