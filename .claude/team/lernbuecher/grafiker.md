# Lernbuch Grafiker

## Regeln (verdichtet)
- Shader: pow() nur mit max(basis, 0.0); MSAA extrapoliert UV > 1 → NaN (Probefahrt R3).
- Lichtanzahl beim Start festlegen, nur die Stärke ändern — sonst übersetzt Three alle Shader neu (Ruckler) (Probefahrt R2).
- Raycast nur gegen wenige große Meshes, nie gegen zehntausende Instanzen (Probefahrt R3).
- Bodenschichten brauchen eine gemeinsame Höhenregel, sonst liegt etwas unter der Oberfläche (Probefahrt R1: unsichtbare Spuren) → alles, was auf der Karte steht, über hoeheBei().
- Verdecktes App-Fenster: requestAnimationFrame ~1/s, Screenshots hängen ein Bild nach → spiel.takt()/spiel.zeige() und zweimal aufnehmen.

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)
