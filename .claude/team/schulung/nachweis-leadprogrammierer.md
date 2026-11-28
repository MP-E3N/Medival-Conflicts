# Schulungsnachweis Lead-Programmierer (Bannerland)

**Datum:** 2026-11-28 · **Runde:** 1 · **Branch:** `runde1/lead` · **Unterlage:** `.claude/team/schulung/leadprogrammierer.md`
**Durchgearbeitet:** Module 1–6. Gelesen: CLAUDE.md, PROJEKT.md, docs/CODESTIL.md, TEAM.md, Kickoff-Protokoll,
der gesamte Code des Grundgerüsts e8f07a6 und die Verdrahtung 3ad8d89.

---

## Teil A — Wissensfragen

1. **Warum kein `Math.random` in `src/sim/`?** Weil gleiche Eingabe gleiches Ergebnis liefern muss: Tests in Node
   sind dann wiederholbar, Fehler lassen sich nachstellen, ein geladener Spielstand läuft genau so weiter, KI-Tests
   und später Mehrspieler-Gleichlauf funktionieren. `Math.random` hat einen versteckten Zustand, der weder
   gespeichert noch neu gesetzt werden kann. **Ersatz:** ein Zufallsgenerator mit Zustand im Spielstand,
   `zustand.zufall = erstelleZufall(startwert)` → `{ stand }` (reines JSON), Ziehen mit `zufallZahl(zustand.zufall)`.
   Für die Kartenerzeugung gibt es zustandsloses Rauschen, `rauschen2(x, y, startwert)` (`src/kern/zufall.js`).
2. **Warum steht die Karte nicht im Spielstand (E-003)?** Die Karte ist unveränderlich und entsteht bei jedem Start
   aus `data/` gleich neu (~0,1 s). So bleiben Spielstände klein, und die Kartendaten gibt es nur an einer Stelle.
   **Folge:** Der Spielstand verweist nur über IDs auf Regionen und Reiche. Ändert sich `data/regionen.js`
   (Reihenfolge, Anzahl), passen alte Spielstände nicht mehr. Deshalb trägt der Spielstand eine `version`, die
   Regions-IDs sind ab Runde 1 eingefroren (nur hinten anhängen), und die Karte muss bitgleich entstehen
   (Prüfsummen-Test).
3. **Wer darf den Spielstand ändern?** Nur die Simulation, auf zwei Wegen: `tick()`, das die Systeme je Spieltag in
   fester Reihenfolge aufruft, und ab M1 `befehl()`, das erst prüft und dann ausführt. Knöpfe und KI nutzen dieselben
   Befehle. Grafik, Oberfläche und Testhilfen ändern ihn nie direkt.
4. **Neues Mesh beim Moduswechsel?** Nicht abgenommen (Muss, CLAUDE.md Regel 7 und CODESTIL §7). Ein Kartenmodus
   färbt die vorhandene Textur oder Attribute neu (`needsUpdate`). Ein neues Mesh kostet Geometrie-Upload, unter
   Umständen Shader-Übersetzung, Ruckler und ohne `dispose()` ein Speicherleck. Vorschlag: Regions-ID-Textur und eine
   Farbtabelle je Region; der Moduswechsel füllt nur die Tabelle.
5. **Regionsfenster je Bild per `innerHTML`?** Die Elemente werden in jedem Bild ersetzt. Ein Klick, dessen
   `pointerdown` und `pointerup` in verschiedenen Bildern liegen, trifft ein Element, das es nicht mehr gibt, und geht
   verloren (Kronwege M2). Fokus und Hover-Zustand gehen ebenfalls verloren, dazu kommen Layout-Kosten in jedem Bild.
   Regel: Aufbauen + Aktualisieren (DOM einmal bauen, danach nur Texte und Klassen setzen).
6. **Verhaltensneutraler Umbau:** (1) Basislinie vorher messen: `npm test`, `npm run regeln`, Prüfsummen über Karte und
   Spielstand nach n Ticks (`pruefsumme(...)`), Laufzeit, bei Grafik `spiel.bildzeit(30)` und Draw-Calls. (2) Umbau
   in einem eigenen Commit, ohne jede Regeländerung (Kronwege M4a). (3) Dieselben Messungen danach: gleiche Prüfsummen,
   gleiche Testzahlen, Laufzeit nicht schlechter. Erst dann im nächsten Commit Regeln ändern.
7. **Befund oder nicht?** Ein Befund hat `Datei:Zeile`, ein konkretes Fehlerbild, eine Regel und eine Stufe.
   Beispiel: „`src/ui/hud.js:62` — `querySelectorAll` in jedem Bild legt neue NodeLists an (CODESTIL §7/§8), Kann.“
   **Kein Befund:** „Ich würde hier `forEach` statt `for…of` schreiben“ oder „der Name gefällt mir nicht“, also
   Geschmack ohne Regel und ohne Fehlerbild.
8. **Immer sichtbar (PROJEKT.md §11):** die Leiste oben (Reich, ab M1 Gold, Datum, Tempo), der Kartenfilter unten
   rechts und höchstens ein Fenster, das zur Auswahl gehört. **Nicht:** weitere Dauerfenster, Legenden (die ersetzt
   das Mauszeiger-Kästchen „Region · Filterwert“), Erklärtexte (die stehen im Tooltip), Zahlen ohne Entscheidung. Die
   Hilfe (H) ist nur eine Klappe auf Abruf.
9. **Karten-Schnittstelle um ein Feld erweitern:** Vorschlag mit Begründung ins Meeting (Frühwarnung/Protokoll). Ich
   zeichne ab: Passt es zu den Schichten? Bricht es Tests oder Spielstände? Wer liest das Feld? Danach trägt die
   Projektleitung es in PROJEKT.md §9 und ins Protokoll ein. Der Besitzer ergänzt Typedef/JSDoc (`erzeugen.js`), der
   Prüfer schreibt einen Test, und die lesenden Rollen werden informiert. Erst dann wird gebaut, und das Feld steht
   im Bericht.
10. **Zwei Lehren für M1 (Wirtschaft):** (a) **Gold nur über eine Buchungsfunktion** (Kronwege M4: Gold an der
    Buchung vorbei → Kassenbuch falsch). (b) **Eine Rechnung, eine Stelle, dazu gemeinsame Formatierung** (Kronwege
    M3: Unterhaltsformel dreimal im Code, Meldungen mit „12.5“), also Lese-Funktionen in `src/sim/abfragen.js` und
    `goldText` in `src/kern/format.js`. Dazu der Gleichlauf-Test, sobald das erste System Zufall nutzt (Schwarmfront).

---

## Teil B — Abnahme des Grundgerüsts e8f07a6 (Checkliste §9)

Werkzeuge zuerst: `npm test` 14 ok · 0 FEHLER (118 ms). `npm run regeln` gab es in e8f07a6 noch nicht (B1).
Nachgemessen mit Node-Skripten im Scratchpad. Status gegen main 3ad8d89/192cb69.

| # | Datei:Zeile (e8f07a6) | Fehlerbild | Stufe | Status |
|---|---|---|---|---|
| B1 | `package.json:11` | `npm run regeln` zeigt auf `tools/regelpruefer.mjs`, die Datei fehlt → MODULE_NOT_FOUND; CLAUDE.md Regel 6 (kein Merge ohne grünes `npm run regeln`) ist nicht erfüllbar | **Muss** | behoben in `runde1/lead` (Teil C) |
| B2 | `src/sim/karte/regionen.js:35/46` | Wachstum macht Diagonalschritte über Wasserecken (83 Ecken), 5 von 37 Regionen hängen nur diagonal zusammen; `findeNachbarn` zählt 4er-Nachbarn → Nachbarschaft und Fläche widersprechen sich, ab M2 liefen Heere über Meerengen | Soll | offen → Kartenbauer, Runde 1 (Entscheidung 2) |
| B3 | `tests/karte.mjs:43` | „Karte ist bei jedem Start gleich“ vergleicht nur `region`; ein nicht deterministisches `gelaende`, `hoehenwert` oder `nachbarn` bliebe grün (falsch grün) | Soll | offen → Prüfer (Entscheidung 7: Prüfsumme; Basislinie `cb06510e`) |
| B4 | `src/grafik/kartenansicht.js:66` | Meer wird an `region < 0` erkannt statt an `karte.land` → Land ohne Region würde als Meer gezeichnet | Soll | offen → Grafiker (PROJEKT.md §9 jetzt ausdrücklich) |
| B5 | `src/grafik/kartenansicht.js:94` + `src/main.js:90` | Jeder Wechsel der Region unter der Maus ruft `neuFaerben()` über alle 185 250 Zellen auf und lädt die ganze Textur (~740 KB) hoch → Ruckeln beim Überfahren von Grenzen | Soll | offen → Grafiker (Regions-ID-Textur + Farbtabelle + Uniforms) |
| B6 | `src/sim/karte/erzeugen.js:124–140` | `naechsteLandzelle` liefert still −1, wenn im Umkreis von 6 Zellen kein Land ist → Region ohne Fläche, ohne Meldung, welche Region schuld ist (die Tests sagen nur „jede Region hat Fläche“ = FEHLER) | Soll | offen → Kartenbauer (Entscheidung 2: Fehler mit Regionsname) |
| B7 | `src/main.js:43–56` | Auswahl per Strahl gegen die Ebene y = 0 → mit Relief liegt der Treffer neben dem sichtbaren Punkt (bei 56° Neigung ≈ 0,67 × Reliefhöhe daneben) | Soll | **behoben** in 3ad8d89 (`ansicht.zelleUnter/punktUnter`); Relief-Strahl liefert der Grafiker |
| B8 | `src/ui/hud.js:62–63`, `:72` | `querySelectorAll` in jedem Bild (zwei neue NodeLists je Bild); Fläche mit `toLocaleString('de-DE')` statt gemeinsamer Formatierung | Kann | offen → Oberfläche (jetzt `flaecheText` aus `src/kern/format.js`; das Feld Fläche entfällt ohnehin laut Frühwarnung) |

**Weitere Kann-Befunde (vom Regel-Prüfer auf main gefunden):**
- `src/sim/karte/erzeugen.js:64`: nackte 180 (Grad → Bogenmaß).
- `src/sim/karte/erzeugen.js:129`: nackter Suchradius 6.
- `data/zeit.js:1` und `tests/alle.mjs:1`: ohne ZWECK im Kopf.
- `src/eingabe.js:16` (Kommentar „null = Maus nicht über der Karte“ bei einem Wahrheitswert): **behoben** in 3ad8d89.

**Vorbildlich:**
- `regionen.js`: Gleichstand → kleinere ID, mit WARUM. Dadurch ist die Karte unabhängig von der Heap-Reihenfolge.
- `raster.js`: WARUM-Zeilen zu Scanline und halboffenem Intervall.
- Die Köpfe von `hud.js` und `eingabe.js` nennen die Regeln „Aufbauen + Aktualisieren“ und „nur einmal erstellen“.

---

## Teil C — Regel-Prüfer

`tools/regelpruefer.mjs` (Einstieg, 76 Zeilen) · `tools/regeln.mjs` (Zerleger + 12 Regeln, 266 Zeilen) ·
`tools/selbsttest.mjs` (29 Fälle, 66 Zeilen). Aufruf `npm run regeln`, Einzelfälle mit `node tools/regelpruefer.mjs --selbsttest`.

| Regel | Stufe | Geltung |
|---|---|---|
| kein BOM | FEHLER | alle .js .mjs .css .html .json |
| Dateikopf mit ZWECK | FEHLER / WARNUNG | `src/` / `data/`, `tests/`, `tools/` (ohne `data/geo/`) |
| Datei ≤ 400 / ≤ 300 Zeilen | FEHLER / WARNUNG | alle JS außer `data/geo/` |
| Funktion < 50 eigene Codezeilen | WARNUNG | ohne Kommentare und innere Funktionen |
| verbotene APIs (`document`, `window`, `globalThis`, `Math.random`, `Date`, `performance`, Timer, `requestAnimationFrame`, `localStorage`, `crypto`) | FEHLER | `src/sim/`, `src/kern/` |
| Importe: sim → nur sim/kern/data, kern → nur kern (also kein `three`) | FEHLER | `src/sim/`, `src/kern/` |
| kein Schreiben in `zustand` außerhalb `sim/`, in `karte` außerhalb `sim/karte/` | FEHLER | `src/` |
| nackte Zahlen (außer 0, 1, 2, 0,5, −1, benannte Konstante, Zeile mit Kommentar) | WARNUNG | nur `src/sim/` (`data/` und `kern/` nicht) |
| Geländekennzahl als Zahl | WARNUNG | `src/` |
| `console.log` | WARNUNG | `src/` außer `testhilfen.js` |

- **Kommentare und Texte überspringen:** Der Zerleger blendet Kommentare, Texte, Vorlagentexte (mit `${…}`-Ausdrücken
  als Code) und reguläre Ausdrücke aus, die Zeilennummern bleiben erhalten.
- **CRLF:** wird vor allem anderen zu LF.
- **Selbsttest:** läuft bei jedem Aufruf mit, 29/29 ok. 21 falsche Fälle schlagen an, 8 saubere nicht (Kommentar/Text/
  Regex, CRLF mit 300 Zeilen, Daten voller Zahlen, kern mit Hash-Konstanten, Lesen ≠ Schreiben, Fabrik mit kurzen
  Methoden, Vorlage mit Objekt).
- **Mutationsprobe:** Jede der 12 Regeln, einmal „stumm“ und einmal „immer an“ geschaltet, macht den Selbsttest rot
  (1–28 rote Fälle).
- **Funktionserkennung:** geprüft mit gesenkter Schwelle auf echten Dateien (Namen und Zeilen stimmen).
- **Lauf auf main (192cb69 + dieser Branch):** 34 Dateien in 0,11 s, `regeln: 10 ok · 2 WARNUNG · 0 FEHLER`, Exitcode 0.
  Die Warnungen betreffen `data/zeit.js:1` und `tests/alle.mjs:1` (ohne ZWECK) sowie `src/sim/karte/erzeugen.js:64`
  (180) und `:129` (6). Fremde Dateien sind nicht korrigiert, die Befunde gehen an die Besitzer.

---

## Teil D — Codestil übernommen

`docs/CODESTIL.md`: übernommen am 2026-11-28. Ergänzt wurden, jeweils mit Datum und Anlass:
- Feld **STAND** und weitere Kopffelder; Kopfpflicht auch für `data/`, `tests/`, `tools/`
- Zahlenregel präzisiert (0, 1, 2, 0,5, −1; benannte Konstante oder Kommentar)
- **Darstellungskonstanten** benannt oben in der Grafikdatei (Entscheidung 4)
- Funktionslänge = eigene Codezeilen
- Formatierung nur über `src/kern/format.js`
- **Reinheit von `src/kern/`** (importiert nur kern) und die Importregel für `sim/`
- Land/Meer aus `karte.land`
- Eine Höhenregel, `ziel`-Parameter statt neuer Objekte
- `querySelectorAll` nicht je Bild, Vorzeichen statt rot/grün, keine Gold/Gelb-Hervorhebung
- Checkliste: „Kann der Test rot werden?“
- **Merge-Reihenfolge** lead → kartenbauer → grafiker → oberflaeche → pruefer
- neuer §10 Regel-Prüfer (was er prüft, Selbsttest, Grenzen)

Lernbuch `.claude/team/lernbuecher/leadprogrammierer.md`: 10 verdichtete Regeln aus der Schulung und zwei Einträge.

---

## Ergebnis (Selbsteinschätzung)
A vollständig · B 8 Befunde (1 Muss, 6 Soll, 1 Kann), davon 1 behoben + 1 durch diesen Branch behoben · C läuft
auf main, Selbsttest grün, Mutationsprobe bestanden · D erledigt. → **bestanden, vorbehaltlich Abzeichnung.**

**Abzeichnung Projektleitung:** bestanden — A vollständig und begründet, B mit 8 echten Befunden (davon 1 Muss, selbst behoben), C läuft auf main (0 Fehler, Selbsttest 29/29, Mutationsprobe), D übernommen. Projektleitung, 2026-11-28.
