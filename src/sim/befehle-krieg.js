/**
 * befehle-krieg.js — die Befehle KRIEG_ERKLAEREN und FRIEDEN: prüfen und ausführen.
 *
 * ZWECK:    befehle.js verteilt nach `art` hierher. Prüfen ändert nichts; Ausführen nur nach erfolgreicher Prüfung.
 * LIEST:    zustand (kriege, waffenruhe, besitz, tag), src/sim/krieg.js, data/krieg.js
 * SCHREIBT: Kriegsstand nur über krieg.js (beginneKrieg, beendeKrieg), Heere nur über heimkehr (heimkehr.js), Meldungen
 * LIEFERT:  pruefeKriegErklaeren(zustand, b) → Grund|null · kriegErklaeren(zustand, b)
 *           pruefeFrieden(zustand, b) → Grund|null · frieden(zustand, karte, b)
 * REGEL:    Protokoll Runde 6, Entscheidungen 6 und 7. Befehle:
 *             { art: 'KRIEG_ERKLAEREN', reich, gegner } — gegen jedes andere Reich mit Land, auch ein unerreichbares
 *             { art: 'FRIEDEN', reich, gegner }        — frühestens KRIEG.friedenAbTage nach Kriegsbeginn; in M3
 *               nimmt der Gegner immer an, jeder behält, was er hat, danach KRIEG.waffenruheTage Waffenruhe
 *           Codes: REICH, GEGNER, EIGEN, OHNE_LAND, SCHON_KRIEG, WAFFENRUHE (Krieg) · REICH, GEGNER, EIGEN,
 *           KEIN_KRIEG, ZU_FRUEH (Frieden). Reihenfolge: Gültigkeit → „hier nie“ → „jetzt nicht“.
 * WARUM Heimkehr beim Frieden sofort: Sonst stünde ein Heer bis zum nächsten Tick im Land eines Reichs, mit dem
 *           Frieden ist — und das HUD zeigte ein Lager, das es nicht geben darf (Entscheidung 6).
 * DEBUG:    `befehlPruefen(spiel.zustand, spiel.karte, { art: 'FRIEDEN', reich: 0, gegner: 1 })`
 */
import { KRIEG } from '../../data/krieg.js';
import { grund, istId } from './grund.js';
import { kriegEintrag, waffenruheEintrag, hatLand, beginneKrieg, beendeKrieg } from './krieg.js';
import { heimkehr } from './heimkehr.js';
import { melde } from './meldungen.js';
import { tageText } from '../kern/format.js';

/** Gemeinsame Gültigkeit beider Befehle. @returns {import('./grund.js').Grund|null} */
function pruefePaar(zustand, b) {
  if (!istId(b.reich, zustand.reiche.length)) return grund('REICH', 'Unbekanntes Reich');
  if (!istId(b.gegner, zustand.reiche.length)) return grund('GEGNER', 'Unbekannter Gegner');
  if (b.gegner === b.reich) return grund('EIGEN', 'Das eigene Reich');
  return null;
}

/** @returns {import('./grund.js').Grund|null} */
export function pruefeKriegErklaeren(zustand, b) {
  const g = pruefePaar(zustand, b);
  if (g) return g;
  if (!hatLand(zustand, b.reich) || !hatLand(zustand, b.gegner)) return grund('OHNE_LAND', 'Reich ohne Land');
  if (kriegEintrag(zustand, b.reich, b.gegner)) return grund('SCHON_KRIEG', 'Schon im Krieg');
  const ruhe = waffenruheEintrag(zustand, b.reich, b.gegner);
  if (ruhe) return grund('WAFFENRUHE', `Waffenruhe: noch ${tageText(ruhe.bisTag - zustand.tag)}`);
  return null;
}

/** Erklärt den Krieg (nur nach pruefeKriegErklaeren). Mehr Land wird begehbar → keine Heimkehr nötig. */
export function kriegErklaeren(zustand, b) {
  beginneKrieg(zustand, b.reich, b.gegner);
}

/** @returns {import('./grund.js').Grund|null} */
export function pruefeFrieden(zustand, b) {
  const g = pruefePaar(zustand, b);
  if (g) return g;
  const krieg = kriegEintrag(zustand, b.reich, b.gegner);
  if (!krieg) return grund('KEIN_KRIEG', 'Kein Krieg');
  const ab = krieg.seitTag + KRIEG.friedenAbTage;
  if (zustand.tag < ab) return grund('ZU_FRUEH', `Frieden: noch ${tageText(ab - zustand.tag)}`);
  return null;
}

/**
 * Schließt Frieden (nur nach pruefeFrieden): Krieg weg, Waffenruhe, Belagerungen aufgehoben, Heere im früheren
 * Feindesland heim.
 */
export function frieden(zustand, karte, b) {
  beendeKrieg(zustand, b.reich, b.gegner, true);
  melde(zustand, 'FRIEDEN', { reich: b.reich, gegner: b.gegner });
  heimkehr(zustand, karte);
}
