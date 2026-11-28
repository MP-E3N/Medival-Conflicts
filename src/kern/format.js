/**
 * format.js — Zahlen als deutscher Text: eine Stelle für alle Zahlen in Fenstern, Tooltips und Meldungen.
 *
 * ZWECK:   Gleiches Zahlenbild überall („1.234.567“, „66 %“, „12.346 km²“), keine „12.5“ in Texten (Kronwege M3).
 * LIEFERT: zahlText(wert, nachkomma?) · flaecheText(km2) · prozentText(anteil, nachkomma?)
 * REGEL:   Rein wie src/sim/ (CLAUDE.md Regel 2). Ab M1 kommt hier goldText dazu, nicht in die Oberfläche.
 * WARUM selbst gesetzt statt toLocaleString: liefert in Node und in jedem Browser genau denselben Text →
 *          Tests ohne Browser können Texte vergleichen.
 * DEBUG:   `node tests/kern.mjs`
 */

/** Echtes Minuszeichen (U+2212), breiter und besser lesbar als der Bindestrich. */
const MINUS = '−';
/** Steht statt einer Zahl, wenn eine Rechnung NaN oder Unendlich lieferte — sichtbar falsch statt Absturz. */
const UNGUELTIG = '?';

/**
 * Zahl mit Tausenderpunkt und Dezimalkomma, kaufmännisch gerundet (Hälfte vom Nullpunkt weg).
 * WARUM nicht für Jahreszahlen: Die würden „1.200“ — Datumstexte macht src/sim/kalender.js.
 * @param {number} wert
 * @param {number} [nachkomma=0] Anzahl Nachkommastellen (0 = ganze Zahl)
 * @returns {string} z. B. zahlText(1234567) → „1.234.567“, zahlText(−12.5, 1) → „−12,5“
 */
export function zahlText(wert, nachkomma = 0) {
  if (!Number.isFinite(wert)) return UNGUELTIG;
  const faktor = 10 ** nachkomma;
  const gerundet = Math.round(Math.abs(wert) * faktor);
  const ganzerTeil = Math.floor(gerundet / faktor);
  let text = String(ganzerTeil).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (nachkomma > 0) text += `,${String(gerundet % faktor).padStart(nachkomma, '0')}`;
  // Was auf 0 gerundet wird, bekommt kein Minus (sonst „−0“).
  return wert < 0 && gerundet !== 0 ? MINUS + text : text;
}

/**
 * Fläche in Quadratkilometern, ganzzahlig.
 * @param {number} km2
 * @returns {string} z. B. „12.346 km²“
 */
export function flaecheText(km2) {
  return `${zahlText(km2)} km²`;
}

/**
 * Anteil als Prozent.
 * @param {number} anteil 0..1 (0,663 = 66,3 %)
 * @param {number} [nachkomma=0]
 * @returns {string} z. B. prozentText(0.663) → „66 %“
 */
export function prozentText(anteil, nachkomma = 0) {
  return `${zahlText(anteil * 100, nachkomma)} %`;
}
