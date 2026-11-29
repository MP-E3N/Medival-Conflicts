# Lernbuch Spielmechanik

## Regeln (verdichtet)
- Gold nur über eine Buchungsfunktion mit Buchungsart, sonst stimmt die Einnahmen/Ausgaben-Anzeige nicht (Kronwege M4).
- Eine Rechnung, eine Stelle: Unterhalt-Formel stand in Kronwege dreimal da → Lese-Funktionen in src/sim/abfragen.js.
- Balance per Langlauf messen: Kronwege brauchte eine Wohnraum-Grenze, sonst überall Hunger (M2); Ausbau brachte nur 0,3 G/Tag, bis die Pacht kam (M4).
- Umbau und Regeländerung trennen; erst Umbau mit alten Zahlen beweisen, dann Regel ändern (Kronwege M4a).
- Bewegungsregeln erst über alle Paare auf der echten Karte messen (Runde 3: 11 von 67 Regionen unerreichbar).
- Anzeige und Tick rufen dieselbe Funktion mit denselben Ganzzahlen → exakt stetig (Runde 3: `gehe`, `schrittKosten`).
- Teure Fehlfälle einer Suche getrennt messen; billige Ablehnungen vor die Suche (Runde 4: ohne Weg 29–39 ms statt
  0,07 ms).
- Umbau-Vergleiche nur mit Befehlen, die nicht vom gewählten Weg abhängen (Runde 4: Umlenken mitten im Marsch).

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

### 2026-11-28 · Runde 3 · M2 Heere (Wegfindung, Marsch, Sold)
- **Beobachtung:** Mit der Kickoff-Regel „nur eigenes Land + Meerengen“ waren 11 von 67 Regionen unerreichbar (England
  kam nicht in die Normandie, weil das Dover-Ufer in Flandern liegt). Im Langlauf trat erst keine Desertion auf:
  Frankreich bildete aus, bis der Überschuss genau 0 war, das Gold blieb bei 0.
- **Ursache:** Die Regel war am Atlas gedacht, nicht an der Karte gemessen (Ufer-Region der Meerenge, Besitz der
  Küsten). Ausbilden ist goldgedeckt und der Sold steigt in Schritten von 2 Gold: Schulden entstehen nur, wenn die
  letzte Ausbildung den Überschuss überspringt (ungerade Einnahmen) oder später Einnahmen wegfallen (M3).
- **Änderung:** Seefahrt (Meer wie Ebene, Einschiffen 3 Tage, Landen nur an eigener Küste). EIN Marschgesetz `gehe()`
  für Tick, Ankunftstag, Tagesweg und heerPosition, EINE Kostenregel `schrittKosten()` für Suche und Tick. Messung der
  Desertion mit England (71 Gold Einnahmen).
- **Messung:** 310/310 Reichspaare erreichbar, Weg warm Ø 0,6 ms / max 4,1 ms (kalt 6,8 ms); London→Rouen 15 Tage,
  Konstantinopel→Athen 28 Tage; 20 Jahre mit Bauer, Ausbilder, Marschierer: 0 Kassen-/Heer-Verstöße, 1.300 Mann
  desertiert, zwei Läufe und JSON-Rundlauf mitten im Schritt gleich; Tagesweg 200 Tage ohne Bruch (3.361 Vergleiche
  im Marsch).
- **Lehre:** Erreichbarkeit vor jeder Bewegungsregel über ALLE Paare messen, nicht über Beispielwege. Stetigkeit
  entsteht von selbst, wenn Anzeige und Tick dieselbe Funktion mit denselben Ganzzahlen rufen — dann ist sie exakt
  (gleiche Gleitkommazahl), nicht nur „fast gleich“. Ein Szenario für einen Grenzfall (Desertion) muss so gewählt
  sein, dass er wirklich eintritt; sonst ist der Test falsch grün.

### 2026-11-28 · Runde 4 · M2b Freie Bewegung (Feldlager, Strg-Wegpunkte)
- **Beobachtung:** Frühwarnung: Die Vorschau zu einer eigenen Zelle kostet im Median 0,07 ms, eine Suche ohne Weg
  29–39 ms (sie flutet das ganze Meer). Im Bau: Mein eigenes Messskript meldete 273 „Vorschau ≠ Befehl“. Nach dem
  Heuristik-Faktor wich ein Vergleichslauf mit v3 ab Befehl 76 ab, obwohl sich keine Kosten geändert hatten. In der
  Vorschau-Messung kam bei den Ayyubiden ein Ausreißer von 11,6 ms vor.
- **Ursache:** Der Median verdeckt die teuren Fälle. Meer und fremdes Land sind billig abzulehnen, eine Suche dorthin
  ist teuer. Die 273 waren ein Fehler im Skript: Es fragte nach dem Teilen die schon verkleinerte Stärke ab
  („anzahl < staerke“). Die Abweichung kam vom Umlenken mitten im Marsch: Bei gleich teuren Wegen steht das Heer
  auf einer anderen Zelle, und der neue Weg von dort ist ein anderer. Bei den Ayyubiden ist die Wüste doppelt so
  teuer wie das Meer, deshalb untersucht die Suche Kyrenaika ↔ Dschasira rund 20.000 Zellen.
- **Änderung:** Alle billigen Prüfungen (MEER, FREMD, SCHON_DA, WEGPUNKTE) stehen vor der Suche. Den Umbau (v4 +
  `zelle`, nur Ziele mit Burg) habe ich zuerst als eigenen Commit mit alten Zahlen bewiesen, danach Lager und
  Wegpunkte gebaut. Anhängen kürzt den Pfad ab `schritt` und behält `punkte`. Ein einziger Setter `setzeOrt` prüft
  „genau ein Ort“. Die Heuristik bekommt einen Rundungsfaktor.
- **Messung:**
  - Umbau: 17.582 Befehle und 10.416 Ankünfte über 20 Jahre wie v3. Nach dem Faktor bei 14.452 frischen Märschen
    alle Tage gleich.
  - Langlauf 20 Jahre: 102.752 Befehle (75.456 Feldziele, 65.086 angehängt), 0 Verstöße gegen die Invariante.
  - 16.660 Ankünfte genau am Vorschau-Tag. Naht und Anhängen bitgenau. JSON-Rundlauf mit 99 Heeren im Marsch
    gleich.
  - 8 Halte: 198 von 198 genau.
  - Heuristik: alt 3.523, neu 0 Verletzungen in 12,9 Mio. Kanten.
  - Vorschau in allen Reichen: Median 0,06–0,09 ms, Max 6–8 ms, einmal 11,6 ms.
- **Lehre:**
  - Teure Fehlfälle einer Suche getrennt vom Median messen; dann die billigen Ablehnungen vor die Suche ziehen.
  - Einen Umbau-Vergleich nur mit Befehlen führen, die nicht vom Weg abhängen (frische Märsche): Umlenken mitten im
    Marsch hängt auch an gleich teuren Wegen.
  - Im Messskript jeden Wert vor dem Befehl lesen, den der Befehl selbst ändert.

### 2026-11-29 · Runde 5 · Sim-Naht für glatte Wege (s0/s1/s2, Heer-ID aus befehl)
- **Beobachtung:** Die Grafik glättet den ganzen Pfad und braucht den Fortschritt darauf, nicht nur das Tagesstück.
- **Ursache:** `heereAnsicht` lieferte nur Weltpunkte des Tags; die Kurve der Grafik ist eine andere Linie.
- **Änderung:** `pfad` (Verweis), `s0`/`s1`/`s2` (schritt + punkte/schrittKosten, Ende = pfad.length − 1) und `halte`
  aus derselben `gehe`-Kette wie der Tick; `befehl()` gibt bei MARSCHIEREN `heer` zurück (beim Teilen der neue Teil).
- **Messung:** 720 Tage, alle Reiche, 8.029 erfolgreiche Befehle (105 geteilt): 90.408 von 90.408 Nähten s1→s0 und
  s2→s1 bitgenau (Object.is), 0 falsche IDs, Verweis/Kopie/Monotonie 0 Fehler.
- **Lehre:** Naht nur vergleichen, solange der Pfad-Verweis gleich bleibt — jeder Befehl baut einen neuen Pfad, damit
  ist „kein Befehl dazwischen“ ohne Buchführung erkennbar.

### 2026-11-29 · Runde 6 · M3 Krieg (Sim)
- **Beobachtung:** Frühwarnung: KEIN_WEG ins Feindesland kostete 18–59 ms; eine volle Flutung je Maske 4,5–15 ms. Im
  Bau: Der Diagonalschritt ist richtungsabhängig (Medium der ZIELzelle). Der Abdeckungstest wurde mit sechs neuen
  Codes rot. Im ersten Kriegslauf stimmte die erwartete Belagerungsdauer nicht (700 statt 500 Mann Garnison).
- **Ursache:** Die Suche ohne Weg flutet das ganze Meer. Gerichtete Kanten machen „verschiedene Komponente ⇒ kein Weg“
  nur mit schwachen Komponenten sicher. Der Abdeckungstest leitet die Codes aus dem Quelltext ab — jeder neue Code
  braucht einen Fall. Die Erwartung im Test war vor dem Befehl gerechnet, der die Garnison teilte.
- **Änderung:** `erreichbar.js`: Meeresteile einmal je Karte (Union-Find), je Maske nur die Landzellen der Maske,
  Schlüssel = Maske (wird nie ungültig). EINE Schrittregel `schrittErlaubt` für Suche und Komponenten. Belagerer =
  Lager auf einer festen Belagerungszelle (setzeOrt unverändert). Eingliederung als EIN Minus-Posten. Heimkehr als
  EINE Regel nach jedem Kriegs-/Besitzwechsel. Begegnung ganzzahlig in Hektometern (kürzeste Annäherung).
- **Messung:** KEIN_WEG über 302 Paare: erste Anfrage mit Vormerkung Median 1,95 ms (max 8,9), danach Median
  0,010 ms (max 1,4). Wege zu Feindhauptstädten Median 7 ms, max 39 ms (lange Seewege). Alte Wege bitgleich (310/310),
  Suche +5–7 %. Langlauf 1.800 Tage, alle Reiche im Krieg mit Nachbarn: 0 Verstöße (Ort, Garnison nur eigen, Lager
  begehbar, Kasse), Tick Ø 0,17 ms / max 13 ms, 9 Reiche vernichtet, zwei Läufe gleich.
- **Lehre:** Eine Vorprüfung, die „sicher nein“ sagen soll, muss über ALLE Kanten in beide Richtungen gehen; dieselbe
  Schrittregel als Funktion für Suche und Vorprüfung, sonst laufen sie auseinander. Testerwartungen nach dem Befehl
  lesen, der sie ändert (Wiederholung aus Runde 4).

### 2026-11-29 · Runde 7 · Belagerungsverluste, Pflege nach M3
- **Beobachtung:** Frühwarnung: Mit dem Vorschlag „alle 10 Tage 3 %, auf Scharen gerundet, mindestens eine Schar“
  verschwanden 300 Mann vor einer leeren Burg am Sturmtag. Die Garnison von Paris schrumpfte von 700 auf 200, und
  der Sturm mit 1.500 Mann gelang zu 100 % statt zu 63 %. Im Bau: Der Rückzugs-Test fand 200 Tage lang keinen Sturm,
  und das Abdeckungs-Skript des Umbaus brauchte Prüfsummen, die kein Test ausgibt.
- **Ursache:** 3 % von weniger als 1.700 Mann sind weniger als eine halbe Schar. Damit bestimmt die Mindest-Schar
  allein den Verlust, und der wird pauschal statt anteilig. Für den Rückzugs-Test war das Heer zu groß für Paris
  (700 Mann), sodass der Marschbefehl still scheiterte. Ein 300er-Belagerer löst sich nach meiner eigenen Regel vor
  dem Sturm auf.
- **Änderung:** Ein Verlustkonto je Seite: Scharen × Promille je Tag, je volle 1.000 fällt eine Schar. Ganzzahlig,
  ohne Zufall, mit 5 / 3 ‰. Reihenfolge: aufheben → Verlust → Sturm → beginnen. Die Auflösung gilt nur nach einem
  echten Verlust. `hebeAuf` läuft nach `desertiere`. Umbau (wegkosten / wege, heere / marsch / heimkehr) als eigener
  Commit, bewiesen mit einem Skript, das die Langlauf-Funktionen der Tests importiert und Prüfsummen ausgibt.
- **Messung:** Umbau mit 4 Prüfsummen bitgleich (heerlauf 1800 Tage, krieglanglauf 1100 und 2500 Tage, kriegslauf).
  Sechs Tabellenfälle exakt (1.000 → 900; 1.500 / 700 → 1.200 / 600, Sturm 49 %; 2.000 / 700 → 1.500 / 600, 84 %;
  300 → 300; 5.000 / 1.500 → 3.200 / 1.200, 90 %). 200 Mann lösen sich an Tag 100 auf, die 100er-Garnison fällt
  nach 334 Tagen. Der Desertionstest ist ohne den Fix rot (0 ok, 2 Fehler). `npm test` 8,9–10,3 s (Rechner mit
  parallelen Agenten belastet).
- **Lehre:**
  - Eine Rundung „mindestens 1“ an Ganzzahl-Einheiten vor der Regel über den GANZEN Größenbereich messen; unterhalb
    der Rundungsschwelle wird aus „Prozent“ ein Festbetrag. Ein Konto mit Rest ist die ganzzahlige Antwort.
  - Für einen Umbau-Beweis die exportierten Lauf-Funktionen der Tests von außen aufrufen und Prüfsummen ausgeben;
    die Tests selbst vergleichen nur zwei Läufe miteinander.
  - Ein Testaufbau, der einen Befehl gibt, muss dessen Erfolg prüfen (hier: `anzahl` größer als die Garnison).
