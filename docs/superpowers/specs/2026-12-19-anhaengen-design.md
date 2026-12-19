# Züge vor den Start oder hinter das Ziel anhängen

## Zweck
Der Kurzbefehl liest oft nur das gekaufte Ticket. Ein Stück, das man mit dem Deutschland-Ticket fährt (vor dem ersten oder nach dem letzten Fernzug), fehlt dann in der Reise. Heute bleibt nur, die ganze Verbindung im DB Navigator nachzubauen und als Text einzufügen. Das bleibt der normale Weg; das Anhängen in der App ist ein Notnagel für den Fall, dass im geteilten Text etwas fehlt, und soll deshalb schlank bleiben. Künftig soll man in der App einen neuen Start oder ein neues Ziel eingeben, aus den gefundenen Verbindungen eine antippen und sie an die Reise hängen. Die App beobachtet die Reise dann bis zum echten Ziel: Umstieg, Ankunft, Alternativen.

## Ziele
- Einstellung je Person: „Ich habe ein Deutschland-Ticket“ (Schalter unter Einstellungen). Charlotte hat ihre eigene.
- Auf der Ticketseite (nach dem Anlegen) und auf der Reiseseite zwei Einstiege: „＋ Davor anhängen“ und „＋ Danach anhängen“.
- Eigene Seite `/reise/[id]/anhaengen?seite=davor|danach`:
  - Feld für den Bahnhof mit Vorschlägen beim Tippen.
  - Schalter „Nur Nahverkehr (Deutschlandticket)“. Er ist an, wenn die Person die Einstellung gesetzt hat, und lässt sich je Suche umschalten.
  - **Danach:** Verbindungen ab dem bisherigen Ziel, Abfahrt frühestens bei der Planankunft. Jede Zeile zeigt Abfahrt, Ankunft, Züge, Umstiege und die Umstiegszeit zum bisherigen letzten Zug.
  - **Davor:** Verbindungen zum bisherigen Start, Ankunft spätestens bei der Planabfahrt des ersten Zugs. Jede Zeile zeigt die Umstiegszeit zum ersten Zug.
  - Antippen einer Verbindung hängt ihre Züge an und führt zurück zur Reise bzw. zur Ticketseite.
- Angehängte Züge stehen auf „nicht auf dem Ticket“ und tragen die Markierung `angehaengt`. Sie lassen sich wieder entfernen (je Ende das ganze angehängte Stück), solange der erste dieser Züge noch nicht abgefahren ist. Die Züge aus dem Ticket lassen sich nicht entfernen.
- Unterwegs ist nur noch „Danach“ möglich. „Davor“ gibt es nur, solange der erste Zug noch nicht abgefahren ist.

## Nicht-Ziele
- Kein Einfügen von Zügen mitten in die Reise, kein Umbauen der Ticketzüge.
- Keine Busse und Straßenbahnen in der Suche: Die App beobachtet Züge (Transitous-Zuglauf, Bahn-Tafel). Die Suche nutzt dieselben Verkehrsmittel wie heute; „Nur Nahverkehr“ heißt Regionalzüge und S-Bahn.
- Die Deutschland-Ticket-Einstellung ändert nichts an der Alternativen-Rechnung; sie setzt nur den Anfangswert des Suchschalters.

## Anti-Ziele
- Die App darf nicht behaupten, die Zugbindung sei aufgehoben, wenn nur ein angehängter Zug (eigenes Ticket, z. B. Deutschland-Ticket) zu spät kam und deshalb der Ticketzug verpasst wird. Das deckt das Sparpreis-Ticket nicht ab, weil es ein getrennter Fahrschein ist.
- Die App darf keinen Fernzug als „erlaubt“ vorschlagen auf einem Stück, das nicht auf dem Ticket steht. Für das Stück hinter dem Ticketziel ist das heute schon so. Für ein Stück vor dem Ticketstart muss es neu dazukommen.
- Eine laufende Reise darf durch das Anhängen nicht ihre Beobachtung verlieren.

## Ansätze
1. **Eigene Seite zum Anhängen (gewählt).** Server-gerendert wie die übrigen Seiten. Die Suche läuft über GET-Parameter, das Anhängen über eine Server-Aktion. Nur die Bahnhofsvorschläge brauchen eine kleine Client-Komponente. Stört nicht das minütliche Auffrischen der Reiseseite.
2. Aufklappende Suche auf der Reiseseite: flüssiger, aber die Seite frischt sich jede Minute auf und wird noch länger.
3. Zweiten Navigator-Text einfügen: schnell gebaut, ist aber genau der Umweg, den der Nutzer vermeiden will.

## Festlegungen
- **Einstellung:** Tabelle `einstellungen`, Name `dticket:<person>` (kleingeschrieben), Wert `1`. Ein Schalter in einer eigenen Karte „Deutschland-Ticket“ unter Einstellungen, umgesetzt als Server-Aktion.
- **Bahnhofsvorschläge:** neue Funktion in `lib/quellen.js`, die die Treffer der Transitous-Geocode-Suche als Liste liefert (bis zu 6, Bahnhöfe zuerst). Neue Route `/api/halte?q=…`, nur für angemeldete Personen. Die Client-Komponente fragt ab 2 Zeichen mit Verzögerung (ca. 250 ms). Gewählt wird per Tipp; ein verstecktes Feld trägt `id`, `name` und `ort`.
- **Suche:** `verbindungen()` in `lib/quellen.js` bekommt Optionen: `ankunft` (Transitous `arriveBy=true`) und `nurNah` (transitModes `REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN`). Je Suche 6 Verbindungen, gezählt über `suchenZaehlen`. Verbindungen mit Ausfall oder Flixtrain werden wie heute ausgeblendet.
- **Anhängen (neue reine Funktion in `lib/anlegen.js`, getestet):** Sie nimmt die Reise, die Seite und die gewählten Abschnitte der Verbindung und liefert die neuen `daten` plus die Spaltenwerte:
  - `abschnitte` mit den neuen Zügen (`aufTicket: false`, `angehaengt: true`, `fern` aus Transitous, `tripId` aus der Suche).
  - `startHalt` bzw. `zielHalt`, `start`/`ziel`, `abfahrt`/`ankunft` werden angepasst.
  - `ticket.ziel` wird beim Anhängen „danach“ auf das bisherige Ziel gesetzt, falls es leer war.
  - Neu: `ticket.start` wird beim Anhängen „davor“ auf den bisherigen Start gesetzt, falls es leer war.
  - `planUrsprung` bekommt die angehängten Züge an derselben Seite dazu.
- **Speichern:** `reiseAendern` kann zusätzlich `start_name`, `ziel_name`, `abfahrt`, `ankunft` setzen. Nach dem Anhängen oder Entfernen werden `zustand.suchen` geleert (die Suchen zielten aufs alte Ziel), ein Protokolleintrag `angehaengt`/`entfernt` geschrieben, und bei laufender Reise (Status `bereit`, Beobachtung begonnen) wird wie bei „Die nehme ich“ sofort eine Runde gerechnet.
- **Was „angehängt“ heißt (eigene Festlegung):** Alle neuen Regeln richten sich nach der Markierung `angehaengt`, nicht nach dem Haken `aufTicket`. Gebuchte Regionalzüge ohne Haken, Züge aus „Die nehme ich“ und bestehende Reisen verhalten sich genau wie heute. `ticket.start` ist der Start des ersten nicht angehängten Zugs (`null`, wenn es keine vorn angehängten Züge gibt).
- **Ticketzuordnung (eigene Festlegung):** Auf der Ticketseite stehen angehängte Züge ohne Haken, gesperrt, mit dem Vermerk „angehängt, eigener Fahrschein“. `ticketZuordnen` setzt `aufTicket` für sie immer auf `false`, behält `angehaengt` und setzt `ticket.start` wie oben. Beim Entfernen werden `ticket.start` bzw. `ticket.ziel` neu aus den verbleibenden Zügen bestimmt.
- **Rechnung (`lib/lage.js`):**
  - `erlaubnis`: Auf dem Stück vor `ticket.start` gilt wie hinter dem Ticketziel „Fernzug auf dem Abschnitt ohne Ticket“.
  - Reißt der Umstieg von einem vorn angehängten Zug auf den ersten nicht angehängten Zug (oder fällt ein vorn angehängter Zug aus), zählt das nicht als Bruch vor dem Ticketziel (eigene Festlegung): weder „Anschluss verpasst → aufgehoben“ noch die eigene Rechnung (`eigeneVersp`, „Kurz davor“) rechnen diese Verspätung ein. `eigeneVersp` misst dann die Verspätung des Ticketzugs selbst. Die Zugbindung bleibt „gilt“, und die Lage bekommt den Hinweis: „Der Anschluss an {Zug} ist nicht durch das Ticket geschützt: getrennte Fahrscheine.“ Alle anderen Brüche (auch zwischen gebuchten Zügen ohne Haken) wirken wie heute.
  - Ausfall eines Zugs, der nicht auf dem Ticket steht, hebt die Zugbindung weiterhin nicht auf (ist schon so, `ticketAusfall` filtert `aufTicket`).
- **Anzeige:** Angehängte Züge bekommen in Plan und Ticketseite das Etikett „angehängt“ und, wenn die Person ein Deutschland-Ticket hat, „Deutschlandticket“. Unter dem Plan stehen die beiden Einstiege und, falls vorhanden, „Angehängtes entfernen“.

## Dem Bauenden überlassen
- Genaue Gestaltung der Ergebnisliste innerhalb der vorhandenen Stile (`.karte`, `.zug`, `.plakette`).
- Wie die Ladezeit der Suche überbrückt wird (die vorhandene Laufleiste `Wartet` am Absende-Knopf reicht).
- Fehlertexte, wenn Transitous nicht antwortet oder nichts findet.

## Prüfung
- Unit-Tests für die Anhängen-Funktion (davor/danach, Ticketstart/-ziel, Spaltenwerte), für `ticketZuordnen` mit `ticket.start`, für `erlaubnis` vor dem Ticketstart und für die Regel „verpasster Anschluss von einem angehängten Zug hebt die Zugbindung nicht auf“.
- Lokal mit PGlite und Playwright: Reise anlegen, danach Tübingen anhängen, Reiseseite zeigt neues Ziel; Davor anhängen; Entfernen; Einstellung umschalten setzt den Suchschalter.
