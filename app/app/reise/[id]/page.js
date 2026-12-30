// Der Hauptbildschirm: Ankunft, Ticketstatus, aktueller Plan, Alternativen.
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {ohneZugbindung} from '../../../lib/ticket.js';
import {verlangt} from '../../../lib/zugang.js';
import {reiseLaden, letzteLagen, hatDeutschlandticket, haltWerteSeit} from '../../../lib/speicher.js';
import {haltTendenzen, fortschritt} from '../../../lib/halt.js';
import {Einstiege, Angehaengt} from './anhaengen/einstiege.js';
import {runde} from '../../../lib/runde.js';
import {fuerDichBeendet} from '../../../lib/gebucht.js';
import {sichtbareLage, BEOBACHTUNG_VORLAUF_MS, nachAusstieg} from '../../../lib/lage.js';
import {vorabendGilt} from '../../../lib/vorabend.js';
import {zurueckAnbieten} from '../../../lib/woanders.js';
import {uhr, tag} from '../../../lib/zeit.js';
import {artText, istStadt, satz, woerter} from '../../../lib/verkehr.js';
import {Ampel, Abweichung, Zeit, Quelle, Versatz, Umstieg} from '../../teile.js';
import {ankunftsKarte, empfehlung, zugbindungZeilen, ticketZustand, ticketAnsicht, ohneBeantworteteFrage, suchpauseText, handlung, umstiegZeile, planAnzeige, alternativenLeer, alternativeZeilen, frageAnsicht, zugFehltZeile, antwortZeile, nachErlaubnis, gesperrtTitel, ausstiegZeit, standZeile, quelleAmHalt, nurBisBahnhof, zwischenhalteText, WOANDERS_KNOPF} from '../../../lib/deutung.js';
import Auffrischen from '../../auffrischen.js';
import Ziehen from '../../ziehen.js';
import Aufklapper from '../../aufklapper.js';
import NeuBerechnen from './neuberechnen.js';
import {Kopf, Leiste, PfeilSymbol, WeiterSymbol} from '../../rahmen.js';
import {nehmenAktion, ohneLetzteMeileAktion, zurueckAktion, antwortAktion, antwortAendernAktion, zugEintippenAktion} from '../../aktionen.js';
import {ReiseLoeschen} from '../../loeschen.js';
import {Handschalter} from '../../schalter.js';
import {Knopf} from '../../knopf.js';
import {Formular} from '../../aktion.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Beim Öffnen wird neu gerechnet, wenn die letzte Lage älter ist als das hier.
const FRISCH_MS = 60_000;

// „ab …“ oder „an …“ eines Zugs: im aktuellen Plan öffnet die ganze Zeile den Halt als Blatt.
// scroll={false} an allen Halt-Links: Die Reise bleibt stehen. Sonst bliebe Next mit dem Scrollen auf den Inhalt
// des Blatts hängen (beim Öffnen ist das <dialog> noch zu) und holte es beim nächsten Auffrischen nach.
const HaltZeile = ({href, children}) => href
	? <Link className="halt haltzeile" href={href} scroll={false}><span>{children}</span><WeiterSymbol /></Link>
	: <span className="halt">{children}</span>;
const PFEIL = {steigt: ['hoch', 'Prognose steigt'], sinkt: ['runter', 'Prognose sinkt']};
const Pfeil = ({r}) => PFEIL[r] ? <span className={`pfeil ${r}`} title={PFEIL[r][1]} role="img" aria-label={PFEIL[r][1]}><PfeilSymbol richtung={PFEIL[r][0]} /></span> : null;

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
			{f.naechster && <div className="fahrt-text">nächster Halt <strong>{f.naechster.name}</strong>, an {uhr(f.naechster.zeit)}</div>}
		</div>
	);
}

// Der Fußweg vom letzten Ausstieg zum Ziel der Reise.
const FussDanach = ({a}) => a.fussDanachMin > 0 ? <span className="halt leise">dann {a.fussDanachMin} min zu Fuß</span> : null;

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
			<HaltZeile href={haltLink(0)}>ab <Zeit plan={p.planAb} ist={p.ab} /> {p.von.name}{p.gleisAb ? `, Gleis ${p.gleisAb}` : ''}</HaltZeile>
			<HaltZeile href={haltLink((p.halte?.length ?? 1) - 1)}>an <Zeit plan={p.planAn} ist={p.an} /> {p.nach.name}{p.gleisAn ? `, Gleis ${p.gleisAn}` : ''}</HaltZeile>
			{p.haltFehlt && <span className="halt fehlt-text">{satz(`${istStadt(p) ? `Laut Transitous hält ${woerter(p.zug).der}` : 'Laut Bahn hält der Zug'} nicht in ${p.nach.name}.${p.ersatz ? ` Letzter Halt davor: ${p.ersatz.name}.` : ''}`)}</span>}
			{!p.gefunden && <span className="halt">Keine Live-Daten zu {istStadt(p) ? woerter(p.zug).wort === 'Bus' ? 'diesem Bus' : 'dieser Bahn' : 'diesem Zug'}, gezeigt ist der Fahrplan.</span>}
			<Halteliste halte={p.halte} richtung={p.richtung} jetzt={jetzt} haltLink={haltLink} tendenzen={tendenzen} />
			<FussDanach a={p} />
		</div>
	);
}

// Der aufklappbare Laufweg eines Zugs: alle Halte mit Zeit, Quelle und Gleis. haltLink und tendenzen nur im Plan.
function Halteliste({halte, richtung, jetzt, haltLink = () => null, tendenzen = []}) {
	if (!(halte?.length > 2)) return null;
	return (
		<Aufklapper className="halt strecke" titel={zwischenhalteText(halte.length - 2, richtung)}>
			<ol>
				{halte.map((h, i) => {
					const href = haltLink(i);
					const zeile = (
						<>
							<span className="uhr"><Zeit plan={h.plan} ist={h.zeit} /><Quelle q={quelleAmHalt(h)} /></span>
							<span>{h.name}{h.ausfall ? ' (Halt entfällt)' : ''}{new Date(h.zeit) > jetzt && <Pfeil r={tendenzen[i]} />}{h.gleis ? <span className="leise"> · Gl. {h.gleis}</span> : null}</span>
						</>
					);
					return (
						<li key={i} className={h.ausfall ? 'entfaellt' : new Date(h.zeit) <= jetzt ? 'vorbei' : ''}>
							{href ? <Link className="haltzeile" href={href} scroll={false}>{zeile}<WeiterSymbol /></Link> : zeile}
						</li>
					);
				})}
			</ol>
		</Aufklapper>
	);
}

// Woher eine Zeit einer Alternative stammt; alte Optionen ohne Angabe: nur die Abfahrt laut Bahn.
const quelleAb = (a) => a.quelle?.ab ?? (a.quelleAb === 'bahn' ? 'db' : null);

function Alternative({o, reiseId, lage, jetzt}) {
	const {pillen, grund, knopf, ausstieg, an, versatzMin, fuss, details, eigen, auch} = alternativeZeilen(o, lage);
	return (
		<details className={`karte klappe${o.erlaubt ? '' : ' gesperrt'}`}>
			<summary>
				<div className="zeile">
					<span><strong className="gross">{an}</strong> <Versatz min={versatzMin} /></span>
					<span className="rechts">{pillen.map((x) => <span key={x.text} className={`ampel ${x.farbe}`}>{x.text}</span>)}<span className="klappe-zeichen" aria-hidden="true"><WeiterSymbol /></span></span>
				</div>
				{/* Warum nicht erlaubt, steht zuerst; ein Vermerk an einer erlaubten unten. */}
				{!o.erlaubt && <div className="leise">{grund}</div>}
				{/* Erlaubte stehen unter der Überschrift ihres Ausstiegs, nicht erlaubte nennen ihn hier. */}
				<div className="weg">
					{ausstieg && `${ausstieg}: `}
					{o.abschnitte.map((a, i) => <span key={i}>{i > 0 && ', dann '}<Zeit plan={a.planAb} ist={a.ab} /><Quelle q={quelleAb(a)} /> <strong>{a.zug}</strong></span>)}{fuss}
				</div>
				{o.dankVerspaetungMin != null && <div className="knapp-text">Nur dank {o.dankVerspaetungMin} min Verspätung erreichbar, laut Fahrplan schon weg</div>}
				<div className="leise">{details}</div>
				{auch.map((x) => <div key={x.id}>{x.text}</div>)}
				{o.erlaubt && grund && <div className={o.ersetzt ? 'knapp-text' : 'leise'}>{grund}</div>}
			</summary>
			<p className="eigen">{eigen}</p>
			{o.abschnitte.map((a, i) => {
				const gleis = (h) => h?.gleis ? `, Gleis ${h.gleis}` : '';
				return (
					<div className="zug" key={i}>
						<span className="name">{a.zug} <span className="leise">{artText(a)}</span></span>
						{/* Wie im Plan: Ohne Echtzeit nicht „pünktlich“ behaupten. Alte Optionen ohne Angabe: leer. */}
						<span className="zeiten">{a.echtzeit === undefined ? null : a.echtzeit
							? <><Abweichung min={a.verspAb} /><Quelle q={a.quelle.ab} /></>
							: <span className="leise">ohne Echtzeit</span>}</span>
						<span className="halt">ab <Zeit plan={a.planAb} ist={a.ab} /><Quelle q={quelleAb(a)} /> {a.von.name}{gleis(a.halte?.[0])}</span>
						<span className="halt">an <Zeit plan={a.planAn} ist={a.an} /><Quelle q={a.quelle?.an} /> {a.nach.name}{gleis(a.halte?.at(-1))}</span>
						<Halteliste halte={a.halte} richtung={a.richtung} jetzt={jetzt} />
						<FussDanach a={a} />
					</div>
				);
			})}
			<Formular action={nehmenAktion.bind(null, reiseId, o.id)}><Knopf className={knopf.zweit ? 'breit zweit' : 'breit'}>{knopf.text}</Knopf></Formular>
			{auch.map((x) => <Formular key={x.id} action={nehmenAktion.bind(null, reiseId, x.id)}><Knopf className="breit zweit">{x.knopf}</Knopf></Formular>)}
		</details>
	);
}

// Erlaubte nach Ausstieg gruppiert, darunter die nicht erlaubten ohne Gruppen. leer steht zwischen beiden.
function Liste({optionen, reiseId, lage, jetzt, leer = null}) {
	const {erlaubt, gesperrt} = nachErlaubnis(optionen);
	const karte = (o) => <Alternative key={o.id} o={o} reiseId={reiseId} lage={lage} jetzt={jetzt} />;
	return (
		<>
			{nachAusstieg(erlaubt).map((g) => (
				<section key={g.ausstieg.id ?? g.ausstieg.name}>
					<h3 className="ausstieg"><span>Aussteigen in {g.ausstieg.name}</span>{ausstiegZeit(g.optionen[0]) && <span className="da">{ausstiegZeit(g.optionen[0])}</span>}</h3>
					{g.optionen.map(karte)}
				</section>
			))}
			{leer && <p className="karte leise">{leer}</p>}
			{gesperrt.length > 0 && (
				<section>
					<h3>{gesperrtTitel(lage.ticket, gesperrt.map((o) => o.vermerk))}</h3>
					{gesperrt.map(karte)}
				</section>
			)}
		</>
	);
}

// Die gebuchte Verbindung, wenn eine Alternative gewählt wurde: zum Vergleich, mit Live-Daten, und der Weg zurück.
// anbieten: Nach „Ich bin woanders“ entfällt der Weg zurück, wenn der gebuchte Zug nicht dort abfährt, wo man ist.
function Gebucht({g, id, jetzt, dticket, anbieten}) {
	return (
		<details className="gebucht">
			<summary className="zeile-auf">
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
			{anbieten && (g.zurueck
				? <Formular action={zurueckAktion.bind(null, id)}><Knopf className="zweit">Zurück zur gebuchten Verbindung</Knopf></Formular>
				: <p className="leise">Zurück geht nicht mehr: {g.grund}</p>)}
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
			{!ohneZugbindung(t) && zustand !== 'pruefen' && <Handschalter id={id} an={!!t.handschalter} />}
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
			) : ansicht.zielErreicht || ohneZugbindung(t) ? (
				<div className="karte">{ansicht.zeile}</div>
			) : (
				<details className="ticket">
					<summary className="zeile-auf"><span>{ansicht.zeile}</span></summary>
					{inhalt}
				</details>
			)}
		</>
	);
}

export default async function Reise({params, searchParams}) {
	const person = await verlangt();
	const {id} = await params;
	// Nach einem eingetippten Zug ohne Treffer: die Eingabe, für den Satz über den Alternativen.
	const zugParam = (await searchParams)?.zug;
	let reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	if (reise.status === 'entwurf') redirect(`/reise/${id}/ticket`);
	if (fuerDichBeendet(reise)) redirect(`/reise/${id}/rueckblick`);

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
	const kopf = <Kopf titel={`${reise.start} – ${reise.ziel}`} zurueck={{href: '/', label: 'Zurück zu den Reisen'}} />;

	if (!lage) {
		const vorabend = vorabendGilt(reise);
		return (
			<>
				<Ziehen id={id} />
				{kopf}
				<p className="leise">{tag(reise.abfahrt)}</p>
				<div className="karte"><strong>Die Beobachtung beginnt um {uhr(new Date(beginn))}</strong>, zwei Stunden vor der Abfahrt.</div>
				{vorabend.length > 0 && (
					<div className="hinweis-kasten" role="status">
						{vorabend.map((p) => <div key={`${p.art}@${p.planAb}`}><strong>{p.text}.</strong></div>)}
						<div className="leise">Stand {tag(reise.zustand.vorabend.zeit)}, {uhr(reise.zustand.vorabend.zeit)}. Andere Verbindungen zeigt der DB Navigator schon jetzt, diese App sucht sie ab {uhr(new Date(beginn))}.</div>
					</div>
				)}
				{fehler && <p className="karte fehler">Die Daten ließen sich gerade nicht laden: {fehler}</p>}
				<h2>Plan</h2>
				<div className="karte">
					{reise.abschnitte.map((a, i) => (
						<div className="zug" key={i}>
							<span className="name">{a.zug}<Angehaengt zug={a} dticket={dticket} /></span><span className="zeiten" />
							<span className="halt">ab {uhr(a.planAb)} {a.von.name}{a.gleisAb ? `, Gleis ${a.gleisAb}` : ''}</span>
							<span className="halt">an {uhr(a.planAn)} {a.nach.name}{a.gleisAn ? `, Gleis ${a.gleisAn}` : ''}</span>
							<FussDanach a={a} />
						</div>
					))}
				</div>
				<Einstiege reise={reise} />
				<nav className="liste" aria-label="Mehr zur Reise">
					<Link href={`/reise/${id}/ticket`}><span><strong>Ticket ändern</strong><span className="leise">Ticketart und Züge auf dem Ticket</span></span><WeiterSymbol /></Link>
				</nav>
				<ReiseLoeschen id={id} />
				<Leiste aktiv="reisen" />
			</>
		);
	}

	const stand = standZeile(lage.zeit, jetzt, fehler);
	const karte = ankunftsKarte(lage);
	const offen = karte.rechts.art === 'offen' || !karte.rechts.zeit;
	// Voll steht die Ticketkarte über dem Plan, sonst darunter.
	const ansicht = ticketAnsicht(lage);
	const ticket = <Ticket id={id} t={lage.ticket} ansicht={ansicht} bindung={zugbindungZeilen(lage)} />;
	const rat = empfehlung(lage);
	const anzeige = planAnzeige(lage);
	const tun = handlung(lage);
	const kuerzen = nurBisBahnhof(lage);
	const frage = lage.frage && frageAnsicht(lage.frage);
	const leer = alternativenLeer(lage);
	const zugFehlt = zugFehltZeile(lage, zugParam);
	const gemerkt = antwortZeile(reise.zustand, lage);
	// Pfeile an den Halten: Prognose dieser Runde gegen die von vor rund einer Viertelstunde.
	const lageMs = new Date(lage.zeit).getTime();
	const alt = await haltWerteSeit(id, lageMs - 25 * 60000).catch(() => []);
	const tendenzen = lage.plan.map((p) => p.tripId && p.halte?.length ? haltTendenzen(alt, p.tripId, p.halte, lageMs) : []);
	return (
		<>
			<Auffrischen />
			<Ziehen id={id} />
			{kopf}
			{/* Ein Block für beide Formen: Der Absatz mit role="status" bleibt dasselbe Element, so wird Neues angesagt. */}
			{(frage || rat.text) && (
				<section aria-label="Empfehlung">
					<div className={frage ? 'empfehlung hinweis-kasten frage' : 'empfehlung'}>
						<p className="empfehlung-text" role="status">{frage ? frage.text : rat.text}</p>
						{frage ? (
							<>
								{frage.kontext && <p className="leise">{frage.kontext}</p>}
								<Formular action={antwortAktion.bind(null, id, lage.frage.schluessel)}>
									<div className="antworten">
										<Knopf name="antwort" value="ja">{frage.ja}</Knopf>
										<Knopf className="zweit" name="antwort" value="nein">{frage.nein}</Knopf>
									</div>
								</Formular>
								<Formular key={lage.frage.schluessel} className="zug-eingabe" action={zugEintippenAktion.bind(null, id, lage.frage.schluessel)}>
									<input name="zug" type="text" inputMode="text" autoComplete="off" autoCapitalize="characters" enterKeyHint="go"
										placeholder={frage.feld} aria-label={frage.feldLabel} maxLength={40} />
									<Knopf className="zweit">{frage.uebernehmen}</Knopf>
								</Formular>
							</>
						) : (
							<>
								{rat.zusatz && <p className="empfehlung-zusatz">{rat.zusatz}</p>}
								{tun && <Formular action={nehmenAktion.bind(null, id, tun.optionId)}><Knopf className={tun.zweit ? 'breit zweit' : 'breit'}>{tun.text}</Knopf></Formular>}
								{kuerzen && <Formular action={ohneLetzteMeileAktion.bind(null, id)}><Knopf className="breit zweit">{kuerzen}</Knopf></Formular>}
								{gemerkt && <p className="antwort-zeile leise">{gemerkt.text}</p>}
								{gemerkt?.aendern && <Formular action={antwortAendernAktion.bind(null, id, gemerkt.schluessel)}><Knopf className="textknopf">Ändern</Knopf></Formular>}
							</>
						)}
					</div>
				</section>
			)}
			<section aria-label="Ankunft">
				<div className={`karte ankunft ${karte.kopf.farbe}`}>
					<div className="zeile kopfzeile">
						<small>Ankunft {reise.ziel}</small>
						<small className={stand.alt ? 'spaet' : ''}>{stand.text}</small>
					</div>
					{karte.planZeile && (
						<div className="rechnung">
							{karte.planZeile.geplant && <div className="leise">{karte.planZeile.geplant}</div>}
							{karte.planZeile.abweichung && <div className={karte.planZeile.abweichung.art === 'spaet' ? 'spaet' : 'frueh'}>{karte.planZeile.abweichung.text}</div>}
						</div>
					)}
					<div className="zeit">
						{offen ? <span className="offen">offen</span> : <>{karte.rechts.art === 'fruehestens' && <small>frühestens</small>}{uhr(karte.rechts.zeit)}</>}
					</div>
					{karte.pille.wort && (
						<div className="stufe">
							<span className={`ampel ${karte.pille.farbe}`}>{karte.pille.wort}</span>
							{karte.pille.zusatz && <span className="leise">{karte.pille.zusatz}</span>}
						</div>
					)}
					{karte.unter && <div className="leise">{karte.unter}</div>}
					{karte.planB && <div className="falls">{karte.planB}</div>}
					{karte.fallsFrei && <div className="falls">{karte.fallsFrei}</div>}
					{karte.tendenz && <div className="leise">{karte.tendenz === 'wächst' ? 'Verspätung steigt' : 'Verspätung sinkt'}</div>}
					{stand.fehler && <div className="spaet">{stand.fehler}</div>}
				</div>
			</section>

			{lage.hinweise.map((h, i) => <p className="hinweis-kasten" key={i}>{h}</p>)}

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

			{lage.gebucht && <Gebucht g={lage.gebucht} id={id} jetzt={new Date(lage.zeit)} dticket={dticket} anbieten={zurueckAnbieten(reise, lage)} />}

			{!ansicht.voll && ticket}

			<Einstiege reise={reise} />

			<h2 id="alternativen">Alternativen</h2>
			{zugFehlt && <p className="leise">{zugFehlt}</p>}
			{lage.suchpause && <p className="hinweis-kasten">{suchpauseText(lage)}</p>}
			<Liste optionen={lage.alternativen ?? []} reiseId={id} lage={lage} jetzt={jetzt} leer={leer} />
			{(lage.weitere ?? []).length > 0 && (
				<details className="weitere">
					<summary className="zeile-auf"><span>Weitere Verbindungen ({lage.weitere.length})</span></summary>
					<Liste optionen={lage.weitere} reiseId={id} lage={lage} jetzt={jetzt} />
				</details>
			)}

			<h2>Mehr</h2>
			<NeuBerechnen id={id} stand={uhr(lage.zeit)} />
			<nav className="liste" aria-label="Mehr zur Reise">
				<Link href={`/reise/${id}/rueckblick`}><span><strong>Verlauf</strong><span className="leise">Verspätungskurve, Entscheidungen, Entschädigung</span></span><WeiterSymbol /></Link>
				<Link href={`/reise/${id}/ticket`}><span><strong>Ticket ändern</strong><span className="leise">Ticketart und Züge auf dem Ticket</span></span><WeiterSymbol /></Link>
			</nav>
			{/* Solange die Reise beobachtet wird: Von hier öffnet sich das Blatt (siehe @blatt), direkt die volle Seite. */}
			<p className="woanders-knopf"><Link className="textknopf" href={`/reise/${id}/woanders`} scroll={false}>{WOANDERS_KNOPF}</Link></p>
			<Leiste aktiv="reisen" />
		</>
	);
}
