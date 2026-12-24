// Rückblick: was die App wann angezeigt hat, was gewählt wurde, wann man ankam
// und wann man mit den anderen Optionen angekommen wäre.
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, verlauf, protokollVon, halteVerlauf, letzteLagen, hatDeutschlandticket} from '../../../../lib/speicher.js';
import {entschaedigung, DTICKET} from '../../../../lib/entschaedigung.js';
import Kopieren from '../../../kopieren.js';
import {verspaetungsKurve} from '../../../../lib/kurve.js';
import Kurve from '../../../kurve.js';
import {uhr, tag, minuten} from '../../../../lib/zeit.js';
import {woerter} from '../../../../lib/verkehr.js';
import {spaeterText, Versatz} from '../../../teile.js';
import {BEOBACHTUNG_VORLAUF_MS} from '../../../../lib/lage.js';
import {fuerDichBeendet} from '../../../../lib/gebucht.js';
import {anzeigeWechsel, wechselZeilen, anzeigeTitel, TICKET_WORT, woandersVerlauf, gebuchtAnsicht, andereOptionen, GEBUCHT_TITEL, GEBUCHT_WORTE as W} from '../../../../lib/deutung.js';
import {ReiseLoeschen} from '../../../loeschen.js';
import {Kopf, Leiste} from '../../../rahmen.js';

export const dynamic = 'force-dynamic';

const ART = {
	'ticket-zugeordnet': () => 'Ticket zugeordnet',
	ticket: (d) => `Zugbindung: ${TICKET_WORT[d.zu] ?? d.zu}${d.grund ? ` (${d.grund})` : ''}`,
	handschalter: (d) => d.an ? 'Von Hand eingetragen: laut Bahn aufgehoben' : 'Handschalter zurückgenommen',
	'zurück': (d) => `Zurück zur gebuchten Verbindung${d?.zuege?.length ? `: ${d.zuege.join(', ')}` : ''}`,
	'gewählt': (d) => `Genommen: Umstieg in ${d.ausstieg} in ${d.zuege.join(', ')}, Ankunft ${uhr(d.ankunft)} laut Anzeige`,
	korrigiert: (d) => woandersVerlauf(d),
	verpasst: (d) => `Anschluss verpasst in ${d.bahnhof}`,
	angekommen: (d) => d.angenommen ? `Angekommen um ${uhr(d.ankunft)} (angenommen, nicht bestätigt)` : `Angekommen um ${uhr(d.ankunft)}`,
	'ohne-ankunft': () => 'Beobachtung beendet, ohne Ankunft laut Daten',
	antwort: (d) => `Rückfrage: ${d.zug} – ${d.antwort === 'ja' ? 'drin' : d.anders ? woerter(d.zug).anderer.replace('A', 'a') : 'nicht erreicht'}`,
	'antwort-zurueck': (d) => `Rückfrage: Antwort zu ${d.zug} zurückgenommen`,
	angehaengt: (d) => `${d?.seite === 'davor' ? 'Davor' : 'Danach'} angehängt${d?.zuege?.length ? `: ${d.zuege.join(', ')}` : ''}`,
	'letzte-meile-weg': (d) => `Nur noch bis ${d.bahnhof} geplant`,
	gemeldet: () => 'Push-Meldung verschickt',
};

const plus = (m) => `${m >= 0 ? '+' : '−'}${Math.abs(m)} min`;
// Uhrzeit eines Vermerks, mit Datum, wenn er vor der Beobachtung liegt (Tage vorher angehängt).
const wann = (zeit, reise) => `${new Date(zeit) < new Date(reise.abfahrt) - BEOBACHTUNG_VORLAUF_MS ? `${tag(zeit)}, ` : ''}${uhr(zeit)}`;
const euro = (b) => b.toLocaleString('de-DE', {style: 'currency', currency: 'EUR'});

// Fahrgastrechte: Prozent des Fahrpreises am Ticketziel, Deutschlandticket je Fall, Text für das Formular.
function Entschaedigung({e}) {
	const t = e.ticket, f = e.formular;
	const anspruch = t.prozent > 0 || e.dticket.some((d) => d.anspruch);
	const text = [`Datum: ${f.datum}`, `Start: ${f.start}`, `Ziel: ${f.ziel}`, `Züge: ${f.zuege.join(', ')}`,
		`Planmäßige Ankunft: ${uhr(f.planAn)}`, `Tatsächliche Ankunft: ${uhr(f.istAn)}`].join('\n');
	return (
		<>
			<h2>Entschädigung</h2>
			<div className="karte entschaedigung">
				{t.verspMin == null
					? <div className="leise">Die Ankunft am Ticketziel {t.ziel} ließ sich nicht bestimmen.</div>
					: t.prozent > 0
						? <div><strong className="spaet">{plus(t.verspMin)}</strong> in {t.ziel} → <strong>{t.prozent} % des Fahrpreises</strong></div>
						: <div>Kein Anspruch <span className="leise">({plus(t.verspMin)} in {t.ziel}, ab 60 min)</span></div>}
				{t.verspMin != null && <div className="leise">Plan {uhr(t.planAn)}, angekommen {uhr(t.istAn)}. Ab 60 min gibt es 25 %, ab 120 min 50 %.</div>}
				{t.hinweis && <div className="leise">{t.hinweis}</div>}
				{e.dticket.map((d, k) => (
					<div key={k} className="dticket-fall">
						Deutschlandticket, {d.zuege.join(', ')} bis {d.ziel}: {d.anspruch
							? <><strong className="spaet">{plus(d.verspMin)}</strong> → <strong>{euro(DTICKET.jeFall)}</strong></>
							: <span className="leise">kein Anspruch{d.verspMin != null ? ` (${plus(d.verspMin)}, ab 60 min)` : ''}</span>}
					</div>
				))}
				{e.dticket.some((d) => d.anspruch) && <div className="leise">Beim Deutschlandticket gibt es {euro(DTICKET.jeFall)} je Fall. Ausgezahlt wird erst ab {euro(DTICKET.auszahlungAb)} zusammen, Fälle lassen sich sammeln.</div>}
				{anspruch && (
					<>
						<p className="leise">Kein Geld gibt es, wenn die Verspätung auf höhere Gewalt zurückgeht, etwa Unwetter oder Personen im Gleis (so seit 7. Juni 2023). Ein Streik bei der Bahn zählt nicht dazu. Beantragen geht im DB Navigator oder mit dem Fahrgastrechte-Formular.</p>
						<pre className="formular">{text}</pre>
						<Kopieren text={text} label="Angaben kopieren" />
					</>
				)}
			</div>
		</>
	);
}

// Eine Zeit der gebuchten Fahrt: früher grün, später rot wie überall, mit „laut Fahrplan“, wenn sie nur von dort stammt.
function GZeit({t, ohneZeichen = false}) {
	if (!t) return null;
	return <><span className={t.min > 0 ? 'spaet' : t.min < 0 ? 'frueh' : ''}>{t.zeit}</span>{t.lautFahrplan && !ohneZeichen && <span className="quelle">{W.lautFahrplan}</span>}</>;
}

// Planzeiten leise, tatsächliche Zeiten deutlich. Fahrplanzeiten tragen „laut Fahrplan“ (stammen beide daher, steht es
// einmal am Ende). Noch nicht feststehende Zeiten heißen „Prognose“ statt „tatsächlich“ (istWort, wie bei den Umstiegen).
function GZug({z}) {
	const beideFahrplan = z.lautFahrplan.ab && z.lautFahrplan.an && z.ist.an;
	return (
		<div className="gf-zug">
			<div className="gf-kopf"><strong>{z.zug}</strong> <span className="gf-strecke">{z.strecke}</span>
				{z.ausfall && <span className="ampel unwahrscheinlich">{z.ausfall}</span>}</div>
			<dl className="gf-zeiten">
				<dt>{W.geplant}</dt><dd className="gf-plan">{z.geplant}</dd>
				{z.tatsaechlich && <><dt>{z.istWort}</dt>
					<dd className="gf-ist">{z.ist.an ? <><GZeit t={z.ist.ab} ohneZeichen={beideFahrplan} /> – <GZeit t={z.ist.an} /></> : <>ab <GZeit t={z.ist.ab} /></>}</dd></>}
			</dl>
			{z.danach && <div className="gf-leise">{z.danach}</div>}
			{z.notiz && <div className="gf-leise">{z.notiz}</div>}
			{z.bruch && z.bruchArt === 'ausfall' && <div className="gf-bruch"><span aria-hidden="true">✕ </span>{z.bruch}</div>}
			{z.gewechselt && <div className="gf-leise">{z.gewechselt}</div>}
		</div>
	);
}

function GUmstieg({u}) {
	return (
		<div className="umstieg gf-umstieg">
			<span><strong>{W.umstieg}</strong> <span className="gf-strecke">{u.bahnhof}</span></span>
			<span className="gf-min">{u.geplant && <>{u.geplant} {W.geplant}</>}{u.geplant && u.tatsaechlich && ' · '}
				{u.tatsaechlich && <><span className={u.reisst ? 'spaet' : ''}>{u.tatsaechlich}</span> {u.istWort}</>}{u.fuss}</span>
		</div>
	);
}

// Die gebuchte Fahrt: jeder Zug, die Umstiege dazwischen, die Bruchstelle, wie man weitergekommen wäre, und der
// Vergleich mit der tatsächlichen Ankunft. Alles Gerechnete kommt aus gebuchtAnsicht.
function GebuchteFahrt({a}) {
	return (
		<>
			<h2>{GEBUCHT_TITEL}</h2>
			<div className="karte gebuchte-fahrt">
				{a.zuege.map((z, i) => (
					<div key={i}>
						{z.bruch && z.bruchArt === 'umstieg' && <div className="gf-bruch"><span aria-hidden="true">✕ </span>{z.bruch}</div>}
						<GZug z={z} />
						{z.umstieg && <GUmstieg u={z.umstieg} />}
					</div>
				))}
				{a.weiter && (
					<div className="gf-teil">
						<h3>{a.weiter.titel}</h3>
						{a.weiter.zeilen.map((w, i) => (
							<div key={i}>
								<GZug z={w} />
								{a.weiter.umstiege[i] && <GUmstieg u={a.weiter.umstiege[i]} />}
							</div>
						))}
					</div>
				)}
				{a.ergebnis.zeilen.length > 0 && (
					<div className="gf-teil gf-ergebnis">
						{a.ergebnis.zeilen.map((z, i) => z.label
							? <div key={i} className="zeile">
								<span>{z.label}</span>
								{z.wert
									? <span className="leise">{z.wert}</span>
									: <span className="gf-wert">
										<span><strong>{z.zeit}</strong> <Versatz min={z.versatzMin} /></span>
										{(z.zusatz || z.angenommen) && <span className="gf-zusatz">{z.zusatz && <span className="quelle">{z.zusatz}</span>}{z.angenommen && ` ${W.angenommen}`}</span>}
									</span>}
							</div>
							: <p key={i} className={z.differenzMin != null ? 'gf-differenz' : ''}>{z.text}</p>)}
					</div>
				)}
				{a.hinweis && <p className="gf-teil leise">{a.hinweis}</p>}
			</div>
		</>
	);
}

export default async function Rueckblick({params}) {
	const person = await verlangt();
	const {id} = await params;
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	const [lagen, protokoll, zuege, [letzte], dticket] = await Promise.all([verlauf(id), protokollVon(id), halteVerlauf(id), letzteLagen(id, 1), hatDeutschlandticket(person)]);
	const kurve = verspaetungsKurve({lagen, protokoll, zuege, abschnitte: reise.abschnitte, ziel: reise.ziel});

	// Nur die Zeilen, in denen sich die Anzeige geändert hat; mit dem Kopfwort der Reiseseite.
	const wechsel = wechselZeilen(anzeigeWechsel(lagen));
	const ankunft = reise.zustand.ankunft ?? null;
	const geld = entschaedigung({reise, plan: letzte?.lage?.plan, ankunft, dticket});
	const verfolgt = andereOptionen(reise.zustand.verfolgt);
	const gebucht = gebuchtAnsicht({eintrag: reise.zustand.gebuchtFahrt ?? null, reise, ankunft, protokoll, letzteLage: letzte?.lage ?? null});
	return (
		<>
			<Kopf titel={`${reise.start} → ${reise.ziel}`} zurueck={{href: '/', label: 'Zurück zu den Reisen'}} />
			<p className="leise">{tag(reise.abfahrt)}, geplant {uhr(reise.abfahrt)} bis {uhr(reise.ankunft)}{!fuerDichBeendet(reise) && <> · <Link href={`/reise/${id}`}>zur laufenden Reise</Link></>}</p>

			<div className="karte">
				{ankunft
					? <><div className="gross">Angekommen um {uhr(ankunft)}</div><div>{spaeterText(minuten(ankunft, reise.ankunft))}</div></>
					: fuerDichBeendet(reise)
						? <div>Die Beobachtung ist beendet. Laut Daten kam kein Zug des Plans am Ziel an, etwa weil er ausfiel.</div>
						: <div>Die Reise läuft noch, eine Ankunft steht noch nicht fest.</div>}
			</div>

			<GebuchteFahrt a={gebucht} />

			{geld && <Entschaedigung e={geld} />}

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
						{protokoll.map((p, i) => <tr key={i}><td>{wann(p.zeit, reise)}</td><td>{ART[p.art]?.(p.daten ?? {}) ?? p.art}</td></tr>)}
					</tbody></table>
				)}
			</div>

			<details className="karte angezeigt">
				<summary>{anzeigeTitel(wechsel.length)}</summary>
				{!wechsel.length && <span className="leise">Noch keine Runde gerechnet.</span>}
				{wechsel.length > 0 && (
					<ol>
						{wechsel.map((w, i) => (
							<li key={i}>
								<div className="kopfzeile">
									<span className="wann">{wann(w.zeit, reise)}</span>
									{w.kopf.text && <span className={`ampel ${w.kopf.farbe}`}>{w.kopf.text}</span>}
								</div>
								{w.unten.length > 0 && <div className="unten">{w.unten.join(' · ')}</div>}
							</li>
						))}
					</ol>
				)}
				{lagen.length > 0 && <p className="leise">{lagen.length} {lagen.length === 1 ? 'Runde' : 'Runden'} gerechnet, gezeigt sind nur die Wechsel.</p>}
			</details>
			<ReiseLoeschen id={id} />
			<Leiste aktiv="reisen" />
		</>
	);
}
