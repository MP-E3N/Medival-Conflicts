/**
 * tick.js — ein Simulationsschritt = ein Spieltag.
 *
 * ZWECK:    Ruft alle Spielsysteme in fester Reihenfolge auf (ab M1: Einnahmen, Bau, Heere, Krieg …).
 * SCHREIBT: den Spielstand
 * REGEL:    PROJEKT.md „Zeit“. Feste Reihenfolge, kein Zufall ohne Zufallsgenerator im Zustand.
 */

/**
 * @param {import('./zustand.js').Zustand} zustand
 * @param {import('./karte/erzeugen.js').Karte} _karte
 */
export function tick(zustand, _karte) {
  zustand.tag += 1;
}
