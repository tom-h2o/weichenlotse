# Erster Bildschirm und Nachschliff – Design

Stand: 31.12.2026. Entstanden aus einer Durchsicht der fertigen „Stellwerk“-Gestaltung an Bildern aller Seiten und Zustände (71 Bilder aus `test/schau`, hell, dunkel, Schrift 23 px) und an Messungen bei 390 × 844 px. Thomas wollte zuerst nur Vorschläge, dann alle als konkreten Entwurf („All of them“), dann diese Fassung zum Freigeben.

Grundlage ist `2026-12-30-stellwerk-design.md`. Seine Regeln gelten weiter. **Drei Punkte ändern eine Entscheidung von dort**; sie sind unten mit „ändert Stellwerk“ gekennzeichnet.

## Absicht

Die App misst sich an zwei Momenten (PRODUCT.md): dem kurzen Blick im Zug und dem Umstieg unter Zeitdruck. In beiden soll der erste Bildschirm den Satz, die Ankunft und den Umstieg mit seinen Gleisen zeigen, und nichts darauf soll dem Satz widersprechen.

Heute klappt das, solange die Reise hält. Reißt der Plan, rutscht die Strecke unter den Rand: Der Kopf des Umstiegsblocks beginnt dann bei 795 bis 1009 px, die Leiste unten bei 785 px.

| Zustand (`test/zustaende.js`) | Kopf des Blocks heute |
|---|---|
| sicher, knapp, gefaehrdet, drei_umstiege | 381–414 px |
| ausfall_anschluss, rueckfrage | 486–544 px |
| gewaehlt_gerissen | 713 px |
| verpasst, vorher, nicht_erreichbar, nach_verpassen_frei, spaeterer_riss | 795–850 px |
| keine_weiterfahrt, halt_fehlt | 907–1009 px |

Ursache ist das Ticket: Steht es ausführlich da (`ticketAnsicht(…).voll`), liegt es mit rund 290 px zwischen Ankunft und Strecke.

## Ziele

- Reißt der Plan am nächsten Umstieg, stehen dessen Kopf und Gleisschilder ohne Scrollen auf dem Bildschirm. Was das im Einzelnen heißt und was nicht, steht unter „Was Ansatz A leistet“.
- Kein Wort auf der Seite widerspricht dem Satz darüber.
- Was die App nicht empfiehlt oder was noch nicht gilt, ist leiser als das, was jetzt zu tun ist.
- Gleiche Dinge heißen und sehen auf allen Seiten gleich aus.

## Nicht-Ziele

- Keine Änderung an dem, was die App rechnet, sucht, empfiehlt oder per Push meldet. Push-Texte bleiben Wort für Wort, wie sie sind.
- Keine neuen Funktionen, keine neuen Seiten, keine neuen npm-Pakete.
- Keine Änderung an der Größe von Satz und Ankunft. Ob die Ankunft bei Unruhe kleiner werden soll, ist eine Frage des Aussehens und wird an Bildern entschieden, nicht hier.

## Anti-Ziele

- Die Zugbindung verstecken. Sie bleibt über der Strecke und mit einem Tipp erreichbar: „zu prüfen“ ist eine Bitte an die Person.
- Neue Zeichen oder Farben, die man erklären muss.
- Texte, die von der Tonlage abweichen: „du“, kurze Sätze, keine Ausrufezeichen, nie „geplatzt“.

## Ansätze zum ersten Bildschirm

- **A) Das Ticket bleibt über der Strecke, als eine Zeile zum Aufklappen (gewählt).** Spart 220 bis 245 px. Die Bitte „prüfen“ bleibt oben sichtbar.
- **B) Das Ticket rückt immer unter die Strecke.** Spart am meisten, aber die Bitte läge dann rund 1000 px tief unter einem hohen Block.
- **C) Die Züge vor dem Umstieg einklappen.** Spart weniger und nimmt dem Gleis den Standort.

A hat Thomas am 31.12.2026 freigegeben.

### Was Ansatz A leistet

Im Browser nachgestellt (Ticket auf 70 px Höhe gekürzt, dazu 24 px für die neue Zeile aus Punkt 3, wo sie gilt), 390 × 844 px, Leiste bei 785 px. Das ist eine Probe am heutigen Stand, kein Bau:

| Zustand | Kopf des Blocks | Gleisschilder und Minuten enden | erste helle Verbindung |
|---|---|---|---|
| gewaehlt_gerissen | 713 → 491 | 847 → 625, sichtbar | keine |
| verpasst | 795 → 573 | 928 → 706, sichtbar | 793 bis 871, nicht sichtbar |
| nicht_erreichbar | 828 → 612 | 961 → 744, sichtbar | ab 862, nicht sichtbar |
| nach_verpassen_frei | 845 → 606 | 1057 → 818, Minuten angeschnitten („Fern 7“ bricht um) | ab 923, nicht sichtbar |
| vorher | 800 → 556 | Block „Ab …“ ohne Schilder | 738 bis 827, zur Hälfte sichtbar |
| keine_weiterfahrt | 907 → 682 | 1040 → 815, angeschnitten | keine |
| halt_fehlt | 1009 → 765 | nicht sichtbar | ab 925, nicht sichtbar |
| spaeterer_riss | 850 → 611 | sichtbar, aber es ist der nächste, sichere Umstieg | ab 1366 |

Daraus folgt:

- A bringt den Umstieg mit seinen Gleisen auf den ersten Bildschirm, wenn der Plan am nächsten Umstieg reißt und der Satz höchstens drei Zeilen hat.
- **Die Auswege („Stattdessen“) bleiben unter dem Rand.** Den ersten nennen Satz und Knopf oben schon.
- `halt_fehlt` (Satz mit fünf Zeilen) und `spaeterer_riss` (der gerissene Umstieg liegt hinter einem sicheren) löst A nicht. Dafür müssten Satz, Ankunft oder die Züge davor schrumpfen, und das ist hier ein Nicht-Ziel.

## A. Wenn der Plan reißt

### 1. Das Ticket über der Strecke ist eine Zeile (ändert Stellwerk)

Stellwerk zeigt das Ticket an dieser Stelle ausführlich (Reihenfolge der Reiseseite, Punkt 5). Neu steht dort eine Zeile in der Grundform „Zeile“ (links kräftig der Name, dahinter leise der Stand, Pfeil dreht beim Aufklappen):

| Zustand | Zeile |
|---|---|
| zu prüfen | „**Zugbindung womöglich aufgehoben** im DB Navigator prüfen“ |
| aufgehoben | „**Zugbindung aufgehoben** Fernzüge frei“ |
| gilt, nah an der Schwelle | „**Zugbindung gilt** jetzt +17, fällt ab +20 min“ |

- Aufgeklappt steht darunter, was heute dasteht, in dieser Reihenfolge: der Grund, bei „zu prüfen“ der Handschalter mit seiner Bitte, die beiden Werte mit Erklärung, sonst der Handschalter. „So wird gerechnet“ als eigene Zeile entfällt: Die Werte stehen im aufgeklappten Teil direkt da.
- **Offen von Anfang an** ist die Zeile nur, wenn bei „zu prüfen“ eine schnellere Verbindung hinter dem Schalter wartet (`ankunft.fallsFrei`, die Zeile „Falls die Zugbindung aufgehoben ist: …“ unter der Ankunft). Sonst ist sie zu.
- Wann das Ticket über der Strecke steht, bleibt wie heute (`voll`). Unter der Strecke ändert sich nichts außer dem Wortlaut aus Punkt 9.
- Klappt die Person die Zeile auf oder zu, bleibt das beim Auffrischen der Seite so.
- Für VoiceOver bleibt der Bereich „Ticket“.

Stellen: `Ticket` und `TicketInhalt` in `app/app/reise/[id]/page.js`, `ticketAnsicht` in `lib/deutung.js`.

„So funktioniert’s“ hat für die Szene „Alternativen und Zugbindung“ ein eigenes Ticket mit fester Höhe und einem Schalter, den der Finger umlegt (`app/app/so-gehts/szenen.js`). Dort steht die Zeile in der neuen Form, aber **offen, vor und nach dem Umlegen**: Die Szene erklärt den Schalter. Kein Umbau der Szene, nur Kopf und Wortlaut ziehen mit.

### 2. Der Knopf sagt, was er tut

Bei „voraussichtlich nicht erreichbar“ schickt der Satz noch zum gebuchten Anschluss, und der Knopf darunter heißt „Ist er weg: RE 4 nehmen“. Er stellt den Plan aber sofort um. Neu heißt er **„Gleich RE 4 nehmen“**. Die Bedingung steht weiter im Satz („Ist er weg: RE 4 um 11:35.“). Der Knopf bleibt im Umriss.

Stelle: `handlung` in `lib/deutung.js`.

### 3. „voraussichtlich“ statt „frühestens“, solange der Satz noch zum gebuchten Zug schickt (ändert Stellwerk)

Stellwerk schreibt „frühestens“ über die große Zeit, sobald der Plan reißt. Schickt der Satz aber noch zum gebuchten Anschluss, kann man früher ankommen als „frühestens“. Es zählt allein der Anlass des Satzes (`nicht_erreichbar`), nicht, ob darunter ein Knopf steht: Auch wenn die Weiterfahrt den gebuchten Fernzug ersetzt oder erst nach dem Verpassen frei wird, gibt es keinen Knopf, und der gebuchte Zug ist trotzdem noch zu schaffen. Dann gilt:

- Über der großen Zeit steht **„voraussichtlich“**.
- Unter der Ankunft kommt nach der Zeile „mit RE 4 ab Stuttgart Hbf 11:35 · noch nicht gewählt“ eine zweite, leise: **„11:50, falls du den RE 2 noch bekommst“**. Die Zeit ist die erwartete Ankunft des aktuellen Plans (letzter Abschnitt; ohne Echtzeit die Planzeit). Lässt sie sich nicht bestimmen, entfällt die Zeile.
- „pünktlich“ steht wie bisher nie daneben.
- Die Startseite übernimmt das Wort: „geplant 11:50, voraussichtlich“.
- Am Ziel der Strecke steht in diesem Fall ebenfalls „voraussichtlich 12:20 Tübingen Hbf“.

Nach verpasstem Anschluss, Ausfall, fehlendem Halt und beim Anlass `vorher` bleibt „frühestens“.

Stellen: `ankunftsKarte` und `ankunftZeilen` in `lib/deutung.js`, das Ziel in `lib/strecke.js`.

### 4. Plan B ist bei „gefährdet“ nicht hell (ändert Stellwerk)

Stellwerk hebt die vorgeschlagene Verbindung immer hell hervor, bei „gefährdet“ also Plan B. Dort ist die Handlung aber „zügig zum gebuchten Zug“, und die weiße Fläche ist das Hellste auf dem Bildschirm. Neu:

- **Hell** nur, wenn der Plan reißt (die Verbindung ist `ankunft.weiter`).
- Bei „gefährdet“ steht die vorgeschlagene Verbindung (`ankunft.planB`) **im Umriss**: 1,5 px in der Textfarbe des blauen Blocks, 8 px Ecken, Schrift wie die anderen Zeilen im Block. Sie bleibt die erste unter „Falls es nicht klappt“.
- Das Gleis dorthin bleibt blass, wie heute.

Stellen: `verbindungZeile` in `lib/deutung.js` (neues Feld neben `hell`), `Verbindung` in `app/app/strecke.js`, `stil.css`.

### 5. Was noch nicht gilt, sagt das zuerst

Eine Verbindung, die den gebuchten Fernzug ersetzt (`ersetzt`), zeigt heute eine leuchtende Ampel und darunter drei kräftige Zeilen „Ersetzt deinen ICE 1: gilt erst, wenn …“. Neu:

- Der Hinweis steht als erste Zeile unter dem Zug, in normaler Stärke und Textfarbe, vor „sicher, 15 min, Gleis 13“.
- Die Ampel steht mit halber Deckkraft da. Das Stufenwort im Text bleibt, es trägt die Aussage.
- Für „frei, sobald der Anschluss verpasst ist“ und für „nicht erlaubt“ ändert sich nichts.

Stellen: `verbindungZeile`, `Verbindung`, `stil.css`.

## B. Beschriftungen und Wortlaut

6. **Rückfrage:** Über dem Feld „z. B. RE 4“ steht sichtbar die Beschriftung, die heute nur VoiceOver hört („Anderer Zug“ und ihre Formen für Bus und Bahn). Sie ist mit dem Feld verbunden.
7. **„Ich bin woanders“** wird die erste Zeile der Liste unter „Mehr“: „**Ich bin woanders** Zug oder Bahnhof berichtigen“. Sie öffnet das Blatt wie heute.
8. **„eigene Rechnung“ am Umstieg** steht als Schild wie „Transitous“ und nicht mehr in Klammern im Fließtext: unter dem Stufenwort, mit Rand in der leisen Farbe des Blocks. „gerechnet mit wachsender Verspätung“ und „dazu 4 min zu Fuß“ bleiben in der Notiz. Texte für Push und Verlauf (`kopf`) bleiben.
9. **Ticketzeile unter der Strecke:** „Zugbindung gilt · jetzt +10, fällt ab +20 min“ statt „am Ticketziel +10 von 20 min“. Bei Tickets über die Grenze steht deren Schwelle. Die beiden Werte im aufgeklappten Teil bleiben, wie sie sind.
10. **Push gesperrt** (Einstellungen): Der Text steht im Hinweiskasten mit Umriss statt leise.
11. **Problem vom Vorabend:** Fällt ein Zug aus oder hält er am Ein- oder Ausstieg nicht, steht das an diesem Zug auf der Strecke in `--stoerung`, mit demselben Wortlaut wie während der Beobachtung. Das Gleis bleibt gerade. Die beiden anderen Befunde (Anschluss passt nicht mehr, erster Zug fährt früher) sind keine Störung eines Zugs und stehen wie heute nur oben.
12. **Fußzeile:** Immer sichtbar bleibt „Fahrplan und Echtzeit: Transitous und seine Quellen. Prognose je Bahnhof: Deutsche Bahn (OpenBoards). Alle Angaben ohne Gewähr.“ Die Erklärung der Zeichen steht darunter zum Aufklappen: „Was die Zeichen an den Zeiten heißen“. Die Tippfläche ist mindestens 44 px hoch.
13. **„Wo bist du?“:** Unter der Überschrift „Am Bahnhof“ heißt das Feld „Bahnhof“, mit Bus „Bahnhof oder Haltestelle“.
14. **Schild der Startseite bei offener Rückfrage:** „Frage offen“ statt „offen“.

## C. Einheitlichkeit

15. **Rückblick, verpasster Zug:** „8 min“ mit dem Wort „zu spät“ wie auf der Reiseseite, statt „−8 min“. VoiceOver: „8 Minuten zu spät“.
16. **Gleis im Dunklen:** `--gleis` wird heller (Vorschlag `#c9d0ca` statt `#8a958f`), damit das Gleis vor dir nicht matter ist als im blauen Block und sich klar vom gefahrenen (`--weg`) abhebt. Thomas entscheidet am Bild.
17. **Kopfleiste:** Der Titel „Köln Hbf – Tübingen Hbf“ bricht zwischen den Wörtern um, der Strich bleibt beim ersten Namen. Mitten im Wort wird nur getrennt, wenn ein Wort allein nicht in die Zeile passt.
18. **Leere Startseite:** Der Knopf „Neue Reise“ in der Leiste entfällt dort, es bleibt „Erste Reise anlegen“.
19. **Rückblick, Zeile neben der Ankunft:** Nennt der Satz schon dieselbe Minutenzahl gegen den Plan (gebuchte Fahrt gehalten, später angekommen), steht daneben „geplant 16:00“. Sonst bleibt die Zeile.

## Zurückgezogen

- **Farbe der Verspätungskurve:** Stellwerk lässt ihr die Reihenfarben mit Absicht.
- **Gleisschild beim Bus:** Das Schild nennt die Linie, die Haltestelle steht schon in der Notiz darunter („ab Arnulf-Klett-Platz“). Ein Haltestellenname passte nicht ins Schild.

## Regeln

1. Texte und Entscheidungen stehen in `lib/deutung.js` (rein, mit Tests), Seiten zeigen nur an. Reiseseite, Startseite und „So funktioniert’s“ sagen dasselbe.
2. Alte gespeicherte Lagen (`test/alte-lagen.json`) lassen sich weiter anzeigen.
3. Keine px-Schriftgrößen, Tippflächen mindestens 44 px, Text mindestens 4,5:1.
4. PRODUCT.md, `app/README.md` und der Stellwerk-Entwurf bekommen einen Nachtrag, wo sie anders lauten (Punkte 1, 3, 4).

## Geprüft wird

- Tests für jede geänderte Funktion in `lib/deutung.js`: Zeile und „offen“ des Tickets, Text des Knopfs, „voraussichtlich“ gegen „frühestens“ je Anlass mit der zweiten Zeile, hell gegen Umriss, Reihenfolge des Hinweises, „Frage offen“, „zu spät“ im Rückblick. Tests, die den alten Wortlaut festhalten, werden angepasst, nicht gelöscht.
- **Der erste Bildschirm, gemessen** mit `test/schau` bei 390 × 844 px und zugeklappter Ticketzeile. Maßgeblich ist, was man sieht, nicht eine Pixelzahl: In `verpasst`, `nicht_erreichbar` und `gewaehlt_gerissen` liegen die Gleisschilder des ersten blauen Blocks samt Minuten ganz über der Leiste. In `vorher` und `nach_verpassen_frei` liegt der Kopf des Blocks samt Bahnhofsname darüber. Wird das verfehlt, wird zuerst der leise Teil der Ticketzeile gekürzt, damit sie einzeilig bleibt. Die Messung wird Teil von `test/schau/foto.mjs`.
- Bilder aller Zustände hell und dunkel, dazu 320 px Breite und Schrift 23, 33 und 53 px, ohne waagerechtes Scrollen (`foto.mjs` meldet „ohne Befund“).
- Kontrast und Tippflächen der neuen Teile: Umriss von Plan B und Schild „eigene Rechnung“ auf Blau, die Zeile der Fußzeile.

## Dem Bauenden überlassen

- Namen neuer Felder und Klassen, Aufteilung der Bausteine.
- Wie die Ticketzeile ihren Zustand beim Auffrischen behält (es gibt `app/app/aufklapper.js`).
- Wo das Schild „eigene Rechnung“ steht, wenn es bei großer Schrift nicht unter das Stufenwort passt.
- Wie der Umbruch der Kopfleiste (Punkt 17) gebaut wird. Geht es nicht ohne Verrenkung, entfällt der Punkt.
- Die Reihenfolge der Arbeit. Vorschlag: zuerst A, dann messen und Bilder an Thomas, dann B und C.
