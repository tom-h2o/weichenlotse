// Fertig gebauter Kurzbefehl, über iCloud geteilt. Der Link steht in KURZBEFEHL_LINK;
// fehlt er oder sieht er nicht wie ein iCloud-Link aus, bleibt nur die Anleitung zum Selbstbauen.
const MUSTER = /^https:\/\/(www\.)?icloud\.com\/shortcuts\/[A-Za-z0-9]+\/?$/;

export function kurzbefehlLink() {
	const link = String(process.env.KURZBEFEHL_LINK || '').trim();
	return MUSTER.test(link) ? link : null;
}
