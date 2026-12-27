// Web-Push an die Geräte einer Person. Das Schlüsselpaar erzeugt die App beim ersten Gebrauch selbst
// und legt es in der Datenbank ab; es steht in keiner Einstellung und in keinem Code.
import * as webpush from 'web-push';
import {einstellung, einstellungSetzen, abosVon, aboLoeschen} from './speicher.js';

let paar;
export async function schluessel() {
	return paar ??= (async () => {
		let wert = await einstellung('vapid');
		if (!wert) {
			await einstellungSetzen('vapid', JSON.stringify(webpush.generateVAPIDKeys()));
			wert = await einstellung('vapid');
		}
		return JSON.parse(wert);
	})().catch((e) => { paar = undefined; throw e; });
}
export const oeffentlich = async () => (await schluessel()).publicKey;

// Die Push-Dienste der Browser: Chrome und Android, Firefox, Safari, Edge. Eine andere Adresse kommt von keinem Browser,
// und die App riefe sie von ihrem Server aus auf.
const DIENSTE = ['googleapis.com', 'google.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];
export function istPushDienst(endpoint) {
	let u;
	try { u = new URL(endpoint); } catch { return false; }
	return u.protocol === 'https:' && !u.port && !u.username && !u.password
		&& DIENSTE.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`));
}

const absender = () => process.env.VERCEL_PROJECT_PRODUCTION_URL
	? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://github.com/tom-h2o/weichenlotse';

// Schickt eine Nachricht an alle Geräte der Person. Abgemeldete Geräte werden entfernt.
export async function senden(person, {titel, text, adresse = '/', kennung}) {
	const abos = await abosVon(person);
	if (!abos.length) return {gesendet: 0, geraete: 0};
	const {publicKey, privateKey} = await schluessel();
	let gesendet = 0;
	await Promise.all(abos.map(async (a) => {
		try {
			await webpush.sendNotification({endpoint: a.endpoint, keys: {p256dh: a.p256dh, auth: a.auth}},
				JSON.stringify({titel, text, adresse, kennung}),
				{vapidDetails: {subject: absender(), publicKey, privateKey}, TTL: 3600, urgency: 'high', timeout: 8000});
			gesendet += 1;
		} catch (e) {
			if (e?.statusCode === 404 || e?.statusCode === 410) await aboLoeschen(a.endpoint, person);
			else console.log(`push: ${e?.statusCode ?? e?.code ?? 'Fehler'} bei ${new URL(a.endpoint).host}`);
		}
	}));
	return {gesendet, geraete: abos.length};
}
