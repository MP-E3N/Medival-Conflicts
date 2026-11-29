/**
 * fundstelle.mjs — gemeinsame Helfer der Regel-Dateien: Zeilennummern, Treffer als Befunde, Importe einer Datei.
 *
 * ZWECK:   tools/regeln.mjs (Regeln je Datei) und tools/regeln-ordnung.mjs (Feld-Besitz, Zufall, Importkreise)
 *          rechnen Fundstellen gleich. Hier stehen die Helfer, die beide brauchen.
 * LIEFERT: zeileVon(datei, index) → Zeile ab 1 · treffer(datei, text, ausdruck, meldung) → Befunde ·
 *          importe(datei) → [{ ziel, aufgeloest, index }]
 * REGEL:   docs/CODESTIL.md §10. `datei` kommt aus bereiteVor (tools/regeln.mjs).
 * WARUM eigene Datei (2026-11-29, Runde 6): regeln.mjs bliebe mit den drei neuen Regeln nicht unter 300 Zeilen, und
 *          regeln-ordnung.mjs darf regeln.mjs nicht importieren (regeln.mjs importiert sie, das wäre ein Kreis).
 * DEBUG:   `node tools/regelpruefer.mjs --selbsttest`
 */
import { posix } from 'node:path';

/** import … from '…' · export … from '…' · import '…' · import('…') */
const IMPORT = /\b(?:import|export)\b[^;'"`]*?\bfrom\s*(['"])([^'"\n]+)\1|\bimport\s*\(?\s*(['"])([^'"\n]+)\3/g;

/** Zeilennummer (ab 1) eines Zeichenindex. */
export function zeileVon(datei, index) {
  let lo = 0;
  let hi = datei.anfaenge.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (datei.anfaenge[m] <= index) lo = m; else hi = m - 1; }
  return lo + 1;
}

/** Alle Treffer eines /g-Ausdrucks als Befunde. */
export function treffer(datei, text, ausdruck, meldung) {
  return [...text.matchAll(ausdruck)].map((m) => ({ zeile: zeileVon(datei, m.index), text: meldung(m) }));
}

/**
 * Alle Importe einer Datei (aus `ohneKommentare`: Texte bleiben, Kommentare nicht).
 * @returns {{ ziel: string, aufgeloest: string, index: number }[]} aufgeloest = Pfad ab Projektwurzel bei relativen
 *          Importen, sonst das Ziel selbst (z. B. 'three')
 */
export function importe(datei) {
  return [...datei.ohneKommentare.matchAll(IMPORT)].map((m) => {
    const ziel = m[2] ?? m[4];
    const aufgeloest = ziel.startsWith('.') ? posix.normalize(posix.join(posix.dirname(datei.pfad), ziel)) : ziel;
    return { ziel, aufgeloest, index: m.index };
  });
}
