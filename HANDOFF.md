# HANDOFF — Bannerland

## ▶ Einstieg nach einem Neustart
1. Lies `CLAUDE.md`, dann diese Datei, dann `PROJEKT.md` (§4 Meilensteine, §9 Schnittstellen).
2. Jede Runde nach `Projekte/.claude/skills/bannerland-team/SKILL.md` („folge der Bannerland-Routine“).
3. Vorschau „bannerland“ (Port 5181), Tests `npm test`, Regeln `npm run regeln` (0 Fehler, 0 Warnungen).
4. Letzte Runde: `.claude/team/protokolle/2026-11-28-runde2.md`. Remote: github.com/MP-E3N/Medival-Conflicts
   (gepusht ist der Stand nach Runde 1; Push nur auf Wunsch).

## Stand 2026-11-28 — M0 „Karte“ + M1 „Wirtschaft“ gebaut
- **M0 Karte:** Europa um 1200, 100 Regionen (IDs eingefroren), 33 Reiche, Gelände/Höhen/Meerengen, 3D-Relief,
  Burgen, Namen, Kamera, Filter Reiche/Gelände. Nutzer: „sieht gut aus“.
- **M1 Wirtschaft:** Spielstand v2 (Gold je Reich, Gebäude je Holding, Kassenbuch), Gold nur über `buche()`
  (`src/sim/kasse.js`), Grundertrag je Holding 5–24 Gold/Monat, 4 Gebäude (Gutshof 300, Markt 500, Hafen 450 an
  der Küste, Bergwerk 450 im Bergland), Startgold 300, Reichswahl an Tag 0 („Als … spielen“ im Regionsfenster),
  Filter Einnahmen (E, Moosgrün) / Ausgaben (U, Umbra), Gold in der Leiste mit Aufschlüsselung.
- **Team:** Lead-Programmierer nimmt jeden Branch ab; bewährt: Schnittstellen-Gerüst vor der Bauphase, „kern/Sim
  zuerst“ mergen, eigene Vorschau je Bau-Experte (5191/5192), Mutationsproben gegen falsch grüne Tests.
- Agenten-Kontexte aus Runde 1/2 sind groß → ab Runde 3 Experten frisch starten (Brief + Lernbuch).

## Nächste Schritte
1. **Nutzer-Abnahme M1** (Reich wählen, bauen, Filter Einnahmen/Ausgaben; Befunde als nummerierte Liste).
2. **Pflege nach M1** (Lead, verhaltensneutral) — gesammelte Kann-Punkte:
   - `src/ui/holding.js:41` Bauzeit selbst gerechnet statt `bauMonate`; `:39/41` `title` aus data ungeschützt im
     Template (Oberfläche)
   - Tabellengröße 256/255 in `werteskala.js` und `faerbung.js` → eine exportierte Konstante (Grafiker)
   - Messgold in Tests über Buchungsart `start` → Hilfe `messGold` (Prüfer)
   - Laufzeitgrenze als Teamregel: `npm test` < 10 s, jede Datei < 1 s (heute ~2,6 s)
   - Bau, der am Buchungstag fertig wird, macht den angezeigten Saldo für einen Monat ungenau (Kann, ggf. Hinweis im Tooltip)
3. **M2 Heere:** Heere ausbilden (Kaserne), Unterhalt (Sold), per Rechtsklick verlegen (Wegfindung, Seewege aus
   `karte.meerengen`), in Holdings stationieren. Dabei prüfen, ob `lage.js` als Kartenfeld in die Karte wandert.
   KI-Reiche horten bis M4 Gold (Frankreich ohne Bau ≈ 17.600 nach 20 Jahren) — in M2/M4 im Blick behalten.

## Offen / Fragen an den Nutzer
- Annahme zu W7 „Herrschaftsbereich aneignen“ bestätigen (PROJEKT.md §1) — wird in M3 gebraucht.
- Königreich Jerusalem fehlt (Akkon-Region zu klein); Nordskandinavien fehlt in den Geodaten (endet bei 62° N).
