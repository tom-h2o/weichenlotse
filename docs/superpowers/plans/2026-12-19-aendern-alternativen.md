# Ändern und gruppierte Alternativen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein angehängtes Stück in einem Schritt durch eine andere Verbindung ersetzen, und Alternativen mit Abfahrtszeiten nach Umstiegsbahnhof gruppiert zeigen.

**Architecture:** Zwei reine Funktionen mit node:test: `ersetzen` in `lib/anhaengen.js` und `nachAusstieg` in `lib/lage.js`. Die vorhandene Suchseite bekommt einen Ändern-Modus, die Reiseseite eine neue Darstellung der Alternativen.

**Tech Stack:** Next.js 16 (App Router, Server Actions), node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-aendern-alternativen-design.md`

## Global Constraints
- Pro Ende genau ein Knopf: „＋ Davor anhängen“/„＋ Danach anhängen“ ohne Angehängtes, sonst „Vorn ändern“/„Hinten ändern“, solange ändern erlaubt ist. Keine Entfernen-Knöpfe mehr auf Reise- und Ticketseite.
- Ist an einem Ende etwas angehängt, das schon abgefahren ist: hinten wieder „＋ Danach anhängen“, vorn nichts.
- Ändern-Sperre = Entfernen-Sperre (angehängtes Stück noch nicht abgefahren).
- Texte exakt: „Vorn ändern“, „Hinten ändern“, „gewählt“, „Angehängtes Stück entfernen“, Gruppenüberschrift „Aussteigen in {Bahnhof}“, Abfahrtszeile „Ab {Bahnhof} {Zeit} mit {Zug}, dann {Zeit} {Zug}“.
- Protokolleintrag beim Ändern: `geaendert` mit `{seite, zuege}`.
- Bestehende Tests bleiben unverändert grün.

## Review Focus
- Ändern auf eine Verbindung zu einem anderen Bahnhof → neues Ziel bzw. neuer Start, Ticketgrenze unverändert. Test in Task 1.
- Ändern, nachdem das Stück abgefahren ist (veraltete Seite) → Aktion lehnt ab, Reise unverändert. Test in Task 1 (`darf`), Aktion prüft es.
- Zwei Halte mit verschiedener ID, aber gleichem Bahnhof (DHID oder Name) → eine Gruppe. Test in Task 3.
- Alternative mit verspätetem Anschlusszug → Abfahrtszeile zeigt Echtzeit mit durchgestrichener Planzeit. Prüfung in Task 4.
- Suche im Ändern-Modus findet nichts → „Keine passende Verbindung gefunden.“ und darunter weiter „Angehängtes Stück entfernen“. Prüfung in Task 4.

---

### Task 1: `ersetzen` und Ändern-Rechte

**Files:** Modify `app/lib/anhaengen.js`; Test `app/test/anhaengen.test.js`

**Interfaces:**
- Produces:
  - `ersetzen(reise, seite, abschnitte, endName = null): {daten, spalten} | null`: null, wenn an diesem Ende nichts hängt.
  - `ohneEnde(reise, seite): reise | null`: die Reise ohne das angehängte Stück, als Suchbasis. Felder wie bei `reiseLaden`.
  - `darf()` liefert zusätzlich `aendernDavor`, `aendernDanach`.
- [ ] **Step 1: Failing tests**
  - `ersetzen hinten: neue Verbindung statt alter, Ticketziel bleibt`: Reise A→C, danach RE 7 C→F; `ersetzen(.., 'danach', [RB 8 C→G 140–190])` → Züge `['ICE 1', 'RB 8']`, `zielHalt` G, `ticket.ziel` C, `spalten.ziel` 'Bahnhof G', `planUrsprung` endet mit RB 8 und enthält RE 7 nicht.
  - `ersetzen vorn`: mit S 3 Z→A davor; ersetzen durch S 4 Y→A → `startHalt` Y, `ticket.start` A, `spalten.abfahrt` = Abfahrt S 4.
  - `ersetzen ohne Angehängtes` → null.
  - `ohneEnde` → Reise ohne RE 7, `zielHalt` C; ohne Angehängtes → null.
  - `darf`: `aendernDanach === entfernenDanach` und `aendernDavor === entfernenDavor` in den bestehenden darf-Fällen.
- [ ] **Step 2: Run** `cd app && node --test test/anhaengen.test.js`. Expected: FAIL (Exporte fehlen).
- [ ] **Step 3: Implement** `ohneEnde` = Reise mit `entfernen(...).daten` und `.spalten` darübergelegt. `ersetzen` = `anhaengen(ohneEnde(..), seite, abschnitte, endName)`.
- [ ] **Step 4: Run** `cd app && node --test "test/*.test.js"`. Expected: alles grün.
- [ ] **Step 5: Commit** „Angehängtes ersetzen als reine Funktion“.

### Task 2: Ändern in der Oberfläche

**Files:** Modify `app/app/reise/[id]/anhaengen/einstiege.js`, `app/app/reise/[id]/anhaengen/page.js`, `app/app/aktionen.js`

**Interfaces:** Consumes `ersetzen`, `ohneEnde`, `darf` aus Task 1.
- [ ] **Step 1: `Einstiege`**: Pro Ende ein Link nach den Global Constraints. „ändern“ führt auf `/reise/{id}/anhaengen?seite={seite}&aendern=1`. Keine Entfernen-Formulare mehr.
- [ ] **Step 2: Suchseite**, wenn `aendern=1` gilt und `darf().aendernX` wahr ist:
  - `basis = ohneEnde(reise, seite)` ersetzt die Reise für Suche, Kopftext und `pruefeVerbindung`.
  - Titel „Vorn ändern“ bzw. „Hinten ändern“.
  - Ohne `halt`-Parameter wird das bisherige Ende vorbelegt: hinten `reise.zielHalt`, vorn `reise.startHalt`. Die Suche läuft sofort.
  - Die Zugfolge (`tripId`s) gleich dem angehängten Stück zeigt das Etikett „gewählt“ statt des Knopfs.
  - Das Suchformular trägt `aendern=1` weiter, jedes Ergebnisformular hat `<input type=hidden name=aendern value=1>`.
  - Unten steht das Formular „Angehängtes Stück entfernen“ (`entfernenAktion`).
  - Ist `aendern=1` gesetzt, ändern aber nicht erlaubt: der Satz „Der angehängte Zug ist schon abgefahren.“
- [ ] **Step 3: `anhaengenAktion`**: Bei `aendern=1` gilt die Sperre `aendernX`, `pruefeVerbindung` läuft gegen `ohneEnde(...)`, dann `ersetzen` und der Protokolleintrag `geaendert`. Ohne `aendern` bleibt alles wie bisher.
- [ ] **Step 4: Run** `cd app && node --test "test/*.test.js" && npx next build`. Expected: grün, „Compiled successfully“.
- [ ] **Step 5: Commit** „Angehängtes ändern statt entfernen und neu anhängen“.

### Task 3: Alternativen gruppieren, Abfahrtszeiten

**Files:** Modify `app/lib/lage.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`; Test `app/test/lage.test.js`

**Interfaces:** Produces `nachAusstieg(alternativen): [{ausstieg: {id, name}, optionen: [...]}]`.
- [ ] **Step 1: Failing test** `nachAusstieg: Gruppen nach Bahnhof, früheste Ankunft zuerst`. Eingabe sind vier Optionen:
  - B mit Ankunft 150,
  - C mit Ankunft 140,
  - B mit Ankunft 130, aber anderer ID mit derselben DHID (`y_de:01:B`),
  - C mit Ankunft 160.

  Erwartet werden die Gruppen `[B: [130, 150], C: [140, 160]]`. Leere Eingabe → `[]`.
- [ ] **Step 2: Run** `cd app && node --test test/lage.test.js`. Expected: FAIL (Export fehlt).
- [ ] **Step 3: Implement** `nachAusstieg` (Vergleich mit `gleicherHalt`; Reihenfolge der Gruppen nach `ms(optionen[0].ankunft)`; innerhalb nach Ankunft).
  - Reiseseite: unter „Alternativen“ je Gruppe ein `h3` „Aussteigen in {name}“, darunter die Karten.
  - In `Alternative` ersetzt die Abfahrtszeile die bisherige Zeile „Ab … mit …“: `Ab <strong>{ausstieg.name}</strong> <Zeit plan={a0.planAb} ist={a0.ab} /> mit {a0.zug}` und für jeden weiteren Abschnitt `, dann <Zeit …/> {zug}`.
  - CSS: `h3` in der Art der vorhandenen `h2`, kleiner.
- [ ] **Step 4: Run** `cd app && node --test "test/*.test.js" && npx next build`. Expected: grün.
- [ ] **Step 5: Commit** „Alternativen mit Abfahrtszeiten, gruppiert nach Umstiegsbahnhof“.

### Task 4: Im Browser prüfen

**Files:** keine (Skript im Scratchpad)

- [ ] **Step 1:** Lokal mit PGlite: Reise Hamburg → Stuttgart anlegen und Tübingen anhängen.
  - Expected: „Hinten ändern“ statt „Danach anhängen“ und kein Entfernen-Knopf.
  - Nach „Hinten ändern“: Tübingen ist vorbelegt, die Ergebnisse stehen schon da, eine davon ist „gewählt“.
  - Eine andere Verbindung antippen: Die Reise zeigt sie, kein doppelter Zug.
- [ ] **Step 2:** „Hinten ändern“ mit „Reutlingen“.
  - Expected: Das neue Ziel ist Reutlingen.
  - Danach „Angehängtes Stück entfernen“: Die Reise ist wieder Hamburg → Stuttgart.
- [ ] **Step 3:** Alternativen mit echten Daten lassen sich lokal nur mit einer laufenden Reise zeigen. Deshalb eine Lage mit zwei Umstiegsbahnhöfen und einem verspäteten Anschluss direkt über `lageSpeichern` ablegen (Reise mit Abfahrt in 30 Minuten) und die Reiseseite öffnen.
  - Expected: zwei Gruppen „Aussteigen in …“, Abfahrtszeiten in jeder Karte, beim verspäteten Zug die Planzeit durchgestrichen.
  - Screenshots (iPhone) an den Nutzer.
