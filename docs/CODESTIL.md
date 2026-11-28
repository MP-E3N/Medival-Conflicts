# Codestil und Abnahme-Checkliste

**Besitzer: Lead-Programmierer.** Entwurf der Projektleitung (2026-11-28); der Lead-Programmierer prüft und
übernimmt ihn als Abschlussaufgabe seiner Schulung. Ändern nur durch den Lead-Programmierer, neue Regeln mit
Datum und Anlass.

## 1. Grundsatz
Der Nutzer will den Code **selbst lesen und debuggen** können. Lesbarkeit geht vor Kürze, und Einheitlichkeit
geht vor persönlichem Geschmack.

## 2. Dateikopf (Pflicht)
```js
/**
 * wirtschaft.js — Monatliche Einnahmen und Ausgaben je Reich.
 *
 * ZWECK:    Bucht am Monatsende Gold aus Holdings und zieht Unterhalt ab.
 * LIEST:    zustand.holdings, data/gebaeude.js
 * SCHREIBT: zustand.reiche[].gold, zustand.reiche[].bilanz
 * REGEL:    PROJEKT.md §… „Wirtschaft“
 * DEBUG:    spiel.zustand.reiche[spiel.zustand.spieler].bilanz
 */
```
Felder nach Bedarf: ZWECK immer; LIEST/SCHREIBT für `sim/`; LIEFERT für Module mit Fabrikfunktion; REGEL verweist
auf PROJEKT.md oder eine Entscheidung; DEBUG nennt den schnellsten Weg zum Nachsehen.

## 3. Benennung
- Deutsche Bezeichner, einheitlich pro Datei: `erstelleX` für Fabriken, `berechneX` für reine Rechnungen,
  `istX`/`hatX` für Wahrheitswerte. Umlaute nicht in Bezeichnern (`gelaende`, `hoehe`).
- Kennzahlen nie als nackte Zahl vergleichen: `gelaende === G.GEBIRGE`, nicht `=== 4`.
- Einheiten im Namen oder Kommentar: `abstandKm`, `// Gold pro Monat`.

## 4. Kommentare
- Deutsch. Erklären **Warum** und die Spielregel, nicht das Offensichtliche.
- Jede exportierte Funktion: JSDoc mit Zweck, `@param`, `@returns`; bei Überraschendem eine Zeile `WARUM`.
- Längere Dateien in Abschnitte teilen: `// ── Abschnitt ─────`.

## 5. Größe und Aufbau
- Datei: Ziel < 300 Zeilen, **harte Grenze 400**. Funktion: Ziel < 50 Zeilen.
- **Eine Rechnung, eine Stelle:** Was Simulation und Oberfläche beide brauchen, kommt als Lese-Funktion nach
  `src/sim/abfragen.js` (ab M1). Zahlen in Texten formatiert eine gemeinsame Funktion.
- **Erst suchen, dann schreiben:** vor neuen Hilfen `src/kern/` und das betroffene Modul durchsuchen.
- Keine toten Codepfade, keine auskommentierten Blöcke, keine `console.log` im fertigen Code (außer Testhilfen).

## 6. Schichten (CLAUDE.md, harte Regeln 1–3)
- `src/sim/`: keine DOM-, `three`-, Zeit- oder Zufalls-APIs; keine Imports aus `grafik/`, `ui/`, `main.js`.
- `src/grafik/` und `src/ui/` schreiben nie in Karte oder Spielstand.
- Spielwerte stehen in `data/`.

## 7. Three.js
- Viele gleiche Dinge → `InstancedMesh`. Färben über Textur/Attribut, nicht durch neue Meshes.
- Keine `new THREE.Vector3()` usw. pro Bild in Schleifen — Vorlagen außerhalb anlegen und wiederverwenden.
- Was ersetzt wird, wird `dispose()`t (Geometrie, Material, Textur).
- Lichtanzahl beim Start festlegen und nur die Stärke ändern (sonst werden alle Shader neu übersetzt → Ruckler).
- Shader: `pow()` nur mit `max(basis, 0.0)`; Gewichte vor dem Normieren klemmen (Probefahrt R3).

## 8. Oberfläche
- **Aufbauen + Aktualisieren:** DOM einmal bauen, danach nur Texte/Klassen setzen (sonst gehen Klicks verloren).
- Objekte mit Fenster-Listenern nur einmal erstellen.
- Bedeutungsfarben (rot = schlecht, grün = gut) nicht mit Reichsfarben verwechseln (Kronwege M6).

## 9. Abnahme-Checkliste (vor jedem Merge, Lead-Programmierer)
1. `npm test` und `npm run regeln` grün?
2. Schichten eingehalten (sim rein, grafik/ui nur lesend)?
3. Schnittstellen aus PROJEKT.md unverändert oder im Protokoll abgesprochen?
4. Dateikopf, WARUM-Zeilen, deutsche Kommentare vorhanden?
5. Größen eingehalten? Doppelte Rechnung oder doppelte Hilfsfunktion?
6. Spielwerte in `data/`? Kennzahlen mit Namen?
7. Leistung: Objekte pro Bild? Draw-Calls? `dispose`?
8. Neues Verhalten hat einen Test?
9. Besitzregeln: nur eigene Dateien geändert?

**Befunde** immer mit `Datei:Zeile`, Fehlerbild (was passiert falsch) und Stufe **Muss / Soll / Kann**.
„Muss“ blockiert den Merge. Reine Geschmacksfragen ohne Regel hier sind kein Befund.
