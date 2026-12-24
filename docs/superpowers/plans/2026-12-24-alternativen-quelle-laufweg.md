# Alternativen: Datenquelle und Laufweg – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jede Zeit einer Alternative trägt das Zeichen ihrer Quelle, und jeder Zug einer Alternative hat einen aufklappbaren Laufweg.

**Architecture:** quellen.js behält die Halte, die v5/plan je Abschnitt liefert. lage.js gibt sie mit Quelle je Halt an die Optionen weiter, auch im Safety Net. page.js zeigt sie mit derselben Halteliste wie der Plan.

**Tech Stack:** Next.js 16, React 19, plain JS ESM, node:test.

**Spec:** docs/superpowers/specs/2026-12-24-alternativen-quelle-laufweg-design.md

## Global Constraints

- Zeichen und Texte wie im Plan: QUELLEN-Schlüssel `db`, `transitous`, `geschaetzt`, `fahrplan`; `zwischenhalteText`.
- Logik in app/lib, Texte in lib/deutung.js, Seiten zeigen nur an.
- kopf/empfehlung/lib/melden.js und die Regeln in lib/lage.js bleiben unverändert.
- `quelleAb: 'bahn'` an Optionen bleibt (Erklärung und Rückfrage lesen es).
- Ein gewählter Zug übernimmt keine Halte in die Reise (lage.js `uebernehmen` mappt Felder einzeln).

## Review Focus

- Alte gespeicherte Suchen ohne `halte`: Karte ohne Aufklapper, kein Absturz.
- Safety Net ohne Echtzeit bei Transitous: Halte nach dem Einstieg um die Bahn-Verspätung verschoben, „geschätzt“.
- Safety Net mit Echtzeit: Halte bleiben, nur die erste Abfahrt „Bahn“.
- Halt ohne eigene Echtzeit-Kennung: Kennung des Abschnitts zählt.
- Entfallender Zwischenhalt einer Alternative: markiert wie im Plan.

---

### Task 1: Halte aus der Verbindungssuche behalten

**Files:** Modify `app/lib/quellen.js` (`abschnitt`); Test `app/test/quellen.test.js`

- [ ] Test: `verbindungen()` mit einem Leg mit zwei Zwischenhalten liefert `abschnitte[0].halte` mit vier Einträgen `{id, name, planAn, an, planAb, ab, gleis, ausfall, echtzeit}` ohne `ort`, und `richtung` aus `headsign`.
- [ ] `abschnitt(l)` ergänzen: `halte` aus `[l.from, ...(l.intermediateStops ?? []), l.to]` über `halt()` ohne `ort`; `richtung: l.headsign ?? null`.
- [ ] Tests grün, Commit.

### Task 2: Quelle und Halte in den Optionen

**Files:** Modify `app/lib/lage.js` (`tafelAufVerbindungen`, `option`); Test `app/test/lage.test.js`

**Produces:** Optionsabschnitt zusätzlich `{echtzeit, verspAb, verspAn, richtung, quelle: {ab, an}, halte: [{id, name, plan, zeit, gleis, ausfall, quelle}]}`, Quellen mit den QUELLEN-Schlüsseln.

- [ ] Tests:
  - `tafelAufVerbindungen` ohne Echtzeit: `halte[0].ab` = Bahnzeit, `quelle: 'bahn'`; spätere Halte um dieselbe Verspätung verschoben, `geschaetzt: true`; `quelleAn: 'geschaetzt'`.
  - Mit Echtzeit: nur `halte[0]` geändert.
  - Option über `berechne`: Quelle je Halt (`transitous`, `fahrplan`, `db`, `geschaetzt`); `quelle.ab`/`quelle.an`; Verbindung ohne `halte` gibt `halte: []` und Quelle aus `echtzeit`.
- [ ] Implementieren; Quelle eines Halts: `quelle === 'bahn'` → `db`, `geschaetzt` → `geschaetzt`, `(h.echtzeit ?? a.echtzeit)` → `transitous`, sonst `fahrplan`. Halt-Zeile wie `strecke` in `abschnittLage` (letzter Halt Ankunft, sonst Abfahrt).
- [ ] Tests grün, Commit.

### Task 3: Anzeige

**Files:** Modify `app/app/reise/[id]/page.js`

- [ ] Halteliste aus `Zug` in eine Komponente `Halteliste({halte, jetzt, richtung, haltLink, tendenzen})` ziehen; `Zug` nutzt sie unverändert.
- [ ] `Alternative`: Kopfzeile Zeichen an jeder Abfahrt (`a.quelle?.ab`, sonst wie bisher `quelleAb === 'bahn'`); aufgeklappt je Zug Abweichung mit Zeichen oder „ohne Echtzeit“, ab/an mit Zeichen und Gleis, Halteliste ohne Links.
- [ ] `next build` und Tests grün, Seite mit Testdaten im Browser ansehen (390 px), Commit.
