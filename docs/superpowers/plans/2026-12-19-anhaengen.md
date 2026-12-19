# Züge anhängen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vor den Start oder hinter das Ziel einer Reise Züge aus einer kleinen Verbindungssuche anhängen (und wieder entfernen), mit Einstellung „Deutschland-Ticket“ und korrekter Zugbindungs-Rechnung für getrennte Fahrscheine.

**Architecture:** Reine Rechenteile in `lib/anhaengen.js` und `lib/lage.js` mit node:test. Suche und Bahnhofsvorschläge in `lib/quellen.js`, Vorschläge über `/api/halte`. Eine Server-Seite `app/reise/[id]/anhaengen` mit GET-Suche und Server-Aktion zum Anhängen. Nur das Bahnhofsfeld ist eine Client-Komponente.

**Tech Stack:** Next.js 16 (App Router, Server Actions), Postgres (Neon, lokal PGlite), Transitous (MOTIS v5), node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-anhaengen-design.md`

## Global Constraints
- Alle neuen Regeln richten sich nach `angehaengt: true`, nie nach `aufTicket`. Reisen ohne angehängte Züge rechnen exakt wie bisher (alle bestehenden Tests in `test/lage.test.js` bleiben unverändert grün).
- Angehängte Züge: `aufTicket: false`, `angehaengt: true`, immer. Auch nach der Ticketzuordnung.
- „Davor“ nur, solange der erste Zug noch nicht abgefahren ist (`jetzt < planAb` des ersten Abschnitts). „Danach“ immer, außer bei Status `beendet`.
- Entfernen je Ende: das ganze angehängte Stück dieses Endes, nur wenn dessen erster Zug noch nicht abgefahren ist. Ticketzüge nie.
- „Nur Nahverkehr“ = transitModes `REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN`; sonst die bisherigen Modi. Keine Busse.
- Suche: 6 Verbindungen, gezählt über `suchenZaehlen(1)`. Ausfall und FlixTrain (`istFlix`) ausblenden.
- Einstellung: `einstellungen`-Name `dticket:<person kleingeschrieben>`, Wert `1`; aus = Eintrag löschen.
- Hinweistext exakt: „Der Anschluss an {Zug} ist nicht durch das Ticket geschützt: getrennte Fahrscheine.“
- Etiketten: „angehängt“; auf der Ticketseite „angehängt, eigener Fahrschein“; zusätzlich „Deutschlandticket“, wenn die Person die Einstellung hat.
- Texte auf Deutsch, Stil der App (kurze Sätze, keine Ausrufezeichen).

## Review Focus
- Manipuliertes oder veraltetes Formular (Verbindung passt nicht an Start/Ziel oder Zeit liegt falsch) → Aktion lehnt ab, Reise bleibt unverändert. Test in Task 1 (`pruefeVerbindung`).
- Anhängen „danach“ an eine Reise, deren Ticket schon vor dem Ziel endet (`ticket.ziel` gesetzt) → `ticket.ziel` bleibt das alte, nicht das neue Zwischenziel. Test in Task 1.
- Zweimal hintereinander „danach“ anhängen und einmal entfernen → beide angehängten Stücke am Ende gehen weg, Ticketziel kehrt auf `null` zurück, wenn es vorher `null` war. Test in Task 1.
- Vorn angehängter Zug fällt aus (statt nur Verspätung) → Zugbindung bleibt „gilt“, Hinweis erscheint. Test in Task 2.
- Transitous antwortet nicht oder findet nichts → Seite zeigt einen Satz statt eines Fehlers, Reise unverändert. Prüfung in Task 5 (Playwright mit unbekanntem Bahnhofsnamen).

---

### Task 1: Reine Funktionen zum Anhängen und Entfernen

**Files:**
- Create: `app/lib/anhaengen.js`
- Modify: `app/lib/anlegen.js` (`ticketZuordnen`)
- Test: `app/test/anhaengen.test.js`

**Interfaces:**
- Produces:
  - `ausSuche(leg): Abschnitt`: wandelt einen Abschnitt aus `verbindungen()` (`{zug, tripId, fern, von, vonId, nach, nachId, planAb, planAn}`) in das gespeicherte Format `{zug, zugLang: zug, fern, tripId, richtung: null, von: {id, name}, nach: {id, name}, planAb, planAn, gleisAb: null, gleisAn: null, aufTicket: false, angehaengt: true}`.
  - `pruefeVerbindung(reise, seite: 'davor'|'danach', abschnitte): string|null`: Fehlertext oder null. Regeln: mindestens ein Abschnitt, jeder mit `tripId` und gültigen Zeiten. Bei „danach“ muss `gleicherHalt(abschnitte[0].von, reise.zielHalt)` gelten und `abschnitte[0].planAb >= letzter Plan-Abschnitt.planAn`. Bei „davor“ muss `gleicherHalt(abschnitte.at(-1).nach, reise.startHalt)` gelten und `abschnitte.at(-1).planAn <= erster Plan-Abschnitt.planAb`.
  - `anhaengen(reise, seite, abschnitte): {daten, spalten: {start, ziel, abfahrt, ankunft}}`: `abschnitte` sind schon im gespeicherten Format. `daten` hat die Form von `datenVon(reise)` aus `lib/runde.js`.
  - `entfernen(reise, seite): {daten, spalten} | null`: null, wenn an diesem Ende nichts angehängt ist.
  - `ticketGrenzen(abschnitte, ticket): {start, ziel, planAn}`: `start` = `von` des ersten nicht angehängten Zugs oder null, wenn das der erste Zug ist; `ziel` = `nach` des letzten `aufTicket`-Zugs, ersatzweise des letzten nicht angehängten Zugs, oder null, wenn das der letzte Zug ist; `planAn` = dessen `planAn`.
  - `ticketZuordnen(reise, aufTicket, art)` setzt `aufTicket: false` für angehängte Züge und nutzt `ticketGrenzen`.

- [ ] **Step 1: Failing tests in `app/test/anhaengen.test.js`** (Fahrplan-Helfer wie in `test/lage.test.js`; Reise A→C mit ICE 1, Ticket ohne Ziel):
  - `danach: neues Ziel, Ticketziel = altes Ziel`: anhängen RE 7 C→F (ab 130, an 170) → `daten.zielHalt` = F, `daten.ticket.ziel` = C, `daten.ticket.planAn` = an 120, `spalten.ziel` = 'Bahnhof F', `spalten.ankunft` = z(170), letzter Abschnitt `angehaengt === true` und `aufTicket === false`, `planUrsprung` endet mit RE 7.
  - `davor: neuer Start, Ticketstart = alter Start`: anhängen S 3 Z→A (ab -40, an -10) → `daten.startHalt` = Z, `daten.ticket.start` = A, `spalten.abfahrt` = z(-40).
  - `danach bei vorhandenem Ticketziel behält es`: Reise mit `ticket.ziel = H('C')` (Abschnitte A→C ICE, C→E RE) → anhängen E→F → `ticket.ziel` bleibt C.
  - `zweimal danach, einmal entfernen`: zwei Mal anhängen, `entfernen(.., 'danach')` → Abschnitte wieder nur ICE 1, `ticket.ziel === null`, `spalten.ziel` = 'Bahnhof C'.
  - `entfernen ohne Angehängtes` → null.
  - `pruefeVerbindung`: falscher Start bei „danach“ → Text; Abfahrt vor Ankunft bei „danach“ → Text; leere Liste → Text; passende → null.
  - `ticketZuordnen lässt angehängte Züge vom Ticket`: Haken auf Index des angehängten Zugs → dort `aufTicket === false`, `angehaengt === true`, `ticket.start` gesetzt.
- [ ] **Step 2: Run** `cd app && node --test test/anhaengen.test.js`. Expected: FAIL (Modul fehlt).
- [ ] **Step 3: Implement** in `app/lib/anhaengen.js`, dazu `ticketZuordnen` in `app/lib/anlegen.js` auf `ticketGrenzen` umstellen. `startHalt`/`zielHalt` übernehmen `von`/`nach` des neuen ersten bzw. letzten Abschnitts. `planUrsprung` bekommt die Züge an derselben Seite dazu bzw. verliert sie beim Entfernen (Abgleich über `angehaengt` an diesem Ende).
- [ ] **Step 4: Run** `cd app && node --test "test/*.test.js"`. Expected: alles grün.
- [ ] **Step 5: Commit** `git add app/lib/anhaengen.js app/lib/anlegen.js app/test/anhaengen.test.js && git commit -m "Anhängen und Entfernen als reine Funktionen"`.

### Task 2: Zugbindung bei getrennten Fahrscheinen

**Files:**
- Modify: `app/lib/lage.js`
- Test: `app/test/lage.test.js` (neue Tests anhängen, alte unverändert)

**Interfaces:**
- Consumes: `ticket.start` und `angehaengt` aus Task 1.
- Produces: Jeder Eintrag von `lage.plan` trägt `angehaengt: boolean`. `erlaubnis(opt, {ticket, ticketstand, zielHalt, hinterTicketziel, vorTicketstart})`.

- [ ] **Step 1: Failing tests** (Reise: S 3 Z→A angehängt, ab 0, an 20; ICE 1 A→C, ab 25, an 120; Ticket `{art: 'sparpreis', start: H('A'), ziel: null}`):
  - `verpasster Anschluss vom angehängten Zug: Zugbindung gilt`: S 3 +10 (an 30, ICE ab 27, jetzt nach 27) → `lage.verpasst` gesetzt, `lage.ticket.zustand === 'gilt'`, `lage.hinweise` enthält „Der Anschluss an ICE 1 ist nicht durch das Ticket geschützt: getrennte Fahrscheine.“
  - `eigene Rechnung zählt die Verspätung des Zubringers nicht`: wie oben, Weiterfahrt-Alternative ab A kommt +40 am Ziel an → `ticket.eigeneVersp` ist die Verspätung des ICE 1 selbst (0), nicht 40; `ticket.zustand === 'gilt'`.
  - `angehängter Zug fällt aus: Zugbindung gilt`: Lauf von S 3 mit `ausfall: true`, `jetzt` vor Abfahrt → `ticket.zustand === 'gilt'`, Hinweis vorhanden.
  - `Fernzug vor dem Ticketstart nicht erlaubt`: `jetzt` während S 3, Suche ab Z mit `ICE 8` Z→C → Alternative `erlaubt === false`, `vermerk === 'Fernzug auf dem Abschnitt ohne Ticket'`; eine Option nur mit `RE 5` Z→A bleibt `erlaubt === true` (Regionalzug vor dem Start ist ok).
  - `Bruch zwischen zwei Ticketzügen hebt weiter auf` (Kontrolle): Reise ohne Angehängtes, bestehender Test „Ticket bis zum Ziel“ deckt das schon; nichts Neues nötig, aber die Datei läuft komplett grün.
- [ ] **Step 2: Run** `cd app && node --test test/lage.test.js`. Expected: neue Tests FAIL.
- [ ] **Step 3: Implement** in `berechne`: `iTicketStart = plan.findIndex((p) => !p.angehaengt)`; `vorTicketstart = Boolean(ticket.start) && iAktuell < iTicketStart`. Ein Bruch ist ungeschützt, wenn er der Umstieg `iTicketStart - 1 → iTicketStart` ist (`iBruch === iTicketStart - 1` und `plan[iBruch].angehaengt`) oder `planAusfall` bei `aktuell.angehaengt && iAktuell < iTicketStart`. Ungeschützt heißt: `bruchVorTicketziel = false`; `eigeneVersp` = `minuten(ticketZug.an, ticketZug.planAn)` des letzten nicht angehängten Zugs; Hinweis mit `plan[iTicketStart].zug` in `hinweise`. In `erlaubnis`: läuft man vor dem Ticketstart, gilt `aufTicketstrecke = false`, bis ein Abschnitt in `ticket.start` beginnt (`gleicherHalt(a.von, ticket.start)`).
- [ ] **Step 4: Run** `cd app && node --test "test/*.test.js"`. Expected: alles grün.
- [ ] **Step 5: Commit** `git commit -am "Zugbindung: Zubringer mit eigenem Fahrschein heben sie nicht auf"`.

### Task 3: Suche, Bahnhofsvorschläge, Einstellung, Speichern

**Files:**
- Modify: `app/lib/quellen.js`, `app/lib/speicher.js`
- Create: `app/app/api/halte/route.js`
- Test: `app/test/quellen.test.js` (neu), `app/test/speicher.test.js`

**Interfaces:**
- Produces:
  - `planParameter(von, nach, zeit, anzahl, {ankunft = false, nurNah = false} = {}): object`: die Query-Parameter für `v5/plan`. Bei `ankunft` setzt sie `arriveBy: 'true'`.
  - `verbindungen(von, nach, zeit, anzahl, signal, optionen = {})`: nutzt `planParameter`. Bestehende Aufrufer bleiben unverändert.
  - `halteSuchen(text, signal): Promise<[{id, name, ort}]>`: bis zu 6 Treffer, Bahnhöfe mit RAIL/SUBURBAN zuerst.
  - `GET /api/halte?q=…` → 401 ohne Person, `[]` bei weniger als 2 Zeichen, sonst die Liste. Fehler der Quelle → `[]` mit Status 200.
  - `reiseAendern(id, {status, daten, zustand, spalten})`: `spalten = {start, ziel, abfahrt, ankunft}` setzt `start_name, ziel_name, abfahrt, ankunft`.
  - `hatDeutschlandticket(person): Promise<boolean>`, `deutschlandticketSetzen(person, an: boolean)`.
- [ ] **Step 1: Failing tests:**
  - `planParameter`: Standard enthält die bisherigen 6 Modi und kein `arriveBy`. Mit `{nurNah: true}` gilt `transitModes === 'REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN'`. Mit `{ankunft: true}` gilt `arriveBy === 'true'`.
  - speicher: `deutschlandticketSetzen('Charlotte', true)` → `hatDeutschlandticket('charlotte') === true`, für 'thomas' false; nach `deutschlandticketSetzen('charlotte', false)` → false. `reiseAendern` mit `spalten` → `reiseLaden` liefert neues `ziel` und neue `ankunft`.
- [ ] **Step 2: Run** `cd app && node --test test/quellen.test.js test/speicher.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** wie in den Interfaces. Die Route prüft die Person nach dem Muster von `app/api/stand/route.js` (`person()`) und nutzt `messen()`.
- [ ] **Step 4: Run** `cd app && node --test "test/*.test.js"`. Expected: alles grün.
- [ ] **Step 5: Commit** `git add -A app/lib app/app/api/halte app/test && git commit -m "Suche nach Ankunft und nur Nahverkehr, Bahnhofsvorschläge, Deutschland-Ticket-Einstellung"`.

### Task 4: Seiten, Aktionen und Einstiege

**Files:**
- Create: `app/app/reise/[id]/anhaengen/page.js`, `app/app/reise/[id]/anhaengen/haltfeld.js` (Client)
- Modify: `app/app/aktionen.js`, `app/app/reise/[id]/page.js`, `app/app/reise/[id]/ticket/page.js`, `app/app/zugang/page.js`, `app/app/stil.css`

**Interfaces:**
- Consumes: Task 1 (`ausSuche`, `pruefeVerbindung`, `anhaengen`, `entfernen`), Task 3 (`verbindungen`, `reiseAendern` mit `spalten`, `hatDeutschlandticket`, `deutschlandticketSetzen`), `datenVon` und `runde` aus `lib/runde.js`.
- Produces:
  - `anhaengenAktion(id, seite, formular)`: Formularfeld `verbindung` ist das JSON der gewählten Verbindung (Liste von Abschnitten aus der Suche).
  - `entfernenAktion(id, seite)`.
  - `deutschlandticketAktion(an)`.
- [ ] **Step 1: Aktionen** in `app/app/aktionen.js`. Beide verlangen die Person, laden die Reise und prüfen die Sperren aus den Global Constraints. `anhaengenAktion` parst das JSON (bei Parse-Fehler oder `pruefeVerbindung`-Text: `redirect(…/anhaengen?seite=…&fehler=…)`), wendet `ausSuche` und `anhaengen` an und speichert `daten` und `spalten`. Ist der Status `bereit`, setzt sie `zustand.suchen = {}` und rechnet wie `nehmenAktion` eine Runde (`.catch(() => null)`). Sie schreibt `vermerken(id, 'angehaengt', {seite, zuege})` bzw. `'entfernt'`. Danach `redirect`: Status `entwurf` → `/reise/{id}/ticket`, sonst `/reise/{id}`. `deutschlandticketAktion` setzt den Wert und ruft `revalidatePath('/zugang')`.
- [ ] **Step 2: Seite `anhaengen`**: `searchParams`: `seite`, `halt`, `name`, `ort`, `s`, `nah`, `fehler`. Ist `s` gesetzt, gilt `nah = params.nah === '1'`, sonst `hatDeutschlandticket(person)`.
  - Titel „Davor anhängen“ bzw. „Danach anhängen“; der Zurück-Link führt zur Reise bzw. Ticketseite.
  - Unter dem Titel: „Ab {Ziel}, frühestens {Uhr}“ bzw. „Bis {Start}, spätestens {Uhr}“.
  - GET-Formular: `HaltFeld`, Checkbox „Nur Nahverkehr (Deutschlandticket)“, verstecktes `s=1`, Knopf „Suchen“.
  - Mit `halt` sucht die Seite: „danach“ von `zielHalt.id` nach `halt`, ab `reise.ankunft`; „davor“ von `halt` nach `startHalt.id`, `{ankunft: true}` zu `reise.abfahrt`. Danach `suchenZaehlen(1)`.
  - Ergebnisse als Karten mit Abfahrt, Ankunft, Zügen, Umstiegen und der Umstiegszeit zum Plan, jede mit einem Formular (verstecktes `verbindung`) und dem Knopf „Anhängen“.
  - Wenn nichts gefunden wurde oder die Quelle nicht antwortet: „Keine passende Verbindung gefunden.“ bzw. „Die Fahrplanauskunft antwortet gerade nicht.“
  - Ist die Sperre aus den Global Constraints aktiv, steht ein Satz statt des Formulars.
- [ ] **Step 3: `HaltFeld`** (Client): Eingabefeld mit Wert `name`. Ab 2 Zeichen fragt es nach 250 ms Pause `/api/halte` ab und zeigt die Treffer als Knöpfe. Ein Tipp füllt die versteckten Felder `halt`, `name` und `ort`. Ändert man danach den Text, werden die versteckten Felder geleert. Alles ist per Tastatur bedienbar.
- [ ] **Step 4: Einstiege und Etiketten.**
  - Reiseseite, beide Zweige (mit und ohne Lage): Unter dem Plan stehen die Links „＋ Davor anhängen“ (nur wenn erlaubt) und „＋ Danach anhängen“ sowie Knöpfe „Angehängtes vorn entfernen“ / „… hinten entfernen“, wenn erlaubt.
  - In `Zug` und in der Planliste ohne Lage tragen angehängte Züge die Plakette „angehängt“, dazu „Deutschlandticket“, wenn die Person die Einstellung hat.
  - Ticketseite: die gleichen Einstiege. Angehängte Züge stehen ohne Checkbox, mit „angehängt, eigener Fahrschein“.
  - Einstellungen: eine Karte „Deutschland-Ticket“ mit der Schalterzeile (vorhandene Stile `button.schalter-zeile`/`.schalter`, `role="switch"`, `aria-checked`) und dem Satz „Ist er an, sucht die App beim Anhängen zuerst nur Nahverkehr.“
- [ ] **Step 5: Run** `cd app && node --test "test/*.test.js" && npx next build`. Expected: Tests grün, „Compiled successfully“.
- [ ] **Step 6: Commit** `git add -A app && git commit -m "Seite zum Anhängen, Einstiege, Deutschland-Ticket-Schalter"`.

### Task 5: Im Browser prüfen

**Files:** keine (Skript im Scratchpad)

- [ ] **Step 1:** `next start` mit `PGLITE=<scratchpad>/db ZUGANGSCODES=probe:lokalertestcode12345` und dem Cookie `zugang=lokalertestcode12345`. Eine Reise per Text anlegen (Datum in der Zukunft, Fernzug Hamburg Hbf → Stuttgart Hbf), auf der Ticketseite „＋ Danach anhängen“, „Tübingen“ tippen, einen Vorschlag wählen, suchen und eine Verbindung anhängen.
  - Expected: Die Ticketseite zeigt den angehängten Zug gesperrt. Nach „Speichern und beobachten“ zeigt die Reiseseite „Hamburg Hbf → Tübingen Hbf“.
- [ ] **Step 2:** „＋ Davor anhängen“ mit „Lüneburg“ und anhängen.
  - Expected: Der Start ist Lüneburg. Danach beide Enden entfernen: Die Reise ist wieder Hamburg → Stuttgart.
- [ ] **Step 3:** Einstellungen → Deutschland-Ticket an → Anhängen-Seite.
  - Expected: „Nur Nahverkehr“ ist vorausgewählt.
- [ ] **Step 4:** Unbekannter Bahnhofsname, z. B. „Xyzqw“.
  - Expected: keine Vorschläge, kein Fehler. Eine Suche mit manipuliertem `halt`-Parameter zeigt „Keine passende Verbindung gefunden.“
- [ ] **Step 5:** Screenshots (deviceScaleFactor 2, iPhone-Größe) von der Anhängen-Seite mit Ergebnissen und von der Ticketseite an den Nutzer schicken.
