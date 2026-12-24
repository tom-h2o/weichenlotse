// Züge vor den Start oder hinter das Ziel hängen: Bahnhof wählen, Verbindung antippen.
import {redirect} from 'next/navigation';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, hatDeutschlandticket, suchenZaehlen} from '../../../../lib/speicher.js';
import {messen, verbindungen, halteSuchen} from '../../../../lib/quellen.js';
import {ausSuche, pruefeVerbindung, schonAbgefahren, darf, ohneEnde, angehaengtAmEnde} from '../../../../lib/anhaengen.js';
import {istFlix} from '../../../../lib/lage.js';
import {uhr, tag, minuten} from '../../../../lib/zeit.js';
import {anhaengenAktion, entfernenAktion} from '../../../aktionen.js';
import {Kopf, Leiste} from '../../../rahmen.js';
import {HaltFeld} from './haltfeld.js';

export const dynamic = 'force-dynamic';

const ANZAHL = 6;

// Sucht die Verbindungen zum gewählten Bahnhof und behält nur die, die an die Reise passen.
async function suchen(reise, seite, halt, nurNah) {
	const danach = seite === 'danach';
	const jetzt = Date.now();
	// Hinten ab der Ankunft des letzten Zugs, aber nicht in der Vergangenheit: Wer am Umstieg wartet, will die nächsten Züge.
	const abZeit = new Date(Math.max(new Date(reise.abschnitte.at(-1).planAn).getTime(), jetzt)).toISOString();
	const r = await messen((signal) => danach
		? verbindungen(reise.zielHalt.id, halt, abZeit, ANZAHL, signal, {nurNah})
		: verbindungen(halt, reise.startHalt.id, reise.abschnitte[0].planAb, ANZAHL, signal, {nurNah, ankunft: true}));
	await suchenZaehlen(1);
	// Ein Fehler 4xx heißt: Diesen Halt kennt die Auskunft nicht. Das ist kein Ausfall.
	if (!r.ok) return {fehler: r.status >= 400 && r.status < 500 ? null : 'Die Fahrplanauskunft antwortet gerade nicht.', liste: []};
	const liste = r.daten
		.filter((v) => v.abschnitte.length && !v.abschnitte.some((a) => a.ausfall || istFlix(a.zug)))
		.filter((v) => !schonAbgefahren(v.abschnitte, jetzt))
		.filter((v) => !pruefeVerbindung(reise, seite, v.abschnitte.map(ausSuche)));
	return {fehler: null, liste};
}

function Ergebnis({v, reise, seite, name, aendern, gewaehlt}) {
	const erster = v.abschnitte[0], letzter = v.abschnitte.at(-1);
	const umstieg = seite === 'danach'
		? {min: minuten(erster.planAb, reise.abschnitte.at(-1).planAn), ort: reise.zielHalt.name}
		: {min: minuten(reise.abschnitte[0].planAb, letzter.planAn), ort: reise.startHalt.name};
	const umstiege = v.abschnitte.length - 1;
	return (
		<form className="karte ergebnis" action={anhaengenAktion.bind(null, reise.id, seite)}>
			<input type="hidden" name="verbindung" value={JSON.stringify(v.abschnitte.map(({halte, ...a}) => a))} />
			<input type="hidden" name="name" value={name} />
			{aendern && <input type="hidden" name="aendern" value="1" />}
			<div className="zeile">
				<span><span className="gross">{uhr(erster.planAb)} → {uhr(letzter.planAn)}</span></span>
				{gewaehlt ? <span className="plakette live">gewählt</span> : <button className="klein">{aendern ? 'Nehmen' : 'Anhängen'}</button>}
			</div>
			<div>{v.abschnitte.map((a) => a.zug).join(', dann ')}{v.abschnitte.some((a) => a.fern) && <span className="leise"> · mit Fernzug</span>}</div>
			<div className="leise">
				{umstiege === 0 ? 'ohne Umstieg' : umstiege === 1 ? '1 Umstieg' : `${umstiege} Umstiege`}
				{' · '}{umstieg.min} min Umstieg in {umstieg.ort}
			</div>
		</form>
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
	const nurNah = p.s ? p.nah === '1' : await hatDeutschlandticket(person);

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
	const ergebnis = erlaubt && halt ? await suchen(basis, seite, halt.id, nurNah) : null;

	const titel = aendern ? (seite === 'davor' ? 'Vorn ändern' : 'Hinten ändern') : seite === 'davor' ? 'Davor anhängen' : 'Danach anhängen';
	return (
		<>
			<Kopf titel={titel} zurueck={{href: zurueck, label: 'Zurück zur Reise'}} />
			<p className="leise">
				{seite === 'danach'
					? <>Ab <strong>{basis.zielHalt.name}</strong>, frühestens {uhr(basis.abschnitte.at(-1).planAn)} am {tag(basis.abschnitte.at(-1).planAn)}</>
					: <>Bis <strong>{basis.startHalt.name}</strong>, spätestens {uhr(basis.abschnitte[0].planAb)} am {tag(basis.abschnitte[0].planAb)}</>}
			</p>
			{p.fehler && <p className="karte fehler">{String(p.fehler).slice(0, 200)}</p>}
			{!erlaubt
				? <p className="karte">{aendern ? 'Der angehängte Zug ist schon abgefahren.' : seite === 'davor' ? 'Der erste Zug ist schon abgefahren. Vorn lässt sich nichts mehr anhängen.' : 'Die Reise ist beendet.'}</p>
				: (
					<form className="karte suche" method="get">
						<input type="hidden" name="seite" value={seite} />
						<input type="hidden" name="s" value="1" />
						{aendern && <input type="hidden" name="aendern" value="1" />}
						<HaltFeld key={halt?.id ?? 'leer'} name={halt?.name ?? text} halt={halt?.id ?? ''} ort={halt?.ort ?? ''}
							beschriftung={seite === 'danach' ? 'Neues Ziel' : 'Neuer Start'} />
						<label className="wahl"><input type="checkbox" name="nah" value="1" defaultChecked={nurNah} /><span>Nur Nahverkehr (Deutschlandticket)</span></label>
						<p><button>Suchen</button></p>
					</form>
				)}
			{p.s && erlaubt && !halt && <p className="karte leise">{text.length >= 2 ? 'Keinen Bahnhof mit diesem Namen gefunden.' : 'Bitte einen Bahnhof eingeben.'}</p>}
			{ergebnis && (
				<>
					<h2>Verbindungen{halt.name ? ` ${seite === 'danach' ? 'nach' : 'ab'} ${halt.name}` : ''}</h2>
					{ergebnis.fehler && <p className="karte fehler">{ergebnis.fehler}</p>}
					{!ergebnis.fehler && !ergebnis.liste.length && <p className="karte leise">Keine passende Verbindung gefunden.</p>}
					{ergebnis.liste.map((v, i) => <Ergebnis key={i} v={v} reise={basis} seite={seite} name={halt.name} aendern={aendern}
						gewaehlt={aendern && folge(v.abschnitte) === folge(stueck)} />)}
				</>
			)}
			{aendern && erlaubt && (
				<form action={entfernenAktion.bind(null, id, seite)}><p><button className="zweit klein">Angehängtes Stück entfernen</button></p></form>
			)}
			<Leiste aktiv="reisen" />
		</>
	);
}
