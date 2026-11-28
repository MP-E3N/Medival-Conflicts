# Lernbuch Kartenbauer

## Regeln (verdichtet)
- Generatoren über viele Fälle testen, nie nur über einen (Kronwege M1: erst über 20 Seeds zeigten sich Mini-Provinzen). Hier: Flächenverteilung aller Regionen prüfen, nicht nur Paris ansehen.
- Zellen-Nachbarn immer über dieselbe Hilfsfunktion; die Reihenfolge ist Teil des Ergebnisses (Kronwege).
- Hauptorte an der Küste können im Raster ins Meer fallen → nächste Landzelle suchen (Grundgerüst 2026-11-28).
- Tiflis lag östlich des Kartenrands → Ostrand auf 46° (Grundgerüst 2026-11-28): neue Hauptorte gegen KARTE-Grenzen prüfen.

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)

### 2026-11-28 · Runde 1 · Europa um 1200 (100 Regionen, 33 Reiche, Gelände, Höhen)
- **Hauptort im Gebirge:** Rätien/Chur blieb bei 128 Zellen stecken, Mailand wuchs über den Alpenkamm bis zur
  Jungfrau → Ursache: Wachstum ab einem Hauptort im teuren Gebirgsband ist langsam, der Nachbar aus der Ebene
  holt die Berge billig. → Hauptort aufs Vorland (Zürich) → 172+ Zellen, Lombardei endet am Kamm.
  **Lehre:** Hauptorte nie ins Gebirgsband setzen; danach prüfen, welche Region die Stichprobe hält.
- **Kanal trennt Halbinsel ab:** Dardanellen als Linienzug aufgeschnitten → Gallipoli hing nur noch diagonal an
  Thrakien und fiel an Bithynien. Ursache: Die Halbinsel ist im Raster 1–2 Zellen breit, ihr Hals fehlte schon
  vorher. → Kanal Zelle für Zelle (Zellmitten) + zwei Landzellen. Messung: Marmara–Ägäis 4er offen, Gallipoli =
  Thrakien. **Lehre:** Raster-Korrekturen immer im ASCII-Ausschnitt (Land + Region) ansehen, nicht nur das Meer prüfen.
- **Verzug-Rand:** Kämme mit Rausch-Verzug in x und z, Suchrechteck aber nur um `verzug` erweitert → Kante am
  Rechteckrand möglich. → Rand `verzug · √2`. **Lehre:** Bei verschobenen Abfragestellen das Suchgebiet um die
  größte schräge Verschiebung erweitern.
- **Schmaler Küstenstreifen:** Phönizien (Tyros/Akkon) blieb bei 132–135 Zellen, egal welcher Hauptort — Jerusalem,
  Damaskus und Antiochia teilen die Küste natürlich auf. → Region gestrichen (Antiochia hält 172).
  **Lehre:** Unter ~150 Zellen hilft kein Verschieben, wenn drei Nachbarn den Streifen begrenzen; dann zusammenlegen.
- **Messen mit Bild:** PNG über `node:zlib` (Reich, Gelände, Höhe) + ASCII-Ausschnitte fanden die Fehler schneller
  als Zahlen allein (Gallipoli, Lombardei, Graz am Alpenhauptkamm).
