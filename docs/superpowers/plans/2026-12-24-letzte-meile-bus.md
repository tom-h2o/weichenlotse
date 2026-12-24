# Bauplan: Letzte Meile mit Bus, Straßenbahn und U-Bahn

**Ziel:** Hinter dem letzten Zug lässt sich ein Bus (Straßenbahn, U-Bahn) bis zu einer Haltestelle anhängen und live mitverfolgen.

**Entwurf (bindend):** `docs/superpowers/specs/2026-12-24-letzte-meile-bus-design.md`

**Aufbau:** Ein Abschnitt kennt seine Art und seine Fußwege; ohne diese Felder ist er ein Zug und wird gerechnet wie bisher.
Zwei neue Module: `lib/verkehr.js` (Art, Namen, Wörter, Fußweg-Felder; ohne Importe) und `lib/meile.js` (Übergabebahnhof,
welche Verbindung gilt, Start der Suche). Alles andere wird in den bestehenden Modulen ergänzt.

## Felder

- `art`: `'bus' | 'tram' | 'ubahn'`. Fehlt es, ist es ein Zug. Nie `null` schreiben: Zug-Abschnitte bleiben Byte für Byte wie heute.
- `fussMin`: Fußweg vor diesem Abschnitt. An Bus, Straßenbahn, U-Bahn immer; an einem Zug nur, wenn der Weg zu einem
  anderen Bahnhof führt. Nur in Suchen mit Bussen.
- `fussDanachMin`: Fußweg nach dem letzten Abschnitt bis zum Ziel. Höchstens 15 min.
- `vonOrt`, `nachOrt` an gesuchten Abschnitten, `ort` an gespeicherten Halten: für den Start der Suche mit Koordinaten.

## Festlegungen, die der Entwurf offen lässt

1. **Mit Bus** ist eine Reise, wenn ihr Plan oder ihre gebuchte Fahrt (`planUrsprung`) einen solchen Abschnitt hat. Der
   Übergabebahnhof kommt aus der gebuchten Fahrt, sonst aus dem Plan: So bleibt er nach einer gewählten Alternative gleich.
2. **Wo man steht**, wenn man auf den Bus wartet: am Ausstieg davor (Bahnhof), nicht an der Haltestelle. Die Suche beginnt
   dort mit Koordinaten, und der Fußweg ist in jeder Option enthalten.
3. **Unterwegs auf der letzten Meile** (der aktuelle Abschnitt ist kein Zug) gelten Verbindungen ohne Zug ab jeder Haltestelle.
   Ab den Zwischenhalten eines Busses wird nicht gesucht, das brächte nichts und kostet Tagesbudget.
4. **Kein Bus mehr heute:** Reißt der Plan und kommt die beste Weiterfahrt erst am nächsten Betriebstag (ab 4 Uhr) oder gibt es
   keine, steht das da, ohne Hinweis auf Taxi und Hotel. Dazu ein Knopf „Nur bis Göppingen planen“: Er nimmt die letzte Meile
   weg, und die Züge bis dorthin werden wieder gefunden (nachts fahren oft noch Züge, wenn kein Bus mehr fährt).
5. **Fahrgastrechte** und Zugbindung rechnen mit der Ankunft des letzten Zugs (`zugAnkunft` in `berechne`).
6. **„Ich bin woanders“:** Wer sagt, in einem Bus zu sitzen, sitzt darin, egal ab wo. „Am Bahnhof“ zeigt Verbindungen, die mit
   einem Bus beginnen, nur am Übergabebahnhof, auf der letzten Meile, oder wenn von dort kein Zug geht.
7. **Rückfrage-Push** folgt bei Bussen derselben 10-Minuten-Regel wie die übrigen Meldungen zum Bus.

## Schritte (je: Test zuerst, dann Code, `node --test`, Commit)

- [x] **1 Quellen** (`verkehr.js`, `zeit.js` `mitFuss`, `quellen.js`; Tests `verkehr.test.js`, `quellen.test.js`): Art und Name aus
  `mode`; `verbindungen(…, {mitBus, nurStadt, start})` mit Fußwegen; `zuglauf` und `abfahrten` mit Art und Name; Haltesuche ohne
  Dubletten, DELFI zuerst; Zugsuche unverändert (`transitModes`, Felder).
- [x] **2 Regeln der letzten Meile** (`meile.js`, `meile.test.js`): `mitBus`, `uebergabe`, `meileErlaubt`, `wartetIn`, `suchStart`.
- [x] **3 Rechnung** (`lage.js`, `gebucht.js`, `rueckfrage.js`, `entschaedigung.js`; Tests dort): Puffer mit Fußweg, verpasst mit
  Fußweg, Ankunft mit Fußweg am Ende, Filter der Optionen, keine Tafel im Safety Net, Rechte bis zum letzten Zug, `letzteMeile`,
  `uebernehmen`, Rückblick, Fragen „im Bus 932“ / „in der U6“.
- [x] **4 Runde und Suchen** (`runde.js`, `anlegen.js`, `woanders.js`, `woanders-quelle.js`; `runde.test.js`): Suchen mit Bussen und
  Koordinaten, keine Tafel für Busse, Fahrt-ID nachtragen; eine ganze Runde mit Bus; eine Zugreise fragt genau wie vorher.
- [x] **5 Anhängen** (`anhaengen.js`, `anhaengen.test.js`): Fußweg zur ersten Haltestelle, Ziel ist die gewählte Haltestelle, nach
  einem Bus nur noch Bus, davor nie.
- [x] **6 Texte und Push** (`deutung.js`, `melden.js`; Tests dort): alle Wortlaute aus dem Entwurf, 10-Minuten-Regel.
- [x] **7 Seiten** (`teile.js`, Reise, Anhängen, Ticket, Rückblick, Woanders, `aktionen.js`), Ansicht bei 390 px.
- [x] **8 Prüfung:** alle Tests, Build, echte Suche Göppingen → Faurndau, frischer Prüfer über den ganzen Branch.

## Worauf der Prüfer achten soll

- Reise ohne Bus: gleiche Anfragen, gleiche Felder, gleiche Texte.
- Bus 932 und ein Zug mit der Nummer 932 zur selben Minute: Die Tafel darf den Bus nicht treffen.
- Der Bahnhof und der Busbahnhof heißen gleich („Göppingen“) oder verschieden („Stuttgart Hbf“, „Arnulf-Klett-Platz“): Beides
  muss beim Übernehmen, im Bruch und in der Suche stimmen.
- Letzter Bus weg, während noch Züge fahren.
- Eine Alternative, die mit einem Fußweg endet: Das Ziel der Reise bleibt die gewählte Haltestelle.
