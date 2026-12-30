// Züge vor den Start oder hinter das Ziel hängen: Bahnhof wählen, Verbindung antippen.
import {redirect} from 'next/navigation';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, hatDeutschlandticket, suchenZaehlen, suchenFrei} from '../../../../lib/speicher.js';
import {messen, verbindungen, halteSuchen, haltSuchen, gleicherHalt} from '../../../../lib/quellen.js';
import {verbindungAusSuche, danachSuchen, zusammen, pruefeVerbindung, schonAbgefahren, darf, ohneEnde, angehaengtAmEnde} from '../../../../lib/anhaengen.js';
import {nurNahverkehr} from '../../../../lib/ticket.js';
import {istFlix} from '../../../../lib/lage.js';
import {uhr, tag, minuten} from '../../../../lib/zeit.js';
import {planAnkunft} from '../../../../lib/meile.js';
import {istStadt} from '../../../../lib/verkehr.js';
import {fahrtenZeile, umstiegBeimAnhaengen, KONTINGENT_LEER} from '../../../../lib/deutung.js';
import {anhaengenAktion, entfernenAktion} from '../../../aktionen.js';
import {Kopf, Leiste} from '../../../rahmen.js';
import {HaltFeld} from './haltfeld.js';
import {Formular} from '../../../aktion.js';

export const dynamic = 'force-dynamic';

const ANZAHL = 6;
// Hinten kommen Verbindungen mit Bussen dazu: So viele zeigt die Seite höchstens.
const ANZAHL_DANACH = 8;

// Sucht die Verbindungen zum gewählten Bahnhof (danach auch zur Haltestelle, mit Bussen: danachSuchen) und behält nur die, die an die Reise passen.
async function suchen(reise, seite, halt, nurNah) {
	if (await suchenFrei() <= 0) return {fehler: KONTINGENT_LEER, liste: []};
	const danach = seite === 'danach';
	const jetzt = Date.now();
	// Hinten ab der Ankunft des letzten Zugs, aber nicht in der Vergangenheit: Wer am Umstieg wartet, will die nächsten Züge.
	const abZeit = new Date(Math.max(new Date(planAnkunft(reise.abschnitte.at(-1))).getTime(), jetzt)).toISOString();
	// Ohne gespeicherte Koordinaten des Ziels fehlte der Fußweg zum Bus: einmal nachschlagen, scheitert es, geht es ohne.
	const start = reise.zielHalt;
	const ort = danach && !start.ort ? await messen((signal) => haltSuchen(start.name, signal)).then((r) => r.ok && gleicherHalt(r.daten, start) ? r.daten.ort : null) : null;
	const antworten = await Promise.all(danach
		? danachSuchen(reise, halt, {nurNah, ort}).map((s) => messen((signal) => verbindungen(s.von, halt.id, abZeit, ANZAHL_DANACH, signal, s.optionen)))
		: [messen((signal) => verbindungen(halt.id, reise.startHalt.id, reise.abschnitte[0].planAb, ANZAHL, signal, {nurNah, ankunft: true}))]);
	await suchenZaehlen(antworten.length);
	// Ein Fehler 4xx heißt: Diesen Halt kennt die Auskunft nicht. Das ist kein Ausfall.
	const da = antworten.filter((r) => r.ok);
	if (!da.length) return {fehler: antworten.every((r) => r.status >= 400 && r.status < 500) ? null : 'Die Fahrplanauskunft antwortet gerade nicht.', liste: []};
	const liste = da.map((r) => r.daten
		.filter((v) => v.abschnitte.length && !v.abschnitte.some((a) => a.ausfall || istFlix(a.zug)))
		.filter((v) => !schonAbgefahren(v.abschnitte, jetzt))
		.filter((v) => !pruefeVerbindung(reise, seite, verbindungAusSuche(v.abschnitte))));
	return {fehler: null, liste: danach ? zusammen(liste, ANZAHL_DANACH) : liste[0]};
}

function Ergebnis({v, reise, seite, halt, aendern, gewaehlt}) {
	const erster = v.abschnitte[0], letzter = v.abschnitte.at(-1);
	const umstieg = seite === 'danach'
		? {min: minuten(erster.planAb, planAnkunft(reise.abschnitte.at(-1))), fuss: erster.fussMin, ort: reise.zielHalt.name}
		: {min: minuten(reise.abschnitte[0].planAb, letzter.planAn), ort: reise.startHalt.name};
	const umstiege = v.abschnitte.length - 1;
	return (
		<Formular className="karte ergebnis" action={anhaengenAktion.bind(null, reise.id, seite)}>
			<input type="hidden" name="verbindung" value={JSON.stringify(v.abschnitte.map(({halte, ...a}) => a))} />
			<input type="hidden" name="name" value={halt.name} />
			<input type="hidden" name="halt" value={halt.id} />
			<input type="hidden" name="ort" value={halt.ort ?? ''} />
			{aendern && <input type="hidden" name="aendern" value="1" />}
			<div className="zeile">
				<span><span className="gross">{uhr(erster.planAb)} – {uhr(planAnkunft(letzter))}</span></span>
				{gewaehlt ? <span className="plakette live">gewählt</span> : <button className="klein">{aendern ? 'Nehmen' : 'Anhängen'}</button>}
			</div>
			<div>{fahrtenZeile(v.abschnitte)}{v.abschnitte.some((a) => a.fern) && <span className="leise"> · mit Fernzug</span>}</div>
			<div className="leise">
				{umstiege === 0 ? 'ohne Umstieg' : umstiege === 1 ? '1 Umstieg' : `${umstiege} Umstiege`}
				{' · '}{umstiegBeimAnhaengen(umstieg.min, umstieg.fuss, umstieg.ort)}
			</div>
		</Formular>
	);
}

export default async function Anhaengen({params, searchParams}) {
	const person = await verlangt();
	const {id} = await params;
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	const p = await searchParams;
	const seite = p.seite === 'davor' ? 'davor' : 'danach';
	const zurueck = reise.status === 'entwurf' ? `/reise/${id}/ticket` : `/reise/${id}`;
	const aendern = p.aendern === '1';
	const d = darf(reise);
	const erlaubt = aendern ? d[seite === 'davor' ? 'aendernDavor' : 'aendernDanach'] : d[seite];
	// Beim Ändern wird ab der Reise ohne das angehängte Stück gesucht.
	const basis = aendern && erlaubt ? ohneEnde(reise, seite) : reise;
	const n = aendern && erlaubt ? angehaengtAmEnde(reise.abschnitte, seite) : 0;
	const stueck = seite === 'danach' ? reise.abschnitte.slice(reise.abschnitte.length - n) : reise.abschnitte.slice(0, n);
	const folge = (zuege) => zuege.map((a) => a.tripId).join('+');
	// Mit dem Ticket „Nur Nahverkehr“ gibt es nichts zu wählen.
	const nahTicket = nurNahverkehr(reise);
	const nurNah = nahTicket ? true : p.s ? p.nah === '1' : await hatDeutschlandticket(person);

	// Getippt, aber keinen Vorschlag gewählt: der erste Treffer zählt.
	let halt = p.halt ? {id: String(p.halt), name: String(p.name || p.text || ''), ort: String(p.ort || '')} : null;
	// Ändern ohne eigene Eingabe: das bisherige Ende ist vorbelegt, gesucht wird sofort.
	if (aendern && erlaubt && !halt && !p.s) {
		const ende = seite === 'danach' ? reise.zielHalt : reise.startHalt;
		halt = {id: ende.id, name: ende.name, ort: ende.ort ?? ''};
	}
	const text = String(p.text || '').trim().slice(0, 80);
	if (!halt && p.s && text.length >= 2) {
		const r = await messen((signal) => halteSuchen(text, signal));
		if (r.ok && r.daten[0]) halt = r.daten[0];
	}
	const ergebnis = erlaubt && halt ? await suchen(basis, seite, halt, nurNah) : null;

	// Hinter einem Bus sucht die Seite keine Züge mehr.
	const nurBus = seite === 'danach' && istStadt(basis.abschnitte.at(-1));
	const titel = aendern ? (seite === 'davor' ? 'Vorn ändern' : 'Hinten ändern') : seite === 'davor' ? 'Davor anhängen' : 'Danach anhängen';
	return (
		<>
			<Kopf titel={titel} zurueck={{href: zurueck, label: 'Zurück zur Reise'}} />
			<p className="leise">
				{seite === 'danach'
					? <>Ab <strong>{basis.zielHalt.name}</strong>, frühestens {uhr(planAnkunft(basis.abschnitte.at(-1)))} am {tag(planAnkunft(basis.abschnitte.at(-1)))}</>
					: <>Bis <strong>{basis.startHalt.name}</strong>, spätestens {uhr(basis.abschnitte[0].planAb)} am {tag(basis.abschnitte[0].planAb)}</>}
			</p>
			{p.fehler && <p className="karte fehler">{String(p.fehler).slice(0, 200)}</p>}
			{!erlaubt
				? <p className="karte">{aendern ? 'Das angehängte Stück fährt schon.' : seite === 'davor' ? 'Der erste Zug ist schon abgefahren. Vorn lässt sich nichts mehr anhängen.' : 'Die Reise ist beendet.'}</p>
				: (
					<form className="karte suche" method="get">
						<input type="hidden" name="seite" value={seite} />
						<input type="hidden" name="s" value="1" />
						{aendern && <input type="hidden" name="aendern" value="1" />}
						<HaltFeld key={halt?.id ?? 'leer'} name={halt?.name ?? text} halt={halt?.id ?? ''} ort={halt?.ort ?? ''}
							beschriftung={seite === 'danach' ? 'Neues Ziel' : 'Neuer Start'} platzhalter={seite === 'danach' ? 'Bahnhof oder Haltestelle' : 'Bahnhof'} />
						{!nurBus && nahTicket && <p className="leise">Gesucht wird nur Nahverkehr, wie bei deinem Ticket.</p>}
						{!nurBus && !nahTicket && <label className="wahl"><input type="checkbox" name="nah" value="1" defaultChecked={nurNah} /><span>Nur Nahverkehr (Deutschlandticket)</span></label>}
						{nurBus && <p className="leise">Nach einem Bus, einer Straßenbahn oder U-Bahn geht es nur noch damit weiter, nicht mehr mit dem Zug.</p>}
						<p><button>Suchen</button></p>
					</form>
				)}
			{p.s && erlaubt && !halt && <p className="karte leise">{text.length >= 2 ? seite === 'danach' ? 'Keinen Bahnhof und keine Haltestelle mit diesem Namen gefunden.' : 'Keinen Bahnhof mit diesem Namen gefunden.' : 'Bitte einen Bahnhof eingeben.'}</p>}
			{ergebnis && (
				<>
					<h2>Verbindungen{halt.name ? ` ${seite === 'danach' ? 'nach' : 'ab'} ${halt.name}` : ''}</h2>
					{ergebnis.fehler && <p className="karte fehler">{ergebnis.fehler}</p>}
					{!ergebnis.fehler && !ergebnis.liste.length && <p className="karte leise">Keine passende Verbindung gefunden.</p>}
					{ergebnis.liste.map((v, i) => <Ergebnis key={i} v={v} reise={basis} seite={seite} halt={halt} aendern={aendern}
						gewaehlt={aendern && folge(v.abschnitte) === folge(stueck)} />)}
				</>
			)}
			{aendern && erlaubt && (
				<Formular action={entfernenAktion.bind(null, id, seite)}><p><button className="zweit klein">Angehängtes Stück entfernen</button></p></Formular>
			)}
			<Leiste aktiv="reisen" />
		</>
	);
}
