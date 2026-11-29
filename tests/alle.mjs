/**
 * alle.mjs — startet alle Testdateien nacheinander (`npm test`).
 *
 * ZWECK: Ein Befehl für alle Tests ohne Browser; rot, sobald eine Testdatei einen FEHLER meldet oder alle Tests
 *        zusammen länger als 10 s brauchen (eine Datei über 1 s ist nur eine WARNUNG, tools/laufzeit.mjs).
 * REGEL: Neue Testdatei → hier eintragen. Jede Datei läuft in einem eigenen Prozess, damit sich
 *        Zähler und Fehler nicht vermischen.
 * DEBUG: einzelne Datei direkt starten, z. B. `node tests/grafik-hoehe.mjs`
 */
import { spawnSync } from 'node:child_process';
import { laufzeitBefunde, sekundenText } from '../tools/laufzeit.mjs';

const DATEIEN = [
  'tests/kern.mjs', 'tests/karte.mjs', 'tests/karte-form.mjs', 'tests/karte-gelaende.mjs', 'tests/tasten.mjs',
  'tests/grafik-hoehe.mjs', 'tests/wirtschaft.mjs', 'tests/grafik-werteskala.mjs', 'tests/heere.mjs',
  'tests/grafik-heerweg.mjs', 'tests/heere-feld.mjs', 'tests/heere-bausteine.mjs', 'tests/grafik-uebergang.mjs',
  'tests/heerauswahl.mjs', 'tests/grafik-glaettung.mjs', 'tests/grafik-heerkurven.mjs', 'tests/grafik-krieg.mjs',
  'tests/kriegslauf.mjs', 'tests/ui-meldungen.mjs', 'tests/ui-krieg.mjs', 'tests/krieg.mjs', 'tests/krieg-erreichbar.mjs',
  'tests/krieg-belagerung.mjs', 'tests/krieglanglauf.mjs',
];

let rot = 0;
/** @type {{ datei: string, ms: number }[]} */
const zeiten = [];
for (const datei of DATEIEN) {
  const start = performance.now();
  const r = spawnSync(process.execPath, [datei], { stdio: 'inherit' });
  zeiten.push({ datei, ms: performance.now() - start });
  if (r.status !== 0) rot++;
}
// Laufzeitgrenze (CODESTIL §10): WARNUNG je Datei über 1 s, FEHLER über 10 s gesamt — macht `npm test` rot.
const laufzeit = laufzeitBefunde(zeiten);
const langsamste = zeiten.reduce((a, b) => (b.ms > a.ms ? b : a));
console.log(`\nLaufzeit: ${sekundenText(laufzeit.gesamtMs)} gesamt · langsamste ${langsamste.datei} ${sekundenText(langsamste.ms)}`);
for (const w of laufzeit.warnungen) console.log(`  WARNUNG ${w}`);
for (const f of laufzeit.fehler) console.log(`  FEHLER  ${f}`);
if (laufzeit.fehler.length) rot++;
console.log(rot ? `\nROT: ${rot} Fehler (Testdateien oder Laufzeit)` : '\nALLES GRÜN');
process.exitCode = rot ? 1 : 0;
