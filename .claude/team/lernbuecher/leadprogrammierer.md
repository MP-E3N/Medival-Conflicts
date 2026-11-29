# Lernbuch Lead-Programmierer

## Regeln (verdichtet)
1. **Erst Werkzeuge, dann lesen:** `npm test` + `npm run regeln` im Worktree, dann Checkliste CODESTIL §9 der Reihe nach.
2. **Befund = Datei:Zeile + Fehlerbild + Regel + Muss/Soll/Kann.** Geschmack ohne Regel ist kein Befund. 0–5 Befunde,
   die wichtigsten zuerst; Vorbildliches loben (das wird Regel).
3. **Messen statt meinen:** Behauptungen über Karte/Leistung mit einem Node-Skript im Scratchpad belegen (Zahl nennen).
4. **sim/ und kern/ sind rein** (kein DOM, three, Zeit, Math.random) — Zufall nur über `erstelleZufall` im Spielstand,
   Karten-Rauschen über `rauschen2`. Spielstand ändern nur `tick()`/`befehl()`; Karte nach dem Erzeugen nie.
5. **Eine Rechnung, eine Stelle; eine Höhenregel; eine Formatierung** — vor neuen Hilfen in `src/kern/` suchen.
6. **Prüfer und Tests müssen rot werden können:** Selbsttest mit falschen und sauberen Fällen, Mutation (Regel stumm /
   immer an) muss den Selbsttest rot machen; Grenzwerte als Maximum über viele Punkte; `every([])` ist wahr.
7. **Umbau und Regeländerung nie mischen;** neutraler Umbau = gleiche Prüfsummen und Zahlen vorher/nachher.
8. **Code nur mit Write/Edit schreiben** (kein `node -e` mit Backticks, kein `Set-Content` → BOM). Git setzt unter
   Windows CRLF in die Arbeitskopie → Werkzeuge müssen CRLF vertragen.
9. **Schnittstellen** nur über das Meeting; ich zeichne ab (Schichten? Tests? Wer liest es?).
10. **Fremden Produktcode nicht ändern** — Befunde gehen an den Besitzer.
11. **Mutationsproben nur auf committetem Stand und mit `timeout`:** erst committen, dann verändern, dann
    `git checkout` — sonst löscht das Zurücksetzen die eigene Arbeit. Eine kaputte Ordnung kann Suchen endlos machen.
12. **Eine Prüfsumme schützt nur, was das Ergebnis ändert:** Wer eine Hilfe umbaut, prüft sie zusätzlich direkt
    (eigener Test), denn der Aufrufer kann Fehler der Hilfe verdecken.
13. **Teuer sind die Ziele, die es nicht gibt:** Eine Suche kostet am meisten, wenn sie scheitert (sie flutet
    alles). Billige Vorabprüfungen gehören vor die Suche, und die Messung braucht die Fehlfälle. Eine Kostenfunktion
    wirft bei unmöglichen Eingaben, statt eine Zahl zu raten.

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)

### 2026-11-28 · Runde 1 · Frühwarnung
- **Beobachtung:** Die Roh-Regionen springen diagonal über Wasser; 20 von 37 Regionen tragen angehängte Inseln.
- **Ursache:** Das Dijkstra-Wachstum nutzt 8 Nachbarn ohne Eckenregel, `findeNachbarn` aber 4 Nachbarn.
- **Änderung:** Diagonal-Regel in PROJEKT.md §9 (Entscheidung 2); Prüfer-Test „Festland zusammenhängend, Rest Inseln“.
- **Messung:** Node-Skript: 83 Wasserecken, 5 Regionen nur diagonal zusammenhängend.
- **Lehre:** Ein „zusammenhängend“-Test braucht dieselbe Nachbarschaft wie der Generator, sonst ist er falsch rot/grün.

### 2026-11-28 · Runde 1 · Kern und Regel-Prüfer
- **Beobachtung:** Eine einfache Suche nach „Math.random“ in `src/kern/` schlug zweimal an — beide Male im Kommentar.
- **Ursache:** Textsuche kennt keinen Unterschied zwischen Code, Kommentar, Text und regulärem Ausdruck.
- **Änderung:** Zerleger in `tools/regeln.mjs` (zwei Fassungen: ohne Kommentare / nur Code), Selbsttest mit 29 Fällen.
- **Messung:** 12 Regeln; jede Regel „stumm“ oder „immer an“ macht 1–28 Selbsttest-Fälle rot. Lauf auf main:
  34 Dateien, 0,11 s, 10 ok · 2 WARNUNG · 0 FEHLER.
- **Lehre:** Ein Prüfer ohne Mutationsprobe ist nur eine Behauptung. Erst den Selbsttest rot sehen, dann ihm trauen.

### 2026-11-28 · Pflege 1 nach M0
- **Beobachtung:** Der erste Höhentest war dreimal rot: Landmitten mit `===` (35 769 falsch), ein Strahl 112 m neben
  `hoeheBei`, der senkrechte Strahl 10 km „daneben“.
- **Ursache:** Keiner davon war ein Fehler im Code. Gleitkomma an Zellgrenzen (6,9·10⁻¹³ km); die Küste ist eine
  echte Stufe der sichtbaren Oberfläche (der Shader verwirft Relief unter der Küstenschwelle); der senkrechte Strahl
  halbiert über die ganze Höhe (≈ 33 m), und die Kamera schaut nie senkrecht.
- **Änderung:** Erst Diagnose-Skript (Küste/übersprungene Schnitte getrennt), dann der Test nach der echten Regel:
  Toleranz für Gleitkomma, Treffer zwischen den Höhen kurz davor/danach, kein früherer Schnitt (fein abgetastet).
  Mutationsprobe (Diagonale, Strahlschritt, Kettenenden) → jeweils rot.
- **Messung:** Vorher/nachher gleich: 103 → 129 ok (26 neue Prüfungen), Prüfsumme 65ff27c1, Ecken 6,9·10⁻¹³ km,
  Strahlen 5000/5000 ≤ 2,5 m, HUD-Texte per DOM-Attrappe: genau die eine gewollte Zeile anders. Regeln 0 Warnungen.
- **Lehre:** Ein roter neuer Test ist zuerst eine Frage an den Test. Nie die Grenze lockern, bevor die Ursache
  gemessen ist; und bei Texten hilft eine DOM-Attrappe in Node als Basislinie für „verhaltensneutral“.

### 2026-11-28 · Runde 3 · Frühwarnung M2 (Heere)
- **Beobachtung:** Ein Regionsgraph „Hauptort ↔ Hauptort“ hätte Seeland → Jütland über eine einzige Überfahrt erlaubt.
- **Ursache:** Das Ufer von Jütland am Großen Belt liegt auf Fünen, und Fünen gehört zu Jütland. Es ist nur über
  den Kleinen Belt (70 ↔ 70) erreichbar; 35 von 100 Regionen haben abgetrennte Teile.
- **Änderung:** Gemeldet (Ufer als eigene Knoten). Die Projektleitung wählte einen Zellen-A* (Ø 0,3 ms im eigenen
  Reich); mein Wegnetz ist die Reserve für M3.
- **Messung:** Zellen-Dijkstra Paris → Konstantinopel 22 ms, ganzes Land 37 ms, 192 Korridore 130–165 ms,
  Regionsgraph 0,02 ms.
- **Lehre:** Eine Architektur-Frage mit einem Messskript beantworten, bevor man sie empfiehlt. Die Falle steckte in
  den Daten, nicht im Entwurf.

### 2026-11-28 · Pflege 2 nach M1
- **Beobachtung:** (1) `git checkout` nach einer Mutationsprobe hat meine noch nicht committete `messGold`-Änderung
  gelöscht. (2) Die Mutation „Haufen ignoriert den Rang“ ließ die Karten-Prüfsumme 65ff27c1 unverändert. (3) Die
  Mutation „immer links absinken“ ließ `tests/karte.mjs` über 3 Minuten hängen.
- **Ursache:** (1) Ich habe vor dem Committen mutiert. (2) Das Regionswachstum entscheidet Gleichstände selbst
  (`id < region[nz]`, veraltete Einträge werden übersprungen), deshalb fällt die Pop-Reihenfolge bei gleichen
  Kosten nicht ins Ergebnis. (3) Eine falsche Ordnung lässt Dijkstra immer wieder dieselben Zellen bearbeiten.
- **Änderung:** Die Arbeit aus einer Sicherungskopie zurückgeholt. Danach immer zuerst committen und Proben mit
  `timeout` laufen lassen. Der Haufen hat eigene Tests in `tests/kern.mjs`: sortierte Folge, gemischt gegen eine
  Minimumsuche, Gleichstand, Fehlerfälle.
- **Messung:** Alle 4 Haufen-Mutationen machen `kern` rot (2–3 Prüfungen). Basislinie vorher = nachher:
  - Karte 65ff27c1 (erweitert 1a4b6584), Kartenbau 252–269 → 178–194 ms.
  - Farbtabellen 09904708 / 53b72bc2 / c87e2859, Zell-Textur 5f337439.
  - DOM „Holding“ sichtbar in 6 von 6 Lagen gleich.
  - Regel-Prüfer 14 → 15 Regeln, Selbsttest 39 → 51; jede neue Regel stumm oder zu eng macht ihn rot.
  - Tests 227 → 233, Laufzeit 2,5 s.
- **Lehre:** Eine Prüfsumme über das Ergebnis schützt die Hilfe darunter nur so weit, wie der Aufrufer sie
  ausnutzt. A* der Spielmechanik wird von der Gleichstandsregel abhängen, die Karte nicht. Deshalb braucht jede
  Hilfe in `src/kern/` einen eigenen Test.

### 2026-11-28 · Runde 4 · Frühwarnung M2b (freie Bewegung, Wegpunkte)
- **Beobachtung:** (1) `schrittKosten(c, c)` liefert 11.132 m statt eines Fehlers. (2) Die Vorschau zu einer
  eigenen Zelle kostet im Median 0,07 ms, zu einer fremden Zelle aber 18 ms und zu einer Meerzelle bis 9,3 ms.
- **Ursache:** (1) `sx = sy = 0` fällt in den Zweig „gerader Schritt“ (`dz`). Wer Etappen ohne `slice(1)`
  aneinanderhängt, zahlt je Naht still einen halben Tag. (2) Eine scheiternde Suche flutet alles Erreichbare,
  und das Meer ist immer passierbar.
- **Änderung:** Gemeldet: Bei `von === nach` muss die Funktion werfen (Spielmechanik); Test „keine zwei gleichen
  Zellen hintereinander“ (Prüfer). MEER, FREMD und WEGPUNKTE werden vor `sucheWeg` geprüft. Drossel in
  `heerauswahl.js` (je Zellwechsel, ≤ 1 Suche je Bild, ≤ alle 50 ms).
- **Messung:** 4.640 Suchen über alle 33 Reiche: Median 0,07 ms, p95 0,67 ms, Max 6,7 ms (Almohaden). 9 Etappen:
  331 Zellen, 2 KB JSON. Alle 100 Hauptort-Zellen sind eindeutig, liegen auf Land und in der eigenen Region.
- **Lehre:** Bei Suchen die Fehlfälle mitmessen, nicht nur die Treffer. Und eine Kostenfunktion, die bei einer
  unmöglichen Eingabe eine plausible Zahl liefert, ist gefährlicher als eine, die wirft.

### 2026-11-28 · Pflege 3 nach M2 · Abdeckung je Befehlsart
- **Beobachtung:** Der Abdeckungstest je Code war grün, obwohl MARSCHIEREN keinen eigenen FREMD-Fall hatte
  (Mutationsprobe: beide FREMD-Fälle des Marschs gestrichen → je Code weiter grün).
- **Ursache:** FREMD aus BAUEN und AUSBILDEN zählte für jede Art mit. Die Paare „Art × Code“ standen nirgends.
- **Änderung:** `tests/abdeckung.mjs` leitet die Paare aus den Quellen ab: Verteiler `befehlPruefen`, Zweige
  `b.art === 'X') return f(`, Codes von f transitiv. Ein Code ohne Art macht den Test rot. `verboten()` sammelt
  „ART:CODE“. Dazu ein eigener Selbsttest mit erfundenen Quellen. Zwischenzeilen in der Ausgabe;
  Kaserne-Text „Ausbildung“.
- **Messung:** 28 Paare (BAUEN 10, REICH_WAEHLEN 4, AUSBILDEN 7, MARSCHIEREN 7), alle belegt. Tests 328 → 335,
  2,7 s; Regeln 15 ok, 0 Warnungen. Mutationen:
  - FREMD-Fälle des Marschs weg → nur der Test je Art rot.
  - Transitivität aus → 4 rot.
  - Klammern ohne Text-Leeren → 2 rot, nur im Selbsttest.
  - Paar ohne Art → 1 rot.
  - Verteiler-Zweige nicht gelesen → 5 rot.
- **Lehre:** „Klammern ohne Text-Leeren“ sah nur der Selbsttest, denn die echten Quellen haben keine Klammer im
  Text. Regel 12 gilt auch für Testhilfen: Eine Ableitung über echte Quellen beweist nur, was diese Quellen
  zufällig enthalten.

### 2026-11-28 · Runde 4 · Abnahmen (Grafiker, Spielmechanik, Projektleitung, Oberfläche, Prüfer)
(eingetragen von der Projektleitung nach dem Vorschlag in der letzten Abnahme)
- **Beobachtung:** Eine eigene Mutationsprobe überschrieb eine `const` → der Test stürzte ab statt zu urteilen.
- **Änderung:** Probe mit gültigem Code wiederholt (Übergang nach Index statt ID → 3 rot).
- **Lehre:** Eine Mutation muss gültiger Code sein; wirft sie, ist „rot“ ein Absturz und keine Aussage über den Test.
- **Lehre:** Bei Formatwechseln je Abnahme per grep über ALLE offenen Branches zusammen nach dem alten Feld suchen
  (hier `ziel`): die Abstürze lagen in Dateien, die erst ein späterer Branch umstellte.

### 2026-11-29 · Runde 6 (M3 Krieg)
- **Beobachtung:** Die Sim lockerte „nur eigenes Land“, aber die Grafik hatte dieselbe Regel als Kopie
  (`glaettung.js`, `reichDesPfads`); die UI baute „betrifft den Spieler“ und „schutzBis > tag“ nach.
- **Änderung:** Drei Regeln (`feldBesitzer`, `zufallNurTick`, `keinKreis`) vor der Bauphase gemergt; in jeder Abnahme
  per grep über alle offenen Branches nach der alten Regel gesucht; ÜBERGANG-Stellen mit Abnahme-Bedingung „grep leer“.
- **Messung:** 6 Branches abgenommen, 0 Muss; Selbsttest 51 → 80 Fälle; 0 Importkreise bei 4 neuen Sim-Dateien.
- **Lehre:** Eine Regel, die die Sim lockert, steckt oft als Kopie in einer anderen Schicht — in der Frühwarnung danach
  suchen. Zustand, den die UI liest, im Test einfrieren (Object.freeze) — so scheitert ein Schreibzugriff laut, den der
  Regel-Prüfer nicht sieht.
