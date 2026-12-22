# Reiseseite: Handeln im Moment

## Zweck

Eine Designkritik der Reiseseite (`app/app/reise/[id]/page.js`) hat 40 Befunde ergeben (F1–F40), dazu einen gemessenen Fehler (F41). Grundlage sind Bildschirmfotos und Messungen auf einem iPhone-14-Format mit vier Testreisen: sicher, gefährdet, Rückfrage, verpasst.

Die ersten 300 Pixel halten das Versprechen aus PRODUCT.md: ein ruhiger Satz, was zu tun ist, darunter die Ankunft in der Farbe ihrer Stufe. Danach wird die Seite zum Datenbericht:

- **Handeln:** Die Handlung zum Satz liegt drei Bildschirme tiefer in einer zugeklappten Karte. Der lauteste Knopf der Seite ist „Neue Reise“.
- **Zweiter Platz:** Ein Zugbindungs-Aufsatz steht dort, auch wenn nichts zu tun ist.
- **Widersprüche:** An zwei Stellen widerspricht die Seite sich selbst: „Du bist richtig unterwegs“ während der Rückfrage, und ein abgefahrener RE 2 als „unterwegs“.
- **Bedienung:** Ja und Nein der Rückfrage berühren sich und lassen sich nicht zurücknehmen.
- **Nicht erlaubte Züge:** Ein Zug, den das Ticket nicht erlaubt, sieht aus wie die beste Wahl und hat ein volles „Die nehme ich“.

Ziel: Wer im Zug oder am Bahnsteig auf die Seite schaut, findet oben den Satz und die eine Handlung dazu. Die Seite widerspricht sich nicht. Ein Fehlgriff mit einer Hand lässt sich vermeiden oder zurücknehmen. Nicht erlaubte Züge sehen nicht erlaubt aus.

Umfang: alle Befunde der Stufen P1 und P2 (F1–F26) und F41. Die P3-Befunde (F27–F40) gehören nicht dazu, außer wo sie beim Bearbeiten derselben Zeile ohne Mehraufwand mit erledigt werden; sie sind unten als „wahlweise“ markiert.

## Entscheidungen (verbindlich, vom Besitzer)

1. **Zuerst Paket 1 „Handeln im Moment“:** F7, F22, F8, F13.
2. **Dann Stimmigkeit und Ehrlichkeit:** F5, F6, F16, F14, F15, F21.
3. **Dann Fehler vermeiden:** F2, F3, F4 für die Rückfrage, und F10.
4. **Nicht erlaubte Züge: „eigene Gruppe unten“.**
   - Erlaubte Alternativen stehen zuerst.
   - Nicht erlaubte rücken unter die Zwischenüberschrift „Nur ohne Zugbindung“.
   - Sie tragen vorn die Plakette „nicht erlaubt“, eine gedämpfte Uhrzeit und den Zweitknopf „Trotzdem nehmen (Ticket gilt nicht)“.
   - Das deckt F9, F10 und F11.
5. **Dann die übrigen P2:** F1, F12, F17, F18, F19, F20, F23, F24, F25, F26, F41.

Regeln für die Umsetzung:
- **Texte und Logik:** Alles, was einen Text oder eine Entscheidung über Text enthält, steht in `lib/deutung.js` und wird dort mit node:test geprüft. `page.js` zeigt nur an.
- **Sprache:** Texte folgen PRODUCT.md: „du“, kurze Sätze, keine Ausrufezeichen, nie „geplatzt“, die dort festgelegten Begriffe.
- **Server und Client:** Alles bleibt auf dem Server gerendert. Neu auf dem Client ist nur ein kleiner Knopf mit `useFormStatus` (F4).
- **Abhängigkeiten:** keine neuen.
- **Push und Rückblick:** Was Push und Rückblick lesen, bleibt unverändert, nämlich `kopf(lage).text` und `empfehlung(lage)`. Seite und Push sagen weiter dasselbe (Grundsatz 5); geändert wird nur, wie die Seite es zeigt.

## Wie die Seite danach aussieht

Erster Bildschirm einer Reise mit verpasstem Anschluss:

```
←  Hamburg Hbf → Fulda
│ RE 2 ist weg. Nimm RE 4 um 05:04 ab Kassel-Wilhelmshöhe.
│ [ RE 4 nehmen                                        ]
┌──────────────────────────────────────────────────────┐
│ Ankunft Fulda · Stand 04:39      (Anschluss verpasst) │
│                                  in Kassel-Wilhelmshöhe│
│ geplant 05:19  ──  +30  ──▶                          │
│ frühestens 05:49                                     │
│ mit RE 4 ab Kassel-Wilhelmshöhe 05:04 · noch nicht gewählt │
└──────────────────────────────────────────────────────┘
AKTUELLER PLAN …
```

Reihenfolge der ganzen Seite:
1. Kopf.
2. Empfehlung: der Satz, darunter wahlweise der Zusatz, die Handlung (F7) und die bestätigte Antwort (F3). Bei offener Rückfrage steht hier die Frage (F2, F17).
3. Ankunftskarte.
4. Hinweise (Taxi, Hotel, getrennte Fahrscheine), wie heute.
5. Ticket, wenn es voll gezeigt wird (F8).
6. Aktueller Plan.
7. Gebuchte Verbindung, wie heute.
8. Ticket, wenn es eingeklappt ist (F8).
9. Anhängen, wie heute.
10. Alternativen: erlaubte, Leerzeile, „Nur ohne Zugbindung“, „Alle Verbindungen anzeigen“.
11. Mehr, wie heute.
12. Leiste mit leisem Plus (F22).

## Paket 1: Handeln im Moment

### F7: Die Handlung steht unter dem Satz

- **Wann:** Nennt die Empfehlung einen Zug zum Nehmen, gibt es direkt unter dem Satz einen breiten Hauptknopf. Das gilt für die Anlässe `verpasst`, `ausfall`, `nicht_erreichbar` und `schneller`.
- **Welcher Zug:**
  - Bei `schneller` die Option aus `schnellsteAlternative(lage)`.
  - Sonst die Option `lage.ankunft.weiter.optionId`.
- **Bedingungen:** Die Option muss in `lage.alternativen` oder `lage.weitere` stehen und `erlaubt === true` sein (Festlegung F7-a). Sonst kein Knopf.
- **Rückfrage:** Ist eine Rückfrage offen, gibt es keinen Knopf.
- **Text:** „{erster Zug} nehmen“, z. B. „RE 4 nehmen“. Auch bei mehreren Zügen nennt er nur den ersten, in den man einsteigt.
- **Wirkung:** Der Knopf löst das bestehende `nehmenAktion(id, optionId)` aus. Die Karte unten mit „Die nehme ich“ bleibt für Einzelheiten.
- **Während er rechnet:** „Wird gespeichert …“ (F4).

### F22: „Neue Reise“ ist auf der Reiseseite leise

- **Form:** Auf der Reiseseite (vor und während der Beobachtung) zeigt die Leiste rechts statt des Verlaufsknopfs „Neue Reise“ einen runden Glasknopf mit „+“. Er misst 44 × 44 px, hat keinen Text, keinen Verlauf und keinen Schein. Sein Bedienhilfe-Name ist „Neue Reise“.
- **Ziel:** `/neu`, wie heute.
- **Andere Seiten:** Sie behalten den großen Knopf.
- **Kontextknopf:** Einen Kontextknopf in der Leiste gibt es nicht (Festlegung F22-a). Die Handlung steht unter dem Satz (F7).

### F8: Die Ticketkarte klappt ein

Die Karte zeigt eine Zeile. Voll aufgeklappt ist sie nur
- bei `pruefen` oder `aufgehoben`, oder
- wenn die Zugbindung gilt und der größere der beiden Werte (deine Ankunft am Ticketziel, Prognose der Bahn) bei mindestens +15 liegt.

+15 ist die schon bestehende Schwelle „Kurz davor“, 5 Minuten unter 20 (Festlegung F8-a).

| Lage | Zeile | Form |
|---|---|---|
| gilt, Versatz ≤ 0 oder unbekannt | „Zugbindung gilt“ | eingeklappt |
| gilt, +1 bis +14 | „Zugbindung gilt · am Ticketziel +12 von 20 min“ | eingeklappt |
| gilt, ab +15 | „Zugbindung gilt“ als Überschrift | voll |
| prüfen | „Zugbindung womöglich aufgehoben“ als Überschrift | voll |
| aufgehoben | „Zugbindung aufgehoben“ als Überschrift, Plakette „Fernzüge frei“ | voll |
| Flexpreis | „Flexpreis: keine Zugbindung“ | eine Zeile, nichts zum Aufklappen |
| Ticketziel erreicht (F14) | „Ticketziel Kassel-Wilhelmshöhe erreicht. Den Rest der Reise deckt dieses Ticket nicht ab.“ | eine Zeile, nichts zum Aufklappen |

- **Eingeklappt:** Die Zeile ist die Überschrift eines `<details>`. Aufgeklappt stehen darin Grund, die beiden Werte, Erklärung und Handschalter, wie heute in der vollen Karte.
- **Position:** Die eingeklappte Karte steht unter „Aktueller Plan“ (und unter der gebuchten Verbindung). Dort stehen auch die einzeiligen Formen (Flexpreis, Ticketziel erreicht). Die volle Karte steht wie heute über dem Plan (Festlegung F8-b).
- **Wahlweise F30:** Fehlt der Wert der Bahn, entfällt sein Feld, und unter den Werten steht „Bahn-Prognose fehlt“.
- **Wahlweise F29:** Der Grund „Kurz davor“ lautet „Kurz davor: +16 Minuten, ab +20 wird die Zugbindung aufgehoben“. Das ändert den Text in `lib/lage.js`, den Push „Zugbindung kurz vor dem Fall“ und den Test, der ihn festhält.

### F13: „verpasst“ einmal

- **Erster Bildschirm:** Nach einem verpassten Anschluss sagen es dort nur der Satz („RE 2 ist weg. Nimm …“) und die Plakette der Ankunftskarte („Anschluss verpasst“, F1).
- **Was entfällt:**
  - die Zeile `lage.ankunft.hinweis` in der Ankunftskarte, für alle Lagen. Was sie sagt, steht schon in der Plakette und in der Zeile „mit RE 4 ab … · noch nicht gewählt“.
  - die rote Karte „Anschluss verpasst in … Unten stehen die Verbindungen ab diesem Bahnhof.“ Ihren Zweck erfüllt der Knopf aus F7.
- **Unverändert:** Das Feld `ankunft.hinweis` bleibt in der Lage. Der Rückblick und alte Lagen lesen es weiter.
- **Im Plan:** Dort heißt der Umstieg „verpasst“ (F16). Das Wort „Anschluss ist abgefahren“ verschwindet damit (das erledigt nebenbei F28).

## Paket 2: Stimmig und ehrlich

### F5: Keine Gewissheit während der Rückfrage

Ist eine Rückfrage offen (`lage.frage`):
- Die Leerzeile der Alternativen lautet „Erst die Frage oben beantworten, dann rechnet die App weiter.“ und ersetzt „Keine schnellere Verbindung. Du bist richtig unterwegs.“
- Handelt die Frage von einem Umstieg (`art: 'umstieg'`) und hält der Plan, steht unter der Ankunftszeit „falls du im RE 2 sitzt“ (Festlegung F5-a). Bei einer Frage nach der Weiterfahrt bleibt die Karte, wie sie ist. Sie sagt dann ohnehin „frühestens … noch nicht gewählt“.

Die Leerzeile ohne Rückfrage (sie gilt auch für F9):

| Lage | Text |
|---|---|
| keine erlaubte Alternative, Plan hält | „Keine schnellere Verbindung. Du bist richtig unterwegs.“ |
| keine erlaubte Alternative, Plan in Gefahr, nicht erlaubte vorhanden | „Keine erlaubte Weiterfahrt gefunden.“ |
| keine erlaubte Alternative, Plan in Gefahr, auch keine nicht erlaubte | „Keine Weiterfahrt gefunden.“ |
| mindestens eine erlaubte | keine Zeile |

### F6: „Aktueller Plan“ zeigt keinen Zug, in dem man nicht sitzt

Ist der Plan sicher gerissen, gehören die Züge danach nicht mehr zum Plan. Sicher gerissen heißt (Festlegung F6-a):
- ein Umstieg ist verpasst (Daten oder Antwort „Nein“), oder
- sein Anschlusszug fällt aus, oder
- der eigene Zug fällt aus, oder
- ein Zug hält laut Bahn nicht am Ausstieg.

Die Züge nach dieser Stelle:
- stehen gedämpft da wie heute die Züge in „Gebuchte Verbindung“ (`.nicht-im-plan`), mit dem Vermerk „nicht mehr im Plan“;
- zeigen keinen Fortschritt (keine Spur, kein grüner Punkt) und nicht „unterwegs“;
- zeigen keinen Umstieg mehr zwischen sich.

Direkt nach dem Umstieg an der Bruchstelle steht, wenn es eine Weiterfahrt gibt, ein gestrichelter Kasten:
„Vorgeschlagen: RE 4 ab Kassel-Wilhelmshöhe 05:04, an 05:49 · noch nicht gewählt“.
Bei mehreren Zügen stehen sie mit Komma: „RE 4, S 5“.

Steht der Anschluss nur laut Rechnung auf „voraussichtlich nicht erreichbar“, wird nichts gedämpft. Der Satz schickt dann noch zu diesem Zug („In Kassel zum RE 2 gehen. Ist er weg: …“).

### F16: Ein vergangener Umstieg zeigt, wie er ausging

Die Umstiegszeile im aktuellen Plan zeigt für einen vergangenen Umstieg den Ausgang statt der Vorhersage, in neutralem Grau (Festlegung F16-a). Die erste zutreffende Zeile gilt:

| Lage | Zeile | Plakette | Notiz darunter |
|---|---|---|---|
| verpasst | „Umstieg · −4 min“ | „verpasst“ | – |
| bestätigt mit „Ja“ | „Umstieg · 3 min“ | „geschafft“ | „laut deiner Antwort“ |
| Rückfrage zu diesem Umstieg offen | „Umstieg · 3 min“ | „offen“ | „Rückfrage oben“ |
| Anschlusszug abgefahren (Status nicht mehr `kommt`), sonst nichts bekannt | „Umstieg · 3 min“ | „vorbei“ | – |
| Anschlusszug fällt aus | „Umstieg · Anschluss fällt aus“ | Stufe wie heute, Farbe wie heute | wie heute |
| kommender Umstieg | „Umstieg · 3 min“ | Stufe wie heute, Farbe wie heute | „(eigene Rechnung)“, „gerechnet mit wachsender Verspätung“ wie heute |

- **Negativer Puffer:** Er steht mit echtem Minuszeichen („−4 min“), wie beim Versatz.
- **Wo es gilt:** nur im aktuellen Plan. Die gebuchte Verbindung und der Rückblick zeigen Umstiege wie bisher.
- **„geschafft“:** Das Wort steht nur nach einer Antwort. Ohne Antwort behauptet die App nichts.

### F14: Nach dem Ticketziel schweigt die Ticketkarte

- **Wann:** Endet das Ticket vor dem Reiseziel und ist sein letzter Zug am Ticketziel angekommen, dann ist die Lage `ticket.zielErreicht`.
- **Sonderfall:** Liegt das Ticketziel nicht im Plan, gilt das, sobald man hinter dem Ticketziel ist.
- **Anzeige:** Die Karte zeigt nur „Ticketziel {Ticketziel} erreicht. Den Rest der Reise deckt dieses Ticket nicht ab.“, ohne Werte, ohne Grund („Kurz davor …“), ohne Erklärung und ohne Handschalter (Festlegung F14-a).
- **Ticket bis zum Reiseziel:** Dort gibt es diese Lage nicht.
- **Getrennte Fahrscheine:** Bleibt die Zugbindung nach einem verpassten Anschluss bestehen, weil er nicht geschützt ist, zeigt die Karte wie heute die Erklärung „Der Anschluss an … ist nicht durch dein Ticket geschützt: Er hebt die Zugbindung nicht auf.“

### F15: Die Werte der Zugbindung sagen, wo sie gelten

| Feld | Beschriftung | Wert |
|---|---|---|
| deine Ankunft | „Am Ticketziel Kassel-Wilhelmshöhe“ | „+12 von 20 min“ |
| Prognose der Bahn | „ICE 1 laut Bahn“ | „+3 von 20 min“ |

- **„von 20“:** steht nur bei Werten über 0. Sonst „±0 min“ oder „−2 min“ (Festlegung F15-a).
- **Kein Wert:** „liegt nicht vor“, wie heute.
- **Eingeklappte Zeile:** Sie nutzt dieselbe Schreibweise (F8).

### F21: Eine eigene Ankunft je Halt

Heute zeigt dieselbe Seite zwei verschiedene eigene Zeiten an einem Halt. Die Ursachen:
- Die Fortschrittszeile nennt beim nächsten Halt die **Abfahrt** dort.
- „Eigene Ankunft“ nennt die **Ankunft**.
- Steht man schon am Bahnhof, nennt „Eigene Ankunft“ die Uhrzeit der Runde statt der Ankunft.

Neu (Festlegung F21-a):
- **Fortschrittszeile:** „nächster Halt Hannover Hbf, an 05:09“. Sie nennt die Ankunft am nächsten Halt; der nächste Halt ist der erste, dessen Ankunft noch kommt. Dafür trägt jeder Halt der Strecke zusätzlich seine Ankunft (`an`).
- **Alternative, im Zug:** „Eigene Ankunft in Hannover Hbf: 05:09“ (wie heute).
- **Alternative, am Bahnhof, an dem man schon steht:** „In Kassel-Wilhelmshöhe seit 04:35“. Dafür trägt jede Option `seit`, die eigene Ankunft dort. Ihr Puffer ist schon heute davon gerechnet.
- **Alte Fundstellen:** Ist die Suche einer Alternative mindestens 10 Minuten älter als die Runde (`lage.zeit − o.stand ≥ 10 min`), steht am Ende ihrer Detailzeile „gefunden um 04:31“.

## Paket 3: Fehler vermeiden (Rückfrage)

### F2: Ja und Nein mit Abstand und verschieden

Die Rückfrage steht in einer eigenen Karte:
1. die Frage: „Sitzt du im RE 2?“
2. der Zusammenhang aus F17, leise
3. zwei gleich breite Knöpfe nebeneinander, 12 px Abstand:
   - links „Ja, drin“ als Hauptknopf
   - rechts „Nein, noch in Kassel-Wilhelmshöhe“ als Zweitknopf; ohne Bahnhof nur „Nein“
4. darunter mit 12 px Abstand „Anderer Zug …“ als leiser Textknopf, mindestens 44 px hoch

Lange Bahnhofsnamen brechen im Knopf um.

Alle drei Knöpfe stehen in **einem** Formular und senden `antwort` = `ja`, `nein` oder `anders` (Festlegung F2-a). Wahlweise F39: die eigene Karte `.karte.frage` statt des linken Strichs der Empfehlung. Das ergibt sich hier von selbst.

### F3: Eine Antwort lässt sich ändern

Nach einer Antwort steht unter dem Satz eine leise Zeile mit einem Textknopf „Ändern“:
- „Du sitzt im RE 2.“ nach „Ja“
- „Du bist nicht im RE 2.“ nach „Nein“ oder „Anderer Zug …“

Die Zeile ersetzt den Satz nicht. Nach „Nein“ zählt gerade der neue Satz („RE 2 ist weg. Nimm RE 4 …“) (Festlegung F3-a).

- **Wie lange:**
  - Bei einer Frage nach einem Umstieg, bis der Zug laut Plan angekommen ist (`status === 'fertig'`).
  - Bei einer Frage nach der Weiterfahrt, die nicht im Plan steht, bis zu ihrer gemerkten Ankunft.
  - Bei mehreren gilt die mit der spätesten Abfahrt.
  - Während eine neue Rückfrage offen ist, steht keine Zeile.
- **Wann „Ändern“ fehlt:** wenn die Antwort einen Plan übernommen hat („Ja“ auf die Frage nach der Weiterfahrt). Dann steht die Zeile ohne Knopf. Zurück geht es dort über „Zurück zur gebuchten Verbindung“, wie nach „Die nehme ich“.
- **Was „Ändern“ tut:**
  - Es löscht die gespeicherte Antwort, vermerkt `antwort-zurueck` im Protokoll und rechnet neu.
  - Die Frage erscheint wieder, solange ihr Zug noch nicht angekommen ist.
  - Der Rückblick zeigt das Ereignis als „Rückfrage: Antwort zu RE 2 zurückgenommen“.

### F4: Knöpfe zeigen, dass sie arbeiten

Ein Client-Baustein `Knopf` (eigene Datei, `'use client'`, `useFormStatus`) ersetzt `<button>` in den Formularen der Reiseseite:
- „RE 4 nehmen“ (F7)
- „Die nehme ich“ und „Trotzdem nehmen …“
- die drei Antworten der Rückfrage
- „Ändern“
- „Zurück zur gebuchten Verbindung“

Verhalten:
- Während das Formular sendet, sind alle seine Knöpfe gesperrt.
- Der gedrückte Knopf zeigt „Wird gespeichert …“ und `aria-busy`.
- Bei der Rückfrage erkennt der Knopf über `name`/`value` in den gesendeten Daten, welcher gedrückt wurde.

### F10

Siehe Paket 4.

## Paket 4: Nicht erlaubte Züge als eigene Gruppe (F9, F10, F11)

Alternativen (aus `lage.alternativen`) teilen sich in erlaubte und nicht erlaubte:

1. **Erlaubte:** zuerst, gruppiert nach Ausstieg („Aussteigen in Hannover Hbf“), in der bestehenden Ordnung.
2. **Leerzeile** nach F5, wenn es keine erlaubte gibt.
3. **Zwischenüberschrift „Nur ohne Zugbindung“**, darunter die nicht erlaubten. Sie haben keine Gruppen nach Ausstieg und sind nach Ankunft geordnet.
   - Jede Karte nennt ihren Ausstieg in der Zugzeile: „Aussteigen in Hannover Hbf: 05:15 ICE 9“ (Festlegung F9-a).
4. **„Alle Verbindungen anzeigen (n)“** wie heute. Darin gilt dieselbe Teilung: erlaubte nach Ausstieg, dann „Nur ohne Zugbindung“.

Die nicht erlaubte Karte (F11):
- **Plaketten:** zuerst „nicht erlaubt“ (grau), danach die Stufe, ebenfalls grau statt grün oder gelb (Festlegung F11-a).
- **Uhrzeit:** gedämpft (leise Farbe, nicht fett).
- **Erste Zeile unter dem Kopf:** der Grund, „Mit diesem Ticket nicht erlaubt: Zugbindung gilt“ (bzw. der jeweilige Vermerk). Er steht nicht mehr als letzte Zeile.
- **Knopf (F10):** Zweitknopf „Trotzdem nehmen (Ticket gilt nicht)“. Er löst dieselbe `nehmenAktion` aus, ohne zweiten Schritt.

Die Überschrift „Nur ohne Zugbindung“ gilt auch für Optionen mit anderem Vermerk („Fernzug auf dem Abschnitt ohne Ticket“, „frei, sobald der Anschluss verpasst ist“). Der Grund in der Karte nennt dann den wahren Grund (Festlegung F9-b).

Die erlaubte Karte behält „Die nehme ich“ als Hauptknopf. Hat sie einen Vermerk, steht er wie heute als leise Zeile.

Im Beispiel der sicheren Reise steht danach unter „Alternativen“:
- „Keine schnellere Verbindung. Du bist richtig unterwegs.“
- „Nur ohne Zugbindung“ mit ICE 9
- „Alle Verbindungen anzeigen (1)“ mit RE 4

Wahlweise beim Umbau derselben Zeilen:
- F32: „Alle Verbindungen anzeigen (1)“ wird „Weitere Verbindungen (1)“.
- F33: Das Klappzeichen der Karte zeigt nach unten und dreht sich beim Öffnen.

## Paket 5: Die übrigen P2

### F1: Die Plakette der Ankunftskarte ist kurz

Die Plakette trägt nur noch das Stufen- oder Anlasswort. Ort und Herkunft stehen in einer leisen Zeile darunter. Die Plakette darf umbrechen (`white-space: normal`); sie wird nie abgeschnitten.

| Lage | Plakette | Zeile darunter |
|---|---|---|
| alle sicher | „Anschluss sicher“ / „Anschlüsse sicher“ | – |
| knapp, gefährdet, nicht erreichbar | „Anschluss knapp“ / „Anschluss gefährdet“ / „Anschluss voraussichtlich nicht erreichbar“ | „in Kassel-Wilhelmshöhe“, bei eigener Rechnung „in Kassel-Wilhelmshöhe · eigene Rechnung“ |
| verpasst | „Anschluss verpasst“ | „in Kassel-Wilhelmshöhe“ |
| eigener Zug oder Anschlusszug fällt aus | „ICE 1 fällt aus“ | – |
| Zug hält laut Bahn nicht am Ausstieg | „ICE 1 hält nicht“ | „in Hamburg Hbf · laut Bahn“ |
| kein kommender Umstieg | keine Plakette | – |

`kopf(lage).text` (Push-Titel, Rückblick) bleibt wörtlich, wie er ist (Festlegung F1-a).

### F12: Plan B nennt den Zug

„Falls es nicht klappt: RE 4 um 06:54, an 07:39 (+30)“

Das Gleis kommt nicht vor, Plan B kennt es nicht. Eine alte Lage, deren Plan B keinen ersten Zug kennt, zeigt den bisherigen Text „Falls es nicht klappt: frühestens 07:39 (+30)“.

### F17: Die Rückfrage sagt, warum sie fragt

Eine leise Zeile unter der Frage (Festlegung F17-a):

| Frage | Text |
|---|---|
| nach einem Umstieg | „RE 2 ist um 04:37 abgefahren, der Umstieg war unsicher. Mit deiner Antwort rechnet die App weiter.“ |
| nach der Weiterfahrt | „Nach dem verpassten Anschluss war RE 4 um 05:04 die Weiterfahrt. Mit deiner Antwort rechnet die App weiter.“ |
| ohne bekannte Abfahrt (alte Frage) | „RE 2 ist abgefahren, der Umstieg war unsicher. …“ / „Nach dem verpassten Anschluss war RE 4 die Weiterfahrt. …“ |

- **Uhrzeit:** Die Abfahrt kommt aus der offenen Frage. `offeneFrage` gibt dafür zusätzlich `ab` zurück, die Abfahrt, nach der sie die Fragen ordnet.
- **„unsicher“:** Das Wort nimmt PRODUCT.md auf („Nach einem unsicheren Umstieg fragt die App“). Es ist kein Stufenwort.

### F18: Der Stand steht immer oben

- **Kopfzeile:** Die Ankunftskarte zeigt in ihrer Kopfzeile immer „Ankunft Fulda · Stand 04:39“.
- **Ab 7 Minuten:** Ist die Lage älter als 7 Minuten, ist „Stand 04:39“ rot (wie heute `.spaet`).
- **Fehler:** Scheiterte das Laden, steht in der Karte zusätzlich „Neuere Daten ließen sich gerade nicht laden.“, ohne den rohen Fehlertext.
- **Unverändert:** „Stand“ unter „Mehr“ neben „Jetzt neu berechnen“ bleibt.

### F19: Alternativen nennen Ziel und Einheit

Kopf der Alternative: „an Fulda 06:39“ und daneben der Versatz als Plakette mit Einheit, wie bei der gebuchten Verbindung („−30 min“, „+8 min“, „pünktlich“).

Die Versatz-Schreibweise der vorigen Spec (Q17: alles gegen die Plan-Ankunft) bleibt; „früher/später“ kommt nicht zurück (Festlegung F19-a).

### F20: „letzte gefundene Verbindung heute“

Statt „danach keine Verbindung mehr gefunden“ steht „letzte gefundene Verbindung heute“. Das steht nur bei Optionen, deren Stufe nicht `sicher` ist (Festlegung F20-a).

Die Detailzeile einer Alternative, in dieser Reihenfolge, getrennt mit „ · “:
1. „{n} min Puffer“
2. „1 zusätzlicher Umstieg“ / „2 zusätzliche Umstiege“
3. „bei verpasstem Anschluss {n} min später“
4. „letzte gefundene Verbindung heute“
5. „gefunden um 04:31“ (F21)

### F23: Halte als große Zeilen statt kleiner Links

Im aktuellen Plan werden die Zeilen zu Links auf die Haltseite (Festlegung F23-a):
- jede Zeile „ab …“ und „an …“ eines Zugs
- jede Zeile der aufgeklappten Zwischenhalte

So sehen sie aus:
- ganze Breite, mindestens 44 px hoch, rechts ein kleiner Pfeil (`WeiterSymbol`, für Bedienhilfen verborgen);
- der Bahnhofsname ist normaler Text ohne gepunktete Unterstreichung.

Außerhalb des aktuellen Plans bleibt alles Text.

Wahlweise beim selben Umbau:
- F27: „1 Zwischenhalt“ in der Einzahl.
- F36: Zusammenfassungen von Zwischenhalten und gebuchter Verbindung mindestens 44 px hoch.

### F24: Quellen in Worten, einmal erklärt

Zeichen an den Zeiten (Festlegung F24-a):

| Quelle | Zeichen |
|---|---|
| `db` | „Bahn“ |
| `transitous` | „Echtzeit“ |
| `geschaetzt` | „geschätzt“ |
| `fahrplan` | „Fahrplan“ |

- **Kein Tooltip:** Das `title`-Attribut entfällt; auf dem iPhone erscheint es nie.
- **Erklärung in der Fußzeile:** Die Fußzeile jeder Seite erklärt die Zeichen in einem Satz, vor „Alle Angaben ohne Gewähr“:
  „Zeichen an den Zeiten: „Bahn“ ist die Prognose der Deutschen Bahn. „Echtzeit“ kommt von Transitous. „geschätzt“ ist aus den Halten davor und danach gerechnet. „Fahrplan“ heißt: ohne Echtzeit. „eigene Rechnung“ hat die App selbst gerechnet.“
- **Einmal je Zug:** In der Liste der Zwischenhalte steht ein Zeichen nur an Halten, deren Quelle von der des Zugs abweicht.

### F25: Eine neue Empfehlung wird angesagt

- **Ansage:** Der Satz der Empfehlung steht in einem Absatz mit `role="status"`. Das gilt auch in der Form mit Rückfrage, wo der Absatz die Frage trägt.
- **Gleiches Element:** Es ist in beiden Formen dasselbe Element an derselben Stelle, damit React es beim minütlichen Auffrischen nur ändert und VoiceOver die Änderung ansagt.
- **Knöpfe:** Sie liegen außerhalb dieses Absatzes.
- **Wahlweise F34:** `<section aria-label="Empfehlung">` um den Block und `<section aria-label="Ankunft">` um die Ankunftskarte.

### F26: Dynamic Type

- **Grundschrift:** `html` bekommt `font: -apple-system-body` mit 17 px als Rückfall für andere Browser. `body` erbt die Größe (`1rem`) und setzt nur Schriftfamilie und Zeilenhöhe.
- **Andere Größen:** Alle übrigen Schriftgrößen sind schon in `rem` oder `em`. Die px-Größen in den SVG-Beschriftungen der Verspätungskurve bleiben (Festlegung F26-a).

### F41: Fokus verschwindet nicht unter den Leisten

Der Scrollbereich `.schale` bekommt
- `scroll-padding-top: calc(env(safe-area-inset-top) + 4.5rem)` (Kopfleiste) und
- `scroll-padding-bottom: calc(6.5rem + env(safe-area-inset-bottom))` (Leiste unten).

Ein mit Tab oder VoiceOver angesteuertes Element bleibt dann sichtbar.

## Festlegungen (Rulings)

Wo die Befunde eine Gestaltungsfrage offenlassen, gilt das Einfachste, was zu PRODUCT.md passt:

- **F7-a:** Der Knopf unter dem Satz erscheint nur für eine Option, die das Ticket schon jetzt erlaubt. Bei offener Rückfrage fehlt er. Er nennt nur den ersten Zug: „RE 4 nehmen“. Ist die Weiterfahrt erst nach verpasstem Anschluss frei, fehlt der Knopf, bis der Anschluss wirklich verpasst ist.
- **F22-a:** Auf der Reiseseite ein leises rundes „+“ statt eines Kontextknopfs in der Leiste. Die Handlung wohnt unter dem Satz, nicht an zwei Orten.
- **F8-a:** „Nahe an 20“ heißt ab +15. Das ist die schon bestehende Schwelle „Kurz davor“. Es zählt der größere Wert von deiner Ankunft und der Bahn.
- **F8-b:** Eingeklappt rückt die Ticketkarte unter den aktuellen Plan, voll bleibt sie darüber. Flexpreis und „Ticketziel erreicht“ sind eine Zeile ohne Aufklappen.
- **F14-a:** „Ticketziel erreicht“, wenn das Ticket vor dem Reiseziel endet und sein Zug am Ticketziel angekommen ist. Dann eine Zeile ohne Werte und ohne Schalter.
- **F15-a:** „+N von 20 min“ nur bei Werten über 0. Beide Felder nutzen dieselbe Schreibweise.
- **F13-a:** Die Zeile `ankunft.hinweis` und die rote Karte „Anschluss verpasst“ entfallen ganz. Plakette und Satz genügen, und der Knopf aus F7 übernimmt die Handlung.
- **F6-a:** Gedämpft wird nur nach einem sicheren Riss: verpasst, Ausfall, Halt fehlt. Ein nur errechnetes „voraussichtlich nicht erreichbar“ dämpft nichts, weil der Satz dann noch zu diesem Zug schickt.
- **F16-a:** Ausgänge sind „vorbei“, „geschafft“, „verpasst“ und „offen“, alle grau. „geschafft“ steht nur nach der Antwort „Ja“.
- **F5-a:** Der Zusatz „falls du im … sitzt“ steht nur bei einer offenen Frage nach einem Umstieg, solange der Plan hält.
- **F21-a:** Eigene Zeit an einem Halt ist überall die Ankunft, auch in der Fortschrittszeile. Am Bahnhof, an dem man steht, heißt es „In … seit …“. „gefunden um“ steht ab 10 Minuten Alter der Suche.
- **F2-a:**
  - „Ja, drin“ ist der Hauptknopf, „Nein, noch in …“ der Zweitknopf, beide nebeneinander. „Anderer Zug …“ steht leise darunter.
  - Alle drei liegen in einem Formular.
  - `antwortAktion` liest die Antwort aus den Formulardaten.
- **F3-a:**
  - Die Bestätigung steht unter dem Satz und ersetzt ihn nicht.
  - „Ändern“ gibt es nur, wenn die Antwort keinen Plan übernommen hat.
  - Sie steht, bis der Zug angekommen ist.
- **F17-a:** Der Zusammenhang nutzt „unsicher“ aus PRODUCT.md statt eines Stufenworts. Die App spricht von sich in der dritten Person („rechnet die App weiter“), nicht mit „ich“.
- **F4-a:** Ein Client-Baustein `Knopf` für alle Formularknöpfe der Reiseseite. Gemeinsamer Text „Wird gespeichert …“.
- **F9-a:**
  - Die Gruppe „Nur ohne Zugbindung“ hat keine Unterüberschriften nach Ausstieg. Jede Karte nennt ihren Ausstieg selbst.
  - Nicht erlaubte Optionen aus „Alle Verbindungen anzeigen“ bleiben dort, nach derselben Teilung.
- **F9-b:** Die Überschrift „Nur ohne Zugbindung“ (Entscheidung des Besitzers) gilt für alle nicht erlaubten Optionen. Die Karte nennt den tatsächlichen Grund.
- **F11-a:** In einer nicht erlaubten Karte ist auch die Stufen-Plakette grau.
- **F10-a:** Kein zweiter Bestätigungsschritt. Der Text des Knopfs sagt, was es kostet.
- **F1-a:**
  - Die Plakette trägt das Stufen- oder Anlasswort, Ort und Herkunft stehen darunter.
  - Die Plakette darf umbrechen.
  - `kopf().text` für Push und Rückblick bleibt wörtlich.
- **F12-a:** Plan B nennt den ersten Zug und seine Abfahrt, ohne Gleis, das Plan B nicht kennt.
- **F18-a:**
  - „Stand“ steht immer in der Kopfzeile der Ankunftskarte, ab 7 Minuten rot.
  - Bei einem Fehler steht ein ruhiger Satz statt des Fehlertexts.
- **F19-a:**
  - Die Versatz-Schreibweise (Q17) bleibt, aber als Plakette mit Einheit wie bei der gebuchten Verbindung.
  - Das Reiseziel wird genannt: „an Fulda 06:39 [−30 min]“.
- **F20-a:** „letzte gefundene Verbindung heute“ steht nur bei Optionen, deren Stufe nicht `sicher` ist.
- **F23-a:** Ganze Zeilen „ab“, „an“ und die Zwischenhalte sind Links, mindestens 44 px hoch, mit Pfeil. Namen sind Text.
- **F24-a:**
  - Vier ehrliche Zeichen „Bahn“, „Echtzeit“, „geschätzt“, „Fahrplan“ statt „Bahn“/„gerechnet“. Die Echtzeit von Transitous ist keine eigene Rechnung.
  - Die Erklärung steht einmal in der Fußzeile.
  - In der Halteliste steht ein Zeichen nur, wo es abweicht.
- **F25-a:** Ein Absatz mit `role="status"` trägt in beiden Formen den Satz oder die Frage.
- **F26-a:** `-apple-system-body` mit 17 px als Rückfall. SVG-Beschriftungen der Kurve bleiben in px.
- **F41-a:** `scroll-padding` oben und unten an `.schale`, dem Element, das scrollt.

## Nicht im Umfang

- Die P3-Befunde F27–F40, außer den als „wahlweise“ markierten (F27, F28, F29, F30, F32, F33, F34, F36, F37, F39), wenn sie beim Bearbeiten derselben Zeilen anfallen. Ausdrücklich nicht:
  - F31 außer wahlweise beim Umbau der Ankunftskarte;
  - F35 („Danach anhängen“ unter „Mehr“);
  - F38 (Fehlertext vor Beobachtungsbeginn);
  - F40 („gleicher Bahnsteig“).
- Zwei Layouts „Ruhe“ und „Moment“, eine schwebende Rückfrage über der Leiste, das Gleis als eigenes großes Element.
- Ein Kontextknopf in der Leiste.
- Ein zweiter Bestätigungsschritt für nicht erlaubte Züge.
- Änderungen an Push-Texten, Push-Anlässen, Rückblick und Verspätungskurve. Ausnahme ist der Rückblick-Text für das neue Ereignis `antwort-zurueck`.
- Neue Rechenregeln. `lib/lage.js` bekommt nur drei zusätzliche Felder: `ticket.zielErreicht`, `seit` an Optionen und `an` an den Halten der Strecke. Rückfrage und Speicher bekommen das Zurücknehmen einer Antwort.
- Die übrigen Funde des Detektors (Tab-Beschriftung 10,88 px, Überschwingen des Schalters, pulsierender Punkt, Schriftgröße der Quellenzeichen).

## Rahmen

- Next.js 16, App Router, Server Actions; node:test; Postgres (Neon, lokal PGlite).
- Gespeicherte Lagen von vor diesem Umbau ohne die neuen Felder lassen sich weiter anzeigen. `test/alte-lage.test.js` prüft jede neue Deutungsfunktion mit `test/alte-lagen.json`.
- Bestehende Tests, deren Erwartung hier geänderten Texten widerspricht, werden in der Aufgabe angepasst, die den Text ändert:
  - `zugbindungZeilen` (Beschriftung F15),
  - `ankunftsKarte: gefährdet` (Plan B F12),
  - wahlweise F29 der Grund „Kurz davor“.
