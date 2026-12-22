# Halt als Blatt, Zeichen an jeder Zeit, ruhige Ankunftskarte — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halt-Infos als wegwischbares Blatt über der Reise, Herkunftszeichen an jeder Zeit mit „Transitous“, zuverlässiges Aufklappen der Zwischenhalte, aufgeräumte Ankunftskarte.

**Architecture:** Anzeige-Entscheidungen in `app/lib/deutung.js` (getestet mit node:test), Seiten rendern nur. Das Blatt ist eine Next.js-Abfangroute (Parallel-Slot `@blatt` in einem neuen `app/app/reise/[id]/layout.js`), die denselben Halt-Inhalt rendert wie die volle Halt-Seite.

**Tech Stack:** Next.js 16 App Router, React 19, plain JS ESM, node:test, PGlite lokal.

**Spec:** `docs/superpowers/specs/2026-12-22-halt-blatt-design.md`

## Global Constraints

- Unverändert bleiben: `kopf(lage).text`, `empfehlung(lage)`, `lib/melden.js`, alle Stufen, Schwellen und Regeln in `lib/lage.js`, der Inhalt der Halt-Seite.
- Texte und Anzeige-Entscheidungen in `lib/deutung.js`, mit Tests in `app/test/deutung.test.js`; gespeicherte alte Lagen (`test/alte-lage.test.js`) müssen weiter durchlaufen.
- Tippflächen mindestens 44 px. Keine px-Schriftgrößen (siehe `test/stil.test.js`).
- Volle Suite: `cd app && node --test "test/*.test.js"`; Build: `cd app && npm run build`. Eine von `next` erzeugte `app/AGENTS.md` löschen, nie committen.
- Commit-Trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_01VZVEASb8PnfGhmyZSRtK4t`.

## Review Focus

- Blatt: Wisch nach unten bei gescrolltem Inhalt darf nicht schließen, sondern scrollt; erst ganz oben schließt der Wisch.
- Blatt: Direktaufruf / Neuladen von `/reise/<id>/halt/<i>/<j>` zeigt die volle Seite, nicht das Blatt über leerer Reise.
- Blatt: „Halt davor/danach“ im Blatt ersetzt, Schließen danach führt zurück zur Reise (nicht zum vorigen Halt).
- Blatt: minütliches `router.refresh()` (Auffrischen) schließt oder springt das Blatt nicht.
- Ankunftskarte: alte Lagen ohne `abweichungMin` oder mit `rechts.art === 'offen'` zeigen „geplant“ und keine falsche „pünktlich“-Angabe.

---

### Task 1: Herkunftszeichen an jeder Zeit, „Transitous“

**Files:**
- Modify: `app/lib/deutung.js` (`QUELLEN`, `QUELLEN_LEGENDE`, `quelleAmHalt`)
- Modify: `app/app/reise/[id]/halt/[i]/[j]/page.js` (Fußnote)
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Produces: `quelleAmHalt(halt, zug) -> string|null` gibt jetzt immer `halt.quelle ?? null` zurück (Signatur bleibt, damit Aufrufer unverändert bleiben).

- [ ] **Step 1: Tests anpassen (rot)**
  - `QUELLEN` → `{db: 'Bahn', transitous: 'Transitous', geschaetzt: 'geschätzt', fahrplan: 'Fahrplan'}`
  - `QUELLEN_LEGENDE` → `'Zeichen an den Zeiten: „Bahn“ ist die Prognose der Deutschen Bahn. „Transitous“ ist Echtzeit von Transitous. „geschätzt“ ist aus den Halten davor und danach gerechnet. „Fahrplan“ heißt: ohne Echtzeit. „eigene Rechnung“ hat die App selbst gerechnet.'`
  - Test umbenennen zu `quelleAmHalt: an jedem Halt`: `quelleAmHalt({quelle: 'db'}, {quelle: 'db'}) === 'db'`, `quelleAmHalt({quelle: 'db'}, {quelle: 'transitous'}) === 'db'`, `quelleAmHalt({}, {quelle: 'db'}) === null`.
  - In `alte-lage.test.js` die Zeile `assert.notEqual(quelleAmHalt(x, p), undefined, name)` ersetzen durch eine, die scheitern kann: `assert.ok(quelleAmHalt(x, p) === null || typeof quelleAmHalt(x, p) === 'string', name)`.
- [ ] **Step 2:** `cd app && node --test test/deutung.test.js` → FAIL auf den drei Tests.
- [ ] **Step 3:** Implementieren; Kommentar über `quelleAmHalt` anpassen. Fußnote der Halt-Seite: `Je Runde steht nur die beste Angabe: Bahn vor Transitous vor geschätzt vor Fahrplan.`
- [ ] **Step 4:** Volle Suite grün, `grep -rn "Echtzeit'" app/lib app/app` zeigt kein Zeichen „Echtzeit“ mehr (Wörter wie „ohne Echtzeit“ bleiben).
- [ ] **Step 5:** Commit `Herkunft an jeder Zeit, Transitous statt Echtzeit`.

### Task 2: Ruhige Ankunftskarte

**Files:**
- Modify: `app/lib/deutung.js` (`ankunftsKarte`)
- Modify: `app/app/reise/[id]/page.js` (Abschnitt `section aria-label="Ankunft"`)
- Modify: `app/app/stil.css` (`.ankunft …`)
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Produces: `ankunftsKarte(lage)` zusätzlich `geplantZeigen: boolean` und `puenktlich: boolean`. Alle bisherigen Felder bleiben unverändert.
  - `puenktlich` = `versatzMin === 0 && rechts.art !== 'offen' && rechts.zeit != null`.
  - `geplantZeigen` = `geplant != null && (rechts.art === 'offen' || rechts.zeit == null || new Date(rechts.zeit).getTime() !== new Date(geplant).getTime())`.

- [ ] **Step 1: Tests (rot)** in `deutung.test.js`, mit vorhandenen Fixtures/`berechne`-Lagen:
  - `ankunftsKarte: pünktlich ohne „geplant“` — Lage mit erwarteter Ankunft = Plan: `puenktlich === true`, `geplantZeigen === false`.
  - `ankunftsKarte: verspätet zeigt „geplant“` — erwartete Ankunft ≠ Plan: `puenktlich === false`, `geplantZeigen === true`.
  - `ankunftsKarte: offen zeigt „geplant“, nie pünktlich` — `rechts.art === 'offen'`: `geplantZeigen === true`, `puenktlich === false`.
  - In der alte-Lage-Schleife: `typeof karte.geplantZeigen === 'boolean'` und `typeof karte.puenktlich === 'boolean'`.
- [ ] **Step 2:** Lauf → FAIL.
- [ ] **Step 3:** Felder in `ankunftsKarte` ergänzen.
- [ ] **Step 4: Karte neu anordnen** (nur Reihenfolge und Klassen, Wortlaut der Inhalte bleibt):
  1. `div.kopfzeile`: links `<small>Ankunft {reise.ziel}</small>`, rechts `<small>` mit `stand.text` (Klasse `spaet`, wenn `stand.alt`). Eine Zeile, `justify-content: space-between`.
  2. `div.zeit`: wie heute „frühestens“ / Uhrzeit / „offen“, dahinter in derselben Zeile `<Versatz min={karte.versatzMin} />`, wenn `versatzMin` ≠ 0 und nicht null; `<span class="leise">pünktlich</span>`, wenn `karte.puenktlich`.
  3. `div.leise.geplant` „geplant hh:mm“ nur bei `karte.geplantZeigen` (ohne Versatz, der steht schon an der Zeit).
  4. `div.stufe`: Plakette `span.ampel.<farbe>` mit `karte.pille.wort`, dahinter `span.leise` mit `karte.pille.zusatz` (nur wenn vorhanden); linksbündig, `flex-wrap: wrap`, `gap: .4rem`, `align-items: baseline`.
  5. Danach unverändert: `unter`, `planB`, `fallsFrei`, Tendenz, `stand.fehler`.
  - CSS: `.ankunft .kopfzeile` mit `display:flex; justify-content:space-between; align-items:baseline`; nicht mehr benutzte Regeln (`.kopf-wort`, rechtsbündige Zusätze) entfernen; die Versatz-Plakette an der großen Zeit behält ihren heutigen Stil.
- [ ] **Step 5:** Suite und Build grün.
- [ ] **Step 6:** Commit `Ankunftskarte: Zeit zuerst, Stufe in einer Zeile, geplant nur bei Abweichung`.

### Task 3: Zwischenhalte klappen zuverlässig auf

**Files:**
- Create: `app/app/aufklapper.js` (Client-Komponente)
- Modify: `app/app/reise/[id]/page.js` (`details.halt.strecke` in `Zug`)
- Modify: `app/app/stil.css` (`.strecke …`)
- Modify: `app/app/rahmen.js` (nur falls ein `UnterSymbol`/Chevron-SVG dort hingehört, neben `WeiterSymbol`)

**Interfaces:**
- Produces: `Aufklapper({titel, className, children})` — `'use client'`, `useState(false)`, rendert `<div className={className}><button type="button" aria-expanded={offen} aria-controls={id} className="aufklapper">{Pfeil-SVG}{titel}</button>{offen && <div id={id}>{children}</div>}</div>`; `id` per `useId()`.

- [ ] **Step 1: Ursache nachstellen.** Mit Playwright (iPhone-Emulation, siehe Abschnitt „Prüfen im Browser“ unten) auf einer Reise mit Zwischenhalten den Pfeil und den Text von „N Zwischenhalte“ antippen; außerdem nach dem Öffnen `router.refresh()` abwarten (oder die Seite per Auffrischen neu rendern lassen). Ergebnis (greift / greift nicht, schließt beim Auffrischen ja/nein) in den Bericht.
- [ ] **Step 2:** `Aufklapper` bauen und `details.halt.strecke` damit ersetzen; die Liste `<ol>` bleibt wie sie ist. Der Button ist die ganze Zeile (`width:100%`, `min-height:44px`, links ausgerichtet, Farbe `var(--akzent)`, ohne Rahmen/Hintergrund), Pfeil-SVG 18–20 px, dreht sich bei `aria-expanded="true"` um 90° (bei `prefers-reduced-motion` ohne Übergang). Die alten `.strecke summary`-Regeln entfernen, die `.strecke ol/li`-Regeln bleiben.
- [ ] **Step 3:** Im Browser prüfen: Tipp auf Pfeil und auf Text öffnet/schließt; nach einem Auffrischen bleibt die Liste offen.
- [ ] **Step 4:** Suite und Build grün.
- [ ] **Step 5:** Commit `Zwischenhalte: ganze Zeile klappt auf, Zustand bleibt beim Auffrischen`.

### Task 4: Halt als Blatt

**Files:**
- Create: `app/app/reise/[id]/halt/[i]/[j]/inhalt.js` (Server-Komponente `HaltInhalt`)
- Modify: `app/app/reise/[id]/halt/[i]/[j]/page.js` (nutzt `HaltInhalt`)
- Create: `app/app/reise/[id]/layout.js` (`{children, blatt}`)
- Create: `app/app/reise/[id]/@blatt/default.js` (`return null`)
- Create: `app/app/reise/[id]/@blatt/(.)halt/[i]/[j]/page.js` (Blatt-Variante)
- Create: `app/app/blatt.js` (Client-Komponente)
- Modify: `app/app/stil.css` (`.blatt …`)
- Test: `app/test/stil.test.js` nur falls neue Regeln dort geprüfte Muster berühren

**Interfaces:**
- Produces: `HaltInhalt({id, i, j, alle, imBlatt}) -> JSX|null` — lädt wie heute (`verlangt`, `reiseLaden`, `letzteLagen`, `haltRunden`, `haltVerlauf`) und rendert alles zwischen Kopf und Leiste der heutigen Seite (Unterzeile, Stand-Karte, Verlauf, Abfragen, Nachbarn). Gibt bei fehlendem Halt `null` zurück; die Aufrufer entscheiden (volle Seite: `redirect`, Blatt: nichts). Der Haltname wird für den Titel gebraucht: entweder `HaltInhalt` rendert den Titel selbst als `<h1 id={titelId}>` wenn `imBlatt`, oder eine kleine Hilfsfunktion `haltDaten(id, i, j, person)` liefert `{h, p, lage}` für beide — Wahl des Umsetzers, eine Datenquelle.
- Produces: `Blatt({titelId, children})` — `'use client'`.
  - Öffnet ein `<dialog className="blatt" aria-labelledby={titelId}>` per `showModal()` in `useEffect`.
  - `cancel`-Event (Escape) und Tipp auf den Rand (Klick, dessen `target` das `dialog` selbst ist) und Knopf „Schließen“ rufen `router.back()`.
  - Wischen: Pointer-Events auf dem Griff und dem Inhalt; ein Zug nach unten verschiebt das Blatt nur, wenn der scrollende Inhalt `scrollTop === 0` hat; loslassen über ein Viertel der Höhe oder mit schnellem Wisch → `router.back()`, sonst zurückfedern.
  - Beim Aushängen `dialog.close()`.
- Nachbar-Links im Blatt behalten `replace` (wie heute); „alle zeigen“ / „nur Änderungen“ ebenso.

- [ ] **Step 1:** `HaltInhalt` aus der heutigen Seite herauslösen; volle Seite rendert `Auffrischen`, `Kopf`, `HaltInhalt`, `Leiste` und ist sichtbar unverändert (Browser-Vergleich vorher/nachher).
- [ ] **Step 2:** `layout.js` mit `{children}{blatt}` und `@blatt/default.js`. Build grün, Reiseseite unverändert.
- [ ] **Step 3:** Abfangroute `@blatt/(.)halt/[i]/[j]/page.js`: `<Blatt titelId=…><h1 id=…>{Haltname}</h1><HaltInhalt … imBlatt /></Blatt>`. `Blatt` mit `showModal`, Griff, Knopf „Schließen“ (oben rechts, 44 px).
- [ ] **Step 4: CSS.** `.blatt` unten verankert, volle Breite (max. Breite wie `.schale`), Höhe bis 85dvh, obere Ecken gerundet wie Karten, Hintergrund `var(--grund)`, Inhalt scrollt in sich (`overflow-y:auto; overscroll-behavior:contain`), Griff 36×5 px mittig; `::backdrop` abgedunkelt; Hochfahren per `@keyframes` von `translateY(100%)`, unter `prefers-reduced-motion: reduce` ohne Animation; `padding-bottom` mit `env(safe-area-inset-bottom)`.
- [ ] **Step 5: Im Browser prüfen** (iPhone-Emulation):
  - Tipp auf „ab …“, „an …“ und einen Zwischenhalt öffnet das Blatt, die URL ist `/reise/<id>/halt/<i>/<j>`, die Reise ist dahinter sichtbar.
  - Escape, Tipp auf den Rand, Knopf „Schließen“, `page.goBack()` und ein simulierter Wisch nach unten (Touch/Pointer von Griff 300 px nach unten) schließen; URL wieder `/reise/<id>`.
  - Inhalt hinunterscrollen, dann kleiner Wisch nach unten: Blatt bleibt offen.
  - „Halt danach“ wechselt im Blatt; danach Schließen → Reise.
  - Direktaufruf der Halt-URL zeigt die volle Seite.
  - Keine Konsolenfehler, kein waagrechter Überlauf.
- [ ] **Step 6:** Suite und Build grün.
- [ ] **Step 7:** Commit `Halt als Blatt von unten, wegwischbar`.

## Prüfen im Browser

Lokale Testumgebung (vom Controller vorbereitet, Pfade im Dispatch): PGlite-Datenbank mit Beispielreisen, Dev-Server `PGLITE=<db> ZUGANGSCODES=thomas:<code> npx next dev -p <port>`, Cookie `zugang=<code>`. Playwright ist vorinstalliert (`require('playwright')`, `chromium.launch()`), iPhone-Größe 390×844. Den Dev-Server, den man selbst startet, per PID wieder beenden.
