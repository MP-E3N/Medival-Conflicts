# Lernbuch Grafiker

## Regeln (verdichtet)
- Shader: pow() nur mit max(basis, 0.0); MSAA extrapoliert UV > 1 → NaN (Probefahrt R3).
- Lichtanzahl beim Start festlegen, nur die Stärke ändern — sonst übersetzt Three alle Shader neu (Ruckler) (Probefahrt R2).
- Raycast nur gegen wenige große Meshes, nie gegen zehntausende Instanzen (Probefahrt R3).
- Bodenschichten brauchen eine gemeinsame Höhenregel, sonst liegt etwas unter der Oberfläche (Probefahrt R1: unsichtbare Spuren) → alles, was auf der Karte steht, über hoeheBei().
- Verdecktes App-Fenster: requestAnimationFrame ~1/s, Screenshots hängen ein Bild nach → spiel.takt()/spiel.zeige() und zweimal aufnehmen.
- Linien und Flächen aus derselben Funktion zeichnen; was durch fwidth geht, muss stetig sein; Rasterkonturen im Shader über ein weiches Feld schneiden (Bannerland R1).
- spiel.bildzeit misst nur CPU; echte Bildzeit mit gl.readPixels(1 px) je Bild erzwingen (Bannerland R1).

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)

### Runde 1 (2026-11-28) — 3D-Karte
- **Küste treppig trotz Relief-Schnitt** → Dreiecke mit fester Diagonale schneiden die Meeresfläche nur in einer
  Richtung schräg → Küste im Shader: geglättete Landmarke (2× [1 2 1], geklemmt Land ≥ 0,56 / Meer ≤ 0,44),
  bilinear, discard + Alpha-to-Coverage → runde Küsten, Ein-Zellen-Inseln bleiben. Lehre: Konturen aus Rasterdaten
  im Shader über ein weiches Feld schneiden, nicht über die Geometrie.
- **LineSegments2-Grenzen lagen bis zu 1 Zelle neben der Farbgrenze** (Bild bei 140 km) → Linie und Füllung aus
  verschiedenen Quellen → Abstandsfeld zur geglätteten Kette je Zelle, Region = größte vorzeichenbehaftete
  Mischung; Linie dort, wo die Differenz null ist (Abstand in px über die Ableitung). Messung: deckungsgleich,
  Draw-Calls 6 → 4. Lehre: Linie und Fläche aus DERSELBEN Funktion zeichnen.
- **Falsche Linienstücke entlang Zellkanten** → Differenz sprang auf 1e9, wo nur eine Region im Viereck lag →
  Ableitung riesig → zweite Region = −eigene Mitgliedschaft (stetig). Lehre: Was durch fwidth/dFdx geht, muss
  über Zellkanten stetig sein.
- **Palermo bei nahem Zoom nicht wählbar** → Strahlschritt ½ Zelle sprang über einen schmalen Küstenstreifen →
  Schritt ⅛ Zelle. Messung: Picking 37/37 Hauptorte bei 150/700/2500 km, Zellmitten 3138/3139 (eine am Kartenrand).
- **Echte Karte: Gelände-Filter in Klötzchen** (Wald-Flecken als Zellblöcke bei 450 km) → Mischung aus nur
  4 Zellen → kubische B-Spline über 4×4 Zellen (nur im Gelände-Modus, gleichförmige Verzweigung). Lehre: Für
  Flächen ohne harte Grenze (Gelände) weich über 4×4 mischen, für Besitz scharf über das Abstandsfeld.
- **Picking-Fehltreffer auf Graten** waren keine Fehler: Ziel liegt genau auf der Silhouette, der Strahl streift
  darüber und trifft dahinter — das zeigt auch das Bild. Lehre: Fehltreffer nach „verdeckt / Silhouette / Rand“
  sortieren, bevor man den Strahl verdächtigt.
- **Sonst:** Hover = 1 Uniform (0,05 µs), Besitzwechsel = Farbtabelle + Schilder (~15 ms), Speicher nach
  10 Wechseln gleich (8 Geometrien/8 Texturen), Bildzeit mit GPU-Sync Median ≈ 0,6 ms bei 1280×760.

### Runde 2 (2026-11-28) — Filter Einnahmen/Ausgaben
- **Wertefilter ohne Shader-Änderung:** Sie laufen über die scharfe Regionsfüllung mit anderer Farbtabelle.
  Eine Funktion (`werteskala.js schreibeFarbtabelle`) baut die Tabelle aus Modus, Besitz, Werten und Spieler.
  Messung: setzeWerte 10 µs, setzeModus 2,6 µs, Speicher nach 12 Monaten gleich, 4 Draw-Calls.
- **Hellgrau für „kein Wert“ verschwamm mit der hellsten Stufe (ΔE 8,5)** → kühler, etwas dunkler (#c4c2bd,
  ΔE 15). Lehre: die hellste Stufe einer Skala gegen „kein Wert“ messen, nicht nur Stufe gegen Stufe.
- **Strenge Breitenprüfung ließ in der Gesamtansicht nur 7 von 20 Reichsnamen übrig** (Frankreich, England fehlten)
  → Name erst auf die waagerechte Strecke durch den Anker mittig setzen, dann auf die Breite verkleinern, erst
  unter 10 px weglassen; 25 % Überstand erlaubt → 20 Namen, „Lombardischer Bund“ über Burgund fällt weg.
  Lehre: Erst verkleinern, dann weglassen; eine Regel gegen ein Einzelbild prüfen, bevor sie gilt.

### Runde 3 (2026-11-28) — Heer-Figuren
- **Figur in Burggröße war nicht lesbar** (Banner nah ~4 px, fern schwarzer Punkt) → Größe aus der Burg-Regel, aber
  Figur 1,6 Burgbreiten, Körper in hellen Steintönen, Banner fern bis ×1,6 (logarithmisch ab 1000 km), Banner
  unbeleuchtet (Vorderseite zeigt nach Süden, Sonne im NW) mit dunklem Rahmen (Reichsfarbe × Grau). Messung: Bild
  fern zeigt alle Reichsfarben. Lehre: Größe eines neuen Symbols am Bild bei fern UND nah festlegen, nicht aus dem
  Nachbarmodell übernehmen.
- **Ankunft in belegter Holding sprang um eine Burgbreite** (Bildsprung 6,6× des Mittels bei 700 km) → Weg-Ende
  bekam festen Stellplatz 0, am nächsten Tag galt Rang 1 → Rang an Weg-Enden nach derselben Regel wie stationiert.
  Messung: Naht (Lage Tagesende ↔ nächster Tagesanfang) 0 km bei 150/700/5200 km. Lehre: „Sprung“ als Naht messen
  (Anteil 1 gegen nächsten Tag 0), nicht nur als Bildschritt — fern ist der Bildschritt am Ab-/Ankunftstag 2,8×
  größer, weil der Stellplatz-Versatz (~47 km) zur Tagesstrecke (25 km) dazukommt; das ist Tempo, kein Sprung.
- **Sonst:** Picking analytisch gegen Säulen 80/80 bei 150/700/2500 km, 3–6 µs; vorBild der Heere ~18 µs für 80
  gleitende (ohne Änderung: frühe Rückkehr); Route mit festem Puffer (LineSegments2, `setPositions` nur einmal) →
  Speicher nach 12× gleich (7 Geometrien); 8 Draw-Calls, GPU-Median 1,0 ms wie ohne Heere.
