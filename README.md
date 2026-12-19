# Weichenlotse

Eine kleine Web-App für Bahnreisen: Sie zeigt unterwegs, wie man gerade am schnellsten ans Ziel kommt, welche Alternativen mit dem eigenen Ticket erlaubt sind und wie verlässlich jede Option ist. Privates Hobbyprojekt, nicht kommerziell.

- `app/`: die App (Next.js auf Vercel, Postgres bei Neon).
- `machbarkeit/`: Skripte, mit denen die Datenquellen vorab geprüft wurden.

## Datenquellen

- Zugläufe und Verbindungen: [Transitous](https://transitous.org), Quellen unter https://transitous.org/sources/
- Prognose je Bahnhof: OpenBoards aus dem DB API Marketplace

## Lizenz

MIT, siehe `LICENSE`.
