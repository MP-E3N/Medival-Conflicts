# Codestil und Abnahme-Checkliste

**Besitzer: Lead-Programmierer.** Entwurf der Projektleitung (2026-11-28).
**Übernommen vom Lead-Programmierer am 2026-11-28** (Schulung Teil D). Ändern nur durch den Lead-Programmierer;
neue Regeln bekommen Datum und Anlass. Was sich prüfen lässt, prüft `npm run regeln` (§10).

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
- **STAND** (2026-11-28, Anlass: Rohfassungen im Grundgerüst): kennzeichnet Vorläufiges, z. B. „ROHFASSUNG der
  Projektleitung — Relief macht der Grafiker“. Wer die Datei fertig baut, streicht die Zeile.
- Weitere Felder sind erlaubt, wenn sie dem Leser helfen (z. B. **SKALA** in `src/kern/zufall.js`).
- Der Kopf gilt für **jede** Datei, auch in `data/`, `tests/` und `tools/` (Prüfer: dort Warnung, in `src/` Fehler).
  Ausgenommen sind erzeugte Geodaten in `data/geo/`.

## 3. Benennung
- Deutsche Bezeichner, einheitlich pro Datei: `erstelleX` für Fabriken, `berechneX` für reine Rechnungen,
  `istX`/`hatX` für Wahrheitswerte. Umlaute nicht in Bezeichnern (`gelaende`, `hoehe`).
- Kennzahlen nie als nackte Zahl vergleichen: `gelaende === G.GEBIRGE`, nicht `=== 4`.
- Einheiten im Namen oder Kommentar: `abstandKm`, `// Gold pro Monat`.
- **Zahlen im Code** (CLAUDE.md Regel 4, präzisiert 2026-11-28, Anlass: Regel-Prüfer): In `src/sim/` stehen außer
  0, 1, 2, 0,5 und −1 (Nullpunkt, Einheit, Hälfte, Zellmitte) keine nackten Zahlen. Erlaubt sind eine benannte
  Konstante (`const SUCHRADIUS_ZELLEN = 6;`) oder ein Kommentar in derselben Zeile (Geometrie, z. B. Grad → Bogenmaß).
  Spielwerte gehören nach `data/`.
- **Darstellungskonstanten** (2026-11-28, Entscheidung 4 Runde 1): Überhöhung, Linienbreiten, Farbstufen usw. dürfen
  benannt oben in der Grafik- oder Oberflächendatei stehen. `data/` ist für Spielwerte.

## 4. Kommentare
- Deutsch. Erklären **Warum** und die Spielregel, nicht das Offensichtliche.
- Jede exportierte Funktion: JSDoc mit Zweck, `@param`, `@returns`; bei Überraschendem eine Zeile `WARUM`.
- Längere Dateien in Abschnitte teilen: `// ── Abschnitt ─────`.

## 5. Größe und Aufbau
- Datei: Ziel < 300 Zeilen, **harte Grenze 400**. Funktion: Ziel < 50 Zeilen. Gezählt werden bei Funktionen die
  **eigenen Codezeilen**, also ohne Kommentar- und Leerzeilen und ohne innere Funktionen. Eine Fabrik `erstelleX`
  mit kurzen Methoden ist deshalb nicht zu lang (2026-11-28, Anlass: Regel-Prüfer).
- **Eine Rechnung, eine Stelle:** Was Simulation und Oberfläche beide brauchen, kommt als Lese-Funktion nach
  `src/sim/abfragen.js` (ab M1). Zahlen in Texten formatiert `src/kern/format.js` (`zahlText`, `flaecheText`,
  `prozentText`, `goldText` für Beträge, `saldoText` für „+35“ / „−12“ / „±0“, `tageText` für „1 Tag“ / „3 Tage“),
  nie `toLocaleString` oder Selbstgebautes in der Oberfläche.
- **Gold bucht nur `src/sim/kasse.js`** (2026-11-28, Runde 2 Entscheidung 7, Lehre Kronwege M4: Gold an der Buchung
  vorbei → Kassenbuch falsch). Alle anderen lesen `.gold` nur; Startwerte stehen als Literal (`{ gold: … }`).
- **Ein Feld, eine Datei** (2026-11-29, Runde 6 Entscheidungen 5, 8, 9, 12, Anlass: Frühwarnung M3): Ab M3 ändert
  sich der Besitz, und jede Änderung hat Folgen, die nur an einer Stelle sicher alle passieren. Es schreiben nur:
  `besitz` → `src/sim/besitz.js` (`wechsleBesitz`) · `meldungen` und `naechsteMeldungNr` → `src/sim/meldungen.js`
  (`melde`) · `kriege` und `waffenruhe` → `src/sim/krieg.js` · `zufall` (das Feld selbst) → `src/sim/zustand.js`
  (`neuerZustand`). Wer ein solches Feld ändern will, ruft eine Funktion der Besitzer-Datei auf.
- **Zufall ziehen nur Tick-Systeme** (2026-11-29, Runde 6 Entscheidung 8): Abfragen (`abfragen*.js`) und Befehle
  (`befehle*.js`, auch `befehlPruefen`) ziehen nie, `ui/` und `grafik/` nie aus `zustand.zufall`. WARUM: Ein
  Mausüber ruft Vorschau und Prüfung auf; zöge sie, änderte das den Ausgang der nächsten Schlacht. Eine Hilfe, die
  zieht, rufen Abfragen deshalb auch nicht indirekt auf (das sieht der Prüfer nicht).
- **Keine Importkreise** (2026-11-29, Runde 6 Entscheidung 12): Importe zeigen nur nach unten. Ordnung in `src/sim/`:
  `meldungen.js`, `kalender.js`, `krieg.js` → `wegkosten.js` → `wege.js` → `erreichbar.js` → `heere.js` →
  `marsch.js` / `heimkehr.js` → `schlacht.js` → `belagerung.js` → `besitz.js` → `tick.js`; die Befehle importieren
  nie `besitz`, `belagerung` oder `schlacht` (Runde 7, Entscheidung 6: Aufteilung von `wege.js` und `heere.js`).
  `heere.js` (Bausteine, Sold, `desertiere`) importiert keine andere Sim-Datei; Abfragen dürfen reine Regeln aus
  tieferen Dateien lesen (`abfragen-heere.js` → `aufRueckzug` aus `schlacht.js`).
- **Erst suchen, dann schreiben:** vor neuen Hilfen `src/kern/` (Liste in PROJEKT.md §9 „Kern“) und das betroffene
  Modul durchsuchen. Fehlt eine Hilfe, die zwei Rollen brauchen → Wunsch an den Lead-Programmierer.
- Keine toten Codepfade, keine auskommentierten Blöcke, keine `console.log` im fertigen Code (außer Testhilfen).

## 6. Schichten (CLAUDE.md, harte Regeln 1–3)
- `src/sim/`: keine DOM-, `three`-, Zeit- oder Zufalls-APIs; importiert nur aus `src/sim/`, `src/kern/` und `data/`.
  `src/sim/karte/` noch enger: nur aus sich selbst, `src/kern/` und den Kartendaten (§10, 2026-11-28).
- **`src/kern/` ist rein wie `src/sim/`**, weil `sim/` ihn importiert. Er importiert nur aus `src/kern/` (unterste
  Schicht, kennt weder Spielregeln noch `data/`) (2026-11-28, Anlass: Kern-Hilfen Runde 1).
- `src/grafik/` und `src/ui/` schreiben nie in Karte oder Spielstand. Den Spielstand ändern nur `tick()` und ab M1
  `befehl()` in `src/sim/`; die Karte ändert nach `erstelleKarte()` niemand mehr.
- Land/Meer immer aus `karte.land`, nie aus `region < 0` (PROJEKT.md §9).
- Spielwerte stehen in `data/`.

## 7. Three.js
- Viele gleiche Dinge → `InstancedMesh`. Färben über Textur/Attribut, nicht durch neue Meshes.
- Keine `new THREE.Vector3()` usw. pro Bild in Schleifen — Vorlagen außerhalb anlegen und wiederverwenden.
  Abfragen wie `punktUnter(strahl, ziel)` schreiben ins übergebene `ziel` (2026-11-28, Frühwarnung Runde 1).
- **Eine Höhenregel** (2026-11-28, Anlass: Probefahrt R1): Alles auf der Karte (Holdings, Schilder, Grenzen, Kamera,
  später Heere) holt seine Höhe aus `ansicht.hoeheBei(x, z)`, und die liefert genau die sichtbare Oberfläche des Meshes.
- Was ersetzt wird, wird `dispose()`t (Geometrie, Material, Textur).
- Lichtanzahl beim Start festlegen und nur die Stärke ändern (sonst werden alle Shader neu übersetzt → Ruckler).
- Shader: `pow()` nur mit `max(basis, 0.0)`; Gewichte vor dem Normieren klemmen (Probefahrt R3).

## 8. Oberfläche
- **Aufbauen + Aktualisieren:** DOM einmal bauen, danach nur Texte/Klassen setzen (sonst gehen Klicks verloren).
  Elementlisten (`querySelectorAll`) einmal beim Aufbau holen, nicht in jedem Bild.
- Objekte mit Fenster-Listenern nur einmal erstellen.
- Bedeutungsfarben (rot = schlecht, grün = gut) nicht mit Reichsfarben verwechseln (Kronwege M6). Einnahmen und
  Ausgaben mit Vorzeichen +/−, Hervorhebungen nicht in Gold/Gelb (PROJEKT.md §11, 2026-11-28).

## 9. Abnahme-Checkliste (vor jedem Merge, Lead-Programmierer)
1. `npm test` und `npm run regeln` grün? (Regel-Prüfer- und Laufzeit-Warnungen lesen: sie blockieren nicht, sind aber
   oft Befunde.)
2. Schichten eingehalten (sim und kern rein, grafik/ui nur lesend)?
3. Schnittstellen aus PROJEKT.md unverändert oder im Protokoll abgesprochen?
4. Dateikopf, WARUM-Zeilen, deutsche Kommentare vorhanden?
5. Größen eingehalten? Doppelte Rechnung oder doppelte Hilfsfunktion (gibt es sie schon in `src/kern/`)?
6. Spielwerte in `data/`? Kennzahlen mit Namen?
7. Leistung: Objekte pro Bild? Draw-Calls? `dispose`?
8. Neues Verhalten hat einen Test? Kann der Test rot werden (`every([])` ist wahr → erst die Anzahl prüfen)?
9. Besitzregeln: nur eigene Dateien geändert?
10. `bekannt()` (`tests/hilfen.mjs`, 2026-11-29, Runde 7 Entscheidung 10, Anlass: Runde 6 Abnahmen): nur für einen
    **gemessenen Befund in fremdem Produktcode**, der in dieser Runde nicht behoben wird. Der Name nennt „BEFUND“,
    `Datei:Zeile` und den Besitzer; die Bedingung ist die echte Prüfung, die später `pruefe()` wird. Nie für eigene
    neue Tests, wackelnde Zeitgrenzen oder um einen roten Test grün zu machen. Steht „BEHOBEN?“ in der Ausgabe, macht
    der Branch, der den Fehler behebt, daraus im selben Commit ein `pruefe()`. Jedes `bekannt()` steht im HANDOFF als
    offener Punkt; die Abnahme zählt sie (Zeile „… bekannt (übersprungen)“) und fragt bei jedem neuen nach.

**Befunde** immer mit `Datei:Zeile`, Fehlerbild (was passiert falsch) und Stufe **Muss / Soll / Kann**.
„Muss“ blockiert den Merge. Reine Geschmacksfragen ohne Regel hier sind kein Befund. Höchstens 3 Minuten je Branch.

**Merge-Reihenfolge einer Runde** (2026-11-28, Entscheidung 3 Runde 1): `lead` (kern, tools) → `kartenbauer` →
`grafiker` → `oberflaeche` → `pruefer`. Jeder Experte merged zuerst `main` in seinen Branch; wer auf fremde Arbeit
wartet (z. B. Grafiker auf das Relief), merged `main` erneut, sobald sie dort ist.

## 10. Regel-Prüfer (`npm run regeln`, `tools/regelpruefer.mjs`)
- Prüft: kein BOM · Dateikopf mit ZWECK · Dateigröße (Warnung > 300, Fehler > 400) · Funktionslänge (Warnung) ·
  `sim/` und `kern/` ohne verbotene APIs und mit erlaubten Importen · kein Schreiben in Spielstand/Karte außerhalb
  von `sim/` · nackte Zahlen in `sim/` (Warnung; `data/` und `kern/` ausgenommen) · Geländekennzahlen · `console.log`.
- Liest nur Code: Kommentare, Texte und reguläre Ausdrücke werden vorher ausgeblendet; CRLF wird vertragen.
- Läuft bei jedem Aufruf mit **Selbsttest** (absichtlich falsche Beispiele müssen anschlagen, saubere nicht);
  `node tools/regelpruefer.mjs --selbsttest` zeigt jeden Fall. Rot im Selbsttest = Ergebnis unbrauchbar.
- **Je Bild** (Warnung, 2026-11-28, Anlass: in den Abnahmen von Oberfläche und Grafiker jedes Mal von Hand gesucht):
  In Funktionen, die jedes Bild laufen — `bild`, `zeichnen`, `vorBild`, `aktualisiere`, `update`,
  `anzeigeAktualisieren` — kein `new X(…)` (außer `throw new Error`), kein `querySelector(All)`, kein `innerHTML =`,
  kein `createElement`. Wer eine neue Bild-Funktion anlegt, gibt ihr einen dieser Namen oder trägt ihn in
  `tools/regeln.mjs` (`BILD_FUNKTIONEN`) ein. Das gilt auch für Helfer, die eine Bild-Funktion jedes Bild aufruft
  (2026-11-28, Abnahme Grafiker Runde 3: `lagenSchreiben`, `punktAufWeg`).
- **Gold nur in der Kasse** (Fehler, 2026-11-28, Runde 2 Entscheidung 7): `.gold =`, `+=`, `-=` usw., `++`/`--` und
  `['gold'] =` sind in `src/` nur in `src/sim/kasse.js` erlaubt.
- **Importgrenze der Karte** (Fehler, Regel `karteImport`, 2026-11-28, Entscheidung 6b Runde 3): `src/sim/karte/`
  importiert nur `src/sim/karte/`, `src/kern/` und die Kartendaten (`data/karte.js`, `data/geo/`, `data/regionen.js`,
  `data/reiche.js`, `data/gelaende.js`, `data/gebirge.js`, `data/landschaft.js`). WARUM: Die Karte ist die unterste
  Schicht; hinge sie an Spielwerten oder Spielregeln, änderte jede Balance-Änderung die Karten-Prüfsumme.
- **Kurzname `z` in `src/ui/`** (Fehler, Regel `nurLesen`, 2026-11-28, Anlass: Frühwarnung Runde 3 — das HUD nennt
  den Spielstand `z`): Schreiben über `z.…`, `z[…]`, verändernde Listen-Methoden oder `Object.assign(z, …)` ist in
  `src/ui/` verboten. In `src/grafik/` gilt das nicht, weil `z` dort auch ein eigenes Datenfeld ist (`faerbung.js`).
- **Ordnungsregeln** (Fehler, 2026-11-29, Runde 6, Datei `tools/regeln-ordnung.mjs`, Helfer in `tools/fundstelle.mjs`):
  - `feldBesitzer` (in `src/sim/`): Schreiben in `besitz`, `meldungen`, `naechsteMeldungNr`, `kriege`, `waffenruhe`,
    `zufall` (Zuweisung, `+=`, `++`/`--` davor und dahinter, `['feld'] =`, `push`/`splice`/`fill`/… und Glieder dahinter
    wie `kriege[0].seitTag =`) nur in der Besitzer-Datei aus §5. In `ui/`/`grafik/` gilt ohnehin `nurLesen`; dort ist
    z. B. `lage.besitz` ein eigenes Feld der Grafik. Gold bleibt in der älteren Regel `goldNurKasse`.
  - `zufallNurTick`: `zufallX(…)` (jede Zieh-Hilfe aus `kern/zufall.js`) nie in `src/sim/abfragen*.js` und
    `src/sim/befehle*.js`; `erstelleZufall` in `src/sim/` nur in `zustand.js`; außerhalb von `sim/` und `kern/` kein
    Zug aus einem `….zufall` (ein eigener Zufall der Grafik ist erlaubt).
  - `keinKreis` (über alle Dateien in `src/` und `data/`): Ein Befund je Importkreis, an der Importzeile der ersten
    Datei, mit dem Kreis als Text („sim/krieg.js → sim/wege.js → sim/krieg.js“). Ein Kreis im Kommentar zählt nicht.
  - Die Regeln greifen, sobald die Spielmechanik die Dateien baut. Fehlt eine Besitzer-Datei noch, schlägt nichts an.
  - Grenzen: Schreiben über eine Zwischenvariable oder Destrukturierung (`const k = zustand.kriege; k.push(…)`,
    `const { besitz } = zustand`), `Object.assign`, `delete` und Ziehen über eine Hilfe, die selbst zieht, sieht er
    nicht. Das bleibt Handarbeit in der Abnahme.
- Grenzen: Schreibzugriffe erkennt er nur über die Namen `zustand` und `karte` (in `src/ui/` auch `z`), nicht über
  andere Kurznamen oder Zwischenvariablen (`const h = zustand.holdings[i]; h.bau = …`); das bleibt Handarbeit in der
  Abnahme. Objekt- und Listen-Literale (`{ … }`, `[ … ]`, `.map()`) je Bild findet er nicht.
  Gold über `Object.assign(reich, { gold })` oder Destrukturierung findet er ebenfalls nicht.
- Jede Regel, die zweimal von Hand gefunden wird, wandert in den Prüfer, immer mit einem falschen und einem sauberen
  Fall im Selbsttest.
- **Laufzeit der Tests** (2026-11-28, Entscheidung 6 Runde 3, Anlass: Pflege-Liste nach M1): `npm test` misst jede
  Testdatei (`tests/alle.mjs`, Grenzen in `tools/laufzeit.mjs`). **WARNUNG** über 1 s je Datei, **FEHLER** (macht
  `npm test` rot) über 10 s für alle zusammen; genau an der Grenze ist erlaubt. WARUM: Schnelle Tests laufen vor
  jedem Merge wirklich. Stand bei Einführung: 2,5–3,2 s gesamt, langsamste Datei `karte.mjs` 0,64–0,83 s.
  Abhilfe bei einer Warnung: die Karte nur einmal je Datei bauen, Langläufe kürzen oder auf zwei Dateien teilen.
  - **Parallel und Wanduhr** (2026-11-29, Runde 7 Entscheidung 9, Anlass: seriell 7,7–10,1 s, knapp an der Grenze):
    Die Dateien laufen in einem Pool von min(4, Kerne − 1) Prozessen, Ausgabe je Datei gepuffert in Listenreihenfolge.
    Die 10-s-Grenze gilt für die **Wanduhr des ganzen Laufs**, nicht mehr für die Summe der Dateien. Ziel < 6 s.
    1-s-Warnungen gelten nur für Dateien, die allein laufen; aus dem Pool kommt nur ein Hinweis (genau:
    `npm test -- --seriell`).
  - **ZEITKRITISCH**: Eine Datei, die eine Zeit in ms prüft und seriell über einem Drittel ihrer Grenze liegt, steht in
    `ZEITKRITISCH` (`tests/alle.mjs`) und läuft nach dem Pool allein. Wird sie rot, läuft sie einmal neu; erst dann grün
    → WARNUNG „Zeitgrenze wackelt“ (Befund an den Besitzer, kein Merge-Stopp). Rot auch im zweiten Versuch → FEHLER.
    WARUM nicht alle ms-Dateien: Die übrigen haben ≥ 5-fachen Abstand; alle sieben allein kosteten 4 s Wanduhr.
  - `DATEIEN` steht eine Datei je Zeile, alphabetisch; `alle.mjs` prüft selbst, dass jede Datei mit `bericht('…')`
    darin steht und `ZEITKRITISCH` eine Teilmenge ist.
