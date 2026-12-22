// Der Hauptbildschirm: Ankunft, Ticketstatus, aktueller Plan, Alternativen.
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {verlangt} from '../../../lib/zugang.js';
import {reiseLaden, letzteLagen, hatDeutschlandticket, haltWerteSeit} from '../../../lib/speicher.js';
import {haltTendenzen, fortschritt} from '../../../lib/halt.js';
import {Einstiege, Angehaengt} from './anhaengen/einstiege.js';
import {runde} from '../../../lib/runde.js';
import {sichtbareLage, BEOBACHTUNG_VORLAUF_MS, nachAusstieg} from '../../../lib/lage.js';
import {uhr, tag, minuten} from '../../../lib/zeit.js';
import {Ampel, Abweichung, Zeit, Quelle, Versatz, Umstieg, STUFE_KURZ} from '../../teile.js';
import {ankunftsKarte, empfehlung, zugbindungZeilen, stufeVon, versatz, ticketZustand, ticketAnsicht, ohneBeantworteteFrage, suchpauseText, handlung, umstiegZeile, planAnzeige} from '../../../lib/deutung.js';
import Auffrischen from '../../auffrischen.js';
import Ziehen from '../../ziehen.js';
import NeuBerechnen from './neuberechnen.js';
import {Kopf, Leiste, WeiterSymbol} from '../../rahmen.js';
import {nehmenAktion, zurueckAktion, antwortAktion} from '../../aktionen.js';
import {ReiseLoeschen} from '../../loeschen.js';
import {Handschalter} from '../../schalter.js';
import {Knopf} from '../../knopf.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Beim Öffnen wird neu gerechnet, wenn die letzte Lage älter ist als das hier.
const FRISCH_MS = 60_000;
// Ab diesem Alter steht die Uhrzeit der Daten dabei.
const ALT_MS = 7 * 60_000;

// Der Name eines Halts, im aktuellen Plan als Link auf seine Seite.
const HaltName = ({name, href}) => href ? <Link className="haltlink" href={href}>{name}</Link> : name;
const PFEIL = {steigt: ['↑', 'Prognose steigt'], sinkt: ['↓', 'Prognose sinkt']};
const Pfeil = ({r}) => PFEIL[r] ? <span className={`pfeil ${r}`} title={PFEIL[r][1]} role="img" aria-label={PFEIL[r][1]}>{PFEIL[r][0]}</span> : null;

// Wo der Zug gerade ist: Spur vom Einstieg zum Ausstieg, Striche an den Halten, das grüne Signal als Punkt.
function Fahrt({f}) {
	const prozent = (a) => `${(a * 100).toFixed(1)}%`;
	return (
		<div className="fahrt">
			<div className="fahrt-spur" aria-hidden="true">
				<span className="fahrt-weg" style={{width: prozent(f.anteil)}} />
				{f.striche.map((s, k) => <span key={k} className={`fahrt-strich${s.vorbei ? ' vorbei' : ''}${k === 0 || k === f.striche.length - 1 ? ' ende' : ''}`} style={{left: prozent(s.anteil)}} />)}
				<span className="fahrt-punkt" style={{left: prozent(f.anteil)}} />
			</div>
			{f.naechster && <div className="fahrt-text">nächster Halt <strong>{f.naechster.name}</strong> {uhr(f.naechster.zeit)}</div>}
		</div>
	);
}

// link: Grundadresse der Haltseiten dieses Zugs (nur im aktuellen Plan); tendenzen: Pfeil je Halt; fahrt: Fortschritt.
// imPlan false: Der Zug gehört nicht mehr zum Plan, man sitzt nicht darin.
function Zug({p, jetzt, dticket, link = null, tendenzen = [], fahrt = null, imPlan = true}) {
	const haltLink = (j) => link && p.halte?.length >= 2 ? `${link}/${j}` : null;
	return (
		<div className={`zug ${p.status === 'fertig' ? 'fertig' : ''}`}>
			<span className="name">{p.zug}<Angehaengt zug={p} dticket={dticket} /> {p.ausfall && <span className="ampel unwahrscheinlich">{p.haltFehlt ? `hält nicht in ${p.nach.name}` : 'fällt aus'}</span>} {imPlan && p.status === 'läuft' && <span className="leise">unterwegs</span>}</span>
			{/* Ohne Echtzeit weiß niemand, ob der Zug pünktlich ist: dann nicht „pünktlich“ behaupten. */}
			<span className="zeiten">{p.echtzeit || p.status === 'fertig' || p.ausfall
				? <><Abweichung min={p.status === 'kommt' ? p.verspAb : p.verspAn} />{p.status !== 'fertig' && !p.ausfall && <Quelle q={p.quelle} />}</>
				: <span className="leise">ohne Echtzeit</span>}</span>
			{fahrt && <Fahrt f={fahrt} />}
			<span className="halt">ab <Zeit plan={p.planAb} ist={p.ab} /> <HaltName name={p.von.name} href={haltLink(0)} />{p.gleisAb ? `, Gleis ${p.gleisAb}` : ''}</span>
			<span className="halt">an <Zeit plan={p.planAn} ist={p.an} /> <HaltName name={p.nach.name} href={haltLink((p.halte?.length ?? 1) - 1)} />{p.gleisAn ? `, Gleis ${p.gleisAn}` : ''}</span>
			{p.haltFehlt && <span className="halt fehlt-text">Laut Bahn hält der Zug nicht in {p.nach.name}.{p.ersatz ? ` Letzter Halt davor: ${p.ersatz.name}.` : ''}</span>}
			{!p.gefunden && <span className="halt">Keine Live-Daten zu diesem Zug, gezeigt ist der Fahrplan.</span>}
			{p.halte?.length > 2 && (
				<details className="halt strecke">
					<summary>{p.halte.length - 2} Zwischenhalte{p.richtung ? `, Richtung ${p.richtung}` : ''}</summary>
					<ol>
						{p.halte.map((h, i) => (
							<li key={i} className={h.ausfall ? 'entfaellt' : new Date(h.zeit) <= jetzt ? 'vorbei' : ''}>
								<span className="uhr"><Zeit plan={h.plan} ist={h.zeit} /><Quelle q={h.quelle} /></span>
								<span><HaltName name={h.name} href={haltLink(i)} />{h.ausfall ? ' (Halt entfällt)' : ''}{new Date(h.zeit) > jetzt && <Pfeil r={tendenzen[i]} />}{h.gleis ? <span className="leise"> · Gl. {h.gleis}</span> : null}</span>
							</li>
						))}
					</ol>
				</details>
			)}
		</div>
	);
}

function Alternative({o, reiseId, plan}) {
	const stufe = stufeVon(o);
	const abstand = o.versatzMin ?? minuten(o.ankunft, plan);
	return (
		<details className={`karte klappe${o.erlaubt ? '' : ' gesperrt'}`}>
			<summary>
				<div className="zeile">
					<span><span className="leise">an</span> <span className="gross">{uhr(o.ankunft)}</span> <span className="leise">{abstand == null ? '' : versatz(abstand)}</span></span>
					<span className="rechts"><span className={`ampel ${o.ampel}`}>{STUFE_KURZ[stufe] ?? stufe}</span><span className="klappe-zeichen" aria-hidden="true"><WeiterSymbol /></span></span>
				</div>
				{/* Der Ausstieg steht schon in der Überschrift der Gruppe. */}
				<div className="weg">
					{o.abschnitte.map((a, i) => <span key={i}>{i > 0 && ', dann '}<Zeit plan={a.planAb} ist={a.ab} />{i === 0 && a.quelleAb === 'bahn' && <Quelle q="db" />} <strong>{a.zug}</strong></span>)}
				</div>
				{o.dankVerspaetungMin != null && <div className="knapp-text">Nur dank {o.dankVerspaetungMin} min Verspätung erreichbar, laut Fahrplan schon weg</div>}
				<div className="leise">
					{o.pufferMin} min Puffer
					{o.zusatzUmstiege > 0 && ` · ${o.zusatzUmstiege} zusätzlicher Umstieg`}
					{o.folge && ` · bei verpasstem Anschluss ${o.folge.spaeterMin} min später`}
					{o.letzte && ' · danach keine Verbindung mehr gefunden'}
				</div>
				{!o.erlaubt && <div className="leise">Mit diesem Ticket nicht erlaubt: {o.vermerk}</div>}
				{o.erlaubt && o.vermerk && <div className="leise">{o.vermerk}</div>}
			</summary>
			{o.abschnitte.map((a, i) => (
				<div className="zug" key={i}>
					<span className="name">{a.zug} <span className="leise">{a.fern ? 'Fernzug' : 'Regionalzug'}</span></span>
					<span className="zeiten" />
					<span className="halt">ab <Zeit plan={a.planAb} ist={a.ab} />{a.quelleAb === 'bahn' && <Quelle q="db" />} {a.von.name}</span>
					<span className="halt">an <Zeit plan={a.planAn} ist={a.an} /> {a.nach.name}</span>
				</div>
			))}
			<p className="leise">Eigene Ankunft in {o.ausstieg.name}: {uhr(o.eigenAn)}</p>
			<form action={nehmenAktion.bind(null, reiseId, o.id)}><button className="breit">Die nehme ich</button></form>
		</details>
	);
}

// Die gebuchte Verbindung, wenn eine Alternative gewählt wurde: zum Vergleich, mit Live-Daten, und der Weg zurück.
function Gebucht({g, id, jetzt, dticket}) {
	return (
		<details className="karte gebucht">
			<summary>
				<span><strong>Gebuchte Verbindung</strong> {g.fahrbar
					? <><span className="leise">an {uhr(g.ankunft)}</span> <Versatz min={g.abweichungMin} /></>
					: <span className="spaet">nicht mehr fahrbar</span>}</span>
			</summary>
			{g.zuege.map((p, i) => (
				<div key={i} className={p.imPlan ? '' : 'nicht-im-plan'}>
					{!p.imPlan && <div className="vermerk">{p.bis ? `nur noch bis ${p.bis} im Plan` : 'nicht mehr im Plan'}</div>}
					<Zug p={p} jetzt={jetzt} dticket={dticket} />
					{p.umstieg && <Umstieg u={p.umstieg} />}
				</div>
			))}
			{g.zurueck
				? <form action={zurueckAktion.bind(null, id)}><button className="zweit">Zurück zur gebuchten Verbindung</button></form>
				: <p className="leise">Zurück geht nicht mehr: {g.grund}</p>}
		</details>
	);
}

// Was zur Zugbindung zu sagen ist: Grund, die beiden Werte, Erklärung und Handschalter.
function TicketInhalt({id, t, zustand, bindung}) {
	return (
		<>
			{t.grund && <div className="leise">{t.grund}</div>}
			{zustand === 'pruefen' && <Handschalter id={id} an={!!t.handschalter} bitte="Einschalten, wenn der DB Navigator bei deiner Verbindung „Zugbindung aufgehoben“ zeigt." />}
			{bindung && (
				<>
					<dl className="werte">
						{[bindung.deine, ...(bindung.bahnFehlt ? [] : [bindung.bahn])].map((w) => <div key={w.label}><dt>{w.label}</dt><dd>{w.wert}</dd></div>)}
					</dl>
					{bindung.bahnFehlt && <div className="leise">{bindung.bahnFehlt}</div>}
					<div className="leise">{bindung.erklaerung}</div>
				</>
			)}
			{t.art !== 'flexpreis' && zustand !== 'pruefen' && <Handschalter id={id} an={!!t.handschalter} />}
		</>
	);
}

// Die Ticketkarte: voll, nur wenn es zählt; sonst eine Zeile, zum Aufklappen, wenn es darunter etwas zu sehen gibt.
function Ticket({id, t, ansicht, bindung}) {
	const zustand = ticketZustand(t);
	const inhalt = <TicketInhalt id={id} t={t} zustand={zustand} bindung={bindung} />;
	return (
		<>
			<h2>Ticket</h2>
			{ansicht.voll ? (
				<div className={`karte ticket ${zustand === 'pruefen' ? 'pruefen' : ''}`}>
					<div className="zeile"><strong>{ansicht.zeile}</strong>{zustand === 'aufgehoben' && <span className="ampel sicher">Fernzüge frei</span>}</div>
					{inhalt}
				</div>
			) : ansicht.zielErreicht || zustand === 'flex' ? (
				<div className="karte">{ansicht.zeile}</div>
			) : (
				<details className="karte ticket">
					<summary>{ansicht.zeile}</summary>
					{inhalt}
				</details>
			)}
		</>
	);
}

export default async function Reise({params}) {
	const person = await verlangt();
	const {id} = await params;
	let reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	if (reise.status === 'entwurf') redirect(`/reise/${id}/ticket`);
	if (reise.status === 'beendet') redirect(`/reise/${id}/rueckblick`);

	const jetzt = Date.now();
	const beginn = new Date(reise.abfahrt).getTime() - BEOBACHTUNG_VORLAUF_MS;
	let letzte = sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt, jetzt);
	let fehler = null;
	if (jetzt >= beginn && (!letzte || jetzt - new Date(letzte.zeit).getTime() > FRISCH_MS)) {
		try {
			let r = await runde(reise);
			if (r.verworfen) {
				// Währenddessen wurde die Reise geändert, etwa auf einem anderen Gerät: mit dem neuen Plan noch einmal.
				reise = await reiseLaden(id, person);
				if (!reise) redirect('/');
				r = await runde(reise);
			}
			if (r.beendet) redirect(`/reise/${id}/rueckblick`);
			letzte = {zeit: r.lage.zeit, lage: r.lage};
		} catch (e) {
			if (e?.digest?.startsWith?.('NEXT_REDIRECT')) throw e;
			// Fällt eine Quelle aus, bleiben die letzten Daten stehen, mit ihrer Uhrzeit.
			fehler = String(e?.message || e);
		}
	}
	const lage = ohneBeantworteteFrage(letzte?.lage, reise.zustand?.antworten);
	const dticket = await hatDeutschlandticket(person);
	const kopf = <Kopf titel={`${reise.start} → ${reise.ziel}`} zurueck={{href: '/', label: 'Zurück zu den Reisen'}} />;

	if (!lage) {
		return (
			<>
				<Ziehen id={id} />
				{kopf}
				<p className="leise">{tag(reise.abfahrt)}</p>
				<div className="karte"><strong>Die Beobachtung beginnt um {uhr(new Date(beginn))}</strong>, zwei Stunden vor der Abfahrt.</div>
				{fehler && <p className="karte fehler">Die Daten ließen sich gerade nicht laden: {fehler}</p>}
				<h2>Plan</h2>
				<div className="karte">
					{reise.abschnitte.map((a, i) => (
						<div className="zug" key={i}>
							<span className="name">{a.zug}<Angehaengt zug={a} dticket={dticket} /></span><span className="zeiten" />
							<span className="halt">ab {uhr(a.planAb)} {a.von.name}{a.gleisAb ? `, Gleis ${a.gleisAb}` : ''}</span>
							<span className="halt">an {uhr(a.planAn)} {a.nach.name}{a.gleisAn ? `, Gleis ${a.gleisAn}` : ''}</span>
						</div>
					))}
				</div>
				<Einstiege reise={reise} />
				<nav className="liste" aria-label="Mehr zur Reise">
					<Link href={`/reise/${id}/ticket`}><span><strong>Ticket ändern</strong><span className="leise">Züge auf dem Ticket, Spar- oder Flexpreis</span></span><WeiterSymbol /></Link>
				</nav>
				<ReiseLoeschen id={id} />
				<Leiste aktiv="reisen" leise />
			</>
		);
	}

	const alter = jetzt - new Date(lage.zeit).getTime();
	const karte = ankunftsKarte(lage);
	// Voll steht die Ticketkarte über dem Plan, sonst darunter.
	const ansicht = ticketAnsicht(lage);
	const ticket = <Ticket id={id} t={lage.ticket} ansicht={ansicht} bindung={zugbindungZeilen(lage)} />;
	const rat = empfehlung(lage);
	const anzeige = planAnzeige(lage);
	const tun = handlung(lage);
	// Pfeile an den Halten: Prognose dieser Runde gegen die von vor rund einer Viertelstunde.
	const lageMs = new Date(lage.zeit).getTime();
	const alt = await haltWerteSeit(id, lageMs - 25 * 60000).catch(() => []);
	const tendenzen = lage.plan.map((p) => p.tripId && p.halte?.length ? haltTendenzen(alt, p.tripId, p.halte, lageMs) : []);
	return (
		<>
			<Auffrischen />
			<Ziehen id={id} />
			{kopf}
			{lage.frage ? (
				<div className="empfehlung frage">
					<p className="empfehlung-text">{lage.frage.text}</p>
					<form action={antwortAktion.bind(null, id, lage.frage.schluessel, 'ja')}><button className="breit">Ja</button></form>
					<form action={antwortAktion.bind(null, id, lage.frage.schluessel, 'nein')}><button className="breit">{(lage.frage.bahnhof?.name ?? lage.frage.bahnhof) ? `Nein, noch in ${lage.frage.bahnhof?.name ?? lage.frage.bahnhof}` : 'Nein'}</button></form>
					<form action={antwortAktion.bind(null, id, lage.frage.schluessel, 'anders')}><button className="breit zweit">Anderer Zug …</button></form>
				</div>
			) : rat.text && (
				<div className="empfehlung">
					<p className="empfehlung-text">{rat.text}</p>
					{rat.zusatz && <p className="empfehlung-zusatz">{rat.zusatz}</p>}
					{tun && <form action={nehmenAktion.bind(null, id, tun.optionId)}><Knopf className="breit">{tun.text}</Knopf></form>}
				</div>
			)}
			<div className={`karte ankunft ${karte.kopf.farbe}`}>
				<div className="zeile kopfzeile">
					<small>Ankunft {reise.ziel}</small>
					{karte.kopf.text && <span className={`ampel ${karte.kopf.farbe}`}>{karte.kopf.text}</span>}
				</div>
				<div className="leise">geplant {uhr(karte.geplant)}  ──  {karte.versatzMin == null ? 'offen' : versatz(karte.versatzMin)}  ──▶</div>
				<div className="zeit">
					{karte.rechts.art === 'offen' || !karte.rechts.zeit ? <span className="offen">offen</span> : <>{karte.rechts.art === 'fruehestens' && <small>frühestens</small>}{uhr(karte.rechts.zeit)}</>}
				</div>
				{karte.unter && <div className="leise">{karte.unter}</div>}
				{karte.planB && <div className="falls">{karte.planB}</div>}
				{karte.fallsFrei && <div className="falls">{karte.fallsFrei}</div>}
				{karte.tendenz && <div className="leise">{karte.tendenz === 'wächst' ? 'Verspätung steigt' : 'Verspätung sinkt'}</div>}
				{(alter > ALT_MS || fehler) && <div className="spaet">Stand {uhr(lage.zeit)}{fehler ? ', neuere Daten ließen sich nicht laden' : ''}</div>}
			</div>

			{lage.hinweise.map((h, i) => <p className="karte warnung" key={i}>{h}</p>)}

			{ansicht.voll && ticket}

			<h2>Aktueller Plan</h2>
			<div className="karte">
				{lage.plan.map((p, i) => {
					const {imPlan, vermerk, fahrt} = anzeige.abschnitte[i];
					return (
						<div key={i} className={imPlan ? '' : 'nicht-im-plan'}>
							{vermerk && <div className="vermerk">{vermerk}</div>}
							<Zug p={p} jetzt={new Date(lage.zeit)} dticket={dticket} link={`/reise/${id}/halt/${i}`} tendenzen={tendenzen[i]}
								imPlan={imPlan} fahrt={fahrt ? fortschritt(p.halte, jetzt) : null} />
							{imPlan && p.umstieg && <Umstieg u={p.umstieg} zeile={umstiegZeile(lage, i)} />}
							{i === anzeige.bruch && anzeige.vorschlag && <p className="vorschlag">{anzeige.vorschlag}</p>}
						</div>
					);
				})}
			</div>

			{lage.gebucht && <Gebucht g={lage.gebucht} id={id} jetzt={new Date(lage.zeit)} dticket={dticket} />}

			{!ansicht.voll && ticket}

			<Einstiege reise={reise} />

			<h2 id="alternativen">Alternativen</h2>
			{lage.suchpause && <p className="karte warnung">{suchpauseText(lage)}</p>}
			{!lage.alternativen.length && <p className="karte leise">{(lage.inGefahr ?? lage.ankunft.geplatzt) ? 'Keine Weiterfahrt gefunden.' : 'Keine schnellere Verbindung. Du bist richtig unterwegs.'}</p>}
			{nachAusstieg(lage.alternativen).map((g) => (
				<section key={g.ausstieg.id ?? g.ausstieg.name}>
					<h3>Aussteigen in {g.ausstieg.name}</h3>
					{g.optionen.map((o) => <Alternative key={o.id} o={o} reiseId={id} plan={lage.ankunft.plan} />)}
				</section>
			))}
			{(lage.weitere ?? []).length > 0 && (
				<details className="weitere">
					<summary>Alle Verbindungen anzeigen ({lage.weitere.length})</summary>
					{nachAusstieg(lage.weitere).map((g) => (
						<section key={g.ausstieg.id ?? g.ausstieg.name}>
							<h3>Aussteigen in {g.ausstieg.name}</h3>
							{g.optionen.map((o) => <Alternative key={o.id} o={o} reiseId={id} plan={lage.ankunft.plan} />)}
						</section>
					))}
				</details>
			)}

			<h2>Mehr</h2>
			<NeuBerechnen id={id} stand={uhr(lage.zeit)} />
			<nav className="liste" aria-label="Mehr zur Reise">
				<Link href={`/reise/${id}/rueckblick`}><span><strong>Verlauf</strong><span className="leise">Verspätungskurve, Entscheidungen, Entschädigung</span></span><WeiterSymbol /></Link>
				<Link href={`/reise/${id}/ticket`}><span><strong>Ticket ändern</strong><span className="leise">Züge auf dem Ticket, Spar- oder Flexpreis</span></span><WeiterSymbol /></Link>
			</nav>
			<Leiste aktiv="reisen" leise />
		</>
	);
}
