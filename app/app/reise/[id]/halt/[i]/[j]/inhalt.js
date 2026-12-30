// Der Inhalt eines Halts, gemeinsam für die volle Seite und das Blatt über der Reise.
import {cache} from 'react';
import Link from 'next/link';
import {verlangt} from '../../../../../../lib/zugang.js';
import {reiseLaden, letzteLagen, haltRunden} from '../../../../../../lib/speicher.js';
import {istStadt, woerter} from '../../../../../../lib/verkehr.js';
import {haltVerlauf} from '../../../../../../lib/halt.js';
import {uhr, minuten} from '../../../../../../lib/zeit.js';
import {HALT_FEHLT_TITEL, HALT_FEHLT_TEXT} from '../../../../../../lib/deutung.js';
import {Quelle, Versatz} from '../../../../../teile.js';
import HaltKurve from '../../../../../haltkurve.js';
import {ZurueckSymbol, WeiterSymbol} from '../../../../../rahmen.js';

// Überschrift des Blatts, auf die das <dialog> mit aria-labelledby zeigt.
export const BLATT_TITEL = 'blatt-titel';

const vz = (m) => m == null ? '' : m === 0 ? '±0' : `${m > 0 ? '+' : '−'}${Math.abs(m)}`;
const TENDENZ = {steigt: 'steigt', sinkt: 'sinkt', gleich: 'gleichbleibend'};

// Der Halt vor und nach diesem, über Zuggrenzen hinweg.
function nachbarn(plan, i, j) {
	const halt = (a, b) => plan[a]?.halte?.[b] ? {i: a, j: b, name: plan[a].halte[b].name, zug: plan[a].zug} : null;
	const zurueck = j > 0 ? halt(i, j - 1) : halt(i - 1, (plan[i - 1]?.halte?.length ?? 0) - 1);
	const vor = j < plan[i].halte.length - 1 ? halt(i, j + 1) : halt(i + 1, 0);
	return {zurueck, vor};
}

// Eine Datenquelle für Seite und Inhalt: Je Anfrage wird nur einmal geladen.
// reise null: keine Reise dieser Person; h fehlt: diesen Halt gibt es im aktuellen Plan nicht.
export const haltDaten = cache(async (id, iText, jText) => {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) return {reise: null};
	const lage = (await letzteLagen(id, 1))[0]?.lage;
	const i = Number(iText), j = Number(jText);
	const p = lage?.plan?.[i];
	return {reise, lage, i, j, p, h: p?.halte?.[j]};
});

// Wechsel zu einem anderen Halt oder zu „alle zeigen“. Im Blatt ersetzt er den Inhalt, ohne neuen Verlaufseintrag.
// Auf der vollen Seite lädt er die Seite neu: Ein Link der App würde von dort aus ebenfalls abgefangen
// und das Blatt über der vollen Seite öffnen.
const Wechsel = ({imBlatt, scroll, ...props}) => imBlatt ? <Link replace scroll={scroll} {...props} /> : <a {...props} />;

// Alles zwischen Kopf und Leiste der Halt-Seite. imBlatt: Der Haltname steht als eigene Überschrift darüber.
export default async function HaltInhalt({id, i: iText, j: jText, alle, imBlatt = false}) {
	const {lage, i, j, p, h} = await haltDaten(id, iText, jText);
	// Die volle Seite hat vorher schon umgeleitet. Im Blatt braucht das <dialog> trotzdem seine Überschrift.
	if (!h) return imBlatt ? (
		<>
			<h1 id={BLATT_TITEL}>{HALT_FEHLT_TITEL}</h1>
			<p className="leise einzug">{HALT_FEHLT_TEXT}</p>
		</>
	) : null;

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
			{imBlatt && <h1 id={BLATT_TITEL}>{h.name}</h1>}
			<p className="leise einzug">{p.zug} · {rolle}{p.richtung ? ` · Richtung ${p.richtung}` : ''}</p>

			<div className={`karte halt-stand${h.ausfall ? ' entfaellt' : ''}`}>
				{h.ausfall
					? <div className="gross stoerung">Halt entfällt</div>
					: <div className="haltzeile">
						<span className="gross">{uhr(h.zeit)}</span>
						<Versatz min={versp} />
						<Quelle q={h.quelle} />
					</div>}
				<div className="leise">
					Plan {uhr(h.plan)}{h.ausfall ? istStadt(p) ? ' · kein Halt' : ' · laut Bahn kein Halt' : vorbei ? ` · ${j === 0 ? 'abgefahren' : j === p.halte.length - 1 ? 'angekommen' : `${woerter(p.zug).wort} ist durch`}` : ''}{h.gleis ? ` · Gleis ${h.gleis}` : ''}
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
						<div className="tabelle">
							<table className="abfragen">
								<thead><tr><th>Runde</th><th>erwartet</th><th>Quelle</th></tr></thead>
								<tbody>
									{zeilen.map((z, k) => (
										<tr key={k} className={z.quelle === 'fahrplan' ? 'fahrplan' : ''}>
											<td data-kopf="Runde">{uhr(z.zeit)}</td>
											<td data-kopf="erwartet">{z.ausfall ? 'entfällt' : <>{uhr(z.erwartet)} <span className="leise">{vz(z.wert)}</span></>}</td>
											<td data-kopf="Quelle"><Quelle q={z.quelle} /></td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<p className="leise">
							{v.runden} {v.runden === 1 ? 'Runde' : 'Runden'}, {v.aenderungen} {v.aenderungen === 1 ? 'Änderung' : 'Änderungen'}
							{v.vorbei ? ', bis der Zug durch war' : ''}
							{v.zeilen.length > v.aenderungen && <> · {alle
								? <Wechsel imBlatt={imBlatt} href={`/reise/${id}/halt/${i}/${j}`} scroll={false}>nur Änderungen</Wechsel>
								: <Wechsel imBlatt={imBlatt} href={`/reise/${id}/halt/${i}/${j}?alle=1`} scroll={false}>alle zeigen</Wechsel>}</>}
						</p>
						<p className="leise">Je Runde steht nur die beste Angabe: Bahn vor Transitous vor geschätzt vor Fahrplan.</p>
					</>
				)}
			</div>

			<nav className="halt-nachbarn" aria-label="Andere Halte">
				{zurueck ? <Wechsel imBlatt={imBlatt} className="karte" href={link(zurueck)}><ZurueckSymbol /><span><span className="leise">Halt davor{zurueck.zug !== p.zug ? ` · ${zurueck.zug}` : ''}</span><strong>{zurueck.name}</strong></span></Wechsel> : <span />}
				{vor ? <Wechsel imBlatt={imBlatt} className="karte vor" href={link(vor)}><span><span className="leise">Halt danach{vor.zug !== p.zug ? ` · ${vor.zug}` : ''}</span><strong>{vor.name}</strong></span><WeiterSymbol /></Wechsel> : <span />}
			</nav>
		</>
	);
}
