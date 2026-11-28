# Lernbuch Prüfer

## Regeln (verdichtet)
- Ein Test, der wegen einer Hilfsfunktion falsch grün war (Probefahrt R1: Festgefahren-Hilfe setzte zurück) → bei Grenzwerten das Maximum messen, nicht den Endzustand.
- Testrunden max. 3 Minuten, max. 3 pro Runde (Nutzerregel).
- Jeder behobene Fehler bekommt einen Test, der ihn gefangen hätte.
- Abdeckungstests lesen ihre Quellen per Verzeichnis (alle Dateien mit dem Muster), nie über eine feste Liste — dazu ein Partner-Test, der die erwarteten Dateien in der Liste verlangt (Runde 3).
- Zu jeder Invariante eine Mutationsprobe; bleibt sie grün, fehlt ein Partner-Test („mindestens 1 X“). Mutationen nur in Kopien im Scratchpad (Runde 2 + 3).
- Langläufe mit Pflichtprogramm (bauen, ausbilden, marschieren), sonst sind Sold-, Desertions- und Stetigkeitstests trivial grün; Kosten je Befehl messen, bevor das Programm wächst (Runde 3).

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)

### 2026-11-28 · Runde 1 · Kartentests
- **Beobachtung:** Die alten Tests waren alle grün, obwohl Seeland über den Øresund nach Schonen, Thrakien über den
  Bosporus nach Kleinasien und Sizilien über Messina nach Kalabrien wuchs. Der Gleichheitstest verglich nur `region`.
- **Ursache:** Niemand prüfte den Zusammenhang je Region. Das Wachsen und die Landmassen liefen 8er-verbunden, ein
  Sprung über Eck sah aus wie Land. `every([])` und „alles 0“ hätten weitere Tests falsch grün gemacht.
- **Änderung:** `tests/kartenmass.mjs` (Landmassen/Teilstücke nach Diagonal-Regel, lokale FNV-1a-Prüfsumme,
  `alleNichtLeer`), `karte-form.mjs`, `karte-gelaende.mjs`, `karte.mjs` erweitert. Selbsttests gegen falsch grün:
  Prüfsumme muss eine geänderte Zelle bemerken, Meer-Hauptort-Test hat einen Kontrollfall.
- **Messung:** Roh-Karte 46 ok, 20 FEHLER, alle 20 mit „(neue Karte)“ markiert und erwartet rot. Laufzeit
  `npm test` ≈ 1,6 s (karte 0,5 s mit 4 Erzeugungen, form 0,27 s, gelaende 0,22 s).
- **Lehre:** Lage-Regeln wie „keine Wüste im Norden“ sind gegen eine leere Karte trivial grün. Sie brauchen
  immer einen Partner-Test, der beweist, dass es das Geprüfte gibt („alle 7 Landarten kommen vor“).

### 2026-11-28 · Runde 2 · Wirtschaftstests
- **Beobachtung:** Die Kassen-Invariante (gold = Σ gesamt, Δgold = Σ vormonat) bleibt grün, wenn der Unterhalt gar
  nicht gebucht wird. Gold und Buch sind dann eben beide falsch, aber gleich.
- **Ursache:** Eine Invariante prüft nur, ob zwei Größen zusammenpassen, nicht ob überhaupt gebucht wird.
- **Änderung:** Partner-Tests („Unterhalt > 0 gebucht“, „≥ 1 Gebäude fertig“), HUD-Zahl = gemessene Buchung
  (`bilanzReich().saldo` = nächste Monatsbuchung, Ertrag − Unterhalt je Bauplatz), Amortisation gemessen statt
  aus den Daten gerechnet. Grund-Codes werden aus `befehle.js` gelesen, damit ein neuer Code ohne Fall rot wird.
  Schleifen mit Obergrenze (ein Bau, der nie endet, soll rot werden statt hängen).
- **Messung:** 13 Mutationsproben, alle rot. Beispiele: Unterhalt fehlt → 6 rot, Gold-Prüfung fehlt → 9 rot,
  Math.random im Ertrag → 5 rot, Infinity im Bau → 8 rot. `wirtschaft.mjs` 0,5 s. Der gierige Bauer rechnet nur
  bei Änderungen (Monat, Bauende): 4 Läufe × 10 Jahre in 85 ms.
- **Lehre:** Zu jeder Invariante gehört eine Mutationsprobe. Wenn die Probe grün bleibt, fehlt ein Partner-Test.

### 2026-11-28 · Runde 3 · Heer-Tests (M2)
- **Beobachtung:** Der Abdeckungstest „jeder Grund-Code hat einen Fall“ war für die sechs neuen Heer-Codes grün,
  obwohl es keinen einzigen Fall gab. Er las nur `src/sim/befehle.js`, die Codes stehen in `befehle-heere.js`.
- **Ursache:** Feste Dateiliste im Test. Eine neue Quelldatei fiel einfach heraus.
- **Änderung:** `wirtschaft.mjs` liest alle Dateien aus `src/sim` mit `grund('`, `pruefeAbdeckung` meldet Code + Datei
  und verlangt beide Befehlsdateien. Heer-Fälle in `tests/heere-befehle.mjs` (läuft im Prozess von wirtschaft.mjs,
  damit EIN Abdeckungstest alle Fälle sieht). Neu `tests/heere.mjs` + Langlauf `tests/heerlauf.mjs` mit Programm
  (Kaserne, Ausbildung bei geraden Reichen, versetzte Märsche aus der Hauptstadt, ein MESSAUFBAU-Schuldner),
  `tests/grafik-heerweg.mjs`.
- **Messung:** heere 28 ok (334 ms mit Karte; Langlauf 3 Jahre 67 ms gemessen / 46 ms ohne Messung), grafik-heerweg
  25 ok, wirtschaft 71 → 113 ok. Erstes Programm (jedes Heer alle 10 Tage) kostete 0,8 s je Lauf (3.335 Wegsuchen) →
  nur aus der Hauptstadt, alle 40 Tage je Reich versetzt (182 Märsche). 8 Mutationsproben, alle rot: Sold fehlt 3,
  Seefahrt aus 17, Zusammenlegen aus 2, Desertion immer 7, weg ohne letzten Punkt 2, Vorschau +1 Tag 2,
  Heer-Fall fehlt 1, Abdeckung alter Stand 1. Kassen-Invariante blieb bei „Sold fehlt“ grün (wie Runde 2).
- **Lehre:** Eine Abdeckungsprüfung braucht selbst einen Partner („liest Datei X“). Märsche alle zur selben Zeit
  lassen Lücken ohne Bewegung — für Stetigkeitstests die Befehle über die Tage verteilen.
