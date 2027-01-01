// Der Rückblick: der Satz, die Ankunft und die Strecke, wie sie gefahren wurde. Darunter zum Aufklappen: Entschädigung,
// die gebuchte Fahrt, die Verspätung im Verlauf, andere Optionen, Entscheidungen und was die App wann angezeigt hat.
import {Fragment} from 'react';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, verlauf, protokollVon, halteVerlauf, letzteLagen, hatDeutschlandticket} from '../../../../lib/speicher.js';
import {rueckblick} from '../../../../lib/gefahren.js';
import {entschaedigung, entschaedigungZeile, DTICKET} from '../../../../lib/entschaedigung.js';
import {verspaetungsKurve} from '../../../../lib/kurve.js';
import {uhr, tag, tagWort, minuten} from '../../../../lib/zeit.js';
import {BEOBACHTUNG_VORLAUF_MS} from '../../../../lib/lage.js';
import {fuerDichBeendet} from '../../../../lib/gebucht.js';
import {anzeigeWechsel, wechselZeilen, anzeigeTitel, andereOptionen, GEBUCHT_TITEL, GEBUCHT_WORTE as W, reiseTitel} from '../../../../lib/deutung.js';
import {vermerkText} from '../../../../lib/vermerke.js';
import {Ankunft, Satz} from '../../../ansage.js';
import {Strecke} from '../../../strecke.js';
import {Versatz} from '../../../teile.js';
import Kopieren from '../../../kopieren.js';
import Kurve from '../../../kurve.js';
import {ReiseLoeschen} from '../../../loeschen.js';
import {Kopf, Leiste} from '../../../rahmen.js';

export const dynamic = 'force-dynamic';

const plus = (m) => `${m >= 0 ? '+' : '−'}${Math.abs(m)} min`;
// Uhrzeit eines Vermerks, mit Datum, wenn er vor der Beobachtung liegt (Tage vorher angehängt).
const wann = (zeit, reise) => `${new Date(zeit) < new Date(reise.abfahrt) - BEOBACHTUNG_VORLAUF_MS ? `${tag(zeit)}, ` : ''}${uhr(zeit)}`;
const euro = (b) => b.toLocaleString('de-DE', {style: 'currency', currency: 'EUR'});

// Eine Zeile zum Aufklappen: links der Name, dahinter leise das Wichtigste.
const Abschnitt = ({titel, wort = null, offen = false, className, children}) => (
	<details open={offen}>
		<summary className="zeile-auf"><span><strong>{titel}</strong>{wort && <span className="leise"> {wort}</span>}</span></summary>
		<div className={className}>{children}</div>
	</details>
);

// Fahrgastrechte: Prozent des Fahrpreises am Ticketziel, Deutschlandticket je Fall, Text für das Formular.
function Entschaedigung({e}) {
	const t = e.ticket, f = e.formular;
	const {offen, wort} = entschaedigungZeile(e);
	const text = [`Datum: ${f.datum}`, `Start: ${f.start}`, `Ziel: ${f.ziel}`, `Züge: ${f.zuege.join(', ')}`,
		`Planmäßige Ankunft: ${uhr(f.planAn)}`, `Tatsächliche Ankunft: ${uhr(f.istAn)}`].join('\n');
	return (
		<Abschnitt titel="Entschädigung" wort={wort} offen={offen} className="entschaedigung">
			{e.nurDticket ? !e.dticket.length && <div className="leise">Kein Fall fürs Deutschlandticket: Auf dem Weg war ein Fernzug.</div> : t.verspMin == null
				? <div className="leise">Die Ankunft am Ticketziel {t.ziel} ließ sich nicht bestimmen.</div>
				: t.prozent > 0
					? <div><strong>{plus(t.verspMin)}</strong> in {t.ziel}: <strong>{t.prozent}&nbsp;% des Fahrpreises</strong></div>
					: <div>Kein Anspruch <span className="leise">({plus(t.verspMin)} in {t.ziel}, ab 60 min)</span></div>}
			{!e.nurDticket && t.verspMin != null && <div className="leise">Plan {uhr(t.planAn)}, angekommen {uhr(t.istAn)}. Ab 60 min gibt es 25&nbsp;%, ab 120 min 50&nbsp;%.{t.prozent > 0 && ' Unter 4 € zahlt die Bahn nichts aus.'}</div>}
			{!e.nurDticket && t.hinweis && <div className="leise">{t.hinweis}</div>}
			{e.dticket.map((d, k) => (
				<div key={k} className="dticket-fall">
					Deutschlandticket, {d.zuege.join(', ')} bis {d.ziel}: {d.anspruch
						? <><strong>{plus(d.verspMin)}</strong>, <strong>{euro(DTICKET.jeFall)}</strong></>
						: <span className="leise">kein Anspruch{d.verspMin != null ? ` (${plus(d.verspMin)}, ab 60 min)` : ''}</span>}
				</div>
			))}
			{e.dticket.some((d) => d.anspruch) && <div className="leise">Beim Deutschlandticket gibt es {euro(DTICKET.jeFall)} je Fall. Ausgezahlt wird erst ab {euro(DTICKET.auszahlungAb)} zusammen, Fälle lassen sich sammeln.</div>}
			{offen && (
				<>
					<p className="leise">Kein Geld gibt es, wenn die Verspätung auf höhere Gewalt zurückgeht, etwa Unwetter oder Personen im Gleis (so seit 7. Juni 2023). Ein Streik bei der Bahn zählt nicht dazu. Beantragen geht im DB Navigator oder mit dem Fahrgastrechte-Formular.</p>
					<pre className="formular">{text}</pre>
					<Kopieren text={text} label="Angaben kopieren" />
				</>
			)}
		</Abschnitt>
	);
}

// Eine Zeit der gebuchten Fahrt, mit „laut Fahrplan“, wenn sie nur von dort stammt.
const GZeit = ({t, ohneZeichen = false}) => t && <>{t.zeit}{t.lautFahrplan && !ohneZeichen && <span className="quelle">{W.lautFahrplan}</span>}</>;

const Bruch = ({text}) => <p className="stoerung">{text}</p>;

// Planzeiten leise, tatsächliche Zeiten deutlich. Fahrplanzeiten tragen „laut Fahrplan“ (stammen beide daher, steht es
// einmal am Ende). Noch nicht feststehende Zeiten heißen „Prognose“ statt „tatsächlich“ (istWort, wie bei den Umstiegen).
function GebuchterZug({z}) {
	const beideFahrplan = z.lautFahrplan.ab && z.lautFahrplan.an && z.ist.an;
	return (
		<div className="gebuchter-zug">
			<p className="zug-kopf"><span className="schild">{z.zug}</span> <span className="leise">{z.strecke}</span></p>
			<p className="leise">{W.geplant} {z.geplant}</p>
			{z.tatsaechlich && <p>{z.istWort} <strong>{z.ist.an ? <><GZeit t={z.ist.ab} ohneZeichen={beideFahrplan} /> – <GZeit t={z.ist.an} /></> : <>ab <GZeit t={z.ist.ab} /></>}</strong></p>}
			{z.ausfall && <Bruch text={z.ausfall} />}
			{z.danach && <p className="leise">{z.danach}</p>}
			{z.notiz && <p className="leise">{z.notiz}</p>}
			{z.bruch && z.bruchArt === 'ausfall' && <Bruch text={z.bruch} />}
			{z.gewechselt && <p className="leise">{z.gewechselt}</p>}
		</div>
	);
}

// Was am Ende steht: ob sie gehalten hat, wann man angekommen wäre und der Vergleich.
const Ergebnis = ({z}) => !z.label ? <p>{z.differenzMin != null ? <strong>{z.text}</strong> : z.text}</p> : (
	<p className="gebucht-wert">
		<span>{z.label}</span>{' '}
		{z.wert ? <span className="leise">{z.wert}</span>
			: <span><strong>{z.zeit}</strong> <Versatz min={z.versatzMin} />{z.zusatz && <span className="quelle">{z.zusatz}</span>}{z.angenommen && <span className="leise"> {W.angenommen}</span>}</span>}
	</p>
);

// Die gebuchte Fahrt: jeder Zug, die Umstiege dazwischen, die Bruchstelle, wie man weitergekommen wäre, und der
// Vergleich mit der tatsächlichen Ankunft. Alles Gerechnete kommt aus gebuchtAnsicht.
function GebuchteFahrt({a, wort}) {
	return (
		<Abschnitt titel={GEBUCHT_TITEL} wort={wort} className="gebuchte-fahrt">
			{a.zuege.map((z, i) => (
				<Fragment key={i}>
					{z.bruch && z.bruchArt === 'umstieg' && <Bruch text={z.bruch} />}
					<GebuchterZug z={z} />
					{z.umstieg && <p className="leise">{z.umstieg.text}</p>}
				</Fragment>
			))}
			{a.weiter && (
				<>
					<h3>{a.weiter.titel}</h3>
					{a.weiter.zeilen.map((w, i) => (
						<Fragment key={i}>
							<GebuchterZug z={w} />
							{a.weiter.umstiege[i] && <p className="leise">{a.weiter.umstiege[i].text}</p>}
						</Fragment>
					))}
				</>
			)}
			{a.ergebnis.zeilen.length > 0 && <div className="gebucht-ergebnis">{a.ergebnis.zeilen.map((z, i) => <Ergebnis key={i} z={z} />)}</div>}
		</Abschnitt>
	);
}

const gegenGenommen = (min) => min === 0 ? 'gleich' : `${Math.abs(min)} min ${min > 0 ? 'später' : 'früher'} als genommen`;

export default async function Rueckblick({params}) {
	const person = await verlangt();
	const {id} = await params;
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/reisen');
	const [lagen, protokoll, zuege, [letzte], dticket] = await Promise.all([verlauf(id), protokollVon(id), halteVerlauf(id), letzteLagen(id, 1), hatDeutschlandticket(person)]);
	const kurve = verspaetungsKurve({lagen, protokoll, zuege, abschnitte: reise.abschnitte, ziel: reise.ziel});

	// Nur die Zeilen, in denen sich die Anzeige geändert hat; mit dem Kopfwort der Reiseseite.
	const wechsel = wechselZeilen(anzeigeWechsel(lagen));
	const ankunft = reise.zustand.ankunft ?? null;
	const geld = entschaedigung({reise, plan: letzte?.lage?.plan, ankunft, dticket});
	const verfolgt = andereOptionen(reise.zustand.verfolgt);
	const blick = rueckblick({reise, protokoll, letzteLage: letzte?.lage ?? null});
	const jetzt = Date.now();
	return (
		<>
			<Kopf titel={reiseTitel(reise.start, reise.ziel)} zurueck={{href: '/reisen', label: 'Zurück zu den Reisen'}} stand={{text: tagWort(reise.abfahrt, jetzt), alt: false}} />
			<section className="ansage" aria-label="Rückblick">
				<Satz text={blick.satz} />
				{!fuerDichBeendet(reise) && <p><Link className="textknopf" href={`/reise/${id}`}>Zur laufenden Reise</Link></p>}
			</section>
			{blick.ankunft && <Ankunft {...blick.ankunft} />}
			{blick.zeilen.length > 0 && <Strecke zeilen={blick.zeilen} titel="Gefahren" jetzt={jetzt} />}
			{fuerDichBeendet(reise) && blick.gebucht.hinweis && <p className="leise">{blick.gebucht.hinweis}</p>}

			<div className="abschnitte">
				{geld && <Entschaedigung e={geld} />}
				<GebuchteFahrt a={blick.gebucht} wort={blick.gebuchtWort} />

				{!kurve.leer && (
					<Abschnitt titel="Verspätung im Verlauf">
						<Kurve kurve={kurve} />
						{kurve.halte.length > 0 && (
							<details className="kurve-tabelle">
								<summary className="zeile-auf"><span>Halte als Tabelle</span></summary>
								<table>
									<thead><tr><th>Zeit</th><th>Halt</th><th>Verspätung</th></tr></thead>
									<tbody>
										{kurve.halte.map((h, i) => (
											<tr key={i}><td className="wann">{uhr(h.zeit)}</td><td>{h.name}<br /><span className="leise">{h.zug}{h.geschaetzt ? ', geschätzt' : h.quelle === 'db' ? ', laut DB' : ''}</span></td>
												<td>{h.wert > 0 ? '+' : ''}{h.wert} min</td></tr>
										))}
									</tbody>
								</table>
							</details>
						)}
					</Abschnitt>
				)}

				{verfolgt.length > 0 && (
					<Abschnitt titel="Andere Optionen">
						<table>
							<thead><tr><th>Option</th><th>bei der Wahl</th><th>tatsächlich</th></tr></thead>
							<tbody>
								{verfolgt.map((e, i) => (
									<tr key={i}>
										<td>{e.name}<br /><span className="leise">{e.zuege.join(', ')}</span></td>
										<td>{uhr(e.beiWahl)}</td>
										<td>{e.ausfall ? 'ausgefallen' : uhr(e.ankunft)}{!e.angekommen && !e.ausfall && <span className="leise"> (noch unterwegs)</span>}
											{ankunft && e.angekommen && !e.ausfall && <><br /><span className="leise">{gegenGenommen(minuten(e.ankunft, ankunft))}</span></>}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</Abschnitt>
				)}

				{protokoll.length > 0 && (
					<Abschnitt titel="Entscheidungen und Wechsel">
						<table><tbody>
							{protokoll.map((p, i) => <tr key={i}><td className="wann">{wann(p.zeit, reise)}</td><td>{vermerkText(p)}</td></tr>)}
						</tbody></table>
					</Abschnitt>
				)}

				{wechsel.length > 0 && (
					<Abschnitt {...anzeigeTitel(wechsel.length)} className="angezeigt">
						<ol>
							{wechsel.map((w, i) => (
								<li key={i}>
									<p><span className="wann">{wann(w.zeit, reise)}</span> {w.kopf.text && <strong>{w.kopf.text}</strong>}</p>
									{w.unten.length > 0 && <p className="leise">{w.unten.join(' · ')}</p>}
								</li>
							))}
						</ol>
						<p className="leise">{lagen.length} {lagen.length === 1 ? 'Runde' : 'Runden'} gerechnet, gezeigt sind nur die Wechsel.</p>
					</Abschnitt>
				)}
			</div>
			<ReiseLoeschen id={id} />
			<Leiste aktiv="reisen" />
		</>
	);
}
