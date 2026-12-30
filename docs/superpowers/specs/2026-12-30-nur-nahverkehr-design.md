# Ticketart „Nur Nahverkehr“

**Wozu:** Wer mit dem Deutschland-Ticket fährt, hat keine Zugbindung, darf aber keine Fernzüge nehmen. Sparpreis und Flexpreis bilden das nicht ab: Der eine meldet eine Zugbindung, die es nicht gibt, der andere schlägt ICEs vor.

**Entschieden (Thomas, 30.12.2026):** eine dritte Ticketart. Fernzüge verschwinden dabei ganz, auch als Notlösung.

## Wege

1. **Dritte Ticketart (gewählt):** Suche, Erlaubnis und Anzeige richten sich nach `ticket.art === 'nahverkehr'`.
2. Flexpreis mit Schalter „ohne Fernzüge“: Zwei Angaben für eine Sache, „Flexpreis“ ist beim Deutschland-Ticket das falsche Wort.
3. Nur die Anzeige filtern: Die Suche liefert höchstens sechs Verbindungen. Fernzüge verdrängten weiter die Regionalzüge.

## Verhalten

- **Auswahl:** auf der Ticketseite „Nur Nahverkehr“. In einem Entwurf ohne Fernzug vorausgewählt, wenn der Schalter „Deutschland-Ticket“ an ist. Dann entfällt „Welche Züge stehen auf dem Ticket?“: Es gilt für alle.
- **Reise mit Fernzug:** nicht wählbar, mit dem Zug als Grund.
- **Suche:** Alternativen, Plan B, „Ich bin woanders“ und die gebuchte Fahrt im Rückblick suchen nur Regionalzüge und S-Bahnen, dazu wie bisher Busse auf der letzten Meile. Was aus früheren Suchen noch Fernzüge enthält, zählt nicht. Wechselt die Ticketart, wird neu gesucht.
- **Im Fernzug gemeldet:** „Ich bin woanders“ nimmt einen eingetippten ICE weiter an. Das ist eine Tatsache, kein Vorschlag.
- **Anhängen:** nur Nahverkehr. Angehängte Züge deckt das Ticket mit, es gibt keine „getrennten Fahrscheine“.
- **Zugbindung:** eigener Zustand `nahverkehr`, eine Zeile „Nur Nahverkehr: keine Zugbindung“. Kein Handschalter, keine Meldungen, keine Schwelle in der Kurve.
- **Rückblick:** mit Deutschland-Ticket ein Fall für die ganze Reise (1,50 € ab 60 min). Ohne den Schalter Prozent wie bisher, mit dem Hinweis, dass für Zeitkarten und Ländertickets feste Beträge gelten.

**Nicht dabei:** Verbindungen in der App selbst suchen; Busse vor oder zwischen Zügen; einzelne ICs, die für das Deutschland-Ticket freigegeben sind.

## Schritte

1. `lib/ticket.js`: `nurNahverkehr(reise)`, `ohneZugbindung(ticket)`, `ersterFernzug(reise)`; `ticketZuordnen`, `ticketNach`, `pruefeVerbindung`.
2. `lib/lage.js`: Zustand, Erlaubnis, Filter der Suchergebnisse. Texte in `lib/deutung.js`, Schwelle in `lib/kurve.js`.
3. Suchen in `lib/runde.js` und `lib/woanders.js` mit `nurNah`.
4. `lib/entschaedigung.js` und Rückblick.
5. Ticketseite, Reiseseite, Anhängen, Einstellungen, Doku. Prüfung im Browser.
