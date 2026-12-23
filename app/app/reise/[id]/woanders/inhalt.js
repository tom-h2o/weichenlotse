// „Ich bin woanders“: der Inhalt, gemeinsam für die volle Seite und das Blatt über der Reise.
// Zwei Wege: „Im Zug“ (Zug und Einstieg, dann woandersZugAktion) und „Am Bahnhof“ (Bahnhof wählen, dann die nächsten
// Verbindungen von dort, je mit „Die nehme ich“). Die Adresse trägt, was die Aktionen zurückmelden (siehe aktionen.js):
// zug, halt, name und wahl, kein oder fehler; „Am Bahnhof“ bahnhof und name.
import {cache, Suspense} from 'react';
import Link from 'next/link';
import Form from 'next/form';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, letzteLagen, suchenZaehlen} from '../../../../lib/speicher.js';
import {sichtbareLage} from '../../../../lib/lage.js';
import {zugEingabe} from '../../../../lib/rueckfrage.js';
import {messen, abfahrten, zuglauf, haltSuchen, halteSuchen, verbindungen} from '../../../../lib/quellen.js';
import {
	vorbelegterHalt, seitAm, fahrtenSuchen, korrekturQuelle, QuelleFehler, bahnhofVerbindungen, verbindungKennung, erlaubtFuer, haltEingabe,
} from '../../../../lib/woanders.js';
import {
	woandersTexte, woandersSeite, woandersFehler, woandersKeinZug, woandersWahlZeile, woandersVerbindungZeilen, GESPERRT_TITEL,
} from '../../../../lib/deutung.js';
import {woandersZugAktion, woandersFahrtAktion, woandersBahnhofAktion} from '../../../aktionen.js';
import {Versatz, Zeit} from '../../../teile.js';
import {Knopf} from '../../../knopf.js';
import {HaltFeld} from '../anhaengen/haltfeld.js';

// Überschrift des Blatts, auf die das <dialog> mit aria-labelledby zeigt.
export const BLATT_TITEL = 'blatt-titel';

// Eine Datenquelle für Seite und Inhalt: Je Anfrage wird nur einmal geladen. reise null: keine Reise dieser Person.
export const woandersDaten = cache(async (id) => {
	const person = await verlangt();
	const reise = await reiseLaden(id, person);
	if (!reise) return {reise: null};
	const lage = sichtbareLage((await letzteLagen(id, 1))[0] ?? null, reise.abfahrt)?.lage ?? null;
	return {reise, lage};
});

// Die Angaben der Adresse, gekürzt wie in den Aktionen. Nie roh weiterverwendet.
function angaben(p) {
	const eins = (x) => Array.isArray(x) ? x[0] : x;
	return {
		zug: zugEingabe(eins(p.zug)) || null,
		halt: haltEingabe(eins(p.halt), eins(p.name)),
		bahnhof: haltEingabe(eins(p.bahnhof), eins(p.name)),
		text: [...String(eins(p.text) ?? '').trim()].slice(0, 80).join(''),
		wahl: eins(p.wahl) === '1', kein: eins(p.kein) === '1', fehler: eins(p.fehler) === '1',
	};
}

const quelleFuer = (reise) => korrekturQuelle({messen, suchenZaehlen, abfahrten, zuglauf, haltSuchen, verbindungen}, reise.zielHalt);

// Führt die Live-Abrufe aus. Antwortet die Quelle nicht: null.
async function live(fn) {
	try {
		return await fn();
	} catch (e) {
		if (e instanceof QuelleFehler) return null;
		throw e;
	}
}

// Wechsel innerhalb von „Ich bin woanders“. Im Blatt bleibt er im Blatt, ohne neuen Verlaufseintrag. Auf der vollen Seite
// lädt er die Seite neu: Eine Navigation der App würde von dort aus abgefangen und das Blatt über der Seite öffnen.
const Suche = ({imBlatt, ...props}) => imBlatt ? <Form replace scroll={false} {...props} /> : <form method="get" {...props} />;
const Wechsel = ({imBlatt, ...props}) => imBlatt ? <Link replace scroll={false} {...props} /> : <a {...props} />;

// Die Fahrten zur Auswahl (wahl=1): dieselbe Suche wie in woandersZugAktion, mit dem Fenster ab dem Einstieg.
async function Auswahl({id, reise, lage, zug, halt}) {
	const fahrten = await live(() => {
		const jetzt = Date.now();
		return fahrtenSuchen(quelleFuer(reise), {eingabe: zug, halt, ziel: reise.zielHalt, seit: seitAm(lage, halt, jetzt), jetzt});
	});
	if (!fahrten) return <p className="karte fehler">{woandersFehler}</p>;
	if (!fahrten.length) return <p className="karte leise">{woandersKeinZug(zug, halt, reise.zielHalt)}</p>;
	return (
		<>
			<h3>{woandersSeite.wahlTitel}</h3>
			<div className="woanders-wahl">
				{fahrten.map((k) => (
					<form key={k.tripId} action={woandersFahrtAktion.bind(null, id, halt.id, k.tripId)}>
						<input type="hidden" name="haltName" value={halt.name} />
						<Knopf className="breit zweit" warten={woandersSeite.wirdUebernommen}>
							<span>{woandersWahlZeile(k, halt)}</span>
							{!k.geprueft && <span className="leise">{woandersSeite.ungeprueft}</span>}
						</Knopf>
					</form>
				))}
			</div>
		</>
	);
}

// Eine Verbindung ab dem Bahnhof. i: ihre Stelle in bahnhofVerbindungen, wie die Aktion sie wiederfindet.
function Verbindung({id, v, i, halt, e, lage, ziel}) {
	const z = woandersVerbindungZeilen(v, e, lage, ziel);
	return (
		<form className={`karte woanders-verbindung${e.erlaubt ? '' : ' gesperrt'}`} action={woandersBahnhofAktion.bind(null, id, halt.id, i)}>
			<input type="hidden" name="haltName" value={halt.name} />
			<input type="hidden" name="kennung" value={verbindungKennung(v)} />
			<div className="zeile">
				<span><strong>{z.an}</strong> <Versatz min={z.versatzMin} /></span>
				{z.pille && <span className={`ampel ${z.pille.farbe}`}>{z.pille.text}</span>}
			</div>
			<div className="weg">
				{v.abschnitte.map((a, k) => <span key={k}>{k > 0 && ', dann '}<Zeit plan={a.planAb} ist={a.ab} /> <strong>{a.zug}</strong></span>)}
			</div>
			<div className="leise">{z.umstiege}</div>
			{z.grund && <div className="leise">{z.grund}</div>}
			<Knopf className={z.knopf.zweit ? 'breit zweit' : 'breit'} warten={woandersSeite.wirdUebernommen}>{z.knopf.text}</Knopf>
		</form>
	);
}

// Die nächsten Verbindungen ab dem Bahnhof: dieselbe Suche und Auswahl wie in woandersBahnhofAktion, damit Stelle und
// Kennung passen. Erlaubte zuerst, darunter die nur ohne Zugbindung. schonGesagt: Der Fehlersatz steht schon oben.
async function BahnhofListe({id, reise, lage, halt, schonGesagt}) {
	const liste = await live(async () => {
		const jetzt = Date.now();
		return bahnhofVerbindungen(await quelleFuer(reise).verbindungen(halt.id, jetzt), jetzt);
	});
	if (!liste) return schonGesagt ? null : <p className="karte fehler">{woandersFehler}</p>;
	if (!liste.length) return <p className="karte leise">{woandersSeite.keineVerbindung}</p>;
	const pruefen = lage ? erlaubtFuer(reise, lage) : () => ({erlaubt: true, vermerk: null});
	const zeilen = liste.map((v, i) => ({v, i, e: pruefen(v)}));
	const ziel = reise.zielHalt?.name ?? reise.ziel;
	const karte = ({v, i, e}) => <Verbindung key={verbindungKennung(v)} id={id} v={v} i={i} halt={halt} e={e} lage={lage} ziel={ziel} />;
	const gesperrt = zeilen.filter((z) => !z.e.erlaubt);
	return (
		<>
			{zeilen.filter((z) => z.e.erlaubt).map(karte)}
			{gesperrt.length > 0 && (
				<section>
					<h3>{GESPERRT_TITEL}</h3>
					{gesperrt.map(karte)}
				</section>
			)}
		</>
	);
}

const Warten = () => <p className="leise einzug" role="status">{woandersSeite.sucht}</p>;

// Alles zwischen Kopf und Leiste. imBlatt: Der Titel steht als eigene Überschrift darüber.
export default async function WoandersInhalt({id, suche = {}, imBlatt = false}) {
	const {reise, lage} = await woandersDaten(id);
	const titel = imBlatt && <h1 id={BLATT_TITEL}>{woandersTexte.titel}</h1>;
	// Die volle Seite hat vorher schon umgeleitet. Im Blatt braucht das <dialog> trotzdem seine Überschrift.
	if (!reise || reise.status !== 'bereit') return imBlatt ? <>{titel}<p className="leise einzug">{woandersSeite.nichtBeobachtet}</p></> : null;

	const a = angaben(suche);
	const vermutet = vorbelegterHalt(reise, lage);
	const einstieg = a.halt ?? vermutet;
	// Getippt, aber keinen Vorschlag gewählt: der erste Treffer zählt, wie beim Anhängen.
	let bahnhof = a.bahnhof;
	if (!bahnhof && a.text.length >= 2) {
		const r = await messen((signal) => halteSuchen(a.text, signal));
		if (r.ok && r.daten[0]) bahnhof = haltEingabe(r.daten[0].id, r.daten[0].name);
	}
	const amBahnhof = bahnhof ?? a.halt ?? vermutet;
	const t = woandersTexte;

	return (
		<>
			{titel}
			{a.fehler && <p className="karte fehler" role="status">{woandersFehler}</p>}

			<section aria-labelledby="woanders-im-zug">
				<h2 id="woanders-im-zug">{t.imZug}</h2>
				{a.kein && (
					<div className="karte" role="status">
						<p>{woandersKeinZug(a.zug, a.halt, reise.zielHalt)}</p>
						{a.halt && <Wechsel imBlatt={imBlatt} className="textknopf"
							href={`/reise/${id}/woanders?${new URLSearchParams({bahnhof: a.halt.id, name: a.halt.name})}`}>{woandersSeite.stattdessen}</Wechsel>}
					</div>
				)}
				{a.zug && !a.halt && !a.wahl && !a.kein && !a.fehler && <p className="karte leise" role="status">{woandersSeite.ohneHalt}</p>}
				{a.wahl && a.zug && a.halt && (
					<Suspense key={`${a.zug}@${a.halt.id}`} fallback={<Warten />}>
						<Auswahl id={id} reise={reise} lage={lage} zug={a.zug} halt={a.halt} />
					</Suspense>
				)}
				<form className="karte woanders-form" action={woandersZugAktion.bind(null, id)}>
					<label className="haltfeld">
						<span className="leise">{t.feldLabel}</span>
						<input name="zug" type="text" defaultValue={a.zug ?? ''} placeholder={t.feld} required maxLength={40}
							autoComplete="off" autoCapitalize="characters" enterKeyHint="next" />
					</label>
					<HaltFeld key={einstieg?.id ?? 'leer'} id="woanders-einstieg" felder={{text: null, ort: null, name: 'haltName'}}
						name={einstieg?.name ?? ''} halt={einstieg?.id ?? ''} beschriftung={t.eingestiegen} />
					<Knopf className="breit" warten={woandersSeite.wirdUebernommen}>{t.uebernehmen}</Knopf>
				</form>
			</section>

			<section aria-labelledby="woanders-am-bahnhof">
				<h2 id="woanders-am-bahnhof">{t.amBahnhof}</h2>
				<Suche imBlatt={imBlatt} className="karte woanders-form" action={`/reise/${id}/woanders`}>
					<HaltFeld key={amBahnhof?.id ?? 'leer'} id="woanders-bahnhof" felder={{halt: 'bahnhof', ort: null}}
						name={amBahnhof?.name ?? a.text} halt={amBahnhof?.id ?? ''} beschriftung={t.amBahnhof} />
					<Knopf className="breit zweit" warten={woandersSeite.sucht}>{woandersSeite.zeigen}</Knopf>
				</Suche>
				{!bahnhof && a.text.length >= 2 && <p className="karte leise">{woandersSeite.keinBahnhof}</p>}
				{bahnhof && (
					<Suspense key={bahnhof.id} fallback={<Warten />}>
						<BahnhofListe id={id} reise={reise} lage={lage} halt={bahnhof} schonGesagt={a.fehler} />
					</Suspense>
				)}
			</section>
		</>
	);
}
