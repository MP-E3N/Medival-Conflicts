# HANDOFF — Bannerland

## ▶ Einstieg nach einem Neustart
1. Lies `CLAUDE.md`, dann diese Datei, dann `PROJEKT.md` (§4 Meilensteine, §6 Steuerung, §9 Schnittstellen).
2. Jede Runde nach `Projekte/.claude/skills/bannerland-team/SKILL.md` („folge der Bannerland-Routine“).
3. Vorschau „bannerland“ (Port 5181), Tests `npm test` (~7,7 s, Grenze 10 s), Regeln `npm run regeln` (18 ok, 0 Fehler).
4. Letzte Runde: `.claude/team/protokolle/2026-11-29-runde6.md`. Remote: github.com/MP-E3N/Medival-Conflicts
   (Runde 6 gepusht 2026-11-29 nach Nutzer-Abnahme; Push nur auf Wunsch).
5. **Experten frisch starten** (Brief + Lernbuch + Protokolle) — bewährt in Runde 3 bis 6.

## Stand 2026-11-29 — M0 bis M3 gebaut
- **M0/M1:** Europa um 1200, Gold je Holding, 5 Gebäude, Reichswahl, Filter. Nutzer: „sieht gut aus“.
- **M2/M2b:** Heere ausbilden, Sold, Desertion, freie Bewegung mit Wegpunkten (Strg), glatte Routen, Rahmenauswahl,
  Abteilen. M2 abgenommen; M2b + Runde 5 ohne neue Befunde des Nutzers.
- **M3 Krieg (Runde 6), vom Nutzer abgenommen** (2026-11-29, eigener Test: „sieht gut aus“):
  - **Krieg erklären:** Regionsfenster einer fremden Region → „Krieg erklären“ zweimal klicken. Die Leiste zeigt „⚔ 1“,
    eine Meldungszeile unter der Leiste („Frankreich erklärt England den Krieg“) verblasst nach 5 s.
  - **Feindesland:** Heere dürfen ins Land von Kriegsgegnern (Land Dritter bleibt gesperrt). Feindliche Heere tragen
    einen Ring in Magenta-Rot (#ff1fa8).
  - **Belagern:** Rechtsklick auf eine feindliche Burg → das Heer lagert neben der Burg (Zeiger „Rouen · 8 Tage,
    belagern“). Die Dauer beträgt 30 Tage + 4 je 100 Mann Garnison, höchstens 120. Danach kommt der Sturm (Mauern
    verdoppeln die Garnison); ohne Garnison fällt die Burg.
  - **Schlacht:** Treffen sich feindliche Feldheere (≤ 25 km), wird gerechnet: Stärke, Gelände, Verteidiger, Zufall.
    Der Verlierer zieht sich zur nächsten eigenen Burg zurück (5 Tage Schutz) oder löst sich unter 300 Mann auf.
  - **Einnahme (W7, vom Nutzer bestätigt):** Die Region gehört sofort dem Eroberer und färbt sich um. Sie bringt
    zuerst 30 % Ertrag und ist nach 6 Monaten voll eingegliedert („Eingegliedert 49 % · voll im August 1200“). Fällt
    die Hauptstadt, zieht der Hof um; ohne Land ist das Reich vernichtet.
  - **Frieden:** frühestens 60 Tage nach Kriegsbeginn, der Gegner nimmt in M3 immer an. Jeder behält, was er hat,
    danach gilt 1 Jahr Waffenruhe. Heere im früheren Feindesland kehren heim.
  - Testhilfen `spiel.krieg('England')`, `spiel.frieden('England')`.
  - **KI-Reiche handeln noch nicht** (M4): ihre Heere stehen, nur ihre Garnisonen verteidigen.

## ▶ Nächste Schritte
1. **M3 abgenommen.** Diese Fragen hat der Nutzer noch nicht beantwortet (bis dahin gilt die gebaute Lösung):
   - Burgen ohne Garnison fallen nach 30 Tagen kampflos (fast alle außer den Hauptstädten). Passt das, oder soll jede
     Burg eine kleine Wache bekommen (berührt die Sold-Balance)?
   - Krieg ist auch gegen Reiche erlaubt, die man nicht erreichen kann (302 von 1.056 Paaren, Land Dritter dazwischen).
     Ok so, oder später Durchzugsrecht?
   - „Anderer Bau läuft“ steht im Regionsfenster jetzt nur noch im Tooltip (spart Platz). Ok, oder zurück in die Zeile?
   - Frieden: Der Gegner nimmt bis M4 immer an. Soll er später ablehnen können, wenn er gewinnt?
   - Heimkehr bei Frieden versetzt die Heere sofort in die nächste eigene Burg (kein Rückmarsch). Ok?
2. **Pflege nach M3** (vor M4, gesammelt aus den Abnahmen):
   - Soll (Spielmechanik): `src/sim/wege.js` (299) und `heere.js` (296) aufteilen, bevor M4 etwas dazubaut.
   - Soll (Spielmechanik + Oberfläche): `meldungBetrifft(z, m, reich)` in die Sim; heute baut `ui/meldungen.js` eine
     zweite Feldliste und liest den Besitz von heute.
   - Soll (Spielmechanik + Oberfläche): `heerInfo.rueckzug` als Feld der Sim (heute `aufRueckzug` in der UI).
   - Soll (Spielmechanik): `desertiere` läuft nach `belagerungen` → einen Tag „Belagert von … 0 Mann“ (Test `bekannt`).
   - Soll (Lead): Testzeit wieder unter ~6 s (Karte einmal je Lauf); bis dahin kein weiterer Langlauf in `npm test`.
   - Kann: `monatText` nach `src/sim/kalender.js` (heute in `ui/krieg.js`).
   - Kann: `schlacht.js:68` rundet bei 200 gegen 200 (beide −1 Schar).
   - Kann: Regel für `bekannt()` in CODESTIL (nur mit Protokoll-Befund, eng gefasst, höchstens eine Runde).
   - Kann: `tests/alle.mjs` eine Datei je Zeile (Merge-Konflikte).
   - Kann (M4): `HOECHSTENS_MASKEN = 8` in `erreichbar.js` messen, sobald KI-Heere marschieren.
   - Kann: Rechtsklick im Browser-Test erst im nächsten Bild verarbeitet (nur Testablauf).
   - Aus Runde 5 weiter offen: Gruppenbefehl, der teilweise scheitert, still → Hinweis; Teilung nach Desertion nicht
     nachgekappt; Vorschau in Wüstenreichen bis ~12 ms; `tests/tasten.mjs` prüft `ctrlKey` per Text; Zeiger über
     eigener Figur; Fern verdeckt ein Feldlager neben einer Burg die Burg; `heerUnter` nach t statt Abstand;
     `VORSCHAU_ABSTAND_MS` doppelt; Saldo am Buchungstag ungenau.
3. **M4 KI-Reiche:** KI baut, bildet aus, erklärt Kriege, belagert, verteidigt, nimmt Frieden an oder lehnt ab.

## Offen / Fragen an den Nutzer
- Die fünf Fragen zu M3 oben (Punkt 1).
- Königreich Jerusalem fehlt (Akkon-Region zu klein); Nordskandinavien fehlt in den Geodaten (endet bei 62° N).
