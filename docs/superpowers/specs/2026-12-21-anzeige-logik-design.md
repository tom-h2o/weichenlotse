# Rechnung und Deutung: klare Anzeige, stimmige Folgerungen

## Zweck

Die App gefällt im Grundsatz, aber an mehreren Stellen passt nicht zusammen, was sie rechnet, was sie anzeigt und was sie daraus folgert:

- „Plan geplatzt“ erscheint schon bei 2 bis 3 Minuten Puffer, obwohl der Anschluss noch zu schaffen sein kann (er wartet, liegt am selben Bahnsteig, man rennt).
- „Ankunft mit Alternative 12:52 +42“ tut so, als sei eine Alternative schon gewählt, und die +42 sehen aus wie ein Aufschlag auf 12:52 statt wie der Abstand zum Plan.
- „sicher“ auf der Ankunftskarte steht neben +14 Minuten Verspätung; gemeint ist der Umstieg, nicht die Ankunft.
- Die Zugbindung widerspricht sich: Laut eigener Rechnung aufgehoben rechnet die Ankunftskarte mit Zugbindung, die Liste bietet Fernzüge zum Nehmen an.
- „Eigene Rechnung“ und „Prognose der Bahn“ stehen ohne Erklärung nebeneinander, obwohl sie Verschiedenes messen (deine Ankunft gegenüber einem bestimmten Zug).
- Die Reiseliste zeigt „ab 3:29“, was wie eine Abfahrtszeit aussieht, aber den Beginn der Beobachtung meint.
- Die App sagt nicht, was zu tun ist, und erfährt nicht, was man getan hat, wenn man nicht „Die nehme ich“ tippt.

Ziel: Jede Zahl sagt, worauf sie sich bezieht; jede Folgerung beruht auf derselben Regel, egal ob sie auf der Seite oder in einer Push-Meldung steht; oben steht eine Empfehlung, was jetzt zu tun ist.

## Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Vier Stufen für Anschlüsse mit eindeutigen Wörtern statt „geplatzt“.
- Ankunftskarte, die Plan, Abstand und neue Zeit in eine Richtung liest und nichts als gewählt ausgibt, was nicht gewählt ist.
- Eine Empfehlungszeile ganz oben, dieselbe in der Push-Meldung.
- Zugbindung: nur die Bahn (oder der Handschalter) gibt Fernzüge frei, überall gleich.
- Rückfrage nach unsicheren Umstiegen, damit die App weiß, wo man ist.

**Nicht-Ziele**
- Andere Datenquellen. Eine offizielle, frei nutzbare Schnittstelle der Bahn zur Erreichbarkeit von Anschlüssen wurde nicht gefunden; die App rechnet weiter selbst.
- Schwellen je Bahnhof oder je Person. Die festen Werte bleiben.
- Standortbestimmung (GPS).
- Neue Gestaltung über das Nötige hinaus; Stile und Komponenten der App werden weiterverwendet.

**Anti-Ziele** (wäre ein Fehlschlag, auch wenn es technisch läuft)
- Seite und Push sagen Verschiedenes zur selben Lage.
- Die App behauptet eine Ankunft mit einer Alternative, die niemand gewählt hat.
- Ein Trend allein erklärt einen Anschluss für nicht erreichbar oder lockert die Zugbindung.
- Fernzüge erscheinen als erlaubt, obwohl die Bahn die Zugbindung nicht aufgehoben hat.
- Schon gespeicherte Reisen lassen sich im Rückblick nicht mehr anzeigen.

## Ansätze

- **A – alles in die bestehende Rechnung** (`berechne` in `lib/lage.js`): eine Stelle, aber die schon größte Funktion wächst weiter, und Seite und Push bauen ihre Sätze weiter getrennt. Verworfen.
- **B – Rechnung und Deutung trennen** (gewählt): `berechne` ändert nur echte Rechenregeln und liefert die Zahlen. Eine neue reine Schicht leitet daraus alles ab, was man liest (Stufenwort, Ankunftskarte, Empfehlung, Vergleich der Alternativen, Push-Text). Seite und Push lesen nur diese Schicht. Gespeicherte Lagen behalten ihre Felder; die Deutung entsteht beim Anzeigen.
- **C – erst Anzeige, Regeln später**: schnell sichtbar, aber die Anzeige würde zeitweise Dinge sagen, die die Rechnung anders meint. Verworfen.

Ausgeliefert in vier Paketen, jedes für sich benutzbar und widerspruchsfrei.

## Begriffe

- **Puffer** eines Umstiegs: Abfahrt des Anschlusszugs minus Ankunft des eigenen Zugs, beide laut Prognose, in Minuten (wie heute).
- **Plan-Ankunft**: `reise.ankunft`, die Ankunft der gebuchten Verbindung am Reiseziel. Sie ändert sich nicht durch „Die nehme ich“ (heute schon so), nur durch Anhängen.
- **Versatz**: Minuten zwischen einer Ankunftszeit und der Plan-Ankunft. Alle „+N“ der App sind Versatz gegen die Plan-Ankunft.
- **Frühestens**: Ankunft der frühesten Weiterfahrt ab dem Bruchbahnhof, die das Ticket schon jetzt erlaubt und deren erster Umstieg mindestens „knapp“ ist (wie heute `weiter`).

## Paket 1: Rechenregeln und Wörter

### Stufen eines Anschlusses (Q2, Q7)

| Stufe | Bedingung | Text |
|---|---|---|
| `sicher` | Puffer ≥ 10 | Anschluss sicher |
| `knapp` | 4 ≤ Puffer ≤ 9 | Anschluss knapp |
| `gefaehrdet` | 0 ≤ Puffer ≤ 3 | Anschluss gefährdet |
| `nicht_erreichbar` | Puffer < 0, Anschlusszug fällt aus, eigener Zug hält laut Bahn nicht am Umstieg, oder Anschluss laut Daten verpasst | Anschluss voraussichtlich nicht erreichbar |

- Die Schwellen sind fest (10 und 4 wie heute; neu ist die Trennung bei 0).
- Herkunft: Stammen Ankunft des eigenen Zugs und Abfahrt des Anschlusses beide von der Tafel der Bahn (`quelle === 'db'`), gilt die Stufe „laut Bahn“; sonst steht hinter dem Text „(eigene Rechnung)“. *(Festlegung des Entwurfs: beide Enden, weil der Puffer nur dann ganz von der Bahn stammt.)*
- Für Alternativen gilt dieselbe Stufenfunktion auf ihren kleinsten Puffer.
- Das Wort „geplatzt“ kommt in der App nicht mehr vor (Seite, Push, Rückblick, Kurve).

### Trend (Q3)

- Wächst die Verspätung des aktuellen Zugs (wie heute: ≥ 3 min in rund 15 min), wird der Zuwachs für die **Stufe** des nächsten Umstiegs vom Puffer abgezogen, aber höchstens bis `gefaehrdet`. `nicht_erreichbar` entsteht nur aus dem Puffer ohne Trend.
- Senkt der Trend die Stufe, steht dabei „gerechnet mit wachsender Verspätung“.
- Ob der Plan bricht (Bruch, Suche ab dem Bruchbahnhof, Zugbindung), richtet sich immer nach der Stufe ohne Trend.
- `gefaehrdet` nur durch den Trend löst keine zusätzliche Suche, keine Push-Meldung und keine Rückfrage aus. Die Zeile „Falls es nicht klappt“ erscheint trotzdem, wenn Verbindungen ab diesem Bahnhof vorliegen (der geplante Umstieg wird ohnehin abgesucht). *(Festlegung des Entwurfs, folgt aus Q3.)*

### Bruch und Plan B

- Der Plan **bricht** an einem Umstieg mit Stufe `nicht_erreichbar` (ohne Trend), bei Ausfall des aktuellen Zugs, oder wenn ein späterer Zug laut Bahn nicht an seinem Ausstieg hält (wie heute). Heute bricht er schon bei Puffer < 4; das entfällt.
- Bei `gefaehrdet` bricht der Plan nicht, aber die App sucht am Umstiegsbahnhof wie an einem Bruch (für den Plan B, Paket 2) und rechnet „frühestens“ für diesen Bahnhof aus.
- Bei `knapp` bleibt die Suche wie heute.

### Plan B für den Fall „verpasst“ (Q22)

- Ist ein Anschluss `gefaehrdet` oder `nicht_erreichbar` und durch das Ticket geschützt, rechnet „frühestens“ für diesen Bahnhof so, als sei die Zugbindung aufgehoben: Ein verpasster geschützter Anschluss hebt sie auf.
- Der Text sagt das dazu: „Ist er weg: ICE 599 um 11:20, nach verpasstem Anschluss frei.“
- Erlaubt im Sinne der Liste und von „Die nehme ich“ ist der Fernzug erst, wenn der Anschluss tatsächlich verpasst ist (Daten oder Rückfrage). Bei getrennten Fahrscheinen gilt das nicht.

### Zugbindung (Q4, Q16)

Zustände: `gilt`, `pruefen`, `aufgehoben`, `flex`. Der Zustand `eigene` entfällt.

- `flex`: Flexpreis (wie heute).
- `aufgehoben`: Handschalter an; ein Zug des Tickets fällt laut Daten aus; Anschluss vor dem Ticketziel laut Daten verpasst bzw. laut Rückfrage nicht erreicht (Paket 4), sofern der Anschluss durch das Ticket geschützt ist; Prognose der Bahn am Ticketziel ≥ +20 (alles wie heute, Rückfrage neu).
- `pruefen` (gibt nichts frei, zeigt den Handschalter): ein Ticketzug hält laut Bahn nicht am Ausstieg; ein geschützter Anschluss vor dem Ticketziel ist `nicht_erreichbar` (egal aus welcher Quelle); deine Ankunft laut App ist ≥ +20, die Bahn meldet am Ticketziel weniger oder nichts.
  - Text: „Zugbindung womöglich aufgehoben. Im DB Navigator nachsehen und unten bestätigen, wenn sie dort aufgehoben ist.“ mit dem jeweiligen Grund davor.
- `gilt`: sonst. „Kurz davor“ (+15 bis +19) bleibt als Grundtext.
- Getrennte Fahrscheine (vorn angehängt, Bruch vor dem ersten Ticketzug): wie heute keine Lockerung; Hinweis bleibt.
- Erlaubnis von Alternativen: Fernzüge auf der Ticketstrecke nur bei `aufgehoben` oder `flex`. Der Vermerk „nur laut eigener Rechnung erlaubt“ entfällt; bei `pruefen` lautet er „erst wenn die Zugbindung aufgehoben ist“ (wie heute).
- Alte gespeicherte Lagen mit `eigene` werden im Rückblick als „Zugbindung womöglich aufgehoben“ angezeigt.

### Alternativen auswählen und ordnen (Q5, Q6)

- Die 60-Minuten-Grenze entfällt.
- Ordnung: zuerst Stufe `sicher`/`knapp`, dann `gefaehrdet`/`nicht_erreichbar`; innerhalb nach Ankunft.
- Gezeigt, wenn der Plan in Gefahr ist (siehe „Wann Alternativen sichtbar sind“): die ersten 3 erlaubten in dieser Ordnung, dazu bis zu 2 nicht erlaubte, die früher ankämen als „frühestens“ bzw. die erwartete Ankunft (ist keine bekannt, jede). Höchstens 5.
- In der Anzeige bleibt die Gruppierung nach Umstiegsbahnhof (`nachAusstieg`); innerhalb einer Gruppe gilt die neue Ordnung.

### Reiseliste (Q11)

Plakette: „Beobachtung ab 3:29“ (vor Beginn), „live“, „Reise beendet“.

### Wann Alternativen sichtbar sind (Q23)

Heute erscheinen auch bei intaktem Plan erlaubte Alternativen, die später ankommen (eine Station früher aussteigen, dann S-Bahn). Das entfällt:
- Plan hält (kein Umstieg `gefaehrdet` oder schlechter, kein Ausfall, kein fehlender Halt): nur Alternativen, die mindestens 5 min früher ankommen als die erwartete Ankunft. Gibt es keine: „Keine schnellere Verbindung. Du bist richtig unterwegs.“ und „Alle Verbindungen anzeigen (N)“ zum Aufklappen.
- Plan in Gefahr: Liste wie oben, ohne Zeitgrenze.
- Aufklappen braucht keine zusätzliche Suche.

## Paket 2: Deutung, Ankunftskarte, Alternativen

### Die Deutungsschicht

Eine reine Funktion (neues Modul in `lib/`, ohne Netz und Datenbank) nimmt die Lage aus `berechne` und die nötigen Reisedaten und liefert alles, was Seite und Push an Text und Zahlen zeigen: Kopfwort, Ankunftskarte, Empfehlung (Paket 3), Zeilen der Zugbindung, Versatz der Alternativen. Sie wird mit node:test geprüft. Sie läuft beim Anzeigen, nicht beim Speichern; gespeicherte Lagen ohne neue Felder müssen sich trotzdem deuten lassen (fehlende Stufe → aus `ampel` ableiten: `unwahrscheinlich` → `gefaehrdet`, außer `verpasst`/Ausfall → `nicht_erreichbar`).

### Ankunftskarte (Q8, Q9, Q10)

**Kopfwort** (statt „sicher“): beschreibt die noch kommenden Umstiege, nach dem schlechtesten.
- Alle sicher: „Anschlüsse sicher“ (bei einem kommenden Umstieg: „Anschluss sicher“).
- Sonst die Stufe des schlechtesten kommenden Umstiegs mit Bahnhof: „Anschluss in Kassel knapp“, „… gefährdet“, „… voraussichtlich nicht erreichbar“.
- Kein kommender Umstieg: kein Kopfwort, nur der Versatz.
- Bricht der Plan nicht an einem Umstieg (eigener Zug fällt aus, Zug hält laut Bahn nicht am Ausstieg, Anschluss schon verpasst), steht der Grund rot als Kopfwort: „ICE 597 fällt aus“, „ICE 597 hält laut Bahn nicht in Hamburg“, „Anschluss in Kassel verpasst“. *(Festlegung des Entwurfs.)*
- Farbe der Karte nach diesem Wort (grün, gelb, rot für gefährdet und nicht erreichbar).

**Zeile der Zeiten**, immer in derselben Richtung:

```
geplant 12:10  ──  +14  ──▶  12:24
```

- Plan hält (keine Stufe `nicht_erreichbar`): rechts die erwartete Ankunft des Plans, ohne Zusatz. Ist eine Alternative gewählt, ist sie der Plan; dann steht darunter „mit gewählter Verbindung“.
- Plan bricht, nichts gewählt: rechts „frühestens 12:52“, darunter „mit RE 3 ab Kassel 11:08 · noch nicht gewählt“. Keine erlaubte Weiterfahrt: rechts „offen“, darunter „noch keine Weiterfahrt gefunden“.
- `gefaehrdet`: rechts die Plan-Ankunft; darunter „Falls es nicht klappt: frühestens 12:52 (+42)“.
- Bei „frühestens“ und Plan B gilt weiter „falls die Zugbindung aufgehoben ist: …“ als eigene Zeile, wenn ein Fernzug schneller wäre (wie heute `fallsFrei`).
- Tendenz („Verspätung steigt/sinkt“) und „Stand 11:42“ bleiben.

### Zugbindung: die beiden Zahlen (Q12)

```
Deine Ankunft in Hamburg      +42 min
ICE 597 laut Bahn             +3 min
Freigegeben werden Fernzüge, wenn die Bahn die Zugbindung aufhebt (ab +20 am Ticketziel
oder bei verpasstem Anschluss). Deine Ankunft enthält Umwege, die Zahl der Bahn nur diesen Zug.
```

- Erste Zeile: bisherige `eigeneVersp`, beschriftet mit dem Ticketziel.
- Zweite Zeile: `bahnVersp`, beschriftet mit dem Zug des Tickets, der am Ticketziel ankommt; „liegt noch nicht vor“, wenn es keine gibt.
- Bei getrennten Fahrscheinen statt des Erklärsatzes: „Der Anschluss an ICE 597 ist nicht durch dein Ticket geschützt: Er hebt die Zugbindung nicht auf.“

### Alternativen (Q17)

- Jede Alternative zeigt „an 12:52 · +42“ (Versatz gegen die Plan-Ankunft) statt „12 min früher/später“.
- Ihre Umstiegsstufe zeigt das Stufenwort (sicher, knapp, gefährdet).
- „Nur dank N min Verspätung erreichbar“ bleibt.

## Paket 3: Empfehlung und Push

### Empfehlungszeile (Q1, Q13, Q14, Q20)

Ganz oben auf der Reiseseite, über der Ankunftskarte. Die erste passende Zeile gilt:

| Vorrang | Lage | Text |
|---|---|---|
| 1 | Rückfrage offen (Paket 4) | die Rückfrage ersetzt die Zeile |
| 2 | Eigener Zug fällt aus | „ICE 597 fällt aus. Nimm RE 3 um 11:08 ab Kassel.“ |
| 3 | Anschluss verpasst (Daten oder Rückfrage) | „ICE 597 ist weg. Nimm RE 3 um 11:08 ab Kassel.“ |
| 4 | Zug hält laut Bahn nicht am Ausstieg | „ICE 597 hält laut Bahn nicht in Hamburg. In Harburg aussteigen, dann S 3 um 12:14.“ |
| 5 | Kommender Umstieg `nicht_erreichbar` | „In Kassel zum ICE 597 gehen, Gleis 4. Ist er weg: RE 3 um 11:08.“ |
| 6 | Kommender Umstieg `gefaehrdet` | „In Kassel zügig zum ICE 597, Gleis 4. 2 min zum Umsteigen.“ |
| 7 | Erlaubte Alternative ≥ 15 min früher als die erwartete Ankunft, Umstieg sicher oder knapp | „Schneller: in Fulda aussteigen, ICE 599 um 10:55. An 12:20, +10 statt +25.“ |
| 8 | Vor der Abfahrt am Start | „Um 10:12 in ICE 597 einsteigen, Gleis 5.“ |
| 9 | Am Umstiegsbahnhof, nächster Zug kommt erst | „In Kassel auf RE 3 warten, Gleis 4, ab 10:55.“ |
| 10 | Nächster Umstieg `knapp` | „Bis Kassel sitzen bleiben, dann zügig in RE 3, Gleis 4. 6 min.“ |
| 11 | Nächster Umstieg `sicher` / kein Umstieg | „Bis Kassel sitzen bleiben, dann RE 3, Gleis 4.“ / „Bis Hamburg sitzen bleiben.“ |
| 12 | Plan bricht, keine Weiterfahrt | „Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.“ |
| – | Reise beendet | keine Zeile |

Zeilen 3, 4, 8 und 9 hat der Entwurf ergänzt bzw. vorgezogen, weil die erste Fassung diese Lagen nicht abdeckte. *(Festlegung des Entwurfs.)*

- Fehlt bei 2 bis 5 eine Weiterfahrt, entfällt der Teil „Nimm …“/„Ist er weg: …“ und es gilt der Text aus Zeile 12.
- Die Weiterfahrt in 3 und 5 folgt Q22 (nach verpasstem geschütztem Anschluss frei).
- Zusatz (Q14), an jede Zeile angehängt, wenn Zugbindung `pruefen` ist und ein nicht erlaubter Fernzug früher ankäme als die empfohlene Weiterfahrt: „Im DB Navigator prüfen, ob die Zugbindung aufgehoben ist. Dann wäre ICE 599 um 10:55 schneller.“
- Gleis nur, wenn bekannt. Zeiten mit Echtzeit.

### Push (Q18)

- Meldungen kommen aus derselben Deutung; der Text ist die Empfehlungszeile, der Titel das Kopfwort bzw. der Anlass.
- Anlässe, je einmal (Schlüssel wie heute): Umstieg wird `gefaehrdet` (neu), Umstieg wird `nicht_erreichbar`, eigener Zug fällt aus, schnellere erlaubte Verbindung (≥ 15 min, wie heute), Zugbindung `pruefen`, Zugbindung `aufgehoben`, „kurz davor“, Rückfrage (Paket 4).
- Die Meldung „Zugbindung fällt voraussichtlich“ entfällt.
- Keine Meldung enthält „Ankunft jetzt …“ für eine nicht gewählte Verbindung; sie nennt „frühestens“.

## Paket 4: Rückfrage und Entschädigung

### Rückfrage nach unsicheren Umstiegen (Q15)

- Auslöser: Ein Umstieg war in der letzten Runde vor seiner Abfahrt `gefaehrdet` oder `nicht_erreichbar`, und die erwartete Abfahrt des Anschlusses ist vorbei.
- Anzeige oben (anstelle der Empfehlung) und als Push:

```
Sitzt du im ICE 597?   [ Ja ]   [ Nein, noch in Kassel ]   [ Anderer Zug … ]
```

- „Ja“: Der Umstieg gilt als geschafft, auch wenn die Daten ihn als verpasst führen; der Plan läuft weiter.
- „Nein, noch in Kassel“: Der Umstieg gilt als verpasst. Die App rechnet ab Kassel (Bruch dort), die Zugbindung folgt der Regel für verpasste Anschlüsse.
- „Anderer Zug …“: führt zu den Alternativen ab diesem Bahnhof; dort „Die nehme ich“ wie heute.
- Die Antwort wird je Umstieg in `reise.zustand` gespeichert und ins Protokoll geschrieben (für den Rückblick).
- Ohne Antwort entscheiden die Daten wie heute (Anschluss vor eigener Ankunft abgefahren → verpasst, sonst geschafft). Die Frage bleibt stehen, bis sie beantwortet ist oder der nächste Zug des Plans angekommen ist.
- Nach „Nein“ ohne gewählte Alternative (Q21): Bei der Abfahrt von „frühestens“ fragt die App noch einmal: „Sitzt du im RE 3?“ mit denselben drei Knöpfen. Bleibt auch das unbeantwortet, endet die Reise mit der Ankunft von „frühestens“; der Rückblick vermerkt „angenommen, nicht bestätigt“. Heute bliebe eine Reise mit verpasstem Anschluss ohne Wahl für immer „live“; das behebt diese Regel.
- „Ja“ auf diese zweite Frage übernimmt „frühestens“ als Plan wie „Die nehme ich“.
- Die Ankunft am Ziel, die die Runde vermerkt, folgt dem Plan nach den Antworten.

### Entschädigung, wenn das Ticketziel nicht mehr auf dem Weg liegt (Q19)

- Endet das Ticket vor dem Reiseziel und hat der gefahrene Plan keinen Ausstieg am Ticketziel:
  1. Hält ein gefahrener Zug laut Zuglauf am Ticketziel, zählt seine Zeit dort.
  2. Sonst zählt die Ankunft am Reiseziel gegen die Plan-Ankunft dort.
- In beiden Fällen ein Hinweis im Rückblick: „Gerechnet mit der Zeit von {Zug} in {Ticketziel}“ bzw. „Gerechnet bis zum Reiseziel, das Ticketziel lag nicht mehr auf dem Weg.“

## Rahmen

- Next.js 16, App Router, Server Actions; Postgres (Neon, lokal PGlite); node:test; Texte auf Deutsch im Stil der App (kurze Sätze, keine Ausrufezeichen).
- Bestehende Tests, deren Erwartung den hier geänderten Regeln widerspricht (etwa Bruch bei Puffer 2, Zustand `eigene`, 60-Minuten-Grenze), werden angepasst; alle anderen bleiben unverändert grün.
- Keine Schema-Änderung nötig: neue Zustände liegen in `reise.zustand` (JSON).

## Dem Bauenden überlassen

- Name und Zuschnitt des Deutungsmoduls, Feldnamen.
- Gestaltung der Zeitenzeile und der Empfehlungszeile in den vorhandenen Stilen; Farben nach den bestehenden Ampelklassen.
- Wie der Rückblick und die Verspätungskurve die neuen Stufen beschriften.
- Genaue Push-Titel.
