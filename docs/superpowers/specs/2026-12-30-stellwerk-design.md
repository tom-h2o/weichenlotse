# „Stellwerk“ – neue Gestaltung der App – Design

Stand: 30.12.2026. Gewünscht von Thomas: „ich bin immer noch nicht zufrieden mit dem design der app … die app soll insgesamt mehr character bekommen“. Die Richtung ist an gezeichneten Entwürfen entstanden und in der zweiten Fassung freigegeben („Fassung ausarbeiten“).

Entwürfe (nur für Thomas sichtbar): https://claude.ai/artifact/73DeY3bfwbb7XPmzxPNEzC. Maßgeblich ist dieses Dokument. Wo es von den Bildern abweicht, steht es dabei („anders als im Bild“).

Grundlage ist der Stand nach dem Plausibilitätscheck vom 30.12.2026 (`2026-12-30-plausibilitaet-design.md`). Seine Regeln gelten unverändert; was sie für die Gestaltung bedeuten, steht an den jeweiligen Stellen.

## Absicht

Die App soll aussehen, als könne sie nur Weichenlotse sein. Heute ist jedes Element dieselbe weiße Karte mit runden Ecken, Systemschrift, Glasleiste und Verlaufsknöpfen. Das eigene Bild, die Weiche im Logo, kommt in der App nicht vor. Der Umstieg, um den sich alles dreht, ist ein grauer Kasten.

Neu ist die Reise ein Gleis. Es läuft gerade, solange du nach Plan fährst. Umstiege sind blaue Blöcke. Eine Weiche gibt es nur dort, wo du vom gebuchten Plan abweichst.

## Ziele

- Wer die Reiseseite öffnet, erkennt in Sekunden: was zu tun ist, wann man ankommt, wo der nächste Umstieg ist, von welchem Gleis zu welchem, und ob er hält.
- Umstiege springen beim Überfliegen ins Auge, auch bei drei oder vier.
- Die Startseite beantwortet für eine laufende Reise schon das Wichtigste, ohne Antippen.
- Alle Seiten sehen aus wie eine App: gleiche Farben, Schrift, Knöpfe, Zeilen.

## Nicht-Ziele

- Keine Änderung an dem, was die App rechnet und empfiehlt, an Abfragen, Takt, Push-Texten, Login, Datenbanktabellen. Einzige Ergänzung: Die Lage bekommt ein zusätzliches Feld für die Zeile „Sonst …“ (siehe „Der Ausweg“). Vorhandene Felder bleiben, wie sie sind.
- Keine neuen Funktionen. Was die Seiten heute können und sagen, können und sagen sie weiter; es steht nur an anderer Stelle.
- Kein neues Logo, kein neuer Name.
- Keine Animationen auf Reise-, Start- und Rückblickseite. „So funktioniert’s“ behält seine.

## Anti-Ziele

- Eine Eisenbahn-Kulisse. Kein Zierrat, der nichts aussagt: Jedes Gleis, jede Farbe, jedes Zeichen steht für etwas.
- Etwas, das man erklären muss. Die Ampel mit zwei leuchtenden Lampen aus dem ersten Entwurf ist daran gescheitert.
- Eine Seite, auf der alles gleich laut ist.
- Nachahmung von DB-Marken, -Farben oder -Logos.

## Entscheidungen von Thomas

1. Die Idee mit den Gleisen trägt, darf aber die Übersicht nicht kosten. **Umstiege müssen leicht zu finden sein.**
2. **Immer nur eine Lampe** leuchtet, und das Wort steht direkt daneben.
3. **Ein Spurwechsel bedeutet nur eines:** Hier weichst du vom gebuchten Plan ab. Geplante Umstiege wechseln die Spur nicht.
4. Die zweite Fassung der Entwürfe wird ausgearbeitet.
5. Dieser Entwurf ist freigegeben (30.12.2026), mit einem Zwischenstopp nach der Reiseseite.

## Ansätze

- **A) Stellwerk (gewählt).** Die Reise als Gleis, Umstiege als blaue Blöcke. Wächst aus dem Logo, zeigt Abweichungen als Bild. Größter Umbau, weil auch „So funktioniert’s“ mitziehen muss.
- **B) Aushang.** Gelb wie der Abfahrtsplan am Bahnhof. Sehr eigen, aber Gelb wäre als Warnfarbe verbraucht.
- **C) Signalfläche.** Der halbe Bildschirm zeigt Farbe, Minuten und Gleis. Am schnellsten zu erfassen, auf langen Fahrten aber zu laut, und für Reisen mit mehreren Umstiegen zu wenig.

Für den Bau kamen zwei Wege in Frage: das Gleis als eine große Zeichnung (SVG mit festen Maßen) oder als Teil jeder Zeile. Gewählt ist die Zeile (siehe „Bauweise des Gleises“): Eine Zeichnung mit festen Maßen reißt, sobald jemand am iPhone die Schrift vergrößert oder ein Bahnhofsname umbricht.

## Die Bildsprache

### Was die Farben bedeuten

| Farbe | bedeutet | sonst nirgends |
|---|---|---|
| Blau als Fläche | Umstieg, der noch kommt, oder die Stelle, an der du anders weiterfährst; im Rückblick jeder Umstieg | nur noch im Logo |
| Grün, Gelb, Rot als Lampe | sicher, knapp, gefährdet | Grün nicht für „pünktlich“, „live“ oder Schalter, Gelb nicht als Textfarbe |
| Rot als Kreuz oder Prellbock | geht nicht | |
| Rot als Text | Störung: fällt aus, hält nicht, nicht mehr fahrbar, Fehler | nicht für Verspätungen |
| Schwarz (nachts hell) | Gleis, Text, Hauptknopf | |

Verspätungen und geänderte Zeiten sind darum nicht mehr rot oder grün. `Zeit` zeigt die erwartete Zeit kräftig und die Planzeit durchgestrichen und leise daneben, `Abweichung` und `Versatz` stehen als schlichter Text („+9 min“, „pünktlich“). Die Verspätungskurve behält ihre Reihenfarben. Hinweise, die heute gelb sind (`knapp-text`, etwa „Ersetzt deinen ICE 583: gilt erst, wenn …“), stehen kräftig in Textfarbe.

### Die Ampel

Eine Straßenampel: Rot oben, Gelb in der Mitte, Grün unten, immer genau eine Lampe an. Das Stufenwort steht immer daneben, als Text. Farbe allein trägt nie die Aussage: Auch Lage und Wort sagen es.

| Stufe | Zeichen | Wort |
|---|---|---|
| `sicher` | Lampe unten, grün | sicher |
| `knapp` | Lampe in der Mitte, gelb | knapp |
| `gefaehrdet` | Lampe oben, rot | gefährdet |
| `nicht_erreichbar` | rotes Kreuz statt der Ampel | siehe Umstiegstabelle |
| unbekannt | kein Zeichen | unklar |

Das Zeichen selbst ist für VoiceOver stumm, das Wort daneben genügt. Auf hellem oder dunklem Grund (außerhalb der blauen Fläche) hat das Kreuz die Farbe `--stoerung`.

### Das Gleis

- **Gerade, durchgehend:** Du fährst wie gebucht.
- **Blass:** schon gefahren. **Weißer Punkt mit Rand:** Hier bist du (Fortschritt aus `fortschritt()`, wie heute).
- **Drei oder mehr Punkte statt Linie:** Beim Umstieg gehst du zu Fuß.
- **Querstrich:** Anfang und Ende der Reise.
- **Weiche:** Hier weichst du vom gebuchten Plan ab, oder die App rechnet damit, dass du es musst, weil der Anschluss voraussichtlich nicht zu schaffen ist. Der Weg, den du fährst, wechselt auf die rechte Spur und bleibt dort, bis du wieder in einem gebuchten Zug sitzt, sonst bis zum Ziel.
- **Roter Prellbock:** Das gebuchte Gleis läuft blass ein Stück weiter und endet daran, wenn die gebuchte Fahrt **nicht mehr geht** (`ankunft.geplatzt`; nach einer Wahl `lage.gebucht.fahrbar === false`; im Rückblick eine feste `bruch`-Stelle in `gebuchtFahrt`). Hast du freiwillig etwas Schnelleres gewählt, läuft es ohne Prellbock blass aus: Rot heißt „geht nicht“, und das wäre hier falsch.
- **Zweite Weiche zurück:** Fährst du danach wieder einen gebuchten Zug, führt das Gleis auf die linke Spur zurück.

Welche Spur ein Zug hat, entscheidet eine reine Funktion in `lib/deutung.js`: Links ist jeder Abschnitt des aktuellen Plans, den `gleicheFahrt` in der gebuchten Verbindung wiederfindet (auch wenn man früher aussteigt), sonst rechts. Ohne Abweichung sind alle links. Weicht schon der erste Zug ab, liegt die Weiche direkt hinter dem Start. Angehängte Züge zählen als gebucht, wie heute in `planUrsprung`.

### Farben

| Name | Hell | Dunkel | wofür |
|---|---|---|---|
| `--grund` | `#eceeea` | `#0b0e0d` | Hintergrund überall |
| `--leiste` | `#e4e7e1` | `#121615` | Leiste unten, Kopfleiste beim Scrollen, Eingabefelder |
| `--text` | `#14191a` | `#eceee9` | Text, Hauptknopf, Schilder |
| `--leise` | `#4c554f` | `#a3aca5` | Nebentext |
| `--linie` | `#c9cfc3` | `#28302d` | Trennlinien |
| `--gleis` | `#14191a` | `#c9d0ca` | Gleis vor dir (Nachtrag 31.12.2026: im Dunklen heller, vorher `#8a958f`, damit es sich vom gefahrenen Weg abhebt) |
| `--weg` | `#aab1a6` | `#4a534f` | Gleis hinter dir |
| `--umstieg` | `#1d3a5f` | `#1f4a7c` | Fläche der Umstiege |
| `--umstieg-leise` | `#c9d6e6` | `#d3e0ef` | Nebentext darauf |
| `--umstieg-blass` | `#7b93b1` | `#7f9fc2` | nicht genommene Gleise darauf |
| `--stoerung` | `#b3261e` | `#ff8f86` | Text bei Störung |
| `--kreuz` | `#ff7a70` | `#ffa39b` | Kreuz, Prellbock und rote Schrift auf Blau (Nachtrag: im Dunklen heller, damit die Schrift 4,5 erreicht) |
| Lampen | `#1fd07f` `#ffc400` `#ff4a3d` | gleich | aus: `#33424f`, Gehäuse `#0c1520` |

Gerechnet: Text und Nebentext erreichen überall mindestens 4,5:1, Kreuz, Prellbock, blasse Gleise auf Blau und leuchtende Lampen mindestens 3:1. Das gefahrene Gleis (`--weg`) liegt darunter; das ist gewollt, die Aussage trägt der weiße Punkt. Blaue Flächen und das Logo dürfen sich nachts leicht unterscheiden.

### Schrift

**DINish** in 400, 600 und 700, selbst ausgeliefert (die CSP erlaubt nur eigene Quellen), freie Lizenz OFL 1.1, der Lizenztext liegt bei den Dateien. Die Teile „latin“ (etwa 16 KB je Schnitt) und „extra“ (etwa 11 KB, für Namen wie Děčín, lädt nur bei Bedarf) als woff2 mit `unicode-range`, `font-display: swap`. Fehlt die Schrift, greift die Systemschrift.

- Pfeile (→, ↑, ↓) und ✕ enthält die Schrift nicht. In der Oberfläche sind sie gezeichnete Symbole. Routen schreiben die Seiten mit Halbgeviertstrich: „Hamburg – Konstanz“.
- Zahlen immer in gleicher Breite (`tabular-nums`).
- Größen in rem, bezogen auf 17 px: Satz 1.7, Ankunft 3.4, Bahnhof im Umstieg 1.65, Minuten 1.9, Gleisnummer 1.8, Text 1, Nebentext 0.95. Nichts unter 0.7. Zwischenüberschriften in normaler Schreibung, 600, leise, ohne Großbuchstaben und Sperrung.
- Die Grundschrift bleibt, wie sie ist: 17 px, auf iPhone und iPad `-apple-system-body` (Dynamic Type). Nur die Familie wechselt.

### Formen

- Keine Karten: Inhalte stehen direkt auf dem Grund, getrennt durch Linien und Abstand. Kein Glas, keine Verläufe, keine Schatten (außer am Blatt).
- Ecken: Knöpfe, Felder und helle Zeilen im Umstieg 8 px, Gleisschilder 6, Zugschilder 4, Blatt oben 12.
- **Zeile:** die Grundform für alles, was man öffnen oder aufklappen kann. Mindestens 52 px hoch, volle Breite, Linie darunter, Pfeil rechts, links kräftig der Name und dahinter leise der Stand: „**Zugbindung gilt** Sparpreis“. Aufklappbare Zeilen drehen den Pfeil.
- **Knöpfe:** Haupt = schwarz gefüllt. Zweit = Umriss in Textfarbe. Gefahr = Umriss und Text in `--stoerung`. Links im Text sind unterstrichen, in Textfarbe.
- **Leiste unten:** flach über die ganze Breite, Trennlinie oben, zwei Wörter („Reisen“, „Einstellungen“), das aktive mit Balken darüber, rechts „Neue Reise“. Auf der Startseite ist das ein gefüllter Knopf mit Text, sonst nur „+“ im Umriss mit dem Bedienhilfe-Namen „Neue Reise“. Anders als im Bild: Dort ist das „+“ überall gefüllt. Auf der Reiseseite darf aber nichts lauter sein als die Handlung unter dem Satz.
- **Kopfleiste:** bleibt oben stehen, deckender Grund statt Unschärfe, beim Scrollen eine Linie darunter.
- **Hinweise** (Taxi, Hotel, Kontingent): Kasten mit 1,5 px Umriss, ohne Farbfläche.
- Symbole aus `rahmen.js` bleiben, wo sie gebraucht werden. Tippflächen mindestens 44 px, sichtbarer Fokusrahmen in Textfarbe (auf Blau weiß).

## Die Reiseseite

Reihenfolge:

1. Kopfleiste: Zurück, „Hamburg – Konstanz“, rechts „Stand 19:11“ (alt oder gescheitert: wie heute, in `--stoerung`).
2. Der Satz (`empfehlung`), groß, mit `role="status"` am selben Element. Darunter wie heute Zusatz, Handlung, „Nur bis … planen“, gemerkte Antwort. Bei offener Rückfrage stehen hier Frage, Zusammenhang, Ja/Nein und das Eingabefeld, ohne Karte.
3. Ankunft.
4. Hinweise.
5. Ticket, wenn `ticketAnsicht(…).voll`.
6. Die Strecke (ersetzt „Aktueller Plan“, ohne sichtbare Überschrift, für VoiceOver „Aktueller Plan“).
7. „Gebuchte Verbindung“ als aufklappbare Zeile, wenn eine Alternative gewählt ist.
8. Ticket als Zeile, sonst.
9. Alternativen, soweit sie nicht schon im Umstieg stehen.
10. Anhängen, „Neu berechnen“, Verlauf, Ticket ändern, „Ich bin woanders“.
11. Fußzeile mit Quellen und „Alle Angaben ohne Gewähr“, Leiste.

**Nachtrag 31.12.2026** (siehe `2026-12-31-erster-bildschirm-design.md`): Das Ticket ist an beiden Stellen (5 und 8) dieselbe aufklappbare Zeile, „Zugbindung gilt“ mit dem Stand leise darunter; den großen Block gibt es nicht mehr. Aufgeklappt ist sie von selbst nur, solange die Zugbindung zu prüfen ist und davon die Ankunft abhängt. „Ich bin woanders“ ist die erste Zeile unter „Mehr“. In der Fußzeile klappt die Legende der Zeichen auf.

### Ankunft

Links die große Zeit, rechts daneben zwei Zeilen, darunter leise der Rest. Alle Texte aus `ankunftsKarte`.

- Zeile 1: „an Konstanz“. Zeile 2: „pünktlich“ oder „geplant 22:45, +32 min“. **„geplant“ steht immer vor der Abweichung**, damit niemand die Minuten auf die große Zeit aufschlägt. Anders als im Bild: Dort steht nur „frühestens, +32 min“.
- „frühestens“ steht klein über der großen Zeit. Ist die Ankunft offen, steht dort „offen“.
- **Nachtrag 31.12.2026, Fallblatt:** Auf der Reiseseite steht die große Zeit auf vier Blättern in der Farbe der Schrift, mit Falz, wie an der alten Bahnhofstafel. Ändert sich die Zeit, während die Seite offen ist, blättern nur die Ziffern, die sich ändern, vorwärts bis zur neuen (von 7 nach 2 über 8, 9, 0, 1), jedes Blatt 0,24 s, die nächste Ziffer 0,14 s versetzt; der längste Wechsel dauert 2,6 s. Beim Öffnen blättert nichts, bei „Bewegung reduzieren“ nie. „offen“ bleibt Schrift, der Rückblick auch. VoiceOver liest die Zeit als einen Text. Regeln in `lib/fallblatt.js`, gezeichnet in `app/fallblatt.js`; bewegt wird nur `transform`.
- **Nachtrag 31.12.2026, Ladebildschirm:** Unter dem Logo blättert eine Tafel auf „HALLO“ und den Vornamen, in Großbuchstaben mit fester Blattbreite, flott (0,09 s je Blatt, höchstens vier Blätter je Buchstabe, 0,045 s Versatz; „HALLO THOMAS“ steht nach 0,9 s). Der Bildschirm wird nie für die Tafel festgehalten: Ist die Seite früher da, bricht das Blättern ab. Er steht ohne Skript, die Blätter fallen allein durch das Stylesheet. Derselbe Bildschirm steht da, während die Anmeldung geprüft wird, statt der schlichten Warteseite von `pforte-auth` („Einen Moment …“); deren Meldungen (kein Zugang, nicht erreichbar) bleiben. Den Namen kennt die App beim Laden aus dem Zugang; während die Anmeldung geprüft wird, kennt ihn nur das Gerät, das ihn sich auf der Startseite merkt und beim Abmelden vergisst. Ohne Namen oder mit einem Vornamen über elf Buchstaben steht nur „HALLO“. VoiceOver liest „Hallo Thomas“ als einen Text. Bei „Bewegung reduzieren“ steht der Gruß sofort, und auch das Logo bewegt sich nicht. Regeln in `lib/fallblatt.js`, gezeichnet in `app/laden.js`.
- **Nachtrag 31.12.2026, Gleis der leeren Startseite:** Die große Zeichnung zeigt das Gleis wie im Piktogramm: zwei schmale Schienen, kräftige Schwellen in derselben Farbe, um jede Schiene etwas Luft. Das Logo und die Strecke der Reiseseite bleiben eine kräftige Linie, weil Schienen dort zu Fäden oder zur Leiter würden.
- **Nachtrag 31.12.2026** (siehe `2026-12-31-erster-bildschirm-design.md`): Ist der Anschluss voraussichtlich nicht erreichbar und noch nicht verpasst, steht dort „voraussichtlich“, und darunter „17:55, falls du den RE 2 noch bekommst“. „frühestens“ bleibt für das, was feststeht.
- Darunter, je wenn vorhanden: `unter` („mit gewählter Verbindung“, „falls du im RE 2 sitzt“, „… noch nicht gewählt“), `fallsFrei`, Tendenz, Ladefehler.
- Die Plakette („Anschluss knapp in Karlsruhe“) entfällt: Der Satz und der Umstiegsblock sagen es. `kopf()` bleibt für Push und Verlauf unverändert.
- `planB` („Falls es nicht klappt: …“) rückt in den Umstiegsblock.

### Ein Zug auf der Strecke

- Zugschild mit dem Namen, daneben Abweichung und Quelle („+9 min Bahn“, „pünktlich Transitous“, „ohne Echtzeit“) nach denselben Regeln wie heute. Etiketten angehängter Züge bleiben.
- Darunter eine antippbare Zeile, die den Laufweg aufklappt. Im fahrenden Zug: „Nächster Halt Frankfurt, an 20:22“, sonst „3 Zwischenhalte, Richtung Konstanz“ oder „ohne Zwischenhalt, Richtung Konstanz“. Aufgeklappt die Halte wie heute, auch Ein- und Ausstieg, mit Quelle, Gleis, Tendenz und Link zum Halt-Blatt. Nur wenn der Laufweg unbekannt ist, fehlt die Zeile.
- **Quelle als Schild** (Nachtrag): Die Quelle hinter einer Zeit („Bahn“, „Transitous“, „geschätzt“, „Fahrplan“) steht in einem kleinen Schild mit feinem Rand, in leiser Farbe. So ist sie als Etikett zu erkennen und nicht mit dem Text daneben zu verwechseln. Das Schild ist so schmal gehalten, dass die Zeilen der Alternativen bei 390 px einzeilig bleiben.
- **Verspätung am Halt** (Nachtrag): Im aufgeklappten Laufweg steht hinter jeder Zeit, die vom Plan abweicht, die Abweichung dieses Halts, klein: „+12 min“ in Rot, früher („−3 min“) ohne Rot. Pünktliche Halte bleiben ohne Zusatz, entfallende auch. Gerechnet wird je Halt gegen seinen eigenen Plan, wie auf der Uhr abgelesen.
- Bei sehr großer Schrift (Strecke höchstens 7rem breit) dürfen Schild und Zeitenpaar umbrechen, das Paar nur zwischen den beiden Zeiten.
- Vor dem ersten Zug steht „ab 16:35 Hamburg, Gleis 7“, am Ende „00:29 Konstanz“ mit Gleisschild im Umriss. Beide öffnen das Halt-Blatt.
- Fällt der Zug aus oder hält er nicht: der heutige Text in `--stoerung`.
- Angekommene Züge schrumpfen auf eine leise Zeile: „ICE 73, an Karlsruhe 21:32, +9 min“. Sie bleibt aufklappbar.

### Ein Umstieg

Es gibt drei Größen:

- **Groß:** der nächste Umstieg. Ist ein späterer der Anlass des Satzes, ist auch er groß.
- **Kompakt:** alle weiteren kommenden Umstiege: Bahnhof, darunter „an 18:41 Gleis 18“ und „ab 18:49 Gleis 30“, rechts Minuten, Wort, Ampel. Anders als im Bild: Dort stehen nur die Gleise. Ohne Zeiten wäre aber nirgends zu sehen, wann der zweite oder dritte Zug fährt. Der ganze Block öffnet das Halt-Blatt der Abfahrt, die Ankunft öffnet man über den Laufweg des Zugs davor.
- **Vergangen:** nicht mehr blau, eine leise Zeile mit dem Ausgang („Karlsruhe, geschafft, laut deiner Antwort“).

Der große Block zeigt von oben nach unten: „Umsteigen in“ und den Bahnhof; zwei Gleisschilder mit Pfeil, das Ankunftsgleis im Umriss mit „an 21:32“, das Abfahrtsgleis gefüllt mit „ab 21:37“; daneben Minuten, Wort und Ampel; darunter die Notiz; zuletzt den Ausweg.

- Die Zeiten sind die erwarteten. Die Planzeiten stehen im Halt-Blatt, das beide Schilder öffnen, und im Laufweg.
- Fehlt ein Gleis, steht im Schild „–“, bei beiden fehlenden entfällt die Schilderreihe und die Zeiten stehen als Text („an 21:32, ab 21:37“). Kompakt fällt nur die Gleisangabe weg.
- Bei Fußweg zur Haltestelle steht „dazu 4 min zu Fuß“ in der Notiz, bei eigener Rechnung und Trend die heutigen Notizen.
- Lange Gleisangaben („Fern 7“) machen das Schild breiter, die Schrift bleibt.
- **Umsteige-Zeichen** (Nachtrag): Vor den Minuten eines Umstiegs steht ein gezeichnetes Zeichen, zwei Pfeile gegeneinander. Es sagt, was die Zahl ist. Es steht überall, wo Umsteigeminuten groß stehen: im großen und im kompakten Umstieg, in der gebuchten Verbindung und im Rückblick. Ohne Minuten („fällt aus“) fehlt es. Auf dem Schild der Startseite steht es nicht: Das Schild ist selbst das Zeichen für den Umstieg, und sein Text bräche sonst früher um. Wo es bei sehr großer Schrift nicht mehr neben die Zahl passt, fehlt es.
- **Bahnhofspunkt** (Nachtrag): Der Bahnhof ist ein voller Punkt auf dem Gleis, in der Zeile seines Namens, in der Farbe des Gleises. Er steht in jedem blauen Kopf mit Gleis: Umstieg groß und kompakt, „Ab …“ und im Rückblick. Er ist kein Spurwechsel: Das Gleis läuft gerade durch ihn hindurch.

| Lage (erste zutreffende gilt) | Minuten | Wort | Zeichen |
|---|---|---|---|
| verpasst, Puffer unter 0 | „4 min“ | zu spät | Kreuz |
| verpasst, sonst (etwa nach „Nein“ auf die Rückfrage) | „2 min“ | verpasst | Kreuz |
| laut deiner Antwort erreicht | „3 min“ | geschafft | Haken |
| Rückfrage dazu offen | „3 min“ | offen, Notiz „Rückfrage oben“ | keins |
| Anschluss schon abgefahren, kein Ausfall | „3 min“ | vorbei | keins |
| Anschlusszug fällt aus | keine | fällt aus | Kreuz |
| Puffer unbekannt oder eigener Zug ausgefallen | keine | unklar | keins |
| nicht erreichbar, Puffer unter 0 | „8 min“ | zu spät | Kreuz |
| nicht erreichbar, sonst | „0 min“ | nicht erreichbar | Kreuz |
| gefährdet, knapp, sicher | „5 min“ | Stufenwort | Ampel |

„zu spät“ steht nur für eine Minuszahl („−8 min“), nie neben einem Puffer von 0 oder mehr. Für VoiceOver heißt es vollständig „8 Minuten zu spät, voraussichtlich nicht erreichbar“ oder „8 Minuten zu spät, verpasst“. Grundlage und Reihenfolge sind die von `umstiegZeile`, erweitert um Minuten und Zeichen; ihre heutigen Felder bleiben für andere Nutzer gleich.

#### Der Ausweg

Welche Verbindung vorn steht, entscheidet wie bisher die Rechnung (`ankunft.weiter`, `ankunft.planB`). Die Strecke zeigt sie nur, damit Satz, Bild und Push dasselbe sagen.

- **Sicher oder knapp:** eine Zeile „Sonst RE 2 um 22:37, an 01:29“, nur am nächsten Umstieg. Antippen führt zu den Alternativen.
  - Dafür bekommt die Lage das neue Feld `sonst`: die Weiterfahrt, die am nächsten Umstieg gälte, wenn der Anschluss verpasst würde. Sie folgt denselben Regeln wie Plan B (geschützter Anschluss, Ersatz für den gebuchten Fernzug, Deutschlandticket). So springt sie nicht auf einen anderen Zug, wenn die Ampel umschlägt.
  - Sie kommt nur aus Verbindungen, die ohnehin gefunden sind. Es wird nichts zusätzlich gesucht. Gibt es keine, oder kennt eine alte Lage das Feld nicht, entfällt die Zeile.
- **Gefährdet, nicht erreichbar, verpasst, Ausfall:** unter „Stattdessen“ (bei „gefährdet“: „Falls es nicht klappt“) bis zu drei Verbindungen ab diesem Bahnhof: zuerst die vorgeschlagene, dann erlaubte in der Ordnung von `lage.alternativen`. Bei „gefährdet“ nur solche, die nach dem gefährdeten Anschluss abfahren: Wer ihn verpasst, hat jeden früheren Zug auch verpasst.
- **Hell** ist die vorgeschlagene Verbindung, also `ankunft.weiter`, bei „gefährdet“ `ankunft.planB`. Drei Fälle:
- **Nachtrag 31.12.2026** (siehe `2026-12-31-erster-bildschirm-design.md`): Hell ist die vorgeschlagene Verbindung nur, wenn der Plan reißt. Bei „gefährdet“ steht sie im Umriss: Der Vorschlag ist erkennbar, der Blick bleibt beim gebuchten Anschluss. Steht ein Hinweis vor den Angaben (Ersatz für den gebuchten Fernzug), ist die Lampe gedimmt.

| Vorgeschlagene Verbindung | Zeile |
|---|---|
| erlaubt | hell, Ampel, „Die nehme ich“ |
| erst nach verpasstem Anschluss frei (`nachVerpassenFrei`) | hell, Ampel, darunter „frei, sobald der Anschluss verpasst ist“. Nie „nicht erlaubt“. Bis dahin aufgeklappt der zweite Knopf „Trotzdem nehmen (Ticket gilt nicht)“ wie heute |
| ersetzt den gebuchten Fernzug (`ersetzt`) | nicht hell, weil die App sie nicht empfiehlt. Ampel, darunter der Hinweis aus der Rechnung. Das Gleis dorthin bleibt blass |

- Jede Verbindung zeigt Ampel, Zug und Abfahrt, darunter „sicher, 17 min, Gleis 5“, rechts Ankunft und Versatz. Antippen klappt dieselben Einzelheiten auf wie heute die Karte (`alternativeZeilen`, Laufweg, Knopf).

#### Wenn der Plan reißt

Gemeint ist `ankunft.geplatzt`: sicher (verpasst, Ausfall, Halt fehlt) oder errechnet (voraussichtlich nicht erreichbar).

- Die Weiche liegt dort, **wo die vorgeschlagene Weiterfahrt beginnt** (`weiter.bahnhof`):
  - Am gerissenen Anschluss: im Block dieses Umstiegs.
  - An einem früheren geplanten Umstieg: in dessen Block.
  - An einem anderen Halt oder am Start, weil man besser schon vorher anders fährt (Satz-Anlass `vorher`), oder weil der eigene Zug ausfällt oder nicht hält: in einem eigenen blauen Block an dieser Stelle, überschrieben „Umsteigen in Göttingen“ oder „Ab Hamburg“, ohne Gleisschilder und Minuten. Beim Anlass `vorher` steht darin auch, warum: „ICE 583 in Hannover: 8 min zu spät“ mit Kreuz.
- Das gebuchte Gleis endet am roten Prellbock, der Weg führt weiß zur hellen Zeile und danach auf der rechten Spur bis zum Ziel. Dort steht „frühestens 23:17 Friedrichshafen“, dieselbe Zeit wie oben.
- Die gebuchten Züge nach der Weiche stehen nicht mehr auf dem Gleis, sondern in einer Zeile zum Aufklappen darunter: „**Danach gebucht** RE 5, RB 93“. Bei einem sicheren Riss mit dem heutigen Vermerk „nicht mehr im Plan“, bei einem errechneten mit „nur, falls du den RE 5 noch bekommst“. So widersprechen sich Bild und Satz nicht: Der Satz schickt noch zum RE 5, und dessen Gleis und Abfahrt stehen groß im Block. Dafür wird `planAnzeige` um diese Angabe erweitert, ihre heutigen Felder bleiben.
- Ohne gefundene Weiterfahrt: Das Gleis endet am Prellbock, im Block steht `alternativenLeer`, am Ziel „offen“.
- Bei „gefährdet“ reißt der Plan nicht: Das weiße Gleis läuft gerade weiter, und die Auswege zweigen blass ab.
- Während einer offenen Rückfrage gibt es keine Weiche und kein Zeichen, das Gleis bleibt gerade.

**Nach der Wahl** einer Alternative liegt die Weiche in dem Umstieg, an dem der Plan vom gebuchten abweicht, und das Gleis läuft rechts weiter. Der Block sieht sonst aus wie jeder Umstieg. Fehlt dort ein Umstieg (erster Zug getauscht, „Ich bin woanders“), liegt die Weiche in einer schmalen Zeile vor dem abweichenden Zug.

### Alternativen

- Verbindungen, die im Umstiegsblock stehen, erscheinen unten nicht noch einmal. Die Überschrift heißt dann „Weitere Alternativen“, sonst „Alternativen“. Bleibt nichts übrig und gibt es keinen Text zu zeigen, entfällt der Abschnitt.
- Der Satz aus `alternativenLeer` steht nur, wenn auch im Block keine Verbindung steht. Während einer Rückfrage steht er immer.
- Sonst alles wie heute: Gruppen nach Ausstieg mit eigener Ankunft, nicht erlaubte unten mit der Überschrift aus `gesperrtTitel`, „Weitere Verbindungen“ zum Aufklappen. Jede ist eine Zeile in derselben Form wie im Block. Nicht erlaubte tragen „nicht erlaubt“ als Wort, keine Ampel und gedämpfte Zeiten.

### Vor der Beobachtung

Dieselbe Strecke mit Planzeiten, alle Umstiege kompakt mit beiden Zeiten, Minuten aus dem Fahrplan, Wort „geplant“, keine Ampel.

Oben statt des Satzes: „Die Beobachtung beginnt um 14:35“. Hat die Prüfung am Vorabend ein Problem gefunden (`vorabendGilt`), steht das groß an dieser Stelle („RE 3 fällt aus.“, `role="status"`), darunter der heutige Text mit Stand und der Beginn der Beobachtung. Das Gleis bleibt dabei gerade: Gesucht wird erst mit der Beobachtung.

## Die Startseite

**Nachtrag 01.01.2027, ersetzt den Aufbau unten:** Wer unterwegs die App öffnet, will seine Reise sehen, keine Übersicht.

- **Öffnen (`/`):** Läuft eine Reise, springt die App hinein. Laufen mehrere, in die zuletzt geöffnete, wenn sie noch läuft. Sonst kommt die Übersicht. „Läuft“ heißt: ab zwei Stunden vor der Abfahrt bis zur Ankunft.
- **Nur beim Öffnen:** Die Übersicht hat eine eigene Adresse (`/reisen`). „Reisen“ in der Leiste und der Zurück-Pfeil führen dorthin und springen nicht.
- **Zuletzt geöffnet** merkt sich das Gerät (Cookie, drei Tage). Ob die Reise der Person gehört und läuft, prüft der Server.
- **Die Übersicht** zeigt je laufender Reise Start, Ziel, Ankunft und eine Zeile: den nächsten Umstieg, oder den Satz der Reiseseite, wenn etwas zu tun ist. Das waagerechte Gleis und das Schild entfallen, die Strecke steht auf der Reiseseite.
- **Geplant und Gefahren:** erst die Route mit kurzen Namen („Hamburg – Münster“), darunter Tag und Ankunft. Ab einer Stunde „4 h 5 min später“.
- **Fußzeile:** ohne die Erklärung der Zeichen, denn die kommen dort nicht vor. Die Quellen bleiben.

Der frühere Aufbau:

- **Laufende Reisen** oben, je eine Fläche zum Antippen: „ab 16:35 Hamburg“, groß das Ziel, rechts „geplant 22:45“ oder „pünktlich“ über der erwarteten Ankunft. Darunter ein waagerechtes Gleis mit Standort, dem nächsten Umstieg als blauem Schild („Karlsruhe“, „knapp, 5 min“, Ampel), dem Zug davor und danach. Weitere Umstiege sind kleine blaue Rechtecke ohne Text. Reißt der Plan, zeigt das Schild den gerissenen Anschluss mit Kreuz, und die Weiche liegt dahinter, oder davor, wenn man besser schon vorher anders fährt.
- **Der Satz** ist derselbe wie auf der Reiseseite (`empfehlung`). Er steht darunter, wenn etwas zu tun ist, also bei jedem Anlass außer „sicher“ und „knapp“: Diese beiden sagt schon das blaue Schild. Damit steht er auch da, wenn man in den ersten Zug steigen muss, wenn sich keine Weiterfahrt findet oder eine Rückfrage offen ist. Anders als im Bild: Dort ist er gekürzt.
- Anders als im Bild: Über der Ankunft steht „geplant 22:45“ statt „+32 min“, aus demselben Grund wie auf der Reiseseite.
- **Woher die Daten kommen:** die letzte gespeicherte Lage jeder laufenden Reise (`letzteLagen(id, 1)` durch `sichtbareLage`). Die Startseite rechnet keine Runde. Ist die Lage älter als `STAND_ALT_MIN`, steht „Stand 19:04“ dabei. Gibt es noch keine, erscheint die Reise unter „Geplant“ mit dem Vermerk „wird gleich beobachtet“.
- **Geplant** und **Gefahren** als Zeilen: links „morgen 07:35“, dann Route und Umstiegsorte („über Berlin“), bei gefahrenen „an 23:39, 14 min früher“. „Ticket zuordnen“ und „Beobachtung ab 14:35“ bleiben als Vermerk in der Zeile. Hat der Vorabend ein Problem gefunden, steht es statt des Vermerks da, in `--stoerung`.
- Ohne Reisen: der heutige Text mit Knopf „Erste Reise anlegen“, mit dem Gleis des Logos als Bild.
- Für VoiceOver ist das waagerechte Gleis stumm; die Fläche nennt Ziel, Ankunft, nächsten Umstieg und Stufe als Text.

## Der Rückblick

Oben der Satz, die Ankunft und die Strecke, wie sie gefahren wurde. Darunter Zeilen zum Aufklappen.

- **Der Satz** ist eine neue reine Funktion aus `gebuchtAnsicht` und `vergleich`:

| Lage | Satz |
|---|---|
| gebuchte Fahrt gehalten, bis 5 min später | „Du bist wie gebucht angekommen“ |
| gebuchte Fahrt gehalten, später | „Du bist mit der gebuchten Fahrt 24 min später angekommen“ |
| genau am Riss umgestiegen (`bruch.index` ist die Stelle der Abweichung) | „In Berlin war der RE 3 weg. Mit dem ICE 1006 warst du 21 min früher da“, bei Ausfall „In Berlin fiel der RE 3 aus. …“ |
| sonst abgewichen, auch wenn die gebuchte Fahrt später anderswo riss | „Ab Berlin bist du mit dem ICE 1006 gefahren, 14 min früher als mit der gebuchten Fahrt“ |
| Vergleich gleich oder später | dieselben Sätze mit „gleich schnell“ oder „… min später“ |
| kein Vergleich möglich | derselbe Satz ohne den Vergleich, sonst „Du bist um 23:39 in Hamburg angekommen“ |
| Ankunft nur angenommen (Rückfrage nie beantwortet) | „Du bist vermutlich um 23:39 in Hamburg angekommen“ |
| ohne Ankunft beendet, noch unterwegs | die heutigen Sätze |

- **Die Strecke:** Züge des zuletzt gefahrenen Plans, alle Umstiege blau und kompakt mit den tatsächlichen Zeiten und Minuten, ohne Ampel.
- **Die Abweichung** ist groß: oben der gebuchte Zug („RE 3 21:23, gebucht“), darunter der genommene mit Haken („ICE 1006 21:52, genommen“), dazwischen die Weiche. War der gebuchte Zug dort weg oder fiel er aus, trägt er das Kreuz, „war weg“ oder „fiel aus“, und den roten Prellbock. Sonst steht er ohne Zeichen, und sein Gleis läuft blass aus.
  - Weicht schon der erste Zug ab oder fehlt dort ein Umstieg („Ich bin woanders“), steht derselbe Block an dieser Stelle mit der Überschrift „Ab Stuttgart“.
  - Riss die gebuchte Fahrt erst später an einem anderen Bahnhof, steht das nicht auf der Strecke, denn dort warst du nicht. Es steht in der Zeile „Die gebuchte Fahrt“.
- **Nur angenommene Züge:** Endete die Reise mit einer angenommenen Weiterfahrt, führt die Weiche an der Rissstelle zu deren Zügen (gemerkt in `zustand.fragen[…].wahl`), blass und mit dem Wort „angenommen“. Der verpasste Zug steht nie als gefahren da. Sind die Züge nicht gemerkt, endet das Gleis am Riss, und am Ziel steht „23:39 Hamburg, angenommen“.
- **Zeilen darunter:** Entschädigung (offen, wenn Anspruch besteht, sonst zu mit „kein Anspruch“), Die gebuchte Fahrt (zu, mit „wäre 00:00 angekommen“), Verspätung im Verlauf, Andere Optionen, Entscheidungen und Wechsel, Was die App angezeigt hat. Inhalte wie heute, in den neuen Formen. Leere Abschnitte entfallen statt „Nichts vermerkt“.
- Alte Reisen ohne `gebuchtFahrt` zeigen die Strecke ohne Weiche und den heutigen Hinweis.

## Alle anderen Seiten

Neue Reise, Ticket, Anhängen, Halt-Blatt, „Ich bin woanders“, Einstellungen, Kurzbefehl, Anmelden, Laden, Admin und Status bekommen Farben, Schrift, Knöpfe, Zeilen und Leisten. Aufbau, Texte und Abläufe bleiben. Blätter liegen auf `--grund` mit 12 px Ecken oben. `themeColor` und Manifest übernehmen `--grund` (hell und dunkel); heute stimmen sie nicht überein.

## „So funktioniert’s“

Muss aussehen wie die App (Entwurf vom 23.12.). Geschichte, Daten, Texte, Steuerung und Zeitablauf bleiben, die Bilder ziehen mit:

- Die Szenen benutzen dieselben darstellenden Bausteine wie die Seiten (Satz, Ankunft, Strecke, Umstieg, Ampel, Zeile), nicht nachgebaute.
- Anlegen: Die Reise baut sich als Strecke auf. Unterwegs: Satz, Ankunft, Strecke. Verspätung: Kurve und darunter der Umstiegsblock, dessen Ampel von Grün über Gelb und Rot zum Kreuz springt. Alternativen: Die Verbindungen stehen als Zeilen, das Schloss bleibt; nach „Die nehme ich“ legt sich die Weiche. Rückfrage: ohne Karte, wie auf der Seite. Rückblick: die Strecke mit beiden Weichen (raus in Stuttgart als Block „Ab Stuttgart“, zurück in Ulm), dann das Ergebnis.
- Regeln für Bewegung bleiben: nur `transform` und `opacity`, Endbild bei „Bewegung reduzieren“, Anhalten.

## Bauweise des Gleises

- Jede Zeile der Strecke (Zug, Umstieg, Verbindung, Ziel) hat links eine feste Rinne von 76 px und zeichnet ihr eigenes Stück Gleis über ihre ganze Höhe. So wächst das Gleis mit, wenn Text umbricht, die Schrift größer wird oder sich etwas aufklappt. Nur die Kurve der Weiche ist eine kleine Zeichnung in einer eigenen Zeile.
- Schriftgröße entscheidet über den Umbruch, nicht die Bildschirmbreite: Container Queries in rem auf der Strecke selbst. **Nicht auf `main`:** Dort würde die Leiste unten (`position: fixed`) in manchen Safari-Versionen mitscrollen.
- An einer Probe mit echten Maßen geprüft (390 px Breite mit Schrift 17, 23, 33 und 53 px, 320 px mit 17 und 53 px; 53 ist die größte Stufe am iPhone; lange Namen wie „Frankfurt(Main) Flughafen Fernbf“): Nichts läuft über den Rand, wenn
  - Minuten und Ampel unter die Gleisschilder rutschen, sobald sie nicht daneben passen,
  - die Gleisschilder untereinander stehen, wenn zwei nicht nebeneinander passen,
  - Satz und Ankunft bei höchstens 46 und 96 px aufhören zu wachsen,
  - in den Verbindungen die Ampel über dem Text steht, sobald die Strecke schmaler als 9 rem ist.
- Eine Stelle blieb in der Probe offen: Bei 320 px und 53 px Schrift liefen Zugschild („ICE 1558“) und dreistellige Minuten 48 px über den Rand. Beide müssen dort umbrechen dürfen.
- Für VoiceOver ist die Strecke eine geordnete Liste, Umstiege sind Überschriften der Ebene 2, Gleis und Zeichnungen stumm.

## Regeln

1. Texte und Entscheidungen stehen in `lib/deutung.js` (rein, mit Tests), Seiten zeigen nur an. Seite, Startseite und Push sagen dasselbe.
2. Darstellende Bausteine bekommen fertige Werte und kennen weder Datenbank noch Sitzung, damit Seiten und „So funktioniert’s“ sie teilen.
3. Sprache wie in PRODUCT.md: „du“, kurze Sätze, keine Ausrufezeichen, nie „geplatzt“.
4. Jede Zeit, die heute ihre Quelle nennt, nennt sie weiter; im Umstiegsblock gilt die Quelle am Zug darüber und die Notiz „(eigene Rechnung)“.
5. Alles bleibt auf dem Server gerendert. Keine neuen npm-Pakete in der App; die Schriftdateien werden ins Repository gelegt.
6. Alte gespeicherte Lagen (`test/alte-lagen.json`) müssen sich weiter anzeigen lassen.
7. Keine px-Schriftgrößen außer in den Kurven, wie der Test es heute festhält.
8. PRODUCT.md und `app/README.md` werden angepasst, wo sie das Aussehen beschreiben.

## Reihenfolge

1. **Kleid:** Farben, Schrift, Knöpfe, Zeilen, Leisten, Formulare auf allen Seiten.
2. **Reiseseite:** Ampel, Strecke, Umstieg, Weiche, Alternativen.
   **Danach Zwischenstopp:** Thomas bekommt Bilder aller Zustände, vor allem vom gerissenen Anschluss (auch „Danach gebucht“ und „besser schon vorher anders fahren“, die es noch in keinem Bild gibt). Erst wenn ihm das gefällt, geht es weiter.
3. **Startseite.**
4. **Rückblick.**
5. **„So funktioniert’s“.**
6. **Prüfung** aller Seiten, dann Texte in PRODUCT.md und README.

Alles entsteht auf einem Zweig und geht zusammen live. Sonst sähe die App zwischendurch halb neu und halb alt aus.

## Geprüft wird

- Tests für jede neue Funktion in `lib/deutung.js` (Spuren, Lage der Weiche und Prellbock, Zeichen und Minuten des Umstiegs, Ausweg, Satz des Rückblicks, Texte der Startseite) und für das Feld `sonst`: Beim Umschlagen von knapp auf gefährdet nennt es denselben Zug wie danach Plan B. Dazu alle vorhandenen Tests. Tests, die alte Farbnamen oder Klassen festhalten, werden angepasst, nicht gelöscht.
- Bilder jeder Seite hell und dunkel mit erfundenen Reisen: sicher, knapp, gefährdet, nicht erreichbar, verpasst (auch nach „Nein“), Ausfall, Halt fehlt, besser schon vorher anders fahren, Weiterfahrt erst nach dem Verpassen frei, Regionalzug statt gebuchtem Fernzug, keine Weiterfahrt, Rückfrage, gewählte Alternative (gebuchte Fahrt gerissen und noch fahrbar), zurück im gebuchten Zug, Bus am Ende, drei Umstiege, ohne Gleise, vor der Beobachtung mit und ohne Problem am Vorabend, beendet, Ankunft nur angenommen.
- Die Reise- und Startseite zusätzlich bei 320 px Breite und bei Schrift 23, 33 und 53 px, ohne waagerechtes Scrollen.
- „Bewegung reduzieren“, Tastatur und VoiceOver-Namen über den Bedienhilfe-Baum. Auf dem echten iPhone prüft Thomas vor dem Veröffentlichen: Vorschauen lassen sich nicht anmelden, deshalb bekommt er Bilder.

## Beim Ausarbeiten festgelegt

Das steht nicht in den Bildern oder weicht von ihnen ab. Thomas hat es mit dem Entwurf freigegeben und kann jeden Punkt beim Zwischenstopp noch ändern.

1. Reißt der Plan nur voraussichtlich, liegt die Weiche schon, wie im Bild „Anschluss reißt“. Die gebuchten Züge danach stehen in „Danach gebucht“.
2. Der rote Prellbock steht nur, wenn die gebuchte Fahrt nicht mehr geht. Nach einer freiwilligen Wahl läuft das alte Gleis blass aus.
3. Die Weiche liegt dort, wo man anders weiterfährt. Das kann seit dem Plausibilitätscheck vor dem gerissenen Anschluss sein.
4. Was die App nicht von selbst empfiehlt (Regionalzug statt gebuchtem Fernzug), wird nicht hell hervorgehoben.
5. Kleine Umstiege zeigen auch die Zeiten.
6. Neben der Ankunft steht „geplant 22:45, +32 min“ statt nur „+32 min“.
7. „Sonst …“ steht nur da, wenn die App die Verbindung schon kennt.
8. Das „+“ ist nur auf der Startseite gefüllt.
9. Die Startseite zeigt den ganzen Satz und Probleme vom Vorabend.
10. Im Rückblick heißt eine nicht bestätigte Ankunft „vermutlich“, ihre Züge „angenommen“.
11. Verspätungen sind nicht mehr rot und grün, nur Störungen sind rot.

## Dem Bauenden überlassen

- Namen und Aufteilung der Bausteine und Klassen, Aufräumen des alten Stils.
- Genaue Abstände auf einem 4-px-Raster, Strichstärken der Zeichnungen.
- Wie das Schließen einer aufgeklappten Verbindung im Block aussieht.
- Wortlaut der VoiceOver-Texte nach den Regeln oben.
