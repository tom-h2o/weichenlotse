# Rückblick: Die gebuchte Fahrt – Design

Stand: 23.12.2026. Gewünscht von Thomas; Ausgestaltung hat er Claude überlassen („denk da genau nach, was am meisten Sinn macht“).

## Absicht

Im Rückblick einer Reise soll man die **ursprünglich gebuchte Fahrt** noch einmal vollständig sehen: jeder Zug mit geplanten und tatsächlichen Zeiten, die Umstiege dazwischen, und markiert, **wo es schiefging** (Anschluss verpasst, Zug fiel aus). Dazu die Antwort auf die Frage: **„Wäre ich bei der gebuchten Fahrt geblieben, wann wäre ich angekommen?“** – auch wenn man unterwegs umgeplant hat (Alternative gewählt, „Ich bin woanders“, Rückfrage mit „anderer Zug“).

Wozu: im Nachhinein sehen, ob sich das Umplanen gelohnt hat und wo genau die gebuchte Fahrt gerissen wäre. Der Vergleich muss ehrlich sein: echte Zeiten, wo es sie gibt; „laut Fahrplan“, wo nicht.

Nebenbei, auf Thomas' Hinweis: Die Tabelle „Was die App angezeigt hat“ ist zu kompliziert, auf dem Handy läuft die Spalte „Anschluss“ über den Tabellenrand, und sie doppelt sich mit der Verspätungskurve.

## Ziele

- Abschnitt **„Die gebuchte Fahrt“** im Rückblick, direkt unter der Ankunftskarte.
- Je gebuchtem Zug eine Zeile: Zug, von → nach, geplant ab–an, tatsächlich ab–an.
- Zwischen zwei Zügen der Umstieg: geplante und tatsächliche Minuten.
- Die **Bruchstelle** deutlich markiert: „Anschluss verpasst“ bzw. „fällt aus“ (bzw. „hält nicht in …“).
- **Alle** gebuchten Züge bleiben sichtbar, auch die hinter der Bruchstelle, mit ihren Zeiten (z. B. der RE 4, der abgefahren wäre, bevor der ICE ankam).
- Ist die gebuchte Fahrt gerissen: darunter ein Teil **„So wärst du weitergekommen“** mit der nächsten Verbindung ab der Bruchstelle (Variante b, von Thomas gewählt), aus einer Suche.
- Unten der **Vergleich**: Ankunft mit der gebuchten Fahrt (mit Abweichung zum Plan), tatsächliche Ankunft, Differenz („Durch das Umplanen 39 min früher“ / „… später“ / „gleich“).
- Zeiten, die nur aus dem Fahrplan stammen, tragen „laut Fahrplan“.
- „Was die App angezeigt hat“: anfangs eingeklappt, Zeilen statt fünf Spalten, nichts läuft über.

## Nicht-Ziele

- Keine Änderung an der Reiseseite, an Push-Meldungen, an der Entschädigungsrechnung (die bleibt bei der tatsächlichen Fahrt).
- Keine Änderung an `kopf(lage).text`, `empfehlung(lage)`, `lib/melden.js` und an Regeln, Stufen, Schwellen in `lib/lage.js`.
- Keine Neuberechnung alter Reisen über Live-Abrufe beim Öffnen des Rückblicks.
- Keine Bewertung „hast du richtig entschieden“ über die Differenz hinaus.

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Eine Ankunftszeit für die gebuchte Fahrt, die es so nie gegeben hätte (z. B. die Ankunft des letzten Zugs, obwohl ein Umstieg davor gerissen wäre – so macht es die heutige Zeile „bisheriger Plan“ unter „Andere Optionen“).
- Fahrplanzeiten, die wie echte Zeiten aussehen.
- Der ursprüngliche Plan verschwindet oder wird ab der Bruchstelle durch die Suche ersetzt.
- Der Rückblick öffnet langsam, weil er beim Öffnen live abfragt.

## Heutiger Stand (was es schon gibt)

- `reise.planUrsprung`: die gebuchte Fahrt, bleibt nach Wechseln und Korrekturen erhalten (`lib/anlegen.js` `gebuchteZuege`).
- In jeder Runde nach einem Wechsel rechnet `lib/runde.js` mit `gebuchtLage(reise, laeufeGebucht, plan, jetzt)` (`lib/lage.js`) die gebuchten Züge mit Live-Zeiten und Umstiegen (`umstiegLage`) und speichert das als `lage.gebucht` in den Lagen. Ohne Wechsel ist der Plan der Runde die gebuchte Fahrt (`lage.plan`, `lage.umstiege` bzw. `p.umstieg`).
- `zustand.verfolgt` (`app/aktionen.js` `weiterverfolgen`, `lib/runde.js` `verfolgen`): nicht genommene Optionen werden bis zu ihrer Ankunft verfolgt. Der Eintrag „bisheriger Plan“ schaut nur auf die Ankunft des letzten Zugs. Die Runde endet erst, wenn alle verfolgten Einträge angekommen sind (`fertig` in `runde`).
- Der Rückblick (`app/reise/[id]/rueckblick/page.js`) zeigt: Ankunft, Entschädigung, Verspätungskurve, Andere Optionen, Entscheidungen und Wechsel, Was die App angezeigt hat (fünfspaltige Tabelle).

## Ansätze

- **A) Mitlaufen, während die Reise läuft (gewählt).** Die Runde führt die gebuchte Fahrt bis zum Ende mit, erkennt die Bruchstelle, sucht dort einmal die nächste Verbindung und verfolgt sie bis zur Ankunft. Das Ergebnis liegt im Zustand der Reise; der Rückblick rendert nur. Vorteil: echte Zeiten, schnelle Seite, baut auf `gebuchtLage` und `verfolgen` auf. Nachteil: Die Runde läuft nach der eigenen Ankunft etwas länger (wie heute schon für verfolgte Optionen).
- **B) Erst beim Öffnen des Rückblicks rechnen.** Einfacher, aber Stunden später fehlt bei Transitous oft die Echtzeit der gebuchten Züge: der Vergleich würde geschönt. Abgelehnt.
- **C) Nur aus Gespeichertem.** Keine Abrufe, aber an der Bruchstelle kann nicht gesucht werden; Variante b ginge nicht. Abgelehnt.

Thomas hat das „Wie“ Claude überlassen; A ist Claudes Wahl.

## Entscheidungen (von Thomas)

- Variante b: Bei einer Bruchstelle sucht die App die nächste Verbindung ab dort und zeigt die Ankunft damit.
- Die ursprüngliche Fahrt bleibt immer vollständig sichtbar; die Suche kommt als eigener Teil darunter.
- Die Tabelle „Was die App angezeigt hat“ wird übersichtlicher und eingeklappt.

## Wie es aussieht

```
Die gebuchte Fahrt
───────────────────────────────────────────
ICE 105  Stuttgart → Ulm
  geplant 14:02 – 14:58 · tatsächlich 14:05 – 15:09
  Umstieg Ulm: 6 min geplant · −5 min tatsächlich
  ✕ Anschluss verpasst
RE 4     Ulm → Friedrichshafen
  geplant 15:04 – 16:18 · tatsächlich 15:06 – 16:21
───────────────────────────────────────────
So wärst du weitergekommen
RE 4     Ulm 16:04 → Friedrichshafen 17:19
───────────────────────────────────────────
Mit der gebuchten Fahrt:  17:19  (+61 min)
Tatsächlich angekommen:   16:40  (+22 min)
Durch das Umplanen 39 min früher
```

- Bist du die gebuchte Fahrt gefahren und sie hielt: kein „So wärst du weitergekommen“, kein Vergleich; ein Satz „Die gebuchte Fahrt hat gehalten“ bzw. bei Verspätung die Abweichung. Die Zugzeilen stehen trotzdem da.
- Wo du von der gebuchten Fahrt abgewichen bist, steht an dem Zug leise: „hier bist du gewechselt: <neuer Zug ab Bahnhof>“ (aus dem Protokoll: `gewählt`, `korrigiert`, `antwort` mit anderem Zug).
- Eine Zeit aus dem Fahrplan: „15:06 laut Fahrplan“.
- Konnte an der Bruchstelle nicht gesucht werden (Tagesbudget aufgebraucht, Quelle antwortet nicht, keine Verbindung gefunden): statt „So wärst du weitergekommen“ der Satz „Wann du mit der gebuchten Fahrt angekommen wärst, ließ sich nicht bestimmen.“ – kein Vergleich.
- Reise läuft noch / gebuchte Fahrt wird noch verfolgt: „wird noch verfolgt“ statt der endgültigen Zeit.

Reihenfolge im Rückblick: Ankunft · **Die gebuchte Fahrt** · Entschädigung · Verspätung im Verlauf · Andere Optionen · Entscheidungen und Wechsel · Was die App angezeigt hat (eingeklappt).

## Regeln

1. **Quelle der Zeiten.**
   - Ohne Wechsel: die gebuchte Fahrt ist der Plan; Zeiten und Umstiege aus der letzten Lage (`lage.plan`), einschließlich Rückfrage-Antworten.
   - Nach einem Wechsel: aus `lage.gebucht` der Runden (Live-Zeiten der gebuchten Züge, Umstiege mit `umstiegLage`).
   - Jede Zeit trägt ihre Herkunft (`quelleAb`/`quelleAn`: db, transitous, geschätzt, fahrplan); „laut Fahrplan“ bei fahrplan.
2. **Mitführen bis zum Ende.** Die Runde aktualisiert in `zustand` einen Eintrag für die gebuchte Fahrt (Zuglinien, Zeiten, Umstiege, Bruchstelle, Weiterkommen, Ankunft), solange er nicht abgeschlossen ist. Die Reise endet erst, wenn auch dieser Eintrag abgeschlossen ist – mit derselben Obergrenze wie heute (`NACHLAUF_STUNDEN` nach der späteren Planankunft), danach gilt er als abgeschlossen mit dem, was bekannt ist.
3. **Bruchstelle.** Der erste gebuchte Abschnitt, an dem die Fahrt nicht weitergegangen wäre:
   - ein gebuchter Zug fällt aus bzw. hält nicht am Ein- oder Ausstieg, oder
   - ein Umstieg ist `nicht_erreichbar` nach den Werten, wie sie feststehen, wenn der ankommende Zug angekommen und der abfahrende abgefahren ist (dieselbe Stufenlogik wie heute, keine neuen Schwellen).
   - Solange das noch nicht feststeht, ist die Bruchstelle offen.
   - Rückfrage-Antworten zählen nur für Umstiege, die man auf der gebuchten Fahrt wirklich versucht hat (vor dem ersten Wechsel), denn sie beschreiben, was tatsächlich geschah (Claudes Entscheidung):
     - „ja“ (drin): der Umstieg hat gehalten, egal was die Daten sagen.
     - „nein“ (nicht erreicht): Bruchstelle, egal was die Daten sagen.
     - „anderer Zug“: ein freiwilliger Wechsel ist möglich, deshalb entscheiden die Daten wie oben.
4. **Weiterkommen (Variante b).** Steht eine Bruchstelle fest:
   - Bei einem verpassten Umstieg: genau eine Suche ab dem Umstiegsbahnhof zur Zeit, zu der man dort angekommen wäre (tatsächliche Ankunft des ankommenden Zugs), zum Ziel der Reise.
   - Bei einem Ausfall: Fuhr der Zug gar nicht ab, ab seinem Einstieg zu seiner geplanten bzw. letzten bekannten Abfahrtszeit. Fuhr er ab und endete unterwegs oder hielt nicht am Ausstieg, ab dem letzten Halt, den er noch bediente, zur Ankunft dort (wie die Reiseseite es heute mit dem Ersatzhalt tut) (Claudes Entscheidung).
   - Gesucht wird nur, wenn man die gebuchte Fahrt vor der Bruchstelle verlassen hat oder an ihr gewechselt ist. Ist man auf der gebuchten Fahrt geblieben und an der Bruchstelle gestrandet, ist der tatsächliche Weg danach schon die Antwort; keine Suche (Claudes Entscheidung).
   - Gewählt wird die Verbindung mit der frühesten Ankunft. Nach einem verpassten Anschluss ist die Zugbindung aufgehoben; die Ticketregel schränkt hier nicht ein.
   - Die gewählte Verbindung wird bis zur Ankunft verfolgt, und zwar mit allen ihren Abschnitten und Umstiegen, nicht nur mit dem letzten Zug. Reißt auch in ihr ein Umstieg oder fällt ein Zug aus, gibt es keine weitere Suche: „ließ sich nicht bestimmen“ (Claudes Entscheidung; sonst entstünde eine Ankunft, die es nie gegeben hätte).
   - Die Suche zählt auf das Tagesbudget; ist es aufgebraucht oder findet die Suche nichts, bleibt „ließ sich nicht bestimmen“. Ein Fehlversuch der Quelle wird in einer späteren Runde einmal wiederholt.
5. **Ankunft mit der gebuchten Fahrt.** Ohne Bruchstelle: die Ankunft des letzten gebuchten Zugs am Ziel der gebuchten Fahrt. Mit Bruchstelle: die Ankunft der Weiterkommen-Verbindung. Weicht das Ziel der gebuchten Fahrt vom Reiseziel ab (Anhängen), zählt das Ziel der gebuchten Fahrt.
6. **Vergleich** nur, wenn man von der gebuchten Fahrt abgewichen ist (`abweichungVomGebuchten` ≥ 0 am Ende der Reise) und beide Ankünfte feststehen. Ist die tatsächliche Ankunft nur angenommen (`annahme`, „angenommen, nicht bestätigt“), steht der Vergleich mit dem Zusatz „angenommen“. Ist man auf der gebuchten Fahrt geblieben, gibt es keinen Vergleich: Der Abschnitt zeigt die Bruchstelle, und die Ankunftskarte darüber nennt die tatsächliche Ankunft. Differenz in Minuten, Text in `lib/deutung.js`.
7. **„bisheriger Plan“** unter „Andere Optionen“ entfällt: Neue Reisen legen den Eintrag nicht mehr an, der Rückblick zeigt bestehende Einträge dieses Namens nicht mehr.
8. **Alte Reisen** (ohne den neuen Eintrag): Der Abschnitt zeigt die gebuchten Züge aus `planUrsprung` bzw. `abschnitte` mit den letzten bekannten Zeiten aus den gespeicherten Lagen, sonst „laut Fahrplan“; keine Bruchstellen-Suche, kein Vergleich, ein leiser Satz „Für diese Reise wurde die gebuchte Fahrt noch nicht mitverfolgt.“
9. **Seite rendert nur.** Logik in `lib/`, Texte in `lib/deutung.js`.

## „Was die App angezeigt hat“

- Ein `<details>`, anfangs zu: „Was die App angezeigt hat · N Wechsel“.
- Je Wechsel zwei Zeilen: oben Uhrzeit und Kopfwort (als Farbmarke, darf umbrechen); darunter leise nur, was sich zur Zeile davor geändert hat: Ankunft mit Abweichung, Verspätung des Zugs mit Zugname, Zugbindung.
- Auf 390 px Breite läuft nichts über.
- Die Zahl der gerechneten Runden bleibt als leiser Satz.

## Randbedingungen

- Next.js 16 App Router, plain JS, node:test; Postgres (PGlite lokal). Transitous als Quelle; DB-Tafeln wie bisher.
- Je Reise höchstens eine Bruchstellen-Suche (plus eine Wiederholung bei Quellenfehler); die Verfolgung der gebuchten Züge nutzt die Zugläufe, die die Runde ohnehin holt.
- Texte deutsch, ruhig, wie im übrigen Rückblick. Barrierefreiheit wie bisher (Ziele ≥ 44 px, keine px-Schriftgrößen).

## Dem Bauenden überlassen

- Name und Form des Eintrags im Zustand; ob er `zustand.verfolgt` erweitert oder ein eigenes Feld ist.
- Wie genau die letzten bekannten Zeiten für alte Reisen aus den Lagen gelesen werden.
- Feinheiten der Darstellung (Abstände, Farben aus dem bestehenden Stil).
