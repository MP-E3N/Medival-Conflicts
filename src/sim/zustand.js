/**
 * zustand.js — der Spielstand: alles, was sich im Spiel ändert.
 *
 * ZWECK:    Legt den Startzustand an. Die Karte selbst steht NICHT im Spielstand (E-003).
 * SCHREIBT: nur den neuen Zustand
 * REGEL:    PROJEKT.md „Schnittstellen → Spielstand“. Reines JSON (speicherbar), Verweise nur über IDs.
 *           Ändern darf ihn nur die Simulation (tick.js, später befehle.js) — nie Grafik oder Oberfläche.
 */

/**
 * @typedef {Object} Zustand
 * @property {number} version  Format des Spielstands (bei jeder Formatänderung +1)
 * @property {number} tag      vergangene Spieltage seit Spielbeginn
 * @property {number} spieler  Reichs-ID des Spielers
 * @property {number[]} besitz Reichs-ID je Region
 */

/**
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {number} spielerReich
 * @returns {Zustand}
 */
export function neuerZustand(karte, spielerReich) {
  return {
    version: 1,
    tag: 0,
    spieler: spielerReich,
    besitz: karte.regionen.map((r) => r.reich),
  };
}
