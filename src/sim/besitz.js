/**
 * besitz.js — Besitzwechsel einer Region: die EINE Stelle, die zustand.besitz schreibt.
 *
 * ZWECK:    Eine gefallene Burg gehört sofort dem Eroberer (W7). Alles, was daran hängt, passiert hier zusammen:
 *           alte Garnison weg, Bau und Ausbildung verfallen, Eingliederung beginnt, Hauptstadt zieht um, ein Reich
 *           ohne Land ist vernichtet, danach die Heimkehr-Regel für alle Heere.
 * LIEST:    zustand, karte, src/sim/abfragen.js (einnahmenRegion für die neue Hauptstadt), data/krieg.js
 * SCHREIBT: zustand.besitz, zustand.holdings[r].{bau, ausbildung, belagerung, eingliederung},
 *           zustand.reiche[].hauptstadt, zustand.heere (über heere.js), Kriegsstand (über krieg.js), Meldungen
 * LIEFERT:  wechsleBesitz(zustand, karte, region, reich, heer?) · nimmEin(zustand, karte, gefallen)
 *           · beendeEingliederungen(zustand)
 * REGEL:    Protokoll Runde 6, Entscheidungen 5 und 6; Regel-Prüfer feldBesitzer (besitz schreibt nur diese Datei).
 *           eingliederung = { abTag, vollTag } (Ertrag-Anteil rechnet abfragen.js: eingliederungProzent).
 *           Neue Hauptstadt = übrige Region mit dem höchsten einnahmenRegion (Gleichstand: kleinere ID).
 * WARUM Befehle importieren diese Datei nie: abfragen.js → befehle.js; besitz.js → abfragen.js — sonst ein Kreis.
 * DEBUG:    `spiel.zustand.holdings.map((h) => h.eingliederung)` · Meldungen EINNAHME/HAUPTSTADT/VERNICHTET
 */
import { EINGLIEDERUNG } from '../../data/krieg.js';
import { hatLand, vergissReich } from './krieg.js';
import { heerNachId, entferne, stationiere } from './heere.js';
import { heimkehr } from './heimkehr.js';
import { einnahmenRegion } from './abfragen.js';
import { melde } from './meldungen.js';

/** Die Region mit dem höchsten Ertrag wird Hauptstadt (oder −1 ohne Land). @returns {number} */
function neueHauptstadt(zustand, karte, reich) {
  let beste = -1;
  let besterErtrag = -1;
  for (let r = 0; r < zustand.besitz.length; r++) {
    if (zustand.besitz[r] !== reich) continue;
    const ertrag = einnahmenRegion(zustand, karte, r);
    if (ertrag > besterErtrag) {
      besterErtrag = ertrag;
      beste = r;
    }
  }
  return beste;
}

/** Ein Reich ohne Land: Heere aufgelöst, Kriege beendet, Hauptstadt −1, Meldung VERNICHTET. */
function vernichte(zustand, reich, von) {
  for (const heer of zustand.heere.filter((h) => h.reich === reich)) entferne(zustand, heer);
  vergissReich(zustand, reich);
  zustand.reiche[reich].hauptstadt = -1;
  melde(zustand, 'VERNICHTET', { reich, von });
}

/**
 * Die Region gehört ab sofort `reich`. Fremde Garnisonen dort sind weg (im Sturm gefallen), das erobernde Heer
 * (falls angegeben) zieht als Garnison ein.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {number} region @param {number} reich neuer Besitzer
 * @param {number} [heerId] Heer des Eroberers, das einzieht (−1 = keins)
 */
export function wechsleBesitz(zustand, karte, region, reich, heerId = -1) {
  const alt = zustand.besitz[region];
  if (alt === reich) return;
  for (const heer of zustand.heere.filter((h) => h.region === region)) entferne(zustand, heer);
  zustand.besitz[region] = reich;
  const holding = zustand.holdings[region];
  holding.bau = null;
  holding.ausbildung = null;
  holding.belagerung = null;
  holding.eingliederung = { abTag: zustand.tag, vollTag: zustand.tag + EINGLIEDERUNG.tage };
  const eroberer = heerId >= 0 ? heerNachId(zustand, heerId) : undefined;
  if (eroberer && eroberer.reich === reich) stationiere(zustand, eroberer, region);
  melde(zustand, 'EINNAHME', { region, reich, von: alt });
  if (zustand.reiche[alt].hauptstadt === region) {
    const neu = neueHauptstadt(zustand, karte, alt);
    zustand.reiche[alt].hauptstadt = neu;
    if (neu >= 0) melde(zustand, 'HAUPTSTADT', { reich: alt, region: neu });
  }
  if (!hatLand(zustand, alt)) vernichte(zustand, alt, reich);
  heimkehr(zustand, karte);
}

/**
 * Tagessystem: nimmt jede gefallene Burg ein (Reihenfolge wie geliefert, Region aufsteigend).
 * @param {{ region: number, reich: number, heer: number }[]} gefallen aus belagerungen()
 */
export function nimmEin(zustand, karte, gefallen) {
  for (const g of gefallen) wechsleBesitz(zustand, karte, g.region, g.reich, g.heer);
}

/** Tagessystem: Eine Eingliederung, deren vollTag erreicht ist, ist fertig (Feld wieder null). */
export function beendeEingliederungen(zustand) {
  for (const holding of zustand.holdings) {
    if (holding.eingliederung && zustand.tag >= holding.eingliederung.vollTag) holding.eingliederung = null;
  }
}
