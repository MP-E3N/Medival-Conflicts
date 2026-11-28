/**
 * tick.js — ein Simulationsschritt = ein Spieltag.
 *
 * ZWECK:    Ruft alle Spielsysteme in fester Reihenfolge auf.
 *           Heute (M1): Tag + 1 → fertige Bauten → am Monatsende die Monatsbuchung (wirtschaft.js).
 *           Ab M2/M3 kommen Heere, Schlachten und Belagerungen dazu — immer an einer festen Stelle dieser Liste.
 * SCHREIBT: den Spielstand (zustand.tag selbst, alles andere über die Systeme)
 * REGEL:    PROJEKT.md „Zeit“, Protokoll Runde 2, Entscheidung 8. Feste Reihenfolge, kein Zufall ohne
 *           Zufallsgenerator im Zustand. Erste Monatsbuchung an Tag 30 (= 1. Februar 1200).
 * DEBUG:    `spiel.takt(30)` → eine Monatsbuchung, danach `spiel.zustand.reiche[0].buch.vormonat`
 */
import { TAGE_PRO_MONAT } from '../../data/zeit.js';
import { beendeBauten, bucheMonat } from './wirtschaft.js';

/**
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function tick(zustand, karte) {
  zustand.tag += 1;
  beendeBauten(zustand);
  if (zustand.tag % TAGE_PRO_MONAT === 0) bucheMonat(zustand, karte);
}
