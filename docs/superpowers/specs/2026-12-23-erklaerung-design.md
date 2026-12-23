# „So funktioniert’s“ – animierte Erklärung – Design

Stand: 23.12.2026. Gewünscht von Thomas: „eine Art Erklärung … richtig mit schönen Animationen … wie so 'ne Art kleines Video oder verschiedene Steps, mit einem möglichst realen Beispiel, was die App leisten kann und wie das funktioniert … richtig professionell und fancy“. Ablauf mit sechs Szenen im Story-Stil von Thomas freigegeben; das „Wie“ hat er Claude überlassen.

## Absicht

Wer die App zum ersten Mal sieht, soll in etwa einer Minute verstehen, was Weichenlotse leistet und warum es mehr ist als der DB Navigator: ein klarer Satz, was zu tun ist; die Zugbindung im Blick; eine ehrliche Einschätzung, ob der Anschluss hält. Erzählt an einer einzigen, glaubwürdigen Reise.

Zuerst für eingeladene Personen in der App. Später womöglich als Werbung auf einer Webseite; deshalb steht die Erklärung für sich allein (feste Beispieldaten, keine echte Reise, kein Konto nötig für das Rendern).

## Ziele

- Eine Seite „So funktioniert’s“ mit sechs Szenen im Story-Stil:
  - Fortschrittsbalken oben (sechs Segmente), Szenen laufen von selbst ab (je etwa 6–9 s, abhängig von der Animation).
  - Antippen rechts: nächste Szene; links: vorige. Gedrückt halten: Pause. Wischen nach unten bzw. „Schließen“: zurück in die App.
  - Am Ende: „Kurzbefehl einrichten“, „Zu den Reisen“ und „Nochmal ansehen“.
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

Eine Reise, die alle Stärken zeigt, erfunden, aber so gewählt, dass die echte App genau das zeigen würde (Stufen und Schwellen aus `lib/lage.js`, Texte aus `lib/deutung.js`). Claudes Entscheidung nach der Prüfung des Entwurfs:

- **Stuttgart Hbf → Friedrichshafen Stadt**, Sparpreis mit Zugbindung.
- Gebucht: **ICE 105** Stuttgart 14:02 → Ulm 14:58; Umstieg in Ulm **12 min** (also „sicher“); **RE 4** Ulm 15:10 → Friedrichshafen 16:24.
- Noch in Stuttgart wächst die Verspätung des ICE: +3 (Puffer 9 min, „knapp“), +9 (3 min, „gefährdet“), +17 (−5 min, „voraussichtlich nicht erreichbar“). Die Ampel geht grün → gelb → rot. Die Zeiten tragen die Bahn-Prognose als Quelle.
- Zugbindung: Ist der Anschluss voraussichtlich weg, sagt die App „womöglich aufgehoben – im DB Navigator prüfen“. Der Navigator bestätigt es, die Person trägt es per Schalter ein („von Hand eingetragen: laut Bahn aufgehoben“).
- Alternative: ein **IC** ab Stuttgart kurz nach 14 Uhr nach Ulm (Fernzug, vorher gesperrt, nach dem Eintrag frei), der den RE 4 um 15:10 noch erreicht: Ankunft 16:24, pünktlich. Daneben, immer erlaubt, ein Regionalzug, der später ankommt.
- Die gebuchte Fahrt reißt in Ulm (ICE an 15:15, RE 4 weg) und wäre mit dem nächsten RE 4 (16:10) erst um 17:24 (+60 min) angekommen: **60 min früher** durch das Umplanen.
- Überarbeitet nach der Prüfung mit den echten Funktionen (Claudes Entscheidung): Die erste Fassung (Wechsel in Ulm in den IC 2385, „laut Bahn aufgehoben“ bei +24, „44 min früher“) kann die App so nicht zeigen. Ist der Anschluss weg, wertet die App die Bahn-Prognose fürs Ticketziel nicht mehr aus, und wer erst in Ulm wechselt, hätte mit der gebuchten Fahrt denselben IC erreicht („gleich schnell“). Der Vorteil entsteht, wenn man vor der Bruchstelle umplant. Genaue Zeiten und die Zugnummer des IC legt der Bau fest, errechnet mit den echten Funktionen.

Alle Zeiten, Puffer, Kopfwörter und Empfehlungen werden beim Bauen aus diesen Daten mit den echten Funktionen der App errechnet bzw. gegen sie geprüft (Test), nicht von Hand geschrieben.

## Die sechs Szenen

1. **Reise anlegen.** Ein iPhone-Rahmen zeigt den DB Navigator stilisiert (ohne Logo, ohne DB-Markenzeichen): Tipp auf „Teilen“, das Share-Sheet gleitet hoch, „Weichenlotse“ wird angetippt, kurz „Reise anlegen“ bestätigen. Dann baut sich die Reise Zug für Zug auf (ICE 105, Umstieg, RE 4). Untertitel: „Einmal den Kurzbefehl einrichten – dann jede Verbindung aus dem DB Navigator teilen.“
2. **Unterwegs.** Die Reiseseite: Kopf und Empfehlung, wie die App sie bei 12 min Puffer zeigt, mit grüner Ampel „sicher“. Ein Live-Punkt pulsiert. Untertitel: „Ein Blick genügt: ein klarer Satz, was zu tun ist.“
3. **Verspätung.** Die Verspätungskurve zeichnet sich, die Zahl zählt hoch (+3 … +17 min), der Puffer schrumpft (12 → 9 → 3 → −5 min), die Ampel schlägt um: grün → gelb → rot. Eine Push-Meldung gleitet von oben herein: „Anschluss in Ulm voraussichtlich weg“ (Wortlaut wie die echte Meldung der App). Untertitel: „Ehrlich, mit Trend – und woher die Angabe stammt.“
4. **Alternativen und Zugbindung.** Zwei Alternativen fahren als Karten ein: ein Regionalzug (erlaubt) und der IC ab Stuttgart mit Schloss („mit deinem Ticket nicht erlaubt“). Der Zugbindungs-Hinweis sagt „womöglich aufgehoben – im DB Navigator prüfen“; ein Finger legt den Schalter um („laut Bahn aufgehoben“), das Schloss am IC öffnet sich, der IC rückt als beste Wahl nach oben, ein Finger tippt „Die nehme ich“, der Plan ordnet sich neu. Untertitel: „Was du mit deinem Ticket fahren darfst.“
5. **Rückfrage.** Der IC kommt etwas verspätet in Ulm an, der Umstieg in den RE 4 wird knapp. Ist der RE 4 abgefahren, fragt die App: „Sitzt du im RE 4?“ mit den Knöpfen der echten App und dem Ausweg „Ich bin woanders“. Antippen „Ja, drin“ → Haken, Plan bestätigt. Untertitel: „Die App fragt nach, wenn die Daten nicht reichen.“ (Claudes Entscheidung nach der Prüfung: Genau so fragt die echte App; eine Frage nach dem IC stellt sie in diesem Ablauf nicht.)
6. **Rückblick.** Die Szene zeigt die echte Karte „Die gebuchte Fahrt“ der Rückblick-Seite, statt zwei Linien nebeneinander zu zeichnen (Entscheidung E6): Die Karte baut sich Zeile für Zeile auf, die rote Bruchstelle in Ulm pocht einmal, das Weiterkommen mit dem RE 4 um 16:10 (an 17:24) gleitet herein, dann folgen die Ergebniszeilen (gebucht 17:24, tatsächlich 16:24), und „60 min früher“ zählt hoch (der Satz, den die App errechnet). Keine Entschädigung in dieser Szene (pünktlich angekommen). Untertitel: „Hinterher siehst du, ob sich das Umplanen gelohnt hat.“

Danach die Abschlusskarte mit „Kurzbefehl einrichten“ (führt zur vorhandenen Anleitung unter `/kurzbefehl`), „Zu den Reisen“ und „Nochmal ansehen“ (Claudes Entscheidung: Wer neu eingeladen ist, hat den Kurzbefehl noch nicht).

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
