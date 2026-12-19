# Angehängtes ändern, Alternativen nach Umstiegsbahnhof

Zwei kleine Änderungen, zusammen gebaut.

## 1. Angehängtes Stück ändern

**Zweck:** Wer sich für eine andere Anschlussverbindung entscheidet (etwa einen späteren RE), soll sie direkt tauschen können, statt zu entfernen und neu anzuhängen.

**Ziele**
- Pro Ende gibt es genau einen Knopf: „＋ Davor anhängen“ bzw. „＋ Danach anhängen“, wenn an diesem Ende nichts hängt; sonst „Vorn ändern“ bzw. „Hinten ändern“. Die Entfernen-Knöpfe auf Reise- und Ticketseite fallen weg.
- „Ändern“ öffnet die bekannte Suchseite mit `aendern=1`:
  - Das bisherige Ende (Ziel bzw. Start des angehängten Stücks) ist eingetragen, und die Suche läuft sofort.
  - Gesucht wird ab der Reise ohne das angehängte Stück.
  - Die aktuelle Verbindung (gleiche Zugfolge) ist mit „gewählt“ markiert und hat keinen Knopf.
- Antippen einer anderen Verbindung ersetzt das ganze angehängte Stück dieses Endes in einem Schritt. Ein anderer Bahnhof lässt sich eintragen.
- Unten auf der Seite steht „Angehängtes Stück entfernen“.
- Ändern ist nur erlaubt, solange das angehängte Stück noch nicht abgefahren ist (dieselbe Sperre wie Entfernen). Danach erscheint statt „ändern“ wieder „anhängen“ (nur hinten möglich).

**Nicht-Ziele:** Einzelne Züge innerhalb eines Stücks tauschen; Ticketzüge ändern.

**Festlegungen**
- Neue reine Funktion `ersetzen(reise, seite, abschnitte, endName)` in `lib/anhaengen.js`: erst `entfernen`, dann `anhaengen` auf das Ergebnis. Ticketgrenzen bleiben dadurch wie beim Anhängen. Sie bekommt einen eigenen Test.
- `darf()` liefert zusätzlich `aendernDavor`/`aendernDanach` (gleich `entfernenDavor`/`entfernenDanach`).
- `anhaengenAktion` bekommt im Formular `aendern=1`. Dann prüft sie die Sperre fürs Ändern und die Verbindung gegen die Reise ohne das Stück und ruft `ersetzen`. Ins Protokoll kommt der Eintrag `geaendert`.

## 2. Alternativen mit Abfahrtszeiten, gruppiert nach Umstiegsbahnhof

**Zweck:** Man sieht heute nur Ankunft und Puffer, nicht wann der Anschlusszug fährt. Und die Liste mischt Verbindungen ab verschiedenen Bahnhöfen.

**Ziele**
- In der zugeklappten Karte steht die Abfahrt jedes Zugs: „Ab Hannover Hbf 14:12 mit ICE 9, dann 15:02 RE 4“. Die Zeiten kommen mit Echtzeit, wie beim Plan: Ist ein Zug verspätet, steht die Planzeit durchgestrichen daneben (vorhandene `Zeit`-Komponente).
- Alternativen stehen in Gruppen je Umstiegsbahnhof (`ausstieg`) mit der Überschrift „Aussteigen in {Bahnhof}“.
  - Innerhalb einer Gruppe wird nach Ankunft sortiert, wie bisher.
  - Die Gruppen sind nach ihrer frühesten Ankunft geordnet.
  - Gesperrte Verbindungen bleiben in ihrer Gruppe und behalten ihre Markierung.
- Die Gruppierung ist eine reine Funktion `nachAusstieg(alternativen)` mit Test. Halte gelten als gleich nach `gleicherHalt`.

**Nicht-Ziele:** Keine Änderung daran, welche Alternativen gesucht oder gezeigt werden.

## Ansätze
- Ändern: eigene Seite (gewählt, nutzt die vorhandene Suchseite) gegenüber Bearbeiten direkt in der Reise. Das Bearbeiten in der Reise wurde schon beim Anhängen verworfen, weil die Seite sich jede Minute auffrischt.
- Gruppieren nach Umstiegsbahnhof (gewählt) gegenüber erlaubt/gesperrt. Gesperrte werden ohnehin nur gezeigt, wenn sie schneller wären, und sind bereits markiert.

## Dem Bauenden überlassen
- Gestaltung der Gruppenüberschrift und der „gewählt“-Markierung in den vorhandenen Stilen.
