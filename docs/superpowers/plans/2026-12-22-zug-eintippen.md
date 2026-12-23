# Rückfrage: anderen Zug eintippen — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In der Rückfrage-Karte einen Zug eintippen und, wenn die App ihn ab dem Bahnhof der Frage kennt, dessen Verbindung übernehmen.

**Architecture:** Reiner Abgleich in `app/lib/rueckfrage.js` (getestet), Texte in `app/lib/deutung.js`, eine neue Server-Aktion in `app/app/aktionen.js`, Formular in `app/app/reise/[id]/page.js`.

**Tech Stack:** Next.js 16 App Router, React 19, plain JS ESM, node:test.

**Spec:** `docs/superpowers/specs/2026-12-22-zug-eintippen-design.md`

## Global Constraints

- Unverändert bleiben: `kopf(lage).text`, `empfehlung(lage)`, `lib/melden.js`, Stufen, Schwellen und Regeln in `lib/lage.js`.
- Texte und Anzeige-Entscheidungen in `lib/deutung.js`, Logik in `lib/`, beides mit node:test-Tests; Seiten rendern nur.
- Server-Aktionen: `verlangt()` und `reiseLaden(id, person)` vor jedem Schreiben. Die Eingabe wird nie roh gespeichert oder in SQL verwendet.
- Tippflächen mindestens 44 px; keine px-Schriftgrößen (`test/stil.test.js`).
- Volle Suite: `cd app && node --test "test/*.test.js"`; Build: `cd app && npm run build`. `app/AGENTS.md` löschen, nie committen.
- Commit-Trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_01VZVEASb8PnfGhmyZSRtK4t`.

## Review Focus

- Der Zug, in dem man sitzt, ist am Bahnhof der Frage schon abgefahren: Er muss treffen, wenn die Suche ab diesem Bahnhof ihn kennt (Suche beginnt vor der Ankunft dort).
- Zwei Treffer gleichen Namens (Stundentakt): der mit der Abfahrt am nächsten an „jetzt“.
- Eingabe mit Sonderzeichen oder sehr lang: kein Fehler, Satz gekürzt auf 20 Zeichen, von React escaped.
- Eine Seite von vor dem Deploy sendet noch `antwort=anders` an `antwortAktion`: muss weiter wie heute funktionieren.
- Treffer auf eine nicht erlaubte Verbindung: wird übernommen wie „Trotzdem nehmen“.

---

### Task 1: Zug eintippen in der Rückfrage

**Files:**
- Modify: `app/lib/rueckfrage.js` (neue Funktionen)
- Modify: `app/lib/deutung.js` (`frageAnsicht`, neuer Satz)
- Modify: `app/app/aktionen.js` (neue Aktion `zugEintippenAktion`)
- Modify: `app/app/reise/[id]/page.js` (Formular, Satz über den Alternativen)
- Modify: `app/app/stil.css`
- Test: `app/test/rueckfrage.test.js`, `app/test/deutung.test.js`

**Interfaces:**
- Produces: `zugSchluessel(name: string) -> string[]` — normalisierte Schlüssel eines Zugnamens: alles kleingeschrieben, ohne Leerzeichen; der ganze Name, der Teil vor „(“, und die Nummer in Klammern. `'RE4 (26414)'` → `['re4(26414)', 're4', '26414']`; `'ICE 654'` → `['ice654']`.
- Produces: `zugFinden(lage, eingabe: string, jetzt: number) -> option|null` — sucht in `[...lage.alternativen, ...lage.weitere]` die Optionen, deren erster Abschnitt (`o.abschnitte[0].zug`) einen Schlüssel hat, der der normalisierten Eingabe gleicht; bei mehreren die mit `|ab − jetzt|` am kleinsten (`ab` = Abfahrt des ersten Abschnitts, Echtzeit vor Plan, wie die Optionen sie tragen). Leere Eingabe oder kein Treffer: `null`.
- Produces: `ZUG_FEHLT_TEXT(eingabe, bahnhof) -> string` in `lib/deutung.js`: `` `${kurz} fährt in keiner gefundenen Verbindung ab ${bahnhof}. Wähle unten.` `` mit `kurz` = getrimmte Eingabe, höchstens 20 Zeichen (bei Kürzung mit „…“). Ohne Bahnhof: `` `${kurz} fährt in keiner gefundenen Verbindung. Wähle unten.` ``.
- `frageAnsicht(frage)` liefert zusätzlich `feld: 'Anderer Zug, z. B. RE 4'` und `uebernehmen: 'Übernehmen'`; `anders` bleibt für alte Seiten.
- Produces: `zugEintippenAktion(id, schluessel, formular)` — Server-Aktion.

- [ ] **Step 1: Tests (rot)** in `test/rueckfrage.test.js`:
  - `zugSchluessel`: die beiden Beispiele oben; `'S 1'` → `['s1']`.
  - `zugFinden`: Lage mit Optionen erster Zug `'RE4 (26414)'`, `'ICE 654'`, `'RE4 (26416)'` (Abfahrt +60 min): Eingaben `'re 4'`, `'RE4'`, `'26414'` treffen die erste (jetzt nahe ihrer Abfahrt); `'ice654'` trifft ICE 654; bei `jetzt` nahe der zweiten RE4-Abfahrt trifft `'RE 4'` die zweite; `'26416'` trifft die zweite; `'RE 7'`, `''`, `'   '` → `null`; Optionen aus `weitere` treffen auch; eine Option mit `erlaubt: false` trifft ebenso.
  In `test/deutung.test.js`: `ZUG_FEHLT_TEXT('RE 7', 'Kassel-Wilhelmshöhe')`, Kürzung bei 25 Zeichen Eingabe, ohne Bahnhof; `frageAnsicht` liefert `feld` und `uebernehmen`.
- [ ] **Step 2:** Lauf → FAIL.
- [ ] **Step 3:** Funktionen implementieren.
- [ ] **Step 4: Aktion `zugEintippenAktion(id, schluessel, formular)`** in `app/app/aktionen.js`:
  1. `verlangt()`, `reiseLaden(id, person)`; ohne Reise → `redirect('/reise/<id>')`.
  2. Eingabe aus `formular.get('zug')`, als Text, getrimmt; länger als 40 Zeichen → abschneiden.
  3. Die Frage wie bei „Anderer Zug …“ beantworten: über `antwortFolge(fragen, schluessel, 'anders', lage)` (gilt als „nein“); ist die Folge `null` → redirect zur Reise. Antwort setzen und vermerken wie in `antwortAktion` (Vermerk mit `{anders: true}`; die Eingabe nicht vermerken).
  4. Neu rechnen (`neuRechnen(id)`), dann die frische Lage laden (wie `nehmenAktion`) und `zugFinden(lage, eingabe, Date.now())`.
  5. Treffer → `option_uebernehmen(id, reise, lage, option)` (Reise nach dem Neurechnen neu laden), redirect `/reise/<id>`.
  6. Leere Eingabe → redirect `/reise/<id>#alternativen`.
  7. Kein Treffer → redirect `/reise/<id>?zug=<encodeURIComponent(eingabe)>#alternativen`.
  Vorher prüfen und im Bericht nennen: ob die Lage nach „Nein“ die Verbindungen ab dem Bahnhof der Frage inklusive eines dort schon abgefahrenen Zugs enthält (Suche beginnt vor der Ankunft dort, `lib/runde.js` ~Z. 241) oder ob ein Filter abgefahrene Züge entfernt; wenn ja, mit kleinstem Eingriff in `zugFinden` auch die rohen Verbindungen in `reise.zustand.suchen` für diesen Bahnhof berücksichtigen, und das im Bericht begründen.
- [ ] **Step 5: Seite.** In der Rückfrage-Karte den Textknopf „Anderer Zug …“ ersetzen durch ein zweites Formular mit `action={zugEintippenAktion.bind(null, id, lage.frage.schluessel)}`: `<input name="zug" type="text" inputMode="text" autoComplete="off" autoCapitalize="characters" enterKeyHint="go" placeholder={frage.feld} aria-label={frage.feld} maxLength={40}>` und `<Knopf className="zweit">{frage.uebernehmen}</Knopf>` in einer Zeile (Feld wächst, Knopf fest), min. 44 px hoch, im Stil der bestehenden Eingabefelder (border-radius 16px). Den Suchparameter `zug` aus `searchParams` lesen; wenn gesetzt, direkt unter `<h2 id="alternativen">` einen `p.leise` mit `ZUG_FEHLT_TEXT(zug, bahnhof)` zeigen; `bahnhof` = Name des Bahnhofs der beantworteten Frage, sonst des Bruchs (`lage.verpasst?.bahnhof` o. ä.; Wahl des Umsetzers, im Bericht nennen).
- [ ] **Step 6: Browser** (Testumgebung laut Dispatch): Reise mit Rückfrage (Seed „Rückfrage: Sitzt du im RE 2?“) — (a) Feld und Knopf sichtbar, 390 px breit ohne Überlauf; (b) einen Zug eintippen, der in den Alternativen steht → Plan übernimmt ihn, Rückfrage weg; (c) Neu-Seed, „RE 99“ eintippen → Sprung zu den Alternativen mit dem Satz; (d) leeres Feld → Sprung zu den Alternativen ohne Satz. Screenshots in den Scratchpad.
- [ ] **Step 7:** Suite und Build grün.
- [ ] **Step 8:** Commit `Rückfrage: anderen Zug eintippen`.
