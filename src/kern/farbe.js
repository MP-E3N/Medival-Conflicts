/**
 * farbe.js — Farbwerte aus data/ (Reiche, Gelände) in Zahlen umrechnen.
 *
 * ZWECK:   Eine Stelle für das Lesen von Farbangaben '#rrggbb' (Grafik-Texturen, Farbfelder in der Oberfläche).
 * LIEFERT: hexZuRgb(hex) → [r, g, b] mit 0..255
 * REGEL:   Rein wie src/sim/ (CLAUDE.md Regel 2). Beim Start aufrufen und Ergebnis merken, nicht in jedem Bild
 *          (jeder Aufruf legt eine neue Liste an).
 * DEBUG:   `node tests/kern.mjs` prüft auch alle Farben in data/reiche.js und data/gelaende.js.
 */

const HEX_FARBE = /^#[0-9a-f]{6}$/i;

/**
 * '#rrggbb' → [r, g, b].
 * WARUM Fehler statt Ersatzfarbe: Ein Tippfehler in data/ soll beim Start auffallen, nicht als schwarzes Reich.
 * @param {string} hex z. B. '#3b5ba5'
 * @returns {number[]} [r, g, b], je 0..255
 */
export function hexZuRgb(hex) {
  if (typeof hex !== 'string' || !HEX_FARBE.test(hex)) throw new Error(`hexZuRgb: „${String(hex)}“ ist keine Farbe der Form #rrggbb`);
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
