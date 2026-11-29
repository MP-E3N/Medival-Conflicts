# HANDOFF — Bannerland

## ▶ Einstieg nach einem Neustart
1. Lies `CLAUDE.md`, dann diese Datei, dann `PROJEKT.md` (§4 Meilensteine, §6 Steuerung, §9 Schnittstellen).
2. Jede Runde nach `Projekte/.claude/skills/bannerland-team/SKILL.md` („folge der Bannerland-Routine“).
3. Vorschau „bannerland“ (Port 5181), Tests `npm test` (~3,5 s parallel, Grenze 10 s Wanduhr; `npm test -- --seriell` misst je Datei), Regeln `npm run regeln` (18 ok, 0 Fehler).
4. Letzte Runde: `.claude/team/protokolle/2026-11-29-runde7.md`. Remote: github.com/MP-E3N/Medival-Conflicts
   (Runde 6 gepusht 2026-11-29; **Runde 7 nur lokal committet**, Push nur auf Wunsch).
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

## Runde 7 (2026-11-29) — Nutzerwünsche nach M3 + Pflege nach M3, Nutzertest offen
- **Verluste beim Belagern:** täglich ein Verlustkonto (Belagerer 5 ‰, Garnison 3 ‰ je Schar und Tag, je volle 1.000 eine
  Schar). Etwa 5 % bzw. 3 % je 10 Tage: 1.500 Mann vor Paris (700) haben am Sturmtag noch 1.200, die Garnison 600
  (Sturm 49 % statt 63 %). 300 Mann vor einer leeren Burg verlieren nichts. Ein Belagerer unter 300 Mann löst sich am
  ersten Verlusttag auf. Das Regions- und Heerfenster zeigt „Verluste: Belagerer 100 · Garnison …“. Spielstand v6.
- **Zeichen über belagerten Burgen:** gekreuzte Schwerter auf dunkler Plakette über der Burg (CSS2D, immer gleich groß);
  der Warnring bleibt.
- **Burg-Auswahl:** Die gewählte Region trägt einen weißen Ring um ihre Burg (bei Belagerung weiß innen, Warnring außen).
- **Pflege nach M3 erledigt:** wege/heere aufgeteilt (`wegkosten`, `marsch`, `heimkehr`), `hebeAuf` nach der Desertion
  (kein Tag „Belagert von … 0 Mann“), EINE Rückzugsregel `aufRueckzug` (auch in der Begegnung), `meldungBetrifft` +
  `monatText` in der Sim, Tests parallel (8,7 → 3,5 s), CODESTIL-Regel für `bekannt()`, Zeitgrenzen als p95.
- Spieltest der Projektleitung: Rouen-Belagerung mit Verlust, Zeichen, Ring und Fall ok, Konsole leer.

## ▶ Nächste Schritte
0. **Nutzertest Runde 7:** Verluste spürbar genug? Zeichen gut sichtbar? Ring um die gewählte Burg so gewollt?
1. **M3 abgenommen.** Diese Fragen hat der Nutzer noch nicht beantwortet (bis dahin gilt die gebaute Lösung):
   - Burgen ohne Garnison fallen nach 30 Tagen kampflos (fast alle außer den Hauptstädten). Passt das, oder soll jede
     Burg eine kleine Wache bekommen (berührt die Sold-Balance)?
   - Krieg ist auch gegen Reiche erlaubt, die man nicht erreichen kann (302 von 1.056 Paaren, Land Dritter dazwischen).
     Ok so, oder später Durchzugsrecht?
   - „Anderer Bau läuft“ steht im Regionsfenster jetzt nur noch im Tooltip (spart Platz). Ok, oder zurück in die Zeile?
   - Frieden: Der Gegner nimmt bis M4 immer an. Soll er später ablehnen können, wenn er gewinnt?
   - Heimkehr bei Frieden versetzt die Heere sofort in die nächste eigene Burg (kein Rückmarsch). Ok?
2. **Pflege nach M3 — in Runde 7 erledigt** bis auf diese Reste (Kann):
   - Heer-Fenster zeigt beim Belagern „Abteilen − — +“ mit „—“ (prüfen, ob das dorthin gehört).
   - Belagerungszeichen verdeckt bei 5000 km teils den Reichsnamen (z. B. ENGLAND).
   - `meldungBetrifft` über `abfragen-krieg.js` lesen statt aus `sim/meldungen.js` (Lead, Kann).
   - `src/grafik/heere.js` hat 299 Zeilen → vor dem nächsten Zubau `info()`/Auswahl auslagern.
   - `package.json`: `"engines": { "node": ">=22.15" }` (der Test des Belagerungszeichens nutzt `registerHooks`).
   - Vorrat 32 Belagerungszeichen in M4 messen; `grafik-glaettung` evtl. aus ZEITKRITISCH (erst 3 Läufe messen).
   - Ein Rückzug, der am selben Tag im Feldlager ankommt, kann schon kämpfen (gewollt) → Satz ins WARUM von schlacht.js.
   - `bekannt()` gibt es keins mehr (Regel CODESTIL §9 Punkt 10: jedes `bekannt()` steht hier).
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
