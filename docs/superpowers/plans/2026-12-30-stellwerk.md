# Stellwerk, Teil 1: Kleid und Reiseseite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alle Seiten tragen die neuen Farben, die Schrift und die Formen, und die Reiseseite zeigt die Reise als Gleis mit blauen Umstiegen. Am Ende bekommt Thomas Bilder aller Zustände (Zwischenstopp).

**Architecture:**
- `lib/deutung.js` entscheidet Texte, Zeichen, Spuren und wo die Weiche liegt. Die neue reine Datei `lib/strecke.js` macht aus einer Lage eine Liste fertiger Zeilen. `app/app/strecke.js` zeichnet diese Zeilen und kennt weder Datenbank noch Sitzung.
- `lib/lage.js` bekommt ein Feld: `sonst`. Sonst ändert sich an der Rechnung nichts.
- Erfundene Reisen in `test/zustaende.js` sind zugleich Testdaten und Vorlage für die Bilder.

**Tech Stack:** Next.js 16 (App Router, Server gerendert), React 19, ein Stylesheet (`app/app/stil.css`), node:test, PGlite für die Schau, Playwright aus der Umgebung. Keine neuen Pakete.

**Spec:** `docs/superpowers/specs/2026-12-30-stellwerk-design.md` (bindend). Dieser Plan nennt, was dort offen ist, und wiederholt nur Werte, die ein Test festhält.

**Umfang:** Reihenfolge 1 und 2 der Spec, bis zum Zwischenstopp. Startseite, Rückblick, „So funktioniert’s“, PRODUCT.md, README und das Aufräumen des alten Stils bekommen danach einen eigenen Plan, weil der Zwischenstopp die Bausteine noch ändern kann. Bis dahin tragen diese drei Seiten das neue Kleid im alten Aufbau. Nichts davon geht vorher live.

## Global Constraints

- **Tests:** `cd app && node --test "test/*.test.js"`, Ausgangsstand 689 grün. **Build:** `cd app && npm run build` nach jeder Aufgabe, die JSX oder CSS ändert.
- **Unverändert:** `kopf(lage).text`, `empfehlung(lage)`, `lib/melden.js`, die Felder von `umstiegZeile` (Tests vergleichen sie mit `deepEqual`), alle vorhandenen Felder der Lage und von `planAnzeige`.
- **Wo was steht:** Texte und Entscheidungen in `lib/`, mit Tests. Seiten und Bausteine zeigen nur an.
- **Sprache:** „du“, kurze Sätze, keine Ausrufezeichen, nie „geplatzt“ in der Oberfläche.
- **Farbe:** Blau als Fläche nur für Umstiege. Grün, Gelb, Rot nur als Lampe, Rot auch als Kreuz, Prellbock und Störungstext. Immer genau eine Lampe an, das Wort steht als Text daneben.
- **Maße:** Schrift nur in rem (Ausnahme: Grundschrift 17 px, Kurven), nichts unter 0.7 rem, Tippflächen mindestens 44 px, Zeilen mindestens 52 px, Abstände auf 4 px.
- **Pfeile und ✕** sind gezeichnete Symbole, nie Schriftzeichen. Routen mit Halbgeviertstrich: „Hamburg – Konstanz“.
- **Alte Lagen:** Jede neue Funktion, die eine Lage liest, kommt in die Schleife `alte Lagen: was die Reiseseite daraus deutet` in `test/alte-lage.test.js`; ihre Texte enthalten nie `/undefined|NaN|geplatzt/`.
- **Tests anpassen, nicht löschen,** wenn sie alte Farbnamen oder Klassen festhalten.
- **Commits:** einer je Aufgabe, deutsche Betreffzeile, nur die genannten Dateien. Push auf `claude/beautiful-planck-whlimw`, kein Pull Request.

## Review Focus

- **Plan reißt nach einer Wahl noch einmal:** Man ist schon auf der rechten Spur. Der Weg bleibt rechts, der Prellbock steht links daneben, nichts springt zurück. Test in Aufgabe 6 (`zweiter_riss`).
- **Man steht am Bahnhof und wartet:** Die Lage zählt schon den nächsten Zug als aktuell. Der Umstieg, in dem man steht, bleibt trotzdem groß und blau. Test in Aufgabe 6 (`wartet`).
- **Knopf und Anker laufen ins Leere:** Nach „Zug eintippen“ ohne Treffer führt die App zu `#alternativen`. Der Anker muss da sein, auch wenn der Abschnitt sonst entfiele. Test in Aufgabe 5 (`alternativenRest`).
- **Offene Rückfrage bei gerissenem Plan:** Bis zur Antwort keine Weiche, kein Prellbock, keine Verbindung im Block, und der gefragte Umstieg trägt kein Zeichen. Test in Aufgabe 6 (`spaeterer_riss` und `verpasst`, jeweils mit offener Frage).
- **Alte oder dünne Daten:** gespeicherte Lage ohne `weiter` und `sonst`, Züge ohne Halte, Gleise oder Echtzeit. Die Strecke steht trotzdem, ohne erfundene Angaben. Tests in Aufgabe 5 und 6 (alte Lagen, `ohne_gleise`).

---

### Task 1: Erfundene Reisen und die Schau

**Files:**
- Create: `app/test/zustaende.js`, `app/test/zustaende.test.js`, `app/test/schau/server.mjs`, `app/test/schau/foto.mjs`

**Interfaces:**
- Consumes: `test/fixtures.js`; `berechne`, `uebernehmen`, `gebuchtLage` aus `lib/lage.js`; `optionInLage`, `frageSchluessel` aus `lib/rueckfrage.js`.
- Produces:
  - `ZUSTAENDE: Array<{name: string, titel: string, reise: object, lage: object|null, jetzt: number}>`. `reise` hat alles, was `reiseAnlegen` braucht (`start, ziel, abfahrt, ankunft, abschnitte, planUrsprung, startHalt, zielHalt, ticket, zustand`).
  - `zustand(name): object` liefert einen Eintrag und wirft bei unbekanntem Namen.
  - `verschieben(wert, ms): any` ist eine tiefe Kopie, in der jede ISO-Zeit um `ms` verschoben ist, auch in Schlüsseln wie `RE 2@2027-…`.
  - `node test/schau/server.mjs` schreibt `BEREIT {"sicher":"<id>",…}` und bedient Port 3100. `node test/schau/foto.mjs <zielordner> [--dunkel] [--nur a,b] [--breite 320] [--schrift 53] [--nur-pruefen]`.

Die Zustände entstehen aus den Bausteinen der vorhandenen Tests und bekommen echte Namen:
- **S** = `reise()`/`laeufe(v)` aus `fixtures.js`: A Köln Hbf, B Frankfurt(Main) Flughafen Fernbf, C Stuttgart Hbf, E Tübingen Hbf. „12 min“ heißt `laeufe(12)`, Suche `suchen(0)`, Minute 30, wenn nichts anderes dabeisteht.
- **N** = RE 5 und ICE 1 mit den Suchen vom Anfang von `plausibilitaet.test.js`: A Göttingen, B Hannover Hbf, C Berlin Hbf.
- **Zubringer:** Z Bad Cannstatt, A Stuttgart Hbf, C München Hbf. **Bus:** A bis C wie S, K Arnulf-Klett-Platz, L Schubartstr. **Drei Umstiege:** A Kiel Hbf, B Hamburg Hbf, C Berlin Hbf, D Leipzig Hbf, E Halle(Saale)Hbf.

Umbenannt wird in Reise, Läufen und Suchen, vor `berechne`. Jeder Halt bekommt ein Gleis, außer in `ohne_gleise`. Die Erwartungen sind an der heutigen Rechnung geprüft:

| Name | Woraus | Anlass | reißt | sonst |
|---|---|---|---|---|
| `abfahrt` | S, 0 min, Minute −20 | abfahrt | nein | |
| `sicher` | S, 0 min, Minute 30 | sicher | nein | |
| `knapp` | S, 10 min | knapp | nein | 5 min |
| `gefaehrdet` | S, 12 min | gefaehrdet | nein | Plan B RE 4 |
| `nicht_erreichbar` | S, 23 min | nicht_erreichbar | ja | weiter RE 4 ab C, −8 min |
| `verpasst` | S, 25 min, Minute 140, Suche ab C mit RE 4 | verpasst | ja | −10 min |
| `verpasst_nein` | S, 14 min, Minute 137, Antwort „nein“ auf RE 2 | verpasst | ja | 1 min |
| `rueckfrage` | S, 14 min, Minute 137, `zustand.fragen` mit RE 2 (`art: 'umstieg'`) | frage | nein | |
| `wartet` | S, 0 min, Minute 125 | warten | nein | `aktuell` 1 |
| `ausfall_start` | N, RE 5 fällt aus, Suche ab A mit RE 7 + ICE 1 | ausfall | ja | weiter ab A |
| `ausfall_anschluss` | S, RE 2 fällt aus | ausfall | ja | weiter RE 4 ab C |
| `halt_fehlt` | S, ICE 1 hält nicht in C, Suche ab B mit RE 9 (80 bis 230) | halt_fehlt | ja | weiter ab B |
| `vorher` | N, RE 5 +22, Suchen ab A und B | vorher | ja | weiter RE 7 + ICE 1 ab A |
| `vorher_halt` | S, 23 min, RE 9 ab B (95 bis 190), RE 4 ab C | vorher | ja | weiter RE 9 ab B |
| `nach_verpassen_frei` | N, RE 5 +22, nur Suche ab B mit ICE 3 und RE 8 | nicht_erreichbar | ja | `weiter.nachVerpassenFrei` |
| `ersetzt` | `reiseZubringer()`, 20 min, RE 8 ab A | nicht_erreichbar | ja | `weiter.ersetzt` ICE 1 |
| `keine_weiterfahrt` | S, 23 min, ohne Suchen | keine_weiterfahrt | ja | `weiter` null |
| `gewaehlt_gerissen` | nach `nicht_erreichbar` RE 4 übernommen | sicher | nein | `gebucht.fahrbar` false |
| `gewaehlt_fahrbar` | S mit Flexpreis, ICE 9 ab B übernommen | sicher | nein | `gebucht.fahrbar` true |
| `zweiter_riss` | wie `gewaehlt_gerissen`, dann 55 min, RE 6 ab C (195 bis 240) | nicht_erreichbar | ja | weiter RE 6 ab C |
| `zurueck_gebucht` | N, RE 7 + ICE 1 übernommen | abfahrt | nein | ICE 1 ist der gebuchte |
| `bus` | `reiseBus()` mit `fussDanachMin: 9` am Bus | sicher | nein | 13 min, dazu 4 min zu Fuß |
| `drei_umstiege` | RE 10, ICE 5, ICE 7, RB 8 (0–60, 80–200, 215–300, 312–350) | sicher | nein | |
| `spaeterer_riss` | dieselbe Reise, ICE 7 +20, RB 12 ab D (372 bis 410) | nicht_erreichbar | ja | Riss am dritten Umstieg |
| `ohne_gleise` | wie `knapp`, ohne Gleise | knapp | nein | |
| `vor_beobachtung` | S, `lage: null` | – | – | |
| `vor_beobachtung_problem` | S, `lage: null`, `zustand.vorabend` mit „RE 2 fällt aus“ | – | – | |

`beendet` und `Ankunft nur angenommen` aus der Spec gehören zum Rückblick und kommen im zweiten Plan dazu.

- [ ] **Step 1: Test schreiben.** `zustaende.test.js`: je Zustand Anlass, `Boolean(lage.ankunft.geplatzt)` und die Spalte „sonst“ gegen die Tabelle; kein Text `Bahnhof [A-Z]\b` in `JSON.stringify(lage)`; dazu:

```js
test('verschieben: alle Zeiten, auch in Schlüsseln, sonst nichts', () => {
	const w = {ab: '2027-02-03T12:00:00.000Z', n: 3, leer: null, f: {'RE 2@2027-02-03T12:00:00.000Z': 'nein'}};
	assert.deepEqual(verschieben(w, 60000), {ab: '2027-02-03T12:01:00.000Z', n: 3, leer: null, f: {'RE 2@2027-02-03T12:01:00.000Z': 'nein'}});
	assert.equal(w.ab, '2027-02-03T12:00:00.000Z');
});
```

- [ ] **Step 2:** `node --test test/zustaende.test.js` → FAIL (Modul fehlt).
- [ ] **Step 3: `zustaende.js` schreiben.** Für die gewählten Reisen wie in `lage.test.js` („gebuchte Verbindung nach …“): `uebernehmen`, neu rechnen, `lage.gebucht = gebuchtLage(reise, laeufeDerGebuchten, lage.plan, jetzt)`.
- [ ] **Step 4:** Derselbe Befehl → PASS.
- [ ] **Step 5: `server.mjs`.** Setzt vor jedem Import `PGLITE=speicher` und `PFORTE_TEST_USER` (nur im eigenen Prozess) und löscht `DATABASE_URL`. `globalThis.fetch` antwortet allen fremden Adressen leer, nichts verlässt die Maschine. Je Zustand `reiseAnlegen`, `reiseAendern(id, {status: 'bereit', zustand})`, `lageSpeichern`; alles so verschoben, dass `jetzt` des Zustands die aktuelle Minute ist. Die Spalte `lagen.zeit` liegt eine Stunde in der Zukunft, damit die Seite nicht neu rechnet. `erklaerungMerken` für die Testperson, dann Next im Entwicklungsmodus.
- [ ] **Step 6: `foto.mjs`.** iPhone 14 in Playwright, `locale: 'de-DE'`, `timezoneId: 'Europe/Berlin'`, vier Seiten gleichzeitig. Macht je Zustand `<name>[-dunkel][-<breite>][-<schrift>].png` über die ganze Höhe, dazu mit `--nur seiten` die übrigen Seiten (`/`, `/neu`, `/zugang`, `/kurzbefehl`, `/so-gehts`, `/status`, `/admin`, Ticket, Anhängen, Halt-Blatt, Woanders, Verlauf). `--schrift` setzt die Schriftgröße von `html`. Nach jedem Laden: Ist `scrollWidth > clientWidth`, oder ragt ein Element aus dem Bild, meldet das Skript Zustand und Element und endet mit Code 1.
- [ ] **Step 7: Laufen lassen.** Server starten, `node test/schau/foto.mjs <scratchpad>/vorher` → 27 Bilder, Code 0. Zwei davon ansehen: Sie zeigen die heutige Seite mit echten Namen.
- [ ] **Step 8: Commit** „Erfundene Reisen für Tests und Bilder“.

### Task 2: Farben und Schrift

**Files:**
- Create: `app/app/schrift/dinish-{latin,extra}-{400,600,700}.woff2`, `app/app/schrift/OFL.txt`
- Modify: `app/app/stil.css`, `app/app/layout.js`, `app/app/manifest.js`
- Test: `app/test/stil.test.js`

**Interfaces:**
- Produces: CSS-Variablen aus der Farbtabelle der Spec, dazu `--lampe-gruen`, `--lampe-gelb`, `--lampe-rot`, `--lampe-aus`, `--gehaeuse`. Schriftfamilie `DINish`.
- Übergang: Alte Namen (`--flaeche`, `--akzent`, `--sicher`, `--knapp`, `--unw` samt `-grund`, `--live`, `--glas*`, `--schatten`, `--rund`, `--plus-schein`) bleiben als Verweise auf neue, bis Teil 2 sie entfernt: Flächen auf `--grund`, Stufenfarben auf `--text`, `--unw` auf `--stoerung`, Schatten `none`. `--reihe-ziel` und `--reihe-zug` bleiben.

Die Dateien stammen aus dem Paket `dinish` (Fontsource), das schon im Scratchpad liegt. Eine Probe hat gezeigt: Mit `url('./schrift/…')` in `stil.css` legt Next sie als eigene Dateien unter `_next/static/media` ab. Das erlaubt die CSP, und der Login-Schutz nimmt den Pfad aus.

- [ ] **Step 1: Tests schreiben** in `stil.test.js`:
  - `Farben: hell und dunkel wie im Entwurf`: jeder Wert der Farbtabelle, hell aus `:root`, dunkel aus `@media (prefers-color-scheme: dark)`.
  - `Kontrast`, berechnet nach WCAG aus denselben Werten, hell und dunkel: mindestens 4.5 für `text`, `leise`, `stoerung` auf `grund` und `leiste`, `grund` auf `text`, Weiß und `umstieg-leise` auf `umstieg`; mindestens 3 für `kreuz` und `umstieg-blass` auf `umstieg`, die drei Lampen auf `gehaeuse`.
  - `Schrift: sechs eigene Dateien`: je Schnitt 400/600/700 zwei `@font-face` mit `font-display: swap` und `unicode-range`; jede genannte Datei existiert, `OFL.txt` auch; `body` beginnt seine `font-family` mit `DINish`.
  - `themeColor und Manifest sind der Grund`: `#eceeea` und `#0b0e0d` in `layout.js`, `#eceeea` in `manifest.js`.
- [ ] **Step 2:** `node --test test/stil.test.js` → die vier neuen FAIL, die alten PASS.
- [ ] **Step 3: Umsetzen.** `unicode-range` je Teil aus `400.css` des Pakets. In iOS setzt `font: -apple-system-body` auch die Familie, darum steht `font-family` an `body`, nicht nur an `html`. Zahlen mit `font-variant-numeric: tabular-nums` an `body`.
- [ ] **Step 4:** Test → PASS. `npm run build` → fehlerfrei, danach liefert `find .next/static/media -name "dinish*.woff2" | wc -l` die Zahl 6.
- [ ] **Step 5: Commit** „Stellwerk: Farben und Schrift“.

### Task 3: Formen auf allen Seiten

**Files:**
- Modify: `app/app/stil.css`, `app/app/rahmen.js`, `app/app/teile.js`, `app/app/reise/[id]/ticket/page.js`, `app/app/reise/[id]/rueckblick/page.js`, `app/app/reise/[id]/page.js`, `app/app/page.js`, `app/app/admin/page.js`, `app/app/reise/[id]/anhaengen/page.js`, `app/app/push.js`, `app/app/kurzbefehl/anleitung.js`, `app/app/zugang/codeanleitung.js` (dort nur Routen, Pfeile, Leiste, Klassen), `app/lib/deutung.js` (`woandersWahlZeile`: „, Richtung X“ statt Pfeil)
- Test: `app/test/stil.test.js`, `app/test/deutung.test.js`

**Interfaces:**
- Produces:
  - `Leiste({aktiv, gefuellt = false})` ersetzt `leise`. `gefuellt` nur auf der Startseite; sonst „+“ im Umriss mit `aria-label="Neue Reise"`.
  - `PfeilSymbol({richtung = 'rechts'|'hoch'|'runter'})`, `KreuzSymbol`, `HakenSymbol` in `rahmen.js`.
  - Klassen: `.zeile-auf` (die Zeile der Spec, für `a`, `summary` und `button`), `.hinweis-kasten` (1,5 px Umriss), `.stoerung` (Text). `.karte` bleibt als Name und verliert Fläche, Ecken und Schatten; mehrere hintereinander trennt eine Linie.
  - `Zeit`, `Abweichung`, `Versatz` ohne Farbklassen: die neue Zeit kräftig, die Planzeit durchgestrichen und leise.

- [ ] **Step 1: Tests schreiben** in `stil.test.js`:
  - `Kein Glas, keine Verläufe, Schatten nur am Blatt`: im ganzen Stylesheet kein `backdrop-filter` und kein `gradient(`, außer in Selektoren mit `kurve` oder `sg-`; `box-shadow` nur in Selektoren mit `blatt` oder als `none`.
  - `Pfeile und Kreuz sind gezeichnet`: keines der Zeichen `→ ↑ ↓ ✕ ▸ ▾` in `app/**/*.js` und `stil.css`, ausgenommen Kommentare, `neu/page.js` (Beispieltext, den der Parser liest) und bis Teil 2 `so-gehts/szenen.js` und der Rückblick. Push-Texte (`lib/vorabend.js`) bleiben, wie sie sind.
  - `Gemeinsame Maße`: `.zeile-auf` mindestens 52 px hoch, `.knopf` und `button` Ecken 8 px, `.blatt` oben 12 px.
- [ ] **Step 2:** `node --test test/stil.test.js` → die drei neuen FAIL.
- [ ] **Step 3: Umsetzen** nach „Formen“ und „Alle anderen Seiten“ der Spec: Knöpfe (Haupt, Zweit, Gefahr), Links unterstrichen, Felder auf `--leiste`, Schalter ohne Grün, Hinweise im Umriss, Fokusrahmen in Textfarbe, Leiste flach mit Balken über dem aktiven Wort, Kopfleiste deckend. Die Linie beim Scrollen kommt aus `animation-timeline: scroll()` hinter `@supports`; ohne Unterstützung steht sie immer. `scroll-padding` der `.schale` bleibt, wie der Test es festhält.
- [ ] **Step 4: Prüfen.** Alle Tests und Build grün. `foto.mjs --nur seiten`, hell und dunkel, jede Seite ansehen: nichts unlesbar, kein weißer Kasten, keine runde Glasform, Startseite und Rückblick benutzbar.
- [ ] **Step 5: Commit** „Stellwerk: Knöpfe, Zeilen und Leisten auf allen Seiten“.

### Task 4: Das Feld `sonst`

**Files:**
- Modify: `app/lib/lage.js` (um Zeile 650 bis 735)
- Test: `app/test/lage.test.js`

**Interfaces:**
- Produces: `lage.sonst: null | {optionId, bahnhof, zuege, erster: {zug, ab, planAb}, ankunft, abweichungMin, stufe, nachVerpassenFrei, ersetzt?}`, dieselbe Form wie `ankunft.planB`.

- [ ] **Step 1: Tests schreiben.** Reise und Läufe aus `fixtures.js`:

```js
test('sonst: beim Umschlagen auf gefährdet nennt Plan B denselben Zug', () => {
	const bei = (v) => berechne({reise: reise(), laeufe: laeufe(v), suchen: suchen(0), bahn: {}, verlauf: [], jetzt});
	const {sonst} = bei(11); // 4 min, knapp
	assert.deepEqual(sonst.zuege, ['RE 4']);
	assert.equal(bei(0).sonst.optionId, sonst.optionId, 'schon bei sicher');
	assert.equal(bei(12).ankunft.planB.optionId, sonst.optionId);
	assert.equal(bei(12).sonst, null, 'gefährdet: dann gilt Plan B');
	assert.equal(bei(16).sonst, null, 'nicht erreichbar: dann gilt weiter');
	assert.equal(bei(0).ankunft.planB, null);
});
```

  Dazu: `sonst: nur Züge nach dem geplanten Anschluss` (ein RE 3 ab C, Minute 128 bis 175, zusätzlich in der Suche; bei 0 min bleibt es RE 4); `sonst: nichts gefunden, nichts versprochen` (`suchen: []` → `null`); `sonst: am geschützten Anschluss auch der Fernzug` (Strecke N, pünktlich, Suche ab B mit ICE 3 und RE 8 → ICE 3, `nachVerpassenFrei` true, wie Plan B bei +7 min); `sonst: es wird nichts zusätzlich gesucht` (`planLage(…).orte` bei `sicher` ist dieselbe Liste wie vor der Änderung, Halt-IDs im Test festgeschrieben).
- [ ] **Step 2:** `node --test test/lage.test.js` → die neuen FAIL (`sonst` ist `undefined`).
- [ ] **Step 3: Umsetzen.** Die Auswahl am Umstieg (`dort`, `bequem`, `letzteKnapp`, `freiNachVerpassen`, `erlaubteWeiter`, `amBruch`) wird eine innere Funktion mit dem Index des Umstiegs als Parameter; `weiter` und `planB` benutzen sie unverändert. `sonst` ruft sie für den ersten Umstieg ab `iAktuell` auf, wenn die Reise läuft, der Plan hält und dessen `stufe` `sicher` oder `knapp` ist, und nimmt nur Optionen mit `ersterPufferMin > pufferMin` des Umstiegs.
- [ ] **Step 4:** Alle Tests → PASS, auch die 689 alten ohne Änderung.
- [ ] **Step 5: Commit** „Lage nennt die nächste Verbindung, falls ein Umstieg nicht klappt“.

### Task 5: Texte und Entscheidungen

**Files:**
- Modify: `app/lib/deutung.js`
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Consumes: `zustand(name)` (Aufgabe 1), `lage.sonst` (Aufgabe 4), `gleicheFahrt`, `gleicherHalt`.
- Produces (`Zeichen = 'gruen'|'gelb'|'rot'|'kreuz'|'haken'|null`):
  - `spuren(abschnitte, ursprung): Array<0|1>`
  - `umstiegBild(lage, i): {minuten: string|null, wort: string, zeichen: Zeichen, notiz: string|null, sprich: string}`
  - `weiterStelle(lage): null | {art: 'umstieg'|'ab'|'halt', i: number, ort: string, danachAb: number, iBruch: number, sicher: boolean, weiter: object|null, grund: string|null}`
  - `planAnzeige(lage).danach: null | {ab: number, titel: string, zuege: string[], vermerk: string}`
  - `ankunftZeilen(lage): {davor: 'frühestens'|null, zeit: string, ort: string, neben: string|null}`
  - `laufwegText(p, fahrt): string|null`, `zugVorbei(p): string`, `sonstZeile(lage): string|null`
  - `verbindungZeile(o, lage, {vorgeschlagen = false}): {hell: boolean, zeichen: Zeichen, titel: string, dann: string|null, unter: string, an: string, versatz: string, hinweis: {text: string, stark: boolean}|null}`
  - `auswege(lage): null | {titel: string, optionen: object[], vorgeschlagen: string|null}`
  - `alternativenRest(lage, {zugFehlt = null}): null | {titel: string, alternativen: object[], leer: string|null}`

- [ ] **Step 1: Tests für `spuren` und `umstiegBild`.**
  - `spuren`: `sicher` → `[0, 0]`; `gewaehlt_gerissen` → `[0, 1]`; `gewaehlt_fahrbar` → `[0, 1]` (früher ausgestiegen bleibt links); `zurueck_gebucht` → `[1, 0]`; `ursprung` fehlt → alle 0.
  - `umstiegBild`, jede Zeile der Umstiegstabelle der Spec:

| Zustand | minuten | wort | zeichen | sprich |
|---|---|---|---|---|
| `verpasst` | `10 min` | zu spät | kreuz | `10 Minuten zu spät, verpasst` |
| `verpasst_nein` | `1 min` | verpasst | kreuz | `1 Minute, verpasst` |
| Umstieg mit `bestaetigt` | `3 min` | geschafft | haken | `3 Minuten, geschafft` |
| `rueckfrage` | `1 min` | offen | null | `1 Minute, offen` |
| Anschluss abgefahren | `15 min` | vorbei | null | `15 Minuten, vorbei` |
| `ausfall_anschluss` | null | fällt aus | kreuz | `Anschluss fällt aus` |
| `ausfall_start` | null | unklar | null | `unklar` |
| `nicht_erreichbar` | `8 min` | zu spät | kreuz | `8 Minuten zu spät, voraussichtlich nicht erreichbar` |
| `halt_fehlt` | `15 min` | nicht erreichbar | kreuz | `15 Minuten, nicht erreichbar` |
| `gefaehrdet` / `knapp` / `sicher` | `3 min` / `5 min` / `15 min` | Stufenwort | rot / gelb / gruen | `5 Minuten, knapp` |

  Dazu `bus`: `notiz` beginnt mit `dazu 4 min zu Fuß`. Ein Puffer von 0 oder mehr heißt nie „zu spät“ (Schleife über alle Zustände). Steht ein Umstieg mit negativem Puffer auf „geschafft“ oder „vorbei“, ist `minuten` null: Minus wäre dort falsch, plus gelogen.
- [ ] **Step 2: Tests für `weiterStelle` und `danach`.**

| Zustand | art, i | ort | danachAb | grund | Vermerk an `danach` |
|---|---|---|---|---|---|
| `sicher`, `gefaehrdet`, `rueckfrage` | `null` | | | | `danach` null |
| `nicht_erreichbar` | umstieg, 0 | Stuttgart Hbf | 1 | null | `nur, falls du den RE 2 noch bekommst` |
| `verpasst`, `ausfall_anschluss` | umstieg, 0 | Stuttgart Hbf | 1 | null | `nicht mehr im Plan` |
| `ausfall_start` | ab, 0 | Göttingen | 0 | `RE 5 fällt aus` | `nicht mehr im Plan` |
| `halt_fehlt` | halt, 0 | Frankfurt(Main) Flughafen Fernbf | 1 | null | `nicht mehr im Plan` |
| `vorher` | ab, 0 | Göttingen | 0 | `ICE 1 in Hannover Hbf: 12 min zu spät` | `nur, falls du den ICE 1 noch bekommst` |
| `vorher_halt` | halt, 0 | Frankfurt(Main) Flughafen Fernbf | 1 | `RE 2 in Stuttgart Hbf: 8 min zu spät` | `nur, falls du den RE 2 noch bekommst` |
| `spaeterer_riss` | umstieg, 2 | Leipzig Hbf | 3 | null | `nur, falls du den RB 8 noch bekommst` |
| `keine_weiterfahrt` | umstieg, 0 | Stuttgart Hbf | 1 | null | `weiter` ist null |

  `danach.titel` ist „Danach gebucht“, wenn alle diese Züge links liegen, sonst „Danach geplant“ (`zweiter_riss`). „den“ oder „die“ folgt `woerter(zug)` in `lib/verkehr.js`; dort kommt die Wortform `den` dazu.
- [ ] **Step 3: Tests für die Texte.**
  - `ankunftZeilen`: `sicher` → `neben: 'pünktlich'`, `davor: null`; `nicht_erreichbar` → `davor: 'frühestens'`, `neben: 'geplant 16:00, +30 min'` (Uhrzeit mit `uhr(z(180))` bilden); `keine_weiterfahrt` → `zeit: 'offen'`, `neben: 'geplant …'` ohne Minuten.
  - `laufwegText`: fahrend `Nächster Halt Frankfurt(Main) Flughafen Fernbf, an …`; sonst `1 Zwischenhalt, Richtung …`; zwei Halte `ohne Zwischenhalt, Richtung …`; ohne Halte null.
  - `zugVorbei` in `wartet`: `ICE 1, an Stuttgart Hbf …, pünktlich`.
  - `sonstZeile`: `knapp` → `Sonst RE 4 um …, an …`; `rueckfrage`, `gefaehrdet`, alte Lagen → null; trägt `sonst` `ersetzt`, hängt daran `, gilt erst, wenn die Zugbindung aufgehoben ist`.
  - `auswege`: `gefaehrdet` → Titel `Falls es nicht klappt`, zuerst `planB`; `nicht_erreichbar` → `Stattdessen`, zuerst `weiter`; höchstens drei, alle mit Ausstieg am Ort der Weiche (bei `gefaehrdet` am gefährdeten Umstieg), nach der ersten nur erlaubte in der Ordnung von `lage.alternativen`; `rueckfrage`, `sicher` → null.
  - `verbindungZeile`: vorgeschlagen und erlaubt → `hell`, `unter: 'sicher, 22 min, Gleis …'`; `nach_verpassen_frei` → `hell`, Ampel, Hinweis `frei, sobald der Anschluss verpasst ist`, nirgends „nicht erlaubt“; `ersetzt` → nicht `hell`, Hinweis `stark`; nicht vorgeschlagen und gesperrt → `zeichen: null`, `unter` beginnt mit `nicht erlaubt`; ohne Gleis fehlt nur das Gleis.
  - `alternativenRest`: Was in `auswege` steht, fehlt hier, und der Titel ist „Weitere Alternativen“; ohne `auswege` „Alternativen“; nichts übrig → null; **nichts übrig, aber `zugFehlt` oder `lage.suchpause` → nicht null** (der Anker muss da sein); `rueckfrage` → `leer` gesetzt; `keine_weiterfahrt` → `leer` null, der Satz steht schon im Block.
- [ ] **Step 4:** `node --test test/deutung.test.js test/alte-lage.test.js` → die neuen FAIL.
- [ ] **Step 5: Umsetzen.** `umstiegZeile` und `umstiegBild` teilen sich eine innere Funktion, die den Fall bestimmt; so gilt überall dieselbe Reihenfolge. Fallen beide Züge aus, bleibt es wie heute bei „unklar“. `weiterStelle` geht so vor, die erste zutreffende Regel gilt:
  1. Keine Lage ohne `ankunft.geplatzt`, bei `beendet` oder offener Rückfrage: null.
  2. `iBruch`: der aktuelle Zug, wenn er ausfällt oder nicht hält; sonst der erste Umstieg ab `aktuell` mit `stufeOhneTrend ?? stufeVon(u)` gleich `nicht_erreichbar`, oder der erste spätere Zug mit `haltFehlt`.
  3. Gibt es `weiter`: ein Umstieg von `max(0, aktuell − 1)` bis `iBruch`, dessen Ankunftsort `weiter.bahnhof` ist → `umstieg`. Sonst, wenn der aktuelle Zug noch kommt und dort abfährt → `ab`. Sonst der Zug, der dort hält → `halt`, notfalls `iBruch`.
  4. Ohne `weiter`: Fällt der noch kommende Zug aus, der Umstieg davor oder `ab`; sonst der Umstieg `iBruch`, oder `halt` am letzten Halt, den der Zug noch bedient.
  5. `grund` steht, wenn die Weiche vor dem gerissenen Umstieg liegt oder der Zug vor dem Einstieg ausfällt.
- [ ] **Step 6:** Alle Tests → PASS. Neue Funktionen in die Schleife der alten Lagen aufnehmen.
- [ ] **Step 7: Commit** „Stellwerk: was Gleis, Umstieg und Ausweg sagen“.

### Task 6: Die Strecke als Daten

**Files:**
- Create: `app/lib/strecke.js`, `app/test/strecke.test.js`
- Modify: `app/test/alte-lage.test.js`

**Interfaces:**
- Consumes: alles aus Aufgabe 5, `fortschritt` aus `lib/halt.js`, `alternativeZeilen`.
- Produces: `strecke(lage, {ursprung, jetzt}): Zeile[]` und `streckeGeplant(abschnitte): Zeile[]`. Jede Zeile hat `art`, `spur: 0|1|null` (null: Hier führt kein Gleis weiter) und `blass: boolean`. Dazu je `art`:

| art | Felder |
|---|---|
| `start` | `zeit, ort, gleis, halt` |
| `zug` | `i, p, vergangen, hier: number\|null, laufweg: string\|null` |
| `umstieg` | `i, groesse: 'gross'\|'kompakt'\|'vergangen', ort, bild, an: {zeit, gleis, halt}, ab: {zeit, gleis, halt}, sonst, grund, ausweg, leer, weiche` |
| `block` | `ueberschrift: 'Umsteigen in'\|'Ab', ort, grund, ausweg, leer, weiche` |
| `weiche` | `weiche` |
| `danach` | `titel, zuege, vermerk, abschnitte: object[]` (die Züge aus `lage.plan`, zum Aufklappen) |
| `ziel` | `davor, zeit, ort, gleis, fuss: string\|null, halt` |

  - `weiche: null | {von: 0|1, nach: 0|1|null, stumpf: null|'rot'|'blass'}`. `nach: null`: Das Gleis endet hier.
  - `ausweg: null | {titel, verbindungen: Array<{o, zeile, einzelheiten}>}` mit `verbindungZeile` und `alternativeZeilen`.
  - `halt: null | {i, j}` für den Link zum Halt-Blatt, nur wenn der Zug mindestens zwei Halte kennt.

- [ ] **Step 1: Tests schreiben.** Erwartet wird die Folge der `art`, dazu Weiche und Spuren:

```js
const folge = (name) => bau(name).map((z) => z.art).join(' ');
const weichen = (name) => bau(name).filter((z) => z.weiche).map((z) => [z.art, z.weiche.von, z.weiche.nach, z.weiche.stumpf]);

test('Nach Plan: gerade durch', () => {
	assert.equal(folge('sicher'), 'start zug umstieg zug ziel');
	assert.deepEqual(weichen('sicher'), []);
	assert.deepEqual(weichen('gefaehrdet'), [], 'gefährdet reißt nicht');
	assert.deepEqual(weichen('rueckfrage'), [], 'offene Rückfrage: keine Weiche');
});
test('Riss: Weiche am Umstieg, gebuchte Züge danach in einer Zeile', () => {
	assert.equal(folge('nicht_erreichbar'), 'start zug umstieg danach ziel');
	assert.deepEqual(weichen('nicht_erreichbar'), [['umstieg', 0, 1, 'rot']]);
});
test('Besser schon vorher: eigener Block, wo man umsteigt', () => {
	assert.equal(folge('vorher'), 'start block danach ziel');
	assert.equal(folge('vorher_halt'), 'start zug block danach ziel');
	assert.deepEqual(weichen('vorher_halt'), [['block', 0, 1, 'rot']]);
});
test('Schon auf der rechten Spur und wieder gerissen: Der Weg bleibt rechts', () => {
	assert.deepEqual(weichen('zweiter_riss'), [['umstieg', 0, 1, 'rot']]);
	assert.equal(bau('zweiter_riss').at(-1).spur, 1);
});
```

  Bei `zweiter_riss` liegen Abweichung und Riss am selben Umstieg, darum `von: 0`. Ein weiterer Fall im Test (Wahl am ersten, Riss am zweiten Umstieg von `drei_umstiege`) erwartet `[1, 1, 'rot']` am zweiten.

  Dazu:
  - Offene Frage: `spaeterer_riss` mit `frage: {art: 'umstieg', zug: 'ICE 5', …}` und `verpasst` mit `frage: {art: 'weiter', zug: 'RE 4', …}` haben keine Weiche, keine Zeile `danach` und keinen `ausweg`; alle Züge des Plans stehen da.
  - `ausfall_start` → `start block danach ziel`; `keine_weiterfahrt` → Weiche `[0, null, 'rot']`, `leer` gesetzt, Ziel `offen` mit `spur: null`.
  - `gewaehlt_gerissen` → `[umstieg, 0, 1, 'rot']`; `gewaehlt_fahrbar` → `[umstieg, 0, 1, 'blass']`; `zurueck_gebucht` → `start weiche zug umstieg zug ziel` mit `[weiche, 0, 1, …]` und `[umstieg, 1, 0, null]`.
  - `ersetzt`: Zeilen nach der Weiche sind `blass`.
  - Größen: `drei_umstiege` → gross, kompakt, kompakt; `spaeterer_riss` → gross, kompakt, gross; `wartet` → der Umstieg, in dem man steht, ist `gross`, der Zug davor `vergangen`; nach der Abfahrt `vergangen`.
  - `sonst` nur am großen, nächsten Umstieg, und nur, wenn `lage.sonst.bahnhof` sein Ort ist.
  - `hier` nur beim fahrenden Zug (`sicher`: zwischen 0 und 1), sonst null.
  - Ziel: `zeit` gleich `ankunftZeilen(lage).zeit` in jedem Zustand; `bus` → `fuss: 'dann 9 min zu Fuß'`; `lage.reiseziel` geht vor.
  - `streckeGeplant`: alle Umstiege kompakt, `bild` mit `wort: 'geplant'`, `zeichen: null` und Minuten aus dem Fahrplan ohne Fußweg.
  - Alte Lagen: Folge ohne Fehler, keine Weiche nach rechts ohne bekannte Weiterfahrt, `leer` nur, wenn `alternativenLeer` etwas sagt.
- [ ] **Step 2:** `node --test test/strecke.test.js` → FAIL (Modul fehlt).
- [ ] **Step 3: Umsetzen.** Groß ist der erste Umstieg, dessen nächster Zug noch kommt oder der verpasst, ausgefallen oder gerade gefragt ist, dazu der aus `weiterStelle` und der erste gefährdete. Weichen nach einer Wahl entstehen, wo sich `spuren` ändert; ist der Umstieg dort vergangen oder gibt es keinen, steht eine Zeile `weiche` vor dem Zug.
- [ ] **Step 4:** Alle Tests → PASS.
- [ ] **Step 5: Commit** „Stellwerk: die Reise als Zeilen einer Strecke“.

### Task 7: Die Bausteine zeichnen

**Files:**
- Create: `app/app/strecke.js`, `app/app/signal.js`
- Modify: `app/app/stil.css`, `app/test/stil.test.js`

**Interfaces:**
- Consumes: `Zeile[]` (Aufgabe 6), Symbole (Aufgabe 3), `Aufklapper`, `Zeit`, `Quelle`, `Abweichung`.
- Produces:
  - `Signal({zeichen, aufBlau = false})` in `signal.js`: Ampel mit genau einer Lampe, Kreuz oder Haken, immer `aria-hidden`; `null` zeichnet nichts.
  - In `strecke.js`: `Strecke({zeilen, titel, jetzt, link = null, tendenzen = [], etikett = null, knoepfe = null})`, `Verbindung({o, zeile, einzelheiten, jetzt, knoepfe})`, `Zugzeile({p, laufweg, hier, jetzt, link, tendenzen, etikett})`, `Laufweg({halte, richtung, jetzt, haltLink, tendenzen})` (die heutige `Halteliste`). `link` ist `/reise/<id>/halt` oder null, `etikett(p)` und `knoepfe(o)` liefern fertiges JSX, etwa Formulare.
  - Kein Baustein importiert aus `lib/speicher.js`, `lib/pforte.js` oder `aktionen.js`.

- [ ] **Step 1: Tests schreiben** in `stil.test.js`: `Container Queries liegen auf der Strecke, nicht auf main` (`container-type` genau in `.strecke`, alle `@container`-Grenzen in rem); `Bausteine kennen weder Datenbank noch Sitzung` (Importe in `strecke.js` und `signal.js`); `Rinne 76 px`.
- [ ] **Step 2:** `node --test test/stil.test.js` → FAIL.
- [ ] **Step 3: Umsetzen.** Maße und Umbrüche aus der geprüften Probe:

```css
.strecke { container-type: inline-size; --rinne: 76px; --x1: 26px; --x2: 50px; --strich: 9px; }
/* unter 19rem: Gleisschilder untereinander; unter 9rem: Ampel über dem Text */
@container (max-width: 19rem) { … }
@container (max-width: 9rem) { … }
```

  - Jede Zeile zeichnet ihr Gleis mit einem Element über die volle Höhe der Rinne, gefahrener Teil in `--weg`, Punkt bei `hier`. Fußweg gepunktet. Die Weiche ist ein SVG von 76 × 64 px in eigener Zeile, der Prellbock ein Querstrich von 21 px in `--kreuz` auf Blau.
  - Zugschild und Minuten dürfen umbrechen (`overflow-wrap: anywhere`, Zeile mit `flex-wrap`): Das war die offene Stelle der Probe bei 320 px und 53 px Schrift. Satz höchstens 46 px, Ankunft höchstens 96 px mit `min(…rem, …px)`; der px-Test bekommt dafür die Ausnahme `min(`.
  - Fehlt ein Gleis, steht im Schild „–“. Fehlen beide, entfallen die Schilder, und es steht „an 21:32, ab 21:37“ (`ohne_gleise`). Kompakt fällt nur die Gleisangabe weg.
  - `<ol aria-label={titel}>`, Umstieg und Block mit `<h2>`, `bild.sprich` als `sr-only` neben den stummen Minuten. Schilder und kompakter Block sind Links zum Halt-Blatt mit `scroll={false}`. „Sonst …“ führt zu `#alternativen`.
  - `Verbindung` ist ein `<details>` mit Zeile und Einzelheiten wie die heutige Karte (`Alternative` in `reise/[id]/page.js`: Vermerke, „Nur dank … Verspätung“, `auch`, Laufweg, Quelle).
- [ ] **Step 4:** Tests und Build → grün. Gezeigt werden die Bausteine erst mit Aufgabe 8.
- [ ] **Step 5: Commit** „Stellwerk: Bausteine für Gleis, Umstieg und Ampel“.

### Task 8: Die Reiseseite

**Files:**
- Modify: `app/app/reise/[id]/page.js`, `app/app/stil.css`, `app/app/rahmen.js` (`Kopf` zeigt den Stand rechts), `app/app/teile.js`

**Interfaces:**
- Consumes: `strecke`, `streckeGeplant`, `Strecke`, `Verbindung`, `Signal`, `ankunftZeilen`, `alternativenRest`, `planAnzeige(lage).danach`.
- Produces: `Kopf({titel, zurueck, gross, stand})` mit `stand: {text, alt}`.

- [ ] **Step 1: Laufende Reise umbauen,** Reihenfolge 1 bis 11 der Spec. Dabei bleibt:
  - der Absatz mit `role="status"` in Satz und Rückfrage dasselbe Element an derselben Stelle im Baum;
  - alle Formulare und Aktionen (`antwortAktion`, `zugEintippenAktion`, `nehmenAktion`, `ohneLetzteMeileAktion`, `antwortAendernAktion`, `zurueckAktion`, Handschalter, `NeuBerechnen`) mit denselben Argumenten;
  - `id="alternativen"` an der Überschrift aus `alternativenRest`;
  - `ansicht.voll` entscheidet, ob das Ticket über der Strecke steht, sonst ist es eine Zeile darunter;
  - „Gebuchte Verbindung“ ist eine Zeile zum Aufklappen mit `Zugzeile` je Zug, den Vermerken „nicht mehr im Plan“ und „nur noch bis …“ und dem Weg zurück oder dessen Grund;
  - `lage.hinweise` stehen als `.hinweis-kasten` direkt unter der Ankunft, die Plakette dort entfällt.
- [ ] **Step 2: Vor der Beobachtung umbauen.** Mit `vorabendGilt` steht das Problem groß in `role="status"`, darunter Stand und Beginn; sonst „Die Beobachtung beginnt um …“. Die Strecke kommt aus `streckeGeplant(reise.abschnitte)`.
- [ ] **Step 3: Aufräumen.** `HaltZeile`, `Pfeil`, `Fahrt`, `Zug`, `Halteliste`, `Alternative`, `Liste` ziehen um oder entfallen. In `teile.js` bleibt, was andere Seiten benutzen.
- [ ] **Step 4: Tests und Build** → grün. `grep -n "className=\"karte" "app/reise/[id]/page.js"` → nichts.
- [ ] **Step 5: Bedienen.** Mit der Schau im Browser, je einmal: „Die nehme ich“ in `nicht_erreichbar`, „Nein“ in `rueckfrage`, ein unbekannter Zug im Eingabefeld (landet bei `#alternativen` mit Erklärung), Laufweg aufklappen und Halt-Blatt öffnen und schließen, „Zurück zur gebuchten Verbindung“ in `gewaehlt_fahrbar`. Jedes Mal passt die Seite danach zum Ergebnis, und die Konsole zeigt keinen Fehler.
- [ ] **Step 6: Commit** „Stellwerk: die Reiseseite als Gleis“.

### Task 9: Prüfung und Zwischenstopp

**Files:**
- Modify: nur, was die Prüfung an Fehlern findet, jeweils mit Test

- [ ] **Step 1: Bilder und Überlauf.** Der Server läuft, dann Bilder hell und dunkel und die Überlaufprüfung in fünf Größen:

```bash
node test/schau/foto.mjs "$ZIEL" && node test/schau/foto.mjs "$ZIEL" --dunkel
for g in "390 23" "390 33" "390 53" "320 17" "320 53"; do set -- $g; node test/schau/foto.mjs "$ZIEL" --breite $1 --schrift $2 --nur-pruefen || echo "FEHLER $g"; done
```

  Erwartet: kein `FEHLER`, beide Bilderläufe Code 0. Jedes helle Bild ansehen und gegen die Spec lesen, die dunklen mindestens für jede Art von Block.
- [ ] **Step 2: Satz und Bild vergleichen.** Je Zustand: Nennen Satz, helle Verbindung und Ziel denselben Zug und dieselbe Zeit? Leuchtet je Ampel genau eine Lampe? Steht das Wort daneben?
- [ ] **Step 3: Bedienhilfen.** Bedienhilfe-Baum von `nicht_erreichbar`, `vorher` und `drei_umstiege`: Liste „Aktueller Plan“, Umstiege als Überschriften Ebene 2, „8 Minuten zu spät, voraussichtlich nicht erreichbar“, kein Name für Zeichnungen. Tastatur: jeder Link, jede Zeile, jeder Knopf mit sichtbarem Fokus, auf Blau weiß. „Bewegung reduzieren“: nichts bewegt sich.
- [ ] **Step 4: Alles noch einmal.** `node --test "test/*.test.js"` und `npm run build` → grün.
- [ ] **Step 5: Commit und Push.**
- [ ] **Step 6: Zwischenstopp.** Thomas bekommt die Bilder aller Zustände (doppelte Auflösung), zuerst `nicht_erreichbar`, `vorher_halt`, `vorher` und `gewaehlt_gerissen` mit „Danach gebucht“, weil es davon noch kein Bild gab. Dazu ehrlich, was auffällt oder nur in Chromium geprüft ist. **Hier endet dieser Plan.** Erst wenn ihm das gefällt, folgt der Plan für Startseite, Rückblick und „So funktioniert’s“.
