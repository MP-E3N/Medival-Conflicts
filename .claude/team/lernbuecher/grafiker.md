# Lernbuch Grafiker

## Regeln (verdichtet)
- Shader: pow() nur mit max(basis, 0.0); MSAA extrapoliert UV > 1 → NaN (Probefahrt R3).
- Lichtanzahl beim Start festlegen, nur die Stärke ändern — sonst übersetzt Three alle Shader neu (Ruckler) (Probefahrt R2).
- Raycast nur gegen wenige große Meshes, nie gegen zehntausende Instanzen (Probefahrt R3).
- Bodenschichten brauchen eine gemeinsame Höhenregel, sonst liegt etwas unter der Oberfläche (Probefahrt R1: unsichtbare Spuren) → alles, was auf der Karte steht, über hoeheBei().
- Verdecktes App-Fenster: requestAnimationFrame ~1/s, Screenshots hängen ein Bild nach → spiel.takt()/spiel.zeige() und zweimal aufnehmen.
- Linien und Flächen aus derselben Funktion zeichnen; was durch fwidth geht, muss stetig sein; Rasterkonturen im Shader über ein weiches Feld schneiden (Bannerland R1).
- spiel.bildzeit misst nur CPU; echte Bildzeit mit gl.readPixels(1 px) je Bild erzwingen (Bannerland R1).
- Eine Linie, auf der eine Figur läuft, nur mit derselben Regel für Figur und Linie verformen (glätten) — sonst steht
  die Figur neben der Linie (Bannerland R4: Median 2,6 km = 18 px nah).
- Übergänge (Gleiten statt Springen) am Spieltag entscheiden, nicht am Tagesanteil; die erste GPU-Messung nach
  einer Pause ist 5× zu langsam (Aufwärmen) → mehrmals abwechselnd messen (Bannerland R4).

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

### Runde 4 (2026-11-28) — M2b: Wegmarken, Vorschau, Burg unter Maus, Übergang beim Umlenken
- **Frühwarnung gemessen statt geschätzt:** Route glätten ist nicht „nur Grafik“ — die Figur läuft auf Zellmitten,
  nach 1× [1 2 1] stünde sie Median 2,6 km / max 9,6 km neben der Linie (18–67 px nah) → verschoben, braucht eine
  gemeinsame Regel Tagesweg/Route. Lehre: Vor einem „reinen Grafik“-Umbau prüfen, wer sonst auf derselben Geometrie läuft.
- **Umlenken sprang schon in M2** (bis 31,5 km = 219 px bei 150 km) → Übergang in `heeruebergang.js`: Startlage =
  zuletzt gezeichnet, Versatz läuft bis Tagesende aus. Entscheidung je Heer über Spieltag (gleicher Tag → neu;
  Folgetag + stetig → keiner; mehrere Tage/`spiel.takt` → keiner) statt über den Tagesanteil — mit dem Anteil hätte
  jeder Tageswechsel einen Ein-Bild-Halt erzeugt und `takt(n)` die Figur am alten Ort gelassen. Messung: Sprung 0 km,
  Tagesende genau auf dem neuen Weg, Naht am Tageswechsel 0, vorBild 8,5 µs für 80 Heere, Heap gleich.
- **Wegmarken zu klein:** Ø 0,9 Burgbreiten (nah ≈ 12 px) las sich im Bild nur als weißer Knick → 1,4 / Ziel 1,9,
  Rand 30 %. Wieder: Größe am Bild festlegen (R3-Lehre gilt auch für Marker).
- **Burg unter Maus:** Säule wie beim Heer, Radius max(0,55 Burgbreiten, 6 px), bei Überlappung nach Abstand/Radius
  statt t. Messung: 300/300 bei 150/700/2500/5000 km im Browser (Node 1599/1600, eine verdeckt), Lagerzellen 2 Zellen
  neben der Burg bei 150/700 km 0/800 als Burg.
- **Sonst:** 10 Draw-Calls mit Route + Vorschau + Marken + Ring (6 ohne), GPU-Median 0,8–0,9 ms (erste Messung
  nach Pause 4,6 ms — auch ohne Route, Aufwärmen), Speicher nach 20 Routenwechseln gleich (10 Geometrien,
  4 Texturen), Schrittweite der Linie adaptiv (8 Etappen passen in 4096 Stücke), `kmJePx`/Bildgröße an einer Stelle.

### Runde 5 (2026-11-29) — glatte Marschwege, rote Stücke, Rahmenauswahl
- **String-Pulling ohne Korridor schnitt über Gebirge** (Frühwarnung: bis 246 km neben dem Zellpfad, weil A* um die
  Alpen herumführt) → Sichtlinie nur über Zellen ≤ 1 Zelle neben dem Pfad, gleiche Art (eigenes Land / Meer), 0,2 Zellen
  Seitenabstand; feste Anker an Halten, Meerengen, Küstenschritten; Catmull-Rom (zentripetal) + Nachprüfung jeder
  Stützstelle. Messung: 67 Routen, max 15,9 km neben dem Pfad, 100 % erlaubt, ≤ 1,8 ms je Route (Node), Vorschau mit
  211 Zellen im Browser 3 ms. Lehre: Eine Glättung, die Wegkosten nicht kennt, muss in den Korridor des Pfads gesperrt
  werden, sonst zeigt die Linie einen anderen Weg als den, den das Heer geht.
- **Anker hängen vom Startpunkt ab** → jeden Tag neu ab der Figur geglättet sprang sie bis 15,5 km. Kurve je Pfad-Verweis
  merken (die Sim ersetzt den Pfad, ändert ihn nie); beim Strg-Anhängen (Pfad = alt.slice(k) + Etappe) Stützstellen bis
  zum vorletzten alten Anker erben. Messung: Naht 4,8e-7 km über 150 Tage, Figur–Linie 2e-4 km, Anhängen 0 km.
  Lehre: Zwischenspeicher-Schlüssel = Verweis aus der Sim, wenn die Sim „ersetzen statt ändern“ zusagt.
- **Tempo je Tag fest → Ruck an jeder Tagesgrenze** (Tagesstrecke p90 × 1,2, Einschiffen × 6) → kubische Hermite über
  die Tagesgrenze, Tempo an der Grenze = harmonisches Mittel gestern/heute (monoton, läuft an, bremst). Messung
  (8 Bilder/Tag): Bildschritt-Verhältnis p90 × 1,065 statt × 1,197, max × 2,9 statt × 6,1.
- **Diagonalschritt durch die Zellecke:** Eine gerade gezeichnete Diagonale trifft genau die Ecke → `floor` wählt die
  verbotene Nachbarzelle. Kein Fehler (die Sim geht genau so). Lehre: Prüfungen „Punkt auf erlaubter Zelle“ müssen den
  Sim-Schritt selbst erlauben, sonst färben Rundungen an Zellkanten den Test rot.
- **Sonst:** Rot über Vertexfarben der LineSegments2 (setColors mit festem Puffer) → kein Draw-Call mehr; Ringe als
  InstancedMesh → 9 Draw-Calls mit Route, GPU-Median 0,8 ms wie ohne; heereImRechteck 1,5 µs für 33 Heere
  (View-Projection einmal, Fuß projizieren). Budget 600 Pfadzellen je Bild für fehlende Kurven (start: 14 Bilder bei
  Budget 50 im Test).

### 2026-11-29 · Runde 6 (M3 Krieg)
- **Beobachtung:** Draw-Calls standen schon bei 10; Feind- und Belagerungsring mussten ohne neues Mesh kommen. Im
  Feindesland geglättet entstanden 2.551 gerade Stücke statt 22 (eigene Regel „eigenes Land“ in der Glättung).
- **Änderung:** Alle Ringe in EINEM InstancedMesh mit Instanzfarbe (vor dem ersten Bild angelegt); Glättung bekommt die
  Begehbar-Maske der Sim statt `reich`, `reichDesPfads` gelöscht; Belagerer auf festem Platz neben der Burg.
- **Messung:** 10 Draw-Calls mit allem, GPU 0,8 ms; Kriegsrouten 1,1 % gerade Stücke; Belagerer ≥ 2,49 Burgbreiten von
  der Achse bei 150/700/5000 km.
- **Lehre:** Ringgröße am Bild festlegen (× 1,3 verdeckte den Burgring). Instanzfarben und Float32 brauchen Toleranz im
  Test. Zeitgrenzen in Tests messen Ausreißer nach (unter Last 7 ms statt ≤ 3).

### 2026-11-29 · Runde 7 (Belagerungszeichen, Burg-Auswahl)
- **Beobachtung:** Draw-Calls am Anschlag (10) → Zeichen als CSS2D in der Schilder-Ebene (0 Calls). Erste Fassung
  (nackte Schwerter, 18 px, dunkler Rand) las sich bei 150 km nur als dunkles Kreuz; der Rand fraß die schmale Klinge.
  `main.js` ruft `ansicht.waehle` in JEDEM Bild.
- **Änderung:** Schwerter auf dunkler Plakette mit hellem Rand, 2 Burgbreiten, 22–36 px, Unterkante 2,6 Burgbreiten
  über dem Fuß (Garnisonsbanner reicht bis 2,4). Fester Vorrat (32 CSS2DObject), nur sichtbar/Lage/Größe bei Änderung.
  Burgring weiß 1,9 im Ring-Mesh; bei Belagerung Warnring 2,5 außen (Bänder rechnerisch getrennt); `waehleBurg` meldet
  „geändert?“ → nur eine neue ID schreibt die Ringe.
- **Messung:** 7 Draw-Calls ohne Route (wie vorher), GPU-Median 0,9–1,1 ms mit/ohne Zeichen (Rauschen); `vorBild` der
  Kartenansicht mit gleicher Auswahl 8,3 µs, mit Wechsel je Bild 18,7 µs; Matrix-Version nach 50 gleichen `waehle` +0;
  DOM nach 20 Wechseln gleich (3 Elemente), Geometrien gleich (9).
- **Lehre:** Ein Warnzeichen braucht einen eigenen Grund (Plakette), sonst entscheidet die Landfarbe über die
  Lesbarkeit — der Warnring in Magenta verschwindet auf Kastilien, die Plakette nicht. Bildschirmfotos einer kleinen
  Vorschau: Lupe per `documentElement.style.transform = scale(3)` statt Kamera-Zoom (die Kamera klemmt bei 120 km).
  Testhilfe `spiel.zeige(r)` WÄHLT die Region (lauf.auswahl) — „ungewählt“-Bilder danach `lauf.auswahl = −1`.
