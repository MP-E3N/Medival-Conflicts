# Lernbuch Spielmechanik

## Regeln (verdichtet)
- Gold nur über eine Buchungsfunktion mit Buchungsart, sonst stimmt die Einnahmen/Ausgaben-Anzeige nicht (Kronwege M4).
- Eine Rechnung, eine Stelle: Unterhalt-Formel stand in Kronwege dreimal da → Lese-Funktionen in src/sim/abfragen.js.
- Balance per Langlauf messen: Kronwege brauchte eine Wohnraum-Grenze, sonst überall Hunger (M2); Ausbau brachte nur 0,3 G/Tag, bis die Pacht kam (M4).
- Umbau und Regeländerung trennen; erst Umbau mit alten Zahlen beweisen, dann Regel ändern (Kronwege M4a).

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)

### 2026-11-28 · Runde 2 · M1 Wirtschaft (Sim-Schnittstelle)
- **Beobachtung:** Erste Gebäudezahlen (120–200 Gold) ergaben Amortisation 15–40 Monate, aber der gierige Bauer
  hatte nach weniger als 2 Jahren alles gebaut (Selbstläufer). Später verhinderte Startgold 300 bei Kosten ab 400
  jeden Bau am ersten Tag, und die Ein-Regions-Reiche waren nach 28–34 Monaten fertig ausgebaut.
- **Ursache:** Die Ausbauzeit hängt nicht nur an der Amortisation A, sondern auch am Gesamtzuwachs G der Gebäude im
  Verhältnis zum Grundertrag E: T ≈ A · G / (E + G/2). Kurze A geht nur mit großem G. Kleine Reiche haben 2–3
  Bauplätze und sind deshalb immer früher fertig, egal wie lang gebaut wird (+3 Monate bei 1,5-facher Bauzeit).
- **Änderung:** Wirkungen groß (Gutshof 2 × Land, Markt +100 % Grundertrag, Hafen +12), Kosten 300–500,
  Gutshof = Startgold. Gold nur über `buche()`, Startgold ist selbst eine Buchung → Invariante gold = Σ gesamt.
- **Messung:** Median-Amortisation 33 / 56 / 45 / 56 Monate, nicht lohnend 11 / 11 / 0 / 0 %, Ausbau Median Monat 49
  (29 von 33 Reichen ≥ 36), 0 Verstöße gegen die Invarianten in 240 Monaten, 20 Jahre in 23 ms.
- **Lehre:** Ziele zur Ausbauzeit für alle Reichsgrößen getrennt prüfen, nicht nur für das Spielerreich; Startgold
  und billigstes Gebäude zusammen festlegen. Die erste Messung der eigenen Invariante war falsch rot (Startgold im
  ersten Monat vergessen) → Gegenprobe immer ab Tag 0 einschließlich der Startbuchung.
