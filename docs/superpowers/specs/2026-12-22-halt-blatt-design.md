# Reiseseite: Halt als Blatt, Zeichen an jeder Zeit, ruhige Ankunftskarte

Stand: 2026-12-22. Rückmeldung von Thomas nach dem ersten Blick auf das Handy (Screenshots ICE 105 Hamburg → Bonn).

## Warum

Im Zug schnell nachsehen, ohne die Reise zu verlassen. Heute führt ein Tipp auf einen Halt auf eine eigene Seite, das Aufklappen der Zwischenhalte greift nicht immer, und die Ankunftskarte verteilt vier Angaben auf vier Ecken.

## Ziele

1. **Halt als Blatt.** Ein Tipp auf einen Bahnhof im aktuellen Plan (ab, an, jeder Zwischenhalt) öffnet den Inhalt der Halt-Seite als Blatt von unten.
   - Das Blatt ist etwa 85 % hoch, oben mit einem Griff; die Reise bleibt dahinter abgedunkelt.
   - Schließen: nach unten wischen (nur, wenn der Inhalt ganz oben steht, sonst scrollt er), Tipp auf den dunklen Rand, Zurück-Geste des Browsers, Escape, Knopf „Schließen“.
   - „Halt davor/danach“ wechselt innerhalb des Blatts (ersetzt, kein neuer Verlaufseintrag).
   - Eine Adresse `/reise/<id>/halt/<i>/<j>`, die neu geladen oder direkt geöffnet wird, zeigt weiter die volle Seite wie heute.
2. **Zeichen an jeder Zeit.** In der Liste der Halte steht das Zeichen der Herkunft an jeder Zeit, auch wenn es dem des Zugs gleicht. „Echtzeit“ heißt wieder „Transitous“, überall: Zeichen, Erklärung in der Fußzeile, Fußnote der Halt-Seite („Bahn vor Transitous vor geschätzt vor Fahrplan“).
3. **Zwischenhalte klappen zuverlässig auf.** Die ganze Zeile „4 Zwischenhalte, Richtung Chur“ ist die Tippfläche, mit einem größeren Pfeil (Symbol in der Größe des Weiter-Pfeils, dreht sich beim Öffnen). Der Zustand bleibt beim minütlichen Auffrischen erhalten.
4. **Ruhige Ankunftskarte.** Alles linksbündig, die Zeit zuerst:

```
Ankunft Bonn Hbf              Stand 06:23
11:37  [+12]
geplant 11:25
[Anschluss knapp] in Dortmund Hbf · eigene Rechnung
Falls es nicht klappt: RE 4 um 09:52, an 11:58 (+33)
```

- Kopfzeile: links „Ankunft <Ziel>“, rechts „Stand hh:mm“ (rot, wenn alt, wie heute).
- Große Zeit; daneben die Abweichung als Plakette; bei Abweichung 0 steht daneben leise „pünktlich“; ohne bekannte Abweichung steht nichts.
- „geplant hh:mm“ nur, wenn die geplante Zeit sich von der großen Zeit unterscheidet (oder die große Zeit „offen“ ist).
- Plakette der Stufe und ihr Zusatz (Ort · Herkunft) in einer Zeile darunter, linksbündig, darf umbrechen.
- Alles Weitere (unter, Plan B, falls frei, Tendenz, Fehler) bleibt in Reihenfolge und Wortlaut.

## Nicht-Ziele

- Keine Änderung an Rechnung (`lib/lage.js`), Push-Texten (`kopf().text`, `empfehlung()`, `lib/melden.js`) oder Inhalt der Halt-Seite.
- Keine Blätter für andere Seiten (Ticket, Rückblick).
- Die Zwischenhalte selbst kommen nicht als Blatt.

## Anti-Ziele

- Das Blatt darf beim Scrollen im Inhalt nicht versehentlich schließen.
- Kein zweiter Nachbau der Halt-Seite: ein gemeinsamer Inhalt für Seite und Blatt.
- Kein Sprung der Seite unter dem Blatt (Scrollposition der Reise bleibt).

## Ansätze

- **A (gewählt): Next.js-Abfangroute.** Ein Slot `@blatt` neben der Reiseseite fängt Navigationen zu `halt/<i>/<j>` ab und zeigt den gemeinsamen Halt-Inhalt im Blatt; Direktaufruf zeigt die volle Seite. Server-gerendert, Zurück-Geste schließt von selbst, kein doppelter Datenweg.
- B: Blatt im Client, das die Daten per Server-Aktion lädt. Verworfen: baut die Halt-Seite nach und braucht einen zweiten Datenweg.
- C: Alle Halt-Inhalte vorab in die Reiseseite laden. Verworfen: eine Datenbankabfrage je Halt bei jedem Laden.

## Vorgaben

- Das Blatt nutzt das native `<dialog>` mit `showModal()` (Fokus bleibt im Blatt, Hintergrund inert, Escape), `aria-labelledby` auf den Haltnamen.
- Schließen ruft `router.back()`.
- `prefers-reduced-motion`: ohne Hochfahr-Animation.
- Tippflächen mindestens 44 px.
- Texte und Anzeige-Entscheidungen gehören in `lib/deutung.js` und sind dort getestet; Seiten rendern nur.

## Dem Umsetzer überlassen

- Schwelle fürs Wegwischen (Vorschlag: ein Viertel der Blatthöhe oder schneller Wisch).
- Genaue Abstände und Animation des Blatts im Stil der App.
- Ursache, warum das Aufklappen heute nicht immer greift: im Browser nachstellen und im Bericht nennen.
