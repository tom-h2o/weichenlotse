# Stellwerk, Teil 2: Startseite, Rückblick und „So funktioniert’s“ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Startseite, Rückblick und „So funktioniert’s“ bekommen den neuen Aufbau, der alte Stil verschwindet, und alle Seiten sind geprüft. Danach ist der Umbau fertig zum Veröffentlichen.

**Architecture:**
- Zwei neue reine Dateien: `lib/start.js` macht aus Reisen und letzten Lagen die Startseite, `lib/gefahren.js` aus einer beendeten Reise Satz, Ankunft und Strecke. Beide geben fertige Texte und Werte zurück.
- Der Rückblick benutzt dieselbe `Strecke` wie die Reiseseite. Sie lernt eine Zeilenart dazu: `wechsel`, der große Block mit gebuchtem und genommenem Zug.
- „So funktioniert’s“ bekommt seine Bilder aus denselben Bausteinen, auf dem Server gerendert und dem Abspieler als fertige Stücke übergeben. So kommt die Rechnung der App nicht in den Browser.

**Tech Stack:** Next.js 16 (App Router, Server gerendert), React 19, ein Stylesheet (`app/app/stil.css`), node:test, PGlite für die Schau, Playwright aus der Umgebung. Keine neuen Pakete.

**Spec:** `docs/superpowers/specs/2026-12-30-stellwerk-design.md` (bindend). Dieser Plan nennt, was dort offen ist, und wiederholt nur Werte, die ein Test festhält.

**Umfang:** Reihenfolge 3 bis 6 der Spec. Dazu, was aus Teil 1 offen blieb: zu blasser Text in „Gebuchte Verbindung“, Überläufe bei größter Schrift auf den übrigen Seiten, „→“ in den Texten der gebuchten Fahrt. Veröffentlichen gehört nicht dazu, das ist eine eigene Entscheidung von Thomas.

## Global Constraints

- **Tests:** `cd app && node --test --test-concurrency=4 "test/*.test.js"`, Ausgangsstand 754 grün. **Build:** `cd app && npm run build` nach jeder Aufgabe, die JSX oder CSS ändert.
- **Unverändert:** `kopf(lage).text`, `empfehlung(lage)`, `umstiegBild`, `lib/melden.js`, die Felder von `umstiegZeile`, alle vorhandenen Felder der Lage, das Aussehen der Reiseseite aus Teil 1.
- **Wo was steht:** Texte und Entscheidungen in `lib/`, mit Tests. Seiten und Bausteine zeigen nur an; Bausteine kennen weder Datenbank noch Sitzung.
- **Dasselbe sagen:** Satz, Ankunft, Umstieg und Weiche der Startseite kommen aus denselben Funktionen wie auf der Reiseseite.
- **Sprache:** „du“, kurze Sätze, keine Ausrufezeichen, nie „geplatzt“. Bahnhöfe mit vollem Namen, wie auf der Reiseseite.
- **Farbe:** Blau als Fläche nur für Umstiege. Grün, Gelb, Rot nur als Lampe, Rot auch als Kreuz, Prellbock und Störungstext. Immer genau eine Lampe an, das Wort steht daneben.
- **Maße:** Schrift nur in rem (Ausnahme: Grundschrift 17 px, Kurven, Obergrenzen mit `min()`), nichts unter 0.7 rem, Tippflächen mindestens 44 px, Zeilen mindestens 52 px, Abstände auf 4 px.
- **Pfeile und ✕** sind gezeichnete Symbole, nie Schriftzeichen. Strecken mit Halbgeviertstrich.
- **Alte Daten:** Jede neue Funktion, die eine Lage liest, kommt in die Schleife `alte Lagen: was die Reiseseite daraus deutet` in `test/alte-lage.test.js`; ihre Texte enthalten nie `/undefined|NaN|geplatzt|Invalid/`.
- **Tests anpassen, nicht löschen,** wenn sie alte Felder, Texte oder Klassen festhalten.
- **Commits:** einer je Aufgabe, deutsche Betreffzeile, nur die genannten Dateien. Push auf `claude/beautiful-planck-whlimw`, kein Pull Request.

## Review Focus

- **Der verpasste Zug heißt in den Daten „fertig“:** Wer nie antwortet, dessen letzte Lage führt den RE 2 als angekommen. Er darf im Rückblick nirgends als gefahren stehen. Test in Aufgabe 4 (`angenommen`, `angenommen_ohne_zuege`).
- **Angekommen, aber die Reise ist noch nicht abgeschlossen:** Zwischen Ankunft und Abschluss gibt es keinen Satz (`empfehlung` ist null). Die Fläche auf der Startseite steht trotzdem, der Punkt am Ende. Test in Aufgabe 2 (`angekommen`).
- **Alter Stand oder noch keine Lage:** Zwei Stunden vor Abfahrt beginnt die Beobachtung, die erste Runde kommt bis zu 5 Minuten später. Die Reise fehlt in dieser Zeit nicht, und ein alter Stand trägt seine Uhrzeit. Test in Aufgabe 2 (`noch keine Lage`, `alter Stand`).
- **„Verlauf“ während der Fahrt:** Der Rückblick ist auch unterwegs offen. Er gibt dann keine erwartete Ankunft als tatsächliche aus. Test in Aufgabe 4 (`noch unterwegs`).
- **Beendet ohne Lage oder ohne `gebuchtFahrt`:** verwaiste und alte Reisen. Die Seite steht, ohne erfundene Zeiten und ohne Weiche. Test in Aufgabe 4 (`ohne_ankunft`, `ohne_lage`, `alt`).

---

### Task 1: Gefahrene Reisen und die Schau

**Files:**
- Create: `app/test/gefahrene.js`, `app/test/gefahrene.test.js`
- Modify: `app/test/zustaende.js` (nur Helfer exportieren), `app/test/schau/server.mjs`, `app/test/schau/foto.mjs`

**Interfaces:**
- Consumes: aus `zustaende.js` die vorhandenen Helfer `rechnen, waehlen, mitGebuchter, benennen, mitGleisen, fahrt, suche, lauf, laeufeVon, laeufeN, laeufeDrei, grundS, abAltona, s, n`, jetzt exportiert; `gebuchtFortfuehren, suchPunkt, weiterWaehlen, weiterFortfuehren` aus `lib/gebucht.js`; `fragenMerken, annahme` aus `lib/rueckfrage.js`.
- Produces:
  - `GEFAHRENE: Array<{name, titel, reise, lage, jetzt, protokoll, runden}>`. `reise.status` ist `'beendet'`, `reise.zustand` trägt `gebuchtFahrt`, `ankunft`, `fragen`, `antworten`. `protokoll: [{zeit, art, daten}]`, `runden: lage[]` (alle gerechneten Lagen, für die Kurve).
  - `gefahrene(name)`: ein Eintrag, wirft bei unbekanntem Namen.
  - `foto.mjs` kennt zusätzlich `--nur gefahren` (Rückblick jeder gefahrenen Reise), `--nur start` (die Startseiten unten) und `--nur szenen` (`szene1` bis `szene6`).

Jede Reise läuft durch mehrere Runden, wie in der App: rechnen, `gebuchtFortfuehren`, einmal `suchPunkt` und `weiterWaehlen`. Die Werte sind an der heutigen Rechnung geprüft:

| Name | Woraus | Ankunft | `abweichung` | `bruch` |
|---|---|---|---|---|
| `gehalten` | S, 0 min | 16:00 | −1 | – |
| `gehalten_spaet` | S, RE 2 +24 | 16:24 | −1 | – |
| `riss_gewechselt` | S Flexpreis, ICE 1 +23, IC 8 ab C (160 bis 189) gewählt | 16:09 | 1 | 1, Umstieg |
| `riss_gleich` | S, ICE 1 +23, RE 4 gewählt | 16:30 | 1 | 1, Umstieg |
| `ausfall_gewechselt` | S, RE 2 fällt aus, RE 4 gewählt | 16:30 | 1 | 1, Ausfall |
| `frueher_abgewichen` | S Flexpreis, 0 min, ICE 9 ab B gewählt | 15:30 | 0 | – |
| `spaeter_gerissen` | dieselbe Wahl, die gebuchte reißt danach in C (+23) | 15:30 | 0 | 1, Umstieg |
| `zwei_weichen` | N, RE 7 + ICE 1 gewählt, RE 5 +22 | 16:00 | 0 | 1, Umstieg |
| `umweg` | drei Umstiege, über Hamburg-Altona (`woanders`) | 18:50 | 1 | – |
| `anderer_zug` | S, 14 min, Antwort „Anderer Zug“ auf RE 2, im Protokoll mit `anders: true` | 16:00 | −1 | – |
| `angenommen` | S, 25 min, nie geantwortet, RE 4 gemerkt | 16:30, angenommen | −1 | 1, Umstieg |
| `angenommen_ohne_zuege` | dasselbe, `wahl: null` | 16:30, angenommen | −1 | 1, Umstieg |
| `ohne_ankunft` | S, RE 2 fällt aus, keine Suche findet eine Weiterfahrt | – | −1 | 1, Ausfall |
| `ohne_lage` | S, `lage: null`, `runden: []`, ohne `gebuchtFahrt` | – | | |
| `alt` | wie `riss_gleich`, ohne `gebuchtFahrt` | 16:30 | | |

- [ ] **Step 1: Test schreiben.** `gefahrene.test.js`: Namen vollständig; je Reise `uhr(reise.zustand.ankunft)`, `gebuchtFahrt.abweichung`, `bruch?.index` und `bruch?.art` gegen die Tabelle; kein `Bahnhof [A-Z]\b` im JSON; dazu

```js
test('angenommen: der verpasste Zug steht in der letzten Lage als fertig', () => {
	const {lage, reise, protokoll} = gefahrene('angenommen');
	assert.deepEqual(lage.plan.map((p) => [p.zug, p.status]), [['ICE 1', 'fertig'], ['RE 2', 'fertig']]);
	assert.equal(Object.values(reise.zustand.fragen).find((f) => f.art === 'weiter').wahl.abschnitte[0].zug, 'RE 4');
	assert.equal(protokoll.at(-1).daten.angenommen, true);
});
```

- [ ] **Step 2:** `node --test test/gefahrene.test.js` → FAIL (Modul fehlt).
- [ ] **Step 3: `gefahrene.js` schreiben,** Helfer in `zustaende.js` exportieren.
- [ ] **Step 4:** Derselbe Befehl und `test/zustaende.test.js` → PASS.
- [ ] **Step 5: `server.mjs`.** Gefahrene Reisen anlegen (`status: 'beendet'`, `vermerken` je Protokollzeile, `lageSpeichern` je Runde mit deren Zeit), Ankunft gestern Abend, also um ganze Tage und Stunden zurückgeschoben. Drei weitere aus vorhandenen Zuständen: `entwurf` (`vor_beobachtung`, Status `entwurf`), `gleich` (`abfahrt` ohne Lage), `alter_stand` (`knapp`, `lagen.zeit` 12 min alt). Weil `reisenVon` höchstens 30 Reisen liefert, bekommt der Server den Weg `GET /__schau/start?namen=a,b`: Er gibt der Testperson nur diese Reisen und die übrigen einer anderen; `GET /__schau/start` ohne Namen gibt alle zurück.
- [ ] **Step 6: `foto.mjs`.** Startseiten nacheinander, erst wenn die übrigen Bilder fertig sind:
  - `start`: `knapp`, `gleich`, `vor_beobachtung`, `vor_beobachtung_problem`, `entwurf`, `riss_gewechselt`, `gehalten_spaet`, `angenommen`, `ohne_ankunft`
  - `start_riss`: `nicht_erreichbar`, `vorher`, `ausfall_start`; `start_lang`: `spaeterer_riss`, `halt_fehlt`, `drei_umstiege`; `start_warten`: `abfahrt`, `wartet`, `rueckfrage`; `start_alt`: `alter_stand`, `keine_weiterfahrt`; `start_leer`: keine Reise
  - Szenen mit `reducedMotion: 'reduce'` und so vielen Klicks auf `.sg-zone.rechts` wie nötig.
- [ ] **Step 7:** Server starten, `node test/schau/foto.mjs <scratchpad>/t1 --nur gefahren` und `--nur start` → Code 0, 15 und 6 Bilder. Zwei ansehen: heutige Seiten mit den neuen Reisen.
- [ ] **Step 8: Commit** „Gefahrene Reisen für Tests und Bilder“.

### Task 2: Die Startseite als Daten

**Files:**
- Create: `app/lib/start.js`, `app/test/start.test.js`
- Modify: `app/lib/zeit.js`, `app/lib/rueckfrage.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Consumes: `strecke` (`lib/strecke.js`); `empfehlung, ankunftZeilen, ankunftsKarte, umstiegBild, weiterStelle, standZeile, zusammen` (`lib/deutung.js`); `sichtbareLage, BEOBACHTUNG_VORLAUF_MS` (`lib/lage.js`); `vorabendGilt` (`lib/vorabend.js`); `fuerDichBeendet` (`lib/gebucht.js`).
- Produces:
  - `tagWort(iso, jetzt): string` in `zeit.js`: „gestern“, „heute“, „morgen“ nach deutschem Kalendertag, sonst `tag(iso)`.
  - `istAngenommen({fragen, antworten, ankunft}): boolean` in `rueckfrage.js`: Die Ankunft stammt aus der angenommenen Weiterfahrt.
  - `zuLaden(reisen, jetzt): id[]`: nicht beendet, kein Entwurf, Beobachtung hat begonnen. Nur für sie lädt die Seite eine Lage.
  - `startseite(reisen, lagen: {[id]: {zeit, lage}|null}, jetzt): {laufend: Flaeche[], geplant: Zeile[], gefahren: Zeile[]}`
  - `Flaeche {id, href, ab, ziel, ankunft: {oben, zeit}, stand, satz, gleis, sprich}`; `stand`, `satz`, `sprich` dürfen null sein.
  - `Gleis {vorbei, zug, hier, vor, schild: {ort, text, zeichen}|null, weiche: 'hinter'|'vor'|null, danach, nach}`: `vorbei`, `vor`, `nach` zählen die kleinen Rechtecke; `hier` ist der Standort im Zug von 0 bis 1, null, wenn man am Umstieg im Schild steht.
  - `Zeile {id, href, tag, zeit, route, ueber, an, vermerk, stoerung}`; `ueber`, `an`, `vermerk`, `stoerung` dürfen null sein.

Regeln, soweit die Spec sie offen lässt:
- **Schild:** Reißt der Plan, der gerissene Umstieg (`weiterStelle(lage).iBruch`), wenn `umstiegBild` dort das Kreuz zeigt. Sonst, etwa beim Ausfall des ersten Zugs, der Ort der Stelle mit ihrem `grund` und Kreuz. Reißt nichts, der erste große Umstieg aus `strecke(lage, …)`, also derselbe wie auf der Reiseseite. Keiner mehr da: `schild: null`.
- **Schildtext:** „knapp, 5 min“. Bei „zu spät“ steht die Zahl vorn: „8 min zu spät“. Bei „verpasst“, „offen“, „unklar“, „geschafft“, „fällt aus“ und „nicht erreichbar“ nur das Wort.
- **Weiche:** `hinter`, wenn es am Ort des Schilds selbst anders weitergeht, `vor`, wenn schon früher. Ohne Stelle null (offene Rückfrage). `danach` und `nach` folgen dann der Weiterfahrt; ohne Weiterfahrt `danach: null, nach: 0`.
- **`zug`:** der, in dem man sitzt oder auf den man wartet; steht man im Schild, der ankommende. Beginnt die Weiterfahrt vor dem aktuellen Zug (`stelle.art === 'ab'`), null.
- **`ankunft.oben`:** `planZeile.geplant ?? planZeile.abweichung?.text`, dahinter „frühestens“, wenn `ankunftZeilen` es sagt.
- **Vermerk:** Entwurf „Ticket zuordnen“; sonst das Problem vom Vorabend in `stoerung`; sonst „Beobachtung ab 14:35“; sonst „wird gleich beobachtet“.
- **`an`** vergleicht mit der gebuchten Ankunft laut Plan: „pünktlich“, „24 min später“, „14 min früher“. Angenommen: „vermutlich an 16:30, 30 min später“. Ohne Ankunft: „Ankunft unbekannt“.

- [ ] **Step 1: Tests schreiben.** `start.test.js`, mit `eine(name)` = `startseite([{...zustand(name).reise, id: 'x', status: 'bereit'}], {x: {zeit: jetzt, lage}}, jetzt)`:

```js
test('Fläche: knapp, ohne Satz, denn das Schild sagt es schon', () => {
	const [f] = eine('knapp').laufend;
	assert.deepEqual({...f, gleis: {...f.gleis, hier: null}}, {
		id: 'x', href: '/reise/x', ab: 'ab 13:02 Köln Hbf', ziel: 'Tübingen Hbf', ankunft: {oben: 'pünktlich', zeit: '16:00'}, stand: null, satz: null,
		gleis: {vorbei: 0, zug: 'ICE 1', hier: null, vor: 0, schild: {ort: 'Stuttgart Hbf', text: 'knapp, 5 min', zeichen: 'gelb'}, weiche: null, danach: 'RE 2', nach: 0},
		sprich: 'Umstieg in Stuttgart Hbf: 5 Minuten, knapp',
	});
	assert.ok(f.gleis.hier > .2 && f.gleis.hier < .3);
});

// Name: [Schild, Zeichen, Weiche, Zug, danach, vor, nach]
const GLEISE = {
	nicht_erreichbar: ['Stuttgart Hbf: 8 min zu spät', 'kreuz', 'hinter', 'ICE 1', 'RE 4', 0, 0],
	verpasst_nein: ['Stuttgart Hbf: verpasst', 'kreuz', 'hinter', 'ICE 1', 'RE 4', 0, 0],
	rueckfrage: ['Stuttgart Hbf: offen', null, null, 'ICE 1', 'RE 2', 0, 0],
	weiter_frage: ['Stuttgart Hbf: 10 min zu spät', 'kreuz', null, 'ICE 1', 'RE 2', 0, 0],
	ausfall_start: ['Göttingen: RE 5 fällt aus', 'kreuz', 'hinter', null, 'RE 7', 0, 1],
	ausfall_anschluss: ['Stuttgart Hbf: fällt aus', 'kreuz', 'hinter', 'ICE 1', 'RE 4', 0, 0],
	halt_fehlt: ['Stuttgart Hbf: nicht erreichbar', 'kreuz', 'vor', 'ICE 1', 'RE 9', 0, 0],
	vorher: ['Hannover Hbf: 12 min zu spät', 'kreuz', 'vor', null, 'RE 7', 0, 1],
	vorher_halt: ['Stuttgart Hbf: 8 min zu spät', 'kreuz', 'vor', 'ICE 1', 'RE 9', 0, 0],
	keine_weiterfahrt: ['Stuttgart Hbf: 8 min zu spät', 'kreuz', 'hinter', 'ICE 1', null, 0, 0],
	drei_umstiege: ['Hamburg Hbf: sicher, 20 min', 'gruen', null, 'RE 10', 'ICE 5', 0, 2],
	spaeterer_riss: ['Leipzig Hbf: 8 min zu spät', 'kreuz', 'hinter', 'RE 10', 'RB 12', 2, 0],
	zwei_gefaehrdet: ['Hamburg Hbf: gefährdet, 3 min', 'rot', null, 'RE 10', 'ICE 5', 0, 2],
	woanders: ['Berlin Hbf: sicher, 10 min', 'gruen', null, 'RE 77', 'ICE 7', 0, 1],
};
```

  Dazu als eigene Tests:
  - `Satz und Ankunft`: für jeden Zustand mit Lage ist `satz` gleich `zusammen(empfehlung(lage).text)`, außer bei den Anlässen „sicher“ und „knapp“, dort null; `ankunft` ist bei `nicht_erreichbar` „geplant 16:00, frühestens“ / „16:30“, bei `ausfall_start` „frühestens“ / „16:00“, bei `keine_weiterfahrt` „geplant 16:00“ / „offen“.
  - `Standort`: `hier` ist 0 bei `abfahrt`, null bei `wartet` und `rueckfrage`, 0 bei `woanders`.
  - `angekommen`: die Lage von `gefahrene('gehalten')` mit Status `bereit` und ohne `eigeneReiseFertig` → eine Fläche, `satz: null`, `gleis.hier: 1`, `schild: null`, `vorbei: 1`.
  - `ohne Umstieg`: `sicher` nur mit dem ersten Zug → `schild: null, danach: null, sprich: null`.
  - `alter Stand`: `lagen.x.zeit` 8 min alt → „Stand “ mit Uhrzeit; 7 min → null.
  - `noch keine Lage`: `abfahrt` mit `lagen: {x: null}` → `laufend` leer, unter `geplant` mit „wird gleich beobachtet“; eine Lage vor Beginn der Beobachtung zählt nicht (`sichtbareLage`).
  - `Geplant`: `vor_beobachtung` → `{tag: 'heute', zeit: '13:02', route: 'Köln Hbf – Tübingen Hbf', ueber: 'über Stuttgart Hbf', vermerk: 'Beobachtung ab 11:02'}` mit `jetzt` am selben Morgen, „morgen“ am Vorabend; `vor_beobachtung_problem` → `stoerung: 'RE 2 fällt aus', vermerk: null`; Entwurf → „Ticket zuordnen“ und `/reise/x/ticket`; drei Umstiege → „über Hamburg Hbf, Berlin Hbf und Leipzig Hbf“.
  - `Gefahren`: `riss_gewechselt` → „an 16:09, 9 min später“, `/reise/x/rueckblick`; `gehalten` „an 16:00, pünktlich“; `angenommen` „vermutlich an 16:30, 30 min später“; `ohne_ankunft` „Ankunft unbekannt“. `istAngenommen` stimmt bei allen gefahrenen Reisen mit dem Vermerk im Protokoll überein.
  - `Reihenfolge`: laufende und geplante nach Abfahrt aufsteigend, gefahrene wie geliefert.
  - `tagWort` über Mitternacht: 03.02. 23:50 um 00:10 am 04.02. → „gestern“; zwei Tage her → „Mi., 03.02.“.
- [ ] **Step 2:** `node --test test/start.test.js` → FAIL.
- [ ] **Step 3:** `tagWort`, `istAngenommen` und `lib/start.js` schreiben. `startseite` in die Schleife der alten Lagen aufnehmen (als laufende Reise mit deren Lage).
- [ ] **Step 4:** Alle Tests → PASS.
- [ ] **Step 5: Commit** „Startseite: was sie sagt“.

### Task 3: Die Startseite umbauen

**Files:**
- Create: `app/app/start.js`
- Modify: `app/app/page.js`, `app/app/logo.js`, `app/app/stil.css`, `app/test/stil.test.js`

**Interfaces:**
- Consumes: `startseite`, `zuLaden` aus Aufgabe 2; `Signal`; `letzteLagen(id, 1)`.
- Produces: `Reiseflaeche({f})`, `Reisezeile({z})`, `Quergleis({gleis})` in `app/start.js`; `LogoGleis()` in `logo.js` (nur die beiden Wege und der grüne Punkt, ohne blaues Quadrat, in `--gleis` und `--weg`).

- [ ] **Step 1: Test schreiben.** `Bausteine kennen weder Datenbank noch Sitzung` um `start.js` erweitern; neuer Test `Startseite: Schild und Zeilen haben ihre Maße`: `.reisezeile` min-height 68px, `.querschild` min-height 64px, keine Regel zu `.reise-karte` mehr. Der Test zu den Container Queries erlaubt zusätzlich `.reiseflaeche`.
- [ ] **Step 2:** `node --test test/stil.test.js` → FAIL.
- [ ] **Step 3: Bausteine und Seite bauen.**
  - **Fläche:** ein Link über alles, mit `Wartet`. Oben zwei Spalten: links `ab` klein und das Ziel (1.6 rem, 700), rechts `ankunft.oben` klein und die Zeit (1.9 rem, 700). Darunter das Gleis, dann der Satz (600) und der Stand. Zwischen zwei Flächen eine Trennlinie, keine Karte.
  - **Gleis:** 9 px stark, Querstrich am Anfang und am Ziel. Hinter dem Punkt blass, vor ihm dunkel. Rechtecke 12 × 24 px. Das Schild trägt Ort, Text und `Signal`. Zugnamen unter dem Gleis, links `zug`, rechts `danach`. Weiche: Der Weg schwingt nach dem Schild (`hinter`) oder davor (`vor`) nach oben und läuft dort weiter, das alte Gleis läuft blass bis zum roten Prellbock; ohne `danach` nur der Prellbock.
  - **Breite:** Container Query in rem auf der Fläche. Unter 19 rem steht das Schild auf eigener Zeile über die ganze Breite, unter 12 rem stehen Ziel und Ankunft untereinander.
  - **Vorlesen:** Das Gleis ist `aria-hidden`, `sprich` steht `sr-only` daneben.
  - **Zeilen** unter den Überschriften „Geplant“ und „Gefahren“: links Tag und Zeit untereinander, dann Route, `ueber`, `an`, `vermerk` oder `stoerung`, rechts `WeiterSymbol`.
  - **Leer:** `LogoGleis` groß, darunter der heutige Text und Knopf, ohne Karte.
  - `VORLAUF_MS` und `Status` entfallen. `redirect` für neue Personen, `Ziehen`, `Kopf`, `Leiste` bleiben.
- [ ] **Step 4:** Alle Tests und Build → PASS, Code 0.
- [ ] **Step 5: Bilder** der sechs Startseiten hell und dunkel, dazu `--breite 320` und `--schrift 23`, `33`, `53` mit `--nur-pruefen` → „ohne Befund“. Ansehen: Schild und Ziel springen zuerst ins Auge, bei `start_riss` ist die Weiche vor und hinter dem Schild zu unterscheiden.
- [ ] **Step 6: Commit** „Startseite im neuen Aufbau“.

### Task 4: Der Rückblick als Daten

**Files:**
- Create: `app/lib/gefahren.js`, `app/test/gefahren.test.js`
- Modify: `app/lib/verkehr.js`, `app/lib/deutung.js`, `app/lib/entschaedigung.js`, `app/test/deutung.test.js`, `app/test/erklaerung.test.js`, `app/test/entschaedigung.test.js`, `app/test/alte-lage.test.js`

**Interfaces:**
- Consumes: `gebuchtAnsicht, spuren` (`deutung.js`), `abweichungVomGebuchten, gleicheFahrt` (`lage.js`), `fuerDichBeendet`, `angenommeneWeiterfahrt`, `minuten, uhr`.
- Produces:
  - `woerter(zug)` bekommt `wer` („der RE 3“, „die U6“) und `mit` („mit dem RE 3“, „mit der U6“).
  - `rueckblick({reise, protokoll, letzteLage}): {satz, ankunft: {zeit, ort, neben, angenommen}|null, zeilen: Zeile[], gebucht, gebuchtWort}`. `gebucht` ist `gebuchtAnsicht(…)`, `gebuchtWort` „wäre 16:30 angekommen“, „hat gehalten“ (nicht abgewichen und nicht gerissen) oder null. Zielort ist `reise.ziel`, in der Beispielreise ohne dieses Feld `reise.zielHalt.name`.
  - Zeilenart `{art: 'wechsel', i, spur, ueberschrift: 'Umgestiegen in'|'Ab', ort, gebucht: {text, wort, zeichen: 'kreuz'|null, minuten}, genommen: {text, wort: 'genommen'|'angenommen', zeichen: 'haken'|null, minuten}|null, weiche: {von, nach, stumpf: 'rot'|'blass', blass}}`. Alle anderen Zeilen haben die Form aus `lib/strecke.js`.
  - `entschaedigungZeile(e): {offen: boolean, wort: 'kein Anspruch'|null}` in `entschaedigung.js`.

Regeln, soweit die Spec sie offen lässt:
- **Vergleich:** die Minuten aus `gebucht.ergebnis.zeilen` (`differenzMin`), nicht aus einem eigenen Aufruf von `vergleich`: `gebuchtAnsicht` schließt den Eintrag vorher ab, sonst fehlte der Vergleich.
- **„Genau am Riss“** heißt: `bruch.index` ist die Stelle der Abweichung, `bruch.offen` ist falsch, und der genommene Zug fährt am selben Bahnhof ab wie der gebuchte. Wer früher aus dem gebuchten Zug steigt oder von woanders fährt, bekommt den Satz mit „Ab …“.
- **`neben`:** „wie geplant“, „24 min später als geplant“, „14 min früher als geplant“, gegen die gebuchte Ankunft laut Plan; angenommen mit „vermutlich“ davor.
- **Strecke nur mit Ankunft.** Ohne Ankunft und unterwegs ist `zeilen` leer: Was gefahren wurde, steht nicht fest, und unterwegs zeigt es die Reiseseite.
- **Züge:** die von `reise.abschnitte`, mit den Zeiten derselben Fahrt aus `letzteLage.plan`. Kennt sie die Fahrt nicht, gelten die Planzeiten mit dem Vermerk „laut Fahrplan“. Ein Fußweg am Ende steht am Ziel wie auf der Reiseseite.
- **Umstieg:** `groesse: 'kompakt'`, `bild: {minuten, wort: null, zeichen: null, notiz: null, sprich}`. Wären die Minuten negativ, steht statt ihrer das Wort „geschafft“.
- **Gebuchter Zug im Block:** „RE 2 15:15“. Wer früher ausstieg: „ICE 1 bis Stuttgart Hbf“. Anderer Bahnhof: Wort „gebucht ab Hamburg Hbf“. Hielt der Zug dort nicht: „gebucht, hielt dort nicht“ mit Kreuz. Minuten nur, wenn er weg war und sie negativ sind.
- **Zurück in der gebuchten Fahrt:** kompakter Umstieg mit `weiche {von: 1, nach: 0}`. Weicht man danach noch einmal ab, ein kompakter Umstieg mit `weiche {von: 0, nach: 1}`; der große Block steht nur an der ersten Abweichung und an der Stelle, ab der die App nur annimmt.
- **„→“ fällt weg:** `zugAnsicht().strecke` „A – B“, `weiter.zeilen[].text` „RE 4 Ulm Hbf 16:10 – Friedrichshafen Stadt 17:24“. Die Tests dazu folgen.

- [ ] **Step 1: Tests schreiben.** `gefahren.test.js`:

```js
const SAETZE = {
	gehalten: 'Du bist wie gebucht angekommen',
	gehalten_spaet: 'Du bist mit der gebuchten Fahrt 24 min später angekommen',
	riss_gewechselt: 'In Stuttgart Hbf war der RE 2 weg. Mit dem IC 8 warst du 21 min früher da',
	riss_gleich: 'In Stuttgart Hbf war der RE 2 weg. Mit dem RE 4 warst du gleich schnell da',
	ausfall_gewechselt: 'In Stuttgart Hbf fiel der RE 2 aus. Mit dem RE 4 warst du gleich schnell da',
	frueher_abgewichen: 'Ab Frankfurt(Main) Flughafen Fernbf bist du mit dem ICE 9 gefahren, 30 min früher als mit der gebuchten Fahrt',
	spaeter_gerissen: 'Ab Frankfurt(Main) Flughafen Fernbf bist du mit dem ICE 9 gefahren, 60 min früher als mit der gebuchten Fahrt',
	zwei_weichen: 'Ab Göttingen bist du mit dem RE 7 gefahren, 60 min früher als mit der gebuchten Fahrt',
	umweg: 'Ab Hamburg-Altona bist du mit dem RE 77 gefahren, gleich schnell wie mit der gebuchten Fahrt',
	anderer_zug: 'Du bist um 16:00 in Tübingen Hbf angekommen',
	angenommen: 'Du bist vermutlich um 16:30 in Tübingen Hbf angekommen',
	angenommen_ohne_zuege: 'Du bist vermutlich um 16:30 in Tübingen Hbf angekommen',
	ohne_ankunft: 'Die Beobachtung ist beendet. Laut Daten kam kein Zug des Plans am Ziel an, etwa weil er ausfiel.',
	ohne_lage: 'Die Beobachtung ist beendet. Laut Daten kam kein Zug des Plans am Ziel an, etwa weil er ausfiel.',
	alt: 'Ab Stuttgart Hbf bist du mit dem RE 4 gefahren',
};
const ARTEN = {
	gehalten: 'start zug umstieg zug ziel', riss_gewechselt: 'start zug wechsel zug ziel', frueher_abgewichen: 'start zug wechsel zug ziel',
	zwei_weichen: 'start wechsel zug umstieg zug ziel', umweg: 'start zug wechsel zug umstieg zug umstieg zug ziel',
	anderer_zug: 'start zug wechsel ziel', angenommen: 'start zug wechsel zug ziel', angenommen_ohne_zuege: 'start zug wechsel ziel',
	alt: 'start zug umstieg zug ziel', ohne_ankunft: '', ohne_lage: '',
};
test('Block: gebuchter Zug weg, genommener mit Haken, Weiche mit Prellbock', () => {
	const w = block('riss_gewechselt');
	assert.deepEqual([w.ueberschrift, w.ort], ['Umgestiegen in', 'Stuttgart Hbf']);
	assert.deepEqual(w.gebucht, {text: 'RE 2 15:15', wort: 'gebucht, war weg', zeichen: 'kreuz', minuten: '−8 min'});
	assert.deepEqual(w.genommen, {text: 'IC 8 15:40', wort: 'genommen', zeichen: 'haken', minuten: '17 min'});
	assert.deepEqual(w.weiche, {von: 0, nach: 1, stumpf: 'rot', blass: false});
});
```

  Dazu als eigene Tests:
  - `Block` je Fall: `ausfall_gewechselt` „gebucht, fiel aus“; `frueher_abgewichen` und `spaeter_gerissen` „ICE 1 bis Stuttgart Hbf“, „gebucht“, ohne Zeichen, `stumpf: 'blass'`; `zwei_weichen` Überschrift „Ab“ / „Göttingen“ und in Hannover Hbf `weiche.von` 1, `nach` 0; `umweg` „Ab“ / „Hamburg-Altona“, „ICE 5 14:20“, „gebucht ab Hamburg Hbf“, zurück in Berlin Hbf; `anderer_zug` genommen „Anderer Zug“.
  - `angenommen`: gebucht „RE 2 15:15“ mit Kreuz, genommen „RE 4 15:45“, „angenommen“, `zeichen: null`, `weiche.blass: true`; Zug RE 4 und Ziel blass, `fuss: 'angenommen'`; in keiner Zeile `art: 'zug'` steht RE 2. `angenommen_ohne_zuege`: `genommen: null`, `weiche.nach: null`, Ziel mit `spur: null` und „angenommen“.
  - `Ankunft`: `riss_gewechselt` `{zeit: '16:09', ort: 'Tübingen Hbf', neben: '9 min später als geplant', angenommen: false}`; `gehalten` „wie geplant“; `angenommen` „vermutlich, 30 min später als geplant“.
  - `noch unterwegs`: `zustand('knapp')` → Satz „Die Reise läuft noch, eine Ankunft steht noch nicht fest.“, `ankunft: null`, `zeilen: []`.
  - `Vergleich fehlt`: `riss_gewechselt`, solange die gebuchte Fahrt noch verfolgt wird (Status `bereit`, `eigeneReiseFertig: true`, `gebuchtFahrt.fertig: false`) → „In Stuttgart Hbf war der RE 2 weg. Du bist mit dem IC 8 gefahren“.
  - `Bahn statt Zug`: `woerter('U6').wer` „die U6“, `.mit` „mit der U6“.
  - `gebuchtWort`: `riss_gewechselt` „wäre 16:30 angekommen“, `frueher_abgewichen` „wäre 16:00 angekommen“, `gehalten` und `gehalten_spaet` „hat gehalten“, `alt` null.
  - `entschaedigungZeile`: 25 % → `{offen: true, wort: null}`; 0 % ohne D-Ticket-Fall → `{offen: false, wort: 'kein Anspruch'}`; Verspätung unbekannt → `{offen: false, wort: null}`.
- [ ] **Step 2:** `node --test test/gefahren.test.js` → FAIL.
- [ ] **Step 3: Umsetzen.** `rueckblick` in die Schleife der alten Lagen aufnehmen, einmal ohne und einmal mit Ankunft.
- [ ] **Step 4:** Alle Tests → PASS.
- [ ] **Step 5: Commit** „Rückblick: Satz und gefahrene Strecke“.

### Task 5: Den Rückblick umbauen

**Files:**
- Create: `app/app/ansage.js`
- Modify: `app/app/reise/[id]/rueckblick/page.js`, `app/app/reise/[id]/page.js`, `app/app/strecke.js`, `app/app/stil.css`, `app/test/stil.test.js`

**Interfaces:**
- Consumes: `rueckblick`, `entschaedigungZeile` aus Aufgabe 4, `tagWort` aus Aufgabe 2.
- Produces: `Satz({text, live})` und `Ankunft({davor, zeit, ort, neben})` in `ansage.js`, mit demselben HTML wie heute auf der Reiseseite, die sie ab jetzt benutzt; `ZEILEN.wechsel` in `strecke.js`. `Stand` lässt das Wort weg, wenn es null ist.

- [ ] **Step 1: Tests anpassen.** In `stil.test.js`: Rückblick aus `spaeter`; Container Queries nur noch auf `.strecke` und `.reiseflaeche`, `.gf-zug` fällt weg; `ansage.js` zu den Bausteinen; keine Regel beginnt mit `.gf-`.
- [ ] **Step 2:** `node --test test/stil.test.js` → FAIL.
- [ ] **Step 3: Baustein `wechsel`.** Blauer Block: Überschrift wie beim Umstieg, dann der gebuchte Zug (Zeichen, Text, Wort, Minuten; mindestens 52 px), die Weiche (`WeicheBild`), der genommene Zug. Ohne Zeichen bleibt dessen Platz leer, damit die Texte auf einer Linie stehen.
- [ ] **Step 4: Seite umbauen.**
  - `Kopf` mit `tagWort(reise.abfahrt)` rechts. Dann Satz, Ankunft, `<Strecke titel="Gefahren" …>`, darunter `gebucht.hinweis`, wenn es ihn gibt. Unterwegs statt Ankunft und Strecke der Link „Zur laufenden Reise“.
  - Zeilen als `details` mit `summary.zeile-auf`, Wort rechts leise, in der Reihenfolge der Spec: Entschädigung (`open` bei Anspruch), Die gebuchte Fahrt, Verspätung im Verlauf, Andere Optionen, Entscheidungen und Wechsel, Was die App angezeigt hat. Leere entfallen, damit auch „Nichts vermerkt.“, „Noch keine Werte …“ und „Keine Alternative weiterverfolgt …“.
  - Inhalte wie heute, ohne Karten. „Die gebuchte Fahrt“ zeigt je Zug das Schild, geplante und tatsächliche Zeiten, Umstiege als Textzeile, die Bruchstelle in `--stoerung`; Verspätung nicht mehr rot, Verfrühung nicht mehr grün. In „Was die App angezeigt hat“ steht das Kopfwort als Text.
- [ ] **Step 5:** Alle Tests und Build → PASS, Code 0.
- [ ] **Step 6: Bilder** `--nur gefahren` hell und dunkel, dazu `verlauf` (unterwegs) und 390 und 320 px mit Schrift 53 → „ohne Befund“. Ansehen: Der Block ist das Auffälligste, bei `zwei_weichen` führen beide Weichen richtig, bei `angenommen` wirkt nichts wie bestätigt. `knapp` und `vor_beobachtung_problem` sehen aus wie vorher.
- [ ] **Step 7: Commit** „Rückblick im neuen Aufbau“.

### Task 6: „So funktioniert’s“ als Daten

**Files:**
- Modify: `app/lib/erklaerung/szenen.js`, `app/lib/erklaerung/texte.js`, `app/test/erklaerung.test.js`

**Interfaces:**
- Consumes: `strecke, streckeGeplant, verbindung` (`lib/strecke.js`), `ankunftZeilen, empfehlung, verbindungZeile`, `rueckblick`.
- Produces, je Szene zusätzlich:
  - `anlegen.zeilen` = `streckeGeplant(reise.abschnitte)`
  - `ansicht: {satz, ankunft, stand, zeilen}` mit `ankunft` aus `ankunftZeilen` und `zeilen` aus `strecke(lage, {ursprung, jetzt})`, neben dem heutigen `seite`: in `unterwegs`, `verspaetung.start`, `verspaetung.stufen[]`, `rueckfrage.vorher`, `.beiFrage` und `.nachher`
  - `alternativen.vorher.verbindungen` und `nachher.verbindungen`: `[{o, zeile, einzelheiten}]` in der Reihenfolge von `reihe`; `alternativen.gewaehlt.zeilen`: die Strecke, nachdem der IC genommen ist
  - `rueckblick.zeilen` und `rueckblick.satz` aus `rueckblick({reise, protokoll, letzteLage})`

- [ ] **Step 1: Tests schreiben.**

```js
test('Strecken der Szenen: dieselben Zeilen wie auf den Seiten', () => {
	const arten = (z) => z.map((x) => x.art).join(' ');
	assert.equal(arten(szene('anlegen').zeilen), 'start zug umstieg zug ziel');
	assert.deepEqual([szene('verspaetung').start, ...szene('verspaetung').stufen].map((x) => x.ansicht.zeilen.find((z) => z.art === 'umstieg').bild.zeichen), ['gruen', 'gelb', 'rot', 'kreuz']);
	assert.equal(arten(szene('alternativen').gewaehlt.zeilen), 'start weiche zug umstieg zug ziel');
	assert.deepEqual(szene('alternativen').gewaehlt.zeilen.filter((z) => z.weiche).map((z) => z.weiche.nach), [1, 0]);
	const r = szene('rueckblick');
	assert.equal(arten(r.zeilen), 'start wechsel zug umstieg zug ziel');
	assert.deepEqual([r.zeilen[1].ueberschrift, r.zeilen[1].ort, r.zeilen[3].ort, r.zeilen[3].weiche.nach], ['Ab', 'Stuttgart Hbf', 'Ulm Hbf', 0]);
	assert.equal(r.satz, 'Ab Stuttgart Hbf bist du mit dem IC 2263 gefahren, 60 min früher als mit der gebuchten Fahrt');
});
```

  Dazu: Alternativen `vorher.verbindungen` in der Reihenfolge RE 4, IC 2263, der IC gesperrt (`o.erlaubt` false, `zeile.zeichen` null), `nachher` IC zuerst und erlaubt; `beiFrage.ansicht.satz` „Sitzt du im RE 4?“; in `rueckfrage.nachher.ansicht` trägt der Umstieg das Wort „geschafft“; zwei Aufrufe von `szenen()` gleich, und `JSON.parse(JSON.stringify(s))` gleich `s`.
- [ ] **Step 2:** `node --test test/erklaerung.test.js` → FAIL.
- [ ] **Step 3: Umsetzen.** `szenen()` gibt sein Ergebnis einmal durch JSON, damit keine `undefined` übrig bleiben. Felder, die nur die nachgebauten Bilder brauchten (`zuege`, `umstiege`, `seite`, die Karten der Alternativen), bleiben bis Aufgabe 7.
- [ ] **Step 4:** Alle Tests → PASS.
- [ ] **Step 5: Commit** „So funktioniert’s: Strecken aus der App“.

### Task 7: Die Szenen mit den echten Bausteinen

**Files:**
- Create: `app/app/so-gehts/bausteine.js`
- Modify: `app/app/so-gehts/{page,abspieler,szenen}.js`, `app/lib/erklaerung/{szenen,texte}.js`, `app/app/stil.css`, `app/test/erklaerung.test.js`, `app/test/stil.test.js`

**Interfaces:**
- Consumes: Szenendaten aus Aufgabe 6; `Satz`, `Ankunft`, `Strecke`, `Verbindung`, `Signal`.
- Produces: `bausteine(szenen): {[id]: {[name]: ReactNode}}`, auf dem Server gerendert. Eine Szene bekommt `{daten, teile, aktiv, ruhig}`. `daten` enthält im Browser keine `zeilen` und `verbindungen` mehr.

- [ ] **Step 1: Tests schreiben.** In `stil.test.js`: „So funktioniert’s“ ohne Ausnahme in „Kein Glas, keine Verläufe, Schatten nur am Blatt“ und im Pfeil-Test (nur `neu/page.js` bleibt); keine der Klassen `klappe`, `empfehlung`, `rechnung`, `ampel` in `so-gehts/szenen.js`. In `erklaerung.test.js`: `abspieler.js` und alles, was es über Importe erreicht, lädt weder `lib/deutung.js`, `lib/lage.js`, `lib/quellen.js` noch `lib/speicher.js`.
- [ ] **Step 2:** Beide Testdateien → FAIL.
- [ ] **Step 3: Szenen umbauen.** Zeittabellen, Untertitel, Steuerung und Dauer bleiben. Das Bild wird `inert`, damit die echten Bausteine darin nicht antippbar oder fokussierbar sind. Zustände, die wechseln, liegen übereinander und blenden mit dem vorhandenen `Wechsel` um; gezeichnet wird jeder mit demselben Baustein.
  1. **Anlegen:** Teilen und Einfügen wie heute, ohne Verlauf und Schatten. Dann baut sich die Strecke Zeile für Zeile auf.
  2. **Unterwegs:** Satz, Ankunft, Strecke; das kommt in dieser Reihenfolge herein.
  3. **Verspätung:** Push, Kurve, darunter ein einzelner Umstiegsblock ohne Auswege (die zeigt die nächste Szene); Grün, Gelb, Rot, Kreuz.
  4. **Alternativen:** Ticket und Schalter in den Formen der Reiseseite, die Verbindungen als Zeilen, das Schloss am gesperrten IC. Er rückt hoch, „Die nehme ich“, dann erscheint die Strecke mit der Weiche.
  5. **Rückfrage:** Satz „Sitzt du im RE 4?“ und die drei Knöpfe ohne Karte, Haken an „Ja, drin“, darunter die Strecke.
  6. **Rückblick:** die Strecke mit Block „Ab Stuttgart Hbf“ und der Weiche zurück in Ulm Hbf, dann „Durch das Umplanen 60 min früher“ als Zähler.
- [ ] **Step 4: Aufräumen.** Nachgebaute Bausteine in `szenen.js`, ihre `sg-`Regeln und die Datenfelder, die niemand mehr liest, entfallen. Tests, die solche Felder festhalten, prüfen dieselben Werte an `zeilen`, `verbindungen` und `satz`.
- [ ] **Step 5:** Alle Tests und Build → PASS, Code 0.
- [ ] **Step 6: Ansehen.** `--nur szenen` hell und dunkel (Endbilder), 390 px mit Schrift 53 → „ohne Befund“. Dazu die Szenen 3, 4 und 6 mit Bewegung, je drei Aufnahmen über ihre Dauer: nie zwei Werte übereinander, die Pause hält alles an, nach „Weiter“ in der Pause steht das Endbild.
- [ ] **Step 7: Commit** „So funktioniert’s mit den echten Bausteinen“.

### Task 8: Alter Stil weg, große Schrift überall

**Files:**
- Modify: `app/app/stil.css`, `app/app/teile.js`, `app/app/reise/[id]/page.js`, `app/app/reise/[id]/woanders/inhalt.js`, `app/app/admin/page.js`, `app/app/reise/[id]/anhaengen/{page,einstiege}.js`, weitere Seiten nur nach Befund; `app/test/stil.test.js`

**Interfaces:**
- Consumes: `Signal`, `umstiegBild`.
- Produces: nichts Neues. `Ampel`, `Umstieg` und `STUFE_KURZ` in `teile.js` entfallen.

- [ ] **Step 1: Tests schreiben.**

```js
test('Stylesheet: jede Klasse kommt in der App vor', () => {
	const js = readdirSync(new URL('../app/', import.meta.url), {recursive: true}).filter((d) => d.endsWith('.js'))
		.map((d) => readFileSync(new URL(encodeURI(d), new URL('../app/', import.meta.url)), 'utf8')).join('\n');
	const zusammengesetzt = /^spur\d$/;
	const klassen = new Set(regeln.flatMap((r) => [...r.selektor.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1])));
	assert.deepEqual([...klassen].filter((k) => !zusammengesetzt.test(k) && !new RegExp(`(?<![\\w-])${k}(?![\\w-])`).test(js)), []);
});
test('Alte Farbnamen sind weg', () => {
	assert.doesNotMatch(css, /--(flaeche|akzent|sicher|knapp|unw|live|glas|schatten|rund|plus-schein)\b/);
});
```

  Dazu: `.nicht-im-plan` ohne `opacity`, Text in `--leise` (gemessen waren hell 3,96 statt 4,5). Weitere zusammengesetzte Namen, die der Test meldet, kommen mit ihrer Fundstelle als Kommentar in die Ausnahme.
- [ ] **Step 2:** → FAIL.
- [ ] **Step 3: Aufräumen.** Umstiege in „Gebuchte Verbindung“ und die Stufe in „Ich bin woanders“ als Wort mit `Signal`; Plaketten in Admin und Anhängen als leiser Text; Verweise auf alte Farbnamen durch die neuen ersetzen, dann löschen.
- [ ] **Step 4: Große Schrift.** `--nur seiten --schrift 53 --nur-pruefen` bei 390 px, heute 27 Befunde. Beheben mit Umbruch und `min-width: 0`, nie mit abgeschnittenem Text → „ohne Befund“, danach auch bei Schrift 33 und 320 px mit 17.
- [ ] **Step 5:** Alle Tests und Build → PASS. Bilder aller Seiten und fünf Reisezustände hell und dunkel gegen den Stand vor der Aufgabe halten: nur gewollte Unterschiede.
- [ ] **Step 6: Commit** „Alter Stil entfernt, große Schrift auf allen Seiten“.

### Task 9: Prüfung aller Seiten, Texte, Bilder für Thomas

**Files:**
- Modify: `PRODUCT.md`, `app/README.md`; Code nur, wenn die Prüfung etwas findet (dann zuerst ein Test)

- [ ] **Step 1: Überlauf.** Alle Reisen, Rückblicke, Startseiten, Szenen und übrigen Seiten mit `--nur-pruefen`: 390 px mit 17, 23, 33 und 53; Reise- und Startseite auch 320 px mit 17 und 53; je hell und dunkel → „ohne Befund“.
- [ ] **Step 2: Bedienung.** Mit einem kurzen Skript im Scratchpad:
  - Tastatur: Startseite, Rückblick und Abspieler nur mit Tab, Enter und Leertaste; der Fokus ist immer zu sehen, im Bild einer Szene landet er nie.
  - Bedienhilfe-Baum: Die Fläche der Startseite nennt Ziel, Ankunft, Umstieg und Stufe; das Gleis ist stumm; der Block im Rückblick ist eine Überschrift der Ebene 2; „gebucht, war weg“ steht als Text.
  - „Bewegung reduzieren“: Auf allen drei Seiten läuft keine Animation.
- [ ] **Step 3: Dasselbe sagen.** Für jeden Zustand mit Lage in der Schau: Satz, Ankunft und Umstieg der Startseite gegen die Reiseseite, als Text verglichen → keine Abweichung.
- [ ] **Step 4: Texte.**
  - `PRODUCT.md`: aktuellste Spezifikation zur Anzeige ist `2026-12-30-stellwerk-design.md`; ein Satz zum Aussehen: Gleis, blaue Umstiege, Weiche nur bei Abweichung von der gebuchten Fahrt.
  - `app/README.md`: „Hauptbildschirm“ ohne „Ankunft mit Ampel“, dafür Satz, Ankunft und Strecke; Startseite und Rückblick; Dateiliste um `lib/strecke.js`, `lib/start.js`, `lib/gefahren.js`, `app/strecke.js`, `test/zustaende.js`, `test/gefahrene.js` und `test/schau/`, mit den Befehlen für Server und Bilder.
- [ ] **Step 5: Schlussprüfung** des ganzen Zweigs (ab `bdb4806`) durch einen frischen Prüfer, mit Review Focus beider Pläne. Wichtige Befunde beheben, jeder mit einem Test, der vorher fehlschlug.
- [ ] **Step 6:** Alle Tests, Build → PASS, Code 0. Commit „Prüfung und Texte zum neuen Aussehen“, Push.
- [ ] **Step 7: Bilder für Thomas** in doppelter Auflösung: Startseite (mehrere Reisen, Riss, leer), Rückblick (gehalten, am Riss umgestiegen, zwei Weichen, angenommen), die sechs Szenen; hell und dunkel. Dazu, was er auf dem iPhone selbst prüfen sollte. Die Frage nach dem Veröffentlichen kommt getrennt.
