# „So funktioniert’s“ – animierte Erklärung – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine Seite `/so-gehts` erzählt in sechs animierten Story-Szenen an einer glaubwürdigen Beispielreise, was Weichenlotse leistet; sie läuft einmal nach der ersten Anmeldung und ist danach über die Einstellungen erreichbar.

**Architecture:** Ein eigenes, datenbankfreies Modul `app/lib/erklaerung/` hält die Beispieldaten, errechnet daraus mit den echten App-Funktionen (`berechne`, `kopf`, `empfehlung`, `gebuchtAnsicht` …) die Zustände jeder Szene und die Texte; eine reine Ablauf-Logik steuert Fortschritt/Pause. Eine Client-Komponente unter `app/app/so-gehts/` rendert die Szenen mit den Klassen der App und animiert nur `transform`/`opacity` per CSS-Keyframes (View Transitions mit Rückfall). Nur die Seite prüft die Anmeldung; ein Merker pro Person steuert den einmaligen automatischen Start.

**Tech Stack:** Next.js 16 App Router, React 19, plain JS ESM, CSS (keine Animationsbibliothek), node:test, Postgres/PGlite.

**Spec:** `docs/superpowers/specs/2026-12-23-erklaerung-design.md`

## Global Constraints

- Keine Animationsbibliothek, kein Video, kein Lottie, kein neues npm-Paket. Animiert werden nur `transform` und `opacity`; keine Layout-Animationen.
- Das Modul `app/lib/erklaerung/` importiert nichts aus `lib/speicher.js`, `lib/zugang.js`, `lib/quellen.js` oder `next/headers`; keine Abrufe, keine Datenbank. Nur `app/app/so-gehts/page.js` prüft die Anmeldung (`verlangt()`).
- Beispiel: wie im Abschnitt „Das Beispiel“ der Spec (überarbeitete Fassung): ICE 105 Stuttgart 14:02 → Ulm 14:58, Umstieg 12 min, RE 4 15:10 → 16:24; ICE-Verspätung noch in Stuttgart +3/+9/+17 → Puffer 9/3/−5 → knapp/gefährdet/nicht erreichbar; Zugbindung „womöglich aufgehoben – im DB Navigator prüfen“, dann per Schalter eingetragen; IC ab Stuttgart erreicht den RE 4 15:10 → 16:24; gebuchte Fahrt reißt in Ulm, nächster RE 4 16:10 → 17:24; Vergleich wie errechnet (Ziel „60 min früher“). Keine Entschädigung in Szene 6.
- Kopf, Empfehlung, Stufen, Ticketzustand und Vergleich jeder Szene werden aus den Beispieldaten mit den echten Funktionen errechnet und durch einen Test festgehalten – nie von Hand geschrieben. Ergibt die echte Funktion etwas anderes als die Spec, wird das Beispiel (Zeiten) angepasst, nicht die Logik der App; jede Anpassung steht im Bericht.
- Untertitel (wörtlich): 1 „Einmal den Kurzbefehl einrichten – dann jede Verbindung aus dem DB Navigator teilen.“ 2 „Ein Blick genügt: ein klarer Satz, was zu tun ist.“ 3 „Ehrlich, mit Trend – und woher die Angabe stammt.“ 4 „Was du mit deinem Ticket fahren darfst.“ 5 „Die App fragt nach, wenn die Daten nicht reichen.“ 6 „Hinterher siehst du, ob sich das Umplanen gelohnt hat.“ Push in Szene 3: Wortlaut wie die echte Meldung der App bei „voraussichtlich nicht erreichbar“. Rückfrage Szene 5: „Sitzt du im RE 4?“ in Ulm nach knappem Umstieg, mit den Knopftexten der echten App und „Ich bin woanders“; Szene 4 endet mit „Die nehme ich“. Abschlusskarte: „Kurzbefehl einrichten“ (→ `/kurzbefehl`), „Zu den Reisen“ (→ `/`), „Nochmal ansehen“. Eintrag in den Einstellungen: „So funktioniert’s“.
- Steuerung: Tippen rechte Hälfte → weiter, linke → zurück; Halten (≥ 250 ms) pausiert; ←/→/Leertaste/Esc; Schließen-Knopf ≥ 44 px; Wischen nach unten schließt; Seite im Hintergrund (`visibilitychange`) pausiert. Szenendauer 6–9 s.
- `prefers-reduced-motion: reduce`: keine Bewegung, jede Szene zeigt ihren Endzustand, kein automatisches Weiterlaufen.
- Barrierefreiheit: je Szene Überschrift + vorgelesener Text; Animationsteile `aria-hidden`; Fortschritt ansagbar als „Schritt N von 6“; rem-Schriftgrößen; bei großer Schrift scrollt die Szene statt abzuschneiden.
- Keine DB-Marken: DB Navigator nur stilisiert (kein Logo, keine DB-Rot-Kopie), Zugnamen Gattung+Nummer.
- Hell/Dunkel nur über vorhandene Variablen in `app/app/stil.css`; neue Klassen mit Präfix `sg-`.
- Logik/Texte der echten Reiseseite bleiben unverändert (`kopf`, `empfehlung`, `lib/melden.js`, Regeln in `lib/lage.js`).
- Commit-Trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_01VZVEASb8PnfGhmyZSRtK4t`. `app/AGENTS.md` löschen, nie committen. Tests: `cd app && node --test`; Build: `cd app && npx next build`.

## Review Focus

- Bewegung reduzieren: keine einzige Bewegung, kein Autoplay, alles lesbar.
- Schnelles Tippen (vor/zurück während einer Animation), Halten und Loslassen, Hintergrund/Vordergrund: keine hängenden Timer, kein Doppelsprung, Fortschrittsbalken stimmt.
- Große Schrift (Dynamic Type ~200 %) und 320 px Breite: nichts abgeschnitten, Szene scrollt.
- Bestandsperson mit Reisen wird nicht umgeleitet; neue Person genau einmal.
- 60 fps: keine Animation auf `width/height/top/left/box-shadow`-Layout; keine Dauerläufer außerhalb der sichtbaren Szene.

---

### Task 1: Beispielreise und Szenen-Zustände aus den echten Funktionen

**Files:**
- Create: `app/lib/erklaerung/beispiel.js`, `app/lib/erklaerung/szenen.js`, `app/lib/erklaerung/texte.js`
- Test: `app/test/erklaerung.test.js`

**Interfaces:**
- Produces:
  - `beispielReise()` → `{reise, ticket}` in derselben Form wie gespeicherte Reisen (abschnitte, planUrsprung, zielHalt, ticket mit Zugbindung).
  - `szenen()` → Array von 6 Objekten `{id: 'anlegen'|'unterwegs'|'verspaetung'|'alternativen'|'rueckfrage'|'rueckblick', titel, untertitel, sprecher, ...daten}`; `daten` enthält für jede Szene die schon errechneten Anzeigewerte, z. B. `unterwegs: {kopf, empfehlung, ampel, puffer}`, `verspaetung: {stufen: [{versp, puffer, stufe, kopf}], kurve, push}`, `alternativen: {vorher: {ticket, alternativen}, nachher: {ticket, alternativen}}`, `rueckfrage: {frage, knoepfe}`, `rueckblick: {gebucht: gebuchtAnsicht(...), tatsaechlich, vergleich}`.
  - `ERKLAERUNG_TEXTE` in `texte.js`: Titel, Untertitel, Push, Abschlusskarte, Steuer-Beschriftungen („Schließen“, „Pause“, „Schritt N von 6“).
- Consumes: `berechne` (lib/lage.js), `kopf`, `empfehlung`, `ticketAnsicht`, `alternativeZeilen`, `gebuchtAnsicht` (lib/deutung.js), `gebuchtFortfuehren`/`weiterWaehlen`/`weiterFortfuehren` (lib/gebucht.js) – mit festen, im Modul liegenden Zugläufen/Verbindungen (Form wie `zuglauf`/`verbindungen` sie liefern); `jetzt` je Szene fest.

- [ ] **Step 1: Tests** in `app/test/erklaerung.test.js`:
  - `Unterwegs: Puffer 12, Stufe sicher, kopf/empfehlung wie die App`
  - `Verspätung: +3/+9/+17 → Puffer 9/3/−5, Stufen knapp/gefaehrdet/nicht_erreichbar`
  - `Ticket: bei nicht erreichbarem Anschluss „womöglich aufgehoben … prüfen“, nach dem Schalter „von Hand eingetragen: laut Bahn aufgehoben“`
  - `Alternativen: IC ab Stuttgart vorher gesperrt, nach dem Schalter erlaubt und beste Wahl (erreicht RE 4 15:10); Regionalzug immer erlaubt`
  - `Rückfrage: ohne „Die nehme ich“ fragt die App „Sitzt du im IC …?“ (echte Knopftexte)`
  - `Rückblick: gebuchte Fahrt bricht in Ulm, weiter RE 4 16:10→17:24, tatsächlich 16:24, Vergleich wie errechnet (−60)`
  - `Modul importiert weder speicher, zugang, quellen noch next/*` (Quelltext der drei Dateien lesen und prüfen)
  - `Untertitel und Texte wörtlich`
- [ ] **Step 2:** `cd app && node --test test/erklaerung.test.js` → FAIL.
- [ ] **Step 3:** implementieren; Abweichungen der echten Funktionen vom Spec-Beispiel durch Anpassen der Beispielzeiten lösen und im Bericht nennen.
- [ ] **Step 4:** grün + volle Suite.
- [ ] **Step 5: Commit** „Erklärung: Beispielreise aus den echten Funktionen“.

### Task 2: Ablauf-Logik und Abspieler-Gerüst

**Files:**
- Create: `app/lib/erklaerung/ablauf.js`, `app/app/so-gehts/page.js`, `app/app/so-gehts/abspieler.js` (client), Szenen-Platzhalter in `app/app/so-gehts/szenen.js`
- Modify: `app/app/stil.css` (Grundgerüst `sg-*`)
- Test: `app/test/erklaerung.test.js`

**Interfaces:**
- Produces: `ablauf(zustand, ereignis) → zustand` (reiner Reducer) mit `zustand = {szene: 0..6 (6 = Abschlusskarte), laeuft: bool, pausiert: bool, seit: ms, vergangen: ms}` und Ereignissen `{typ: 'weiter'|'zurueck'|'tick'|'pause'|'fort'|'neu'|'versteckt'|'sichtbar', jetzt, dauer}`; `DAUER_MS` je Szene (6000–9000) in `ablauf.js`; `fortschritt(zustand, jetzt) → [0..1] × 6`.
- `page.js`: `verlangt()`, rendert `<Abspieler szenen={szenen()} ruhig={…} />`; Query `?zurueck=<pfad>` legt fest, wohin Schließen führt (Standard `/`; nur interne Pfade erlaubt).

- [ ] **Step 1: Tests** für `ablauf`: Autoplay springt nach `DAUER_MS` weiter; `zurueck` in Szene 0 bleibt 0 und startet neu; Pause hält `vergangen` an, `fort` setzt fort; `versteckt` pausiert, `sichtbar` setzt nur fort, wenn nicht vom Nutzer pausiert; nach Szene 5 → Abschlusskarte (6), dort kein Autoplay; `neu` → Szene 0; `fortschritt` liefert volle Segmente für vergangene Szenen; schnelles Doppel-`weiter` springt genau zwei Szenen; `zurueck`-Pfad nur intern (`/…`, nicht `//…`, nicht `http…`).
- [ ] **Step 2:** FAIL. **Step 3:** Reducer + Abspieler: Fortschrittsbalken (6 Segmente, Füllung per `transform: scaleX`), Tipp-Zonen, Halten, Tastatur, `visibilitychange`, Wischen nach unten (Pointer-Events, Schwelle ~80 px), Schließen-Knopf, `aria-live="polite"` „Schritt N von 6“, `prefers-reduced-motion` → kein Autoplay; Szenen als Platzhalter mit Titel+Untertitel; Abschlusskarte mit den drei Knöpfen.
- [ ] **Step 4:** grün + Suite + Build; Browser 390 px: Tippen/Halten/Tastatur/Wischen funktionieren, Balken stimmt.
- [ ] **Step 5: Commit** „Erklärung: Abspieler mit Fortschritt und Steuerung“.

### Task 3: Szenen 1–3 (Anlegen, Unterwegs, Verspätung)

**Files:**
- Modify: `app/app/so-gehts/szenen.js`, `app/app/stil.css`
- Test: `app/test/erklaerung.test.js` (nur, wo Logik entsteht)

**Interfaces:**
- Consumes: `szenen()[0..2]` aus Task 1, Abspieler aus Task 2 (eine Szene bekommt `{daten, aktiv, ruhig}`; Animationen starten nur, wenn `aktiv`; `ruhig` → Endzustand).
- [ ] **Step 1–3:** Szene 1: stilisierter iPhone-Rahmen (wie `.kb-geraet`), stilisierte Verbindungsansicht ohne Marke, Tipp-Ring auf „Teilen“, Share-Sheet gleitet hoch (translateY, Feder-Kurve), „Weichenlotse“ angetippt, „Reise anlegen“, dann bauen sich ICE 105 → Umstieg → RE 4 nacheinander auf. Szene 2: Reiseseite (Karten-/Ampelklassen der App) mit Kopf/Empfehlung aus `daten`, grüne Ampel, pulsierender Live-Punkt (vorhandenes `live`-Keyframe). Szene 3: Kurve zeichnet sich (nur transform/opacity: die fertige Kurve wird von einem Deckel freigegeben, der per `transform: scaleX` schrumpft), Zahl zählt +3 → +17 (Zahlenwechsel per gestaffelter opacity/translateY, keine JS-Animation pro Frame), Puffer 12→9→3→−5, Ampel grün→gelb→rot (Überblendung zweier Ebenen), Push gleitet von oben herein.
- [ ] **Step 4:** Suite + Build; Browser 390 px hell/dunkel, Video-/Bildfolgen-Aufnahme je Szene (Playwright `recordVideo` oder Screenshots alle 250 ms) in `/tmp/claude-0/s/993369073389/scratchpad/erklaerung-t3/`; reduced-motion-Screenshot je Szene.
- [ ] **Step 5: Commit** „Erklärung: Szenen Anlegen, Unterwegs, Verspätung“.

### Task 4: Szenen 4–6 (Alternativen, Rückfrage, Rückblick) und Abschluss

**Files:**
- Modify: `app/app/so-gehts/szenen.js`, `app/app/stil.css`

**Interfaces:**
- Consumes: `szenen()[3..5]`, Abspieler.
- [ ] **Step 1–3:** Szene 4: zwei Alternativkarten fahren ein (Regionalzug erlaubt, IC ab Stuttgart mit Schloss „mit deinem Ticket nicht erlaubt“); Ticket-Hinweis „womöglich aufgehoben – im DB Navigator prüfen“, ein Finger-Ring legt den Schalter um („laut Bahn aufgehoben“), das Schloss öffnet sich (Bügel `rotate`/`translate`), der IC rückt als beste Wahl nach oben (FLIP mit transform). Szene 5: Rückfrage-Karte „Sitzt du im IC …?“ mit den echten Knopftexten, darunter „Ich bin woanders“; Tipp auf „Ja, drin“ → Haken (scale), der Plan folgt dem IC. Szene 6: zwei Linien nebeneinander (gebucht mit roter Bruchstelle Ulm → RE 4 16:10 → 17:24; tatsächlich IC → RE 4 15:10 → 16:24) wachsen bis Friedrichshafen (scaleY-Deckel), der errechnete Vorsprung („60 min früher“) zählt hoch; nutzt Zeilen aus `gebuchtAnsicht`. Abschlusskarte poliert.
- [ ] **Step 4:** wie Task 3, Aufnahmen in `/tmp/claude-0/s/993369073389/scratchpad/erklaerung-t4/`.
- [ ] **Step 5: Commit** „Erklärung: Szenen Alternativen, Rückfrage, Rückblick“.

### Task 5: Einmal automatisch, und in den Einstellungen

**Files:**
- Modify: `app/lib/speicher.js` (Merker), `app/app/aktionen.js` (`einloesenAktion`), `app/app/zugang/page.js` (Eintrag „So funktioniert’s“), `app/app/so-gehts/page.js` (Merker setzen)
- Test: `app/test/speicher.test.js` bzw. `app/test/erklaerung.test.js`

**Interfaces:**
- Produces: `erklaerungGesehen(person) → Date|null`, `erklaerungMerken(person)` in `lib/speicher.js` (Tabelle oder `einstellungen`-Eintrag; Schema-Änderung idempotent wie die bestehenden `create table if not exists`); `ersteErklaerung(person) → bool` = nicht gesehen UND keine Reisen.
- [ ] **Step 1: Tests:** neue Person ohne Reisen → true; nach `erklaerungMerken` → false; Person mit Reisen und ohne Merker → false.
- [ ] **Step 2:** FAIL. **Step 3:** `einloesenAktion` leitet bei `ersteErklaerung` auf `/so-gehts?zurueck=/zugang?neu=1` (sonst wie bisher); die Seite merkt beim ersten Anzeigen; Einstellungen bekommen eine Zeile „So funktioniert’s“ (→ `/so-gehts?zurueck=/zugang`) im Stil der vorhandenen Einträge.
- [ ] **Step 4:** grün + Suite + Build; Browser: Einladung einlösen → Erklärung → Schließen landet auf `/zugang?neu=1`; zweites Mal keine Umleitung.
- [ ] **Step 5: Commit** „Erklärung: einmal nach der Einladung, danach in den Einstellungen“.

### Task 6: Feinschliff der Bewegung

**Files:**
- Modify: `app/app/so-gehts/*.js`, `app/app/stil.css`

- [ ] **Step 1:** Alle sechs Szenen hell/dunkel bei 390 px als Video aufnehmen (Playwright `recordVideo`, deviceScaleFactor 2) plus reduced-motion, 320 px und große Schrift (Root-Schrift 200 %).
- [ ] **Step 2:** Bewegungsprüfung gegen die Spec: Ruhe (nicht alles gleichzeitig), Federkurven, Timing je Szene, Lesbarkeit der Untertitel, keine Sprünge zwischen Szenen, Kontrast; Fehler beheben.
- [ ] **Step 3:** Performance-Prüfung: in den Keyframes nur `transform`/`opacity`; keine Animation außerhalb der aktiven Szene (`animation-play-state` bzw. Klasse nur bei `aktiv`).
- [ ] **Step 4:** Suite + Build.
- [ ] **Step 5: Commit** „Erklärung: Feinschliff der Bewegung“.
