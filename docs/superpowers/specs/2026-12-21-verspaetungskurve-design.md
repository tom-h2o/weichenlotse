# Verspätungskurve: Umstiege und Sprünge sichtbar machen

## Zweck
Am Umstieg wechselt der Zug, auf den sich die orange Reihe bezieht, und ein nicht mehr erreichbarer Anschluss lässt die erwartete Verspätung am Ziel springen. Beides war im Diagramm kaum zu erkennen; der Grund eines Sprungs fehlte ganz. Er kommt oft lange vor dem Umstieg: Die App rechnet um, sobald die Umstiegszeit laut Prognose negativ ist, „verpasst“ steht erst da, wenn der Anschlusszug weg ist.

## Verhalten
- Jeder Umstieg ist ein graues Band von der Ankunft bis zur Abfahrt, oben mit Bahnhof und Umstiegszeit. Wer noch am Bahnhof wartet, sieht das Band bis zur letzten Runde.
- Unter der Zeitachse steht je Zug ein Balken mit seinem Namen.
- Die Ziel-Reihe ist eine Stufenlinie: Ein Wert gilt, bis die nächste Runde ihn ändert.
- Sprung: Reißt der Plan und ändert sich dadurch die Ankunft um mindestens 5 Minuten (oder wird sie offen), steht an der Stelle eine rote Nummer. In der Liste darunter: Uhrzeit, Grund (Kopfwort der Reiseseite) und „von ±0 auf +60“. Ebenso, wenn der Anschluss ohne neue Wahl wieder erreichbar wird.
- Andere Ereignisse stehen ohne Nummer in derselben Liste; gleichzeitige in einer Zeile.
- Im Band nennt der Tooltip den Umstieg statt des letzten Halts.

## Ansätze
- Ein Diagramm mit Bändern (gewählt): Der Zusammenhang zwischen Zugverspätung, Umstieg und Ziel bleibt sichtbar.
- Zwei Diagramme übereinander: Ein Sprung drückt die Zugkurve nicht flach, braucht aber mehr Platz und trennt Ursache und Wirkung.

## Nicht-Ziele
Die Rechnung der App (Stufen, Schwellen) und die Haltkurve ändern sich nicht. Keine neuen Daten in der Datenbank: Alles entsteht aus den gespeicherten Runden, auch für alte Reisen.
