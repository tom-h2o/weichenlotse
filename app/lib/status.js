// Statusprüfung für Admins: Jede Quelle wird live gefragt, jede mit eigener Frist.
// Hängt eine, wird nur sie rot; die Seite lädt trotzdem.
import {einstellung, aktiveReisen, suchenHeute, TAGESBUDGET} from './speicher.js';
import {haltSuchen, tafel, hatBahnZugang} from './quellen.js';
import {hatClaude} from './claude.js';

export const TAKT_MAX_MIN = 10;
const HAMBURG_HBF = 'de:02000:10950';

// Der Zeitgeber ruft alle 5 Minuten. Ohne laufende Reise ist ein alter Takt kein Fehler.
export function taktUrteil(letzter, aktiv, jetzt = Date.now()) {
	const reisen = aktiv === 1 ? '1 Reise läuft' : `${aktiv} Reisen laufen`;
	if (!letzter) return {ok: aktiv === 0, text: aktiv ? `noch nie gerufen, ${reisen}` : 'noch nie gerufen, keine Reise läuft'};
	const min = Math.round((jetzt - Date.parse(letzter)) / 60_000);
	const her = min < 1 ? 'gerade eben' : `vor ${min} min`;
	if (!aktiv) return {ok: true, text: `zuletzt ${her}, keine Reise läuft`};
	return {ok: min <= TAKT_MAX_MIN, text: `zuletzt ${her}, ${reisen}`};
}

// Führt eine Prüfung mit Frist aus. fn bekommt ein AbortSignal und liefert einen kurzen Text.
export async function mitFrist(name, fn, ms = 8000) {
	const start = Date.now();
	const steuerung = new AbortController();
	let uhr;
	const frist = new Promise((_, nein) => { uhr = setTimeout(() => { steuerung.abort(); nein(new Error(`keine Antwort nach ${ms / 1000} s`)); }, ms); });
	try {
		const text = await Promise.race([fn(steuerung.signal), frist]);
		return {name, ok: true, ms: Date.now() - start, text: typeof text === 'string' ? text : 'antwortet'};
	} catch (e) {
		return {name, ok: false, ms: Date.now() - start, text: String(e?.message || e).slice(0, 160)};
	} finally {
		clearTimeout(uhr);
	}
}

export async function pruefen() {
	return Promise.all([
		mitFrist('Datenbank', async () => `${await suchenHeute()} von ${TAGESBUDGET} Suchen heute`),
		mitFrist('Transitous', async (signal) => {
			const halt = await haltSuchen('Hamburg Hbf', signal);
			if (!halt) throw new Error('Bahnhofssuche ohne Treffer');
			return 'Bahnhofssuche antwortet';
		}),
		mitFrist('Prognose der Bahn (OpenBoards)', async (signal) => {
			if (!hatBahnZugang()) throw new Error('DB_CLIENT_ID oder DB_API_KEY fehlt');
			const eintraege = await tafel('departures', HAMBURG_HBF, Date.now(), signal);
			return `Tafel Hamburg Hbf: ${eintraege.length} Abfahrten`;
		}),
		mitFrist('Claude (Rückfall beim Lesen)', async () => {
			if (!hatClaude()) throw new Error('ANTHROPIC_API_KEY fehlt, unbekannte Textformate scheitern');
			return 'Schlüssel hinterlegt';
		}),
		mitFrist('Push', async () => {
			if (!(await einstellung('vapid'))) throw new Error('noch keine Schlüssel, entstehen beim ersten Einschalten');
			return 'Schlüssel vorhanden';
		}),
		mitFrist('Zeitgeber (alle 5 Minuten)', async () => {
			const u = taktUrteil(await einstellung('takt'), (await aktiveReisen()).length);
			if (!u.ok) throw new Error(u.text);
			return u.text;
		}),
	]);
}
