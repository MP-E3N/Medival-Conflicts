/**
 * heerauswahl.js — gewähltes Heer, Marschroute mit Wegpunkten und Marsch-Vorschau am Mauszeiger.
 *
 * ZWECK:   Hält die Verdrahtung rund um Heere aus main.js heraus: welches Heer gewählt ist, welche Route die Karte
 *          zeigt (laufender Marsch mit Wegpunkten), welche Vorschau dazu (zur Zielzelle unter der Maus, mit Strg ab dem
 *          letzten Wegpunkt) und was das HUD als Marsch-Hinweis sieht. Baut den EINEN Marschbefehl, den Vorschau und
 *          Rechtsklick gleichermaßen benutzen.
 * LIEFERT: erstelleHeerauswahl({ karte, zustand, ansicht }) → { gewaehlt, waehle(id), pruefe(),
 *          befehlFuer(zelle, strg) → Befehl | null, aktualisiere(zelle, strg, veraltet, jetzt) → marsch | null }
 * LIEST:   src/sim/abfragen-heere.js (heerInfo, marschVorschau, holdingAnZelle) — nur lesen
 * REGEL:   PROJEKT.md §9 „Heere“, Runde 4 Entscheidungen 1, 6 und 9. Route nur bei Wechsel von Heer, Spieltag oder nach
 *          einem Befehl; Vorschau zusätzlich bei Wechsel von Zielzelle oder Strg — NIE je Bild.
 *          `marsch` = { zelle, region (−1 = Meer), zielHolding (−1 = Feld), tage, grund, anhaengen } ist nur bei einer
 *          neuen Rechnung ein neues Objekt (das HUD schreibt dann neu).
 * WARUM Drossel: Die Vorschau sucht je Zielzelle einen Weg (Median 0,07 ms, schlimmstes Reich bis 8 ms, Frühwarnung
 *          Runde 4). Fern wechselt die Zelle alle ~2 Bildpunkte → höchstens eine Suche je VORSCHAU_ABSTAND_MS. Ruht die
 *          Maus, holt das nächste Bild die ausstehende Suche nach (der alte Schlüssel bleibt bis dahin stehen).
 * DEBUG:   spiel.heerauswahl.gewaehlt · spiel.heerauswahl.befehlFuer(zelle, true)
 */
import { heerInfo, marschVorschau, holdingAnZelle } from './sim/abfragen-heere.js';

/** ms: frühestens so lange nach der letzten Vorschau-Suche die nächste (Drossel, siehe Kopf). */
const VORSCHAU_ABSTAND_MS = 50;

/**
 * @param {{ karte: any, zustand: any, ansicht: any }} teile
 */
export function erstelleHeerauswahl({ karte, zustand, ansicht }) {
  const stand = {
    gewaehlt: -1,
    /** Route zuletzt gezeigt für: Heer, Spieltag (−2 = neu zeigen) */
    routeHeer: -2, routeTag: -2,
    /** Vorschau zuletzt gerechnet für: Heer, Zielzelle, Strg, Spieltag */
    vorschauHeer: -2, vorschauZelle: -2, vorschauStrg: false, vorschauTag: -2,
    /** Zeitpunkt der letzten Vorschau-Suche (ms, aus main.js) */
    letzteSuche: -Infinity,
    /** @type {null | { zelle: number, region: number, zielHolding: number, tage: number,
     *   grund: { code: string, text: string } | null, anhaengen: boolean }} */
    marsch: null,
  };

  /** Zellen → Weltpunkte [x, z, …] ab Index `ab` (nur bei Routenwechsel, nicht je Bild). */
  function punkteAus(zellen, ab) {
    const punkte = [];
    for (let i = ab; i < zellen.length; i++) { const p = karte.zelleZuWelt(zellen[i]); punkte.push(p.x, p.z); }
    return punkte;
  }

  /** Laufenden Marsch des Heers zeigen (oder keinen). */
  function routeZeigen(info) {
    // WARUM ab der zweiten Zelle: Die erste liegt schon hinter dem Heer — sonst bliebe ein Stummel nach hinten.
    if (!info || info.pfad.length <= 2) { ansicht.zeigeRoute(null); return; }
    ansicht.zeigeRoute(punkteAus(info.pfad, 1), { wegpunkte: punkteAus(info.wegpunkte, 0) });
  }

  /** Der Marschbefehl für Zielzelle + Strg (eine Stelle für Vorschau und Rechtsklick). */
  function befehlFuer(zelle, strg) {
    if (stand.gewaehlt < 0 || zelle < 0) return null;
    /** @type {{ art: string, reich: number, heer: number, zelle: number, anhaengen?: boolean }} */
    const b = { art: 'MARSCHIEREN', reich: zustand.spieler, heer: stand.gewaehlt, zelle };
    if (strg) b.anhaengen = true;
    return b;
  }

  /** Vorschau zur Zielzelle rechnen und zeigen. @returns {typeof stand.marsch} */
  function vorschauRechnen(info, zelle, strg) {
    if (!info || info.reich !== zustand.spieler || zelle < 0) { ansicht.zeigeVorschau(null); return null; }
    const v = marschVorschau(zustand, karte, befehlFuer(zelle, strg));
    // Maus auf dem eigenen Standort/Ziel: kein Hinweis, keine Linie (wie M2).
    if (v.grund && v.grund.code === 'SCHON_DA') { ansicht.zeigeVorschau(null); return null; }
    ansicht.zeigeVorschau(!v.grund && v.pfad ? punkteAus(v.pfad, 0) : null);
    return {
      zelle, region: karte.region[zelle], zielHolding: holdingAnZelle(karte, zelle), tage: v.tage, grund: v.grund,
      anhaengen: strg && info.lage === 'marsch',
    };
  }

  return {
    get gewaehlt() { return stand.gewaehlt; },
    /** Heer wählen (−1 = keins). Erzwingt neues Rechnen von Route und Vorschau. */
    waehle(id) { stand.gewaehlt = id; stand.routeHeer = -2; ansicht.waehleHeer(id); },
    /** Ist das gewählte Heer noch da? (Bei Ankunft kann es in einem anderen aufgehen.) Nur bei neuem Tag/nach Befehlen. */
    pruefe() {
      if (stand.gewaehlt >= 0 && !heerInfo(zustand, karte, stand.gewaehlt)) this.waehle(-1);
    },
    befehlFuer,
    /**
     * Route, Vorschau und Marsch-Hinweis auf den Stand bringen (Schlüssel und Drossel: siehe Kopf).
     * @param {number} zelle Zielzelle unter der Maus nach Heer → Burg → Feld (−1 = keine)
     * @param {boolean} strg Strg gehalten (Vorschau ab dem letzten Wegpunkt)
     * @param {boolean} veraltet nach einem Befehl oder an einem neuen Spieltag
     * @param {number} jetzt ms (performance.now() aus main.js)
     */
    aktualisiere(zelle, strg, veraltet, jetzt) {
      const heer = stand.gewaehlt;
      const neuRoute = veraltet || heer !== stand.routeHeer || zustand.tag !== stand.routeTag;
      const neuVorschau = neuRoute || heer !== stand.vorschauHeer || zelle !== stand.vorschauZelle
        || strg !== stand.vorschauStrg || zustand.tag !== stand.vorschauTag;
      if (!neuVorschau) return stand.marsch;
      // Gedrosselt: Schlüssel bleibt alt → ein späteres Bild holt die Suche nach (Route und Tag gehen immer sofort).
      if (!neuRoute && jetzt - stand.letzteSuche < VORSCHAU_ABSTAND_MS) return stand.marsch;
      const info = heer >= 0 ? heerInfo(zustand, karte, heer) : null;
      if (neuRoute) { stand.routeHeer = heer; stand.routeTag = zustand.tag; routeZeigen(info); }
      stand.vorschauHeer = heer; stand.vorschauZelle = zelle; stand.vorschauStrg = strg; stand.vorschauTag = zustand.tag;
      stand.letzteSuche = jetzt;
      stand.marsch = vorschauRechnen(info, zelle, strg);
      return stand.marsch;
    },
  };
}
