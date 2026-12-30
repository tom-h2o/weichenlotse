# Plausibilitätscheck: Korrekturen und neue Regeln

**Wozu:** Beim Durchgehen der ganzen App fielen Stellen auf, an denen sie Falsches rechnet oder Missverständliches sagt.

**Entschieden (Thomas, 30.12.2026):** alle Fehler beheben, dazu fünf Regeln (Q2 bis Q6). Ersatzbusse (Q7) bleiben erst einmal weg.

## Fehler

1. **Der gebuchte Fernzug ist nie gesperrt.** Ein anderer Regionalzug zum gebuchten ICE bleibt erlaubt, auch wenn man später ein- oder früher aussteigt.
2. **Nach einer Umwahl bleibt der gebuchte ICE gebucht.** `uebernehmen` behält `aufTicket`. Wo das Ticket beginnt, sagt der Bahnhof, nicht die Markierung „angehängt“.
3. **Nur der Ausstieg entfällt:** Fährt der Zug nachweislich (Transitous streicht nur den Halt, oder die Bahn zeigt ihn an einem anderen Halt), gilt „hält nicht in …“ mit Weiterfahrt ab dem Halt davor. Die Zugbindung ist aufgehoben. Ohne Nachweis bleibt es bei „fällt aus“.
4. **Taxi- und Hotel-Hinweis** nur ohne Weiterfahrt, oder wenn man an einem anderen Tag und mindestens 60 Minuten später ankommt.
5. **Bus, Straßenbahn, U-Bahn im geteilten Text** werden erkannt. Die letzte Meile ist nur das zusammenhängende Stück am Ende der Reise. Für einen Bus davor sucht die App keinen Ersatzbus.
6. **Texte:** keine Behauptung „keine erlaubte Weiterfahrt“, wenn eine nach dem verpassten Anschluss frei wird; „Nur ohne Zugbindung“ nur, wo es daran liegt; die 4-€-Grenze steht bei jedem Anspruch.

## Regeln

- **Regionalzug anstelle des gebuchten Fernzugs (Sparpreis):** steht weiter in der Liste, mit dem Hinweis, dass er erst nach Aufhebung der Zugbindung gilt (Nr. 3.3.1.2: Produktklasse C nur im Vor- und Nachlauf). Die App empfiehlt ihn nicht von selbst. **Mit Deutschlandticket entfällt der Hinweis**, dann ist er eine Verbindung wie jede andere. Wer aus dem gebuchten ICE früher aussteigt und dann Regionalzug fährt, ist im Nachlauf: kein Hinweis.
- **Entschädigung:** höchstens die Verspätung, die man mit der gebuchten Fahrt gehabt hätte. Ist sie unbekannt, zählt die eigene, mit einem Satz dazu.
- **Ticketart:** Vorschlag ist die letzte Wahl, bei jeder Reise änderbar. Ohne Fernzug und mit Deutschlandticket bleibt „Nur Nahverkehr“ der Vorschlag.
- **Vorabend:** einmal ab 19 Uhr für Reisen des nächsten Tages. Eine Meldung nur, wenn ein Zug ausfällt, nicht hält ein Anschluss nicht mehr passt oder der erste Zug früher fährt. Das Ergebnis steht auf der Reiseseite, bis die Beobachtung beginnt.
- **Ausland:** Beginnt oder endet das Ticket im Ausland, fällt die Zugbindung erst ab 60 Minuten. Das Land kommt beim Anlegen aus der Bahnhofssuche. Reisen von vorher ohne Angabe: aus der Halt-ID, sonst 20 Minuten. Basel Bad Bf zählt als Deutschland, Salzburg und Kufstein als Ausland (nicht amtlich bestätigt, darum die vorsichtige Richtung).

**Dazu gekommen:** Ist der Anschluss voraussichtlich nicht zu erreichen und kommt man mindestens 15 Minuten früher an, wenn man schon vorher anders fährt, nennt die App diesen Weg zuerst.

**Nicht dabei:** Ersatzbusse, eine Prüfung mehrere Tage vorher.
