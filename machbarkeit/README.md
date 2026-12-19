# Machbarkeitstest

Beobachtet ein bis zwei Züge einer Strecke von außen und schreibt alle 5 Minuten mit: Verspätung, Prognosen je Halt und Alternativen ab den bis zu fünf kommenden Halten. Jede Runde fragt zwei Quellen parallel ab:

- **bahn:** die inoffizielle Bahn-Schnittstelle über den Community-Client `db-vendo-client`
- **transitous:** die offene Schnittstelle von transitous.org

## Lokal starten

Braucht Node 22 oder neuer.

```bash
npm install
```

```bash
npm run beobachten
```

Das Skript wählt die nächsten zwei durchgehenden Fernzüge München–Hamburg, auch solche, die bis zu 90 Minuten vorher abgefahren sind, und läuft, bis beide am Ziel sind. Die Rohantworten landen in `daten/<strecke>-<datum>.jsonl`, eine Zeile pro Runde.

| Einstellung | Wirkung | Standard |
| --- | --- | --- |
| `--einmal` | nur eine Runde | aus |
| `STRECKE` | `muenchen-hamburg` oder `hamburg-goeppingen` | `muenchen-hamburg` |
| `ZUEGE` | bestimmte Züge, etwa `"ICE 882,ICE 682"` | die nächsten zwei |
| `NUR` | nur eine Quelle, `bahn` oder `transitous` | beide |
| `BAHN_PROFIL` | Schnittstelle des Clients: `dbnav`, `db` oder `dbweb` | `dbnav` |
| `TAKT_MIN` | Abstand der Runden in Minuten | 5 |
| `VORLAUF_MIN` | wie weit zurück die Zugsuche beginnt | 90 |

Die gewählten Züge stehen in `daten/zustand-<strecke>.json`. Wer andere Züge will, löscht diese Datei.

## Offizielle Bahn-Prognose dazunehmen

Die Schnittstelle **OpenBoards** aus dem DB API Marketplace liefert die Ankunftstafel eines Bahnhofs mit Plan- und Echtzeit und Gleis, direkt von der Bahn. Eine Verbindungssuche bietet sie nicht. Das Skript nutzt sie als Vergleich: Für die beobachteten Züge schreibt es die offizielle Ankunftsprognose am Zielbahnhof neben die von Transitous. Diese Bahn-Prognose entscheidet später über die 20-Minuten-Regel der Zugbindung.

Dafür brauchst du einen eigenen Zugang:

1. Im [DB API Marketplace](https://developers.deutschebahn.com/db-api-marketplace) ein Konto anlegen.
2. Eine Anwendung erstellen. Zertifikat, Beschreibung und OAuth-Umleitungs-URL bleiben leer.
3. [OpenBoards](https://developers.deutschebahn.com/db-api-marketplace/apis/product/open-boards) im Plan „Free" für diese Anwendung abonnieren. Der Plan ist kostenlos und erlaubt 10 Abfragen pro Sekunde.
4. Client-ID und Schlüssel in eine Datei `.env` in diesem Ordner schreiben. Git ignoriert sie.

```
DB_CLIENT_ID=deine-client-id
DB_API_KEY=dein-schluessel
```

`npm run einmal` und `npm run beobachten` lesen die Datei von selbst. Ist kein Zugang gesetzt, überspringt das Skript diese Quelle. Mit Zugang erscheint je Runde eine Zeile `offiziell (Hamburg Hbf): ICE 882 +20 min  Gleis 12`, und die Auswertung zeigt, wie weit Transitous von der offiziellen Prognose abweicht.

Die frühere Schnittstelle Timetables steht nicht mehr im Katalog des Marketplace.

## Auswerten

```bash
node auswerten.mjs daten/muenchen-hamburg-2026-12-19.jsonl
```

Zeigt je Quelle Fehlerquote und Antwortzeit und je Zug, wie sich die Prognose für das Ziel von Runde zu Runde verändert hat.

## Auf Vercel prüfen

`api/probe.mjs` ist eine einzelne Probe ohne Speicher. Sie beantwortet nur die Frage, ob beide Quellen von Vercel aus antworten. Diesen Ordner als eigenes Vercel-Projekt bereitstellen und dann `/api/probe` aufrufen. Die Antwort nennt je Quelle Erfolg, Antwortzeit und Fehlermeldung. Die Datei kommt ohne Pakete und ohne andere Dateien aus; für OpenBoards braucht das Projekt die Variablen `DB_CLIENT_ID` und `DB_API_KEY`.

Ergebnis vom 19.12.2026 aus Frankfurt (fra1): Transitous Verbindungssuche 167 ms, Transitous Zuglauf 37 ms mit Echtzeit, OpenBoards 111 ms mit 36 Ankünften. Beide Quellen antworten von Vercel aus.

## Stand 19.12.2026

- **Transitous** antwortet aus einer Cloud-Umgebung ohne Fehler, typisch in gut 200 ms. Für fahrende ICEs liefert eine Zugabfrage die Verspätung an den bereits passierten Halten und Prognosen für die kommenden, und die Suche ab den kommenden Halten liefert Alternativen.
- **bahn.de über den Community-Client** ist gesperrt. Alle drei Profile (`dbnav`, `db`, `dbweb`) scheitern, sowohl aus der Cloud als auch vom eigenen Rechner, zwei davon mit `OPS_BLOCKED`. Der Client ist mit Version 6.11.3 bereits aktuell. Diese Quelle fällt aus Version 1 heraus.
- **Offizielle Schnittstelle OpenBoards** antwortet mit eigenem Zugang und ist gegen echte Antworten getestet. Für den um 88 Minuten verspäteten ICE 618 nannten Transitous und die Bahn-Tafel dieselbe Ankunft in Hamburg Hbf (11:55 statt 10:27). Ungeprüft ist, wie ein Zugausfall in der Antwort aussieht, weil im Test keiner vorkam.
- Die Anleitung des Clients warnt selbst, dass die Bahn-Schnittstellen willkürlich sperren und unzuverlässig geworden sind, und empfiehlt Transitous als Ausweg.
