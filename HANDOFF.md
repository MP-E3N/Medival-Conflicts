# HANDOFF — Bannerland

## ▶ Einstieg nach einem Neustart
1. Lies `CLAUDE.md`, dann diese Datei, dann `PROJEKT.md` (§4 Meilensteine, §6 Steuerung, §9 Schnittstellen).
2. Jede Runde nach `Projekte/.claude/skills/bannerland-team/SKILL.md` („folge der Bannerland-Routine“).
3. Vorschau „bannerland“ (Port 5181), Tests `npm test` (532 ok, ~5 s), Regeln `npm run regeln` (0 Fehler/Warnungen).
4. Letzte Runde: `.claude/team/protokolle/2026-11-29-runde5.md`. Remote: github.com/MP-E3N/Medival-Conflicts
   (gepusht ist der Stand nach M2 = 3453bef; **Runde 4 + 5 nur lokal committet**, Push nur auf Wunsch).
5. **Experten frisch starten** (Brief + Lernbuch + Protokolle) — bewährt in Runde 3 und 4.

## Stand 2026-11-28 — M0, M1, M2 und M2b gebaut
- **M0/M1:** Europa um 1200 (100 Regionen, 33 Reiche, Relief), Gold je Holding, 5 Gebäude (mit Kaserne), Reichswahl
  an Tag 0, Filter Reiche/Gelände/Einnahmen/Ausgaben. Nutzer: beides „sieht gut aus“.
- **M2 Heere:** Startheere, Kaserne → Ausbilden, Sold, Desertion bei Schulden, Seefahrt, Heer-Fenster. Nutzer: „sieht
  gut aus“, zu Beginn von Runde 4: „funktioniert soweit alles“.
- **M2b Freie Bewegung (Runde 4, W10), Nutzer-Abnahme offen:**
  - **Rechtsklick** mit gewähltem Heer: auf eine **Burg** = dorthin und stationieren · aufs **Feld** = dorthin und
    **Feldlager** (keine Garnison, Sold gleich) · auf ein eigenes stehendes Heer = zusammenlegen. Ersetzt die Route.
  - **Strg + Rechtsklick** hängt einen **Wegpunkt** an (höchstens 8 Klicks offen); mit gehaltener Strg zeigt die blasse
    Vorschau ab dem letzten Wegpunkt. Rechtsklick ohne Strg aufs Endziel = direkt hin, Halte weg.
  - Weiter **nur eigenes Land**; Meer ist Weg, kein Lagerplatz („Nicht auf dem Meer“).
  - Karte: Route mit hellen Wegpunkt-Marken, Vorschau-Linie gleichzeitig, Figur gleitet beim Umlenken statt zu springen.
  - HUD: „In Paris stationiert“ / „Feldlager · Flandern“ / „Nach Brügge · noch 18 Tage · 1 Wegpunkt“ (Ankunftsdatum
    jetzt nur im Tooltip); Zeiger „Troyes · 7 Tage Marsch“ / „Champagne · 5 Tage, Lager“ / „Champagne · + Wegpunkt ·
    22 Tage“; Hilfe-Zeile „Strg + Rechtsklick · Wegpunkt anhängen“.
  - **Strg + W** (Tab schließen) lässt sich nicht abfangen → solange Strg gehalten wird, fragt der Browser vor dem
    Verlassen nach; Strg + S/D/A/P … sind abgefangen.

- **Runde 5 (2026-11-29, Nutzer-Feedback zu M2b), Abnahme offen:** Routen und Figuren laufen auf einer glatten,
  geschwungenen Kurve (keine Treppe, gleichmäßiges Tempo); Routenstücke über Hügel/Gebirge/Wüste/Sumpf sind rot
  (Wald nicht — Frage); **Linksklick ziehen** = Rahmen, wählt alle eigenen Heere (Umschalt = hinzu), Rechtsklick schickt
  alle; Heer-Fenster für mehrere („5 Heere · 1.800 Mann“ + Zeilen); **Abteilen** (−/+, Hälfte) → der nächste
  Rechtsklick schickt nur den Teil los, der danach gewählt ist. Protokoll `.claude/team/protokolle/2026-11-29-runde5.md`.

## ▶ Nächste Schritte
1. **Nutzer testet M2b + Runde 5** — offene Fragen an ihn:
   - Wald ist jetzt auch rot (Nutzer: „Ja, Wald auch rot“, e5863c6). Ist Rot auf roten Reichen (England, Ungarn) sichtbar genug?
   - Gefallen Kurven und Gleiten (Vorbild-Gefühl KoH2)? Abteilen so verständlich?
   - Gefällt Rechtsklick Burg = stationieren / Feld = lagern? Trefferfläche der Burg passend?
   - Ankunftsdatum nur noch im Tooltip (Fenster sonst 3 Zeilen) — ok oder zurück ins Fenster?
   - Strg + W: reicht die Rückfrage, oder lieber eine andere Taste für Wegpunkte (z. B. Umschalt)?
2. **M3 Krieg** (W4, W7): Krieg erklären, Heere in feindlichem Land (freie Ziele und Wegpunkte gelten dann auch dort;
   Suche ohne Weg flutet heute das Meer, 29–39 ms → Erreichbarkeit je Reich vormerken), Schlacht berechnet, Belagerung,
   Einnahme → Herrschaftsbereich, Frieden. Regel nötig: Feldlager in Land, das den Besitzer wechselt.
3. **Pflege-Liste** (gesammelt, nichts davon dringend):
   - Soll: `grafik/glaettung.js` (318) und `grafik/heere.js` (322) unter 300 Zeilen bringen (Grafiker, Pflege)
   - Soll: Gruppenbefehl, der teilweise scheitert, still → Hinweis „2 von 3 ziehen · 1: Kein Weg“ (PL + Oberfläche)
   - Kann: Teilung nach Desertion nicht nachgekappt; nur das Hauptheer zeigt seine Route
   - Kann: Vorschau in Wüstenreichen bis ~12 ms (Almohaden, Ayyubiden) → Suchbaum je Startpunkt (Spielmechanik)
   - Kann: `tests/tasten.mjs` prüft `ctrlKey` per Text → über `tools/zerleger.mjs` ohne Kommentare
   - Kann: Zeiger über einer eigenen Heer-Figur zeigt „Heer · 800 Mann“ statt „zusammenlegen · n Tage“
   - Kann: Fern verdeckt ein Feldlager direkt neben einer Burg die Burg
   - Kann: `heerUnter` wählt bei Überlappung nach t statt nach Abstand; `holdings.unter` ohne Node-Test
   - Kann: Testhilfen — Zahl = Region bei `bauen`, = Zelle bei `marsch`
   - Kann: `VORSCHAU_ABSTAND_MS` aus `heerauswahl.js` exportieren, `tests/heerauswahl.mjs` importiert ihn (heute doppelt)
   - Kann: Test-Hilfe `feld()` steht in drei Testdateien → `tests/hilfen.mjs`; zwei Prüfungen in `heere-feld.mjs`
     prüfen die innere Pfad-Darstellung statt Verhalten (Lead)
   - Beobachten: Testlaufzeit 2,7 → 3,7 s in dieser Runde (Grenze 10 s)
   - Kann: eine Ausnahme im HUD hält heute die ganze Bildschleife an (`requestAnimationFrame` am Ende von `bild`)
   - Kann (aus M1): Saldo am Buchungstag ungenau

## Offen / Fragen an den Nutzer
- **W7 bestätigen** (wird in M3 gebraucht): Eroberte Region gehört sofort dem Eroberer, bringt zunächst weniger Gold
  und wird über einige Monate voll eingegliedert?
- Königreich Jerusalem fehlt (Akkon-Region zu klein); Nordskandinavien fehlt in den Geodaten (endet bei 62° N).
