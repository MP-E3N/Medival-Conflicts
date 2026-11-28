# Lernbuch Prüfer

## Regeln (verdichtet)
- Ein Test, der wegen einer Hilfsfunktion falsch grün war (Probefahrt R1: Festgefahren-Hilfe setzte zurück) → bei Grenzwerten das Maximum messen, nicht den Endzustand.
- Testrunden max. 3 Minuten, max. 3 pro Runde (Nutzerregel).
- Jeder behobene Fehler bekommt einen Test, der ihn gefangen hätte.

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
