# Alternativen: Datenquelle und Laufweg

Freigegeben am 24.12.2026 („Ja mach das“).

## Wozu

Eine Alternative soll sich so beurteilen lassen wie der eigene Zug im Plan: Woher stammt jede Zeit,
und wo hält der Zug? Heute steht an einer Alternative nur dann ein Zeichen, wenn ihre erste Abfahrt
von der Tafel der Bahn stammt. Die Halte fehlen ganz.

## Ziele

- An jeder Zeit einer Alternative (Abfahrt und Ankunft je Zug, jeder Zwischenhalt) das Zeichen ihrer
  Quelle, dieselben wie im Plan: „Bahn“, „Transitous“, „geschätzt“, „Fahrplan“.
- Je Zug in der aufgeklappten Karte die Abweichung mit Zeichen wie im Plan, oder „ohne Echtzeit“.
- Je Zug ein Aufklapper „N Zwischenhalte, Richtung …“ wie im Plan: Uhrzeit mit Zeichen, Name, Gleis,
  ein entfallender Halt markiert.

## Nicht-Ziele

- Keine Haltseiten für Halte einer Alternative: Die Zeilen sind nicht antippbar.
- Kein frisches Nachladen des Laufwegs beim Aufklappen.
- Keine Pfeile für die Tendenz an den Halten (die gibt es nur für Züge im Plan).

## Approaches

1. **Halte aus der Verbindungssuche (gewählt).** Transitous liefert in v5/plan je Abschnitt alle
   Zwischenhalte mit Zeiten, Gleis und Echtzeit-Kennung. Die App behält sie, statt sie zu verwerfen.
   Keine zusätzlichen Abfragen. Die Halte sind so frisch wie die letzte Suche, deren Stand die Karte
   schon zeigt.
2. Laufweg beim Aufklappen über v5/trip frisch laden. Aktueller, kostet aber eine Abfrage je Klick,
   braucht Client-Code und eine Ladeanzeige. Verworfen: Für die Entscheidung am Bahnsteig reicht der
   Stand der Suche.

## Regeln

- Quelle eines Halts einer Alternative: „transitous“, wenn Transitous dort Echtzeit hat (Kennung am
  Halt, sonst die des Abschnitts), sonst „fahrplan“.
- Safety Net (Tafel der Bahn an der ersten Abfahrt): Die erste Abfahrt bekommt „Bahn“. Hat Transitous
  für diesen Zug keine Echtzeit, verschiebt die App heute schon die Ankunft um die Verspätung der Bahn;
  dann werden auch die Zwischenhalte um sie verschoben und mit Ankunft als „geschätzt“ gekennzeichnet.
  Hat Transitous Echtzeit, bleiben Halte und Ankunft, wie Transitous sie liefert.
- Die Zeile im Kopf der Karte („ab 05:30 Bahn ICE 1173, dann …“) zeigt das Zeichen jeder Abfahrt, nicht
  nur der ersten mit „Bahn“.
- Alte gespeicherte Suchen ohne Halte: Die Karte zeigt sie wie bisher, ohne Aufklapper; Zeichen dann
  aus der Echtzeit-Kennung des Abschnitts.

## Speicher

Die Halte landen in zustand.suchen und mit den Optionen in jeder gespeicherten Lage. Je Halt nur, was
die Anzeige braucht (id, name, plan, zeit, gleis, ausfall, quelle), keine Koordinaten.

## Dem Bauenden überlassen

Feldnamen, Aufteilung zwischen quellen.js, lage.js und deutung.js, Tests nach dem Muster der
bestehenden.
