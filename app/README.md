# Weichenlotse: App

Next.js-Projekt, auf Vercel als Projekt `weichenlotse` bereitgestellt (Region Frankfurt).

## Was sie tut

1. **Reise anlegen:** Den im DB Navigator geteilten Verbindungstext einfügen (`/neu`) oder per Kurzbefehl an `/api/reise` schicken. Ein fester Parser liest ihn.
2. **Ticket zuordnen:** Welche Züge auf dem Ticket stehen, Sparpreis oder Flexpreis.
3. **Beobachten:** Ab zwei Stunden vor Abfahrt rechnet die App alle 5 Minuten eine Runde, auch wenn sie nicht geöffnet ist.
4. **Hauptbildschirm:** erwartete Ankunft mit Ampel, Ticketstatus in drei Zuständen mit Handschalter, aktueller Plan, Alternativen ab den kommenden Halten, „Die nehme ich“.
5. **Rückblick:** was angezeigt wurde, was gewählt wurde, wann man ankam und wann man mit den anderen Optionen angekommen wäre.

## Aufbau

- `lib/parser.js`: liest den geteilten Text.
- `lib/quellen.js`: Datenschicht. Transitous für Zuglauf, Verbindungen und Bahnhofssuche; OpenBoards für die Prognose der Bahn je Bahnhof.
- `lib/lage.js`: die Rechnung ohne Netz und Datenbank: Ampel, erwartete Ankunft, Zugbindung, Alternativen.
- `lib/runde.js`: eine Runde für eine Reise: abfragen, rechnen, ablegen.
- `lib/deutung.js`: aus der Lage werden die Wörter und Zahlen, die Seite und Push zeigen.
- `lib/gebucht.js`, `lib/kurve.js`, `lib/entschaedigung.js`, `lib/vermerke.js`: der Rückblick.
- `lib/anhaengen.js`, `lib/meile.js`: Züge vorn oder hinten anhängen, am Ende auch Bus, Straßenbahn und U-Bahn.
- `lib/rueckfrage.js`, `lib/woanders.js`: „Sitzt du im …?“ und „Ich bin woanders“.
- `lib/melden.js`, `lib/push.js`: wann sich die App meldet, und der Versand. Kommt eine Meldung auf keinem Gerät an, wiederholt sie die nächste Runde bis zu 30 Minuten lang.
- `lib/speicher.js`: Postgres (Neon). Die Tabellen legt die App selbst an: `reisen`, `lagen` (eine Zeile je Runde), `protokoll`, `zaehler` (Abrufe je Tag), `benutzung`, `zugaenge`, `einladungen`, `passkeys`, `proben`, `abos` (Push), `einstellungen`. 30 Tage nach einer Runde löscht der Takt ihre Rohdaten (`lagen.roh`), wenn die Reise beendet ist; der Rückblick braucht sie nicht.
- `lib/zugang.js`: Zugangscode pro Person.
- `app/`: Bildschirme und Schnittstellen. `/api/takt` wird alle 5 Minuten von einem externen Zeitgeber aufgerufen und rechnet bis zu drei Reisen nebeneinander (`lib/takt.js`).

## Regeln der Rechnung

- Ampel aus dem Puffer am Umstieg: ab 10 Minuten sicher, 4 bis 9 knapp, 0 bis 3 gefährdet, darunter voraussichtlich nicht erreichbar. Wächst die Verspätung, zählt der Zuwachs der letzten Viertelstunde vom Puffer ab.
- Zugbindung: aufgehoben, wenn die Prognose der Bahn am Ticketziel mindestens 20 Minuten zeigt, ein Zug des Tickets ausfällt, ein Anschluss vor dem Ticketziel verpasst ist oder der Handschalter gesetzt ist. „Womöglich aufgehoben, zu prüfen“, wenn nur die eigene Rechnung dafür spricht: Dann schaut man im DB Navigator nach und bestätigt es in der App.
- Abfragen: höchstens 600 Verbindungssuchen am Tag bei Transitous. Ruhig alle 15 Minuten ab bis zu fünf Orten, unruhig alle 5 Minuten ab den zwei wichtigsten. Ist das Kontingent aufgebraucht, sucht die App nirgends mehr und sagt das; ab 0 Uhr geht es weiter.

## Variablen im Vercel-Projekt

`DATABASE_URL`, `DB_CLIENT_ID`, `DB_API_KEY`, optional `ANTHROPIC_API_KEY`, `PRUEFCODE`, `ZUGANGSCODES` (`name:code,name:code`, Code mindestens 16 Zeichen) und `ADMIN` (Personenname wie unter „Angemeldet als …“, mehrere mit Komma). Admins sehen `/admin` und `/status`; auf `/admin` steht auch der iCloud-Link des fertigen Kurzbefehls. Schlüssel gehören nicht in den Code.

Zugänge erzeugt die App selbst: Ein Einladungslink (`/einladung/<token>`) gilt einmal und sieben Tage; das Einlösen legt einen Code für das Gerät an, gespeichert wird nur dessen Hash. Unter `/zugang` gibt es den Code für den Kurzbefehl und Einladungen für weitere Personen. Zur Wiederanmeldung dient ein Passkey (WebAuthn, `lib/passkey.js`): Er wird unter `/zugang` angelegt, gespeichert wird nur der öffentliche Schlüssel, und er gilt für die Domain, unter der er angelegt wurde. Für einen vergebenen Namen (auch die in `ADMIN` und `ZUGANGSCODES`) erzeugt den Link nur die Person selbst oder ein Admin; ein neuer Link ersetzt den offenen alten. Die erste Einladung entsteht über `POST /api/einladung` mit dem eigenen Code aus `ZUGANGSCODES`.

## Lokal prüfen

```bash
npm test
```

```bash
PGLITE=speicher node skripte/probe.mjs "München Hbf" "Hamburg Hbf" 60 direkt
```

Die Tests laufen auch auf GitHub, bei jedem Pull Request und jedem Stand von `main` (`.github/workflows/pruefen.yml`).

Das zweite Kommando sucht einen fahrenden Zug, legt daraus eine Reise in einer Datenbank im Arbeitsspeicher an und rechnet eine Runde.
