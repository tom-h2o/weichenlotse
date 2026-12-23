// „Ich bin woanders“ als Blatt über der Reise: Fängt den Weg von der Reise zu woanders ab. Direkt aufgerufen oder neu
// geladen zeigt dieselbe Adresse die volle Seite (woanders/page.js). Das Blatt steht hier und nicht in der Seite,
// damit es offen bleibt, während die Seite darin wechselt (Auswahl, Verbindungen ab einem Bahnhof).
// Die Reise darunter frischt nicht auf, solange es offen ist: Jedes Auffrischen suchte sonst live neu.
import Blatt from '../../../../blatt.js';
import {BLATT_TITEL} from '../../woanders/inhalt.js';

export default function WoandersBlatt({children}) {
	return <Blatt titelId={BLATT_TITEL} auffrischen={false}>{children}</Blatt>;
}
