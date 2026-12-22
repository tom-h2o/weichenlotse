# Rückfrage: anderen Zug eintippen

Stand: 2026-12-22. Wunsch von Thomas: Bei „Sitzt du im RE 2?“ führt „Anderer Zug …“ nur nach unten zu den Alternativen. Man soll direkt eintippen können, in welchem Zug man sitzt.

## Warum

Im Zug in zwei Sekunden sagen, wo man sitzt, ohne zu scrollen und in der Liste zu suchen.

## Ziel

- In der Rückfrage-Karte steht unter „Ja, drin“ / „Nein, noch in X“ statt des Textknopfs „Anderer Zug …“ ein Eingabefeld (Platzhalter „Anderer Zug, z. B. RE 4“) mit Knopf „Übernehmen“ (Wartezustand wie die anderen Knöpfe).
- Abgleich nur mit Zügen, die die App schon kennt: der erste Zug jeder Verbindung ab dem Bahnhof der Frage (Alternativen und „Weitere Verbindungen“), so wie sie nach einem „Nein“ gerechnet werden.
- Schreibweise egal: Groß/klein und Leerzeichen zählen nicht. „RE4“, „RE 4“, „re4“ und die Nummer in Klammern („26414“) treffen „RE4 (26414)“; „ICE 654“ trifft auch „ICE654“.
- Ein Treffer: Die Verbindung wird übernommen wie mit „Die nehme ich“ (auch eine nicht erlaubte, wie „Trotzdem nehmen“); die Frage gilt als beantwortet („nein“ zum gefragten Zug).
- Mehrere Treffer (z. B. zwei RE 4 im Stundentakt): der, dessen Abfahrt am Bahnhof der jetzigen Zeit am nächsten liegt — man sitzt ja meist schon drin.
- Kein Treffer: Die Antwort gilt als „Nein“ wie heute bei „Anderer Zug …“, die Seite springt zu den Alternativen, und oben bei den Alternativen steht ein ruhiger Satz: „RE 7 fährt in keiner gefundenen Verbindung ab <Bahnhof>. Wähle unten.“ (Eingabe so, wie getippt, gekürzt auf 20 Zeichen.)
- Leere Eingabe: wie heute „Anderer Zug …“ (springt zu den Alternativen).

## Nicht-Ziele

- Keine neue Abfrage bei der Bahn (keine Abfahrtstafel, keine neue Suche über das hinaus, was ein „Nein“ ohnehin auslöst).
- Keine Vorschlagsliste beim Tippen.
- Keine Änderung an Push-Texten, `kopf().text`, `empfehlung()`, `lib/melden.js`, Stufen und Regeln in `lib/lage.js`.

## Ansätze

- **A (gewählt): nur bekannte Züge.** Klein, ehrlich; ein Zug außerhalb der Suche lässt sich nicht eintragen.
- B: Abfahrten live nachschlagen und ab dem eingetippten Zug neu rechnen. Verworfen: deutlich größer (neue Abfrage, Fehlerfälle, Weiterfahrt neu suchen).

## Vorgaben

- Abgleich als reine Funktion in `lib/` mit node:test-Tests (Schreibweisen, mehrere Treffer, kein Treffer, leere Eingabe).
- Server-Aktion: `verlangt()` und `reiseLaden(id, person)` vor jedem Schreiben; Eingabe nur über den Abgleich, nie roh gespeichert oder in SQL; im Satz für „kein Treffer“ gekürzt und von React escaped.
- Tippflächen mindestens 44 px; das Feld hat ein sichtbares oder per `aria-label` gesetztes Label.
- Texte in `lib/deutung.js`.

## Dem Umsetzer überlassen

- Ob der Abgleich vor oder nach dem Neurechnen mit „Nein“ läuft. Maßgeblich: Es zählen die Verbindungen ab dem Bahnhof der Frage, wie sie nach „Nein“ gelten; ein Zug, der dort schon abgefahren ist, in dem man aber sitzt, muss treffen können, wenn die Suche ihn kennt.
- Wie der Satz für „kein Treffer“ zur Seite kommt (z. B. Suchparameter beim Redirect).
