# „Ich bin woanders“ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Auf der Reiseseite den eigenen Standort korrigieren („Im Zug X“ / „Am Bahnhof Y“). Die App ersetzt den Rest des Plans ab dort, mit Live-Suche bei Transitous.

**Architecture:**
- Reine Logik in einem neuen `app/lib/woanders.js`: Kandidaten filtern, Richtung, Wahl, neuer Plan, Vorbelegung. Der Live-Abruf der Abfahrten liegt in `app/lib/quellen.js`.
- Eine Markierung am ersten neuen Abschnitt sorgt dafür, dass `lib/lage.js` dorthin keinen Umstieg rechnet.
- Drei Server-Aktionen in `app/app/aktionen.js`.
- Das Blatt läuft als abgefangene Route über den vorhandenen `@blatt`-Slot, plus eine volle Seite `woanders/`.
- Das Rückfrage-Feld nutzt am Ende dieselbe Regel.

**Tech Stack:** Next.js 16 App Router, React 19, plain JS ESM, node:test, Transitous (MOTIS) API.

**Spec:** `docs/superpowers/specs/2026-12-22-ich-bin-woanders-design.md`

## Global Constraints

- Unverändert bleiben: Push-Texte, `kopf(lage).text`, `empfehlung(lage)`, `lib/melden.js` sowie Stufen, Schwellen und Regeln in `lib/lage.js`. Einzige erlaubte Ausnahme: Zum Abschnitt mit `korrektur: true` gibt es keinen Umstieg.
- Gespeicherte Reisen ohne `korrektur`-Markierung rechnen genau wie vorher. `test/alte-lage.test.js` bleibt grün.
- Logik in `lib/` mit node:test-Tests, Texte in `lib/deutung.js`, Seiten rendern nur.
- Server-Aktionen: `verlangt()` und `reiseLaden(id, person)` vor jedem Schreiben. Eingaben nie roh speichern oder in SQL. Übernahme nur auf frischer Lage (`lageNachRunde`).
- Live-Abrufe nur über `messen()`. Jede Verbindungssuche zählt mit `suchenZaehlen(1)` aufs Tagesbudget. Je Korrektur höchstens 5 Abrufe.
- Wenn die Quelle nicht antwortet: ruhiger Satz, der Plan bleibt unverändert.
- Tippflächen mindestens 44 px. Keine px-Schriftgrößen (`test/stil.test.js`).
- Volle Suite mit `cd app && node --test "test/*.test.js"`, Build mit `cd app && npm run build`. `app/AGENTS.md` löschen und nie committen.
- Commit-Trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_01VZVEASb8PnfGhmyZSRtK4t`.

## Review Focus

- **Gleicher Name, mehrere Fahrten** (RE 4 im Stundentakt, eine Fahrt hinter Ulm, eine gerade ab Stuttgart): Angeboten wird nur, was im Fenster über den Einstiegsbahnhof gefahren ist und in Richtung Ziel fährt.
- **Früherer Zug:** Man war früher am Bahnhof als geplant, oder die geplante Ankunft dort liegt noch in der Zukunft. Der Zug muss trotzdem gefunden werden, weil das Fenster mindestens 90 min zurückreicht.
- **Zug steht noch oder ist verspätet:** Abfahrt in den nächsten 10 min, Echtzeit vor Plan. Er trifft.
- **Transitous antwortet nicht oder langsam:** Satz statt Fehlerseite, der Plan bleibt. Bei einem Abbruch nach dem Speichern bleibt kein halber Plan stehen.
- **Alte gespeicherte Reise ohne Markierung:** Sie rechnet und zeigt sich wie vorher, auch „Zurück zur gebuchten Verbindung“.

---

### Task 1: Abfahrten holen und Kandidaten wählen (reine Logik)

**Files:**
- Modify: `app/lib/quellen.js`
- Create: `app/lib/woanders.js`
- Test: `app/test/woanders.test.js`, `app/test/quellen.test.js` (falls vorhanden; sonst die Formfunktion in `woanders.test.js` testen)

**Interfaces:**
- Produces in `quellen.js`:
  - `abfahrten(haltId, ab, signal) -> [{zug, nummer, tripId, richtung, ab, planAb, ausfall, ort}]` über `v5/stoptimes`.
    - Geprüft am 22.12.2026: Parameter `stopId`, `time`, `n`. Die Antwort `stopTimes[]` liefert `displayName`, `tripShortName`, `tripId`, `headsign` und `tripTo.name`, `mode`, `cancelled`/`tripCancelled`, `place.departure`, `place.scheduledDeparture`, `place.lat` und `place.lon`.
    - Nur Zugarten wie `ALLE_ZUEGE`.
    - `richtung`: `headsign ?? tripTo.name`. `ort`: `"lat,lon"`.
    - Das Zeitfenster prüfen, denn `time` war im Test nicht der Anfang der Liste. Gegebenenfalls `arriveBy`, `window` oder Blättern nutzen. Was gilt, im Bericht nennen.
  - `zuglauf` behält je Halt `ort: "lat,lon"` (aus `lat`/`lon` des Place). Alle bisherigen Felder bleiben gleich.
- Produces in `woanders.js`:
  - `abstandKm(ortA, ortB) -> number`: Luftlinie (Haversine) zwischen zwei `"lat,lon"`.
  - `seitAm(lage, halt, jetzt) -> ms`: der frühere von zwei Zeitpunkten. Der erste ist die bekannte Ankunft an `halt` aus `lage.plan`: das `an` des Abschnitts, dessen `nach` gleich `halt` ist und der schon angekommen ist. Der zweite ist `jetzt − 90 min`. Ohne bekannte Ankunft gilt `jetzt − 90 min`.
  - `vorbelegterHalt(reise, lage) -> {id, name} | null`: der Abfahrtsbahnhof des aktuellen Abschnitts. Steht man an einem Umstieg, also ist der aktuelle Abschnitt `fertig`, dann dessen Ankunftsbahnhof.
  - `kandidaten(eintraege, eingabe, {seit, jetzt}) -> eintrag[]`: Name passt über `zugSchluessel` (aus `rueckfrage.js`), kein Ausfall, `(ab ?? planAb)` im Bereich `[seit, jetzt + 10 min]`. Sortiert nach Abfahrt.
  - `inRichtung(kandidat, lauf, haltOrt, zielOrt) -> boolean`: Der nächste Halt im Zuglauf nach dem Einstiegsbahnhof liegt näher am Ziel als der Einstiegsbahnhof. Ohne Koordinaten gilt `true`.
  - Konstanten `FENSTER_ZURUECK_MIN = 90`, `FENSTER_VOR_MIN = 10`.

- [ ] **Step 1: Tests (rot).**
  - `abstandKm('48.78,9.18','48.40,9.98')` liegt ungefähr zwischen 70 und 75.
  - `seitAm`:
    - geplante Ankunft vor 30 min → genau diese;
    - geplante Ankunft vor 3 h → die frühere, also vor 3 h;
    - geplante Ankunft in der Zukunft → `jetzt − 90 min`;
    - Halt nicht im Plan → `jetzt − 90 min`.
  - `kandidaten`, mit Einträgen
    - RE 4 ab −120 min,
    - RE 4 ab −20 min,
    - RE 4 ab +5 min (Echtzeit, Plan −3 min),
    - RE 4 ab +25 min,
    - ICE 578 ab −10 min,
    - RE 4 ausgefallen ab −15 min.

    Mit `seit = jetzt − 90 min` kommen die Einträge −20 und +5. `'ice578'` liefert nur den ICE. `'RE 9'` liefert `[]`.
  - `inRichtung`: Ein Lauf Stuttgart → Ulm mit Ziel Friedrichshafen liefert `true`. Der Lauf Stuttgart → Heilbronn liefert `false`. Ohne `ort` liefert er `true`.
  - `vorbelegterHalt`: einmal mitten in der Fahrt, einmal am Umstieg.
- [ ] **Step 2:** Lauf → FAIL.
- [ ] **Step 3:** Implementieren. In `abfahrten` die Form der Antwort in eine kleine reine Funktion `abfahrtEintrag(stopTime)` legen und testen.
- [ ] **Step 4:** Lauf → PASS. Volle Suite grün.
- [ ] **Step 5:** Ein echter Abruf: `abfahrten` an einem großen Bahnhof, Ergebnis kurz im Bericht. Danach Commit `Woanders: Abfahrten holen und Kandidaten wählen`.

---

### Task 2: Neuer Plan ab der Korrektur, kein Umstieg dorthin

**Files:**
- Modify: `app/lib/woanders.js`, `app/lib/lage.js`, `app/lib/deutung.js` (oder wo „Zurück zur gebuchten Verbindung“ entschieden wird)
- Test: `app/test/woanders.test.js`, `app/test/lage.test.js` (bzw. die Datei, die `planLage`/`berechne` testet), `app/test/alte-lage.test.js` unverändert grün

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `korrekturPlan(reise, lage, neue) -> abschnitte`. `neue` sind Abschnitte im Format von `uebernehmen`.
  - Ergebnis: die Abschnitte bis einschließlich des letzten mit Status `fertig` in `lage.plan`, danach `neue`. Der erste davon trägt `korrektur: true` und `gewaehlt: true`.
  - Ist der aktuelle Abschnitt unterwegs, also abgefahren und nicht angekommen, wird er weggelassen. Man ist ja nicht drin. Ausnahme: Er ist genau die gewählte Fahrt (gleiche `tripId`).
- `lib/lage.js`: Für einen Abschnitt mit `korrektur: true` ist der Umstieg vom vorigen Abschnitt `null`. Es gibt keine Stufe, keine Warnung, keinen Bruch und kein `verpasst`. Ohne Markierung bleibt alles wie bisher.
- `zurueckAnbieten(reise, lage) -> boolean` (in `lib/deutung.js` oder `lib/woanders.js`):
  - Ohne Korrektur im Plan gilt `true`.
  - Mit Korrektur nur, wenn der gebuchte Zug am Startbahnhof des korrigierten Abschnitts abfährt (`gleicherHalt`).
  - Die Seite blendet „Zurück zur gebuchten Verbindung“ danach aus.

- [ ] **Step 1: Tests (rot).**
  - `korrekturPlan` mit drei Fällen:
    - am Umstieg (vorher fertig, dann neu);
    - mitten in der Fahrt im falschen Zug (aktueller weg);
    - gewählte Fahrt gleich der aktuellen (bleibt).
  - Lage mit Korrekturabschnitt, dessen Start ≠ letzter `nach`: kein Umstieg, `inGefahr` nicht wegen dieses Wechsels, kein `verpasst`.
  - Dieselbe Abschnittsfolge ohne Markierung verhält sich wie vorher (bestehender Test oder neuer Vergleich).
  - `zurueckAnbieten`: drei Fälle.
- [ ] **Step 2:** Lauf → FAIL.
- [ ] **Step 3:** Implementieren, mit kleinstem Eingriff in `lage.js`, und den Eingriff im Bericht zeigen.
- [ ] **Step 4:** Suite grün, `alte-lage.test.js` unverändert.
- [ ] **Step 5:** Commit `Woanders: Plan ab der Korrektur`.

---

### Task 3: Server-Aktionen

**Files:**
- Modify: `app/app/aktionen.js`, `app/lib/woanders.js`, `app/lib/deutung.js`
- Test: `app/test/woanders.test.js`, `app/test/deutung.test.js`

**Interfaces:**
- Consumes: Tasks 1 und 2, `zugFinden`/`lageNachRunde`/`antwortFolge` aus `rueckfrage.js`, `verbindungen`, `zuglauf`, `abfahrten`, `messen`, `suchenZaehlen`.
- Produces in `woanders.js` (rein):
  - `weiterAb(verbindungen, tripId, erlaubt) -> verbindung | null`. Unter den Verbindungen, deren erster Abschnitt `tripId` hat, gilt die mit der frühesten Ankunft, die `erlaubt(v)` erfüllt. Sonst die früheste überhaupt. Keine passende Verbindung → `null`.
  - Die Ticketprüfung `erlaubt` stammt aus derselben Logik, mit der `berechne` Optionen als `erlaubt` markiert. Ist sie nicht exportiert, wird sie verhaltensgleich als reine Funktion herausgezogen. Das ist keine Regeländerung; im Bericht zeigen.
  - `ueberZuglauf(lauf, abHaltIndex, suchenJeHalt) -> {bisIndex, verbindung} | null`. Unter höchstens 3 Halten nach dem Einstieg gilt der, dessen Suche die früheste Ankunft am Ziel liefert. Ohne Ergebnis `{bisIndex: letzter Halt, verbindung: null}`.
- Produces in `deutung.js`, Texte:
  - `WOANDERS_KNOPF = 'Ich bin woanders'`
  - `woandersTexte`: Titel „Wo bist du?“, Abschnitte „Im Zug“ / „Am Bahnhof“, Feld „Zug“ mit Platzhalter „z. B. RE 4“, „Eingestiegen in“, „Übernehmen“
  - `woandersKeinZug(eingabe, halt, ziel)`: „RE 4 ist ab Stuttgart nicht in Richtung Friedrichshafen gefahren.“, gekürzt wie `ZUG_FEHLT_TEXT`
  - `woandersFehler`: „Die Fahrplanauskunft antwortet gerade nicht. Dein Plan bleibt, wie er ist.“
  - `woandersWahlZeile(k, halt)`: „RE 4 → Friedrichshafen · ab Stuttgart 21:34“
  - Verlaufstexte „Korrigiert: im RE 4 ab Stuttgart“ / „Korrigiert: am Bahnhof Ulm“
- Produces in `aktionen.js`:
  - `woandersZugAktion(id, formular)`, Felder `zug`, `halt` (Halt-Id) und `haltName`:
    1. `verlangt`, `reiseLaden`, Eingabe kürzen (`zugEingabe`).
    2. Erst `zugFinden` auf der aktuellen Lage mit diesem Halt.
    3. Sonst `abfahrten` am Halt ab `seitAm`, dann `kandidaten`, dann pro Kandidat `zuglauf`, dann `inRichtung`. Höchstens 2 Zugläufe; das Ziel-`ort` aus `reise.zielHalt.ort`, sonst einmal `haltSuchen(zielName)`.
    4. Bei 0 Kandidaten: redirect `…/woanders?zug=…&halt=…&kein=1`. Bei mehr als einem: redirect `…/woanders?zug=…&halt=…&wahl=1` (die Seite zeigt die Liste aus derselben Abfrage).
    5. Bei genau einem Kandidaten weiter mit `woandersFahrtAktion`-Logik.
  - `woandersFahrtAktion(id, haltId, tripId)`:
    1. Verbindungssuche ab Halt zur Abfahrt der Fahrt, dann `weiterAb`. Fehlt sie, dann `ueberZuglauf`.
    2. Neue Abschnitte bauen und `korrekturPlan`.
    3. Wie `option_uebernehmen` speichern, mit Weiterverfolgung, `suchen: {}` und Vermerk `'korrigiert'` ohne Roh-Eingabe.
    4. Offene Rückfrage beantworten: `nein`, oder `ja`, wenn es genau der gefragte Zug ist.
    5. `neuRechnen`, dann `lageNachRunde`, dann redirect `/reise/<id>`.
  - `woandersBahnhofAktion(id, haltId, optionIndex)`: Verbindung aus der Bahnhofssuche, Rest wie oben, ohne Zuglauf-Weg.
  - Für alle drei: Fehler der Quelle → redirect mit `?fehler=1`, der Plan bleibt.
- Die Suche „Am Bahnhof“ für die Liste läuft beim Rendern der Seite (wie in `anhaengen/page.js`), mit `messen` und `suchenZaehlen`. Gesperrte Verbindungen sind markiert.

- [ ] **Step 1: Tests (rot)** für `weiterAb` (erlaubte vor schnellerer gesperrter, keine erlaubte → schnellste, keine passende → null), `ueberZuglauf`, die Texte und die Antwort-Regel (ja nur beim gefragten Zug).
- [ ] **Step 2:** FAIL. **Step 3:** Implementieren. **Step 4:** Suite und Build grün.
- [ ] **Step 5:** Commit `Woanders: Aktionen`.

---

### Task 4: Knopf, Blatt und Seite

**Files:**
- Create: `app/app/reise/[id]/woanders/page.js`, `app/app/reise/[id]/@blatt/(.)woanders/page.js` (oder mit `layout.js` wie bei `(.)halt`)
- Modify: `app/app/reise/[id]/page.js`, `app/app/stil.css`; `HaltFeld` aus `anhaengen/haltfeld.js` wiederverwenden

**Interfaces:**
- Consumes: Tasks 1 bis 3.
- Die Reiseseite zeigt unten, solange die Reise beobachtet und nicht beendet ist, einen leisen Link `WOANDERS_KNOPF` auf `/reise/<id>/woanders`. Abgefangen öffnet er das Blatt (`Blatt` aus `app/app/blatt.js`), direkt aufgerufen die volle Seite. Beide rendern denselben Inhalt, eine gemeinsame Komponente wie `HaltInhalt`.
- Inhalt:
  - Abschnitt „Im Zug“: Feld `zug` und `HaltFeld` „Eingestiegen in“, vorbelegt mit `vorbelegterHalt`, Knopf „Übernehmen“.
  - Abschnitt „Am Bahnhof“: `HaltFeld`, vorbelegt. Nach Auswahl (`?bahnhof=<id>`) die nächsten Verbindungen zum Ziel, je mit „Die nehme ich“ (Form wie die Alternativen).
  - Mit `?wahl=1`: die Kandidatenliste mit `woandersWahlZeile`, je Zeile ein Knopf zu `woandersFahrtAktion`.
  - Mit `?kein=1` steht `woandersKeinZug`, mit `?fehler=1` `woandersFehler`.
- [ ] **Step 1:** Bauen.
- [ ] **Step 2: Browser bei 390 px** mit den Testdaten (Dispatch nennt das Setup). Prüfen: Knopf sichtbar, Blatt öffnet und lässt sich wegwischen, volle Seite per Direktaufruf, beide Abschnitte ohne Überlauf, die Zustände `wahl`, `kein` und `fehler` gerendert. Wo das Sandbox-Netz Transitous erreicht: einen echten „Am Bahnhof“-Durchlauf. Screenshots in den Scratchpad.
- [ ] **Step 3:** Suite und Build grün. Commit `Woanders: Knopf, Blatt und Seite`.

---

### Task 5: Rückfrage-Feld angleichen

**Files:**
- Modify: `app/lib/rueckfrage.js`, `app/app/aktionen.js` (`zugEintippenAktion`)
- Test: `app/test/rueckfrage.test.js`

**Interfaces:**
- Consumes: `kandidaten`/`FENSTER_*` aus Task 1, die Seite aus Task 4.
- `zugFinden` filtert zusätzlich mit dem Fenster `[seitAm(frageBahnhof), jetzt + 10 min]`.
  - Bleiben mehrere Treffer übrig, gibt die Funktion `{mehrere: [...]}` zurück statt einer gewählten Option.
  - `zugEintippenAktion` leitet dann auf `/reise/<id>/woanders?zug=…&halt=<Fragebahnhof>&wahl=1` weiter.
- Alle bestehenden `zugFinden`-Tests, die heute einen Treffer erwarten, treffen weiterhin. Ausnahme ist der Fall „zwei RE 4 im Takt“: Der erwartet jetzt `mehrere`, wenn beide im Fenster liegen.
- [ ] **Step 1:** Tests anpassen bzw. ergänzen (rot). **Step 2:** FAIL. **Step 3:** Implementieren. **Step 4:** Suite und Build grün.
- [ ] **Step 5:** Commit `Rückfrage: gleiche Regel wie „Ich bin woanders“`.
