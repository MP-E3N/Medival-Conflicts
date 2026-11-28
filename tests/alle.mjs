/**
 * alle.mjs — startet alle Testdateien nacheinander (`npm test`).
 *
 * ZWECK: Ein Befehl für alle Tests ohne Browser; rot, sobald eine Testdatei einen FEHLER meldet.
 * REGEL: Neue Testdatei → hier eintragen. Jede Datei läuft in einem eigenen Prozess, damit sich
 *        Zähler und Fehler nicht vermischen.
 * DEBUG: einzelne Datei direkt starten, z. B. `node tests/grafik-hoehe.mjs`
 */
import { spawnSync } from 'node:child_process';

const DATEIEN = [
  'tests/kern.mjs', 'tests/karte.mjs', 'tests/karte-form.mjs', 'tests/karte-gelaende.mjs', 'tests/tasten.mjs',
  'tests/grafik-hoehe.mjs', 'tests/wirtschaft.mjs', 'tests/grafik-werteskala.mjs',
];

let rot = 0;
for (const datei of DATEIEN) {
  const r = spawnSync(process.execPath, [datei], { stdio: 'inherit' });
  if (r.status !== 0) rot++;
}
console.log(rot ? `\nROT: ${rot} Testdatei(en) mit Fehlern` : '\nALLES GRÜN');
process.exitCode = rot ? 1 : 0;
