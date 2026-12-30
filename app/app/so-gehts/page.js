// „So funktioniert’s“: die Erklärung als Story über den ganzen Bildschirm, ohne Kopf- und Glasleiste.
// Nur hier wird die Anmeldung geprüft; Szenen und Beispiel (lib/erklaerung) brauchen weder Konto noch Datenbank.
// ?zurueck=<pfad>: wohin Schließen führt (nur Pfade dieser App, sonst die Startseite).
import {verlangt} from '../../lib/zugang.js';
import {ohneZeilen, szenen} from '../../lib/erklaerung/szenen.js';
import {zurueckPfad} from '../../lib/erklaerung/ablauf.js';
import {erklaerungMerken} from '../../lib/speicher.js';
import Abspieler from './abspieler.js';
import {bausteine} from './bausteine.js';

export const dynamic = 'force-dynamic';

// Die Szenen hängen nur vom festen Beispiel ab: einmal errechnet, für alle Aufrufe.
const SZENEN = szenen();
const DATEN = ohneZeilen(SZENEN);

export default async function SoGehts({searchParams}) {
	const person = await verlangt();
	const {zurueck} = await searchParams;
	// Gesehen ist gesehen, auch wenn sie gleich geschlossen wird. Scheitert das Merken, erscheint die Seite trotzdem.
	await erklaerungMerken(person).catch(() => null);
	return <Abspieler szenen={DATEN} teile={bausteine(SZENEN)} zurueck={zurueckPfad(zurueck)} />;
}
