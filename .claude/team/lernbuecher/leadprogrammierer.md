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
