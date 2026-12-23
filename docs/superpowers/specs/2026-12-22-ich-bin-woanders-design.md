# „Ich bin woanders“: Standort korrigieren

Stand: 2026-12-22. Wunsch von Thomas, im Gespräch entwickelt.

## Warum

Die App kennt deinen echten Standort nicht. Sie leitet aus Plan, Echtzeit und Antworten ab, wo du sein müsstest. Stimmt das nicht mehr, sind alle Empfehlungen falsch. Typische Fälle:
- ein „sicherer“ Umstieg, der trotzdem verpasst wurde (dazu fragt die App nicht),
- ein früherer oder späterer Zug,
- ein spontaner Umweg.

Man soll das in wenigen Sekunden geraderücken können: „Ich sitze im Zug X“ oder „Ich bin am Bahnhof Y“. Die App rechnet ab dort neu und darf dafür live bei der Bahn suchen.

## Ziele

- Auf der Reiseseite steht unten immer ein leiser Knopf **„Ich bin woanders“**. Er gilt, solange die Reise läuft (beobachtet und nicht beendet). Er öffnet ein Blatt von unten, im gleichen Muster wie das Halt-Blatt.
- Im Blatt gibt es zwei Wege:
  - **Im Zug**
    - Feld „z. B. RE 4“ (Label „Zug“) und darunter „Eingestiegen in“, ein Bahnhofsfeld.
    - Das Bahnhofsfeld ist mit dem letzten Bahnhof vorbelegt, an dem die App dich vermutet: dem Abfahrtsbahnhof des aktuellen Abschnitts, oder dem Ankunftsbahnhof des zuletzt fertigen Abschnitts, wenn man dort steht.
    - Knopf „Übernehmen“.
  - **Am Bahnhof**
    - Bahnhofsfeld, vorbelegt wie oben.
    - Darunter die nächsten Verbindungen von dort zum Ziel, jede mit „Die nehme ich“ (erlaubt bzw. gesperrt wie bei den Alternativen).
- **Zug finden („Im Zug“)**
  1. Erst unter den Zügen, die die App schon kennt: Abgleich wie beim Eintippfeld der Rückfrage (`zugFinden`), dort aber mit dem neuen Bahnhof als Station.
  2. Sonst live: die Abfahrten am Einstiegsbahnhof abfragen und nach Namen abgleichen (Schreibweise egal, wie `zugSchluessel`).
- **Welche Fahrt, wenn der Name mehrfach passt** (Nahverkehr: „RE 4“ ist eine Linie im Takt; bei ICE und IC ist die Nummer pro Tag eindeutig):
  1. Nur Fahrten über den Einstiegsbahnhof, mit Abfahrt dort (Echtzeit vor Plan) im Fenster von „seit“ bis jetzt + 10 min. Die 10 Minuten decken einen Zug, der noch steht oder verspätet ist. „Seit“ ist der frühere von zwei Zeitpunkten: die bekannte Ankunft dort (Plan bzw. Echtzeit) und jetzt − 90 min. So wird auch ein früherer Zug gefunden, mit dem man eher dort war als geplant. *(Entscheidung von Claude.)*
  2. Nur Fahrten in Richtung Ziel: Der nächste Halt der Fahrt nach dem Einstiegsbahnhof liegt näher am Ziel als der Einstiegsbahnhof selbst (Luftlinie aus den Koordinaten der Halte). Gegenrichtung fällt so heraus. Fahrten, die den Bahnhof vor dem Fenster passiert haben, sind schon durch Schritt 1 draußen. Beispiel: Wer in Stuttgart einsteigt, bekommt den RE 4 hinter Ulm nie angeboten. *(Entscheidung von Claude: Die Richtung hängt nicht an der Verbindungssuche, weil die eine langsame, überholte Fahrt weglassen kann.)*
  3. Bleibt genau eine Fahrt: übernehmen. Bleiben mehrere: kurze Auswahl zum Antippen, je Zeile „RE 4 → Friedrichshafen · ab Stuttgart 21:34“. Bleibt keine: ruhiger Satz „RE 4 ist ab Stuttgart nicht in Richtung <Ziel> gefahren.“ mit dem Angebot, stattdessen „Am Bahnhof“ zu wählen.
- **Übernehmen** heißt: Der Rest des Plans wird ersetzt.
  - Behalten werden die fertigen Abschnitte. Danach folgt die neue Verbindung: ab dem Einstiegsbahnhof mit der gewählten Fahrt als erstem Zug, bzw. ab dem gewählten Bahnhof.
  - **Weiterfahrt ab der Fahrt („Im Zug“):** Die schnellste Verbindung zum Ziel, deren erster Zug die Fahrt ist und die das Ticket erlaubt (Logik wie `weiterOption`). Ist keine erlaubt, dann die schnellste überhaupt; die Lage zeigt danach wie gewohnt „nur ohne Zugbindung“. Liefert die Verbindungssuche ab dem Einstiegsbahnhof die Fahrt nicht als ersten Zug, etwa weil sie überholt wird, wird der Plan gebaut aus der Fahrt selbst (Zuglauf) bis zu dem ihrer Halte, ab dem eine Suche zum Ziel die früheste Ankunft liefert. Dabei sind höchstens 3 Suchen erlaubt. Genügt das nicht, dann die Fahrt bis zu ihrem Endhalt. Die Runde bietet ab dort wie immer Alternativen an. *(Entscheidung von Claude.)*
  - Wie bei „Die nehme ich“ wird die Weiterverfolgung für den Rückblick gemerkt.
  - Im Verlauf steht ein Eintrag, z. B. „Korrigiert: im RE 4 ab Stuttgart“ oder „Korrigiert: am Bahnhof Ulm“.
- Zwischen dem letzten bekannten Halt und dem neuen Startbahnhof zeigt die App keinen Umstieg, keine Umstiegswarnung und keinen „Anschluss verpasst“. Man ist ja dort.
- Eine offene Rückfrage gilt mit der Korrektur als beantwortet („nein“ zum gefragten Zug, außer die Korrektur nennt genau diesen Zug: dann „ja“).
- **Rückfrage-Feld angleichen:** Das Eintippfeld der Rückfrage nutzt dieselbe Mehrdeutigkeitsregel (Fenster mit den 10 Minuten nach vorn, Richtung, Auswahl bei mehreren) statt „Abfahrt am nächsten an jetzt“. Züge, die es heute findet, findet es weiterhin.
- Nach einer Korrektur bietet die Reiseseite „Zurück zur gebuchten Verbindung“ nur noch an, wenn deren Zug am Bahnhof abfährt, an dem man nach der Korrektur ist (bzw. an dem die neue Verbindung beginnt). Sonst nicht. Die Entscheidung fällt außerhalb der Regeln in `lib/lage.js`, etwa in `lib/deutung.js` anhand einer Markierung in `zustand`. *(Entscheidung von Claude.)*
- Zugbindung, Ampel und Push gelten nach der Korrektur wie nach „Die nehme ich“: Die nächste Runde rechnet sie aus dem neuen Plan.

## Nicht-Ziele

- Keine GPS- oder Geräte-Ortung.
- Keine Korrektur in die Vergangenheit (etwa „ich war vor einer Stunde in X“). Es zählt, wo man jetzt ist.
- Keine Änderung an Push-Texten, `kopf().text`, `empfehlung()`, `lib/melden.js` und den Stufen, Schwellen und Regeln in `lib/lage.js` außer dem Punkt „kein Umstieg zum neuen Startbahnhof“.

## Anti-Ziele

- Fragen, wo Raten sicher wäre, oder Raten, wo zwei Fahrten wirklich möglich sind.
- Eine Fahrt anbieten, die nicht über den Einstiegsbahnhof gefahren ist.
- Eine Korrektur, die still scheitert: Wenn die Suche nicht antwortet, sagt die App das, und der Plan bleibt unverändert.

## Ansätze

- **A (gewählt): Transitous-Abfahrten am Einstiegsbahnhof.** Die Abfahrten am Bahnhof („stoptimes“) liefern je Fahrt die tripId, die die App ohnehin für Zugläufe und Verbindungen nutzt. Die Richtung kommt aus den Koordinaten der Halte, die Weiterfahrt aus der Verbindungssuche (siehe „Übernehmen“). Das sind ein bis wenige Abrufe mehr, und es passt zu den vorhandenen Daten. Die Suchen zählen auf das Tagesbudget.
- B: Abfahrtstafel der Bahn (Open Boards) und dann die Fahrt in Transitous über die Nummer suchen. Verworfen: zwei Quellen, wackliger Abgleich, 30-Minuten-Fenster.
- C: Nur bekannte Züge, wie im Rückfrage-Feld. Verworfen: Das löst den allgemeinen Fall nicht.

## Vorgaben

- Logik (Kandidaten filtern, Richtung, Wahl, neuer Plan, Vorbelegung des Bahnhofs) als reine Funktionen in `lib/` mit node:test. Texte in `lib/deutung.js`. Seiten rendern nur.
- Server-Aktionen: `verlangt()` und `reiseLaden(id, person)` vor jedem Schreiben. Eingaben nie roh speichern. Übernahme nur auf einer frischen Lage (wie `lageNachRunde`).
- Live-Abrufe über `messen()`, mit Zeitlimit. Fehler zeigt die App als ruhigen Satz an, der Plan bleibt.
- Tippflächen mindestens 44 px. Keine px-Schriftgrößen.

## Dem Umsetzer überlassen

- Wie die Stoptimes-Abfrage von Transitous genau heißt und welche Felder sie liefert (vorher mit einem echten Abruf prüfen und im Bericht nennen). Ebenso das Zeitfenster der Abfrage innerhalb der Regel oben.
- Wie die Lage „kein Umstieg zum neuen Startbahnhof“ erkennt, etwa über eine Markierung am ersten neuen Abschnitt. Hauptsache, alte gespeicherte Reisen rechnen unverändert.
- Ob das Blatt eine eigene Route ist (wie das Halt-Blatt über `@blatt`) oder ein Dialog auf der Reiseseite.
