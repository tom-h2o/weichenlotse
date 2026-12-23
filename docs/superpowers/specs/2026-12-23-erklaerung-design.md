# „So funktioniert’s“ – animierte Erklärung – Design

Stand: 23.12.2026. Gewünscht von Thomas: „eine Art Erklärung … richtig mit schönen Animationen … wie so 'ne Art kleines Video oder verschiedene Steps, mit einem möglichst realen Beispiel, was die App leisten kann und wie das funktioniert … richtig professionell und fancy“. Ablauf mit sechs Szenen im Story-Stil von Thomas freigegeben; das „Wie“ hat er Claude überlassen.

## Absicht

Wer die App zum ersten Mal sieht, soll in etwa einer Minute verstehen, was Weichenlotse leistet und warum es mehr ist als der DB Navigator: ein klarer Satz, was zu tun ist; die Zugbindung im Blick; eine ehrliche Einschätzung, ob der Anschluss hält. Erzählt an einer einzigen, glaubwürdigen Reise.

Zuerst für eingeladene Personen in der App. Später womöglich als Werbung auf einer Webseite; deshalb steht die Erklärung für sich allein (feste Beispieldaten, keine echte Reise, kein Konto nötig für das Rendern).

## Ziele

- Eine Seite „So funktioniert’s“ mit sechs Szenen im Story-Stil:
  - Fortschrittsbalken oben (sechs Segmente), Szenen laufen von selbst ab (je etwa 6–9 s, abhängig von der Animation).
  - Antippen rechts: nächste Szene; links: vorige. Gedrückt halten: Pause. Wischen nach unten bzw. „Schließen“: zurück in die App.
  - Am Ende: „Los geht’s“ (zur Reiseliste) und „Nochmal ansehen“.
- Läuft **einmal automatisch** nach der ersten Anmeldung (nach Einladung/Passkey), danach jederzeit erreichbar über Einstellungen („So funktioniert’s“).
- Hochwertige, ruhige, flüssige Animationen: Federbewegungen, hochzählende Zahlen, sich zeichnende Linien, Ampel, die umschlägt, Push-Meldung, die hereingleitet.
- Sieht aus wie die App selbst: dieselben Karten, Ampelfarben, Glas, Schrift, Hell/Dunkel.

## Nicht-Ziele

- Kein Video, keine Bildschirmaufnahme, keine Animationsbibliothek (kein Lottie, kein Framer Motion).
- Keine Live-Daten, keine Abrufe bei Transitous oder der Bahn, keine Datenbankzugriffe in den Szenen.
- Keine öffentliche Seite jetzt (sie bleibt hinter der Anmeldung); nur so gebaut, dass sie später öffentlich gehen kann.
- Keine Änderung an Logik oder Texten der echten Reiseseite.

## Anti-Ziele

- Ruckelnde oder überladene Animationen, Effekte um der Effekte willen, alles bewegt sich gleichzeitig.
- Eine Erklärung, die anders aussieht als die App (eigene Farben, eigene Bausteine), oder die nach der nächsten Designänderung veraltet wirkt.
- Unlesbar für Menschen mit „Bewegung reduzieren“, VoiceOver oder großer Schrift.
- Behauptungen, die die App nicht hält (z. B. „Die App bucht für dich um“).

## Das Beispiel

Eine Reise, die alle Stärken zeigt (erfunden, aber realistisch; konsistent mit dem Rückblick-Entwurf):

- **Stuttgart Hbf → Friedrichshafen Stadt**, Sparpreis mit Zugbindung.
- **ICE 105** Stuttgart 14:02 → Ulm 14:58; Umstieg in Ulm 6 min; **RE 4** Ulm 15:04 → Friedrichshafen 16:18.
- Unterwegs wächst die Verspätung des ICE auf +11 min; der Anschluss in Ulm kippt von „sicher“ über „knapp“ auf „voraussichtlich nicht erreichbar“.
- Die Zugbindung ist laut Bahn aufgehoben; Alternative: in Ulm in den **IRE 3** um 15:16, Ankunft 16:40. Gebuchte Fahrt wäre mit dem nächsten RE 4 erst 17:19 angekommen.

Die genauen Texte der Szenen nutzen die echten Textbausteine aus `lib/deutung.js`, wo es sie gibt (Kopfwort, Empfehlung), gefüttert mit den Beispieldaten – so sagt die Erklärung wörtlich, was die App sagen würde.

## Die sechs Szenen

1. **Reise anlegen.** Ein iPhone-Rahmen zeigt den DB Navigator stilisiert (ohne Logo, ohne DB-Markenzeichen): Tipp auf „Teilen“, das Share-Sheet gleitet hoch, „Weichenlotse“ wird angetippt. Dann baut sich die Reise Zug für Zug auf (ICE 105, Umstieg, RE 4). Untertitel: „Verbindung aus dem DB Navigator teilen – fertig.“
2. **Unterwegs.** Die Reiseseite: Kopf „Bis Ulm sitzen bleiben, dann zügig in den RE 4. 6 min.“ mit grüner Ampel „sicher“. Ein Live-Punkt pulsiert. Untertitel: „Ein Blick genügt: ein klarer Satz, was zu tun ist.“
3. **Verspätung.** Die Verspätungskurve zeichnet sich, die Zahl zählt hoch (+3 … +11 min), der Puffer schrumpft (6 → 0 → −5 min), die Ampel schlägt um: grün → gelb → rot. Eine Push-Meldung gleitet von oben herein: „Anschluss in Ulm voraussichtlich weg“. Untertitel: „Ehrlich, mit Trend – und woher die Angabe stammt.“
4. **Alternativen und Zugbindung.** Der Zugbindungs-Hinweis wechselt auf „aufgehoben“, zwei Alternativen fahren als Karten ein, die beste ist markiert, ein Finger tippt „Die nehme ich“, der Plan ordnet sich neu. Untertitel: „Was du mit deinem Ticket fahren darfst.“
5. **Rückfrage.** „Sitzt du im IRE 3?“ mit „Ja, drin“ / „Nein“ und dem Ausweg „Ich bin woanders“. Antippen „Ja, drin“ → Haken, Plan bestätigt. Untertitel: „Die App fragt nach, wenn die Daten nicht reichen.“
6. **Rückblick.** Die gebuchte Fahrt (mit roter Bruchstelle in Ulm) und die tatsächliche laufen als zwei Linien nebeneinander bis Friedrichshafen; „39 min früher“ zählt hoch; darunter die Entschädigung. Untertitel: „Hinterher siehst du, ob sich das Umplanen gelohnt hat.“

Danach die Abschlusskarte mit „Los geht’s“ und „Nochmal ansehen“.

## Ansätze

- **A) Echte App-Bausteine, animiert mit CSS und View Transitions (gewählt).** Die Szenen rendern Karten, Ampeln und Kurve der App mit Beispieldaten; Bewegung über CSS-Keyframes/Transitions, Wechsel zwischen Zuständen per View Transitions API mit Rückfall auf CSS. Scharf auf jedem Bildschirm, leicht, keine Bibliothek, bleibt aktuell mit dem Design der App, antippbar.
- **B) Fertiges Video.** Poliert, aber schwer, veraltet bei jeder Designänderung, nicht antippbar. Abgelehnt.
- **C) Lottie/Vektor-Animationen aus einem Design-Werkzeug.** Braucht Bibliothek und Animationsprogramm, löst sich von der App. Abgelehnt.

## Regeln

1. **Eigene Seite** (Vorschlag `/so-gehts`), App Router. Die Szenen und ihre Beispieldaten liegen in einem eigenen Modul ohne Abhängigkeit von Datenbank, Sitzung oder Quellen; nur die Seite selbst prüft die Anmeldung. So lässt sich die Erklärung später ohne Umbau auf einer öffentlichen Seite einbinden.
2. **Bausteine der App wiederverwenden**, wo sie rein darstellend sind (Ampel, Karten, Kurve). Wo ein Baustein an echte Daten oder Server-Aktionen gebunden ist, eine darstellende Variante mit denselben Klassen und Stilen.
3. **Einmal automatisch**: nach der ersten erfolgreichen Anmeldung (Einladung annehmen bzw. erster Passkey) leitet die App einmal auf die Erklärung; gemerkt pro Person (z. B. ein Zeitstempel „Erklärung gesehen“). Danach nie wieder automatisch. Wer schon Reisen hat (Bestandspersonen), bekommt sie nicht automatisch.
4. **Steuerung**: Tippen rechts/links, Halten pausiert, Tastatur (←/→/Leertaste/Esc) für Desktop, Schließen-Knopf ≥ 44 px. Wechselt die Seite in den Hintergrund, pausiert die Erklärung.
5. **Bewegung reduzieren** (`prefers-reduced-motion`): keine Bewegungsanimationen; jede Szene zeigt ihren Endzustand als ruhiges Bild mit Untertitel, kein automatisches Weiterlaufen, Weiter per Tippen.
6. **Barrierefreiheit**: Jede Szene hat eine Überschrift und einen Text, den VoiceOver vorliest; die animierten Teile sind für Screenreader ausgeblendet oder beschreibend benannt; der Fortschritt ist als „Schritt 3 von 6“ ansagbar. Dynamic Type wird respektiert (rem, keine px-Schriftgrößen); Szenen bleiben bei großer Schrift lesbar (scrollen statt abschneiden).
7. **Leistung**: nur `transform`/`opacity` animieren, keine Layout-Animationen; 60 fps auf einem aktuellen iPhone; kein zusätzliches JS-Paket.
8. **Hell und Dunkel** über die vorhandenen Variablen in `stil.css`.
9. **Keine fremden Marken**: DB Navigator nur stilisiert, ohne Logo, ohne DB-Farben-Kopie; Zugnamen sind Gattung+Nummer.
10. **Texte** in `lib/deutung.js` bzw. in einem eigenen Textmodul der Erklärung; die Seite rendert nur.

## Abhängigkeiten

- Szene 6 zeigt die gebuchte Fahrt im Rückblick, wie im Entwurf `2026-12-23-rueckblick-gebuchte-fahrt-design.md` beschrieben. Die Erklärung wird nach dem Rückblick gebaut, damit sie zeigt, was es gibt.
- Szene 5 zeigt „Ich bin woanders“ (vorhanden).

## Dem Bauenden überlassen

- Genaue Dauer je Szene, Kurven der Federbewegungen, Choreografie innerhalb der Szenen.
- Wie die View Transitions eingesetzt werden und der Rückfall ohne sie.
- Speicherort des „gesehen“-Merkers.
- Feinschliff des Designs; bei Bedarf mit dem Design-Werkzeug des Projekts (impeccable) prüfen lassen.
