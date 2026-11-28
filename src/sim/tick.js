/**
 * tick.js — ein Simulationsschritt = ein Spieltag.
 *
 * ZWECK:    Ruft alle Spielsysteme in fester Reihenfolge auf:
 *           Tag + 1 → fertige Bauten → fertige Ausbildungen → Heere marschieren (Ankunft = Garnison oder Lager) →
 *           am Monatsende die Monatsbuchung (Holdings, Unterhalt, Sold) → Desertion bei Schulden.
 *           Ab M3 kommen Schlachten und Belagerungen dazu — immer an einer festen Stelle dieser Liste.
 * SCHREIBT: den Spielstand (zustand.tag selbst, alles andere über die Systeme)
 * REGEL:    PROJEKT.md „Zeit“, Protokoll Runde 2, Entscheidung 8; Runde 3, Entscheidung 3. Feste Reihenfolge, kein
 *           Zufall ohne Zufallsgenerator im Zustand. Erste Monatsbuchung an Tag 30 (= 1. Februar 1200).
 * WARUM Ausbildung vor der Buchung: Truppen, die am Buchungstag fertig werden, zahlen in dieser Buchung schon Sold —
 *           wie ein Gebäude, das am Buchungstag fertig wird, schon Ertrag bringt (eine Regel für beides).
 * WARUM Desertion nach der Buchung: Erst die Buchung zeigt, ob das Gold durch den Sold negativ wurde.
 * DEBUG:    `spiel.takt(30)` → eine Monatsbuchung, danach `spiel.zustand.reiche[0].buch.vormonat`
 */
import { TAGE_PRO_MONAT } from '../../data/zeit.js';
import { beendeBauten, bucheMonat } from './wirtschaft.js';
import { beendeAusbildungen, bewegeHeere, desertiere } from './heere.js';

/**
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function tick(zustand, karte) {
  zustand.tag += 1;
  beendeBauten(zustand);
  beendeAusbildungen(zustand);
  bewegeHeere(zustand, karte);
  if (zustand.tag % TAGE_PRO_MONAT === 0) {
    bucheMonat(zustand, karte);
    desertiere(zustand);
  }
}
