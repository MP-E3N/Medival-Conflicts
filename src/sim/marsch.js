/**
 * marsch.js — die Heere im Tageslauf: Ausbildung fertig, Marsch eines Tages, Ankunft; dazu DAS Marschgesetz gehe().
 *
 * ZWECK:    tick.js ruft beendeAusbildungen und bewegeHeere in fester Reihenfolge. Abfragen (abfragen-heere.js) rechnen
 *           mit derselben gehe() — so bewegt der Tick ein Heer genau so, wie die Anzeige es vorhersagt.
 * LIEST:    zustand.heere, zustand.holdings[].ausbildung, zustand.besitz, karte, data/heere.js (MARSCH)
 * SCHREIBT: zustand.heere (über die Bausteine in heere.js), zustand.holdings[].ausbildung
 * LIEFERT:  gehe(karte, pfad, schritt, punkte, ziel) · beendeAusbildungen(zustand) · bewegeHeere(zustand, karte)
 * REGEL:    Protokoll Runde 4, Entscheidungen 2–4; Runde 7, Entscheidung 6 (aus heere.js herausgelöst).
 *           Ankunft (nur am Ende des Pfads; Zwischenhalte sind kein Halt): Hauptort-Zelle → Garnison, sonst Lager;
 *           steht dort schon ein eigenes Heer → zusammengelegt (das stehende behält seine ID). Ausbildung landet nur
 *           in der Garnison. Ein Lager liegt deshalb nie auf einer Hauptort-Zelle; Meer und nicht begehbares Land
 *           verbietet der Befehl.
 * DEBUG:    `spiel.zustand.heere.filter((h) => h.marsch)` · `spiel.zustand.holdings.filter((h) => h.ausbildung)`
 */
import { MARSCH } from '../../data/heere.js';
import { schrittKosten } from './wegkosten.js';
import { garnison, neuesHeer, holdingAnZelle, stationiere, lagerHeer, setzeOrt, entferne } from './heere.js';

/**
 * Geht vom Stand (schritt, punkte) so weit den Pfad entlang, wie die Punkte reichen — DAS Marschgesetz.
 * Tick, Ankunftstag, Tagesweg und heerPosition rechnen alle hiermit.
 * @param {number[]} pfad @param {number} schritt @param {number} punkte
 * @param {{ schritt: number, punkte: number }} ziel bekommt den neuen Stand (keine neuen Objekte)
 * @returns {{ schritt: number, punkte: number }} ziel
 */
export function gehe(karte, pfad, schritt, punkte, ziel) {
  let s = schritt;
  let p = punkte;
  while (s < pfad.length - 1) {
    const kosten = schrittKosten(karte, pfad[s], pfad[s + 1]);
    if (p < kosten) break;
    p -= kosten;
    s++;
  }
  ziel.schritt = s;
  ziel.punkte = p;
  return ziel;
}

// ── Systeme im Tick ─────

/** Truppen zur Garnison des Besitzers; gibt es keine, entsteht ein neues Heer in der Holding. */
function verstaerke(zustand, reich, region, anzahl) {
  const da = garnison(zustand, reich, region);
  if (da) da.staerke += anzahl;
  else neuesHeer(zustand, reich, anzahl, region, -1, null);
}

/**
 * Stellt jede Ausbildung fertig, deren fertigTag erreicht ist (Holdings in ID-Reihenfolge → feste Heer-IDs).
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 */
export function beendeAusbildungen(zustand) {
  zustand.holdings.forEach((holding, id) => {
    if (holding.ausbildung && zustand.tag >= holding.ausbildung.fertigTag) {
      verstaerke(zustand, zustand.besitz[id], id, holding.ausbildung.anzahl);
      holding.ausbildung = null;
    }
  });
}

/**
 * Ankunft am Ende des Pfads: Hauptort-Zelle → Garnison der Holding, sonst Feldlager. Steht dort schon ein eigenes
 * Heer (Garnison bzw. Lager), wird zusammengelegt und das stehende Heer behält seine ID (Runde 4, Entscheidung 4).
 * @param {import('./heere.js').Heer} heer im Marsch, steht auf der letzten Zelle
 */
function komme(zustand, karte, heer) {
  const ende = heer.marsch.pfad[heer.marsch.pfad.length - 1];
  const region = holdingAnZelle(karte, ende);
  if (region >= 0) {
    stationiere(zustand, heer, region);
    return;
  }
  const da = lagerHeer(zustand, heer.reich, ende);
  if (da) {
    da.staerke += heer.staerke;
    entferne(zustand, heer);
  } else setzeOrt(heer, -1, ende, null);
}

/**
 * Jedes Heer im Marsch geht einen Tag weiter (Tempo aus data/heere.js); am Ziel kommt es an (komme).
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function bewegeHeere(zustand, karte) {
  const stand = { schritt: 0, punkte: 0 };
  for (const heer of [...zustand.heere]) { // Kopie: eine Ankunft kann ein Heer entfernen
    const m = heer.marsch;
    if (!m) continue;
    gehe(karte, m.pfad, m.schritt, m.punkte + MARSCH.tempoMeter, stand);
    m.schritt = stand.schritt;
    m.punkte = stand.punkte;
    if (m.schritt >= m.pfad.length - 1) komme(zustand, karte, heer);
  }
}
