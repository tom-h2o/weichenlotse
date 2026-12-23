// „So funktioniert’s“: die Erklärung als Story über den ganzen Bildschirm, ohne Kopf- und Glasleiste.
// Nur hier wird die Anmeldung geprüft; Szenen und Beispiel (lib/erklaerung) brauchen weder Konto noch Datenbank.
// ?zurueck=<pfad>: wohin Schließen führt (nur Pfade dieser App, sonst die Startseite).
import {verlangt} from '../../lib/zugang.js';
import {szenen} from '../../lib/erklaerung/szenen.js';
import {zurueckPfad} from '../../lib/erklaerung/ablauf.js';
import Abspieler from './abspieler.js';

export const dynamic = 'force-dynamic';

export default async function SoGehts({searchParams}) {
	await verlangt();
	const {zurueck} = await searchParams;
	return <Abspieler szenen={szenen()} zurueck={zurueckPfad(zurueck)} />;
}
