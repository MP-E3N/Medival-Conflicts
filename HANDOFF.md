# HANDOFF — Bannerland

## ▶ Einstieg nach einem Neustart
1. Lies `CLAUDE.md`, dann diese Datei, dann `PROJEKT.md` (§4 Meilensteine, §6 Steuerung, §9 Schnittstellen).
2. Jede Runde nach `Projekte/.claude/skills/bannerland-team/SKILL.md` („folge der Bannerland-Routine“).
3. Vorschau „bannerland“ (Port 5181), Tests `npm test` (328 ok, ~2,8 s), Regeln `npm run regeln` (0 Fehler/Warnungen).
4. Letzte Runde: `.claude/team/protokolle/2026-11-28-runde3.md`. Remote: github.com/MP-E3N/Medival-Conflicts
   (gepusht ist der Stand nach M1, 5b4a6c1; Push nur auf Wunsch).
5. **Experten frisch starten** (Brief + Lernbuch + Protokolle) — bewährt in Runde 3.

## Stand 2026-11-28 — M0 Karte, M1 Wirtschaft, M2 Heere gebaut
- **M0/M1:** Europa um 1200 (100 Regionen, 33 Reiche, Relief), Gold je Holding, 5 Gebäude (mit Kaserne), Reichswahl
  an Tag 0, Filter Reiche/Gelände/Einnahmen/Ausgaben. Nutzer: beides „sieht gut aus“.
- **M2 Heere:** Startheer je Reich in der Hauptstadt (200–1.200 Mann), Kaserne → Ausbilden 100/200/300 Mann (25 Gold
  je 100, 30 Tage), Sold 2 Gold je 100 Mann/Monat, bei Schulden −10 % je Heer. Linksklick wählt das Heer, **Rechtsklick
  (ohne Ziehen) schickt es** über eigenes Land, Meerengen und See (Einschiffen 3 Tage); Ankunft = stationiert,
  gleiche Holding → zusammengelegt. Figuren gleiten, Route weiß, Vorschau „7 Tage Marsch“ am Zeiger. KI-Reiche
  zahlen Sold, bewegen sich aber erst ab M4.

## Nächste Schritte
1. **Nutzer-Abnahme M2** (Heer wählen, Rechtsklick-Marsch, Kaserne bauen, ausbilden; Befunde nummeriert).
2. **Pflege nach M2** (Lead) — gesammelte Punkte:
   - Soll: Anzahlliste 100/200/300 doppelt (`src/ui/truppen.js:33` und `ausbildungDerRegion`) → eine exportierte Liste
   - Kann: Marsch-Vorschau je Zielregion zwischenspeichern (`heerauswahl.js`)
   - Kann: Abdeckungstest je Befehlsart statt je Code; Heer-Befehlstests eigene Zwischenzeile in der Ausgabe
   - Kann: Kaserne-`wirkungText` kürzen („Ausbildung“), damit die Zeile nicht umbricht
   - Kann: Route glätten (Treppen entlang der Zellen) — nur Grafik
   - Kann: `heerweg.js:109` senkrechter Strahl; `heere.js` `kmJePx` mit Leinwand- statt Fensterhöhe
   - Kann: `tageBisAnkunft` mit WARUM-Zeile; Heuristik in `wege.js` konsistent runden
   - Kann (aus M1): Saldo am Buchungstag ungenau
3. **M3 Krieg:** Krieg erklären (ein Knopf), Heere in feindlichem Land (freie Wege bis ~25 ms → ggf. Wegnetz des Leads),
   Schlacht berechnet, Belagerung, Einnahme → Herrschaftsbereich (W7), Frieden.

## Offen / Fragen an den Nutzer
- **W7 bestätigen** (wird in M3 gebraucht): Eroberte Region gehört sofort dem Eroberer, bringt zunächst weniger Gold
  und wird über einige Monate voll eingegliedert?
- Königreich Jerusalem fehlt (Akkon-Region zu klein); Nordskandinavien fehlt in den Geodaten (endet bei 62° N).
