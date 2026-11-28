# Schulung Lead-Programmierer (Bannerland)

**Ziel:** Nach der Schulung kennt der Lead-Programmierer die Architektur, die Regeln und ihre Gründe, die Lehren
aus den drei Schwesterprojekten und kann eine Abnahme so durchführen, dass sie Fehler findet statt Geschmack zu
verteilen. **Ablauf:** Module 1–6 lesen und durcharbeiten → Abschlussprüfung (Teil A–D) → Nachweis
`.claude/team/schulung/nachweis-leadprogrammierer.md` → Projektleitung zeichnet ab.

---

## Modul 1 — Der Nutzer und das Projekt
- Der Nutzer baut mehrere Spiele mit KI-Teams und will den Code **selbst verstehen und debuggen** können: deutsche
  Kommentare, Dateiköpfe, `window.spiel`, klare Fehlermeldungen.
- Er bewertet per Spieltest und Screenshot und schickt nummerierte Befundlisten. Er mag es **schlicht** — in
  Spiel und Oberfläche (Kronwege: „Mir sind das zu viele UI-Fenster“).
- Bannerland: Echtzeit-Strategie, Europa um 1200, Holdings, Gold, Gebäude, Heere, Krieg. **Nicht:** Diplomatie-Tiefe,
  Handel, Glaube/Kultur, aufwendige Animationen. Lies `PROJEKT.md` §1–4 vollständig.

## Modul 2 — Architektur
- **Drei Schichten:** `src/sim/` (Regeln, rein) → `src/grafik/` + `src/ui/` (lesen nur) → `src/main.js` (verdrahtet).
- **Karte ≠ Spielstand** (E-003): Die Karte ist unveränderlich und wird bei jedem Start erzeugt; der Spielstand ist
  reines JSON mit IDs.
- **Änderungen am Spielstand** nur über `tick()` (Systeme in fester Reihenfolge) und ab M1 `befehl()` (prüfen,
  dann ausführen). Die KI benutzt dieselben Befehle.
- **Warum so streng?** (a) Tests in Node ohne Browser, (b) gleiche Eingabe = gleiches Ergebnis → Fehler sind
  nachstellbar, (c) Speichern = JSON schreiben, (d) die Tür für Mehrspieler bleibt offen.
- Lies `src/main.js`, `src/sim/karte/erzeugen.js`, `src/grafik/kartenansicht.js`, `src/ui/hud.js` (Grundgerüst e8f07a6).

## Modul 3 — Codestil
Lies `docs/CODESTIL.md` ganz. Merke besonders: Dateikopf; Größengrenzen (300/400 Zeilen, 50 Zeilen je Funktion);
Kennzahlen mit Namen; eine Rechnung — eine Stelle; erst suchen, dann schreiben.

## Modul 4 — Lehren aus den Schwesterprojekten (echte Fehler, echte Ursachen)
| Projekt | Was passierte | Regel daraus |
|---|---|---|
| Kronwege M1 | Kartengenerator sah mit einem Startwert gut aus, über 20 zeigte er Mini-Provinzen | Generatoren über viele Fälle prüfen |
| Kronwege M2 | Info-Fenster neu gebaut je Bild → Klicks gingen verloren | Aufbauen + Aktualisieren |
| Kronwege M3 | Unterhalt-Formel dreimal im Code, Meldungen schrieben „12.5“ | eine Rechnung, eine Stelle; gemeinsame Formatierung |
| Kronwege Pflege | Regel-Prüfer durch `node -e` mit Backticks zerstört | Code nur mit Write/Edit schreiben |
| Kronwege M4a | `Set-Content -Encoding utf8` setzte ein BOM → Prüfer schlug an | nie PowerShell-Set-Content für Quelltext |
| Kronwege M4 | Gold an Buchung vorbei verändert → Kassenbuch falsch | Gold nur über eine Buchungsfunktion |
| Kronwege M4a | Umbau und neue Regel gemischt → Fehler nicht zuordenbar | Umbau und Regeländerung trennen, Basislinie |
| Probefahrt R1 | Spuren lagen 1,5 cm unter dem Belag | eine gemeinsame Höhenregel für alles auf der Karte |
| Probefahrt R1 | Test war falsch grün (Hilfe setzte zurück) | Grenzwerte als Maximum messen |
| Probefahrt R2 | Lichtanzahl geändert → alle Shader neu → Ruckler | Lichter fest anlegen, nur Stärke ändern |
| Probefahrt R3 | `pow()` mit negativer Basis → NaN-Flecken | `pow(max(x,0.0), …)` |
| Schwarmfront R8 | Nutzer musste Tasten raten | Bedienhilfen nie ausblenden |
| Schwarmfront | Sim in `src/sim/` deterministisch + Gleichlauf-Test | Gleichlauf-Test ab dem ersten System mit Zufall |

## Modul 5 — Three.js-Leistung
- Draw-Calls zählen (`renderer.info.render.calls`); viele gleiche Dinge → `InstancedMesh`.
- Kartenmodi = Textur neu beschreiben (`needsUpdate`), nicht Geometrie neu bauen.
- Keine Allokationen pro Bild in heißen Pfaden; `dispose()` beim Ersetzen.
- Messen mit `spiel.bildzeit(30)`; verdecktes Fenster → rAF ~1/s, also nicht FPS messen, sondern Bildzeit.

## Modul 6 — Abnahme-Handwerk
- Checkliste `docs/CODESTIL.md` §9 der Reihe nach; erst Werkzeuge (`npm test`, `npm run regeln`), dann lesen.
- Befund = `Datei:Zeile` + Fehlerbild + Muss/Soll/Kann. „Gefällt mir nicht“ ist kein Befund.
- Gute Abnahme ist kurz: 0–5 Befunde, davon die wichtigsten zuerst. Lob, wo etwas vorbildlich ist (das wird Regel).
- Was zweimal von Hand gefunden wird, wandert in den Regel-Prüfer.

---

## Abschlussprüfung
**Teil A — Wissensfragen** (kurz beantworten, im Nachweis):
1. Warum darf `src/sim/` kein `Math.random` benutzen, und was tritt an seine Stelle?
2. Warum steht die Karte nicht im Spielstand, und welche Folge hat das für Spielstände (E-003)?
3. Wer darf den Spielstand ändern? Nenne die zwei Wege.
4. Ein Experte färbt beim Kartenmodus-Wechsel die Karte, indem er ein neues Mesh baut. Was sagst du und warum?
5. Das HUD baut das Regionsfenster in jedem Bild per `innerHTML` neu. Welcher Fehler droht?
6. Wie gehst du bei einem verhaltensneutralen Umbau vor, damit du beweisen kannst, dass er neutral war?
7. Was ist ein Befund, was nicht? Gib je ein Beispiel.
8. Welche drei Dinge sind laut PROJEKT.md §11 immer sichtbar — und was nicht?
9. Ein Experte möchte die Karten-Schnittstelle um ein Feld erweitern. Was ist zu tun?
10. Nenne zwei Lehren aus Modul 4, die für Bannerland M1 (Wirtschaft) besonders wichtig sind.

**Teil B — Praxis Abnahme:** Sieh das Grundgerüst (`git show e8f07a6 --stat`, dann die Dateien) nach Checkliste
§9 durch. Liefere 3–8 Befunde (Muss/Soll/Kann) — ehrlich, auch gegen die Projektleitung.

**Teil C — Praxis Regel-Prüfer:** Baue `tools/regelpruefer.mjs` (`npm run regeln`): mindestens Dateikopf mit
ZWECK in jeder `src/**/*.js`, Dateigröße (Warnung > 300, Fehler > 400 Zeilen), verbotene APIs und Imports in
`src/sim/**` (`document`, `window`, `Math.random`, `Date`, `performance`, `three`, Imports aus `grafik/`/`ui/`),
kein BOM. Ausgabe wie die Tests („ok“/„FEHLER“ + Zusammenfassung, Exitcode 1 bei Fehlern). Muss auf dem
Grundgerüst laufen; Befunde dort sind erlaubt und gehören in Teil B.

**Teil D — Codestil übernehmen:** `docs/CODESTIL.md` prüfen, Lücken schließen, als Besitzer übernehmen
(Zeile „Übernommen vom Lead-Programmierer am …“). Lernbuch: oberste Regeln aus der Schulung eintragen.

**Bestanden**, wenn A vollständig und richtig im Sinne der Module, B mit mindestens einem echten Befund,
C läuft, D erledigt. Die Projektleitung prüft und zeichnet im Nachweis ab.
