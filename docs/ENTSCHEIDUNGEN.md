# Entscheidungen

Jede Entscheidung mit Datum, Begründung und verworfenen Alternativen. Neue Einträge hinten anhängen.

## E-001 Three.js + Vite wie Probefahrt/Schwarmfront (2026-11-28)
**Entscheidung:** Three.js r187 (WebGL) und Vite 8, sonst keine Bibliothek. Keine Physik-Engine (Rapier) — auf
einer Strategiekarte gibt es nichts zu simulieren, was sie bräuchte.
**Warum:** Nutzerwunsch („am vorhandenen 3D-Projekt mit Three.js orientieren“), bewährt in zwei Projekten, dieselben
Werkzeuge und Testhilfen.
**Verworfen:** Canvas2D wie Kronwege (Nutzer will 3D), Godot (anderer Werkzeugkasten, kein Browser-Vorschau-Ablauf).

## E-002 Eigenes Spiel im Genre, kein Nachbau (2026-11-28)
**Entscheidung:** *Knights of Honor II* ist Vorbild für das **Genre** (Echtzeit-Karte, Holdings, Heere, Eroberung).
Name, Grafik, Texte, Symbole, Regionenzuschnitt und Zahlenwerte sind eigene. Die installierten KoH2-Spieldateien
werden für Bannerland nicht ausgewertet.
**Warum:** Ein Nachbau eines bestimmten Spiels (Name, Aussehen, Inhalte) kommt nicht in Frage. Der Nutzer hat in
Schwarmfront schon dieselbe Linie gewählt („abgewandelt, damit keine Lizenzen verletzt werden“).

## E-003 Karte nicht im Spielstand (2026-11-28)
**Entscheidung:** Die Karte (Raster, Regionen, Gelände, Höhen) wird bei jedem Start aus `data/` neu erzeugt (~0,1 s).
Der Spielstand enthält nur, was sich ändert (Besitz, Gold, Gebäude, Heere …).
**Warum:** Spielstände bleiben klein, und die Kartendaten gibt es nur an einer Stelle. Bewährt in Kronwege (E-009).
**Folge:** Eine Änderung an `data/regionen.js` macht alte Spielstände ungültig → Spielstand trägt eine `version`.

## E-004 Plattkarte mit cos(46°) (2026-11-28)
**Entscheidung:** Längen-/Breitengrad werden linear auf km umgerechnet, Ost-West gestaucht mit cos(46°).
Rasterzelle 0,1° ≈ 7,7 × 11,1 km, Karte 570 × 325 Zellen ≈ 4400 × 3600 km.
**Warum:** Rechteckiges Raster, Welt ↔ Zelle ist eine einfache Rechnung (Picking, Wegfindung, Färben über eine Textur).
**Verworfen:** Lambert-Kegelprojektion (sieht atlastreuer aus, aber das Raster wäre in der Welt gekrümmt).
**Nachteil:** Skandinavien wirkt etwas breiter, Nordafrika etwas schmaler.

## E-005 Europa um 1200 aus Natural Earth + eigenen Hauptorten (2026-11-28, Nutzerwahl)
**Entscheidung:** Nutzer wählte „Europa im Mittelalter“ statt erfundenem Land. Küsten aus Natural Earth 1:50 Mio.
(Public Domain, aus RomMapPainter, kein Download). Regionen entstehen, indem jede Region von ihrem historischen
Hauptort aus über das Landraster wächst (Dijkstra; Gebirge kosten mehr → Grenzen folgen Kämmen).
**Warum:** Keine fremden Grenzdatensätze (Lizenzen, Downloads) nötig; Regionen sind mit einer Zeile in
`data/regionen.js` verschiebbar.
**Lücke:** Daten enden bei 62° N (Nordskandinavien/Finnland fehlen) — später ungeschnittene Daten nach Freigabe.

## E-006 Echtzeit mit Pause, 1 Tick = 1 Spieltag (2026-11-28)
**Entscheidung:** Spieluhr mit festen Spieltagen; 1× = 2 Tage/s, 2×, 4×; Start pausiert.
**Warum:** Genre-typisch. Feste Schritte machen die Simulation unabhängig von der Bildrate und testbar.

## E-007 Lead-Programmierer als Qualitäts-Tor (2026-11-28, Nutzerwunsch)
**Entscheidung:** Eine eigene Rolle hält den Code sauber: Codestil, Regel-Prüfer (`npm run regeln`), Abnahme jedes
Branches vor dem Merge, Pflege-Durchgänge. Vor der ersten Runde wird er geschult (`.claude/team/schulung/`).
**Warum:** Nutzerwunsch. In den Schwesterprojekten wuchsen Dateien und doppelte Rechnungen, bis eine Pflege-Runde
aufräumen musste — das soll hier von Anfang an verhindert werden.
