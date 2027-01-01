# Weichenlotse: App

Next.js-Projekt, auf Vercel als Projekt `weichenlotse` bereitgestellt (Region Frankfurt).

## Was sie tut

1. **Reise anlegen:** Den im DB Navigator geteilten Verbindungstext einfügen (`/neu`) oder per Kurzbefehl an `/api/reise` schicken. Ein fester Parser liest ihn.
2. **Ticket zuordnen:** Welche Züge auf dem Ticket stehen, Sparpreis, Flexpreis oder „Nur Nahverkehr“ (dann gilt es für alle Züge, und die App sucht nur Regionalzüge und S-Bahnen).
3. **Beobachten:** Ab zwei Stunden vor Abfahrt rechnet die App alle 5 Minuten eine Runde, auch wenn sie nicht geöffnet ist. Am Vorabend ab 19 Uhr prüft sie die Reise einmal und meldet sich nur bei einem Problem.
4. **Öffnen und Übersicht:** Beim Öffnen (`/`) springt die App in die laufende Reise, bei mehreren in die zuletzt geöffnete, sonst in die Übersicht (`/reisen`). Dort stehen laufende Reisen mit Ankunft und dem nächsten Umstieg oder dem, was zu tun ist, darunter geplante und gefahrene. Links in der App führen immer nach `/reisen`, nie nach `/`.
5. **Reiseseite:** ein Satz, was zu tun ist, die erwartete Ankunft und die Strecke von oben nach unten. Umstiege sind blaue Blöcke mit Minuten, Wort und Ampel. Reißt der Plan, zweigt dort eine Weiche zu den Auswegen ab, mit „Die nehme ich“. Darüber oder darunter die Zugbindung als Zeile mit Handschalter, darunter weitere Alternativen ab den kommenden Halten.
6. **Rückblick:** dieselbe Strecke, wie sie gefahren wurde. Weichen stehen dort, wo man die gebuchte Fahrt verlassen hat. Aufklappen lassen sich Entschädigung, die gebuchte Fahrt, die Verspätungskurve und was die App wann angezeigt hat.

## Aufbau

- `lib/parser.js`: liest den geteilten Text.
- `lib/quellen.js`: Datenschicht. Transitous für Zuglauf, Verbindungen und Bahnhofssuche; OpenBoards für die Prognose der Bahn je Bahnhof.
- `lib/lage.js`: die Rechnung ohne Netz und Datenbank: Ampel, erwartete Ankunft, Zugbindung, Alternativen.
- `lib/runde.js`: eine Runde für eine Reise: abfragen, rechnen, ablegen.
- `lib/vorabend.js`: die Prüfung am Vorabend.
- `lib/ticket.js`: was das Ticket angeht: Ticketarten, gebuchte Fernzüge, ab wann die Zugbindung fällt.
- `lib/deutung.js`: aus der Lage werden die Wörter und Zahlen, die Seite und Push zeigen. Keine Seite deutet selbst.
- `lib/start.js`, `app/route.js`, `app/reisen/`: wohin das Öffnen führt, und die Übersicht. Die zuletzt geöffnete Reise merkt sich das Gerät (`app/reisemerken.js`).
- `lib/strecke.js`, `lib/gefahren.js`: Gleis, Umstiege und Weichen als Daten, für Reiseseite und Rückblick. `app/strecke.js`, `app/ansage.js` und `app/signal.js` zeichnen sie.
- `lib/erklaerung/`, `app/so-gehts/`: „So funktioniert’s“, eine erfundene Reise in sechs Szenen aus denselben Bausteinen.
- `lib/gebucht.js`, `lib/kurve.js`, `lib/entschaedigung.js`, `lib/vermerke.js`: der Rückblick.
- `lib/anhaengen.js`, `lib/meile.js`: Züge vorn oder hinten anhängen, am Ende auch Bus, Straßenbahn und U-Bahn.
- `lib/rueckfrage.js`, `lib/woanders.js`: „Sitzt du im …?“ und „Ich bin woanders“.
- `lib/melden.js`, `lib/push.js`: wann sich die App meldet, und der Versand. Kommt eine Meldung auf keinem Gerät an, wiederholt sie die nächste Runde bis zu 30 Minuten lang.
- `lib/speicher.js`: Postgres (Neon). Die Tabellen legt die App selbst an: `reisen`, `lagen` (eine Zeile je Runde), `protokoll`, `zaehler` (Abrufe je Tag), `benutzung` (zuletzt offen, Name), `zugaenge` (Codes für den Kurzbefehl), `abos` (Push), `einstellungen`. 30 Tage nach einer Runde löscht der Takt ihre Rohdaten (`lagen.roh`), wenn die Reise beendet ist; der Rückblick braucht sie nicht. `person` ist überall die Nutzer-ID der Pforte.
- `lib/pforte.js`, `proxy.js`, `lib/zugang.js`: der Zugang auf dem Server. `proxy.js` ist die erste Schranke, jede Seite, Aktion und Schnittstelle prüft außerdem selbst.
- `lib/zugang-browser.js`, `app/aktion.js`: der Zugang im Browser. Aktionen immer über `Formular` oder `ausfuehren` aufrufen, nie direkt.
- `app/`: Bildschirme und Schnittstellen. `/api/takt` wird alle 5 Minuten von einem externen Zeitgeber aufgerufen und rechnet bis zu drei Reisen nebeneinander (`lib/takt.js`).

## Regeln der Rechnung

- Ampel aus dem Puffer am Umstieg: ab 10 Minuten sicher, 4 bis 9 knapp, 0 bis 3 gefährdet, darunter voraussichtlich nicht erreichbar. Wächst die Verspätung, zählt der Zuwachs der letzten Viertelstunde vom Puffer ab.
- Zugbindung: aufgehoben, wenn die Prognose der Bahn am Ticketziel mindestens 20 Minuten zeigt (60, wenn das Ticket im Ausland beginnt oder endet; Basel Bad Bf zählt als Deutschland), ein Zug des Tickets ausfällt oder am Ausstieg nicht hält, ein Anschluss vor dem Ticketziel verpasst ist oder der Handschalter gesetzt ist. „Womöglich aufgehoben, zu prüfen“, wenn nur die eigene Rechnung dafür spricht: Dann schaut man im DB Navigator nach und bestätigt es in der App.
- Abfragen: höchstens 600 Verbindungssuchen am Tag bei Transitous. Ruhig alle 15 Minuten ab bis zu fünf Orten, unruhig alle 5 Minuten ab den zwei wichtigsten. Ist das Kontingent aufgebraucht, sucht die App nirgends mehr und sagt das; ab 0 Uhr geht es weiter.

## Variablen im Vercel-Projekt

`DATABASE_URL`, `DB_CLIENT_ID`, `DB_API_KEY`, optional `ANTHROPIC_API_KEY`. Schlüssel gehören nicht in den Code. Für den Login braucht die Produktion keine Variable; `PFORTE_URL` und `PFORTE_TEST_USER` dürfen dort nicht gesetzt sein.

## Login

Angemeldet wird in der [Pforte](https://login.040labs.de), dem gemeinsamen Login der 040labs-Apps, über das Paket [`pforte-auth`](https://github.com/tom-h2o/pforte-auth). Das Kürzel dieser App ist `weichenlotse`. Wer hinein darf, steht in der Pforte; eingeladen wird dort unter `/admin`. Die Rolle `admin` sieht `/admin` und `/status`; auf `/admin` steht auch der iCloud-Link des fertigen Kurzbefehls.

- Der Zugang gilt eine Stunde und wird im Hintergrund erneuert. Endet die Sitzung oder ist die Pforte gestört, bleiben Eingaben und eine offene Reise stehen.
- Der Login klappt nur unter `weichenlotse.040labs.de`. `weichenlotse.vercel.app` leitet dorthin um, außer unter `/api/`.
- Ohne Cookie kommen nur zwei Schnittstellen aus: `/api/takt` (Geheimnis des Zeitgebers) und `/api/reise` (Code aus `/zugang` für den Kurzbefehl). Der Code gilt weiter, wenn die Pforte jemandem den Zugang nimmt; ein Admin löscht ihn auf `/admin`.
- Vorschauen haben die Datenbank der Produktion. Der Testnutzer von `pforte-auth` ist dort gesperrt (`lib/pforte.js`), sie zeigen also nur „Gerade nicht erreichbar“ oder die Anmeldung.

## Lokal prüfen

```bash
npm test
```

```bash
PGLITE=speicher node skripte/probe.mjs "München Hbf" "Hamburg Hbf" 60 direkt
```

Die App lokal mit Testnutzer und leerer Datenbank, im Browser unter `localhost`, nicht `127.0.0.1`:

```bash
PGLITE=speicher PFORTE_TEST_USER='{"id":"dev-1","name":"Test","role":"admin"}' npm run dev
```

Dieselbe App mit erfundenen Reisen in allen Zuständen, unter `localhost:3100`. Die laufenden stehen in `test/zustaende.js`, die gefahrenen in `test/gefahrene.js`; auch die Tests rechnen mit ihnen. Nichts davon verlässt den Rechner:

```bash
node test/schau/server.mjs > schau.log
```

Dazu Bilder aller Seiten und die Prüfung, dass nichts über den Rand läuft (braucht Playwright mit Chromium). `--schrift 53` ist die größte Stufe am iPhone, alle Schalter stehen oben in der Datei:

```bash
SCHAU_LOG=schau.log node test/schau/foto.mjs bilder --dunkel --schrift 53
```

Der Login im echten Browser gegen eine Ersatz-Pforte (braucht Playwright mit Chromium):

```bash
PFORTE_URL=http://localhost:3998 npm run build && node test/pforte/browser.mjs
```

Die Tests laufen auch auf GitHub, bei jedem Pull Request und jedem Stand von `main` (`.github/workflows/pruefen.yml`).

`probe.mjs` sucht einen fahrenden Zug, legt daraus eine Reise in einer Datenbank im Arbeitsspeicher an und rechnet eine Runde.
