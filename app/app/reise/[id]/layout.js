// Die Reise und darüber, im Slot blatt, ein Halt als Blatt von unten (siehe @blatt/(.)halt).
// Eigene Suspense-Grenze für das Blatt: Lädt Next den Slot nach, etwa beim Schließen nach einem Auffrischen,
// wartet nur das Blatt. Sonst griffe die Grenze der App und ersetzte die Reise kurz durch die Ladeanzeige.
import {Suspense} from 'react';

export default function ReiseRahmen({children, blatt}) {
	return <>{children}<Suspense fallback={null}>{blatt}</Suspense></>;
}
