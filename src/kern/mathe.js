/**
 * mathe.js — kleine Rechenhelfer, die Karte, Grafik, Oberfläche und Simulation gleichermaßen brauchen.
 *
 * ZWECK:   Eine Stelle für Klemmen, Mischen, weiches Überblenden und Punkt-Strecken-Abstand.
 * LIEFERT: klemme(wert, min, max) · mische(a, b, t) · glatt(kante0, kante1, x) · abstandZuStrecke(px, py, ax, ay, bx, by)
 * REGEL:   Rein wie src/sim/ (CLAUDE.md Regel 2): kein DOM, kein three, keine Zeit, kein Zufall.
 *          Alle Funktionen geben nur Zahlen zurück und legen keine Objekte an → auch in heißen Schleifen erlaubt.
 * DEBUG:   `node tests/kern.mjs`
 */

/**
 * Begrenzt einen Wert auf den Bereich min..max.
 * @param {number} wert
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function klemme(wert, min, max) {
  return wert < min ? min : wert > max ? max : wert;
}

/**
 * Mischt zwei Werte linear: t = 0 → a, t = 1 → b (t wird nicht geklemmt).
 * @param {number} a
 * @param {number} b
 * @param {number} t Anteil 0..1
 * @returns {number}
 */
export function mische(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Weicher Übergang (smoothstep): 0 bis kante0, 1 ab kante1, dazwischen ohne Knick.
 * WARUM nicht linear: Gebirgsränder, Überblendungen und Rauschen sehen mit einem Knick „gestanzt“ aus.
 * @param {number} kante0
 * @param {number} kante1
 * @param {number} x
 * @returns {number} 0..1
 */
export function glatt(kante0, kante1, x) {
  // Gleiche Kanten wären eine Division durch 0 → harte Stufe statt NaN.
  if (kante0 === kante1) return x < kante0 ? 0 : 1;
  const t = klemme((x - kante0) / (kante1 - kante0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Kürzester Abstand eines Punkts zu einer Strecke in der Ebene (für Weltpunkte x und z einsetzen).
 * Ist die Strecke ein Punkt (a = b), zählt der Abstand zu diesem Punkt.
 * @param {number} px  Punkt
 * @param {number} py
 * @param {number} ax  Streckenanfang
 * @param {number} ay
 * @param {number} bx  Streckenende
 * @param {number} by
 * @returns {number} Abstand in derselben Einheit wie die Eingaben (Welt: km)
 */
export function abstandZuStrecke(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const laenge2 = dx * dx + dy * dy;
  const t = laenge2 > 0 ? klemme(((px - ax) * dx + (py - ay) * dy) / laenge2, 0, 1) : 0;
  const ex = px - (ax + t * dx);
  const ey = py - (ay + t * dy);
  return Math.sqrt(ex * ex + ey * ey);
}
