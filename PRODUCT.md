# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Thomas, der Besitzer und Hauptnutzer, und ein kleiner Kreis eingeladener Personen (z. B. Charlotte). Eine Öffnung für weitere Leute ist nicht geplant. Alle nutzen die App auf dem iPhone, als Web-App vom Home-Bildschirm.

Die App muss vor allem in zwei Momenten funktionieren:

- **Kurzer Blick im Zug:** Handy raus und auf einen Blick sehen, ob die Reise noch passt.
- **Umstieg unter Zeitdruck:** am Bahnsteig oder kurz vor dem Umstieg schnell entscheiden, welcher Zug jetzt der richtige ist.

Eine Reise anlegen (vor der Fahrt) und der Rückblick (nach der Fahrt) gehören dazu, sind aber nicht die Momente, an denen sich die App messen muss.

## Product Purpose

Weichenlotse beobachtet eine Bahnreise mit Umstiegen. Die App zeigt unterwegs, wie man gerade am schnellsten ans Ziel kommt, welche Alternativen mit dem eigenen Ticket erlaubt sind und wie verlässlich jede Option ist.

Erfolg heißt: Wer im Zug oder am Bahnsteig auf die App schaut, weiß sofort, was zu tun ist, und kann sich auf die Einschätzung verlassen.

Die App ist ein privates Hobbyprojekt und nicht kommerziell.

## Positioning

Was der DB Navigator so nicht leistet:

- **Ein klarer Satz, was zu tun ist.** Die App gibt eine Empfehlung statt vieler Daten, die man selbst deuten muss, z. B. „Bis Kassel sitzen bleiben, dann zügig in RE 2. 6 min.“
- **Die Zugbindung im Blick.** Die App zeigt, was man mit dem eigenen Ticket gerade fahren darf, wann die Zugbindung womöglich oder sicher aufgehoben ist, und was man im DB Navigator prüfen sollte.
- **Eine ehrliche Einschätzung.** Ob ein Anschluss hält, zeigt die App in Stufen (sicher, knapp, gefährdet, voraussichtlich nicht erreichbar), auch mit Trend. Sie sagt dazu, woher die Angabe stammt: Prognose der Bahn oder eigene Rechnung.

Push-Meldungen gibt es, sie sind aber Mittel zum Zweck und nicht das Unterscheidungsmerkmal.

## Operating Context

- **Unterwegs:** im fahrenden Zug, am Bahnsteig, beim Umsteigen. Oft mit wenig Zeit, einer Hand frei und schwankendem Netz. Die Reiseseite frischt sich etwa jede Minute selbst auf.
- **Reise anlegen:** Ein iOS-Kurzbefehl teilt die Verbindung aus dem DB Navigator, und Claude liest Ticket und Verbindung daraus. Fehlende Stücke lassen sich in der App vorn oder hinten anhängen (Notnagel).
- **Bezug zum DB Navigator:** Er bleibt das System für Tickets und für die offizielle Aufhebung der Zugbindung. Weichenlotse verweist dorthin („Im DB Navigator nachsehen …“) und ersetzt ihn nicht.
- **Hintergrund:** Ein Takt rechnet laufende Reisen regelmäßig neu und verschickt Web-Push.
- **Admin:** Thomas prüft über `/admin` und `/status` vom iPhone aus, ob Takt, Datenquellen und Push laufen.

## Capabilities and Constraints

- **Datenquellen:**
  - Transitous (MOTIS) für Zugläufe und Verbindungssuche.
  - DB OpenBoards (DB API Marketplace) für Prognosen je Bahnhof.
  - Eine offizielle, freie DB-Schnittstelle für die Erreichbarkeit von Anschlüssen gibt es nicht. Deshalb rechnet die App manches selbst und kennzeichnet das.
- **Stufen und Schwellen:**
  - `sicher` ab 10 min Puffer, `knapp` 4–9, `gefaehrdet` 0–3.
  - `nicht_erreichbar` unter 0 min Puffer oder bei Ausfall, verpasstem Anschluss oder fehlendem Halt.
  - Der Trend darf eine Stufe höchstens bis „gefährdet“ senken.
- **Zugbindung:** Die Zustände sind gilt, womöglich aufgehoben (prüfen), aufgehoben, flex und nur Nahverkehr. Mit „Nur Nahverkehr“ (etwa Deutschland-Ticket) gibt es keine Zugbindung, und die App schlägt nie Fernzüge vor. Fernzüge gibt nur die Bahn frei oder die Person selbst per Bestätigung. Der gebuchte Fernzug ist nie gesperrt. Regionalzüge sind mit einem Fernverkehrsticket vor und nach dem gebuchten Fernzug immer frei wählbar, auch beim Sparpreis; ein selbst gewählter späterer Regionalzug zählt nicht als Verspätung. Ein Regionalzug anstelle des gebuchten Fernzugs steht beim Sparpreis mit dem Hinweis da, dass er erst nach Aufhebung der Zugbindung gilt, und die App empfiehlt ihn nicht; mit Deutschlandticket ist er eine Verbindung wie jede andere. Die Zugbindung fällt ab 20 Minuten, bei Tickets mit Start oder Ziel im Ausland ab 60.
- **Entschädigung:** Es zählt höchstens die Verspätung, die man mit der gebuchten Fahrt gehabt hätte.
- **Vorabend:** Ab 19 Uhr prüft die App die Reisen von morgen einmal und meldet sich nur bei einem Problem.
- **Rückfrage:**
  - Nach einem unsicheren Umstieg fragt die App „Sitzt du im …?“.
  - Bleibt die Frage unbeantwortet, gilt die Reise mit der Ankunft des frühestmöglichen Zugs als beendet.
- **Zugang:**
  - Nur auf Einladung.
  - Anmeldung über die Pforte (`login.040labs.de`), den gemeinsamen Login der 040labs-Apps: ein Konto und ein Passkey für alle.
  - Die Pforte legt fest, wer die App nutzen darf und wer Admin ist.
- **Technik:**
  - Next.js auf Vercel, Postgres bei Neon, Web-Push mit Service Worker.
  - Die Subdomain ist `weichenlotse.040labs.de`.
  - Die App gehört zu den 040labs-Apps von Thomas.
- **Begriffe (im Code und in der Oberfläche):**
  - Reise, Abschnitt, Umstieg, Puffer, Stufe
  - Plan B, frühestens, Weiterfahrt, Alternativen
  - Zugbindung, Ticketziel, Entschädigung
  - Rückfrage, Rückblick, Kurzbefehl, Takt
- **Spezifikationen** liegen unter `docs/superpowers/specs/`. Die aktuellste zur Anzeige ist `2026-12-30-stellwerk-design.md`; was die App rechnet und in welcher Reihenfolge sie es sagt, steht weiter in `2026-12-21-anzeige-logik-design.md`.

## Brand Commitments

- **Name:** Weichenlotse.
- **Aussehen:** Die Reise ist ein Gleis. Umstiege sind blaue Blöcke mit Minuten, Wort und einem einzigen Zeichen (Ampel mit einer Lampe oder Kreuz). Eine Weiche gibt es nur dort, wo die Fahrt von der gebuchten abweicht.
- **Sprache:** Deutsch, mit „du“.
- **Ton:**
  - Kurze Sätze und keine Ausrufezeichen.
  - Ruhig und sachlich, auch wenn ein Anschluss platzt. Das Wort „geplatzt“ erscheint nirgends.
- **Quellenangabe:** Jede Seite nennt die Quellen mit „Alle Angaben ohne Gewähr“.

## Evidence on Hand

- Echte Reisedaten aus Transitous und OpenBoards während laufender Reisen.
- Gespeicherte Reisen und Protokolle in der Datenbank.
- Testfixturen unter `app/test/`.
- Machbarkeitsskripte unter `machbarkeit/`.

Es gibt keine Nutzerstudien, keine Testimonials und keine Kennzahlen. Nichts davon erfinden.

## Product Principles

1. **Erst die Handlung, dann die Daten.** Oben steht, was jetzt zu tun ist. Zahlen und Details stützen den Satz, sie ersetzen ihn nicht.
2. **Ehrlich über Unsicherheit.** Stufen statt falscher Präzision. Immer sagen, ob eine Angabe von der Bahn kommt oder selbst gerechnet ist.
3. **Was das Ticket erlaubt, zählt.** Alternativen werden danach gezeigt und gewichtet, ob man sie mit dem eigenen Ticket fahren darf.
4. **Ein Blick muss reichen.** Die Lage der Reise muss sich in Sekunden erfassen lassen, mit einer Hand und unter Zeitdruck.
5. **Seite und Push sagen dasselbe.** Es gibt eine Deutung der Lage, und alle Ausgaben lesen aus ihr.
