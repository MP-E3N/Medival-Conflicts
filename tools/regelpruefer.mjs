/**
 * regelpruefer.mjs — prüft automatisch, was sich an den Projektregeln prüfen lässt (`npm run regeln`).
 *
 * ZWECK:   Vor jedem Merge: Schichten (sim/ und kern/ rein, grafik/ui nur lesend), Dateikopf, Größen,
 *          Funktionslänge, nackte Zahlen in sim/, Geländekennzahlen, console.log, BOM, neue Objekte je Bild,
 *          Feld-Besitz im Spielstand, Zufall nur im Tick, keine Importkreise.
 * LIEST:   src/, data/, tests/, tools/ und index.html, package.json (nur .js .mjs .css .html .json)
 * LIEFERT: Je Regel eine Zeile „ok“ / „WARNUNG“ / „FEHLER“ mit Datei:Zeile darunter, dann die Zusammenfassung.
 *          Exitcode 1 bei mindestens einem FEHLER oder rotem Selbsttest. WARNUNG blockiert nicht.
 * REGEL:   docs/CODESTIL.md (Besitz Lead-Programmierer). Die Regeln stehen in tools/regeln.mjs.
 * WARUM Selbsttest bei jedem Lauf: Ein kaputter Prüfer meldet sonst still „alles ok“ (falsch grün).
 * DEBUG:   `node tools/regelpruefer.mjs --selbsttest` zeigt jeden Selbsttest-Fall einzeln.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGELN, bereiteVor } from './regeln.mjs';
import { selbsttest } from './selbsttest.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDNER = ['src', 'data', 'tests', 'tools'];
const EINZELDATEIEN = ['index.html', 'package.json', 'vite.config.js'];
const ENDUNGEN = /\.(m?js|css|html|json)$/;
const MARKE = { ok: '  ok      ', WARNUNG: '  WARNUNG ', FEHLER: '  FEHLER  ' };
const EINZUG = '            ';

/** @returns {string[]} Pfade relativ zur Projektwurzel, mit / */
function sammleDateien() {
  const pfade = EINZELDATEIEN.filter((p) => existsSync(join(WURZEL, p)));
  const besuche = (ordner) => {
    for (const eintrag of readdirSync(join(WURZEL, ordner), { withFileTypes: true })) {
      const pfad = `${ordner}/${eintrag.name}`;
      if (eintrag.isDirectory()) besuche(pfad);
      else if (ENDUNGEN.test(eintrag.name)) pfade.push(pfad);
    }
  };
  for (const ordner of ORDNER) if (existsSync(join(WURZEL, ordner))) besuche(ordner);
  return pfade.sort();
}

/** Selbsttest ausführen; im Modus `--selbsttest` jeden Fall zeigen. @returns {boolean} grün? */
function selbsttestLaufen(ausfuehrlich) {
  const faelle = selbsttest();
  const rot = faelle.filter((f) => !f.ok);
  if (ausfuehrlich) for (const f of faelle) console.log(`${f.ok ? MARKE.ok : MARKE.FEHLER}${f.name}${f.info ? `  (${f.info})` : ''}`);
  else if (rot.length === 0) console.log(`${MARKE.ok}Selbsttest: ${faelle.length} Fälle (falsche schlagen an, saubere nicht)`);
  else {
    console.log(`${MARKE.FEHLER}Selbsttest: ${rot.length} von ${faelle.length} Fällen falsch — Prüfer kaputt, Ergebnis unbrauchbar`);
    for (const f of rot) console.log(`${EINZUG}${f.name}  (${f.info})`);
  }
  return rot.length === 0;
}

function hauptprogramm() {
  if (process.argv.includes('--selbsttest')) {
    const gruen = selbsttestLaufen(true);
    console.log(`selbsttest: ${gruen ? 'alle Fälle ok' : 'FEHLER'}`);
    process.exitCode = gruen ? 0 : 1;
    return;
  }
  const pfade = sammleDateien();
  console.log(`Regel-Prüfer: ${pfade.length} Dateien`);
  const selbstGruen = selbsttestLaufen(false);
  const dateien = pfade.map((p) => bereiteVor(p, readFileSync(join(WURZEL, p), 'utf8')));
  const zaehler = { ok: 0, WARNUNG: 0, FEHLER: 0 };
  for (const regel of REGELN) {
    const betroffen = dateien.filter((d) => regel.gilt(d.pfad));
    // WARUM zwei Wege: Importkreise sieht man nur über alle Dateien zugleich (regeln-ordnung.mjs, keinKreis).
    const befunde = regel.pruefeProjekt ? regel.pruefeProjekt(betroffen)
      : betroffen.flatMap((d) => regel.pruefe(d).map((b) => ({ pfad: d.pfad, ...b })));
    const stufe = befunde.length ? regel.stufe : 'ok';
    zaehler[stufe]++;
    console.log(`${MARKE[stufe]}${regel.name}${befunde.length ? `  (${befunde.length})` : ''}`);
    for (const b of befunde) console.log(`${EINZUG}${b.pfad}:${b.zeile}  ${b.text}`);
  }
  console.log(`regeln: ${zaehler.ok} ok · ${zaehler.WARNUNG} WARNUNG · ${zaehler.FEHLER} FEHLER`);
  process.exitCode = zaehler.FEHLER || !selbstGruen ? 1 : 0;
}

hauptprogramm();
