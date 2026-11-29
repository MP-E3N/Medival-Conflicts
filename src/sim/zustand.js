/**
 * zustand.js — der Spielstand: alles, was sich im Spiel ändert.
 *
 * ZWECK:    Legt den Startzustand an: Kasse und Hauptstadt je Reich, Holdings, Startheere. Die Karte selbst steht
 *           NICHT im Spielstand (E-003).
 * LIEST:    karte.regionen, karte.reiche, src/sim/lage.js (Start-Hauptstädte), src/sim/abfragen.js (Einnahmen für
 *           die Startheere), data/wirtschaft.js (START_GOLD), data/krieg.js (Startwert des Zufalls)
 * SCHREIBT: nur den neuen Zustand
 * REGEL:    PROJEKT.md „Schnittstellen → Spielstand“. Reines JSON (speicherbar), Verweise nur über IDs, nur ganze
 *           Zahlen. Ändern dürfen ihn nur tick.js und befehle.js — nie Grafik oder Oberfläche. Gold nur über kasse.js.
 *           v5 ohne Umwandlung alter Stände (Laden kommt in M5, Protokoll Runde 3, Entscheidung 9; Runde 6,
 *           Entscheidung 10). Den Zufall legt nur neuerZustand an (Regel-Prüfer feldBesitzer, Entscheidung 8).
 * DEBUG:    `JSON.stringify(spiel.zustand).length` · `spiel.zustand.reiche[spiel.zustand.spieler]` · `spiel.zustand.heere`
 */
import { lageDerKarte } from './lage.js';
import { neueKasse, buche } from './kasse.js';
import { bilanzReich } from './abfragen.js';
import { neuesHeer, startheerStaerke } from './heere.js';
import { START_GOLD } from '../../data/wirtschaft.js';
import { KRIEG } from '../../data/krieg.js';
import { erstelleZufall } from '../kern/zufall.js';

/**
 * Format des Spielstands (bei jeder Formatänderung +1). v2 = Runde 2: Kasse, Hauptstadt, Holdings. v3 = Runde 3:
 * Heere. v4 = Runde 4: Heer { region, lager, marsch } (genau eins gesetzt), Marsch ohne `ziel`, mit `wegpunkte`.
 * v5 = Runde 6: kriege, waffenruhe, zufall, meldungen, naechsteMeldungNr, Holding { belagerung, eingliederung },
 * Heer { schutzBis }. v6 = Runde 7: Belagerung { kontoBelagerer, kontoGarnison, verlustBelagerer, verlustGarnison }.
 */
export const SPIELSTAND_VERSION = 6;

/**
 * @typedef {Object} Bau
 * @property {string} gebaeude  Schlüssel aus data/gebaeude.js
 * @property {number} startTag  Spieltag des Baubeginns
 * @property {number} fertigTag ab diesem Spieltag steht das Gebäude
 */

/**
 * @typedef {Object} Ausbildung
 * @property {number} anzahl    Mann (Vielfaches von 100)
 * @property {number} startTag  Spieltag des Befehls
 * @property {number} fertigTag ab diesem Spieltag stehen die Truppen in der Garnison des Besitzers
 */

/**
 * @typedef {Object} Belagerung  eine je Burg (belagerung.js, Runde 6 Entscheidung 1; Runde 7 Entscheidung 1)
 * @property {number} reich      wer belagert
 * @property {number} startTag @property {number} fertigTag  Beginn und Sturmtag (Dauer bei Beginn fest)
 * @property {number} kontoBelagerer @property {number} kontoGarnison  Verlustkonto in Promille einer Schar (0–999)
 * @property {number} verlustBelagerer @property {number} verlustGarnison  seit Beginn verloren (Mann, ohne Sturm)
 */

/**
 * @typedef {Object} Holding
 * @property {string[]} gebaeude fertige Gebäude (Schlüssel, in der Reihenfolge der Fertigstellung)
 * @property {Bau|null} bau      laufender Bau oder null (höchstens einer je Holding)
 * @property {Ausbildung|null} ausbildung laufende Ausbildung oder null (höchstens eine je Holding)
 * @property {Belagerung|null} belagerung  laufende Belagerung (belagerung.js)
 * @property {{ abTag: number, vollTag: number }|null} eingliederung  nach einer Eroberung bis vollTag (besitz.js)
 */

/**
 * @typedef {Object} ReichStand
 * @property {number} gold          ganze Zahl; darf durch Sold negativ werden (dann Desertion, heere.js)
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
 * @property {import('./heere.js').Heer[]} heere  nach ID sortiert
 * @property {number} naechsteHeerId  ID des nächsten neuen Heers (IDs werden nie wiederverwendet)
 * @property {{ a: number, b: number, seitTag: number }[]} kriege  a < b, sortiert (krieg.js)
 * @property {{ a: number, b: number, bisTag: number }[]} waffenruhe  a < b, sortiert; gilt solange tag < bisTag
 * @property {{ stand: number }} zufall  Zufallszustand; ziehen nur Tick-Systeme (Schlacht, Sturm)
 * @property {{ nr: number, tag: number, art: string }[]} meldungen  die letzten (meldungen.js)
 * @property {number} naechsteMeldungNr
 */

/**
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {number} spielerReich
 * @param {number} [startwert] Startwert des Zufalls (gleicher Wert = gleiche Schlachten); Vorgabe aus data/krieg.js
 * @returns {Zustand}
 */
export function neuerZustand(karte, spielerReich, startwert = KRIEG.zufallStart) {
  const { starthauptstadt } = lageDerKarte(karte);
  /** @type {Zustand} */
  const zustand = {
    version: SPIELSTAND_VERSION,
    tag: 0,
    spieler: spielerReich,
    besitz: karte.regionen.map((r) => r.reich),
    reiche: karte.reiche.map((r) => ({ ...neueKasse(), hauptstadt: starthauptstadt[r.id] })),
    holdings: karte.regionen.map(() => ({ gebaeude: [], bau: null, ausbildung: null, belagerung: null, eingliederung: null })),
    heere: [],
    naechsteHeerId: 0,
    kriege: [],
    waffenruhe: [],
    zufall: erstelleZufall(startwert),
    meldungen: [],
    naechsteMeldungNr: 0,
  };
  for (const r of karte.reiche) buche(zustand, r.id, 'start', START_GOLD);
  // Startheer in der Hauptstadt, Größe nach den Einnahmen an Tag 0 (Runde 3, Entscheidung 3)
  for (const r of karte.reiche) {
    const hauptstadt = zustand.reiche[r.id].hauptstadt;
    if (hauptstadt >= 0) neuesHeer(zustand, r.id, startheerStaerke(bilanzReich(zustand, karte, r.id).einnahmen), hauptstadt, -1, null);
  }
  return zustand;
}
