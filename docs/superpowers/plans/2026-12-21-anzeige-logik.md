# Rechnung und Deutung Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anschlüsse in vier Stufen statt „geplatzt“, eine Ankunftskarte, die nichts als gewählt ausgibt, eine einheitliche Zugbindungsregel, Alternativen nur wenn sinnvoll, eine Empfehlungszeile (auch als Push), eine Rückfrage nach unsicheren Umstiegen und eine Entschädigung, wenn das Ticketziel nicht mehr auf dem Weg liegt.

**Architecture:** `lib/lage.js` (`berechne`) ändert nur Rechenregeln und liefert zusätzliche Felder. Ein neues reines Modul `lib/deutung.js` leitet daraus alle Texte ab (Kopfwort, Ankunftskarte, Zugbindungszeilen, Empfehlung); Reiseseite und `lib/melden.js` lesen nur dieses Modul. Ein neues reines Modul `lib/rueckfrage.js` verwaltet die Rückfrage. Gespeicherte Lagen werden beim Anzeigen gedeutet, alte Lagen ohne neue Felder müssen funktionieren.

**Tech Stack:** Next.js 16 (App Router, Server Actions), Postgres (Neon, lokal PGlite), node:test.

**Spec:** `docs/superpowers/specs/2026-12-21-anzeige-logik-design.md`

## Global Constraints

- Vor dem ersten Test einmal `cd app && npm ci` (ohne `node_modules` scheitern `anhaengen`, `claude`, `speicher`, `admin`).
- Alle Tests: `cd app && node --test "test/*.test.js"`. Speichertests: `PGLITE=speicher node --test test/speicher.test.js`.
- Stufen und Schwellen: `sicher` ab 10, `knapp` 4–9, `gefaehrdet` 0–3, `nicht_erreichbar` unter 0 oder Ausfall/verpasst/Halt fehlt. Keine anderen Werte.
- Stufentexte exakt: „Anschluss sicher“, „Anschluss knapp“, „Anschluss gefährdet“, „Anschluss voraussichtlich nicht erreichbar“; Zusatz „(eigene Rechnung)“, wenn nicht beide Zeiten des Umstiegs `quelle === 'db'` haben; Trend-Zusatz „gerechnet mit wachsender Verspätung“.
- Das Wort „geplatzt“ erscheint in keinem sichtbaren Text mehr (Seite, Push, Rückblick, Kurve). Das interne Feld `lage.ankunft.geplatzt` bleibt als Name.
- Zugbindungszustände nur noch `gilt`, `pruefen`, `aufgehoben`, `flex`. Gespeichertes `eigene` wird wie `pruefen` angezeigt.
- Alle „+N“ sind Versatz gegen `reise.ankunft` (Plan-Ankunft), die „Die nehme ich“ nicht ändert.
- Texte auf Deutsch, kurze Sätze, keine Ausrufezeichen. Wörtliche Texte aus der Spec unverändert übernehmen.
- Keine Schema-Änderung; neue Zustände liegen in `reise.zustand` (`fragen`, `antworten`).
- Bestehende Tests, deren Erwartung den geänderten Regeln widerspricht, werden in der Task angepasst, die die Regel ändert; die Task nennt sie. Alle anderen bleiben unverändert grün.

## Review Focus

- Eine gespeicherte Lage von vor dem Umbau (ohne `stufe`, mit Ticketzustand `eigene`, ohne `weitere`, ohne `ankunft.weiter`) wird auf Reiseseite und im Rückblick ohne Fehler angezeigt. Test in Task 6, Fallback in Task 5.
- Puffer genau 10, 4, 3, 0 und −1 → sicher, knapp, gefaehrdet, gefaehrdet, nicht_erreichbar. Test in Task 1.
- Vorn angehängter Zubringer (getrennte Fahrscheine), Anschluss an den ersten Ticketzug nicht erreichbar → keine Freigabe „nach verpasstem Anschluss“, Zugbindung gilt. Test in Task 2.
- Antwort „Ja“ auf die Rückfrage, obwohl die Daten den Anschluss als verpasst führen → Plan läuft weiter, Zugbindung nicht aufgehoben. Test in Task 10.
- Direktfahrt ohne Umstieg, +14 → kein Kopfwort, Empfehlung „Bis {Ziel} sitzen bleiben.“, keine Alternativen außer ≥ 5 min früheren. Tests in Task 6 und Task 8.

---

## Paket 1: Rechenregeln und Wörter

### Task 1: Stufen und Umstieg

**Files:** Modify `app/lib/lage.js`; Test `app/test/lage.test.js`

**Interfaces:**
- Produces:
  - `stufe(puffer: number|null): 'sicher'|'knapp'|'gefaehrdet'|'nicht_erreichbar'|'unbekannt'`
  - `farbe(stufe): 'sicher'|'knapp'|'unwahrscheinlich'|'unbekannt'` (CSS-Klasse; gefaehrdet und nicht_erreichbar → `unwahrscheinlich`)
  - `ampel(puffer)` bleibt als `farbe(stufe(puffer))`.
  - `umstiegLage` liefert zusätzlich `stufe` (mit Trend), `stufeOhneTrend`, `trend: boolean` (Trend hat die Stufe gesenkt), `lautBahn: boolean` (`dieser.quelleAn === 'db' && naechster.quelleAb === 'db'`); `ampel = farbe(stufe)`.

- [ ] **Step 1: Failing tests**
  - `stufe an den Grenzen`: `[12, 10, 9, 4, 3, 0, -1, null].map(stufe)` → `['sicher','sicher','knapp','knapp','gefaehrdet','gefaehrdet','nicht_erreichbar','unbekannt']`; `farbe('gefaehrdet') === 'unwahrscheinlich'`.
  - Bestehenden Test `wachsende Verspätung zählt vom Puffer ab` ergänzen: `umstieg.stufe === 'gefaehrdet'`, `umstieg.stufeOhneTrend === 'knapp'`, `umstieg.trend === true`.
  - `Trend macht höchstens gefährdet`: `laeufe(12)` (Puffer 3) mit `verlauf = [{zeit: z(15), lage: {zugVersp: 6, abweichungMin: 0}}]`: `stufe === 'gefaehrdet'`, `stufeOhneTrend === 'gefaehrdet'`, `trend === false`.
  - `Puffer −1 ist nicht erreichbar`: `laeufe(16)`: `plan[0].umstieg.stufe === 'nicht_erreichbar'`.
  - `lautBahn nur mit beiden Enden von der Bahn`: in `reiseDrei` mit `laeufeDrei()` ist `plan[1].umstieg.lautBahn === false` (RB 8 ab C hat keine Bahnzeit); mit `quelle: 'bahn'` auf beiden Halten wahr (Fixture inline erweitern).
- [ ] **Step 2:** `node --test test/lage.test.js` → die neuen Tests scheitern.
- [ ] **Step 3: Implementieren.** Basisstufe: `nicht_erreichbar`, wenn `verpasst || faellt || dieser.haltFehlt`, sonst `stufe(puffer)`. Trend nur, wenn `dieser.status !== 'fertig'`, `wachstum > 0` und Basis nicht `nicht_erreichbar`: `stufe(puffer - wachstum)`, dabei `nicht_erreichbar` auf `gefaehrdet` gekappt, die schlechtere von beiden.
- [ ] **Step 4:** Alle Tests grün (außer denen, die Task 2 anpasst: noch keine erwartet, da `iBruch` weiter über `ampel` läuft).
- [ ] **Step 5: Commit** „Stufen für Anschlüsse: sicher, knapp, gefährdet, nicht erreichbar“.

### Task 2: Bruch, Plan B und frühestens

**Files:** Modify `app/lib/lage.js`; Test `app/test/lage.test.js`

**Interfaces:**
- Consumes: `umstiegLage(...).stufeOhneTrend` aus Task 1.
- Produces in `berechne(...).ankunft`:
  - `weiter: Weiterfahrt|null` (nur wenn `geplatzt`), `planB: Weiterfahrt|null` (nur wenn nicht `geplatzt` und ein kommender Umstieg `stufeOhneTrend === 'gefaehrdet'`).
  - `Weiterfahrt = {optionId, bahnhof: {id, name}, zuege: string[], erster: {zug, ab, planAb}, ankunft, abweichungMin, stufe, nachVerpassenFrei: boolean}`
  - `fallsFrei` zusätzlich mit `ab` (Abfahrt des ersten Zugs).
  - `erwartet` bei `geplatzt` = `weiter?.ankunft ?? null`. `weiterAmpel` bleibt.
- Produces in `berechne(...)`: `inGefahr: boolean` = `geplatzt || planB != null`.

- [ ] **Step 1: Tests anpassen und neu**
  - `Verspätung 14` umbenennen in `Verspätung 14: Anschluss gefährdet, Plan bleibt, Plan B mit RE 4`: Puffer 1 → `umstieg.stufe === 'gefaehrdet'`, `ankunft.geplatzt === false`, `ankunft.erwartet === z(180)`, `ankunft.planB.zuege` `['RE 4']`, `planB.ankunft === z(210)`, `planB.abweichungMin === 30`, `ticket.zustand === 'gilt'`.
  - `Verspätung 16: nicht erreichbar, frühestens mit RE 4`: `laeufe(16)` → `geplatzt === true`, `erwartet === z(210)`, `ankunft.weiter.erster.zug === 'RE 4'`, `ankunft.planB === null`.
  - `Trend allein lässt den Plan nicht reißen`: Fixture aus Task 1 (Puffer 9, Zuwachs 6) → `ankunft.geplatzt === false`, `planB === null` (nur der Trend macht ihn gefährdet).
  - `Nach verpasstem geschützten Anschluss frei` (Q22): `reise(false)`, `laeufe(16)`, Suche ab C zusätzlich `leg('IC 7', 't7', true, 'C', 150, 'E', 170)`: `weiter.zuege` `['IC 7']`, `weiter.nachVerpassenFrei === true`, `erwartet === z(170)`; in `alternativen` ist IC 7 `erlaubt === false` mit `vermerk === 'frei, sobald der Anschluss verpasst ist'`.
  - `Getrennte Fahrscheine: keine Freigabe nach verpasstem Anschluss`: angehängte Reise wie im Test `verpasster Anschluss vom angehängten Zug` (Zeile ~139), Anschluss an den ersten Ticketzug mit Puffer < 0 und ein Fernzug ab dem Bruchbahnhof → `weiter.nachVerpassenFrei === false`, Fernzug nicht in `weiter`, `ticket.zustand === 'gilt'`.
  - Anpassen: `Plan geplatzt: Karte rot…` umbenennen in `Anschluss fällt aus: Plan reißt, frühestens die schnellste erlaubte`; Erwartungen bleiben. `Anschluss laut Bahn nicht erreichbar…`: wegen Q22 jetzt `erwartet === z(259)`, `abweichungMin === 8`, `fallsFrei === null`, `weiter.zuege` `['IC 60']`, `weiter.nachVerpassenFrei === true`; IC 60 in `alternativen` `erlaubt === false`, `vermerk === 'frei, sobald der Anschluss verpasst ist'`; `hinweis === 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar, schnellste Alternative: IC 60'`. `noch keine Weiterfahrt`: `hinweis === 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar, noch keine Weiterfahrt gefunden'`. `nach Bestätigung mit dem Schalter` bleibt.
- [ ] **Step 2:** Tests laufen lassen, neue/angepasste scheitern.
- [ ] **Step 3: Implementieren.**
  - `planLage`: Suchort `k` auch bei `umstiegLage(p, next, jetzt, 0).stufe === 'gefaehrdet'` (heute nur `unwahrscheinlich`).
  - `berechne`: `iBruch` aus `stufeOhneTrend === 'nicht_erreichbar'` bzw. `i > iAktuell && haltFehlt`. `iGefahr`: erster kommender Umstieg vor `iBruch` mit `stufeOhneTrend === 'gefaehrdet'`. Kandidaten für Bahnhof von `iBruch` bzw. `iGefahr` wie heute (`ersterPufferMin >= KNAPP_AB_MIN`, nicht `istPlan`).
  - Erlaubnis für `weiter`/`planB`: ist der Umstieg geschützt (nicht `ungeschuetzt` für diesen Index, vor dem Ticketziel) und noch nicht `verpasst`, mit `ticketstand: 'aufgehoben'` prüfen; dann `nachVerpassenFrei = true`, wenn der gewählte Kandidat nur so erlaubt ist. `fallsFrei` = schnellster Kandidat, der auch so nicht erlaubt ist.
  - In `erlaubnis`: Vermerk `'frei, sobald der Anschluss verpasst ist'` für Optionen am geschützten Bruch-/Gefahrbahnhof, die nur nach Verpassen erlaubt wären.
  - `grund`-Texte: „… nicht erreichbar“ → „… voraussichtlich nicht erreichbar“.
- [ ] **Step 4:** Alle Tests grün.
- [ ] **Step 5: Commit** „Plan reißt erst bei nicht erreichbar; Plan B bei gefährdet; frei nach verpasstem Anschluss“.

### Task 3: Zugbindung ohne „eigene Rechnung“

**Files:** Modify `app/lib/lage.js`, `app/lib/melden.js`, `app/lib/kurve.js`, `app/app/reise/[id]/rueckblick/page.js`; Test `app/test/lage.test.js`, `app/test/melden.test.js`, ggf. `app/test/kurve.test.js`

**Interfaces:**
- Produces: `ticket.zustand ∈ {'gilt','pruefen','aufgehoben','flex'}`; `ticket.grund` mit den Texten unten. Konstante `PRUEFEN_TEXT = 'Zugbindung womöglich aufgehoben: im DB Navigator nachsehen und unten bestätigen, wenn sie dort aufgehoben ist.'`

- [ ] **Step 1: Tests**
  - `Ticket bis zum Ziel: geplatzter Anschluss zählt…` ersetzen durch `Ticket bis zum Ziel, Anschluss nicht erreichbar (eigene Rechnung): prüfen, Fernzüge gesperrt`: `reise(false)`, `laeufe(16)` → `ticket.zustand === 'pruefen'`, `ticket.grund === 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar (eigene Rechnung). ' + PRUEFEN_TEXT`, ICE 9 `erlaubt === false`, `vermerk === 'erst wenn die Zugbindung aufgehoben ist'`.
  - `Deine Ankunft ab +20, Bahn weniger: prüfen`: `reise(false)`, `laeufe(0, 25)` → `ticket.eigeneVersp === 25`, `zustand === 'pruefen'`, `grund === 'Deine Ankunft laut App: +25 Minuten. ' + PRUEFEN_TEXT`.
  - `Bruch nur laut Transitous…`: `zustand === 'pruefen'` statt `eigene`.
  - `Anschluss laut Bahn nicht erreichbar…`: `grund === 'Anschluss in Bahnhof C voraussichtlich nicht erreichbar. ' + PRUEFEN_TEXT`.
  - `melden.test.js`: den Teil mit `zustand: 'eigene'` aus `Zugbindung: kurz davor, eigene Rechnung, aufgehoben…` entfernen; Testname ohne „eigene Rechnung“.
  - Grep in `test/kurve.test.js` nach `eigene`; falls vorhanden: `eigene` erzeugt kein Ereignis „Zugbindung aufgehoben“ mehr.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.** In `berechne` jede Zuweisung `ticketstand = 'eigene'` → `'pruefen'` mit obigen Gründen (Herkunftszusatz aus `umstiege[iBruch].lautBahn`); `erlaubnis` ohne Zweig `eigene` und ohne Vermerk „nur laut eigener Rechnung erlaubt“; `sicherErlaubt` nutzt `ticketstand` direkt. `melden.js`: Zeile `t.zustand === 'eigene'` löschen. `kurve.js` `EREIGNIS.ticket`: nur `aufgehoben` → „Zugbindung aufgehoben“. Rückblick `TICKET`: `pruefen: 'womöglich aufgehoben, zu prüfen'`, `eigene: 'womöglich aufgehoben, zu prüfen'`. Reiseseite `TICKET.pruefen`: „Zugbindung womöglich aufgehoben“; Eintrag `eigene` auf denselben Text.
- [ ] **Step 4:** Alle Tests grün.
- [ ] **Step 5: Commit** „Zugbindung: nur die Bahn gibt frei, eigene Rechnung heißt prüfen“.

### Task 4: Alternativen auswählen und ordnen

**Files:** Modify `app/lib/lage.js`; Test `app/test/lage.test.js`

**Interfaces:**
- Consumes: `inGefahr` aus Task 2.
- Produces: jede Option zusätzlich `stufe` (aus `pufferMin`) und `versatzMin` (`minuten(o.ankunft, reise.ankunft)`); `berechne(...).alternativen` (gezeigt), `berechne(...).weitere` (alle übrigen gefundenen, gleiche Ordnung, höchstens 10).

- [ ] **Step 1: Tests**
  - `Plan hält: spätere erlaubte Alternativen sind versteckt`: `reise()`, `laeufe(0)` → `alternativen` enthält RE 4 nicht, `weitere` enthält RE 4; ICE 9 (30 min früher, gesperrt) ist in `alternativen`.
  - `Plan hält: erlaubte ab 5 Minuten früher erscheinen`: Flexpreis, `laeufe(0)` → ICE 9 in `alternativen`, `erlaubt === true`. Mit einer erlaubten Option nur 4 min früher → nicht in `alternativen`, in `weitere`.
  - `In Gefahr: ohne Zeitgrenze`: `laeufe(12)` (gefährdet) mit RE 4 (+30) und einer Option +90 → beide in `alternativen`.
  - `Rote Alternativen ans Ende`: in Gefahr, Option A an z(190) mit Puffer 2 und Option B an z(195) mit Puffer 12 → Reihenfolge `[B, A]`.
  - `Alternativen: liegt keine erlaubte innerhalb einer Stunde…` ersetzen: gleiche Fixture → `alternativen` leer, `weitere` `['RE 7', 'RE 8']`.
  - `versatzMin`: RE 4 → 30.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.** `MAX_SPAETER_MIN` entfernen. Ordnung: Rang 0 für `sicher`/`knapp`, sonst 1, dann Ankunft. Nicht in Gefahr: erlaubte mit `gewinnMin >= 5` (höchstens 3) und gesperrte mit `gewinnMin >= 5` (höchstens 2). In Gefahr: erste 3 erlaubte, dazu höchstens 2 gesperrte mit `gewinnMin == null || gewinnMin > 0`. `weitere` = Rest. Konstante `FRUEHER_AB_MIN = 5`.
- [ ] **Step 4:** Alle Tests grün.
- [ ] **Step 5: Commit** „Alternativen nur wenn sinnvoll, rote ans Ende, ohne Stundengrenze“.

### Task 5: Wörter auf den Seiten (Paket 1 sichtbar)

**Files:** Modify `app/app/teile.js`, `app/app/page.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css` (nur falls nötig)

**Interfaces:**
- Consumes: `umstieg.stufe/trend/lautBahn` (Task 1), `lage.alternativen`, `lage.weitere`, `lage.inGefahr` (Task 2, 4).
- Produces: `Umstieg` zeigt Stufentext; `STUFE_KURZ = {sicher: 'sicher', knapp: 'knapp', gefaehrdet: 'gefährdet', nicht_erreichbar: 'nicht erreichbar', unbekannt: 'unklar'}` in `teile.js`.

- [ ] **Step 1: Umsetzen**
  - `Umstieg`: Plakette mit `STUFE_KURZ[u.stufe ?? stufeAusAmpel]` und Klasse `farbe`; darunter klein „(eigene Rechnung)“, wenn `u.lautBahn === false`, und „gerechnet mit wachsender Verspätung“, wenn `u.trend`. Alte Lagen: `stufe` fehlt → aus `ampel` (`unwahrscheinlich` → `verpasst || ausfall ? 'nicht_erreichbar' : 'gefaehrdet'`).
  - Ankunftskarte (Übergang bis Task 7): „Ankunft mit Alternative“ → „Frühestens“; Plakette „Plan geplatzt“ → „Anschluss voraussichtlich nicht erreichbar“.
  - Reiseliste `Status`: „ab {uhr}“ → „Beobachtung ab {uhr}“; „beendet“ → „Reise beendet“.
  - Alternativen: leer und `!lage.inGefahr` → „Keine schnellere Verbindung. Du bist richtig unterwegs.“; leer und in Gefahr → „Keine Weiterfahrt gefunden.“ Darunter, wenn `(lage.weitere ?? []).length`, ein `<details>` mit Summary „Alle Verbindungen anzeigen ({n})“ und den Gruppen aus `nachAusstieg(lage.weitere)` (gleiche `Alternative`-Komponente).
- [ ] **Step 2:** `cd app && npm run build` ohne Fehler; `grep -rn "geplatzt" app/app` findet nur Feldnamen (`ankunft.geplatzt`), keinen sichtbaren Text.
- [ ] **Step 3: Commit** „Stufenwörter, Beobachtung ab, Alternativen aufklappbar“.

## Paket 2: Deutung, Ankunftskarte, Alternativen

### Task 6: Deutungsmodul

**Files:** Create `app/lib/deutung.js`; Modify `app/lib/lage.js` (zusätzliche Felder); Test `app/test/deutung.test.js`

**Interfaces:**
- Consumes: Lage aus Task 1–4.
- Produces (`lib/deutung.js`, rein, nur `zeit.js` importieren):
  - `STUFE_TEXT = {sicher: 'Anschluss sicher', knapp: 'Anschluss knapp', gefaehrdet: 'Anschluss gefährdet', nicht_erreichbar: 'Anschluss voraussichtlich nicht erreichbar'}`
  - `stufeVon(umstieg): stufe` (mit Fallback für alte Lagen wie in Task 5; `teile.js` nutzt ab jetzt diese Funktion)
  - `kopf(lage): {text: string|null, farbe: 'sicher'|'knapp'|'unwahrscheinlich'}`
  - `ankunftsKarte(lage): {kopf, geplant: iso, versatzMin: number|null, rechts: {art: 'erwartet'|'gewaehlt'|'fruehestens'|'offen', zeit: iso|null}, unter: string|null, planB: string|null, fallsFrei: string|null, tendenz: 'wächst'|'schrumpft'|null}`
  - `zugbindungZeilen(lage): {deine: {label, min}, bahn: {label, min}, erklaerung: string} | null` (null bei `flex`)
- Produces in `lib/lage.js`: Planeinträge mit `gewaehlt: boolean`; `ticket.zug` (Zug des Tickets am Ticketziel), `ticket.ungeschuetzt: boolean`, `ticket.anschlussZug` (erster Ticketzug, bei getrennten Fahrscheinen).

- [ ] **Step 1: Failing tests** (Lagen mit `berechne` aus den Fixtures von `lage.test.js`; die Fixtures nach `test/fixtures.js` verschieben und in beiden Tests importieren)
  - `kopf: alle sicher` → `{text: 'Anschluss sicher', farbe: 'sicher'}` (ein Umstieg); bei zwei sicheren Umstiegen „Anschlüsse sicher“.
  - `kopf: schlechtester mit Bahnhof`: `laeufe(12)` → `'Anschluss in Bahnhof C gefährdet (eigene Rechnung)'`, `farbe 'unwahrscheinlich'`; `laeufe(16)` → `'Anschluss in Bahnhof C voraussichtlich nicht erreichbar (eigene Rechnung)'`.
  - `kopf: Bruch ohne Umstieg zeigt den Grund`: eigener Zug fällt aus → `'ICE 1 fällt aus'`; verpasst → `'Anschluss in Bahnhof C verpasst'`; Halt fehlt → `'ICE 1 hält laut Bahn nicht in Bahnhof C'`.
  - `kopf: Direktfahrt` → `text === null`.
  - `ankunftsKarte: Plan hält` → `rechts.art === 'erwartet'`, `versatzMin` = `abweichungMin`, `planB === null`.
  - `ankunftsKarte: gefährdet` → `rechts.zeit === lage.ankunft.erwartet`, `planB === 'Falls es nicht klappt: frühestens 15:30 (+30)'` (Uhrzeit nach `uhr(z(210))` im Test berechnen).
  - `ankunftsKarte: nicht erreichbar` → `rechts.art === 'fruehestens'`, `unter === 'mit RE 4 ab Bahnhof C ' + uhr(z(165)) + ' · noch nicht gewählt'`; mit Q22-Fixture endet `unter` auf `', nach verpasstem Anschluss frei'`; ohne Weiterfahrt `rechts.art === 'offen'`, `unter === 'noch keine Weiterfahrt gefunden'`.
  - `ankunftsKarte: gewählt` → nach `uebernehmen` und neuem `berechne` `rechts.art === 'gewaehlt'`, `unter === 'mit gewählter Verbindung'`.
  - `zugbindungZeilen`: `deine.label === 'Deine Ankunft in Bahnhof E'`, `bahn.label === 'ICE 1 laut Bahn'`, `bahn.min === null` ohne Bahnwert; `erklaerung` beginnt mit „Freigegeben werden Fernzüge, wenn die Bahn die Zugbindung aufhebt“; bei `ungeschuetzt` `erklaerung === 'Der Anschluss an {anschlussZug} ist nicht durch dein Ticket geschützt: Er hebt die Zugbindung nicht auf.'`; Flexpreis → `null`.
  - `alte Lage`: ein Objekt ohne `stufe`, `weiter`, `planB`, mit `ticket.zustand 'eigene'` und `umstieg.ampel 'unwahrscheinlich'` → `kopf` und `ankunftsKarte` werfen nicht; `stufeVon` liefert `gefaehrdet`.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.** Kopfwort-Vorrang: eigener Zug fällt aus, verpasst, Halt fehlt (kommender Zug), dann schlechtester kommender Umstieg (`plan.slice(aktuell, -1)`); Kurzformen „knapp“, „gefährdet“, „voraussichtlich nicht erreichbar“; Zusatz „(eigene Rechnung)“ bei `lautBahn === false`. Versatz-Formatierung `+N`/`−N`. `erklaerung` (geschützt): „Freigegeben werden Fernzüge, wenn die Bahn die Zugbindung aufhebt (ab +20 am Ticketziel oder bei verpasstem Anschluss). Deine Ankunft enthält Umwege, die Zahl der Bahn nur diesen Zug.“
- [ ] **Step 4:** Alle Tests grün.
- [ ] **Step 5: Commit** „Deutung: Kopfwort, Ankunftskarte, Zugbindungszeilen“.

### Task 7: Reiseseite liest die Deutung

**Files:** Modify `app/app/reise/[id]/page.js`, `app/app/teile.js`, `app/app/stil.css`

**Interfaces:**
- Consumes: `kopf`, `ankunftsKarte`, `zugbindungZeilen`, `STUFE_TEXT`, `stufeVon` aus Task 6.

- [ ] **Step 1: Umsetzen**
  - Ankunftskarte: Klasse aus `kopf.farbe`; Kopfzeile „Ankunft {Zielname}“ links, `kopf.text` rechts als Plakette (nichts bei `null`). Zeitenzeile in einer Richtung: `geplant {uhr(geplant)}  ──  {Versatz}  ──▶  {rechts}`; `rechts` = Uhrzeit, mit Präfix „frühestens “ bei `fruehestens`, „offen“ bei `offen`. Darunter `unter`, `planB`, `fallsFrei`, Tendenz, „Stand …“ wie bisher.
  - Zugbindung: die zwei Zeilen und die Erklärung aus `zugbindungZeilen` statt „Eigene Rechnung“/„Prognose der Bahn“ und statt „Verspätung am Ticketziel …“.
  - `Alternative`: „an {uhr} · {Versatz(o.versatzMin ?? minuten(o.ankunft, lage.ankunft.plan))}“ statt „N min früher/später“; Plakette mit `STUFE_KURZ[stufeVon(o)]`.
  - Die Übergangstexte aus Task 5 an der Karte entfallen.
- [ ] **Step 2:** `npm run build` fehlerfrei; Reiseseite mit `PGLITE=speicher node skripte/probe.mjs "München Hbf" "Hamburg Hbf" 60 direkt` rechnet ohne Fehler (Rechnung + Deutung: im Skript nach `runde` einmal `ankunftsKarte(lage)` ausgeben).
- [ ] **Step 3: Commit** „Ankunftskarte: geplant, Abstand, neue Zeit in einer Richtung“.

## Paket 3: Empfehlung und Push

### Task 8: Empfehlung

**Files:** Modify `app/lib/deutung.js`, `app/lib/lage.js` (`fallsFrei.ab`, falls in Task 2 nicht schon); Test `app/test/deutung.test.js`

**Interfaces:**
- Produces: `empfehlung(lage): {text: string|null, zusatz: string|null, anlass: 'frage'|'ausfall'|'verpasst'|'halt_fehlt'|'nicht_erreichbar'|'gefaehrdet'|'schneller'|'abfahrt'|'warten'|'knapp'|'sicher'|'keine_weiterfahrt'|null}`. Konstante `SCHNELLER_EMPFEHLEN_MIN = 15`.

- [ ] **Step 1: Failing tests**, je Zeile der Tabelle (Spec, Paket 3) ein Test mit genauem Text (Gleis nur, wenn bekannt: „, Gleis 4“):
  - `frage`: `lage.frage = {text: 'Sitzt du im RE 2?'}` → `{text: 'Sitzt du im RE 2?', anlass: 'frage'}`.
  - `ausfall`: aktueller Zug fällt aus, Weiterfahrt RE 4 → `'ICE 1 fällt aus. Nimm RE 4 um {uhr} ab Bahnhof C.'`
  - `verpasst` (Fixture `Anschluss abgefahren…`) → `'RE 2 ist weg. Nimm RE 4 um {uhr} ab Bahnhof C.'`
  - `halt_fehlt` → `'ICE 1 hält laut Bahn nicht in Bahnhof C. In {ersatz} aussteigen, dann {zug} um {uhr}.'`
  - `nicht_erreichbar` (`laeufe(16)`) → `'In Bahnhof C zum RE 2 gehen. Ist er weg: RE 4 um {uhr}.'`; mit Q22-Fixture `'… Ist er weg: IC 7 um {uhr}, nach verpasstem Anschluss frei.'`
  - `gefaehrdet` (`laeufe(12)`) → `'In Bahnhof C zügig zum RE 2. 3 min zum Umsteigen.'`
  - `schneller`: erlaubte Alternative mit `gewinnMin 30`, `stufe 'sicher'` → `'Schneller: in Bahnhof B aussteigen, ICE 9 um {uhr}. An {uhr}, +N statt +M.'` (Flexpreis-Fixture); bei `gewinnMin 14` kein `schneller`.
  - `abfahrt`: `jetzt` vor Abfahrt des ersten Zugs → `'Um {uhr} in ICE 1 einsteigen.'`
  - `warten`: zwischen Ankunft ICE 1 und Abfahrt RE 2 → `'In Bahnhof C auf RE 2 warten, ab {uhr}.'`
  - `knapp` (Puffer 6) → `'Bis Bahnhof C sitzen bleiben, dann zügig in RE 2. 6 min.'`; `sicher` → `'Bis Bahnhof C sitzen bleiben, dann RE 2.'`; Direktfahrt → `'Bis Bahnhof E sitzen bleiben.'`
  - `keine_weiterfahrt`: Bruch ohne Kandidaten → `'Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.'`; bei Ausfall ohne Weiterfahrt `'ICE 1 fällt aus. Noch keine Weiterfahrt gefunden. Zugpersonal oder Information fragen.'`
  - `zusatz` (Q14): `ticket.zustand 'pruefen'` und `fallsFrei` früher als die empfohlene Ankunft → `'Im DB Navigator prüfen, ob die Zugbindung aufgehoben ist. Dann wäre {zuege} um {uhr(fallsFrei.ab)} schneller.'`; sonst `null`.
  - `beendet` → `{text: null, anlass: null}`.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren** in der Vorrangfolge der Spec (1 bis 12). `schneller`: steht man selbst am Ausstieg der Alternative, heißt es „Schneller: ab {Bahnhof} {Zug} um {uhr}. …“ statt „in … aussteigen“.
- [ ] **Step 4:** Alle Tests grün.
- [ ] **Step 5: Commit** „Empfehlung: was jetzt zu tun ist“.

### Task 9: Push aus der Deutung, Empfehlungszeile auf der Seite

**Files:** Modify `app/lib/melden.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`; Test `app/test/melden.test.js`

**Interfaces:**
- Consumes: `kopf`, `empfehlung` (Task 6, 8).
- Produces: `meldungen(lage, gemeldet)` gleiche Signatur; Schlüssel: `gefaehrdet:{bahnhof}`, `nicht_erreichbar:{bahnhof}`, `ausfall:{zug}`, `verpasst:{bahnhof}`, `haltfehlt:{zug}`, `schneller:{zuege}`, `ticket:pruefen:{bahnhof|'ziel'}`, `ticket:aufgehoben`, `ticket:kurz`.

- [ ] **Step 1: Tests neu schreiben** (`melden.test.js`, Lagen mit `berechne` aus `test/fixtures.js`)
  - `gefährdet meldet einmal, Text ist die Empfehlung`: `laeufe(12)` → eine Meldung, Schlüssel `gefaehrdet:Bahnhof C`, `text === empfehlung(lage).text`; zweiter Aufruf mit `gemeldet` → keine.
  - `nicht erreichbar meldet zusätzlich`: danach `laeufe(16)` → Schlüssel `nicht_erreichbar:Bahnhof C`.
  - `gefährdet nur durch Trend meldet nichts`: Fixture aus Task 1.
  - `kein „Ankunft jetzt“`: in keiner Meldung kommt `Ankunft jetzt` vor.
  - `schneller ab 15 Minuten, Zugbindung prüfen und aufgehoben` (bestehende Fälle übernehmen; `eigene` gibt es nicht mehr); Handschalter meldet nicht.
  - `beendet meldet nichts`.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.** Anlässe aus `stufeOhneTrend` der kommenden Umstiege, `verpasst`, Ausfall, Halt fehlt, Alternativen, Ticket. Titel = `kopf(lage).text` bzw. „Zugbindung prüfen“, „Zugbindung aufgehoben“, „Zugbindung kurz vor dem Fall“, „{N} Minuten früher am Ziel“. Text = `empfehlung(lage).text` (+ `zusatz`), bei Ticketanlässen `ticket.grund`.
- [ ] **Step 4:** Reiseseite: Empfehlungszeile (`empfehlung(lage)`) über der Ankunftskarte, `zusatz` darunter klein; keine Zeile, wenn `text === null`. `npm run build` fehlerfrei.
- [ ] **Step 5:** Alle Tests grün. **Commit** „Push und Seite sagen dasselbe: Empfehlungszeile“.

## Paket 4: Rückfrage und Entschädigung

### Task 10: Rückfrage in der Rechnung

**Files:** Create `app/lib/rueckfrage.js`; Modify `app/lib/lage.js`, `app/lib/runde.js`; Test `app/test/rueckfrage.test.js`, `app/test/lage.test.js`

**Interfaces:**
- Produces (`lib/rueckfrage.js`, rein):
  - `frageSchluessel(zug: string, planAb: iso): string` → `` `${zug}@${planAb}` ``
  - `fragenMerken(fragen: object, lage, jetzt): object` – merkt `{art: 'umstieg', zug, bahnhof, ab}` für jeden kommenden Umstieg mit `stufeOhneTrend` gefaehrdet/nicht_erreichbar, dessen Anschluss noch nicht abgefahren ist (Schlüssel des Anschlusszugs); merkt `{art: 'weiter', option, zug, bahnhof, ab, ankunft}` für `lage.ankunft.weiter`, wenn `lage.verpasst` (Schlüssel des ersten Zugs der Weiterfahrt).
  - `offeneFrage({fragen, antworten, plan}, jetzt): {schluessel, art, zug, bahnhof, text} | null` – älteste gemerkte Frage ohne Antwort, deren `ab` erreicht ist und deren Anschlusszug (bei `umstieg`) noch nicht `fertig` ist; `text = 'Sitzt du im {zug}?'`.
  - `angenommeneAnkunft({fragen, antworten}, lage, jetzt): iso|null` – bei `lage.verpasst`, unbeantworteter Frage `weiter` und `jetzt >= ankunft + 5 min`: deren `ankunft`.
- Produces in `berechne`: liest `reise.zustand.antworten`; Antwort `ja` für einen Umstieg → `{stufe: 'sicher', stufeOhneTrend: 'sicher', verpasst: false, bestaetigt: true}`, nie `iVerpasst`; `nein` → `stufe 'nicht_erreichbar'`, `verpasst: true`, `iVerpasst` an dieser Stelle. `lage.frage = offeneFrage(...)`.

- [ ] **Step 1: Failing tests**
  - `rueckfrage.test.js`: `fragenMerken` merkt bei `laeufe(12)` den RE 2; nicht bei Puffer 9 mit Trend (nur Trend gefährdet). `offeneFrage` vor Abfahrt RE 2 → `null`, danach → `{text: 'Sitzt du im RE 2?', art: 'umstieg'}`; mit Antwort → `null`; nach Ankunft RE 2 (`fertig`) → `null`. `angenommeneAnkunft` vor `ankunft + 5 min` → `null`, danach → `ankunft`.
  - `lage.test.js`: `Antwort ja schlägt verpasste Daten`: Fixture `Anschluss abgefahren…` mit `zustand.antworten = {[frageSchluessel('RE 2', z(135))]: 'ja'}` → `verpasst === null`, `ankunft.geplatzt === false`, `ticket.zustand !== 'aufgehoben'`. `Antwort nein macht verpasst`: `laeufe(12)` nach Abfahrt RE 2 mit `nein` → `verpasst.bahnhof === 'Bahnhof C'`, Ticket bis Ziel → `ticket.zustand === 'aufgehoben'`.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.** `runde`: nach `berechne` `zustand.fragen = fragenMerken(zustand.fragen ?? {}, lage, jetzt)`; `const an = angenommeneAnkunft(zustand, lage, jetzt)`; ist `an` gesetzt und `!zustand.ankunft`: `zustand.ankunft = an`, `vermerken(id, 'angekommen', {ankunft: an, abweichungMin: minuten(an, reise.ankunft), angenommen: true})`, Reise beenden (wie `fertig`).
- [ ] **Step 4:** Alle Tests grün.
- [ ] **Step 5: Commit** „Rückfrage nach unsicheren Umstiegen in der Rechnung“.

### Task 11: Rückfrage beantworten: Aktion, Seite, Push

**Files:** Modify `app/app/aktionen.js`, `app/app/reise/[id]/page.js`, `app/lib/melden.js`; Test `app/test/melden.test.js`

**Interfaces:**
- Consumes: `lage.frage`, `reise.zustand.fragen` (Task 10), `uebernehmen` (bestehend).
- Produces: `antwortAktion(id: string, schluessel: string, antwort: 'ja'|'nein')`.

- [ ] **Step 1: Test** `melden.test.js`: `lage.frage = {schluessel: 'RE 2@…', text: 'Sitzt du im RE 2?'}` → Meldung mit Schlüssel `frage:RE 2@…`, Titel „Kurze Frage“, Text „Sitzt du im RE 2?“; einmal.
- [ ] **Step 2:** Scheitert; in `meldungen` umsetzen; grün.
- [ ] **Step 3: Aktion.** Prüft Person und dass `schluessel` in `zustand.fragen` steht und `antwort` `ja`/`nein` ist, sonst Redirect ohne Änderung. Speichert `zustand.antworten[schluessel]`, vermerkt `antwort` `{schluessel, zug, antwort}`. Bei `art 'weiter'` und `ja`: `uebernehmen(reise, lage, frage.option)` wie `nehmenAktion` (dort den gemeinsamen Teil in eine Hilfsfunktion ziehen). Danach `runde`, Redirect.
- [ ] **Step 4: Seite.** Ist `lage.frage` gesetzt, ersetzt eine Karte die Empfehlungszeile: Frage, Knöpfe „Ja“, „Nein, noch in {bahnhof}“ (beide `antwortAktion`), Link „Anderer Zug …“ auf `#alternativen` (Anker an der Überschrift „Alternativen“).
- [ ] **Step 5:** `npm run build` fehlerfrei, Tests grün. **Commit** „Rückfrage beantworten“.

### Task 12: Entschädigung ohne Ticketziel, Rückblick

**Files:** Modify `app/lib/lage.js` (`strecke`-Einträge mit `id`), `app/lib/entschaedigung.js`, `app/app/reise/[id]/rueckblick/page.js`; Test `app/test/entschaedigung.test.js`

**Interfaces:**
- Produces: `entschaedigung(...).ticket.hinweis: string|null`.

- [ ] **Step 1: Failing tests**
  - `Ticketziel nicht mehr auf dem Weg, Zug hält dort`: Ticket bis „Hannover Hbf“, Plan ICE 885 Hamburg → Köln mit `halte` `[{name: 'Hamburg Hbf'…}, {name: 'Hannover Hbf', zeit: z(95), plan: z(90)}, {name: 'Köln Hbf'…}]` (kein Abschnitt endet in Hannover), `ticket.planAn = z(90)` → `verspMin === 5`, `hinweis === 'Gerechnet mit der Zeit von ICE 885 in Hannover Hbf.'`
  - `… Zug hält dort nicht`: ohne Hannover in `halte` → `istAn === ankunft`, `planAn === reise.ankunft`, `hinweis === 'Gerechnet bis zum Reiseziel, das Ticketziel lag nicht mehr auf dem Weg.'`
  - Bestehende Tests: `hinweis === null`.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.** Nur wenn `!ticketBisZiel && iEnde < 0`. Abgleich über `gleicherHalt` (dafür in `abschnittLage` `strecke` um `id: h.id` ergänzen).
- [ ] **Step 4: Rückblick.** `ticket.hinweis` unter der Entschädigung; bei Protokolleintrag `angekommen` mit `angenommen` „Angekommen um {uhr} (angenommen, nicht bestätigt)“; Ereignistext für `antwort`: „Rückfrage: {zug} – {ja ? 'drin' : 'nicht erreicht'}“. `grep -rn "geplatzt" app/app lib` findet keinen sichtbaren Text mehr.
- [ ] **Step 5:** `npm run build` fehlerfrei, alle Tests grün. **Commit** „Entschädigung, wenn das Ticketziel nicht mehr auf dem Weg liegt“.
