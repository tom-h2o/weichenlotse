// Ablage in Postgres: bei Vercel über Neon (DATABASE_URL), lokal zum Testen über PGlite (PGLITE=Ordner).
import {randomUUID} from 'node:crypto';

let verbindung;
async function db() {
	return verbindung ??= (async () => {
		let frage;
		if (process.env.DATABASE_URL) {
			const {neon} = await import('@neondatabase/serverless');
			const sql = neon(process.env.DATABASE_URL);
			frage = (text, werte = []) => sql.query(text, werte);
		} else if (process.env.PGLITE) {
			const {PGlite} = await import('@electric-sql/pglite');
			const lokal = globalThis.__pglite ??= new PGlite(process.env.PGLITE === 'speicher' ? undefined : process.env.PGLITE);
			frage = async (text, werte = []) => (await lokal.query(text, werte)).rows;
		} else {
			throw new Error('Keine Datenbank eingerichtet (DATABASE_URL fehlt).');
		}
		for (const tabelle of TABELLEN) await frage(tabelle);
		return frage;
	})().catch((e) => { verbindung = undefined; throw e; });
}
const q = async (text, werte) => (await db())(text, werte);

const TABELLEN = [
	`create table if not exists reisen (
		id text primary key,
		person text not null,
		angelegt timestamptz not null default now(),
		status text not null default 'entwurf',
		gelesen_von text not null default 'parser',
		roh_text text,
		start_name text not null,
		ziel_name text not null,
		abfahrt timestamptz not null,
		ankunft timestamptz not null,
		daten jsonb not null,
		zustand jsonb not null default '{}'::jsonb
	)`,
	// fassung steigt, wenn die Person etwas an der Reise ändert: Eine Runde, die davor begann, erkennt sich daran als überholt.
	`alter table reisen add column if not exists fassung integer not null default 0`,
	`create index if not exists reisen_person_abfahrt on reisen (person, abfahrt)`,
	`create table if not exists lagen (
		id bigserial primary key,
		zeit timestamptz not null default now(),
		reise text not null,
		dauer_ms integer,
		lage jsonb not null,
		roh jsonb
	)`,
	`create index if not exists lagen_reise_zeit on lagen (reise, zeit)`,
	`create table if not exists protokoll (
		id bigserial primary key,
		zeit timestamptz not null default now(),
		reise text not null,
		art text not null,
		daten jsonb
	)`,
	`create index if not exists protokoll_reise_zeit on protokoll (reise, zeit)`,
	`create table if not exists zaehler (tag date primary key, suchen integer not null default 0)`,
	`alter table zaehler add column if not exists laeufe integer not null default 0, add column if not exists tafeln integer not null default 0`,
	// Wann eine Person die App zuletzt offen hatte.
	`create table if not exists benutzung (person text primary key, zuletzt timestamptz not null default now())`,
	// Zugänge: gespeichert wird nur der Hash des Codes. Eine Einladung gilt einmal.
	`create table if not exists zugaenge (
		code_hash text primary key,
		person text not null,
		zweck text not null default 'app',
		angelegt timestamptz not null default now()
	)`,
	`create table if not exists einladungen (
		token_hash text primary key,
		person text not null,
		von text not null,
		angelegt timestamptz not null default now(),
		gueltig_bis timestamptz not null,
		eingeloest timestamptz
	)`,
	// Passkeys: öffentlicher Schlüssel je Gerät oder Schlüsselbund. Proben gelten einmal und fünf Minuten.
	`create table if not exists passkeys (
		id text primary key,
		person text not null,
		schluessel text not null,
		zaehler bigint not null default 0,
		transporte text,
		angelegt timestamptz not null default now(),
		zuletzt timestamptz
	)`,
	// Push: je Gerät ein Abo. In den Einstellungen liegt das Schlüsselpaar, mit dem die App ihre Nachrichten signiert.
	`create table if not exists abos (
		endpoint text primary key,
		person text not null,
		p256dh text not null,
		auth text not null,
		angelegt timestamptz not null default now()
	)`,
	`create table if not exists einstellungen (name text primary key, wert text not null)`,
	`create table if not exists proben (
		probe text primary key,
		person text,
		ablauf timestamptz not null
	)`,
];

const HEUTE = `(now() at time zone 'Europe/Berlin')::date`;
const iso = (z) => z == null ? null : new Date(z).toISOString();
const reise = (z) => z && {
	id: z.id, person: z.person, angelegt: iso(z.angelegt), status: z.status, gelesenVon: z.gelesen_von,
	start: z.start_name, ziel: z.ziel_name, abfahrt: iso(z.abfahrt), ankunft: iso(z.ankunft),
	...z.daten, zustand: z.zustand ?? {}, fassung: z.fassung ?? 0,
};

// daten: {abschnitte, startHalt, zielHalt, ticket}
export async function reiseAnlegen({person, gelesenVon, rohText, start, ziel, abfahrt, ankunft, daten}) {
	const id = randomUUID();
	await q(`insert into reisen (id, person, gelesen_von, roh_text, start_name, ziel_name, abfahrt, ankunft, daten)
		values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
	[id, person, gelesenVon, rohText, start, ziel, abfahrt, ankunft, JSON.stringify(daten)]);
	return id;
}

export const reiseLaden = async (id, person) => reise((await q(
	person ? `select * from reisen where id = $1 and person = $2` : `select * from reisen where id = $1`,
	person ? [id, person] : [id]))[0]);

export const reisenVon = async (person) => (await q(
	`select id, person, angelegt, status, gelesen_von, start_name, ziel_name, abfahrt, ankunft, daten, zustand - 'suchen' as zustand, fassung
		from reisen where person = $1 order by abfahrt desc limit 30`, [person])).map(reise);

// So lange nach der Planankunft (der gebuchten oder der gewählten, je nachdem, welche später ist) wird beobachtet.
export const NACHLAUF_STUNDEN = 8;
const SCHLUSS = `greatest(ankunft, (daten->'abschnitte'->-1->>'planAn')::timestamptz) + interval '${NACHLAUF_STUNDEN} hours'`;

// Reisen, die jetzt zu beobachten sind: ab 2 Stunden vor Abfahrt bis sie als beendet gelten.
const AKTIV = `status = 'bereit'
		and abfahrt - interval '2 hours' <= $1 and ${SCHLUSS} >= $1`;
export const aktiveReisen = async (jetzt = new Date()) => (await q(
	`select * from reisen where ${AKTIV} order by abfahrt`, [iso(jetzt)])).map(reise);
// Reisen, die ohne Ankunft offen blieben, etwa weil der letzte Zug ausfiel und keine Alternative gewählt wurde.
export const verwaisteReisen = async (jetzt = new Date()) => (await q(
	`select * from reisen where status = 'bereit' and ${SCHLUSS} < $1`, [iso(jetzt)])).map(reise);
// Beendet eine verwaiste Reise, nur auf dieser Fassung. Ein Eintrag der gebuchten Fahrt gilt dann als abgeschlossen mit
// dem Bekannten (gebucht.js); der übrige Zustand bleibt, wie er in der Datenbank steht. Liefert die Fassung oder null.
export const reiseBeenden = async (id, fassung) => (await q(
	`update reisen set status = 'beendet', zustand = case when jsonb_typeof(zustand->'gebuchtFahrt') = 'object'
		then jsonb_set(zustand, '{gebuchtFahrt,fertig}', 'true'::jsonb) else zustand end
	where id = $1 and fassung = $2 returning fassung`, [id, fassung]))[0]?.fassung ?? null;

// spalten: {start, ziel, abfahrt, ankunft}, wenn sich Start oder Ziel der Reise ändern (Anhängen).
// nurFassung: nur schreiben, wenn die Reise noch diese Fassung hat. Neue daten erhöhen die Fassung, außer mit nachtrag
// (eine Runde ergänzt Fahrt-IDs). Liefert die gültige Fassung, oder null, wenn nichts geschrieben wurde.
// Alles in einer Anweisung: Eine Runde dazwischen sähe sonst neue Züge mit altem Zustand.
export async function reiseAendern(id, {status, daten, zustand, spalten}, {nurFassung = null, nachtrag = false} = {}) {
	const werte = [id], setzen = [];
	const wert = (w) => `$${werte.push(w)}`;
	if (spalten) {
		setzen.push(`start_name = ${wert(spalten.start)}`, `ziel_name = ${wert(spalten.ziel)}`,
			`abfahrt = ${wert(iso(spalten.abfahrt))}`, `ankunft = ${wert(iso(spalten.ankunft))}`);
	}
	if (status) setzen.push(`status = ${wert(status)}`);
	if (daten) setzen.push(`daten = ${wert(JSON.stringify(daten))}::jsonb`);
	if (daten && !nachtrag) setzen.push('fassung = fassung + 1');
	// Antworten auf die Rückfrage, den Handschalter und die Sperre von „neu berechnen“ setzt nur die Person
	// (antwortSetzen, handschalterSetzen, vonHandBelegen).
	// Wer den ganzen Zustand schreibt, etwa eine Runde mit ihrer Kopie vom Anfang, lässt sie, wie sie in der
	// Datenbank stehen: Sonst ginge eine Antwort verloren, die während der Runde kam.
	if (zustand) {
		setzen.push(`zustand = ${wert(JSON.stringify(zustand))}::jsonb
			|| jsonb_strip_nulls(jsonb_build_object('antworten', zustand->'antworten', 'handschalter', zustand->'handschalter', 'vonHand', zustand->'vonHand'))`);
	}
	if (!setzen.length) return null;
	const bedingung = nurFassung == null ? '' : ` and fassung = ${wert(nurFassung)}`;
	return (await q(`update reisen set ${setzen.join(', ')} where id = $1${bedingung} returning fassung`, werte))[0]?.fassung ?? null;
}
export const fassungVon = async (id) => (await q(`select fassung from reisen where id = $1`, [id]))[0]?.fassung ?? null;

// Eine Antwort auf die Rückfrage, ohne den übrigen Zustand anzufassen.
export const antwortSetzen = (id, schluessel, antwort) => q(
	`update reisen set fassung = fassung + 1, zustand = zustand || jsonb_build_object('antworten',
		(case when jsonb_typeof(zustand->'antworten') = 'object' then zustand->'antworten' else '{}'::jsonb end)
		|| jsonb_build_object($2::text, $3::text))
	where id = $1`, [id, schluessel, antwort]);

// Nimmt eine Antwort zurück. Eigene Funktion, weil reiseAendern die Antworten der Datenbank behält.
// fest: die Frage festhalten, in derselben Anweisung. Eine Frage nach der Weiterfahrt ließe die nächste Runde ohne
// Antwort sonst fallen, sobald ihr Zug eine Weile abgefahren ist.
export const antwortLoeschen = (id, schluessel, {fest = false} = {}) => q(
	`update reisen set fassung = fassung + 1,
		zustand = (case when $3::boolean and zustand->'fragen'->$2::text is not null
				then jsonb_set(zustand, array['fragen', $2::text, 'fest'], 'true'::jsonb)
				else zustand end)
			|| jsonb_build_object('antworten', coalesce(zustand->'antworten', '{}'::jsonb) - $2::text)
	where id = $1`, [id, schluessel, fest]);

// Der Handschalter der Zugbindung, ohne den übrigen Zustand anzufassen.
export const handschalterSetzen = (id, an) => q(
	`update reisen set fassung = fassung + 1, zustand = zustand || jsonb_build_object('handschalter', $2::boolean) where id = $1`, [id, Boolean(an)]);

// „Jetzt neu berechnen“ höchstens einmal je Minute. Prüfen und Belegen in einer Anweisung: Von mehreren Aufrufen zugleich
// bekommt nur einer den Zuschlag. Liefert 0 (belegt, jetzt rechnen) oder die Sekunden bis zum nächsten Mal.
export const VON_HAND_SPERRE_S = 60;
export async function vonHandBelegen(id) {
	const seit = `(zustand->>'vonHand')::timestamptz`;
	const belegt = await q(`update reisen set zustand = zustand || jsonb_build_object('vonHand', now())
		where id = $1 and (${seit} is null or ${seit} <= now() - make_interval(secs => $2)) returning id`, [id, VON_HAND_SPERRE_S]);
	if (belegt.length) return 0;
	const [z] = await q(`select ceil($2 - extract(epoch from now() - ${seit}))::int as warten from reisen where id = $1`, [id, VON_HAND_SPERRE_S]);
	return Math.min(VON_HAND_SPERRE_S, Math.max(1, z?.warten ?? 1));
}

export const reiseLoeschen = async (id, person) => {
	// Verlauf und Protokoll gehen nur mit, wenn die Reise wirklich dieser Person gehört.
	await q(`with weg as (delete from reisen where id = $1 and person = $2 returning id),
			ohne_lagen as (delete from lagen where reise in (select id from weg))
		delete from protokoll where reise in (select id from weg)`, [id, person]);
};

export const lageSpeichern = (reiseId, dauerMs, lage, roh) => q(
	`insert into lagen (reise, dauer_ms, lage, roh) values ($1, $2, $3::jsonb, $4::jsonb)`,
	[reiseId, dauerMs, JSON.stringify(lage), JSON.stringify(roh ?? null)]);

// Aufräumen, höchstens einmal am Tag: Die Rohdaten der Runden (für die Fehlersuche) fallen weg, wenn die Reise beendet ist
// und die Runde älter als ROHDATEN_TAGE. Rückblick und Kurve lesen nur die Lage, sie bleibt. Liefert die Zahl der Runden.
export const ROHDATEN_TAGE = 30;
export async function rohdatenAufraeumen() {
	const dran = await q(`insert into einstellungen (name, wert) values ('aufgeraeumt', ${HEUTE}::text)
		on conflict (name) do update set wert = excluded.wert where einstellungen.wert <> excluded.wert returning name`);
	if (!dran.length) return 0;
	return (await q(`with leer as (update lagen set roh = null where roh is not null and zeit < now() - make_interval(days => $1)
			and reise in (select id from reisen where status = 'beendet') returning 1)
		select count(*)::int as n from leer`, [ROHDATEN_TAGE]))[0].n;
}

export const letzteLagen = async (reiseId, anzahl = 1) => (await q(
	`select zeit, lage from lagen where reise = $1 order by zeit desc limit $2`, [reiseId, anzahl]))
	.map((z) => ({zeit: iso(z.zeit), lage: z.lage}));

// Die Verspätungen seit einem Zeitpunkt, für die Tendenz: nach der Zeit, nicht nach der Zahl der Runden, denn mit
// offener Seite läuft jede Minute eine. Nur die beiden Zahlen, neueste zuerst.
export const verspaetungenSeit = async (reiseId, seit) => (await q(
	`select zeit, jsonb_build_object('zugVersp', lage->'zugVersp', 'abweichungMin', lage->'abweichungMin') as lage
		from lagen where reise = $1 and zeit >= $2 order by zeit desc`, [reiseId, iso(seit)]))
	.map((z) => ({zeit: iso(z.zeit), lage: z.lage}));

// Der Verlauf für den Rückblick, ohne die großen Rohdaten.
// Der Plan ohne die Halte der Züge: genug für das Kopfwort im Rückblick. Die Alternativen ohne den Laufweg ihrer Züge.
export const verlauf = async (reiseId) => (await q(
	`select zeit, lage->'ankunft' as ankunft, lage->'ticket' as ticket, case when jsonb_typeof(lage->'alternativen') = 'array' then coalesce((select jsonb_agg(case when jsonb_typeof(o->'abschnitte') = 'array'
			then o || jsonb_build_object('abschnitte', coalesce((select jsonb_agg(a - 'halte') from jsonb_array_elements(o->'abschnitte') a), '[]'::jsonb))
			else o end) from jsonb_array_elements(lage->'alternativen') o), '[]'::jsonb) else lage->'alternativen' end as alternativen,
		lage->'zugVersp' as zug_versp, lage->'beendet' as beendet, lage->'plan'->((lage->>'aktuell')::int)->>'zug' as zug,
		(lage->>'aktuell')::int as aktuell, lage->'verpasst' as verpasst,
		(select jsonb_agg(p - 'halte') from jsonb_array_elements(coalesce(lage->'plan', '[]'::jsonb)) p) as plan
		from lagen where reise = $1 order by zeit`, [reiseId]))
	.map((z) => ({zeit: iso(z.zeit), ankunft: z.ankunft, ticket: z.ticket, alternativen: z.alternativen,
		zugVersp: z.zug_versp ?? null, zug: z.zug ?? null, beendet: Boolean(z.beendet),
		aktuell: z.aktuell ?? 0, verpasst: z.verpasst ?? null, plan: z.plan ?? []}));

// Halte der Züge aus den Runden, Zeile je Runde und Halt. Mit trip, name, plan nur der eine Halt; mit seit nur jüngere Runden.
const HALT_WERTE = `select l.zeit, p->>'tripId' as trip, h->>'name' as name, h->>'plan' as plan, h->>'zeit' as erwartet,
		h->>'quelle' as quelle, coalesce((h->>'ausfall')::boolean, false) as ausfall
	from lagen l, jsonb_array_elements(l.lage->'plan') p, jsonb_array_elements(coalesce(p->'halte', '[]'::jsonb)) h
	where l.reise = $1 and p->>'tripId' is not null`;
const haltZeile = (z) => ({zeit: iso(z.zeit), trip: z.trip, name: z.name, plan: z.plan, erwartet: z.erwartet, quelle: z.quelle, ausfall: Boolean(z.ausfall)});
export const haltRunden = async (reiseId, trip, name, plan) => (await q(
	`${HALT_WERTE} and p->>'tripId' = $2 and h->>'name' = $3 and (h->>'plan')::timestamptz = $4::timestamptz order by l.zeit`, [reiseId, trip, name, plan])).map(haltZeile);
export const haltWerteSeit = async (reiseId, seit) => (await q(
	`${HALT_WERTE} and l.zeit >= $2 order by l.zeit`, [reiseId, new Date(seit)])).map(haltZeile);

// Je Zug die Halte aus der letzten Runde, die ihn kannte: Zeiten an den Halten, für die Kurve im Rückblick.
export const halteVerlauf = async (reiseId) => (await q(
	`select distinct on (p->>'tripId') p->>'tripId' as trip, p->>'zug' as zug, p->'halte' as halte, zeit
		from lagen, jsonb_array_elements(lage->'plan') p
		where reise = $1 and p->>'tripId' is not null and jsonb_array_length(coalesce(p->'halte', '[]'::jsonb)) > 0
		order by p->>'tripId', zeit desc`, [reiseId]))
	.map((z) => ({trip: z.trip, zug: z.zug, halte: z.halte, zeit: iso(z.zeit)}));

export const vermerken = (reiseId, art, daten) => q(
	`insert into protokoll (reise, art, daten) values ($1, $2, $3::jsonb)`, [reiseId, art, JSON.stringify(daten ?? null)]);

export const protokollVon = async (reiseId) => (await q(
	`select zeit, art, daten from protokoll where reise = $1 order by zeit`, [reiseId]))
	.map((z) => ({zeit: iso(z.zeit), art: z.art, daten: z.daten}));

// Tageszähler: Verbindungssuchen und Zugläufe bei Transitous, Tafeln der Bahn. Der Tag beginnt um 0 Uhr deutscher Zeit.
// Transitous bittet um Abstimmung ab etwa 720 Verbindungssuchen in 24 Stunden.
export const TAGESBUDGET = 600;
export async function suchenHeute() {
	return (await q(`select suchen from zaehler where tag = ${HEUTE}`))[0]?.suchen ?? 0;
}
// Wie viele Verbindungssuchen heute noch gehen.
export const suchenFrei = async () => Math.max(0, TAGESBUDGET - await suchenHeute());
export const abrufeZaehlen = ({suchen = 0, laeufe = 0, tafeln = 0}) => suchen + laeufe + tafeln > 0 && q(
	`insert into zaehler (tag, suchen, laeufe, tafeln) values (${HEUTE}, $1, $2, $3)
		on conflict (tag) do update set suchen = zaehler.suchen + excluded.suchen,
			laeufe = zaehler.laeufe + excluded.laeufe, tafeln = zaehler.tafeln + excluded.tafeln`, [suchen, laeufe, tafeln]);
export const suchenZaehlen = (suchen) => abrufeZaehlen({suchen});
// Nur für Tests: setzt die Verbindungssuchen von heute.
export const suchenHeuteSetzen = (suchen) => q(
	`insert into zaehler (tag, suchen, laeufe, tafeln) values (${HEUTE}, $1, 0, 0) on conflict (tag) do update set suchen = excluded.suchen`, [suchen]);
export const abrufeJeTag = (tage = 7) => q(
	`select tag::text as tag, suchen, laeufe, tafeln from zaehler where tag > ${HEUTE} - $1::int order by zaehler.tag desc`, [tage]);

// Übersicht je Reise: wie viele Runden, wie gleichmäßig der Takt war, wie viel Platz sie belegen.
export const stand = async () => ({
	suchenHeute: await suchenHeute(),
	reisen: await q(`
		with r as (
			select reise, zeit, dauer_ms, coalesce(pg_column_size(roh), 0) + pg_column_size(lage) as bytes,
				extract(epoch from zeit - lag(zeit) over (partition by reise order by zeit)) / 60 as abstand_min
			from lagen
		)
		select reise, count(*)::int as runden, min(zeit) as erste, max(zeit) as letzte,
			round(avg(dauer_ms))::int as dauer_ms_mittel, max(dauer_ms) as dauer_ms_max,
			round(avg(abstand_min)::numeric, 1)::float as abstand_min_mittel,
			round(max(abstand_min)::numeric, 1)::float as abstand_min_max,
			count(*) filter (where abstand_min > 7)::int as luecken_ueber_7_min,
			round(sum(bytes) / 1024.0)::int as kb
		from r group by reise order by min(zeit) desc limit 20`),
});

// Zugänge und Einladungen. Übergeben werden immer Hashes, nie der Code selbst.
// Eine Anmeldung gilt so lange wie ihr Cookie. Der Code des Kurzbefehls läuft nicht ab, ein neuer ersetzt ihn.
export const ANMELDUNG_TAGE = 400;
export const personZuHash = async (h) => (await q(
	`select person from zugaenge where code_hash = $1 and (zweck = 'kurzbefehl' or angelegt > now() - make_interval(days => $2))`, [h, ANMELDUNG_TAGE]))[0]?.person ?? null;
// Abmelden: Der Code dieser Anmeldung gilt nicht mehr. Der Kurzbefehl behält seinen, auch wenn man sich mit ihm angemeldet hat.
export const zugangBeenden = (h) => q(`delete from zugaenge where code_hash = $1 and zweck <> 'kurzbefehl'`, [h]);
// Die übrigen Anmeldungen einer Person; h ist der Hash der eigenen.
const ANDERE = `from zugaenge where person = $1 and zweck <> 'kurzbefehl' and code_hash <> $2`;
export const andereZugaenge = async (person, h) => (await q(
	`select count(*)::int as n ${ANDERE} and angelegt > now() - make_interval(days => $3)`, [person, h, ANMELDUNG_TAGE]))[0].n;
export const andereZugaengeBeenden = (person, h) => q(`delete ${ANDERE}`, [person, h]);
export const zugangAnlegen = (h, person, zweck) => q(`insert into zugaenge (code_hash, person, zweck) values ($1, $2, $3)`, [h, person, zweck]);
export const zugaengeVon = (person) => q(`select zweck, angelegt from zugaenge where person = $1 order by angelegt`, [person]);
export const zugaengeLoeschen = (person, zweck) => q(`delete from zugaenge where person = $1 and zweck = $2`, [person, zweck]);
// Gehört der Name schon jemandem? Eine offene Einladung zählt nur, wenn sie von einer anderen Person als von stammt.
export const nameVergeben = async (name, von) => (await q(
	`select exists (select 1 from (
			select person from reisen union all select person from zugaenge union all select person from passkeys
			union all select person from abos
			union all select person from einladungen where eingeloest is not null or (gueltig_bis > now() and lower(von) <> lower($2))
		) alle where lower(person) = lower($1)) as vergeben`, [name, von]))[0].vergeben;
export const einladungAnlegen = (h, person, von, tage) => q(
	`insert into einladungen (token_hash, person, von, gueltig_bis) values ($1, $2, $3, now() + make_interval(days => $4))`, [h, person, von, tage]);
export const einladungOffen = async (h) => (await q(
	`select person from einladungen where token_hash = $1 and eingeloest is null and gueltig_bis > now()`, [h]))[0]?.person ?? null;
// Löst die Einladung genau einmal ein; liefert die Person oder null.
export const einladungEinloesen = async (h) => (await q(
	`update einladungen set eingeloest = now() where token_hash = $1 and eingeloest is null and gueltig_bis > now() returning person`, [h]))[0]?.person ?? null;

// Passkeys und ihre einmaligen Proben (WebAuthn-Challenges).
export const probeAnlegen = async (probe, person) => {
	await q(`delete from proben where ablauf < now()`);
	await q(`insert into proben (probe, person, ablauf) values ($1, $2, now() + interval '5 minutes')`, [probe, person]);
};
// Verbraucht die Probe; wahr nur beim ersten Mal, vor Ablauf und für dieselbe Person.
export const probeEinloesen = async (probe, person) => (await q(
	`delete from proben where probe = $1 and ablauf > now() and person is not distinct from $2 returning probe`, [probe, person])).length === 1;
// Eine Kennung, die schon einer anderen Person gehört, bleibt unberührt: dann false.
export const passkeyAnlegen = async (id, person, schluessel, zaehler, transporte) => (await q(
	`insert into passkeys (id, person, schluessel, zaehler, transporte) values ($1, $2, $3, $4, $5)
		on conflict (id) do update set schluessel = excluded.schluessel, zaehler = excluded.zaehler, transporte = excluded.transporte
		where passkeys.person = excluded.person returning id`,
	[id, person, schluessel, zaehler, transporte])).length === 1;
export const passkeyLaden = async (id) => (await q(`select id, person, schluessel, zaehler, transporte from passkeys where id = $1`, [id]))[0] ?? null;
export const passkeysVon = (person) => q(`select id, angelegt, zuletzt from passkeys where person = $1 order by angelegt`, [person]);
export const passkeyBenutzt = (id, zaehler) => q(`update passkeys set zaehler = $2, zuletzt = now() where id = $1`, [id, zaehler]);
export const passkeyLoeschen = (id, person) => q(`delete from passkeys where id = $1 and person = $2`, [id, person]);

// Push-Abos und Einstellungen.
export const einstellung = async (name) => (await q(`select wert from einstellungen where name = $1`, [name]))[0]?.wert ?? null;
// Überschreibt, anders als einstellungSetzen, einen vorhandenen Wert.
export const einstellungSchreiben = (name, wert) => q(
	`insert into einstellungen (name, wert) values ($1, $2) on conflict (name) do update set wert = excluded.wert`, [name, wert]);
export const einstellungLoeschen = (name) => q(`delete from einstellungen where name = $1`, [name]);
export const einstellungSetzen = (name, wert) => q(`insert into einstellungen (name, wert) values ($1, $2) on conflict (name) do nothing`, [name, wert]);
// Deutschland-Ticket je Person: setzt nur den Anfangswert der Suche beim Anhängen.
const dticket = (person) => `dticket:${String(person).trim().toLowerCase()}`;
export const hatDeutschlandticket = async (person) => (await einstellung(dticket(person))) === '1';
export const deutschlandticketSetzen = (person, an) => an ? einstellungSchreiben(dticket(person), '1') : einstellungLoeschen(dticket(person));
// „So funktioniert’s“ je Person: wann die Erklärung zuerst zu sehen war. Sie startet nur für Neue von selbst,
// also ohne Merker und ohne Reisen.
const erklaerung = (person) => `erklaerung:${String(person).trim().toLowerCase()}`;
export const erklaerungGesehen = async (person) => {
	const wert = await einstellung(erklaerung(person));
	return wert ? new Date(wert) : null;
};
export const erklaerungMerken = (person) => einstellungSetzen(erklaerung(person), new Date().toISOString());
export const ersteErklaerung = async (person) => !await erklaerungGesehen(person)
	&& !(await q(`select 1 from reisen where person = $1 limit 1`, [person])).length;
export const aboAnlegen = (person, {endpoint, p256dh, auth}) => q(
	`insert into abos (endpoint, person, p256dh, auth) values ($1, $2, $3, $4)
		on conflict (endpoint) do update set person = excluded.person, p256dh = excluded.p256dh, auth = excluded.auth`, [endpoint, person, p256dh, auth]);
export const abosVon = (person) => q(`select endpoint, p256dh, auth, angelegt from abos where person = $1 order by angelegt`, [person]);
export const aboLoeschen = (endpoint, person) => q(`delete from abos where endpoint = $1 and person = $2`, [endpoint, person]);

// Für die Admin-Seite: alle Personen, die irgendwo vorkommen, mit dem, was zu ihnen gehört.
export const personenUebersicht = async () => (await q(`
	with alle as (
		select person from reisen union select person from zugaenge union select person from passkeys
		union select person from abos union select person from einladungen
	)
	select a.person,
		(select count(*) from reisen r where r.person = a.person)::int as reisen,
		(select count(*) from passkeys p where p.person = a.person)::int as passkeys,
		(select count(*) from abos b where b.person = a.person)::int as geraete,
		greatest((select b.zuletzt from benutzung b where b.person = a.person),
			(select max(angelegt) from reisen r where r.person = a.person),
			(select max(zuletzt) from passkeys p where p.person = a.person),
			(select max(angelegt) from zugaenge z where z.person = a.person)) as zuletzt
	from alle a order by zuletzt desc nulls last, a.person`))
	.map((z) => ({...z, zuletzt: iso(z.zuletzt)}));

// Höchstens einmal je Minute, damit nicht jeder Seitenaufruf schreibt.
export const benutztMerken = (person) => q(
	`insert into benutzung (person) values ($1)
		on conflict (person) do update set zuletzt = now() where benutzung.zuletzt < now() - interval '1 minute'`, [person]);

// Wer gerade beobachtet wird: die aktiven Reisen aller Personen mit dem Stand ihrer letzten Runde.
export const liveReisen = async (jetzt = new Date()) => (await q(`
	select r.id, r.person, r.start_name as start, r.ziel_name as ziel, r.abfahrt, l.zeit as letzte,
		l.lage->'plan'->((l.lage->>'aktuell')::int) as zug, l.lage->'zugVersp' as zug_versp,
		l.lage->'ankunft'->>'erwartet' as erwartet, l.lage->'ankunft'->'abweichungMin' as abweichung
	from reisen r left join lateral (select zeit, lage from lagen where reise = r.id order by zeit desc limit 1) l on true
	where ${AKTIV} order by r.abfahrt`, [iso(jetzt)]))
	.map((z) => ({id: z.id, person: z.person, start: z.start, ziel: z.ziel, abfahrt: iso(z.abfahrt), letzte: iso(z.letzte),
		zug: z.zug?.zug ?? null, unterwegs: z.zug?.status === 'läuft', angekommen: z.zug?.status === 'fertig', ausfall: Boolean(z.zug?.ausfall),
		zugVersp: z.zug_versp ?? null, erwartet: z.erwartet ?? null, abweichungMin: z.abweichung ?? null}));

// Alle Reisen aller Personen, mit Runden und Lücken im Takt (Abstand über 7 Minuten).
export const alleReisen = async (limit = 30) => (await q(`
	with l as (
		select reise, zeit, extract(epoch from zeit - lag(zeit) over (partition by reise order by zeit)) / 60 as abstand
		from lagen
	), j as (
		select reise, count(*)::int as runden, max(zeit) as letzte, count(*) filter (where abstand > 7)::int as luecken
		from l group by reise
	)
	select r.id, r.person, r.start_name as start, r.ziel_name as ziel, r.abfahrt, r.status, r.gelesen_von,
		coalesce(j.runden, 0) as runden, j.letzte, coalesce(j.luecken, 0) as luecken
	from reisen r left join j on j.reise = r.id order by r.abfahrt desc limit $1`, [limit]))
	.map((z) => ({id: z.id, person: z.person, start: z.start, ziel: z.ziel, abfahrt: iso(z.abfahrt), status: z.status,
		gelesenVon: z.gelesen_von, runden: z.runden, letzte: iso(z.letzte), luecken: z.luecken}));

export const offeneEinladungen = async () => (await q(
	`select person, von, gueltig_bis from einladungen where eingeloest is null and gueltig_bis > now() order by gueltig_bis`))
	.map((z) => ({person: z.person, von: z.von, gueltigBis: iso(z.gueltig_bis)}));
export const einladungLoeschen = (person) => q(`delete from einladungen where person = $1 and eingeloest is null`, [person]);
export const claudeGelesen = async () => (await q(`select count(*)::int as n from reisen where gelesen_von = 'claude'`))[0].n;
