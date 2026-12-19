# Admin- und Statusseite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin-Rolle über `ADMIN`, Seite `/admin` (Kurzbefehl-Link, Personen, Reisen, Verbrauch) und Seite `/status` (Live-Prüfung der Quellen und des Takts), beide nur für Admins.

**Architecture:** Reine Rechenteile in `lib/` mit node:test, Datenbankabfragen in `lib/speicher.js`, Seiten als Server-Komponenten in `app/admin` und `app/status`. Der Kurzbefehl-Link wandert von der Variable in die Tabelle `einstellungen`.

**Tech Stack:** Next.js 16 (App Router, Server Actions), Postgres (Neon, lokal PGlite), node:test.

**Spec:** `docs/superpowers/specs/2026-12-19-admin-status-design.md`

## Global Constraints
- Admin ist, wessen Personenname in `ADMIN` steht (Komma-Liste, Groß/Klein egal, Leerzeichen egal). Ohne `ADMIN` gibt es keinen Admin.
- Für Nicht-Admins antworten `/admin` und `/status` mit 404, `/api/stand` mit 403.
- Kurzbefehl-Link nur im Format `https://www.icloud.com/shortcuts/<Buchstaben/Ziffern>`, gespeichert unter `einstellungen.kurzbefehl`.
- Keine Codes, Schlüssel oder Token-Hashes auf den Seiten.
- Takt gilt als gesund, wenn er höchstens 10 Minuten her ist; ohne aktive Reise ist ein alter Takt kein Fehler.

## Review Focus
- `ADMIN` mit Leerzeichen oder anderer Schreibweise („ Thomas “) → trotzdem Admin. Test in Task 1.
- Leeres Feld beim Speichern des Links → Link entfernt, Seite zeigt wieder die Anleitung. Test in Task 1.
- Eine Quelle hängt → Prüfung bricht nach Zeitlimit ab und zeigt rot, die Seite lädt trotzdem. Test in Task 3.
- Takt nie gelaufen (kein Eintrag) bei aktiver Reise → rot mit „noch nie“. Test in Task 3.
- Charlotte ruft `/api/stand` auf → 403 statt fremder Reisen. Prüfung in Task 4.

---

### Task 1: Admin-Rolle und Kurzbefehl-Link
**Files:** Create `lib/admin.js`, Modify `lib/kurzbefehl.js`, `lib/speicher.js`, Test `test/admin.test.js`
**Interfaces:** Produces `istAdmin(person: string|null, liste = process.env.ADMIN): boolean`, `verlangtAdmin(): Promise<string>` (notFound sonst), `pruefeLink(roh: string): string|null|false` (null = leer, false = ungültig), `kurzbefehlLink(): Promise<string|null>`, `einstellungSchreiben(name, wert)`, `einstellungLoeschen(name)`.
- [ ] Tests: `istAdmin('thomas', ' Thomas , charlotte')` true; `istAdmin('x', '')` false; `istAdmin(null, 'thomas')` false; `pruefeLink('')` null; `pruefeLink(' https://www.icloud.com/shortcuts/abc123 ')` gibt getrimmten Link; `pruefeLink('https://example.com')` false.
- [ ] Implementieren, Tests grün, Commit.

### Task 2: Abfragen für die Admin-Seite
**Files:** Modify `lib/speicher.js`, Test `test/speicher.test.js` (PGLITE=speicher)
**Interfaces:** Produces `personenUebersicht(): [{person, reisen, passkeys, geraete, zuletzt}]`, `alleReisen(limit=30): [{id, person, start, ziel, abfahrt, status, gelesenVon, runden, letzte, luecken}]`, `offeneEinladungen(): [{person, von, gueltigBis}]` plus `einladungLoeschen(person)`, `claudeGelesen(): number`.
- [ ] Test: zwei Reisen zweier Personen anlegen, eine Lage speichern; `personenUebersicht` liefert beide mit `reisen = 1`, `alleReisen` liefert `runden = 1` für die eine.
- [ ] Implementieren, Tests grün, Commit.

### Task 3: Statusprüfung
**Files:** Create `lib/status.js`, Modify `app/api/takt/route.js` (schreibt `einstellungen.takt` = ISO-Zeit), Test `test/status.test.js`
**Interfaces:** Produces `taktUrteil(letzter: string|null, aktiv: number, jetzt = Date.now()): {ok: boolean, text: string}`, `mitFrist(name, fn, ms = 8000): Promise<{name, ok, ms, text}>`, `pruefen(): Promise<Array<{name, ok, ms, text}>>`.
- [ ] Tests: `taktUrteil(null, 1)` → ok false, Text enthält „noch nie“; vor 3 min mit aktiv 1 → ok; vor 20 min mit aktiv 1 → nicht ok; vor 20 min mit aktiv 0 → ok; `mitFrist` mit hängender Funktion und 50 ms → ok false, Text „keine Antwort nach …“.
- [ ] Implementieren (Datenbank, Transitous `haltSuchen('Hamburg Hbf')`, OpenBoards `tafel`, Claude nur „Schlüssel da/fehlt“, Push-Schlüssel, Takt), Tests grün, Commit.

### Task 4: Seiten und Aktionen
**Files:** Create `app/admin/page.js`, `app/admin/formulare.js`, `app/status/page.js`; Modify `app/aktionen.js`, `app/zugang/page.js`, `app/kurzbefehl/page.js`, `app/api/stand/route.js`, `app/stil.css`, `README.md`
**Interfaces:** Consumes Tasks 1–3. Produces `kurzbefehlLinkAktion(vorher, formular)`, `einladungLoeschenAktion(person)`.
- [ ] Einstellungen zeigen für Admins „Admin“ und „Status“; Kurzbefehl-Seite liest `await kurzbefehlLink()`; `/api/stand` 403 für Nicht-Admins.
- [ ] Build, Screenshots als Admin und als Nicht-Admin (404), Commit.
