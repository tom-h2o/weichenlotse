// Zugang über die Pforte (login.040labs.de): prüft das signierte Token aus dem Cookie, ohne Datenbank.
// Ohne Next, weil auch proxy.js und die Tests es benutzen.
import {authenticate} from 'pforte-auth/server';

export const APP = 'weichenlotse';

// Der Testnutzer des Pakets (PFORTE_TEST_USER) darf nie an echte Daten. Vorschauen haben die Datenbank der Produktion.
export const testnutzerVerboten = () => Boolean(process.env.PFORTE_TEST_USER) && Boolean(process.env.DATABASE_URL);

// {ok: true, user: {id, name, role}} oder {ok: false, status, error}. Schreibende Anfragen brauchen den eigenen Origin.
export async function pruefeZugang(anfrage) {
	if (testnutzerVerboten()) return {ok: false, status: 500, error: 'misconfigured'};
	return authenticate(anfrage, {app: APP});
}

// Die Absage der Schnittstellen. Der Browser erkennt an error, ob sich ein neuer Zugang lohnt (zugang-browser.js).
export const absage = (zugang) => Response.json({error: zugang.error}, {status: zugang.status, headers: {'Cache-Control': 'no-store'}});
