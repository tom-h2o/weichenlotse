// Ein Halt als Blatt über der Reise: Fängt die Wege von der Reise zu halt/<i>/<j> ab. Direkt aufgerufen
// oder neu geladen zeigt dieselbe Adresse die volle Seite (halt/[i]/[j]/page.js).
// Das Blatt steht hier und nicht in der Seite, damit es beim Wechsel zum Halt davor oder danach offen bleibt.
import Blatt from '../../../../blatt.js';
import {BLATT_TITEL} from '../../halt/[i]/[j]/inhalt.js';

export default function HaltBlatt({children}) {
	return <Blatt titelId={BLATT_TITEL}>{children}</Blatt>;
}
