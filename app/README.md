# Weichenlotse: App

Next.js-Projekt, auf Vercel als Projekt `weichenlotse` bereitgestellt (Region Frankfurt, hinter dem Zugriffsschutz).

Bisher gibt es nur den Sammler. Er schreibt eine Fahrt im 5-Minuten-Takt mit: Zuglauf und Alternativen von Transitous, Prognose der Bahn von OpenBoards. Abgelegt wird in Neon Postgres, Tabellen `runden` und `zustand`.

- `app/api/takt/route.js`: wird alle 5 Minuten von außen aufgerufen. `?warten=1` gibt die Kurzfassung der Runde zurück, `?test=1` beobachtet zur Prüfung den nächsten Zug München–Hamburg.
- `lib/fahrten.js`: die Fahrten, die mitgeschrieben werden. Ohne Fahrt fragt der Sammler keine Quelle ab.
- `lib/sammler.js`: eine Runde. Alternativen jede dritte Runde, bei Verspätung ab 5 Minuten oder Ausfall jede Runde.

Variablen im Vercel-Projekt: `DB_CLIENT_ID`, `DB_API_KEY`, `DATABASE_URL`. Schlüssel gehören nicht in den Code.
