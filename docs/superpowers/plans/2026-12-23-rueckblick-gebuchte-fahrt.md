# Rückblick: Die gebuchte Fahrt – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Rückblick zeigt die ursprünglich gebuchte Fahrt komplett (geplant/tatsächlich, Umstiege, Bruchstelle), wie man mit ihr weitergekommen wäre, den Vergleich zur tatsächlichen Ankunft, und eine eingeklappte, übersichtliche „Was die App angezeigt hat“-Liste.

**Architecture:** Ein reines Modul `lib/gebucht.js` führt pro Runde einen Eintrag `zustand.gebuchtFahrt` fort (aus `lage.plan` ohne Wechsel, aus `lage.gebucht` nach einem Wechsel), erkennt die Bruchstelle und verfolgt die Weiterkommen-Verbindung. `lib/runde.js` ruft es auf, macht höchstens eine Suche (plus eine Wiederholung) und hält die Reise offen, bis der Eintrag fertig ist. Texte in `lib/deutung.js`, die Seite rendert nur.

**Tech Stack:** Next.js 16 App Router, React 19, plain JS ESM, node:test, Postgres/PGlite.

**Spec:** `docs/superpowers/specs/2026-12-23-rueckblick-gebuchte-fahrt-design.md`

## Global Constraints

- Logik in `app/lib/`, Texte in `app/lib/deutung.js`, Seiten rendern nur.
- Unverändert bleiben: `kopf(lage).text`, `empfehlung(lage)`, `lib/melden.js`, Regeln/Stufen/Schwellen in `lib/lage.js` (Bruchstelle nutzt `umstiegLage`-Ergebnisse bzw. `stufeOhneTrend === 'nicht_erreichbar'`, keine neuen Schwellen). `test/alte-lage.test.js` bleibt grün und unverändert.
- Je Reise höchstens eine Bruchstellen-Suche plus eine Wiederholung bei Quellenfehler; sie zählt aufs Tagesbudget (`TAGESBUDGET` in `lib/runde.js`).
- Die Reise endet erst, wenn `zustand.gebuchtFahrt.fertig` ist – Obergrenze wie heute: `NACHLAUF_STUNDEN` nach der späteren Planankunft (`schluss` in `runde`), danach gilt der Eintrag als fertig mit dem Bekannten.
- Zeiten tragen ihre Herkunft (`quelleAb`/`quelleAn`: db, transitous, geschaetzt, fahrplan); bei fahrplan zeigt die Seite „laut Fahrplan“.
- Texte (wörtlich): Abschnittstitel „Die gebuchte Fahrt“; „So wärst du weitergekommen“; „Anschluss verpasst“; „fällt aus“; „Die gebuchte Fahrt hat gehalten.“; „Wann du mit der gebuchten Fahrt angekommen wärst, ließ sich nicht bestimmen.“; „wird noch verfolgt“; „Für diese Reise wurde die gebuchte Fahrt noch nicht mitverfolgt.“; Vergleich „Mit der gebuchten Fahrt: <uhr> (<±min>)“, „Tatsächlich angekommen: <uhr> (<±min>)“, „Durch das Umplanen <n> min früher“ / „… <n> min später“ / „Gleich schnell wie die gebuchte Fahrt“; Zusatz „(angenommen)“ bei angenommener Ankunft; Wechsel-Hinweis „hier bist du gewechselt“.
- „Was die App angezeigt hat“: `<details>` zu, Summary „Was die App angezeigt hat · <N> Wechsel“; nichts läuft auf 390 px über.
- Kein `px` für Schriftgrößen; Tippziele ≥ 44 px; Hell/Dunkel über bestehende Variablen in `app/app/stil.css`.
- Commit-Trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_01VZVEASb8PnfGhmyZSRtK4t`. `app/AGENTS.md` (von next erzeugt) löschen, nie committen. Tests: `cd app && node --test`; Build: `cd app && npx next build`.

## Review Focus

- Reise ohne Wechsel, alles pünktlich: Abschnitt zeigt die Züge und „Die gebuchte Fahrt hat gehalten.“, kein Vergleich, keine Suche.
- Wechsel vor der Bruchstelle, gebuchte Fahrt reißt danach: genau eine Suche, Weiterkommen verfolgt, Vergleich mit Differenz.
- Bruchstelle bleibt offen, solange der ankommende Zug nicht angekommen bzw. der abfahrende nicht abgefahren ist (Verspätung kann wieder schrumpfen) – keine voreilige Suche.
- Alte Reise ohne `gebuchtFahrt`: Seite stürzt nicht ab, zeigt Fallback-Satz.
- Die Reise wird nicht ewig offen gehalten (Obergrenze greift), und eine fehlende Quelle macht keine Fehlerseite.

---

### Task 1: Die gebuchte Fahrt fortführen und die Bruchstelle erkennen (reine Logik)

**Files:**
- Create: `app/lib/gebucht.js`
- Test: `app/test/gebucht.test.js`

**Interfaces:**
- Consumes: `lage.plan` (Einträge aus `abschnittLage`/`planLage`: `zug, tripId, von, nach, planAb, ab, planAn, an, quelleAb, quelleAn, ausfall, haltFehlt, ersatz, status, umstieg`), `lage.gebucht` (`gebuchtLage`: `{zuege: [... wie oben, umstieg, imPlan, bis], ab: d}`), `abweichungVomGebuchten`, `reise.planUrsprung`, `reise.abschnitte`, `zustand.antworten`.
- Produces:
  - `gebuchtFortfuehren(vorher, {reise, lage, antworten, jetzt}) → eintrag` mit `{zuege: [{zug, tripId, von, nach, planAb, ab, planAn, an, quelleAb, quelleAn, ausfall, haltFehlt, ersatz}], umstiege: [{bahnhof, planMin, istMin, stufe, gehalten: bool|null}], abweichung: number (-1 = nie gewechselt; sonst Index des ersten abweichenden gebuchten Abschnitts), bruch: null | {index, art: 'umstieg'|'ausfall', bahnhof: {id,name}, ab: ISO, offen: bool}, weiter: null|object, suchen: number, fertig: bool}`.
  - `suchPunkt(eintrag) → null | {halt: {id,name}, ab: ISO}` – wo und ab wann die Weiterkommen-Suche läuft; `null`, solange keine feste Bruchstelle oder wenn nicht zu suchen ist.

- [ ] **Step 1: Write the failing tests** in `app/test/gebucht.test.js` (Fixtures nach dem Muster von `test/fixtures.js`/`test/lage.test.js`):
  - `ohne Wechsel, alles pünktlich: zuege aus lage.plan, bruch null, abweichung -1`
  - `nach Wechsel: zuege aus lage.gebucht, abweichung = lage.gebucht.ab`
  - `Umstieg nicht_erreichbar, ankommender Zug noch unterwegs: bruch.offen === true, suchPunkt null`
  - `Umstieg nicht_erreichbar, Zug angekommen und Anschluss abgefahren: bruch {art:'umstieg', offen:false, bahnhof:Ulm, ab: tatsächliche Ankunft in Ulm}`
  - `Verspätung schrumpft wieder: offene Bruchstelle verschwindet (bruch null)`
  - `Rückfrage „ja“ vor dem Wechsel: Umstieg gehalten trotz nicht_erreichbar`
  - `Rückfrage „nein“ (ohne anders) vor dem Wechsel: Bruchstelle trotz sicher`
  - `Rückfrage „anderer Zug“: Daten entscheiden`
  - `Antwort zu einem Umstieg nach dem Wechsel zählt nicht`
  - `Zug fällt ganz aus: bruch {art:'ausfall', bahnhof: Einstieg, ab: planAb bzw. ab}`
  - `Zug fährt, hält nicht am Ausstieg: bruch ab ersatz (letzter bedienter Halt, dessen an)`
  - `Auf der gebuchten Fahrt geblieben und gestrandet (abweichung -1 oder > bruch.index): suchPunkt null`
  - `Gewechselt vor oder an der Bruchstelle: suchPunkt = {halt, ab}`
  - `vorher.weiter und vorher.suchen bleiben erhalten`
- [ ] **Step 2:** `cd app && node --test test/gebucht.test.js` → FAIL (Modul fehlt).
- [ ] **Step 3:** `gebuchtFortfuehren`/`suchPunkt` in `app/lib/gebucht.js` implementieren. Feststehend heißt: ankommender Zug `status === 'fertig'` (bzw. `an <= jetzt`) und abfahrender `ab <= jetzt`; dann zählt `umstieg.stufeOhneTrend === 'nicht_erreichbar'` (oder `verpasst`/`ausfall`). Antworten: `antworten[schluessel]` wie in `lib/rueckfrage.js` (Schlüssel dort nachsehen), nur für Umstiege mit Index `< abweichung` bzw. bei `abweichung === -1`.
- [ ] **Step 4:** Tests grün; volle Suite grün.
- [ ] **Step 5: Commit** „Rückblick: gebuchte Fahrt fortführen und Bruchstelle erkennen“.

### Task 2: Weiterkommen wählen und verfolgen, Ankunft und Vergleich (reine Logik)

**Files:**
- Modify: `app/lib/gebucht.js`
- Test: `app/test/gebucht.test.js`

**Interfaces:**
- Consumes: Verbindungen aus `verbindungen()` (`lib/quellen.js`, Form wie in `zustand.suchen[..].verbindungen`), Zugläufe aus `zuglauf()`.
- Produces:
  - `weiterWaehlen(verbindungen, ab) → null | {abschnitte: [{zug, tripId, von, nach, planAb, ab, planAn, an}], ankunft}` – früheste Ankunft unter Verbindungen, deren erster Zug ≥ `ab` abfährt; Ticketregel spielt keine Rolle.
  - `weiterFortfuehren(weiter, laeufe, jetzt) → weiter` – aktualisiert Zeiten aller Abschnitte aus ihren Zugläufen; setzt `weiter.unbestimmt = true` bei Ausfall oder einem Umstieg mit Puffer < 0 (feststehend, wie Task 1); `weiter.angekommen = true`, wenn der letzte Abschnitt angekommen ist.
  - `gebuchtAnkunft(eintrag) → {zeit, quelle, unbestimmt: bool, offen: bool}` – ohne Bruchstelle: Ankunft des letzten gebuchten Zugs; mit fester Bruchstelle: `weiter.ankunft` bzw. unbestimmt, wenn `weiter` fehlt nach Suche/`unbestimmt`.
  - `gebuchtFertig(eintrag, jetzt, schluss) → bool` – fertig, wenn Ankunft feststeht (angekommen oder unbestimmt) oder `jetzt > schluss`.
  - `vergleich(eintrag, ankunft, angenommen) → null | {gebucht, tatsaechlich, diffMin, angenommen}` – nur bei `abweichung >= 0` und beiden Ankünften.
- [ ] **Step 1: Tests:** `weiterWaehlen nimmt früheste Ankunft ab Zeit`, `… ignoriert frühere Abfahrten`, `… leer → null`; `weiterFortfuehren: Umstieg reißt → unbestimmt`, `… Ausfall → unbestimmt`, `… angekommen`; `gebuchtAnkunft` für: kein Bruch, Bruch mit weiter, Bruch ohne weiter nach Suche (unbestimmt), Bruch offen (offen); `gebuchtFertig` inkl. Obergrenze; `vergleich` nur mit Abweichung, Vorzeichen der Differenz, angenommen durchgereicht.
- [ ] **Step 2:** FAIL. **Step 3:** implementieren. **Step 4:** grün + Suite.
- [ ] **Step 5: Commit** „Rückblick: Weiterkommen, Ankunft und Vergleich“.

### Task 3: In der Runde mitführen, suchen, Reise offen halten

**Files:**
- Modify: `app/lib/runde.js`, `app/app/aktionen.js` (`weiterverfolgen`)
- Test: `app/test/runde.test.js`

**Interfaces:**
- Consumes: Task 1/2; in `runde`: `lage`, `laeufe`, `laeufeGebucht`, `budget`, `suchenGemacht`, `messen`, `verbindungen`, `zuglauf`, `schluss`.
- Produces: `zustand.gebuchtFahrt` (Eintrag aus Task 1/2), gespeichert mit dem Zustand der Runde.

- [ ] **Step 1: Tests** in `test/runde.test.js` (bestehende Fakes/PGlite-Muster dort nutzen):
  - `ohne Wechsel: Runde legt zustand.gebuchtFahrt an, keine Suche`
  - `feste Bruchstelle nach Wechsel: genau eine Suche (zählt aufs Budget), weiter gesetzt`
  - `Suche scheitert: nächste Runde versucht einmal erneut, danach keine weitere`
  - `Budget aufgebraucht: keine Suche, Ankunft unbestimmt`
  - `Reise bleibt offen, bis gebuchtFahrt.fertig; endet spätestens bei schluss`
  - `weiterverfolgen legt keinen Eintrag „bisheriger Plan“ mehr an`
- [ ] **Step 2:** FAIL. **Step 3:** In `runde` nach `berechne`/`gebuchtLage`: `zustand.gebuchtFahrt = gebuchtFortfuehren(zustand.gebuchtFahrt, …)`; ist `suchPunkt` gesetzt, `weiter` leer und `suchen < 2` und Budget > 0: eine Suche `verbindungen(punkt.halt.id, reise.zielHalt.id, ms(punkt.ab), SUCHE_ANZAHL, signal)` über `messen`, zählen wie die anderen Suchen; danach `weiter` mit Zugläufen fortführen (Zugläufe nur für noch nicht angekommene Abschnitte). `fertig` der Reise zusätzlich an `gebuchtFertig(...)` binden. In `weiterverfolgen` den Eintrag „bisheriger Plan“ weglassen. Die Bruchstellen-Suche darf die bestehende Suchlogik (`dran`, `zustand.suchen`) nicht beeinflussen.
- [ ] **Step 4:** grün + Suite + `test/alte-lage.test.js` unverändert grün.
- [ ] **Step 5: Commit** „Rückblick: gebuchte Fahrt in der Runde mitführen“.

### Task 4: Abschnitt „Die gebuchte Fahrt“ im Rückblick

**Files:**
- Modify: `app/lib/deutung.js`, `app/app/reise/[id]/rueckblick/page.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`

**Interfaces:**
- Consumes: `zustand.gebuchtFahrt`, `gebuchtAnkunft`, `vergleich` (Task 2), `protokollVon` (Wechsel: `gewählt`, `korrigiert`, `antwort` mit `anders`), `reise.zustand.ankunft`, `angekommen`-Vermerk mit `angenommen`.
- Produces: `gebuchtAnsicht({eintrag, reise, ankunft, angenommen, protokoll, letzteLage}) → {zuege: [{zug, strecke, geplant, tatsaechlich, lautFahrplan: {ab,an}, bruch: null|'Anschluss verpasst'|'fällt aus', umstieg: null|{text}, gewechselt: null|text}], weiter: null|{zeilen}, ergebnis: {zeilen: [...] }, hinweis: null|text}` in `lib/deutung.js`.

- [ ] **Step 1: Tests** für `gebuchtAnsicht`: pünktlich ohne Wechsel → „Die gebuchte Fahrt hat gehalten.“; Bruch + weiter + Wechsel → Zeilen wie im Spec-Beispiel (ICE 105/RE 4, „Anschluss verpasst“, „So wärst du weitergekommen“, Vergleich „Durch das Umplanen 39 min früher“); unbestimmt → Satz „…ließ sich nicht bestimmen.“; noch offen → „wird noch verfolgt“; fahrplan-Quelle → `lautFahrplan`; angenommene Ankunft → „(angenommen)“; alte Reise ohne Eintrag → Fallback aus `planUrsprung`/`abschnitte` und letzter Lage mit Satz „Für diese Reise wurde die gebuchte Fahrt noch nicht mitverfolgt.“; „bisheriger Plan“ wird aus „Andere Optionen“ gefiltert.
- [ ] **Step 2:** FAIL. **Step 3:** `gebuchtAnsicht` + Rendern direkt unter der Ankunftskarte; Bruch rot (`--unw`), Wechsel leise; Reihenfolge der Abschnitte: Ankunft · Die gebuchte Fahrt · Entschädigung · Verspätung im Verlauf · Andere Optionen · Entscheidungen und Wechsel · Was die App angezeigt hat. Bestehende Einträge „bisheriger Plan“ in `verfolgt` nicht anzeigen.
- [ ] **Step 4:** grün + Suite + Build; Browser 390 px (hell/dunkel) mit geseedeter Reise: kein Überlauf.
- [ ] **Step 5: Commit** „Rückblick: Abschnitt Die gebuchte Fahrt“.

### Task 5: „Was die App angezeigt hat“ eingeklappt und übersichtlich

**Files:**
- Modify: `app/lib/deutung.js`, `app/app/reise/[id]/rueckblick/page.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`

**Interfaces:**
- Consumes: `anzeigeWechsel(lagen)` (bestehend, unverändert lassen).
- Produces: `wechselZeilen(wechsel) → [{zeit, kopf: {text, farbe}, unten: [string]}]` – `unten` enthält nur, was sich zur Zeile davor geändert hat: „Ankunft 15:12 (+14)“, „ICE 105 +9“, „Zugbindung <Text>“ (erste Zeile: alles Vorhandene).

- [ ] **Step 1: Tests** für `wechselZeilen`: erste Zeile vollständig; nur Ankunft geändert → nur Ankunft; nur Zugbindung → nur Zugbindung; leere Liste → [].
- [ ] **Step 2:** FAIL. **Step 3:** `<details className="…">` mit `<summary>Was die App angezeigt hat · N Wechsel</summary>`, je Wechsel zwei Zeilen (oben Uhrzeit + Kopfwort als Ampel-Pille, die umbrechen darf; darunter leise `unten.join(' · ')`); Rundenzahl-Satz bleibt; Tabelle entfällt.
- [ ] **Step 4:** grün + Suite + Build; Browser 390 px: aufgeklappt läuft nichts über, Summary ≥ 44 px.
- [ ] **Step 5: Commit** „Rückblick: Was die App angezeigt hat eingeklappt“.
