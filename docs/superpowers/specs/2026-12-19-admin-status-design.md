# Admin- und Statusseite für Weichenlotse

## Zweck
Der Besitzer der App will vom iPhone aus sehen, ob unterwegs alles läuft (Takt, Datenquellen, Push), und Personen wie Charlotte verwalten, ohne in Vercel zu gehen. Den Link zum fertigen Kurzbefehl soll nur er setzen können.

## Ziele
- Rolle „Admin“ für genau die Personen in der Vercel-Variable `ADMIN` (Name wie unter „Angemeldet als …“, mehrere mit Komma).
- `/admin`, nur für Admins, erreichbar aus den Einstellungen:
  - Kurzbefehl: Feld für den iCloud-Link mit Speichern, Format wird geprüft, Leeren entfernt ihn.
  - Personen: Name, Zahl der Reisen, Passkeys, Push-Geräte, zuletzt aktiv; offene Einladungen mit Löschen.
  - Reisen: alle mit Person, Status, Runden, Lücken im Takt, letzte Runde.
  - Verbrauch: Suchen heute von 600, Reisen, die Claude gelesen hat.
- `/status`, nur für Admins: prüft beim Öffnen live Datenbank, Transitous, DB-API (OpenBoards) und Claude, je mit Ampel und Antwortzeit; ob der Zeitgeber in den letzten 10 Minuten gerufen hat, solange eine Reise läuft; ob Push-Schlüssel da sind; Knopf „Probe-Push an mich“.

## Nicht-Ziele
- Keine Rechte für andere Personen ändern, keine Personen löschen.
- Keine öffentliche Statusseite.

## Anti-Ziele
- Charlotte oder andere sehen keine fremden Reisen mehr (auch nicht über `/api/stand`).
- Keine Schlüssel oder Codes im Klartext auf den Seiten.

## Ansätze
1. **Admin über Vercel-Variable, Daten aus der vorhandenen Datenbank (gewählt).** Eine Variable bestimmt den Admin, der Kurzbefehl-Link liegt in der Tabelle `einstellungen`. Einfach, kein neues Konzept.
2. Admin als Spalte in der Datenbank: flexibler, braucht aber einen ersten Admin, der irgendwo herkommt (wieder eine Variable).
3. Externes Monitoring (z. B. Vercel-Drains, Uptime-Dienst): mehr Aufwand, beantwortet nicht „läuft meine Reise“.

## Festlegungen
- `KURZBEFEHL_LINK` als Vercel-Variable entfällt; der Link steht in `einstellungen` unter `kurzbefehl`.
- `/api/stand` nur noch für Admins.
- Der Takt schreibt seinen letzten Aufruf in `einstellungen` (`takt`), damit `/status` ihn zeigen kann.

## Dem Bauenden überlassen
Aufbau der Prüfungen (Zeitlimits je Quelle), Darstellung der Tabellen auf dem iPhone, Wortlaut.
