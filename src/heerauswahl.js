/**
 * heerauswahl.js — gewähltes Heer, Marschroute und Marsch-Vorschau am Mauszeiger.
 *
 * ZWECK:   Hält die Verdrahtung rund um Heere aus main.js heraus: welches Heer gewählt ist, welche Route die Karte
 *          zeigt (laufender Marsch oder Vorschau zur Region unter der Maus) und was das HUD als Marsch-Hinweis sieht.
 * LIEFERT: erstelleHeerauswahl({ karte, zustand, ansicht }) → { gewaehlt, waehle(id), pruefe(), aktualisiere(ueber,
 *          veraltet) → marsch | null, zielFuer(region) → Befehl | null }
 * LIEST:   src/sim/abfragen-heere.js (heerInfo, marschVorschau) — nur lesen
 * REGEL:   PROJEKT.md §9 „Heere“. Abfragen legen Objekte an und suchen Wege → nur bei Wechsel von Heer, Ziel,
 *          Spieltag oder nach einem Befehl, NIE je Bild (Entscheidung 2, Runde 3).
 * DEBUG:   spiel.heerauswahl.gewaehlt
 */
import { heerInfo, marschVorschau } from './sim/abfragen-heere.js';

/**
 * @param {{ karte: any, zustand: any, ansicht: any }} teile
 */
export function erstelleHeerauswahl({ karte, zustand, ansicht }) {
  const stand = {
    gewaehlt: -1,
    /** zuletzt gerechnet für: Heer, Region unter der Maus, Spieltag */
    schluesselHeer: -2, schluesselZiel: -2, schluesselTag: -2,
    /** @type {null | { ziel: number, tage: number, grund: { code: string, text: string } | null }} */
    marsch: null,
  };

  /** Zellen → Weltpunkte [x, z, …] für die Route (nur bei Routenwechsel, nicht je Bild). */
  function punkteAus(zellen) {
    const punkte = [];
    for (const c of zellen) { const p = karte.zelleZuWelt(c); punkte.push(p.x, p.z); }
    return punkte;
  }

  return {
    get gewaehlt() { return stand.gewaehlt; },
    /** Heer wählen (−1 = keins). Erzwingt neues Rechnen von Route und Vorschau. */
    waehle(id) { stand.gewaehlt = id; stand.schluesselHeer = -2; ansicht.waehleHeer(id); },
    /** Ist das gewählte Heer noch da? (Bei Ankunft geht es in der Garnison auf.) Nur bei neuem Tag/nach Befehlen. */
    pruefe() {
      if (stand.gewaehlt >= 0 && !heerInfo(zustand, karte, stand.gewaehlt)) this.waehle(-1);
    },
    /**
     * Route und Marsch-Hinweis auf den Stand bringen. Rechnet nur, wenn sich Heer, Zielregion oder Tag geändert
     * haben oder `veraltet` (nach einem Befehl) gesetzt ist.
     * @param {number} ueber Region unter der Maus (−1 = keine)
     * @param {boolean} veraltet
     * @returns {null | { ziel: number, tage: number, grund: { code: string, text: string } | null }}
     */
    aktualisiere(ueber, veraltet) {
      const heer = stand.gewaehlt;
      if (!veraltet && heer === stand.schluesselHeer && ueber === stand.schluesselZiel && zustand.tag === stand.schluesselTag) {
        return stand.marsch;
      }
      stand.schluesselHeer = heer; stand.schluesselZiel = ueber; stand.schluesselTag = zustand.tag;
      stand.marsch = null;
      if (heer < 0) { ansicht.zeigeRoute(null); return null; }
      const info = heerInfo(zustand, karte, heer);
      if (!info) { ansicht.zeigeRoute(null); return null; }
      const eigen = info.reich === zustand.spieler;
      // Vorschau nur für eigene Heere und wenn die Maus über einer anderen Region als dem Standort steht.
      if (eigen && ueber >= 0 && ueber !== info.region && ueber !== info.ziel) {
        const v = marschVorschau(zustand, karte, heer, ueber);
        stand.marsch = { ziel: ueber, tage: v.tage, grund: v.grund };
        if (!v.grund && v.pfad) { ansicht.zeigeRoute(punkteAus(v.pfad), true); return stand.marsch; }
      }
      // WARUM ab der zweiten Zelle: Die erste liegt schon hinter dem Heer — sonst bliebe ein Stummel nach hinten.
      ansicht.zeigeRoute(info.pfad.length > 2 ? punkteAus(info.pfad.slice(1)) : null);
      return stand.marsch;
    },
    /**
     * Marschbefehl für einen Rechtsklick auf `region`, falls ein eigenes Heer gewählt ist.
     * @returns {object | null} Befehl für spielerBefehl() oder null
     */
    zielFuer(region) {
      if (stand.gewaehlt < 0 || region < 0) return null;
      return { art: 'MARSCHIEREN', reich: zustand.spieler, heer: stand.gewaehlt, ziel: region };
    },
  };
}
