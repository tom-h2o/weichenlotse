// Die Bilder der sechs Szenen von „So funktioniert’s“, je Szene eine Komponente, nach der id aus lib/erklaerung/szenen.js.
//
// Vertrag zwischen Abspieler und Szene: Eine Szene bekommt {daten, aktiv, ruhig}.
// - daten: das Szenen-Objekt aus szenen() (id, titel, untertitel, sprecher und die errechneten Werte). Die Szene zeigt
//   nur diese Werte und ruft keine Logik der App auf.
// - aktiv: Die Szene ist die gezeigte und der Abspieler hat begonnen. Animationen laufen nur dann (Klasse oder
//   Keyframes erst mit aktiv); vorher zeigt die Szene ihr erstes Bild. Der Abspieler hängt nur die gezeigte Szene ein
//   und hängt sie beim Wiederkommen neu ein: Ihre Animationen beginnen dann von vorn.
// - ruhig: „Bewegung reduzieren“. Die Szene zeigt sofort ihr Endbild, ohne jede Bewegung, und läuft nicht weiter. Die
//   CSS-Regeln der Szene schalten Animationen zusätzlich unter @media (prefers-reduced-motion: reduce) ab: Vor dem
//   Einhängen kennt der Abspieler die Einstellung noch nicht.
//   ruhig kommt auch ohne „Bewegung reduzieren“: Wer in der Pause zu einer Szene wechselt, sieht ihr Endbild statt
//   eines leeren ersten Bildes. Geht es weiter, hängt der Abspieler die Szene neu ein (ruhig false) und sie läuft von
//   vorn, im Takt mit dem Fortschrittsbalken. Das Endbild muss also allein aus ruhig entstehen, ohne Animation.
// - Anhalten (Halten, Pause, Hintergrund) ist Sache des Abspielers: Er setzt die Klasse .steht, darunter stehen alle
//   CSS-Animationen still (animation-play-state), und laufen danach an derselben Stelle weiter. Darum nur CSS-Animationen
//   (Keyframes, Transitions) und keine Zeitgeber in JS; animiert werden nur transform und opacity.
// - Überschrift, Untertitel und der vorgelesene Text (daten.sprecher) setzt der Abspieler. Das Bild der Szene ist für
//   Screenreader ausgeblendet (aria-hidden) und darf keine Bedienelemente enthalten: Tippen gehört dem Abspieler.
// - Schriftgrößen in rem; wird das Bild bei großer Schrift höher als der Bildschirm, scrollt die Bühne.

// Platzhalter bis zu den echten Szenen: Titel und Untertitel.
function Platzhalter({daten}) {
	return (
		<div className="sg-platzhalter">
			<strong>{daten.titel}</strong>
			<span>{daten.untertitel}</span>
		</div>
	);
}

export const SZENEN = {
	anlegen: Platzhalter,
	unterwegs: Platzhalter,
	verspaetung: Platzhalter,
	alternativen: Platzhalter,
	rueckfrage: Platzhalter,
	rueckblick: Platzhalter,
};
