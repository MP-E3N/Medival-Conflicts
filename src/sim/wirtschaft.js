/**
 * wirtschaft.js — die Systeme der Wirtschaft im Tageslauf: fertige Bauten und die Monatsbuchung.
 *
 * ZWECK:    tick.js ruft beides in fester Reihenfolge auf. Die Zahlen kommen aus abfragen.js, das Gold fließt nur
 *           über buche() (kasse.js) — so bucht die Simulation genau das, was das HUD anzeigt.
 * LIEST:    zustand.holdings, zustand.besitz, zustand.tag, zustand.heere, src/sim/abfragen.js
 * SCHREIBT: zustand.holdings[id].gebaeude/bau; Gold und Kassenbuch über kasse.js
 * LIEFERT:  beendeBauten(zustand) · bucheMonat(zustand, karte)
 * REGEL:    Protokoll Runde 2, Entscheidung 8: Tag + 1 → fertige Bauten → Monatsbuchung, erst buchen, dann den
 *           Monat abschließen. Ein Gebäude, das am Buchungstag fertig wird, zählt in dieser Buchung schon voll.
 *           Ab M2 (Runde 3) bucht jedes Reich nach den Holdings den Sold seiner Heere; das Gold darf dadurch negativ
 *           werden (Folge: Desertion, heere.js). Ab M3 (Runde 6) bucht eine eroberte Region den Abzug ihrer
 *           Eingliederung (Buchungsart „eingliederung“, Betrag aus abfragen.js).
 * DEBUG:    `spiel.zustand.holdings.filter((h) => h.bau)` · Kassenbuch: siehe kasse.js
 */
import { grundertrag, gebaeudeErtrag, ausgabenRegion, eingliederungAbzug } from './abfragen.js';
import { buche, schliesseMonat } from './kasse.js';
import { soldReich } from './heere.js';

/**
 * Stellt jeden Bau fertig, dessen fertigTag erreicht ist.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 */
export function beendeBauten(zustand) {
  for (const holding of zustand.holdings) {
    if (holding.bau && zustand.tag >= holding.bau.fertigTag) {
      holding.gebaeude.push(holding.bau.gebaeude);
      holding.bau = null;
    }
  }
}

/**
 * Monatsende: Jede Holding bringt ihrem Besitzer Grundertrag und Gebäude-Ertrag, ihr Unterhalt wird abgezogen;
 * dann zahlt jedes Reich den Sold. Danach wird der Monat aller Reiche abgeschlossen.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function bucheMonat(zustand, karte) {
  for (let id = 0; id < zustand.holdings.length; id++) {
    const reich = zustand.besitz[id];
    buche(zustand, reich, 'ertrag', grundertrag(zustand, karte, id));
    buche(zustand, reich, 'gebaeude', gebaeudeErtrag(zustand, karte, id));
    buche(zustand, reich, 'unterhalt', -ausgabenRegion(zustand, karte, id));
    buche(zustand, reich, 'eingliederung', -eingliederungAbzug(zustand, karte, id));
  }
  for (let reich = 0; reich < zustand.reiche.length; reich++) buche(zustand, reich, 'sold', -soldReich(zustand, reich));
  schliesseMonat(zustand);
}
