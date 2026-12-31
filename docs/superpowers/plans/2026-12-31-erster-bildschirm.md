# Erster Bildschirm und Nachschliff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reißt der Plan, steht der Umstieg mit seinen Gleisen auf dem ersten Bildschirm, kein Wort widerspricht dem Satz, und gleiche Dinge heißen überall gleich.

**Architecture:**
- Was sich an Wörtern und Entscheidungen ändert, ändert sich in `lib/` (rein, mit Tests): vor allem `lib/deutung.js`, dazu `lib/strecke.js`, `lib/start.js`, `lib/gefahren.js`. Seiten und Bausteine zeigen nur an.
- Das Ticket über der Strecke wird dieselbe aufklappbare Zeile, die es unter der Strecke schon gibt. Dadurch entfällt eine Darstellung, es kommt keine dazu.
- Ob der erste Bildschirm stimmt, misst `test/schau/foto.mjs` an den erfundenen Reisen. Das ist die Abnahme für Teil A.

**Tech Stack:** Next.js 16 (App Router, auf dem Server gerendert), React 19, ein Stylesheet (`app/app/stil.css`), node:test, PGlite für die Schau, Playwright aus der Umgebung. Keine neuen Pakete.

**Spec:** `docs/superpowers/specs/2026-12-31-erster-bildschirm-design.md` (bindend), aufbauend auf `docs/superpowers/specs/2026-12-30-stellwerk-design.md`. Die Nummern in Klammern („Spec 3“) sind die Punkte der Spec.

**Umfang:** Alle Punkte der Spec. Aufgaben 1 bis 4 sind Teil A; danach bekommt Thomas Bilder, bevor es mit B und C weitergeht. Veröffentlichen gehört nicht dazu.

## Global Constraints

- **Tests:** `cd app && node --test --test-concurrency=4 "test/*.test.js"`, Ausgangsstand 809 grün. **Build:** `cd app && npm run build` nach jeder Aufgabe, die JSX oder CSS ändert.
- **Schau:** `cd app && node test/schau/server.mjs > schau.log &`, dann `SCHAU_LOG=schau.log node test/schau/foto.mjs <ordner> --nur-pruefen [--nur …] [--breite 320] [--schrift 53] [--dunkel]`. Erwartet: „ohne Befund“. `schau.log` und Bildordner gehören nicht ins Repository.
- **Unverändert:** was die App rechnet, sucht und empfiehlt; `empfehlung(lage)`, `kopf(lage)`, `lib/melden.js`, `lib/lage.js`, alle Push-Texte Wort für Wort, alle vorhandenen Felder der Lage. Größe von Satz und Ankunft.
- **Wo was steht:** Texte und Entscheidungen in `lib/`, mit Tests. Bausteine kennen weder Datenbank noch Sitzung.
- **Sprache:** „du“, kurze Sätze, keine Ausrufezeichen, nie „geplatzt“.
- **Farbe:** Blau als Fläche nur für Umstiege. Grün, Gelb, Rot nur als Lampe; Rot auch als Kreuz, Prellbock und Störungstext.
- **Maße:** Schrift nur in rem (Ausnahmen wie in `test/stil.test.js`), nichts unter 0.7 rem, Tippflächen mindestens 44 px, Zeilen mindestens 52 px, Text mindestens 4,5:1.
- **Alte Daten:** Jede Funktion, die hier eine Lage neu liest, steht in der Schleife `alte Lagen: was die Reiseseite daraus deutet` in `test/alte-lage.test.js`; ihre Texte enthalten nie `/undefined|NaN|geplatzt|Invalid/`.
- **Tests anpassen, nicht löschen,** wenn sie alten Wortlaut oder alte Felder festhalten.
- **Commits:** einer je Aufgabe, deutsche Betreffzeile, nur die genannten Dateien. Push auf `claude/friendly-rubin-88pqbw`, kein Pull Request.

## Review Focus

- **Alte Lage ohne `fallsFrei`, ohne `weiter`, ohne `eigeneVersp`:** Ticketzeile und Ankunft stehen, ohne „undefined“ und ohne „voraussichtlich“, wo niemand mehr zum gebuchten Zug geschickt wird. Tests in Aufgabe 1 und 2 (Schleife der alten Lagen).
- **Ticket über die Grenze (Schwelle 60):** Die Zeile nennt 60, nicht 20. Test in Aufgabe 1.
- **Der verpasste Anschluss ist ein Bus oder eine U-Bahn:** „falls du den Bus 932 noch bekommst“, „falls du die U6 noch bekommst“. Test in Aufgabe 2.
- **Heute fährt nichts mehr (`letzteMeile.kein`) oder eine Rückfrage ist offen:** kein „voraussichtlich“, keine zweite Zeile. Test in Aufgabe 2.
- **Größte Schrift und 320 px:** die zweizeilige Ticketzeile, die Verbindung im Umriss, das Schild „eigene Rechnung“ und die Beschriftung über dem Feld der Rückfrage laufen nicht über den Rand. Prüfschritt in Aufgabe 1, 3, 5 und 8.

---

### Task 1: Das Ticket über der Strecke ist eine Zeile (Spec 1, 9)

**Files:**
- Modify: `app/lib/deutung.js` (`ticketAnsicht`)
- Modify: `app/app/reise/[id]/page.js` (`Ticket`, `TicketInhalt`)
- Modify: `app/app/so-gehts/szenen.js` (`Ticket` der Szene), `app/lib/erklaerung/szenen.js`, wo es die Zeile liest
- Modify: `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/alte-lage.test.js`, `app/test/erklaerung.test.js`

**Interfaces:**
- Produces: `ticketAnsicht(lage) → {voll, zielErreicht, zeile, name, stand, offen}`.
  - `name`: der kräftige Teil, wie heute aus `TICKET_TEXT`.
  - `stand`: der leise Teil oder `null`. „zu prüfen“: `'im DB Navigator prüfen'`. „aufgehoben“: `'Fernzüge frei'`. „gilt“ mit größtem Wert über 0: `` `jetzt ${versatz(groesste)}, fällt ab +${schwelle} min` ``. Sonst `null`.
  - `zeile`: bleibt für alle, die sie heute lesen. Bei „gilt“ mit Stand `` `${name} · ${stand}` ``, sonst wie heute.
  - `offen`: `true` nur bei „zu prüfen“ mit `lage.ankunft.fallsFrei`.
  - `voll` und `zielErreicht` wie heute.

- [ ] **Step 1: Tests anpassen und ergänzen** (`test/deutung.test.js`, beim vorhandenen Test um Zeile 284 mit dem Helfer `t`)

```js
assert.equal(t({eigeneVersp: 12}).zeile, 'Zugbindung gilt · jetzt +12, fällt ab +20 min');
assert.equal(t({eigeneVersp: 3, bahnVersp: 12}).zeile, 'Zugbindung gilt · jetzt +12, fällt ab +20 min');
assert.equal(t({eigeneVersp: 12, schwelle: 60}).stand, 'jetzt +12, fällt ab +60 min');
assert.equal(t({eigeneVersp: 0}).stand, null);

const pruefen = ticketAnsicht(lageVon('nicht_erreichbar'));
assert.deepEqual([pruefen.voll, pruefen.name, pruefen.stand, pruefen.offen], [true, 'Zugbindung womöglich aufgehoben', 'im DB Navigator prüfen', false]);
const l = lageVon('nicht_erreichbar');
assert.equal(ticketAnsicht({...l, ankunft: {...l.ankunft, fallsFrei: {zuege: 'ICE 9', ab: z(75), ankunft: z(150), abweichungMin: -30}}}).offen, true);
```

Dazu in der Schleife der alten Lagen: `ticketAnsicht` liefert für jede `name` und `zeile` ohne `/undefined|NaN/`, und `offen` ist ein Boolean.

- [ ] **Step 2: Tests laufen lassen.** Erwartet: die neuen schlagen fehl („am Ticketziel +12 von 20 min“, `name` fehlt).

- [ ] **Step 3: `ticketAnsicht` in `lib/deutung.js` erweitern.** `vonSchwelle` bleibt für `zugbindungZeilen` unverändert (die beiden Werte im aufgeklappten Teil lauten weiter „+12 von 20 min“).

- [ ] **Step 4: `Ticket` in `page.js` umbauen.**
  - Über wie unter der Strecke dasselbe: `<details className="ticket" open={ansicht.offen || undefined}>` mit `summary.zeile-auf`, darin `<strong>{name}</strong>` und leise `{stand}`. Unter der Strecke bleibt `offen` ohne Wirkung (`voll` ist dort falsch, also nie „zu prüfen“).
  - `TicketInhalt` verliert `kurz` und die Zeile „So wird gerechnet“: Die Werte stehen direkt da. Reihenfolge: Grund, bei „zu prüfen“ der Handschalter mit Bitte, Werte mit Erklärung, sonst der Handschalter.
  - Die festen Zeilen (`zielErreicht`, ohne Zugbindung) bleiben, wie sie sind.
  - Der Bereich behält für VoiceOver den Namen „Ticket“ (`aria-label` am `details` über der Strecke).
  - Natives `details` wie bei der Zeile unter der Strecke: React lässt ein von Hand geändertes `open` in Ruhe, solange sich der Wert von `offen` nicht ändert.

- [ ] **Step 5: `stil.css`.** `section.ticket` und `.ticket-kopf` entfallen, wenn nichts sie mehr benutzt (`grep` über `app/app`). Das Ticket über der Strecke hat oben und unten je 4 px Abstand zur Ankunft und zur Strecke und nur die Linie der Zeile.

- [ ] **Step 6: „So funktioniert’s“.** Das Ticket der Szene (`app/app/so-gehts/szenen.js`) zeigt Kopf und Wortlaut in der neuen Form (`name` kräftig, `stand` leise), bleibt aber offen, vor und nach dem Umlegen. Feste Höhe, Schalter und Zeitablauf bleiben. `test/erklaerung.test.js` anpassen, wo es den Kopf festhält.

- [ ] **Step 7: Prüfen.** Tests grün, Build grün. In der Schau:
  - `--nur nicht_erreichbar,verpasst,vorher,gewaehlt_gerissen,knapp,gefaehrdet --nur-pruefen`, dann dasselbe mit `--breite 320 --schrift 53`: „ohne Befund“.
  - Von Hand oder mit einem kurzen Playwright-Aufruf: Zeile in `nicht_erreichbar` aufklappen, „Jetzt neu berechnen“ tippen, die Zeile ist danach noch offen.

- [ ] **Step 8: Commit** „Ticket über der Strecke als eine Zeile“.

### Task 2: Knopf und „voraussichtlich“ (Spec 2, 3)

**Files:**
- Modify: `app/lib/deutung.js` (`handlung`, `ankunftsKarte`, `ankunftZeilen`)
- Modify: `app/app/reise/[id]/page.js` (die Zeilen unter der Ankunft)
- Test: `app/test/deutung.test.js`, `app/test/start.test.js`, `app/test/strecke.test.js`, `app/test/letzte-meile.test.js`, `app/test/alte-lage.test.js`, `app/test/erklaerung.test.js`

**Interfaces:**
- Produces:
  - `handlung(lage).text`: bei `zweit` `` `Gleich ${zug} nehmen` ``, sonst wie heute.
  - `ankunftsKarte(lage).rechts.art`: neu `'voraussichtlich'`, wenn die Ankunft heute `'fruehestens'` wäre und `empfehlung(lage).anlass === 'nicht_erreichbar'`.
  - `ankunftsKarte(lage).fallsErreicht`: `` `${uhr(zeit)}, falls du ${woerter(zug).den} noch bekommst` `` oder `null`. `zug`: der nicht erreichbare Anschluss (wie in `handlung`). `zeit`: `an ?? planAn` des letzten Abschnitts von `lage.plan`. Nur bei `'voraussichtlich'`.
  - `ankunftZeilen(lage).davor`: `'voraussichtlich' | 'frühestens' | null`.
- Consumes: nichts aus Aufgabe 1.

Startseite (`lib/start.js`) und Ziel der Strecke (`lib/strecke.js`) lesen `davor` schon und ziehen ohne eigene Änderung mit.

- [ ] **Step 1: Tests anpassen und ergänzen**

```js
// handlung (heute Zeile 613)
assert.equal(handlung(lageVon('nicht_erreichbar')).text, 'Gleich RE 4 nehmen');
assert.equal(handlung(lageVon('verpasst')).text, 'RE 4 nehmen');

// Ankunft (heute Zeile 1352)
const an = ankunftZeilen(lageVon('nicht_erreichbar'));
assert.deepEqual([an.davor, an.zeit], ['voraussichtlich', uhr(z(210))]);
assert.equal(ankunftsKarte(lageVon('nicht_erreichbar')).fallsErreicht, `${uhr(z(180))}, falls du den RE 2 noch bekommst`);
assert.equal(ankunftsKarte(lageVon('nicht_erreichbar')).puenktlich, false);

// Für jeden erfundenen Zustand: Das Wort folgt dem Anlass des Satzes.
for (const {name, lage} of ZUSTAENDE) {
	const {davor} = ankunftZeilen(lage), {anlass} = empfehlung(lage), k = ankunftsKarte(lage);
	if (davor) assert.equal(davor, anlass === 'nicht_erreichbar' ? 'voraussichtlich' : 'frühestens', name);
	assert.equal(Boolean(k.fallsErreicht), davor === 'voraussichtlich', name);
}
for (const name of ['verpasst', 'ausfall_start', 'vorher', 'halt_fehlt']) assert.equal(ankunftZeilen(lageVon(name)).davor, 'frühestens', name);
for (const name of ['nach_verpassen_frei', 'ersetzt', 'spaeterer_riss', 'zweiter_riss']) assert.equal(ankunftZeilen(lageVon(name)).davor, 'voraussichtlich', name);
assert.equal(ankunftsKarte(lageVon('rueckfrage')).fallsErreicht, null);
```

In `test/letzte-meile.test.js`, neben dem Test um Zeile 140 (`berechneUm(60, 15)`, „Ist er weg: Bus 914“): `fallsErreicht` endet auf `'falls du den Bus 932 noch bekommst'`. Neben dem Test um Zeile 107 (heute fährt kein Bus mehr): `davor` ist nicht `'voraussichtlich'`, `fallsErreicht` ist `null`.

In `test/start.test.js`: Die Fläche von `nicht_erreichbar` hat `ankunft.oben` gleich `` `geplant ${uhr(z(180))}, voraussichtlich` ``; die von `ausfall_start` bleibt bei „frühestens“ (Zeile 75). `test/strecke.test.js` Zeile 131 (`weiter_frage`, Anlass `frage`) bleibt bei `'frühestens'`; dazu neu: Das Ziel der Strecke von `nicht_erreichbar` hat `davor === 'voraussichtlich'`.

In der Schleife der alten Lagen: `ankunftsKarte(lage).fallsErreicht` ist `null` oder ein Text ohne `/undefined|NaN|Invalid/`.

- [ ] **Step 2: Tests laufen lassen.** Erwartet: fehl mit „Ist er weg: RE 4 nehmen“ und `'frühestens'`.

- [ ] **Step 3: `handlung`, `ankunftsKarte`, `ankunftZeilen` ändern.** `puenktlich` gilt auch nie neben `'voraussichtlich'`. `empfehlung` ruft `ankunftsKarte` nicht auf, es entsteht kein Kreis.

- [ ] **Step 4: `page.js`.** Nach `karte.unter` eine eigene Zeile `{karte.fallsErreicht && <p>{zusammen(karte.fallsErreicht)}</p>}`.

- [ ] **Step 5: `test/erklaerung.test.js` und die Szenen** anpassen, wo sie den alten Knopftext oder „frühestens“ in dieser Lage festhalten.

- [ ] **Step 6: Prüfen.** Tests grün, Build grün. Schau `--nur nicht_erreichbar,nach_verpassen_frei,ersetzt,verpasst,start_riss --nur-pruefen`: „ohne Befund“.

- [ ] **Step 7: Commit** „Knopf sagt, was er tut; voraussichtlich statt frühestens“.

### Task 3: Auswege: Umriss bei „gefährdet“, Hinweis zuerst (Spec 4, 5)

**Files:**
- Modify: `app/lib/deutung.js` (`verbindungZeile`)
- Modify: `app/app/strecke.js` (`Verbindung`)
- Modify: `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/strecke.test.js`, `app/test/stil.test.js`

**Interfaces:**
- Produces: `verbindungZeile(o, lage, {vorgeschlagen})` gibt zusätzlich zurück:
  - `hell`: `vorgeschlagen`, nicht `ersetzt`, **und `lage.ankunft.weiter` gibt es** (der Plan reißt).
  - `umriss`: `vorgeschlagen`, nicht `ersetzt`, und es gibt kein `lage.ankunft.weiter` (Plan B bei „gefährdet“).
  - `hinweis`: `{text, zuerst}` oder `null`. `zuerst` ersetzt `stark` und ist wahr, wo `stark` heute wahr ist (`o.erlaubt && o.ersetzt`).
  - `gedimmt`: wahr, wo `zuerst` wahr ist.

- [ ] **Step 1: Tests**

```js
const ausweg = (name) => strecke(zustand(name).lage, {ursprung: zustand(name).reise.planUrsprung, jetzt: zustand(name).jetzt})
	.find((x) => x.ausweg).ausweg.verbindungen.map((v) => v.zeile);
assert.deepEqual(ausweg('gefaehrdet').map((x) => [x.hell, x.umriss]), [[false, true], [false, false]]);
assert.deepEqual(ausweg('nicht_erreichbar').map((x) => [x.hell, x.umriss]), [[true, false], [false, false]]);
const re9 = ausweg('vorher')[1];   // RE 9 ersetzt den gebuchten ICE 1
assert.deepEqual([re9.hinweis.zuerst, re9.gedimmt, re9.hell, re9.umriss], [true, true, false, false]);
assert.equal(ausweg('nach_verpassen_frei')[0].hinweis.zuerst, false);
```

In `test/stil.test.js`: `.verbindung.umriss` setzt einen Rand von `1.5px` und `border-radius: 8px`; `.verbindung.gedimmt` setzt am Zeichen `opacity: .5`. Tests, die `hinweis.stark` lesen, auf `zuerst` umstellen.

- [ ] **Step 2: Tests laufen lassen.** Erwartet: fehl (`umriss` fehlt, `hell` bei „gefährdet“ wahr).

- [ ] **Step 3: `verbindungZeile` ändern.**

- [ ] **Step 4: `Verbindung` und `stil.css`.**
  - Klassen `umriss` und `gedimmt` am `details`.
  - Ist `hinweis.zuerst`, steht der Hinweis vor `unter`, in normaler Stärke und Textfarbe; sonst wie heute danach und leise.
  - Umriss: 1,5 px in der Textfarbe des blauen Blocks, 8 px Ecken, Innenabstand wie die helle Zeile, damit beide gleich breit stehen. Fokusrahmen innen wie bei `.hell`.
  - Der Bogen des Gleises zur Zeile bleibt bei `umriss` blass (er hängt heute an `hell`).

- [ ] **Step 5: Prüfen.** Tests grün, Build grün. Schau `--nur gefaehrdet,zwei_gefaehrdet,nicht_erreichbar,vorher,ersetzt,nach_verpassen_frei --nur-pruefen`, dann mit `--dunkel` und mit `--breite 320 --schrift 53`: „ohne Befund“. Kontrast des Umrisses auf `--umstieg` mindestens 3:1.

- [ ] **Step 6: Commit** „Plan B bei gefährdet im Umriss, Hinweis vor der Ampel“.

### Task 4: Der erste Bildschirm wird gemessen (Spec „Geprüft wird“), Zwischenstopp

**Files:**
- Modify: `app/test/schau/foto.mjs`

**Interfaces:**
- Consumes: die Seiten aus Aufgabe 1 bis 3.
- Produces: `foto.mjs` meldet einen Befund `` `${name}: erster Bildschirm: ${was} endet bei ${y} px, Leiste bei ${leiste} px` ``.

- [ ] **Step 1: Die Messung einbauen.** Nur bei 390 px Breite ohne `--schrift`, hell wie dunkel. Gemessen wird **vor** dem `addStyleTag`, das die Seite streckt, bei ungescrollter Seite, gegen die Oberkante von `.leiste`.

| Zustand | muss ganz über der Leiste liegen |
|---|---|
| `verpasst`, `nicht_erreichbar`, `gewaehlt_gerissen` | `.umstieg-stand` des ersten blauen Blocks der Strecke (Gleisschilder und Minuten stehen in derselben Reihe) |
| `vorher`, `nach_verpassen_frei` | die Überschrift (`h2`) des ersten blauen Blocks |

- [ ] **Step 2: Laufen lassen.** `--nur verpasst,nicht_erreichbar,gewaehlt_gerissen,vorher,nach_verpassen_frei --nur-pruefen`: „ohne Befund“. Zur Gegenprobe einmal auf dem Stand vor Aufgabe 1 (`git stash` oder `git worktree`): fünf Befunde.

- [ ] **Step 3: Wird ein Zustand verfehlt,** zuerst den leisen Teil der Ticketzeile kürzen, damit sie einzeilig bleibt (`'prüfen'` statt `'im DB Navigator prüfen'`; der DB Navigator steht dann im aufgeklappten Grund). Sonst nichts verkleinern: Satz und Ankunft sind tabu. Reicht das nicht, den Zustand mit Zahl an Thomas melden statt weiterzubauen.

- [ ] **Step 4: Commit** „Schau misst den ersten Bildschirm“.

- [ ] **Step 5: Zwischenstopp.** Bilder mit `--schirm --fein` und in voller Länge, hell und dunkel, von: `nicht_erreichbar`, `verpasst`, `vorher`, `nach_verpassen_frei`, `gefaehrdet`, `ersetzt`, `gewaehlt_gerissen`, `halt_fehlt`, `spaeterer_riss`, `start_riss`, `szene4`. An Thomas, mit den gemessenen Zahlen. Erst nach seinem Ja geht es weiter.

### Task 5: „eigene Rechnung“ als Schild (Spec 8)

**Files:**
- Modify: `app/lib/deutung.js` (`bildVon`, `vorhersageNotizen`)
- Modify: `app/app/strecke.js` (`Stand`, die leise Zeile vergangener Umstiege)
- Modify: `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/strecke.test.js`, `app/test/letzte-meile.test.js`

**Interfaces:**
- Produces: `umstiegBild(lage, i)` und `vorhersageBild(u)` geben zusätzlich `eigen: boolean` zurück. `notiz` enthält „(eigene Rechnung)“ nicht mehr; „dazu 4 min zu Fuß“ und „gerechnet mit wachsender Verspätung“ bleiben darin. `sprich` bleibt unverändert.

- [ ] **Step 1: Tests** (heute Zeilen 1247 und 1255)

```js
assert.deepEqual([umstiegBild(lageVon('sicher'), 0).notiz, umstiegBild(lageVon('sicher'), 0).eigen], [null, true]);
assert.equal(umstiegBild(lageVon('ausfall_anschluss'), 0).eigen, false, 'ohne Minuten gibt es keine eigene Rechnung');
assert.equal(kopf(lageVon('gefaehrdet')).text.endsWith('(eigene Rechnung)'), true, 'Push und Verlauf bleiben');
```

`test/letzte-meile.test.js` Zeile 136 bleibt (`notiz` „dazu 4 min zu Fuß“), dazu `eigen === false`.

- [ ] **Step 2: Tests laufen lassen.** Erwartet: fehl (`notiz` ist „(eigene Rechnung)“).

- [ ] **Step 3: `bildVon` ändern.** `eigen` ist wahr genau dort, wo die Notiz heute „(eigene Rechnung)“ enthält.

- [ ] **Step 4: `Stand` in `app/strecke.js`.** Unter dem Stufenwort `<span className="quelle">eigene Rechnung</span>`, außerhalb des `aria-hidden`-Teils, damit VoiceOver es wie heute liest. Der Text kommt aus `lib/deutung.js` (neue Konstante `EIGENE_RECHNUNG = 'eigene Rechnung'`). In der leisen Zeile vergangener Umstiege entfällt der Zusatz.

- [ ] **Step 5: `stil.css`.** Auf Blau hat `.quelle` den Rand in `--umstieg-leise`. Passt das Schild bei großer Schrift nicht unter das Wort, rutscht es in die Zeile der Notiz.

- [ ] **Step 6: Prüfen.** Tests grün, Build grün. Schau `--nur sicher,knapp,gefaehrdet,drei_umstiege,ohne_gleise,gewaehlt_fahrbar --nur-pruefen`, dann mit `--breite 320 --schrift 53` und mit `--offen`: „ohne Befund“.

- [ ] **Step 7: Commit** „Eigene Rechnung als Schild am Umstieg“.

### Task 6: Rückblick: „zu spät“ und die Zeile neben der Ankunft (Spec 15, 19)

**Files:**
- Modify: `app/lib/gefahren.js` (`verlassenerZug`, die Ankunft im Ergebnis)
- Modify: `app/app/strecke.js` (`WechselZug`)
- Test: `app/test/gefahrene.test.js`, `app/test/gefahren.test.js`

**Interfaces:**
- Produces:
  - Der verlassene Zug im Block „Umgestiegen in“: `minuten` ohne Minus (`'8 min'`), dazu `spaet: true`. Sonst `spaet: false`.
  - `ankunft.neben`: `` `geplant ${uhr(reise.ankunft)}` ``, wenn der Satz der Fall „gebuchte Fahrt gehalten, später angekommen“ ist (derselbe Zweig in `satzVon`). Bei angenommener Ankunft davor `'vermutlich, '`. In allen anderen Fällen wie heute.

- [ ] **Step 1: Tests** (mit den gefahrenen Reisen aus `test/gefahrene.js`, wie die vorhandenen Tests sie laden)
  - `gehalten_spaet`: `ankunft.neben === 'geplant 16:00'`, der Satz bleibt „Du bist mit der gebuchten Fahrt 24 min später angekommen“.
  - `riss_gewechselt`: `ankunft.neben === '9 min später als geplant'` (unverändert); der gebuchte Zug im Block hat `minuten === '8 min'` und `spaet === true`, der genommene `spaet === false`.
  - `gehalten`: `ankunft.neben === 'wie geplant'` (unverändert).

- [ ] **Step 2: Tests laufen lassen.** Erwartet: fehl („24 min später als geplant“, „−8 min“).

- [ ] **Step 3: `lib/gefahren.js` ändern.**

- [ ] **Step 4: `WechselZug`.** Bei `spaet` steht unter der Zahl „zu spät“ wie im `Stand` der Reiseseite, und VoiceOver hört „8 Minuten zu spät“.

- [ ] **Step 5: Prüfen.** Tests grün, Build grün. Schau `--nur gefahren --nur-pruefen`, dann mit `--schrift 53`: „ohne Befund“.

- [ ] **Step 6: Commit** „Rückblick: zu spät in Worten, geplante Ankunft neben der Zeit“.

### Task 7: Problem vom Vorabend steht am Zug (Spec 11)

**Files:**
- Modify: `app/lib/strecke.js` (`streckeGeplant`)
- Modify: `app/app/strecke.js` (Zeile des Zugs)
- Modify: `app/app/reise/[id]/page.js` (Aufruf vor der Beobachtung)
- Test: `app/test/strecke.test.js`

**Interfaces:**
- Produces: `streckeGeplant(abschnitte, probleme = [])`. Jede Zeile `art: 'zug'` bekommt `stoerung`: für ein Problem der Art `'ausfall'` mit gleichem `zug` und `planAb` den Text `'fällt aus'`, für `'halt_fehlt'` den Text des Problems, sonst `null`. `'umstieg'` und `'frueher'` setzen nichts.
- Consumes: `vorabendGilt(reise)` → `[{art, zug, planAb, text}]` (gibt es schon).

- [ ] **Step 1: Tests**

```js
const {reise} = zustand('vor_beobachtung_problem');
const zuege = streckeGeplant(reise.abschnitte, reise.zustand.vorabend.probleme).filter((x) => x.art === 'zug');
assert.deepEqual(zuege.map((x) => [x.p.zug, x.stoerung]), [['ICE 1', null], ['RE 2', 'fällt aus']]);
assert.ok(streckeGeplant(reise.abschnitte, [{art: 'umstieg', zug: 'RE 2', planAb: reise.abschnitte[1].planAb, text: 'x'}]).every((x) => !x.stoerung));
assert.ok(streckeGeplant(reise.abschnitte).every((x) => !x.stoerung));
```

- [ ] **Step 2: Tests laufen lassen.** Erwartet: fehl (`stoerung` fehlt).

- [ ] **Step 3: `streckeGeplant` ändern; `page.js` übergibt `vorabendGilt(reise)`** (dieselbe Liste, die oben den Satz füllt).

- [ ] **Step 4: Zeile des Zugs.** Sie zeigt `z.stoerung ?? zugStoerung(p)` an der Stelle und in der Farbe, an der heute `zugStoerung(p)` steht. Das Gleis bleibt gerade.

- [ ] **Step 5: Prüfen.** Tests grün, Build grün. Schau `--nur vor_beobachtung,vor_beobachtung_problem --nur-pruefen`: „ohne Befund“.

- [ ] **Step 6: Commit** „Vorabend: Störung steht am Zug“.

### Task 8: Beschriftungen (Spec 6, 7, 10, 12, 13, 14, 18)

**Files:**
- Modify: `app/lib/deutung.js` (Konstanten, `woandersTexte`), `app/lib/start.js` (`schildText`)
- Modify: `app/app/reise/[id]/page.js`, `app/app/reise/[id]/woanders/inhalt.js`, `app/app/push.js`, `app/app/layout.js`, `app/app/rahmen.js`, `app/app/page.js`, `app/app/stil.css`
- Test: `app/test/deutung.test.js`, `app/test/start.test.js`

**Interfaces:**
- Produces:
  - `WOANDERS_ZUSATZ = 'Zug oder Bahnhof berichtigen'`
  - `LEGENDE_TITEL = 'Was die Zeichen an den Zeiten heißen'`
  - `woandersTexte.bahnhofLabel = 'Bahnhof'`, `woandersTexteMitBus.bahnhofLabel = 'Bahnhof oder Haltestelle'`
  - Schild der Startseite bei offener Rückfrage: `'Frage offen'`
  - `Leiste({aktiv, gefuellt, ohneNeu = false})`

- [ ] **Step 1: Tests**

```js
assert.equal(WOANDERS_ZUSATZ, 'Zug oder Bahnhof berichtigen');
assert.equal(LEGENDE_TITEL, 'Was die Zeichen an den Zeiten heißen');
assert.equal(woandersTexte.bahnhofLabel, 'Bahnhof');
assert.equal(woandersTexteMitBus.bahnhofLabel, 'Bahnhof oder Haltestelle');
```

Den `deepEqual` auf `woandersTexte` (heute Zeile 921) um das neue Feld ergänzen. In `test/start.test.js`: Die Fläche von `rueckfrage` hat `gleis.schild.text === 'Frage offen'`; die von `knapp` bleibt `'knapp, 5 min'`.

- [ ] **Step 2: Tests laufen lassen.** Erwartet: fehl.

- [ ] **Step 3: `lib/` ändern.** In `schildText` nur das Wort `'offen'` ersetzen; `umstiegBild` bleibt, die Reiseseite sagt weiter „offen“ mit der Notiz „Rückfrage oben“.

- [ ] **Step 4: Seiten.**
  - **Rückfrage (6):** über dem Feld ein sichtbares `<label>` mit `frage.feldLabel`, mit dem Feld verbunden; das `aria-label` entfällt. Feld und Knopf bleiben in einer Reihe darunter.
  - **„Ich bin woanders“ (7):** erste Zeile in `nav.liste` unter „Mehr“, in der Form der anderen Zeilen (`<strong>` und leise `WOANDERS_ZUSATZ`), weiter mit `scroll={false}`. Der Absatz `.woanders-knopf` und seine Regeln entfallen.
  - **Push gesperrt (10):** `app/app/push.js`, Zustand `gesperrt`: Klasse `hinweis-kasten` statt `leise`.
  - **Fußzeile (12):** `app/app/layout.js`: sichtbar bleibt der Satz zu den Quellen und „Alle Angaben ohne Gewähr.“; `QUELLEN_LEGENDE` steht in `<details>` mit `LEGENDE_TITEL` als `summary`, mindestens 44 px hoch.
  - **„Wo bist du?“ (13):** `inhalt.js` gibt dem Feld unter „Am Bahnhof“ `beschriftung={t.bahnhofLabel}`.
  - **Leere Startseite (18):** `app/app/page.js` übergibt `ohneNeu`, wenn es keine Reise gibt; die Leiste zeigt dann den Knopf „Neue Reise“ nicht.

- [ ] **Step 5: Prüfen.** Tests grün, Build grün. Schau `--nur rueckfrage,weiter_frage,knapp,wo_bist_du,einstellungen,start_leer,start_warten,neu --nur-pruefen`, dann mit `--breite 320 --schrift 53` und mit `--offen`: „ohne Befund“. Tippflächen der neuen Zeile, des Labels und der Zeile in der Fußzeile mindestens 44 px.

- [ ] **Step 6: Commit** „Beschriftungen: Rückfrage, Ich bin woanders, Fußzeile, kleine Texte“.

### Task 9: Gleis im Dunklen und Umbruch der Kopfleiste (Spec 16, 17)

**Files:**
- Modify: `app/app/stil.css`
- Modify: die Seiten, die den Titel `Start – Ziel` bauen (`grep -n "} – \${" app/app`)
- Test: `app/test/stil.test.js`

- [ ] **Step 1: Test.** Im dunklen Block von `:root` steht `--gleis: #c9d0ca`. Hält ein vorhandener Test `#8a958f` fest, wird er angepasst.

- [ ] **Step 2: `--gleis` im Dunklen auf `#c9d0ca`.** `--weg` bleibt `#4a534f`.

- [ ] **Step 3: Kopfleiste.** Der Strich hängt am ersten Namen (geschütztes Leerzeichen davor, normales danach). Im `h1` der Kopfleiste `hyphenate-limit-chars: 12 4 4`, für Safari `-webkit-hyphenate-limit-before: 4` und `-webkit-hyphenate-limit-after: 4`.

- [ ] **Step 4: Prüfen.**
  - Schau `--nur knapp,drei_umstiege,halt --schrift 23`: Bild ansehen, „Tübingen“ steht ungetrennt.
  - Alle Seiten `--nur-pruefen --schrift 53` und `--breite 320 --schrift 53`: „ohne Befund“ (die Prüfung „zerrissen ohne Trennstrich“ bleibt grün).
  - Geht beides nicht zugleich, entfällt Step 3 ersatzlos, mit einem Satz im Commit.
  - Dunkle Bilder von `knapp`, `nicht_erreichbar`, `start`, `start_riss`, `start_leer` für Thomas: Er entscheidet über die Farbe.

- [ ] **Step 5: Commit** „Dunkel: helleres Gleis; Kopfleiste trennt keine kurzen Namen“.

### Task 10: Schlussprüfung und Nachträge

**Files:**
- Modify: `docs/superpowers/specs/2026-12-30-stellwerk-design.md`, `PRODUCT.md`, `app/README.md`

- [ ] **Step 1: Nachträge.** Im Stellwerk-Entwurf an drei Stellen je ein Satz „Nachtrag 31.12.2026“ mit Verweis auf die neue Spec: Reihenfolge der Reiseseite (Ticket als Zeile), Ankunft („voraussichtlich“), Der Ausweg (hell nur beim Riss, sonst Umriss). In `app/README.md` Punkt 5 der Liste: „darüber oder darunter die Zugbindung als Zeile mit Handschalter“. `PRODUCT.md` nur, wo ein Satz jetzt falsch ist.

- [ ] **Step 2: Alles prüfen.**
  - `node --test --test-concurrency=4 "test/*.test.js"`: alle grün, mehr als 809.
  - `npm run build`: grün.
  - `foto.mjs` über alles: hell, `--dunkel`, `--breite 320`, `--schrift 23`, `--schrift 33`, `--schrift 53`, `--breite 320 --schrift 53`, `--offen`: jedes Mal „ohne Befund“.
  - `grep -rn "Ist er weg: .* nehmen\|So wird gerechnet\|woanders-knopf\|ticket-kopf" app/app app/lib`: keine Treffer.

- [ ] **Step 3: Bilder an Thomas:** alle Zustände hell und dunkel, dazu die Zahlen der Messung aus Aufgabe 4.

- [ ] **Step 4: Commit** „Nachträge zu Entwurf und Texten“, Push.
