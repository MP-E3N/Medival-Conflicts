# HANDOFF — Bannerland

## ▶ Einstieg nach einem Neustart
1. Lies `CLAUDE.md`, dann diese Datei, dann `PROJEKT.md` (§4 Meilensteine, §6 Steuerung, §9 Schnittstellen).
2. Jede Runde nach `Projekte/.claude/skills/bannerland-team/SKILL.md` („folge der Bannerland-Routine“).
3. Vorschau „bannerland“ (Port 5181), Tests `npm test` (328 ok, ~2,8 s), Regeln `npm run regeln` (0 Fehler/Warnungen).
4. Letzte Runde: `.claude/team/protokolle/2026-11-28-runde3.md`. Remote: github.com/MP-E3N/Medival-Conflicts
   (gepusht ist der Stand nach M2 inkl. dieser Datei; Push nur auf Wunsch).
5. **Experten frisch starten** (Brief + Lernbuch + Protokolle) — bewährt in Runde 3.

## Stand 2026-11-28 — M0 Karte, M1 Wirtschaft, M2 Heere gebaut
- **M0/M1:** Europa um 1200 (100 Regionen, 33 Reiche, Relief), Gold je Holding, 5 Gebäude (mit Kaserne), Reichswahl
  an Tag 0, Filter Reiche/Gelände/Einnahmen/Ausgaben. Nutzer: beides „sieht gut aus“.
- **M2 Heere:** Startheer je Reich in der Hauptstadt (200–1.200 Mann), Kaserne → Ausbilden 100/200/300 Mann (25 Gold
  je 100, 30 Tage), Sold 2 Gold je 100 Mann/Monat, bei Schulden −10 % je Heer. Linksklick wählt das Heer, **Rechtsklick
  (ohne Ziehen) schickt es** über eigenes Land, Meerengen und See (Einschiffen 3 Tage); Ankunft = stationiert,
  gleiche Holding → zusammengelegt. Figuren gleiten, Route weiß, Vorschau „7 Tage Marsch“ am Zeiger. KI-Reiche
  zahlen Sold, bewegen sich aber erst ab M4. **Nutzer-Abnahme M2: „sieht gut aus“** (2026-11-28).

## ▶ Neuer Nutzerwunsch (2026-11-28, nach Abnahme M2) — W10 / Meilenstein M2b „Freie Bewegung“
> „Armeen sollen auch frei bewegt werden, nicht immer nur von Burg zu Burg. Wenn ich STRG drücke, sollen Wegpunkte
> gesetzt werden, die die Armee dann abläuft.“

Was das heute bedeutet und was zu bauen ist:
- **Heute:** `MARSCHIEREN` kennt nur `ziel` = Regions-ID; der Pfad endet immer am Hauptort (`holdingPunkt`). Ein Heer
  steht deshalb nur in Holdings (`region ≥ 0`) oder ist unterwegs (`region = −1`).
- **Freie Bewegung:** Rechtsklick auf **jeden Punkt** (Zelle) schickt das Heer genau dorthin. Ein Heer kann danach
  auf freiem Feld stehen (neuer Zustand „lagert“ — nicht stationiert, keine Garnison). Rechtsklick direkt auf eine
  Holding/Burg bleibt „dorthin marschieren und stationieren“ wie bisher.
- **Wegpunkte mit Strg:** **Strg + Rechtsklick** hängt einen Wegpunkt an den laufenden bzw. geplanten Marsch an;
  das Heer läuft die Punkte der Reihe nach ab. Rechtsklick ohne Strg ersetzt die Route wie bisher. Die Route auf
  der Karte zeigt alle Wegpunkte (z. B. kleine Marker), die Vorschau am Zeiger rechnet ab dem letzten Wegpunkt.
- **Betroffen:** Spielmechanik (`MARSCHIEREN` mit `ziel` als Zelle oder Liste von Wegpunkten, Spielstand v4,
  `heereAnsicht`/`heerInfo`/`marschVorschau` mit Wegpunkten, Tests), Projektleitung (`eingabe.js`: Strg beim
  Rechtsklick mitliefern; `heerauswahl.js`/`main.js`: Zelle statt Region als Ziel, Wegpunkte sammeln), Grafiker
  (Wegpunkt-Marker, Figur auf freiem Feld ohne Stellplatz), Oberfläche (Heer-Fenster „lagert bei …“ / „3 Wegpunkte“,
  Zeiger-Hinweis, Hilfe-Zeile „Strg + Rechtsklick | Wegpunkt anhängen“ in `tasten.js` + `tests/tasten.mjs`).
- **Offen beim Kickoff klären:** Gilt in M2 weiter „nur eigenes Land“ (dann ist ein Punkt in fremdem Land kein Ziel)?
  Sold/Versorgung auf freiem Feld wie in der Holding? Ein Heer in der Holding gilt als Garnison, eines daneben nicht.
- Vorbild im Schwesterprojekt Kronwege (Spieltest 2): dort Shift + Rechtsklick = Wegpunkt anhängen, Heere frei mit
  Raster-Wegfindung (`sim/heer/marsch.js`) — hier ausdrücklich **Strg** (Nutzerwunsch).

## Nächste Schritte
1. **Runde 4 = M2b „Freie Bewegung“** (W10, siehe oben) — zusammen mit der Pflege nach M2 (Lead, vor der Bauphase).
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
   Schlacht berechnet, Belagerung, Einnahme → Herrschaftsbereich (W7), Frieden. Baut auf M2b auf (freie Ziele und
   Wegpunkte gelten dann auch in feindlichem Land).

## Offen / Fragen an den Nutzer
- **W7 bestätigen** (wird in M3 gebraucht): Eroberte Region gehört sofort dem Eroberer, bringt zunächst weniger Gold
  und wird über einige Monate voll eingegliedert?
- Königreich Jerusalem fehlt (Akkon-Region zu klein); Nordskandinavien fehlt in den Geodaten (endet bei 62° N).
