# Letzte Meile mit Bus, Straßenbahn und U-Bahn

Im Gespräch am 24.12.2026 vereinbart: Busse nur für die letzte Meile, Ziel ist erst einmal eine Haltestelle.
Alle Entscheidungen einzeln durchgesprochen und bestätigt (Q1 bis Q13).

## Wozu

Die Reise soll bis vor die Haustür in Weichenlotse stehen: nach dem letzten Zug der Bus zur Haltestelle
nahe der Wohnung, live verfolgt, mit Warnung, wenn er wegen einer Verspätung des Zugs nicht mehr
erreichbar ist, und mit dem nächsten Bus als Alternative.

## Ziele

- In „Danach anhängen“ lässt sich eine Haltestelle als neues Ziel wählen; die Suche findet Verbindungen
  mit Bus, Straßenbahn und U-Bahn (Nahverkehr, Deutschlandticket).
- Ein angehängter Bus steht in der Reise wie ein Zug: Name mit Art („Bus 932“), Art statt
  „Regionalzug“, Zeiten mit Quelle, Laufweg, Umstieg davor mit Stufe.
- Live verfolgt über Transitous, ohne die Tafeln der Bahn.
- Der Fußweg zwischen Bahnsteig und Haltestelle zählt im Umstieg: Er geht vom Puffer ab und wird genannt.
- Reißt der Anschluss an den Bus, schlagen die Alternativen den nächsten Bus vor.

## Nicht-Ziele

- Keine Adresse als Ziel, kein „Zuhause“ in den Einstellungen (vielleicht später).
- Keine Busse in der Mitte einer Reise und keine Busse als Ersatz für Züge (auch kein
  Schienenersatzverkehr).
- Keine Fernbusse: Flix bleibt ausgeschlossen.
- Kein Bus vor dem Start („Davor anhängen“ bleibt bei Zügen). Die erste Meile folgt als eigener Schritt,
  wenn sich die letzte im Alltag bewährt.
- Keine Fähren, keine Rufbusse und On-Demand-Angebote.

## Anti-Ziele

- Ein Bus darf nie als „fällt aus“ oder „hält laut Bahn nicht“ erscheinen, nur weil die Tafel der Bahn
  ihn nicht kennt.
- Ein Umstieg darf nicht „sicher“ heißen, wenn der Fußweg die Minuten auffrisst.
- Reisen ohne Bus verhalten sich genau wie heute: Suchen, Alternativen, Stufen, Tafeln.

## Was Transitous liefert (geprüft am 24.12.2026, Göppingen)

- v5/plan mit `transitModes` inkl. `BUS,TRAM,SUBWAY` findet Busse; `displayName` ist nur die Linie
  („932“), `mode` ist `BUS`.
- Zwischen zwei Fahrten liefert Transitous `WALK`-Legs mit `duration` (z. B. 3 min vom Bahnsteig zur
  Bushaltestelle). Die App verwirft sie heute.
- Mit einer Halt-ID als Start beginnt die Verbindung ohne Fußweg direkt an der Bushaltestelle (ZOB):
  Der Weg vom Bahnhof dorthin fehlt. Mit den Koordinaten des Bahnhofs als Start kommt er als erstes
  `WALK`-Leg.
- Die Haltestellensuche liefert dieselbe Haltestelle teils doppelt (`de-DELFI_…:0:H1` und
  `de-amarillo-bw_…`). Mit der zweiten als Ziel endet jede Verbindung mit einem Fußweg dorthin.
- Manche Verbindung endet an einer anderen Haltestelle, mit Fußweg zum Ziel: Bus 913 bis Faurndau
  Schubartstr., dann 9 min zur Lehlestr. (Mo., 28.12.).
- Fußweg vom Bahnhof Göppingen zum Bus: 4 bis 5 min, je nach Steig.
- Live-Daten sind lückenhaft: am 24.12. um 23:26 in Göppingen 14 von 60 Busabfahrten, in Stuttgart
  alle 61, in Hamburg alle U-Bahnen und 34 von 45 Bussen.

## Approaches

1. **Bus als Verkehrsart der Abschnitte, nur auf Reisen mit letzter Meile (gewählt).** Jeder Abschnitt
   kennt seine Art (Zug, Bus, Straßenbahn, U-Bahn). Suchen schließen Bus, Straßenbahn und U-Bahn nur ein,
   wenn die Reise schon einen solchen Abschnitt hat oder gerade einer angehängt wird. Alle anderen Reisen
   bleiben unverändert.
2. Busse überall zulassen. Verworfen: Alternativen für Zugreisen bekämen Busse, gegen „nur die letzte
   Meile“, und das Verhalten aller Reisen änderte sich.
3. Letzte Meile als eigener Teil neben der Reise, nur als Fahrplan ohne Verfolgung. Verworfen: Gerade
   das Mitverfolgen des Anschlusses an den Bus ist der Nutzen.

## Regeln

- **Art eines Abschnitts** aus `mode` von Transitous: `BUS` → Bus, `TRAM` → Straßenbahn, `SUBWAY` →
  U-Bahn, sonst Zug (wie bisher Fern- oder Regionalzug). Gespeichert am Abschnitt der Reise und an
  Optionen. Abschnitte ohne Angabe sind Züge (alte Reisen).
- **Name:** Bei Bus, Straßenbahn und U-Bahn steht die Art vor der Linie, wenn sie nicht schon darin
  steht: „Bus 932“, „Straßenbahn 4“. Bei der U-Bahn verrät der Name die Art: „U6“, nicht „U-Bahn U6“
  (eine Linie ohne U davor heißt „U-Bahn 4“). Die Zugnummer-Suche (`zugnummern`) funktioniert damit
  weiter.
- **Wann Busse in Suchen dürfen:** wenn die Reise einen Abschnitt mit Art Bus/Straßenbahn/U-Bahn hat
  (alle Suchen dieser Reise: Alternativen, Nachtrag und Neusuche der Fahrt-ID, Weiterkommen der
  gebuchten Fahrt, „Ich bin woanders“), und in „Danach anhängen“ immer. Sonst wie heute nur Züge.
- **Nur am Ende:** Eine Verbindung, in der nach einem Bus, einer Straßenbahn oder U-Bahn noch ein Zug
  kommt, wird verworfen (Alternativen und Danach anhängen).
- **Fußweg:** Je Abschnitt `fussMin`, die Minuten der `WALK`-Legs direkt davor (auch vor dem ersten).
- **Fußweg am Ende:** Nach dem letzten Bus darf ein Fußweg bis 15 min zur Zielhaltestelle folgen; längere
  Verbindungen fallen weg. Er wird angezeigt („Bus 913 bis Faurndau Schubartstr., dann 9 min zu Fuß“)
  und zählt zur Ankunft: überall, wo die App die Ankunft am Ziel nennt oder vergleicht.
- **Puffer:** Umstieg = Abfahrt − Ankunft davor − `fussMin` des nächsten Abschnitts. Gilt im Plan
  (`umstiegLage`) und in den Optionen (`option`, auch der erste Puffer ab der eigenen Ankunft). Ohne
  Fußweg (alle Züge heute: `fussMin` 0 oder fehlt) bleibt jede Rechnung wie heute.
- **Stufen:** dieselben Schwellen wie beim Zug, nach Abzug des Fußwegs (ab 10 min sicher, ab 4 knapp,
  ab 0 gefährdet). MEX16 an 11:18: Bus 932 ab 11:35 mit 4 min Fußweg → 13 min, sicher; Bus 914 ab 11:31
  mit 5 min → 8 min, knapp.
- **Ohne Echtzeit:** Ein Bus ohne Live-Daten steht mit „ohne Echtzeit“ da und wird mit dem Fahrplan
  bewertet, wie ein Zug.
- **Push:** Ein gefährdeter, verpasster oder ausgefallener Bus (Straßenbahn, U-Bahn) wird nur gemeldet,
  wenn man mit der nächsten Möglichkeit mindestens 10 min später ankommt als geplant oder keine mehr
  fährt. In der App steht es immer. Meldungen zu Zügen bleiben, wie sie sind.
- **Rückfrage:** Nach einem unsicheren Umstieg fragt die App nach derselben Regel wie beim Zug: „Sitzt du
  im Bus 932?“, „Sitzt du in der U6?“. Statt „Anderer Zug …“ steht „Anderer Bus …“ (bzw. „Andere Bahn …“).
- **Anzeige des Umstiegs:** Mit Fußweg nennt die Umstiegszeile ihn: „Umstieg · 4 min, dazu 3 min zu
  Fuß“ (Wortlaut in deutung.js). Bei Alternativen steht er in den Details („4 min Puffer, dazu 3 min zu
  Fuß“).
- **Start der Suche am Bahnhof mit Koordinaten:** Suchen, die Busse zulassen und an einem Bahnhof
  beginnen (Danach anhängen ab dem Ziel des Tickets, Alternativen ab einem Ort), starten mit dessen
  Koordinaten, wenn bekannt, sonst mit der Halt-ID. So kommt der Fußweg zum Bus als erstes `WALK`-Leg.
  `pruefeVerbindung` akzeptiert dann einen ersten Abschnitt, der an einer anderen Haltestelle beginnt,
  wenn ein Fußweg davor liegt.
- **Tafeln der Bahn:** Für Abschnitte, die kein Zug sind, fragt die Runde keine Tafel (weder Abfahrt
  noch Ankunft noch Zwischenhalte), und das Safety Net fragt keine Tafel für einen ersten Abschnitt,
  der kein Zug ist. Ihre Zeiten kommen nur von Transitous (`transitous` oder `fahrplan`).
- **Ticket:** Bus, Straßenbahn und U-Bahn sind Nahverkehr: nie `fern`, also mit jedem Ticket erlaubt
  und ohne Zugbindung. Sie sind angehängt, nie auf dem Ticket.
- **Haltestellensuche:** Vorschläge ohne Dubletten; bei gleicher DHID gewinnt die Halt-ID, unter der
  Transitous fährt (`de-DELFI_…`). Platzhalter „Bahnhof oder Haltestelle“.
- **Anzeige:** Art statt „Regionalzug“ in Plan, Alternativen und Ticketseite; ein eigenes Zeichen für
  Bus/Straßenbahn/U-Bahn ist nicht nötig.

## Entscheidungen nach der Prüfung (bestätigt)

- **Bus nur ab dem Übergabebahnhof.** Übergabebahnhof ist der Bahnhof, an dem im Plan die letzte Meile
  beginnt (Ankunft des letzten Zugs vor dem ersten Bus, Straßenbahn- oder U-Bahn-Abschnitt). Suchen
  einer Reise mit letzter Meile schließen Busse ein, damit sie die Ziel-Haltestelle überhaupt erreichen.
  Eine Option ist aber nur gültig, wenn ihr erster Bus-, Straßenbahn- oder U-Bahn-Abschnitt am
  Übergabebahnhof beginnt oder mit einem Fußweg von dort (gleicher Halt oder `fussMin` > 0 direkt nach
  einem Zug, der dort ankommt; bei einer Option, die am Übergabebahnhof selbst startet, genügt der
  Start dort). „S-Bahn bis Plochingen, dann Bus nach Göppingen“ fällt damit weg: Das wäre ein Bus statt
  eines Zugs. Gilt für Alternativen, Weiterkommen der gebuchten Fahrt und „Ich bin woanders“.
- **Fahrgastrechte nur bis zum letzten Zug.** Die Fahrgastrechte der Bahn gelten nicht für Stadtbusse.
  Entschädigung, Taxi-Hinweis (Ankunft 0–5 Uhr) und „Ziel heute nicht mehr erreichbar → Taxi oder
  Hotel“ rechnen mit der Ankunft des letzten Zugs am Übergabebahnhof, nicht mit der Haltestelle.
  Ist nach einer Verspätung kein Bus mehr erreichbar, sagt die App das ohne Rechte-Hinweis: „Heute
  fährt kein Bus mehr bis <Haltestelle>.“ (Wortlaut in deutung.js.)
- **Nach einem Bus nur noch Bus.** „Danach anhängen“ bleibt möglich, wenn die Reise an einer Haltestelle
  endet, findet dann aber nur Verbindungen ohne Zug (sonst gälte „nur am Ende“ nicht mehr).
  „Ändern“ und „Entfernen“ wirken wie heute auf das ganze angehängte Stück, auch wenn es Zug und Bus
  enthält.

## Dem Bauenden überlassen

- Feldnamen (`art`, `fussMin`) und wo die Koordinaten des Bahnhofs herkommen (Zuglauf, gespeicherter
  Halt oder Haltestellensuche).
- Aufteilung auf quellen.js, lage.js, runde.js, anhaengen.js, woanders.js, gebucht.js und deutung.js.
- Tests nach dem Muster der bestehenden: eine Reise mit angehängtem Bus durch eine ganze Runde
  (runde.test.js), Puffer mit Fußweg, keine Tafel für Busse, Verbindung mit Zug nach Bus verworfen,
  Dubletten in der Haltestellensuche, unveränderte Zugreise.
