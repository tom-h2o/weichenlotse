# Reiseseite: Handeln im Moment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Reiseseite setzt die P1- und P2-Befunde der Designkritik um:
- die Handlung direkt unter dem Satz, ein leises „+“ in der Leiste, eine einklappende Ticketkarte und „verpasst“ nur einmal;
- eine Seite ohne Widersprüche;
- eine Rückfrage, die sich nicht vertippen und zurücknehmen lässt;
- nicht erlaubte Züge als eigene Gruppe;
- die übrigen P2-Befunde.

**Architecture:**
- Neue reine Funktionen in `lib/deutung.js` liefern jeden Text und jede Anzeigeentscheidung; `app/app/reise/[id]/page.js` zeigt sie nur an.
- `lib/lage.js` bekommt drei Felder (`ticket.zielErreicht`, Option `seit`, Halt `an`), `lib/rueckfrage.js` und `lib/speicher.js` das Zurücknehmen einer Antwort.
- Einziger neuer Client-Baustein ist `app/app/knopf.js` (`useFormStatus`).
- `kopf(lage).text` und `empfehlung(lage)` bleiben wörtlich, wie sie sind (Push und Rückblick lesen sie).

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19 (`useFormStatus`), node:test, Postgres (Neon, lokal PGlite). Keine neuen Abhängigkeiten.

**Spec:** `docs/superpowers/specs/2026-12-22-reiseseite-moment-design.md`

## Global Constraints

- **Tests:** `cd app && node --test "test/*.test.js"`. Der Speichertest läuft mit PGlite (`test/speicher.test.js` setzt `PGLITE` selbst). Vor dem ersten Lauf ohne `node_modules` einmal `npm ci`.
- **Build:** `cd app && npm run build` ohne Fehler nach jeder Aufgabe, die JSX oder CSS ändert.
- **Wo was steht:** Texte und Anzeigeentscheidungen stehen in `lib/deutung.js` mit Tests in `test/deutung.test.js`. `page.js`, `teile.js` und `rahmen.js` zeigen nur an.
- **Texte:** „du“, kurze Sätze, keine Ausrufezeichen, nie „geplatzt“. Wörtliche Texte aus der Spec unverändert übernehmen, mit typografischen Anführungszeichen und „…“.
- **Unverändert:**
  - `kopf(lage).text`, `empfehlung(lage)` und `lib/melden.js`;
  - Stufen, Schwellen und Rechenregeln in `lib/lage.js`.
- **Client:** Alles bleibt auf dem Server gerendert. Neu auf dem Client ist nur `app/app/knopf.js`.
- **Gemeinsamer Wartetext:** „Wird gespeichert …“.
- **Alte Lagen:** Gespeicherte Lagen ohne die neuen Felder müssen sich anzeigen lassen. Jede Aufgabe, die eine Deutungsfunktion hinzufügt, nimmt sie in die Schleife `alte Lagen: was die Reiseseite daraus deutet` in `test/alte-lage.test.js` auf. Ihre Texte dürfen nicht `/undefined|NaN|geplatzt/` enthalten.
- **Angepasste Tests:** Bestehende Tests, deren Erwartung einem hier geänderten Text widerspricht, werden in der Aufgabe angepasst, die ihn ändert. Die Aufgabe nennt sie; alle anderen bleiben grün. Ausgangsstand: 285 Tests grün.
- **Commits:** einer je Aufgabe, deutsche Betreffzeile.

## Review Focus

- **Alte Lagen:** Eine gespeicherte Lage von vor dem Umbau (ohne `seit`, ohne `halte[].an`, Frage ohne `ab`, Ticket ohne `zielErreicht`, Plan B ohne `erster`) erzeugt keinen Fehler und keine Texte mit „undefined“. Tests: Aufgaben 1–8, je in `test/alte-lage.test.js`.
- **Lange Bahnhofsnamen:** Bei „Frankfurt (Main) Hbf“ trägt die Plakette nur das Stufenwort, der Name steht in der Zeile darunter. Test in Aufgabe 8.
- **Schwellen der Ticketkarte:** Der Versatz am Ticketziel von genau 14 bleibt eingeklappt, bei 15 ist die Karte voll. Bei `pruefen` (ab 20 laut Rechnung) ist sie voll. Test in Aufgabe 2.
- **Offene Rückfrage:** Es gibt keinen Knopf oben. Die Leerzeile verweist auf die Frage, und die Ankunft steht unter Vorbehalt. Tests in Aufgabe 1 und Aufgabe 4.
- **Ändern nach Planübernahme:** „Ändern“ auf eine Antwort, die einen Plan übernommen hat („Ja“ auf die Weiterfahrt), wird verweigert und nicht angeboten. Test in Aufgabe 6.

---

## Paket 1: Handeln im Moment

### Task 1: Handlung unter dem Satz, leises Plus, „verpasst“ einmal (F7, F13, F22)

**Files:**
- Create: `app/app/knopf.js`
- Modify: `app/lib/deutung.js`, `app/app/reise/[id]/page.js`, `app/app/rahmen.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Produces:
  - `handlung(lage): {optionId: string, zug: string, text: string} | null` in `lib/deutung.js`; `text = `${zug} nehmen``.
  - `Knopf({children, className?, name?, value?, warten = 'Wird gespeichert …'})` in `app/app/knopf.js` (`'use client'`):
    - Rendert `<button>`, gesperrt, solange `useFormStatus().pending`.
    - Zeigt `warten` und `aria-busy`, wenn `pending && (!name || data?.get(name) === value)`.
  - `Leiste({aktiv, leise = false})`: Mit `leise` ist der rechte Platz `<Link href="/neu" className="rund glas" aria-label="Neue Reise"><PlusSymbol /><Wartet /></Link>`.

- [ ] **Step 1: Failing tests** in `test/deutung.test.js`
  - `handlung: verpasst`: Lage aus `empfehlung: Anschluss verpasst` → `deepEqual(handlung(l), {optionId: l.ankunft.weiter.optionId, zug: 'RE 4', text: 'RE 4 nehmen'})`.
  - `handlung: nicht erreichbar und Ausfall`: `lageMit(reise(), laeufe(16))` → `text === 'RE 4 nehmen'`. Die Lage aus `empfehlung: eigener Zug fällt aus, man sitzt schon darin` → `text === 'RE 4 nehmen'`.
  - `handlung: schneller`: `lageMit(reise(true, 'flexpreis'), laeufe(0))` → `zug === 'ICE 9'`, `optionId` = `id` der ICE-9-Option in `l.alternativen`.
  - `handlung: keine` → `null` für
    - `lageMit(reise(), laeufe(0))` (sicher);
    - `laeufe(12)` (gefährdet);
    - die verpasste Lage mit `frage: {text: 'Sitzt du im RE 4?'}`;
    - `lageMit(reise(false), laeufe(16), sucheQ22())` (IC 7 erst nach verpasstem Anschluss frei);
    - die verpasste Lage mit `alternativen: []` und `weitere: []`.
  - In `test/alte-lage.test.js` die Schleife um `handlung(l)` erweitern: wirft nicht. `handlung(alte.verpasst) === null`, weil die alte Lage die Weiterfahrt nicht als Feld kennt.
- [ ] **Step 2:** `node --test test/deutung.test.js test/alte-lage.test.js` → die neuen Tests scheitern, weil `handlung` fehlt.
- [ ] **Step 3: Implementieren** `handlung` in `lib/deutung.js`.
  - Anlass aus `empfehlung(lage).anlass` ∈ `['verpasst', 'ausfall', 'nicht_erreichbar', 'schneller']`.
  - Option: bei `schneller` `schnellsteAlternative(lage)`, sonst die Option zu `lage.ankunft.weiter?.optionId`. Nachschlagen über `optionInLage` aus `lib/rueckfrage.js`.
  - Nur wenn `erlaubt === true`.
  - `zug` ist `abschnitte[0].zug` der Option.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite und Rahmen**
  - `knopf.js` anlegen.
  - Unter `p.empfehlung-text` (nicht in der Rückfrage-Form): `<form action={nehmenAktion.bind(null, id, h.optionId)}><Knopf className="breit">{h.text}</Knopf></form>`.
  - Die Zeile `lage.ankunft.hinweis` und die rote Karte `lage.verpasst` entfernen.
  - Beide `<Leiste aktiv="reisen" />` der Reiseseite bekommen `leise`.
  - CSS: `.empfehlung form { margin-top: .75rem; }`.
- [ ] **Step 6:** `npm run build` fehlerfrei. `grep -n "ankunft.hinweis\|lage.verpasst &&" "app/app/reise/[id]/page.js"` findet nichts. Alle Tests grün.
- [ ] **Step 7: Commit** „Reiseseite: Handlung unter dem Satz, leises Plus, verpasst nur einmal“.

### Task 2: Ticketkarte klappt ein, Ticketziel erreicht, Werte mit Ort (F8, F14, F15; wahlweise F29, F30)

**Files:**
- Modify: `app/lib/lage.js`, `app/lib/deutung.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`
- Test: `app/test/lage.test.js`, `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Produces:
  - `berechne(...).ticket.zielErreicht: boolean` = `!ticketBisZiel && (iTicketEnde >= 0 ? plan[iTicketEnde].status === 'fertig' : hinterTicketziel)`.
  - `ZUGBINDUNG_NAH_MIN = 15` und `ticketAnsicht(lage): {voll: boolean, zeile: string, zielErreicht: boolean}` in `lib/deutung.js`.
  - `zugbindungZeilen(lage)` → `{deine: {label, min, wert}, bahn: {label, min, wert}, erklaerung}`. `deine.label = `Am Ticketziel ${t.ziel}``. `wert`: über 0 `+N von 20 min`; sonst `${versatz(min)} min`; `null` → `liegt nicht vor`.

- [ ] **Step 1: Failing tests**
  - `lage.test.js` `Ticketziel erreicht`: `reise()` (Ticket bis C), `laeufe(0)`. Bei `jetzt = Date.parse(z(125))` ist `ticket.zielErreicht === true`, bei `jetzt` (z(30)) `false`. `reise(false)` bei z(125) → `false`.
  - `deutung.test.js` `ticketAnsicht`, mit der Lage `l = lageMit(reise(), laeufe(0))` und `t = (x) => ({...l, ticket: {...l.ticket, ...x}})`:
    - `ticketAnsicht(l)` → `{voll: false, zeile: 'Zugbindung gilt', zielErreicht: false}`.
    - `eigeneVersp: 12` → `zeile === 'Zugbindung gilt · am Ticketziel +12 von 20 min'`, `voll === false`.
    - `eigeneVersp: 14` → `voll === false`; `15` → `true`. `eigeneVersp: 3, bahnVersp: 16` → `true`.
    - `zustand: 'pruefen'` und `'eigene'` → `{voll: true, zeile: 'Zugbindung womöglich aufgehoben'}`. `'aufgehoben'` → `{voll: true, zeile: 'Zugbindung aufgehoben'}`.
    - `zustand: 'flex'` → `{voll: false, zeile: 'Flexpreis: keine Zugbindung'}`.
    - `zielErreicht: true, ziel: 'Bahnhof C'` → `{voll: false, zielErreicht: true, zeile: 'Ticketziel Bahnhof C erreicht. Den Rest der Reise deckt dieses Ticket nicht ab.'}`.
  - Test `zugbindungZeilen` anpassen:
    - `deine.label === 'Am Ticketziel Bahnhof E'`;
    - `deine.wert` bei `min` 12, 0, −2 und `null` → `'+12 von 20 min'`, `'±0 min'`, `'−2 min'`, `'liegt nicht vor'`;
    - `bahn.wert === '+3 von 20 min'` im Fall `mitBahn`.
  - `alte-lage.test.js`: `ticketAnsicht(l)` in die Schleife aufnehmen. Ohne `zielErreicht` gilt `zielErreicht === false`.
- [ ] **Step 2:** Tests laufen lassen → die neuen scheitern.
- [ ] **Step 3: Implementieren.**
  - `zielErreicht` im `ticket`-Objekt von `berechne`.
  - `ticketAnsicht`: `voll` bei `pruefen`/`aufgehoben` oder bei `gilt` mit `Math.max(eigeneVersp ?? −∞, bahnVersp ?? −∞) >= ZUGBINDUNG_NAH_MIN`. `zielErreicht` geht vor allen anderen Zuständen. `ticketZustand` behandelt `eigene` wie `pruefen`.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite**
  - Die Zeilenfolge kommt aus `ticketAnsicht`.
  - Voll: die Karte wie heute an ihrer Stelle, `zeile` als `<strong>`.
  - `zielErreicht` oder Flexpreis: eine `div.karte` mit `zeile`, ohne Schalter.
  - Sonst eingeklappt: `<details className="karte ticket">` mit `<summary>{zeile}</summary>`. Darin Grund, `dl.werte` (aus `wert`), Erklärung und Handschalter.
  - Alles, was nicht voll ist, steht nach `Gebucht` und vor `Einstiege`, unter der Überschrift „Ticket“.
  - CSS: Pfeil ▸/▾ der Zusammenfassung wie `details.weitere`, `min-height: 44px`.
  - Wahlweise F30: `bahn.min == null` → Feld weglassen, leise „Bahn-Prognose fehlt“.
  - Wahlweise F29: Grundtext in `lage.js` auf „Kurz davor: +{n} Minuten, ab +20 wird die Zugbindung aufgehoben“. `melden.js` prüft weiter `startsWith('Kurz davor')`; den Test anpassen, der den Text festhält.
- [ ] **Step 6:** `npm run build` fehlerfrei, alle Tests grün.
- [ ] **Step 7: Commit** „Ticketkarte: eine Zeile, voll nur wenn es zählt; Ticketziel erreicht“.

## Paket 2: Stimmig und ehrlich

### Task 3: Aktueller Plan zeigt, was gilt (F6, F16; wahlweise F28, F37)

**Files:**
- Modify: `app/lib/deutung.js`, `app/app/teile.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Produces in `lib/deutung.js`:
  - `STUFE_PILLE = {sicher: 'sicher', knapp: 'knapp', gefaehrdet: 'gefährdet', nicht_erreichbar: 'nicht erreichbar', unbekannt: 'unklar'}`. `teile.js` exportiert `STUFE_KURZ` als diesen Wert weiter.
  - `umstiegZeile(lage, i): {text: string, wort: string, farbe: string, notiz: string|null}`, für den Umstieg `lage.plan[i].umstieg`.
  - `planAnzeige(lage): {bruch: number|null, abschnitte: Array<{imPlan: boolean, vermerk: string|null, fahrt: boolean}>, vorschlag: string|null}`.
- Produces in `teile.js` / `page.js`:
  - `Umstieg({u, zeile = null})` nutzt `zeile`, wenn gegeben; sonst das heutige Verhalten (gebuchte Verbindung).
  - `Zug({..., imPlan = true})`: Ohne Plan kein „unterwegs“.

- [ ] **Step 1: Failing tests**
  - `umstiegZeile: verpasst`: verpasste Lage `v` (wie `empfehlung: Anschluss verpasst`, Puffer −10) → `deepEqual(umstiegZeile(v, 0), {text: '−10 min', wort: 'verpasst', farbe: 'unbekannt', notiz: null})`. Ein negativer Puffer steht mit U+2212.
  - `umstiegZeile: geschafft, offen, vorbei, Vorhersage`:
    - Umstieg mit `bestaetigt: true` → `wort 'geschafft'`, `notiz 'laut deiner Antwort'`.
    - `{...l, frage: {art: 'umstieg', zug: 'RE 2'}}` mit `plan[1].status 'läuft'` → `wort 'offen'`, `notiz 'Rückfrage oben'`.
    - Sicherer Umstieg mit `plan[1].status 'läuft'` → `wort 'vorbei'`, `farbe 'unbekannt'`.
    - `laeufe(12)` → `{text: '3 min', wort: 'gefährdet', farbe: 'unwahrscheinlich', notiz: '(eigene Rechnung)'}`.
  - `planAnzeige: verpasst dämpft die Züge danach`: `v` → `bruch === 0`, `abschnitte[1]` `{imPlan: false, vermerk: 'nicht mehr im Plan', fahrt: false}`, `vorschlag === `Vorgeschlagen: RE 4 ab Bahnhof C ${uhr(z(165))}, an ${uhr(z(210))} · noch nicht gewählt``.
  - `planAnzeige: nur errechnet nicht erreichbar dämpft nichts`: `laeufe(16)` → `bruch === null`, alle `imPlan`, `vorschlag === null`.
  - `planAnzeige: Plan hält`: `laeufe(0)` → `fahrt` nur beim Abschnitt mit `status 'läuft'` und ohne `ausfall`.
  - `alte-lage.test.js`: `planAnzeige(l)` und `umstiegZeile(l, 0)` in die Schleife.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.**
  - Bruchstelle `k`: der erste Abschnitt ab `lage.aktuell` mit einer dieser Bedingungen:
    - `p.umstieg?.verpasst || p.umstieg?.ausfall`, oder
    - `p.haltFehlt`, oder
    - (`k === aktuell` und `p.ausfall && !p.haltFehlt`).
  - Keine Bruchstelle bei `lage.beendet`. Abschnitte `> k` sind nicht im Plan.
  - `vorschlag` nur mit Bruchstelle und `lage.ankunft.weiter`.
  - `umstiegZeile` prüft in der Reihenfolge der Spec-Tabelle (F16). „vorbei“ heißt `plan[i + 1].status !== 'kommt'`.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite**
  - Der Plan liest `planAnzeige`.
  - Gedämpfte Abschnitte stehen in `div.nicht-im-plan` mit `div.vermerk`, ohne `Fahrt` und ohne ihre Umstiege.
  - `vorschlag` als `p.vorschlag` direkt nach dem Umstieg der Bruchstelle. CSS: gestrichelter Rand `1.5px dashed var(--linie)`, `border-radius: 12px`. `.nicht-im-plan` und `.vermerk` auch außerhalb von `.gebucht` gültig machen.
  - `Umstieg` bekommt `zeile={umstiegZeile(lage, i)}`.
  - F28 fällt mit weg: „Anschluss ist abgefahren“ erscheint im aktuellen Plan nicht mehr.
  - Wahlweise F37: `.fahrt-punkt` mit `var(--live)` und `var(--flaeche)` statt fester Farben.
- [ ] **Step 6:** `npm run build` fehlerfrei, alle Tests grün.
- [ ] **Step 7: Commit** „Aktueller Plan: Züge nach dem Riss gedämpft, vergangene Umstiege mit Ausgang“.

### Task 4: Alternativen ehrlich: Leerzeile, eigene Ankunft, Ziel und Einheit (F5, F19, F20, F21)

**Files:**
- Modify: `app/lib/lage.js`, `app/lib/halt.js`, `app/lib/deutung.js`, `app/app/reise/[id]/page.js`
- Test: `app/test/lage.test.js`, `app/test/halt.test.js`, `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Produces in `lib/lage.js`:
  - Optionen in `alternativen` und `weitere` tragen `seit: iso|null`, das `seit` aus `option(..., seit)`.
  - Einträge in `plan[i].halte` tragen `an: iso`, die Ankunft an diesem Halt: `h.an ?? h.planAn ?? zeit`.
- Produces in `lib/halt.js`: `fortschritt(halte, jetzt).naechster = {name, zeit}`. Gewählt wird der erste Halt mit `ms(h.an ?? h.zeit) > jetzt`, `zeit = h.an ?? h.zeit`. `anteil` und `striche` bleiben.
- Produces in `lib/deutung.js`:
  - `alternativenLeer(lage): string|null`.
  - `ankunftsKarte(lage).unter`: bei `lage.frage?.art === 'umstieg'` und nicht gerissen `falls du im ${lage.frage.zug} sitzt`.
  - `ALT_GEFUNDEN_MIN = 10` und `alternativeZeilen(o, lage): {an: string, versatzMin: number|null, details: string, eigen: string}`.

- [ ] **Step 1: Failing tests**
  - `lage.test.js` `Option am Bahnhof, an dem man steht, trägt seit`: `reise()`, `laeufe(25)`, Suche ab C (`zeit z(139)`, RE 4 165 → 210), `jetzt = Date.parse(z(150))` → die RE-4-Option hat `seit === z(145)`. Bei `jetzt` z(30) haben die Optionen `seit === null`.
  - `lage.test.js` `Halte tragen ihre Ankunft`: `laeufe(0)` → `plan[0].halte[1].an === z(60)` (Abfahrt dort z(62)).
  - `halt.test.js` `nächster Halt nennt die Ankunft`: Halte mit `an` vor `zeit` → `naechster.zeit === an`. Ohne `an` (alte Lage) → `zeit` wie bisher.
  - `deutung.test.js` `alternativenLeer`:
    - `lageMit(reise(), laeufe(0))` (nur ICE 9, gesperrt) → `'Keine schnellere Verbindung. Du bist richtig unterwegs.'`;
    - Flexpreis → `null`;
    - `lageMit(reise(), laeufe(16), [])` → `'Keine Weiterfahrt gefunden.'`;
    - `{...l, inGefahr: true, alternativen: [gesperrteOption]}` → `'Keine erlaubte Weiterfahrt gefunden.'`;
    - `{...l, frage: {art: 'umstieg', zug: 'RE 2', text: 'Sitzt du im RE 2?'}}` → `'Erst die Frage oben beantworten, dann rechnet die App weiter.'`.
  - `deutung.test.js` `ankunftsKarte: Vorbehalt während der Rückfrage`: `laeufe(12)` mit Frage `umstieg`/`RE 2` → `unter === 'falls du im RE 2 sitzt'`. Mit `art: 'weiter'` → `unter` wie ohne Frage.
  - `deutung.test.js` `alternativeZeilen`, ICE 9 aus `lageMit(reise(), laeufe(0))`:
    - `an === `an Bahnhof E ${uhr(z(150))}``, `versatzMin === −30`;
    - `details === '15 min Puffer'`;
    - `eigen === `Eigene Ankunft in Bahnhof B: ${uhr(z(60))}``.

    Abwandlungen:
    - `{...o, stufe: 'knapp', letzte: true}` → `details` endet auf `' · letzte gefundene Verbindung heute'`;
    - `{...o, letzte: true}` mit `stufe 'sicher'` → ohne;
    - `{...o, zusatzUmstiege: 2}` → enthält `'2 zusätzliche Umstiege'`;
    - Lage mit `zeit: z(45)` → `details` endet auf `` ` · gefunden um ${uhr(z(30))}` ``, mit `zeit: z(39)` ohne;
    - `{...o, seit: z(145), ausstieg: H('C')}` → `eigen === `In Bahnhof C seit ${uhr(z(145))}``.
  - `alte-lage.test.js`: `alternativenLeer(l)` und `alternativeZeilen(o, l)` für jede Option in die Schleife.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.**
  - `alternativenLeer`:
    - Bei `lage.frage` der Satz zur Frage.
    - Sonst zählen nur Optionen mit `erlaubt`. Ist eine da → `null`.
    - In Gefahr (`lage.inGefahr ?? lage.ankunft.geplatzt`) je nachdem, ob es nicht erlaubte gibt.
    - Sonst „Du bist richtig unterwegs“.
  - `alternativeZeilen`:
    - Ziel ist `lage.plan.at(-1)?.nach?.name`.
    - `versatzMin` ist `o.versatzMin ?? minuten(o.ankunft, lage.ankunft.plan)`.
    - Die Teile von `details` in der Reihenfolge der Spec (F20) mit `' · '` verbinden.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite.**
  - `Alternative` zeigt `an` und `<Versatz min={versatzMin} />` statt Uhrzeit und `versatz()`, dazu die `details`-Zeile und `eigen`.
  - Die Leerzeile kommt aus `alternativenLeer`.
  - `Fahrt` zeigt „nächster Halt <strong>{name}</strong>, an {uhr}“.
- [ ] **Step 6:** `npm run build` fehlerfrei, alle Tests grün.
- [ ] **Step 7: Commit** „Alternativen: eigene Ankunft stimmt, Ziel und Einheit, keine Gewissheit während der Rückfrage“.

## Paket 3: Fehler vermeiden

### Task 5: Rückfrage: getrennte Knöpfe, Wartezustand, Zusammenhang (F2, F4, F17; wahlweise F39)

**Files:**
- Modify: `app/lib/rueckfrage.js`, `app/lib/deutung.js`, `app/app/aktionen.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`
- Test: `app/test/rueckfrage.test.js`, `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Consumes: `Knopf` (Task 1).
- Produces:
  - `offeneFrage(...)` → `{schluessel, art, zug, bahnhof, ab, text}`. `ab` ist eine ISO-Zeit: bei `umstieg` die Abfahrt laut Plan dieser Runde, sonst die gemerkte.
  - `frageAnsicht(frage): {text, kontext: string|null, ja: 'Ja, drin', nein: string, anders: 'Anderer Zug …'}` in `lib/deutung.js`. `bahnhof` darf ein String oder ein `{name}` sein.
  - `antwortAktion(id: string, schluessel: string, formular: FormData)` liest `formular.get('antwort')` (`ja`|`nein`|`anders`). Der Rest bleibt wie heute über `antwortFolge`.

- [ ] **Step 1: Failing tests**
  - `rueckfrage.test.js` `offeneFrage nennt die Abfahrt`: der bestehende Fall mit offener Frage nach RE 2 → `ab` = `ab` von RE 2 im übergebenen `plan`. Bei `art 'weiter'` → das gemerkte `ab`.
  - `deutung.test.js` `frageAnsicht`, Frage nach einem Umstieg (`{art: 'umstieg', zug: 'RE 2', bahnhof: 'Bahnhof C', ab: z(135), text: 'Sitzt du im RE 2?'}`) → `deepEqual`:
    ```
    {text: 'Sitzt du im RE 2?',
     kontext: `RE 2 ist um ${uhr(z(135))} abgefahren, der Umstieg war unsicher. Mit deiner Antwort rechnet die App weiter.`,
     ja: 'Ja, drin', nein: 'Nein, noch in Bahnhof C', anders: 'Anderer Zug …'}
    ```
  - Frage nach der Weiterfahrt (`{art: 'weiter', zug: 'RE 4', ab: z(165)}`) → `kontext === `Nach dem verpassten Anschluss war RE 4 um ${uhr(z(165))} die Weiterfahrt. Mit deiner Antwort rechnet die App weiter.``.
  - Ohne `ab` → `'RE 2 ist abgefahren, der Umstieg war unsicher. Mit deiner Antwort rechnet die App weiter.'` bzw. `'Nach dem verpassten Anschluss war RE 4 die Weiterfahrt. Mit deiner Antwort rechnet die App weiter.'`.
  - `bahnhof: {name: 'Bahnhof C'}` → `nein === 'Nein, noch in Bahnhof C'`; `bahnhof: null` → `'Nein'`.
  - `alte-lage.test.js`: `frageAnsicht({art: 'umstieg', zug: 'RE 2', text: 'Sitzt du im RE 2?'})`, die alte Form ohne `ab`, enthält kein „undefined“.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren** `ab` in `offeneFrage` und `frageAnsicht`. `antwortAktion` auf FormData umstellen.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite.**
  - Die Rückfrage steht in `div.karte.frage` (F39): Frage, leise `kontext`, dann **ein** `<form action={antwortAktion.bind(null, id, frage.schluessel)}>` mit
    - `div.antworten`: `<Knopf name="antwort" value="ja">` und `<Knopf className="zweit" name="antwort" value="nein">`,
    - darunter `<Knopf className="textknopf" name="antwort" value="anders">`.
  - CSS:
    - `.antworten { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }`;
    - `.textknopf { background: none; border: 0; box-shadow: none; color: var(--akzent); min-height: 44px; margin-top: 12px; }`;
    - Knöpfe in `.antworten` dürfen umbrechen (`white-space: normal`).
  - F4: `Knopf` auch für „Die nehme ich“ und „Zurück zur gebuchten Verbindung“.
- [ ] **Step 6:** `npm run build` fehlerfrei. Im Dev-Server: eine Antwort tippen, alle drei Knöpfe sind gesperrt und der gedrückte zeigt „Wird gespeichert …“. Alle Tests grün.
- [ ] **Step 7: Commit** „Rückfrage: Ja und Nein getrennt, mit Grund, mit Wartezustand“.

### Task 6: Rückfrage-Antwort ändern (F3)

**Files:**
- Modify: `app/lib/speicher.js`, `app/lib/rueckfrage.js`, `app/lib/deutung.js`, `app/app/aktionen.js`, `app/app/reise/[id]/page.js`, `app/app/reise/[id]/rueckblick/page.js`
- Test: `app/test/speicher.test.js`, `app/test/rueckfrage.test.js`, `app/test/deutung.test.js`

**Interfaces:**
- Consumes: `Knopf` (Task 1), `frageSchluessel`.
- Produces:
  - `antwortLoeschen(id, schluessel): Promise` in `lib/speicher.js`. SQL: `fassung = fassung + 1`, `zustand = zustand || jsonb_build_object('antworten', coalesce(zustand->'antworten', '{}'::jsonb) - $2::text)`. Eigene Funktion, weil `reiseAendern` die Antworten der Datenbank behält.
  - `aenderbar(fragen, antworten, schluessel): boolean` in `lib/rueckfrage.js`: Frage und Antwort existieren, und `art === 'umstieg'` oder die Antwort ist `'nein'`.
  - `antwortZeile(zustand, lage): {schluessel, text, aendern: boolean} | null` in `lib/deutung.js`.
  - `antwortAendernAktion(id, schluessel)` in `aktionen.js`. Protokoll `antwort-zurueck` `{schluessel, zug}`. Rückblick-Text „Rückfrage: Antwort zu {zug} zurückgenommen“.

- [ ] **Step 1: Failing tests**
  - `speicher.test.js` `Antwort zurücknehmen lässt die anderen stehen`: `antwortSetzen(id, 'RE 2@x', 'ja')`, `antwortSetzen(id, 'RE 4@y', 'nein')`, `antwortLoeschen(id, 'RE 2@x')` → `antworten` deepEqual `{'RE 4@y': 'nein'}`. Danach schreibt `reiseAendern` mit einer alten Kopie (`antworten` beider) → `RE 2@x` bleibt gelöscht.
  - `rueckfrage.test.js` `aenderbar`, mit `fragen = {a: {art: 'umstieg'}, w: {art: 'weiter'}}`:
    - `antworten {a: 'ja', w: 'ja'}` → `a` true, `w` false;
    - `{w: 'nein'}` → true;
    - unbekannter Schlüssel → false;
    - keine Antwort → false.
  - `deutung.test.js` `antwortZeile`, mit `zustand = {fragen: {k: {art: 'umstieg', zug: 'RE 2', ab: z(135)}}, antworten: {k: 'ja'}}` und einer Lage, deren `plan[1]` RE 2 mit `status 'läuft'` ist:
    - → `{schluessel: 'k', text: 'Du sitzt im RE 2.', aendern: true}`;
    - `'nein'` → `'Du bist nicht im RE 2.'`;
    - RE 2 `fertig` → `null`;
    - `lage.frage` gesetzt → `null`.

    Bei der Weiterfahrt:
    - `{art: 'weiter', zug: 'RE 4', ankunft: z(210)}` mit `'ja'` und RE 4 im Plan, `läuft` → `aendern === false`;
    - mit `'nein'`, RE 4 nicht im Plan, `lage.zeit` z(150) → `{text: 'Du bist nicht im RE 4.', aendern: true}`;
    - `lage.zeit` z(215) → `null`.

    Zwei Antworten → die mit der späteren `ab`.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.**
  - `antwortZeile` sucht unter den beantworteten Fragen die, deren Zug noch nicht angekommen ist:
    - Bei einer Frage nach einem Umstieg muss der Zug im Plan stehen und darf nicht `fertig` sein.
    - Bei einer Frage nach der Weiterfahrt: steht ihr Zug im Plan, darf er nicht `fertig` sein; sonst `lage.zeit` vor `ankunft`.
    - `aendern` kommt aus `aenderbar`.
  - `antwortAendernAktion`:
    - `verlangt`, `reiseLaden`;
    - ohne `aenderbar(reise.zustand.fragen, reise.zustand.antworten, schluessel)` nur `redirect`;
    - sonst `antwortLoeschen`, `vermerken`, `neuRechnen`, `redirect(`/reise/${id}`)`.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite.**
  - Unter dem Satz und dem Knopf aus Task 1 steht `p.antwort-zeile.leise` mit `text`.
  - Bei `aendern` dazu `<form action={antwortAendernAktion.bind(null, id, z.schluessel)}><Knopf className="textknopf">Ändern</Knopf></form>`.
  - Die Seite übergibt `reise.zustand`.
  - Rückblick: Eintrag `'antwort-zurueck'` im Ereignistext.
- [ ] **Step 6:** `npm run build` fehlerfrei, alle Tests grün.
- [ ] **Step 7: Commit** „Rückfrage: Antwort ändern“.

## Paket 4: Nicht erlaubte Züge

### Task 7: Erlaubte zuerst, „Nur ohne Zugbindung“ (F9, F10, F11; wahlweise F32, F33)

**Files:**
- Modify: `app/lib/deutung.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Consumes: `alternativeZeilen` (Task 4), `STUFE_PILLE` (Task 3), `nachAusstieg` aus `lib/lage.js`.
- Produces:
  - `GESPERRT_TITEL = 'Nur ohne Zugbindung'`.
  - `nachErlaubnis(liste): {erlaubt: Option[], gesperrt: Option[]}`. `erlaubt` behält die Ordnung, `gesperrt` ist nach `ankunft` geordnet.
  - `alternativeZeilen(o, lage)` zusätzlich:
    - `pillen: Array<{text, farbe}>`;
    - `grund: string|null`;
    - `knopf: {text, zweit: boolean}`;
    - `ausstieg: string|null` (nur gesperrt: `` `Aussteigen in ${o.ausstieg.name}` ``).

- [ ] **Step 1: Failing tests**
  - `nachErlaubnis: sichere Reise`: `l = lageMit(reise(), laeufe(0))` → `erlaubt` leer, `gesperrt` = `['ICE 9']` (nach erstem Zug).
  - `alternativeZeilen: nicht erlaubt`, ICE 9 aus `l`:
    - `pillen` deepEqual `[{text: 'nicht erlaubt', farbe: 'unbekannt'}, {text: 'sicher', farbe: 'unbekannt'}]`;
    - `grund === 'Mit diesem Ticket nicht erlaubt: Zugbindung gilt'`;
    - `knopf` deepEqual `{text: 'Trotzdem nehmen (Ticket gilt nicht)', zweit: true}`;
    - `ausstieg === 'Aussteigen in Bahnhof B'`.
  - `alternativeZeilen: erlaubt`, RE 4 aus `l.weitere`:
    - `pillen` deepEqual `[{text: STUFE_PILLE[stufeVon(o)], farbe: o.ampel}]`;
    - `grund === null`;
    - `knopf` deepEqual `{text: 'Die nehme ich', zweit: false}`;
    - `ausstieg === null`.

    Mit `vermerk 'x'` und `erlaubt true` → `grund === 'x'`.
  - `nachErlaubnis: erst nach verpasstem Anschluss frei`: `lageMit(reise(false), laeufe(16), sucheQ22())` → IC 7 in `gesperrt`, `grund` endet auf `'frei, sobald der Anschluss verpasst ist'`.
  - `alte-lage.test.js`: `nachErlaubnis` und die neuen Felder von `alternativeZeilen` in die Schleife.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren** in `lib/deutung.js`. Gesperrt: beide Pillen mit `farbe 'unbekannt'`.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite.**
  - Eine Hilfskomponente `Liste({optionen})` in `page.js` nutzt `nachErlaubnis`. Sie zeigt erlaubte in `nachAusstieg`-Gruppen. Gibt es gesperrte, folgt `<h3>{GESPERRT_TITEL}</h3>` mit den gesperrten Karten ohne Gruppen.
  - Ablauf unter „Alternativen“: `Liste(alternativen)`, wobei die Leerzeile (`alternativenLeer`) zwischen erlaubten und gesperrten steht. Dann „Alle Verbindungen anzeigen“ mit `Liste(weitere)`.
  - `Alternative`:
    - Pillen aus `pillen`.
    - `grund` als erste Zeile unter dem Kopf.
    - Gesperrt: `ausstieg` vor der Zugzeile; die Uhrzeit trägt `.gesperrt .gross { color: var(--leise); font-weight: 600; }`.
    - Knopf `<Knopf className={knopf.zweit ? 'breit zweit' : 'breit'}>`.
  - Wahlweise F32: Summary „Weitere Verbindungen ({n})“.
  - Wahlweise F33: Klappzeichen nach unten, offen 180° gedreht.
- [ ] **Step 6:** `npm run build` fehlerfrei, alle Tests grün.
- [ ] **Step 7: Commit** „Alternativen: erlaubte zuerst, nicht erlaubte unter „Nur ohne Zugbindung““.

## Paket 5: Übrige P2

### Task 8: Ankunftskarte: kurze Plakette, Plan B als Zug, Stand, Ansage (F1, F12, F18, F25; wahlweise F31, F34)

**Files:**
- Modify: `app/lib/deutung.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Produces:
  - `kopfKurz(lage): {wort: string|null, zusatz: string|null, farbe: string}`; `ankunftsKarte(lage).pille = kopfKurz(lage)`. `kopf` und `kopfKurz` teilen eine interne Auswahl; `kopf(lage).text` bleibt wörtlich.
  - `ankunftsKarte(lage).planB`: `Falls es nicht klappt: ${erster.zug} um ${uhr(erster.ab)}, an ${uhr(ankunft)} (${versatz})`. Ohne `planB.erster` der bisherige Text.
  - `STAND_ALT_MIN = 7` und `standZeile(zeit: iso, jetzt: number, fehler: string|null): {text: string, alt: boolean, fehler: string|null}`. `fehler` lautet dann `'Neuere Daten ließen sich gerade nicht laden.'`, nie der rohe Text.

- [ ] **Step 1: Failing tests**
  - `kopfKurz`:
    - `laeufe(12)` → `{wort: 'Anschluss gefährdet', zusatz: 'in Bahnhof C · eigene Rechnung', farbe: 'unwahrscheinlich'}`;
    - `laeufe(0)` → `{wort: 'Anschluss sicher', zusatz: null, farbe: 'sicher'}`;
    - verpasst → `{wort: 'Anschluss verpasst', zusatz: 'in Bahnhof C', …}`;
    - eigener Zug fällt aus → `wort 'ICE 1 fällt aus'`, `zusatz null`;
    - Halt fehlt → `{wort: 'ICE 1 hält nicht', zusatz: 'in Bahnhof C · laut Bahn'}`;
    - Direktfahrt → `wort null`.
  - `kopfKurz: langer Bahnhofsname`: `laeufe(16)`, Umstiegsbahnhof umbenannt in „Frankfurt (Main) Hbf“ → `wort === 'Anschluss voraussichtlich nicht erreichbar'`, `zusatz === 'in Frankfurt (Main) Hbf · eigene Rechnung'`.
  - Die bestehenden `kopf`-Tests bleiben unverändert grün.
  - `ankunftsKarte: gefährdet` anpassen: `planB === `Falls es nicht klappt: RE 4 um ${uhr(z(165))}, an ${uhr(z(210))} (+30)``. Neuer Fall: `planB` ohne `erster` → `` `Falls es nicht klappt: frühestens ${uhr(z(210))} (+30)` ``.
  - `standZeile`:
    - `(z(30), Date.parse(z(36)), null)` → `{text: `Stand ${uhr(z(30))}`, alt: false, fehler: null}`;
    - bei z(38) → `alt true`;
    - mit `fehler 'ECONNRESET'` → `fehler === 'Neuere Daten ließen sich gerade nicht laden.'`.
  - `alte-lage.test.js`: `kopfKurz(l)` und `ankunftsKarte(l).planB` in die Schleife.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren** in `lib/deutung.js`.
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite.**
  - Kopfzeile: `<small>Ankunft {ziel} · <span className={alt ? 'spaet' : ''}>{text}</span></small>`.
  - Rechts die Plakette mit `wort`, darunter `div.leise` mit `zusatz`.
  - CSS: `.ankunft .kopfzeile .ampel { white-space: normal; text-wrap: balance; }`.
  - Die alte Zeile „Stand …, neuere Daten …“ wird `fehler`, nur wenn gesetzt. `ALT_MS` in `page.js` entfällt.
  - F25: Empfehlung und Rückfrage in **einem** `div.empfehlung` (bei Frage zusätzlich `frage`). Sein erstes Kind ist immer `<p className="empfehlung-text" role="status">` mit Satz oder Frage. Knöpfe, Zusatz und Antwortzeile folgen danach.
  - Wahlweise F34: `section` mit `aria-label` „Empfehlung“ und „Ankunft“.
  - Wahlweise F31: bei Versatz 0 nur „geplant {uhr}“.
- [ ] **Step 6:** `npm run build` fehlerfrei, alle Tests grün.
- [ ] **Step 7: Commit** „Ankunftskarte: kurze Plakette, Plan B mit Zug, Stand oben, Empfehlung wird angesagt“.

### Task 9: Halte als große Zeilen, Quellen in Worten (F23, F24; wahlweise F27, F36)

**Files:**
- Modify: `app/lib/deutung.js`, `app/app/teile.js`, `app/app/layout.js`, `app/app/reise/[id]/page.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`

**Interfaces:**
- Produces in `lib/deutung.js`:
  - `QUELLEN = {db: 'Bahn', transitous: 'Echtzeit', geschaetzt: 'geschätzt', fahrplan: 'Fahrplan'}`.
  - `QUELLEN_LEGENDE` mit dem Text der Spec (F24), wörtlich.
  - `quelleAmHalt(halt, zug): string|null`: `halt.quelle`, wenn sie von `zug.quelle` abweicht, sonst `null`.
- Produces in `teile.js`: `Quelle({q})` liest `QUELLEN` und rendert ohne `title`.

- [ ] **Step 1: Failing tests**
  - `QUELLEN` deepEqual wie oben. `QUELLEN_LEGENDE` gleich dem Text der Spec.
  - `quelleAmHalt({quelle: 'db'}, {quelle: 'transitous'}) === 'db'`; gleiche Quelle → `null`.
  - Wahlweise F27: `zwischenhalteText(1, null) === '1 Zwischenhalt'`, `zwischenhalteText(3, 'Köln') === '3 Zwischenhalte, Richtung Köln'`.
- [ ] **Step 2:** Tests scheitern.
- [ ] **Step 3: Implementieren.**
- [ ] **Step 4:** Tests grün.
- [ ] **Step 5: Seite und Fußzeile.**
  - `layout.js`: `QUELLEN_LEGENDE` vor „Alle Angaben ohne Gewähr.“.
  - In `Zug` sind die Zeilen „ab“, „an“ und jede Zwischenhalt-Zeile bei vorhandenem `href` ein `<Link className="haltzeile">` mit dem Inhalt der Zeile und `<WeiterSymbol />` am Ende. Ohne `href` bleibt es Text. `HaltName` entfällt.
  - CSS:
    - `.haltzeile { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 44px; color: inherit; text-decoration: none; }`;
    - Pfeil 16 px in `var(--leise)`.
    - `.haltlink` entfernen.
  - Zwischenhalte zeigen `Quelle` nur mit `quelleAmHalt(h, p)`.
  - Wahlweise F36: `.strecke summary` und `details.gebucht > summary` `min-height: 44px`.
- [ ] **Step 6:** `npm run build` fehlerfrei. `grep -n "title=" app/app/teile.js` findet bei `Quelle` nichts mehr. Alle Tests grün.
- [ ] **Step 7: Commit** „Halte als große Zeilen, Quellen in Worten mit einer Erklärung“.

### Task 10: Dynamic Type und Fokus unter den Leisten (F26, F41)

**Files:**
- Modify: `app/app/stil.css`
- Create: `app/test/stil.test.js`

**Interfaces:**
- Produces: CSS-Regeln, die `test/stil.test.js` liest.
  - `html { font-size: 17px; font: -apple-system-body; }`.
  - `body` ohne px-Größe, nur `font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; line-height: 1.45`.
  - `.schale` mit `scroll-padding-top: calc(env(safe-area-inset-top) + 4.5rem)` und `scroll-padding-bottom: calc(6.5rem + env(safe-area-inset-bottom))`.

- [ ] **Step 1: Failing test** `test/stil.test.js` liest `app/stil.css` als Text und prüft:
  - Die Regel für `html` enthält `font: -apple-system-body` und davor `font-size: 17px`.
  - Die Regel für `body` enthält kein `px`.
  - Die Regel für `.schale` enthält `scroll-padding-top` und `scroll-padding-bottom`.
  - Außerhalb der Regeln mit `kurve` gibt es kein `font-size: …px`.
- [ ] **Step 2:** `node --test test/stil.test.js` → scheitert.
- [ ] **Step 3: Implementieren** in `stil.css`. SVG-Schriften der Kurve bleiben in px.
- [ ] **Step 4:** Test grün, alle Tests grün.
- [ ] **Step 5:** `npm run build` fehlerfrei. Im Dev-Server mit iPhone-Größe auf einer gefährdeten Reise per Tab bis „Ticket ändern“ und zum Handschalter gehen: Beide bleiben über der Leiste sichtbar.
- [ ] **Step 6: Commit** „Schrift folgt Dynamic Type; Fokus verschwindet nicht unter den Leisten“.

---

## Zuordnung der Befunde

| Befund | Aufgabe |
|---|---|
| F7, F13, F22 | 1 |
| F8, F14, F15 | 2 |
| F6, F16 | 3 |
| F5, F19, F20, F21 | 4 |
| F2, F4, F17 | 5 (F4: `Knopf` schon in 1) |
| F3 | 6 |
| F9, F10, F11 | 7 |
| F1, F12, F18, F25 | 8 |
| F23, F24 | 9 |
| F26, F41 | 10 |
| wahlweise: F28, F37 → 3; F29, F30 → 2; F39 → 5; F32, F33 → 7; F31, F34 → 8; F27, F36 → 9 | |
