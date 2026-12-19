// Ablage in Neon Postgres. Ohne DATABASE_URL läuft der Sammler trotzdem, speichert aber nichts.
import {neon} from '@neondatabase/serverless';

const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
export const hatSpeicher = Boolean(sql);

let bereit;
const tabellen = () => bereit ??= (async () => {
	await sql`create table if not exists runden (
		id bigserial primary key,
		zeit timestamptz not null default now(),
		fahrt text not null,
		dauer_ms integer,
		kurz jsonb,
		roh jsonb
	)`;
	await sql`create index if not exists runden_fahrt_zeit on runden (fahrt, zeit)`;
	await sql`create table if not exists zustand (
		fahrt text primary key,
		daten jsonb not null,
		geaendert timestamptz not null default now()
	)`;
})().catch((e) => { bereit = undefined; throw e; });

export async function zustandLaden(fahrt) {
	if (!sql) return null;
	await tabellen();
	const zeilen = await sql`select daten from zustand where fahrt = ${fahrt}`;
	return zeilen[0]?.daten ?? null;
}

export async function zustandSpeichern(fahrt, daten) {
	if (!sql) return;
	await tabellen();
	await sql`insert into zustand (fahrt, daten) values (${fahrt}, ${JSON.stringify(daten)}::jsonb)
		on conflict (fahrt) do update set daten = excluded.daten, geaendert = now()`;
}

export async function rundeSpeichern(fahrt, dauerMs, kurz, roh) {
	if (!sql) return;
	await tabellen();
	await sql`insert into runden (fahrt, dauer_ms, kurz, roh)
		values (${fahrt}, ${dauerMs}, ${JSON.stringify(kurz)}::jsonb, ${JSON.stringify(roh)}::jsonb)`;
}

// Übersicht je Fahrt: wie viele Runden, von wann bis wann, wie gleichmäßig der Takt war.
export async function stand() {
	if (!sql) return null;
	await tabellen();
	return sql`
		with r as (
			select fahrt, zeit, dauer_ms, pg_column_size(roh) as bytes,
				extract(epoch from zeit - lag(zeit) over (partition by fahrt order by zeit)) / 60 as abstand_min
			from runden
		)
		select fahrt, count(*)::int as runden, min(zeit) as erste, max(zeit) as letzte,
			round(avg(dauer_ms))::int as dauer_ms_mittel, max(dauer_ms) as dauer_ms_max,
			round(avg(abstand_min)::numeric, 1)::float as abstand_min_mittel,
			round(max(abstand_min)::numeric, 1)::float as abstand_min_max,
			count(*) filter (where abstand_min > 7)::int as luecken_ueber_7_min,
			round(sum(bytes) / 1024.0)::int as kb
		from r group by fahrt order by min(zeit) desc`;
}
