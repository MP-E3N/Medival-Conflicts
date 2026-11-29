/**
 * tick.js — ein Simulationsschritt = ein Spieltag.
 *
 * ZWECK:    Ruft alle Spielsysteme in fester Reihenfolge auf:
 *           Tag + 1 → fertige Bauten → fertige Ausbildungen → Heere marschieren (Ankunft = Garnison oder Lager) →
 *           Schlachten der Feldheere → Belagerungen (beginnen, aufheben, Sturm) → Einnahme gefallener Burgen →
 *           fertige Eingliederungen → am Monatsende die Monatsbuchung (Holdings, Unterhalt, Sold, Eingliederung) →
 *           Desertion bei Schulden → Belagerungen ohne Belagerer aufheben.
 * SCHREIBT: den Spielstand (zustand.tag selbst, alles andere über die Systeme)
 * REGEL:    PROJEKT.md „Zeit“, Protokoll Runde 2, Entscheidung 8; Runde 3, Entscheidung 3; Runde 6, Entscheidungen 2–5
 *           und 8. Feste Reihenfolge; Zufall ziehen nur Schlachten und Sturm, in dieser Reihenfolge.
 *           Erste Monatsbuchung an Tag 30 (= 1. Februar 1200).
 * WARUM Ausbildung vor der Buchung: Truppen, die am Buchungstag fertig werden, zahlen in dieser Buchung schon Sold —
 *           wie ein Gebäude, das am Buchungstag fertig wird, schon Ertrag bringt (eine Regel für beides).
 * WARUM Schlachten nach dem Marsch: Die Begegnung prüft die Annäherung zwischen Tagesanfang und Tagesende.
 * WARUM Belagerung nach den Schlachten: Ein Entsatzheer, das am Sturmtag ankommt, kämpft zuerst; verlieren die
 *           Belagerer, wird nicht mehr gestürmt.
 * WARUM Einnahme vor der Buchung: Eine Burg, die am Buchungstag fällt, bringt dem Eroberer schon ihren (gekürzten)
 *           Ertrag — dieselbe Regel wie beim Bau.
 * WARUM Desertion nach der Buchung: Erst die Buchung zeigt, ob das Gold durch den Sold negativ wurde.
 * WARUM danach noch einmal aufheben: Löst die Desertion einen Belagerer auf, endet seine Belagerung am selben Tag
 *           (Runde 7, Entscheidung 3) — sonst stünde einen Tag „Belagert von … 0 Mann“ im Regionsfenster.
 * DEBUG:    `spiel.takt(30)` → eine Monatsbuchung, danach `spiel.zustand.reiche[0].buch.vormonat`
 */
import { TAGE_PRO_MONAT } from '../../data/zeit.js';
import { beendeBauten, bucheMonat } from './wirtschaft.js';
import { desertiere } from './heere.js';
import { beendeAusbildungen, bewegeHeere } from './marsch.js';
import { tagesStart, schlachten } from './schlacht.js';
import { belagerungen, hebeAuf } from './belagerung.js';
import { nimmEin, beendeEingliederungen } from './besitz.js';

/**
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function tick(zustand, karte) {
  zustand.tag += 1;
  beendeBauten(zustand);
  beendeAusbildungen(zustand);
  const start = tagesStart(zustand, karte);
  bewegeHeere(zustand, karte);
  schlachten(zustand, karte, start);
  nimmEin(zustand, karte, belagerungen(zustand, karte));
  beendeEingliederungen(zustand);
  if (zustand.tag % TAGE_PRO_MONAT === 0) {
    bucheMonat(zustand, karte);
    desertiere(zustand);
    hebeAuf(zustand, karte);
  }
}
