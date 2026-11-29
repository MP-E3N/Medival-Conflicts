/**
 * heimkehr.js — Heere, die nach einem Kriegs- oder Besitzwechsel nicht mehr stehen dürfen, wo sie stehen, kehren heim.
 *
 * ZWECK:    Die EINE Regel nach jedem Kriegs- oder Besitzwechsel (befehle-krieg.js, besitz.js) und die Suche der
 *           nächsten eigenen Holding (auch für den Rückzug in schlacht.js).
 * LIEST:    zustand.heere, zustand.besitz, zustand.kriege (über krieg.js), karte
 * SCHREIBT: zustand.heere (über die Bausteine in heere.js), Meldungen über melde()
 * LIEFERT:  naechsteHolding(zustand, karte, reich, zelle, erlaubt?) → Region | −1 · heimkehr(zustand, karte)
 * REGEL:    Protokoll Runde 6, Entscheidung 6; Runde 7, Entscheidung 6 (aus heere.js herausgelöst).
 * DEBUG:    `spiel.zustand.meldungen.filter((m) => m.art === 'HEIMKEHR')`
 */
import { gehtFuer } from './wegkosten.js';
import { begehbareRegionen } from './krieg.js';
import { heerZelle, entferne, stationiere } from './heere.js';
import { melde } from './meldungen.js';

/** @returns {boolean} steht das Heer auf begehbarem Boden und ist jede Zelle seines Restwegs begehbar? */
function stehtErlaubt(zustand, karte, heer, geht) {
  if (heer.region >= 0) return zustand.besitz[heer.region] === heer.reich;
  if (heer.lager >= 0) return geht(heer.lager);
  const m = /** @type {import('./heere.js').Marsch} */ (heer.marsch);
  for (let i = m.schritt; i < m.pfad.length; i++) if (!geht(m.pfad[i])) return false;
  return true;
}

/**
 * Nächste eigene Holding nach Luftlinie (Gleichstand: kleinere Region). @returns {number} Region oder −1
 * WARUM Luftlinie: Heimkehr versetzt (kein Rückmarsch, Entscheidung 6) — eine Suche brächte nichts.
 */
export function naechsteHolding(zustand, karte, reich, zelle, erlaubt = () => true) {
  const p = karte.zelleZuWelt(zelle);
  let beste = -1;
  let besterAbstand = Infinity;
  for (let r = 0; r < zustand.besitz.length; r++) {
    if (zustand.besitz[r] !== reich || !erlaubt(r)) continue;
    const q = karte.zelleZuWelt(karte.regionen[r].zelle);
    const abstand = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    if (abstand < besterAbstand) {
      besterAbstand = abstand;
      beste = r;
    }
  }
  return beste;
}

/**
 * Die EINE Regel nach jedem Kriegs- oder Besitzwechsel (Entscheidung 6): Jedes Heer, dessen Ort oder Restweg nicht
 * mehr begehbar ist, wird in die nächste eigene Holding versetzt (zusammengelegt, Meldung HEIMKEHR). Hat sein Reich
 * kein Land mehr, löst es sich auf.
 * WARUM eine Regel für Frieden und Eroberung: Ein Lager im Land eines früheren Gegners und ein Marsch durch Land, das
 * gerade ein Dritter genommen hat, sind derselbe Fall — „steht, wo es nicht stehen darf“.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function heimkehr(zustand, karte) {
  const geht = new Map();
  for (const heer of [...zustand.heere]) {
    if (!geht.has(heer.reich)) geht.set(heer.reich, gehtFuer(karte, begehbareRegionen(zustand, heer.reich)));
    if (stehtErlaubt(zustand, karte, heer, geht.get(heer.reich))) continue;
    const region = naechsteHolding(zustand, karte, heer.reich, heerZelle(karte, heer));
    const id = heer.id;
    if (region < 0) entferne(zustand, heer);
    else stationiere(zustand, heer, region);
    melde(zustand, 'HEIMKEHR', { heer: id, reich: heer.reich, region });
  }
}
