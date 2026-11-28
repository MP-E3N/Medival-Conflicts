# Bannerland — Arbeitsregeln für KI-Agenten

Überblick: `PROJEKT.md` · Stand: `HANDOFF.md` · Entscheidungen: `docs/ENTSCHEIDUNGEN.md` · Codestil: `docs/CODESTIL.md` ·
Team: `.claude/team/TEAM.md`.
**Zu Beginn jeder Sitzung `HANDOFF.md` lesen, am Ende `HANDOFF.md` und `PROJEKT.md` aktualisieren.** Jede Runde läuft
nach der Team-Routine `Projekte/.claude/skills/bannerland-team/SKILL.md` (Trigger: „folge der Bannerland-Routine“).

## Technik
- JavaScript (ES-Module), Vite. Bibliothek nur `three` (Zusätze aus `three/addons/…` erlaubt). Neue Bibliothek nur
  mit Eintrag in `docs/ENTSCHEIDUNGEN.md` und Zustimmung des Nutzers.
- Start: `npm run dev` (Port 5181, Vorschau „bannerland“). Nicht über `file://`.
- Grafik entsteht im Code. Keine Downloads (Texturen, Modelle, Geodaten) ohne ausdrückliche Freigabe des Nutzers
  (Datei, Quelle, Lizenz, Größe nennen).
- **Eigenes Spiel, kein Nachbau (E-002):** keine Namen, Texte, Grafiken, Karten, Werte oder Symbole aus Knights of
  Honor oder anderen Spielen übernehmen. Genre-Mechaniken sind frei.

## Harte Regeln
1. **Schichten:** `src/sim/` enthält alle Spielregeln. `src/grafik/` und `src/ui/` lesen Karte und Spielstand
   nur. Den Spielstand ändern nur `tick()` und ab M1 `befehl()`. Knöpfe rufen Befehle auf.
2. **`src/sim/` ist rein:** kein `document`, `window`, `three`, `Math.random`, `Date`, `performance`, keine
   Imports aus `grafik/`, `ui/` oder `main.js`. Zufall nur über einen Zufallsgenerator mit Zustand im Spielstand.
   WARUM: in Node testbar, gleiche Eingabe = gleiches Ergebnis (KI-Tests, Speichern, später evtl. Mehrspieler).
3. **Spielstand = reines JSON**, Verweise nur über IDs. Die Karte steht nicht im Spielstand (E-003).
4. **Spielwerte in `data/`**, nie als Zahl mitten im Code (Ausnahme: 0, 1, −1, Geometrie-Konstanten mit Kommentar).
5. **Schnittstellen** aus `PROJEKT.md` nur nach Absprache im Meeting ändern; der Lead-Programmierer zeichnet ab.
6. **Kein Merge nach `main` ohne Abnahme des Lead-Programmierers** (Checkliste in `docs/CODESTIL.md`) und ohne
   grünes `npm test` + `npm run regeln`.
7. **Leistung:** Ziel 60 FPS auf einem normalen Laptop. Viele gleiche Objekte → `InstancedMesh`. Kartenmodi und
   Hervorhebungen färben Texturen/Attribute um, statt Meshes neu zu bauen. Keine neuen Objekte pro Bild in heißen
   Schleifen.
8. **Oberfläche schlicht** (PROJEKT.md §11): Leiste oben, Filter unten rechts, höchstens ein Fenster. Kein neues
   Dauerfenster ohne Zustimmung des Nutzers. Bedienhilfen nie selbst ausblenden.
9. `window.spiel` bleibt als Debug-Zugang erhalten (PROJEKT.md „Testhilfen“).

## Kommentare und Größe (Details: `docs/CODESTIL.md`)
- Deutsch. Jede Datei hat einen Kopf mit **ZWECK** und den passenden Feldern **LIEST / SCHREIBT / LIEFERT / REGEL /
  DEBUG**. Nicht Offensichtliches bekommt eine Zeile **WARUM**. Der Nutzer will den Code selbst verstehen.
- Datei: Ziel < 300 Zeilen, harte Grenze 400. Funktion: Ziel < 50 Zeilen.
- Erst suchen, dann schreiben: gemeinsame Hilfen liegen in `src/kern/`.

## Testen
- `npm test` (Node, ohne Browser) und `npm run regeln` müssen grün sein.
- Neues Verhalten → mindestens ein Test. Behobener Fehler → ein Test, der ihn gefangen hätte.
- Browser: Vorschau „bannerland“. Ist das App-Fenster verdeckt, läuft `requestAnimationFrame` kaum → mit
  `spiel.takt(n)` / `spiel.zeige(...)` zeichnen; Screenshots hängen oft ein Bild hinterher → zweimal aufnehmen.
- Testrunden höchstens 3 Minuten, höchstens 3 pro Runde (Nutzerregel, TEAM.md).

## Werkzeug-Fallen (aus den Schwesterprojekten)
- Code mit Backticks oder Backslashes nie über `node -e "…"` oder Heredoc schreiben → Write/Edit-Werkzeug.
- Dateien nie mit PowerShell `Set-Content -Encoding utf8` zurückschreiben (setzt ein BOM).
- Dateien im Dev-Server-Bereich mit dem Write-Werkzeug schreiben (Vite cachte sonst halbe Dateien).

## Git
Deutsch, Präsens („Karte: Alpen als Gebirge“). Experten arbeiten in eigenen Worktrees
(`../Bannerland-wt/<rolle>`, Branch `runde<N>/<rolle>`); die Projektleitung führt nach Abnahme durch den
Lead-Programmierer zusammen. Lokale Runden-Commits sind erlaubt, **Push nur auf Wunsch des Nutzers** (Remote: github.com/MP-E3N/Medival-Conflicts, Branch main).

## Gelernte Regeln
(Neue Erkenntnis oder wiederholter Fehler → hier eine Regel mit Datum ergänzen.)
- 2026-11-28 (Runde 4): Ändert ein Feld seine Bedeutung, wird es **entfernt und neu benannt**, nie umgedeutet
  (`ziel` → `zelle`/`zielZelle`) — alte Leser werden dann laut rot statt still falsch.
- 2026-11-28 (Runde 4): Billige Ablehnungen (Meer, fremdes Land, Grenzen) **vor** jede Suche; teuer sind die Ziele,
  die es nicht gibt (Suche flutet das Meer).
