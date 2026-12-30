// Der Hauptbildschirm: was zu tun ist, Ankunft, die Strecke mit Umstiegen und Auswegen, Ticket, weitere Alternativen.
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {ohneZugbindung} from '../../../lib/ticket.js';
import {verlangt} from '../../../lib/zugang.js';
import {reiseLaden, letzteLagen, hatDeutschlandticket, haltWerteSeit} from '../../../lib/speicher.js';
import {haltTendenzen} from '../../../lib/halt.js';
import {Einstiege, Angehaengt} from './anhaengen/einstiege.js';
import {runde} from '../../../lib/runde.js';
import {fuerDichBeendet} from '../../../lib/gebucht.js';
import {sichtbareLage, BEOBACHTUNG_VORLAUF_MS, nachAusstieg} from '../../../lib/lage.js';
import {vorabendGilt} from '../../../lib/vorabend.js';
import {zurueckAnbieten} from '../../../lib/woanders.js';
import {uhr, tag} from '../../../lib/zeit.js';
import {strecke, streckeGeplant, verbindung} from '../../../lib/strecke.js';
import {ankunftsKarte, ankunftZeilen, empfehlung, zugbindungZeilen, ticketZustand, ticketAnsicht, ohneBeantworteteFrage, suchpauseText, handlung, alternativenRest, frageAnsicht, zugFehltZeile, antwortZeile, nachErlaubnis, gesperrtTitel, ausstiegZeit, standZeile, nurBisBahnhof, zusammen, WOANDERS_KNOPF} from '../../../lib/deutung.js';
import {Versatz, Umstieg} from '../../teile.js';
import {Strecke, Verbindung, Zugzeile} from '../../strecke.js';
import Auffrischen from '../../auffrischen.js';
import Ziehen from '../../ziehen.js';
import NeuBerechnen from './neuberechnen.js';
import {Kopf, Leiste, WeiterSymbol} from '../../rahmen.js';
import {nehmenAktion, ohneLetzteMeileAktion, zurueckAktion, antwortAktion, antwortAendernAktion, zugEintippenAktion} from '../../aktionen.js';
import {ReiseLoeschen} from '../../loeschen.js';
import {Handschalter} from '../../schalter.js';
import {Knopf} from '../../knopf.js';
import {Formular} from '../../aktion.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Beim Öffnen wird neu gerechnet, wenn die letzte Lage älter ist als das hier.
const FRISCH_MS = 60_000;

// Erlaubte nach Ausstieg gruppiert, darunter die nicht erlaubten ohne Gruppen. leer steht zwischen beiden.
function Verbindungen({optionen, lage, jetzt, knoepfe, leer = null}) {
	const {erlaubt, gesperrt} = nachErlaubnis(optionen);
	const zeile = (o) => <Verbindung key={o.id} {...verbindung(o, lage)} jetzt={jetzt} knoepfe={knoepfe} anker />;
	return (
		<>
			{nachAusstieg(erlaubt).map((g) => (
				<section className="verbindungen" key={g.ausstieg.id ?? g.ausstieg.name}>
					<h3 className="ausstieg"><span>Aussteigen in {g.ausstieg.name}</span>{ausstiegZeit(g.optionen[0]) && <span>{ausstiegZeit(g.optionen[0])}</span>}</h3>
					{g.optionen.map(zeile)}
				</section>
			))}
			{leer && <p className="leise">{leer}</p>}
			{gesperrt.length > 0 && (
				<section className="verbindungen">
					<h3>{gesperrtTitel(lage.ticket, gesperrt.map((o) => o.vermerk))}</h3>
					{gesperrt.map(zeile)}
				</section>
			)}
		</>
	);
}

// Die gebuchte Verbindung, wenn eine Alternative gewählt wurde: zum Vergleich, mit Live-Daten, und der Weg zurück.
// anbieten: Nach „Ich bin woanders“ entfällt der Weg zurück, wenn der gebuchte Zug nicht dort abfährt, wo man ist.
function Gebucht({g, id, jetzt, etikett, anbieten}) {
	return (
		<details className="gebucht">
			<summary className="zeile-auf">
				<span><strong>Gebuchte Verbindung</strong> {g.fahrbar
					? <span className="leise">an {uhr(g.ankunft)}, <Versatz min={g.abweichungMin} /></span>
					: <span className="stoerung">nicht mehr fahrbar</span>}</span>
			</summary>
			{g.zuege.map((p, i) => (
				<div key={i} className={p.imPlan ? '' : 'nicht-im-plan'}>
					{!p.imPlan && <div className="vermerk">{p.bis ? `nur noch bis ${p.bis} im Plan` : 'nicht mehr im Plan'}</div>}
					<Zugzeile p={p} jetzt={jetzt} etikett={etikett} zeiten fuss />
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
// Steht das Ticket über der Strecke, sind die Zahlen zugeklappt: Darunter kommt der Umstieg, auf den es ankommt.
function TicketInhalt({id, t, zustand, bindung, kurz = false}) {
	const zahlen = bindung && (
		<>
			<dl className="werte">
				{[bindung.deine, ...(bindung.bahnFehlt ? [] : [bindung.bahn])].map((w) => <div key={w.label}><dt>{w.label}</dt><dd>{w.wert}</dd></div>)}
			</dl>
			{bindung.bahnFehlt && <div className="leise">{bindung.bahnFehlt}</div>}
			<div className="leise">{bindung.erklaerung}</div>
		</>
	);
	return (
		<>
			{t.grund && <div className="leise">{t.grund}</div>}
			{zustand === 'pruefen' && <Handschalter id={id} an={!!t.handschalter} bitte="Einschalten, wenn der DB Navigator bei deiner Verbindung „Zugbindung aufgehoben“ zeigt." />}
			{kurz && zahlen ? <details><summary className="zeile-auf"><span>So wird gerechnet</span></summary>{zahlen}</details> : zahlen}
			{!ohneZugbindung(t) && zustand !== 'pruefen' && <Handschalter id={id} an={!!t.handschalter} />}
		</>
	);
}

// Das Ticket: ausführlich, nur wenn es zählt; sonst eine Zeile, zum Aufklappen, wenn es darunter etwas zu sehen gibt.
function Ticket({id, t, ansicht, bindung}) {
	const zustand = ticketZustand(t);
	const inhalt = <TicketInhalt id={id} t={t} zustand={zustand} bindung={bindung} kurz={ansicht.voll} />;
	if (ansicht.voll) {
		return (
			<section className="ticket" aria-label="Ticket">
				<p className="ticket-kopf"><strong>{ansicht.zeile}</strong>{zustand === 'aufgehoben' && <span>Fernzüge frei</span>}</p>
				{inhalt}
			</section>
		);
	}
	if (ansicht.zielErreicht || ohneZugbindung(t)) return <p className="zeile-fest">{ansicht.zeile}</p>;
	return (
		<details className="ticket">
			<summary className="zeile-auf"><span><strong>{zusammen(ansicht.zeile)}</strong></span></summary>
			{inhalt}
		</details>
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
	const kopf = (stand) => <Kopf titel={`${reise.start} – ${reise.ziel}`} zurueck={{href: '/', label: 'Zurück zu den Reisen'}} stand={stand} />;
	const etikett = (p) => <Angehaengt zug={p} dticket={dticket} />;

	if (!lage) {
		const vorabend = vorabendGilt(reise);
		const start = uhr(new Date(beginn));
		return (
			<>
				<Ziehen id={id} />
				{kopf(null)}
				<section className="ansage" aria-label="Stand">
					{vorabend.length > 0 ? (
						<>
							<p className="satz" role="status">{zusammen(vorabend.map((p) => `${p.text}.`).join(' '))}</p>
							<p className="leise">Stand {tag(reise.zustand.vorabend.zeit)}, {uhr(reise.zustand.vorabend.zeit)}. Andere Verbindungen zeigt der DB Navigator schon jetzt, diese App sucht sie ab {start}.</p>
							<p>Die Beobachtung beginnt um {start}, zwei Stunden vor der Abfahrt.</p>
						</>
					) : (
						<>
							<p className="satz">Die Beobachtung beginnt um {start}</p>
							<p className="leise">Zwei Stunden vor der Abfahrt, {tag(reise.abfahrt)}</p>
						</>
					)}
				</section>
				{fehler && <p className="hinweis-kasten stoerung">Die Daten ließen sich gerade nicht laden: {fehler}</p>}
				<Strecke zeilen={streckeGeplant(reise.abschnitte)} titel="Plan" jetzt={jetzt} etikett={etikett} />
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
	const karte = ankunftsKarte(lage), ankunft = ankunftZeilen(lage);
	// Ausführlich steht das Ticket über der Strecke, sonst als Zeile darunter.
	const ansicht = ticketAnsicht(lage);
	const ticket = <Ticket id={id} t={lage.ticket} ansicht={ansicht} bindung={zugbindungZeilen(lage)} />;
	const rat = empfehlung(lage);
	const tun = handlung(lage);
	const kuerzen = nurBisBahnhof(lage);
	const frage = lage.frage && frageAnsicht(lage.frage);
	const zugFehlt = zugFehltZeile(lage, zugParam);
	const rest = alternativenRest(lage, {zugFehlt});
	const gemerkt = antwortZeile(reise.zustand, lage);
	// Pfeile an den Halten: Prognose dieser Runde gegen die von vor rund einer Viertelstunde.
	const lageMs = new Date(lage.zeit).getTime();
	const alt = await haltWerteSeit(id, lageMs - 25 * 60000).catch(() => []);
	const tendenzen = lage.plan.map((p) => p.tripId && p.halte?.length ? haltTendenzen(alt, p.tripId, p.halte, lageMs) : []);
	const knoepfe = (o, {knopf, auch}) => (
		<>
			<Formular action={nehmenAktion.bind(null, id, o.id)}><Knopf className={knopf.zweit ? 'breit zweit' : 'breit'}>{zusammen(knopf.text)}</Knopf></Formular>
			{auch.map((x) => <Formular key={x.id} action={nehmenAktion.bind(null, id, x.id)}><Knopf className="breit zweit">{x.knopf}</Knopf></Formular>)}
		</>
	);
	return (
		<>
			<Auffrischen />
			<Ziehen id={id} />
			{kopf(stand)}
			{/* Ein Block für beide Formen: Der Absatz mit role="status" bleibt dasselbe Element, so wird Neues angesagt. */}
			{(frage || rat.text) && (
				<section className="ansage" aria-label="Empfehlung">
					<p className="satz" role="status">{zusammen(frage ? frage.text : rat.text)}</p>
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
							{rat.zusatz && <p className="leise">{rat.zusatz}</p>}
							{tun && <Formular action={nehmenAktion.bind(null, id, tun.optionId)}><Knopf className={tun.zweit ? 'breit zweit' : 'breit'}>{zusammen(tun.text)}</Knopf></Formular>}
							{kuerzen && <Formular action={ohneLetzteMeileAktion.bind(null, id)}><Knopf className="breit zweit">{kuerzen}</Knopf></Formular>}
							{gemerkt && <p className="antwort-zeile leise">{gemerkt.text}</p>}
							{gemerkt?.aendern && <Formular action={antwortAendernAktion.bind(null, id, gemerkt.schluessel)}><Knopf className="textknopf">Ändern</Knopf></Formular>}
						</>
					)}
				</section>
			)}
			<section className="ankunft-oben" aria-label="Ankunft">
				<p className="ankunft-zeit">{ankunft.davor && <small>{ankunft.davor} </small>}{ankunft.zeit}</p>
				<p className="ankunft-ort"><strong>an {ankunft.ort}</strong>{ankunft.neben && <span>{zusammen(ankunft.neben)}</span>}</p>
				<div className="leise">
					{karte.unter && <p>{zusammen(karte.unter)}</p>}
					{karte.fallsFrei && <p>{karte.fallsFrei}</p>}
					{karte.tendenz && <p>{karte.tendenz === 'wächst' ? 'Verspätung steigt' : 'Verspätung sinkt'}</p>}
				</div>
				{stand.fehler && <p className="stoerung">{stand.fehler}</p>}
			</section>

			{lage.hinweise.map((h, i) => <p className="hinweis-kasten" key={i}>{h}</p>)}

			{ansicht.voll && ticket}

			<Strecke zeilen={strecke(lage, {ursprung: reise.planUrsprung, jetzt})} titel="Aktueller Plan" jetzt={jetzt}
				link={`/reise/${id}/halt`} tendenzen={tendenzen} etikett={etikett} knoepfe={knoepfe} />

			{lage.gebucht && <Gebucht g={lage.gebucht} id={id} jetzt={jetzt} etikett={etikett} anbieten={zurueckAnbieten(reise, lage)} />}

			{!ansicht.voll && ticket}

			{rest && (
				<>
					<h2 id="alternativen">{rest.titel}</h2>
					{zugFehlt && <p className="leise">{zugFehlt}</p>}
					{lage.suchpause && <p className="hinweis-kasten">{suchpauseText(lage)}</p>}
					<Verbindungen optionen={rest.alternativen} lage={lage} jetzt={jetzt} knoepfe={knoepfe} leer={rest.leer} />
					{lage.weitere?.length > 0 && (
						<details className="weitere">
							<summary className="zeile-auf"><span><strong>Weitere Verbindungen</strong> <span className="leise">{lage.weitere.length}</span></span></summary>
							<Verbindungen optionen={lage.weitere} lage={lage} jetzt={jetzt} knoepfe={knoepfe} />
						</details>
					)}
				</>
			)}

			<h2>Mehr</h2>
			<Einstiege reise={reise} />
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
