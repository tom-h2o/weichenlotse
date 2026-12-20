// Ein Halt eines Zugs im aktuellen Plan: wie sich die erwartete Verspätung dort über die Runden entwickelt hat.
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {verlangt} from '../../../../../../lib/zugang.js';
import {reiseLaden, letzteLagen, haltRunden} from '../../../../../../lib/speicher.js';
import {haltVerlauf} from '../../../../../../lib/halt.js';
import {uhr, minuten} from '../../../../../../lib/zeit.js';
import {Quelle} from '../../../../../teile.js';
import HaltKurve from '../../../../../haltkurve.js';
import Auffrischen from '../../../../../auffrischen.js';
import {Kopf, Leiste} from '../../../../../rahmen.js';

export const dynamic = 'force-dynamic';

const vz = (m) => m == null ? '' : m === 0 ? '±0' : `${m > 0 ? '+' : '−'}${Math.abs(m)}`;
const TENDENZ = {steigt: 'steigt', sinkt: 'sinkt', gleich: 'gleichbleibend'};

// Der Halt vor und nach diesem, über Zuggrenzen hinweg.
function nachbarn(plan, i, j) {
	const halt = (a, b) => plan[a]?.halte?.[b] ? {i: a, j: b, name: plan[a].halte[b].name, zug: plan[a].zug} : null;
	const zurueck = j > 0 ? halt(i, j - 1) : halt(i - 1, (plan[i - 1]?.halte?.length ?? 0) - 1);
	const vor = j < plan[i].halte.length - 1 ? halt(i, j + 1) : halt(i + 1, 0);
	return {zurueck, vor};
}

export default async function Halt({params, searchParams}) {
	const person = await verlangt();
	const {id, i: iText, j: jText} = await params;
	const {alle} = await searchParams;
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	const lage = (await letzteLagen(id, 1))[0]?.lage;
	const i = Number(iText), j = Number(jText);
	const p = lage?.plan?.[i];
	const h = p?.halte?.[j];
	if (!h) redirect(`/reise/${id}`);

	const jetzt = Date.now();
	const v = haltVerlauf(p.tripId ? await haltRunden(id, p.tripId, h.name, h.plan) : [], jetzt);
	const rolle = j === 0 ? (i === 0 ? 'Einstieg' : 'Umstieg, Einstieg') : j === p.halte.length - 1 ? (i === lage.plan.length - 1 ? 'Ausstieg' : 'Umstieg, Ausstieg') : 'Zwischenhalt';
	const versp = h.ausfall ? null : minuten(h.zeit, h.plan);
	const vorbei = !h.ausfall && new Date(h.zeit).getTime() <= jetzt;
	const {zurueck, vor} = nachbarn(lage.plan, i, j);
	const zeilen = alle ? v.zeilen : v.zeilen.filter((z) => z.wechsel);
	const link = (n) => `/reise/${id}/halt/${n.i}/${n.j}`;

	return (
		<>
			<Auffrischen />
			<Kopf titel={`${h.name} · ${p.zug}`} zurueck={{href: `/reise/${id}`, label: 'Zurück zur Reise'}} />
			<p className="leise">{rolle}{p.richtung ? ` · Richtung ${p.richtung}` : ''}</p>

			<div className={`karte halt-stand${h.ausfall ? ' entfaellt' : ''}`}>
				{h.ausfall
					? <div className="gross spaet">Halt entfällt</div>
					: <div className="haltzeile">
						<span className="gross">{uhr(h.zeit)}</span>
						{versp != null && <span className={`versatz ${versp > 0 ? 'spaet' : versp < 0 ? 'frueh' : 'puenktlich'}`}>{versp === 0 ? 'pünktlich' : `${vz(versp)} min`}</span>}
						<Quelle q={h.quelle} />
					</div>}
				<div className="leise">
					Plan {uhr(h.plan)}{h.ausfall ? ' · laut Bahn kein Halt' : vorbei ? ` · ${j === 0 ? 'abgefahren' : j === p.halte.length - 1 ? 'angekommen' : 'Zug ist durch'}` : ''}{h.gleis ? ` · Gleis ${h.gleis}` : ''}
				</div>
				{v.jetzt && v.vorher && (
					<div className="halt-vergleich">
						{v.vorbei
							? <>um {uhr(v.vorher.zeit)} erwartet {vz(v.vorher.wert)}, tatsächlich {vz(v.jetzt.wert)}</>
							: <>vor {v.vorher.vorMin} min {vz(v.vorher.wert)}, jetzt {vz(v.jetzt.wert)} · {TENDENZ[v.tendenz]}</>}
					</div>
				)}
			</div>

			<h2>Verlauf der Prognose</h2>
			<div className="karte">
				{v.punkte.length >= 2
					? <HaltKurve punkte={v.punkte} vorbei={v.vorbei} />
					: <span className="leise">{v.punkte.length ? 'Erst eine Prognose. Die Kurve entsteht mit den nächsten Runden.' : 'Noch keine Echtzeit für diesen Halt, nur der Fahrplan.'}</span>}
			</div>

			<h2>Abfragen</h2>
			<div className="karte">
				{!v.runden && <span className="leise">Noch keine Runde mit diesem Zug.</span>}
				{v.runden > 0 && (
					<>
						<table className="abfragen">
							<thead><tr><th>Runde</th><th>erwartet</th><th>Quelle</th></tr></thead>
							<tbody>
								{zeilen.map((z, k) => (
									<tr key={k} className={z.quelle === 'fahrplan' ? 'fahrplan' : ''}>
										<td>{uhr(z.zeit)}</td>
										<td>{z.ausfall ? 'entfällt' : <>{uhr(z.erwartet)} <span className="leise">{vz(z.wert)}</span></>}</td>
										<td><Quelle q={z.quelle} /></td>
									</tr>
								))}
							</tbody>
						</table>
						<p className="leise">
							{v.runden} {v.runden === 1 ? 'Runde' : 'Runden'}, {v.aenderungen} {v.aenderungen === 1 ? 'Änderung' : 'Änderungen'}
							{v.vorbei ? ', bis der Zug durch war' : ''}
							{v.zeilen.length > v.aenderungen && <> · {alle
								? <Link href={`/reise/${id}/halt/${i}/${j}`} replace scroll={false}>nur Änderungen</Link>
								: <Link href={`/reise/${id}/halt/${i}/${j}?alle=1`} replace scroll={false}>alle zeigen</Link>}</>}
						</p>
						<p className="leise">Je Runde steht nur die beste Angabe: DB vor Transitous vor geschätzt vor Fahrplan.</p>
					</>
				)}
			</div>

			<nav className="halt-nachbarn" aria-label="Andere Halte">
				{zurueck ? <Link href={link(zurueck)} replace>← {zurueck.name}{zurueck.zug !== p.zug ? ` (${zurueck.zug})` : ''}</Link> : <span />}
				{vor ? <Link href={link(vor)} replace>{vor.name}{vor.zug !== p.zug ? ` (${vor.zug})` : ''} →</Link> : <span />}
			</nav>
			<Leiste aktiv="reisen" />
		</>
	);
}
