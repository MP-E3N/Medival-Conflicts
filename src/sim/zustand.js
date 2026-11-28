/**
 * zustand.js — der Spielstand: alles, was sich im Spiel ändert.
 *
 * ZWECK:    Legt den Startzustand an. Die Karte selbst steht NICHT im Spielstand (E-003).
 * LIEST:    karte.regionen, karte.reiche, src/sim/lage.js (Start-Hauptstädte), data/wirtschaft.js (START_GOLD)
 * SCHREIBT: nur den neuen Zustand
 * REGEL:    PROJEKT.md „Schnittstellen → Spielstand“. Reines JSON (speicherbar), Verweise nur über IDs.
 *           Ändern dürfen ihn nur tick.js und befehle.js — nie Grafik oder Oberfläche. Gold nur über kasse.js.
 * DEBUG:    `JSON.stringify(spiel.zustand).length` · `spiel.zustand.reiche[spiel.zustand.spieler]`
 */
import { lageDerKarte } from './lage.js';
import { neueKasse, buche } from './kasse.js';
import { START_GOLD } from '../../data/wirtschaft.js';

/** Format des Spielstands (bei jeder Formatänderung +1). v2 = Runde 2: Kasse, Hauptstadt, Holdings. */
export const SPIELSTAND_VERSION = 2;

/**
 * @typedef {Object} Bau
 * @property {string} gebaeude  Schlüssel aus data/gebaeude.js
 * @property {number} startTag  Spieltag des Baubeginns
 * @property {number} fertigTag ab diesem Spieltag steht das Gebäude
 */

/**
 * @typedef {Object} Holding
 * @property {string[]} gebaeude fertige Gebäude (Schlüssel, in der Reihenfolge der Fertigstellung)
 * @property {Bau|null} bau      laufender Bau oder null (höchstens einer je Holding)
 */

/**
 * @typedef {Object} ReichStand
 * @property {number} gold          ganze Zahl, darf erst ab M2 (Sold) negativ werden
 * @property {number} hauptstadt    Regions-ID (−1 = Reich ohne Land)
 * @property {import('./kasse.js').Kassenbuch} buch
 */

/**
 * @typedef {Object} Zustand
 * @property {number} version     Format des Spielstands
 * @property {number} tag         vergangene Spieltage seit Spielbeginn
 * @property {number} spieler     Reichs-ID des Spielers
 * @property {number[]} besitz    Reichs-ID je Region
 * @property {ReichStand[]} reiche je Reichs-ID
 * @property {Holding[]} holdings je Regions-ID
 */

/**
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {number} spielerReich
 * @returns {Zustand}
 */
export function neuerZustand(karte, spielerReich) {
  const { starthauptstadt } = lageDerKarte(karte);
  /** @type {Zustand} */
  const zustand = {
    version: SPIELSTAND_VERSION,
    tag: 0,
    spieler: spielerReich,
    besitz: karte.regionen.map((r) => r.reich),
    reiche: karte.reiche.map((r) => ({ ...neueKasse(), hauptstadt: starthauptstadt[r.id] })),
    holdings: karte.regionen.map(() => ({ gebaeude: [], bau: null })),
  };
  for (const r of karte.reiche) buche(zustand, r.id, 'start', START_GOLD);
  return zustand;
}
