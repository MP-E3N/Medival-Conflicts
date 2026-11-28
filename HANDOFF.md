# HANDOFF — Bannerland

## ▶ Einstieg nach einem Neustart
1. Lies `CLAUDE.md`, dann diese Datei, dann `PROJEKT.md` (§4 Meilensteine, §9 Schnittstellen).
2. Jede Runde nach `Projekte/.claude/skills/bannerland-team/SKILL.md` („folge der Bannerland-Routine“).
3. Vorschau „bannerland“ (Port 5181), Tests `npm test` (103 ok), Regeln `npm run regeln` (0 Fehler).
4. Letzte Runde: `.claude/team/protokolle/2026-11-28-runde1.md`.

## Stand 2026-11-28 — M0 „Karte“ gebaut (Runde 1), main = siehe `git log -1`
- **Karte:** Europa um 1200, 100 Regionen (IDs eingefroren), 33 Reiche (HRR zerlegt: Staufer, Welfen, Bayern,
  Österreich, Böhmen, Lombardischer Bund), 8 Geländearten, Höhen aus 62 Gebirgskämmen, 10 Meerengen als Daten.
- **Grafik:** 3D-Relief, Grenzen und Küste im Shader, Burg + Banner je Holding, Reichs-/Regionsnamen (≤ 40),
  Kamera gleitend mit Zoom zum Mauszeiger. 4 Draw-Calls, Bildzeit ~0,5 ms.
- **HUD:** Leiste (Reich, Datum + „Pausiert“, ⏸ 1× 2× 4×, ?), Filter Reiche/Gelände, Regionsfenster, Kästchen am
  Mauszeiger, Hilfe-Klappe (H).
- **Team:** Lead-Programmierer geschult (Nachweis abgezeichnet), Regel-Prüfer mit Selbsttest, `src/kern/` für
  gemeinsame Hilfen. Alle Branches abgenommen und gemerged, Worktrees aufgeräumt.
- Git lokal, kein Remote, nichts gepusht.

## Nächste Schritte
1. **Nutzer-Abnahme M0** (selbst spielen, Befunde als nummerierte Liste).
2. **Pflege-Durchgang nach M0** (Lead-Programmierer, verhaltensneutral, Basislinie = Prüfsumme der Karte):
   - zentrale Tastentabelle `src/ui/tasten.js` (heute in hilfe.js, hud.js, main.js, PROJEKT.md §6) — Soll
   - Node-Tests für `src/grafik/hoehe.js` und `grenzketten.js` (Vorlage des Leads im Scratchpad `grmess.mjs`) — Soll
   - toter Ersatzwert `src/ui/regionsfenster.js:21–24` (Gelände), `gitter.js:36` nackte 180,
     `regionen.js:53–55` Längen aus Konstanten, `tests/alle.mjs:1` ZWECK — Kann
   - `spiel.bildzeit` optional mit GPU-Abgleich (readPixels) — Kann
   - lange Reichsnamen ragen über kleine Reiche; Reichsnamen über Burgen; Burgen fern dicht — Kann (Grafiker)
3. **M1 Wirtschaft** (Spielmechanik kommt ins Team): Reich wählen, Gold je Holding, Gebäude, Einnahmen/Ausgaben,
   Filter Einnahmen/Ausgaben (Vorzeichen statt rot/grün; Tasten nicht A — Vorschlag E/U).

## Offen / Fragen an den Nutzer
- Annahme zu W7 „Herrschaftsbereich aneignen“ bestätigen (PROJEKT.md §1).
- Königreich Jerusalem fehlt (Akkon-Region zu klein, gestrichen); Kreuzfahrer = Antiochia, Zypern, Kilikien.
- Nordskandinavien fehlt in den Geodaten (endet bei 62° N) — vollständige Natural-Earth-Daten nur nach Freigabe.
- Startreich ist fest Frankreich; Reichswahl kommt mit M1.
