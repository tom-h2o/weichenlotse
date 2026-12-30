// „Ich bin woanders“: der Inhalt, gemeinsam für die volle Seite und das Blatt über der Reise.
// Zwei Wege: „Im Zug“ (Zug und Einstieg, dann woandersZugAktion) und „Am Bahnhof“ (Bahnhof wählen, dann die nächsten
// Verbindungen von dort, je mit „Die nehme ich“). Die Adresse trägt, was die Aktionen zurückmelden (siehe aktionen.js):
// zug, halt, name und wahl, kein, fehler oder geaendert; „Am Bahnhof“ bahnhof und name (und fehler oder geaendert).
// Mit fehler sucht die Seite nichts live (woandersSuche): Nach einer Aktion rendert sie noch in deren Anfrage. Sonst sucht
// sie mit eigener, kürzerer Frist (seitenQuelle).
import {cache, Suspense} from 'react';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, letzteLagen, hatDeutschlandticket} from '../../../../lib/speicher.js';
import {mitBus} from '../../../../lib/meile.js';
import {sichtbareLage} from '../../../../lib/lage.js';
import {zugEingabe} from '../../../../lib/rueckfrage.js';
import {messen, halteSuchen} from '../../../../lib/quellen.js';
import {
	vorbelegterHalt, seitAm, fahrtenSuchen, bahnhofSuche, bahnhofZeilen, woandersVorbelegung, verbindungKennung, erlaubtFuer, haltEingabe,
	woandersSuche, bahnhofAdresse,
} from '../../../../lib/woanders.js';
import {seitenQuelle, live, fehlerText} from '../../../../lib/woanders-quelle.js';
import {
	woandersTexte, woandersTexteMitBus, woandersSeite, woandersFehler, woandersGeaendert, woandersKeinZug, woandersWahlZeile, woandersVerbindungZeilen, gesperrtTitel,
} from '../../../../lib/deutung.js';
import {woandersZugAktion, woandersFahrtAktion, woandersBahnhofAktion} from '../../../aktionen.js';
import {Versatz, Zeit} from '../../../teile.js';
import {Knopf} from '../../../knopf.js';
import {HaltFeld} from '../anhaengen/haltfeld.js';
import {BahnhofSuche, BahnhofLink} from './suche.js';
import {Formular} from '../../../aktion.js';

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
		wahl: eins(p.wahl) === '1', kein: eins(p.kein) === '1', fehler: eins(p.fehler) === '1', geaendert: eins(p.geaendert) === '1',
	};
}

// Die Fahrten zur Auswahl (wahl=1): dieselbe Suche wie in woandersZugAktion, mit dem Fenster ab dem Einstieg.
async function Auswahl({id, reise, lage, zug, halt}) {
	const fahrten = await live(() => {
		const jetzt = Date.now();
		return fahrtenSuchen(seitenQuelle(reise), {eingabe: zug, halt, ziel: reise.zielHalt, seit: seitAm(lage, halt, jetzt), jetzt});
	}, null);
	if (!fahrten) return <p className="karte fehler">{await fehlerText()}</p>;
	if (!fahrten.length) return <p className="karte leise">{woandersKeinZug(zug, halt, reise.zielHalt)}</p>;
	return (
		<>
			<h3>{woandersSeite.wahlTitel}</h3>
			<div className="woanders-wahl">
				{fahrten.map((k) => (
					<Formular key={k.tripId} action={woandersFahrtAktion.bind(null, id, halt.id, k.tripId)}>
						<input type="hidden" name="haltName" value={halt.name} />
						<input type="hidden" name="planAb" value={k.planAb ?? ''} />
						<input type="hidden" name="ort" value={k.ort ?? ''} />
						<Knopf className="breit zweit" warten={woandersSeite.wirdUebernommen}>
							<span>{woandersWahlZeile(k, halt)}</span>
							{!k.geprueft && <span className="leise">{woandersSeite.ungeprueft}</span>}
						</Knopf>
					</Formular>
				))}
			</div>
		</>
	);
}

// Eine Verbindung ab dem Bahnhof. i: ihre Stelle in bahnhofVerbindungen, wie die Aktion sie wiederfindet.
function Verbindung({id, v, i, halt, e, lage, ziel}) {
	const z = woandersVerbindungZeilen(v, e, lage, ziel);
	return (
		<Formular className={`karte woanders-verbindung${e.erlaubt ? '' : ' gesperrt'}`} action={woandersBahnhofAktion.bind(null, id, halt.id, i)}>
			<input type="hidden" name="haltName" value={halt.name} />
			<input type="hidden" name="kennung" value={verbindungKennung(v)} />
			<div className="zeile">
				<span><strong>{z.an}</strong> <Versatz min={z.versatzMin} /></span>
				{z.pille && <span className={`ampel ${z.pille.farbe}`}>{z.pille.text}</span>}
			</div>
			<div className="weg">
				{v.abschnitte.map((a, k) => <span key={k}>{k > 0 && ', dann '}<Zeit plan={a.planAb} ist={a.ab} /> <strong>{a.zug}</strong></span>)}{z.fuss}
			</div>
			<div className="leise">{z.umstiege}</div>
			{z.grund && <div className={e.ersetzt ? 'knapp-text' : 'leise'}>{z.grund}</div>}
			<Knopf className={z.knopf.zweit ? 'breit zweit' : 'breit'} warten={woandersSeite.wirdUebernommen}>{z.knopf.text}</Knopf>
		</Formular>
	);
}

// Die nächsten Verbindungen ab dem Bahnhof: dieselbe Suche wie in woandersBahnhofAktion (bahnhofSuche), damit Stelle und
// Kennung passen. Erlaubte zuerst, darunter die nur ohne Zugbindung.
// Ohne eigene Suspense-Grenze: Der Knopf „Verbindungen zeigen“ wartet so, bis die Liste da ist (siehe suche.js).
async function BahnhofListe({id, reise, lage, halt}) {
	const [liste, dticket] = await Promise.all([live(() => bahnhofSuche(seitenQuelle(reise), halt, Date.now()), null), hatDeutschlandticket(reise.person)]);
	if (!liste) return <p className="karte fehler">{await fehlerText()}</p>;
	if (!liste.length) return <p className="karte leise">{woandersSeite.keineVerbindung}</p>;
	const {erlaubt, gesperrt} = bahnhofZeilen(liste, lage ? erlaubtFuer(reise, lage, dticket) : null);
	const ziel = reise.zielHalt?.name ?? reise.ziel;
	const karte = ({v, i, e}) => <Verbindung key={verbindungKennung(v)} id={id} v={v} i={i} halt={halt} e={e} lage={lage} ziel={ziel} />;
	return (
		<>
			{erlaubt.map(karte)}
			{gesperrt.length > 0 && (
				<section>
					<h3>{gesperrtTitel(reise.ticket, gesperrt.map(({e}) => e.vermerk))}</h3>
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
	const s = woandersSuche(id, a);
	// Getippt, aber keinen Vorschlag gewählt: der erste Treffer zählt, wie beim Anhängen. Antwortet die Suche nicht,
	// steht der Fehlersatz, nicht „keinen Bahnhof gefunden“.
	let bahnhof = a.bahnhof;
	let sucheFehlt = false;
	if (s.live && !bahnhof && a.text.length >= 2) {
		const r = await messen((signal) => halteSuchen(a.text, signal));
		if (!r.ok) sucheFehlt = true;
		else if (r.daten[0]) bahnhof = haltEingabe(r.daten[0].id, r.daten[0].name);
	}
	const {einstieg, amBahnhof} = woandersVorbelegung({bahnhof, halt: a.halt, vermutet: vorbelegterHalt(reise, lage)});
	const t = mitBus(reise) ? woandersTexteMitBus : woandersTexte;

	return (
		<>
			{titel}
			{a.fehler && (
				<div className="karte fehler" role="status">
					<p>{await fehlerText()}</p>
					{s.nochmal && <BahnhofLink imBlatt={imBlatt} className="textknopf" text={woandersSeite.nochmal} warten={woandersSeite.sucht} href={s.nochmal} />}
				</div>
			)}
			{a.geaendert && !a.fehler && <p className="karte" role="status">{woandersGeaendert}</p>}

			<section aria-labelledby="woanders-im-zug">
				<h2 id="woanders-im-zug">{t.imZug}</h2>
				{a.kein && (
					<div className="karte" role="status">
						<p>{woandersKeinZug(a.zug, a.halt, reise.zielHalt)}</p>
						{a.halt && <BahnhofLink imBlatt={imBlatt} className="textknopf" text={woandersSeite.stattdessen} warten={woandersSeite.sucht}
							href={bahnhofAdresse(id, a.halt)} />}
					</div>
				)}
				{a.zug && !a.halt && !a.wahl && !a.kein && !a.fehler && !a.geaendert && <p className="karte leise" role="status">{woandersSeite.ohneHalt}</p>}
				{s.auswahl && (
					<Suspense key={`${a.zug}@${a.halt.id}`} fallback={<Warten />}>
						<Auswahl id={id} reise={reise} lage={lage} zug={a.zug} halt={a.halt} />
					</Suspense>
				)}
				<Formular className="karte woanders-form" action={woandersZugAktion.bind(null, id)}>
					<label className="haltfeld">
						<span className="leise">{t.feldLabel}</span>
						<input name="zug" type="text" defaultValue={a.zug ?? ''} placeholder={t.feld} required maxLength={40}
							autoComplete="off" autoCapitalize="characters" enterKeyHint="next" />
					</label>
					<HaltFeld key={einstieg?.id ?? 'leer'} id="woanders-einstieg" felder={{text: null, ort: null, name: 'haltName'}}
						name={einstieg?.name ?? ''} halt={einstieg?.id ?? ''} beschriftung={t.eingestiegen} />
					<Knopf className="breit" warten={woandersSeite.wirdUebernommen}>{t.uebernehmen}</Knopf>
				</Formular>
			</section>

			<section aria-labelledby="woanders-am-bahnhof">
				<h2 id="woanders-am-bahnhof">{t.amBahnhof}</h2>
				<BahnhofSuche imBlatt={imBlatt} className="karte woanders-form" action={`/reise/${id}/woanders`}
					knopf={woandersSeite.zeigen} warten={woandersSeite.sucht}>
					<HaltFeld key={amBahnhof?.id ?? 'leer'} id="woanders-bahnhof" felder={{halt: 'bahnhof', ort: null}}
						name={amBahnhof?.name ?? a.text} halt={amBahnhof?.id ?? ''} beschriftung={t.amBahnhof} />
				</BahnhofSuche>
				{sucheFehlt && <p className="karte fehler" role="status">{woandersFehler}</p>}
				{s.live && !sucheFehlt && !bahnhof && a.text.length >= 2 && <p className="karte leise">{woandersSeite.keinBahnhof}</p>}
				{s.live && bahnhof && <BahnhofListe id={id} reise={reise} lage={lage} halt={bahnhof} />}
			</section>
		</>
	);
}
