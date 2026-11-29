/**
 * heerauswahl.js — gewählte Heere (eins oder mehrere), Teilanzahl, Marschroute und Marsch-Vorschau am Mauszeiger.
 *
 * ZWECK:   Hält die Verdrahtung rund um Heere aus main.js heraus: welche Heere gewählt sind (Rahmen, Klick), wie viele
 *          Mann beim nächsten Rechtsklick abgeteilt werden, welche Route und Vorschau die Karte zeigt und was das HUD
 *          als Marsch-Hinweis sieht. Baut die Marschbefehle, die Vorschau und Rechtsklick gleichermaßen benutzen.
 * LIEFERT: erstelleHeerauswahl({ karte, zustand, ansicht }) → { heere, gewaehlt, teilung, waehle(id), waehleListe(ids,
 *          hinzu), pruefe(), setzeTeilung(anzahl), befehlFuer(zelle, strg), befehleFuer(zelle, strg), nachBefehl(b, e),
 *          aktualisiere(zelle, strg, veraltet, jetzt) → marsch | null }
 *          marsch = { zelle, region, zielHolding, tage, grund, anhaengen, anzahl, belagern (Region | −1),
 *          belagerungTage, angreifen (Heer-ID | −1) } — die drei letzten aus marschVorschau (Runde 6)
 *          marsch = { zelle, region, zielHolding, tage, grund, anhaengen, anzahl, belagern, belagerungTage, angreifen }
 * LIEST:   src/sim/abfragen-heere.js (heerInfo, marschVorschau, holdingAnZelle), data/heere.js (SCHAR_MANN) — nur lesen
 * REGEL:   PROJEKT.md §9 „Heere“, Runde 4 Entscheidungen 1/6/9, Runde 5 Entscheidung 3. `heere` ist sortiert, das
 *          erste ist das Hauptheer (Route, Vorschau, Fenster). Ein Befehl je Heer, jeder für sich. Teilanzahl nur bei
 *          genau einem Heer; zurückgesetzt bei jeder neuen Auswahl und nach dem Abteilen (dann ist der Teil gewählt).
 *          Route nur bei Wechsel von Heer, Spieltag oder nach einem Befehl; Vorschau zusätzlich bei Wechsel von
 *          Zielzelle, Strg oder Teilanzahl — NIE je Bild.
 * WARUM Drossel: Die Vorschau sucht je Zielzelle einen Weg (Median 0,07 ms, schlimmstes Reich bis 12 ms). Fern wechselt
 *          die Zelle alle ~2 Bildpunkte → höchstens eine Suche je VORSCHAU_ABSTAND_MS; ruht die Maus, holt das nächste
 *          Bild die ausstehende Suche nach.
 * DEBUG:   spiel.heerauswahl.heere · spiel.heerauswahl.befehleFuer(zelle, true)
 */
import { heerInfo, marschVorschau, holdingAnZelle } from './sim/abfragen-heere.js';
import { SCHAR_MANN } from '../data/heere.js';

/** ms: frühestens so lange nach der letzten Vorschau-Suche die nächste (Drossel, siehe Kopf). */
export const VORSCHAU_ABSTAND_MS = 50;
/** Leere Auswahl (eingefroren, damit niemand sie verändert). */
const KEINE = Object.freeze([]);

/**
 * @param {{ karte: any, zustand: any, ansicht: any }} teile
 */
export function erstelleHeerauswahl({ karte, zustand, ansicht }) {
  const stand = {
    /** @type {readonly number[]} gewählte Heere, sortiert; neues Array nur bei Änderung */
    heere: KEINE,
    /** Mann, die mit dem nächsten Rechtsklick abgeteilt werden (0 = ganzes Heer) */
    teilung: 0,
    routeHeer: -2, routeTag: -2,
    vorschauHeer: -2, vorschauZelle: -2, vorschauStrg: false, vorschauTag: -2, vorschauTeilung: -1,
    letzteSuche: -Infinity,
    /** @type {null | { zelle: number, region: number, zielHolding: number, tage: number,
     *   grund: { code: string, text: string } | null, anhaengen: boolean, anzahl: number,
     *   belagern: number, belagerungTage: number, angreifen: number }} */
    marsch: null,
  };

  /** Neue Auswahl übernehmen: Karte informieren, Teilung zurück, Route neu. */
  function setze(liste) {
    stand.heere = liste.length ? Object.freeze([...new Set(liste)].sort((a, b) => a - b)) : KEINE;
    stand.teilung = 0;
    stand.routeHeer = -2;
    ansicht.waehleHeere(stand.heere);
  }

  /** Marschbefehl für ein Heer zur Zielzelle (mit Strg: anhängen; Teilanzahl nur beim Hauptheer). */
  function befehlFuerHeer(heer, zelle, strg) {
    /** @type {{ art: string, reich: number, heer: number, zelle: number, anhaengen?: boolean, anzahl?: number }} */
    const b = { art: 'MARSCHIEREN', reich: zustand.spieler, heer, zelle };
    if (strg) b.anhaengen = true;
    if (stand.teilung > 0 && stand.heere.length === 1) b.anzahl = stand.teilung;
    return b;
  }

  function befehlFuer(zelle, strg) {
    return stand.heere.length && zelle >= 0 ? befehlFuerHeer(stand.heere[0], zelle, strg) : null;
  }

  /** Vorschau zur Zielzelle für das Hauptheer rechnen und zeigen. @returns {typeof stand.marsch} */
  function vorschauRechnen(info, zelle, strg) {
    if (!info || info.reich !== zustand.spieler || zelle < 0) { ansicht.zeigeVorschau(null); return null; }
    const b = befehlFuer(zelle, strg);
    const v = marschVorschau(zustand, karte, b);
    if (v.grund && v.grund.code === 'SCHON_DA') { ansicht.zeigeVorschau(null); return null; }
    ansicht.zeigeVorschau(!v.grund && v.pfad ? v.pfad : null, info.reich);
    return {
      zelle, region: karte.region[zelle], zielHolding: holdingAnZelle(karte, zelle), tage: v.tage, grund: v.grund,
      anhaengen: strg && info.lage === 'marsch', anzahl: b.anzahl ?? 0,
      // Krieg (Runde 6): Burg des Feindes = belagern (Tage bis zur Belagerungszelle), Heer des Feindes = angreifen
      belagern: v.belagern, belagerungTage: v.belagerungTage, angreifen: v.angreifen,
    };
  }

  return {
    get heere() { return stand.heere; },
    get gewaehlt() { return stand.heere.length ? stand.heere[0] : -1; },
    get teilung() { return stand.teilung; },
    /** Genau ein Heer wählen (−1 = keins). */
    waehle(id) { setze(id >= 0 ? [id] : []); },
    /** Mehrere wählen (Rahmen); `hinzu` = zur bisherigen Auswahl. */
    waehleListe(ids, hinzu) { setze(hinzu ? [...stand.heere, ...ids] : ids); },
    /** Aufgegangene Heere (zusammengelegt) aus der Auswahl nehmen. Nur bei neuem Tag/nach Befehlen. */
    pruefe() {
      const da = stand.heere.filter((id) => heerInfo(zustand, karte, id));
      if (da.length !== stand.heere.length) setze(da);
    },
    /**
     * Teilanzahl setzen (Mann, 0 = aus). Nur bei genau einem eigenen, stehenden Heer; gekappt auf ganze Scharen
     * zwischen einer Schar und Stärke − eine Schar.
     */
    setzeTeilung(anzahl) {
      const info = stand.heere.length === 1 ? heerInfo(zustand, karte, stand.heere[0]) : null;
      const hoechstens = info && info.reich === zustand.spieler && info.lage !== 'marsch' ? info.staerke - SCHAR_MANN : 0;
      const scharen = Math.floor(anzahl / SCHAR_MANN) * SCHAR_MANN;
      stand.teilung = hoechstens >= SCHAR_MANN ? Math.max(0, Math.min(hoechstens, scharen)) : 0;
    },
    befehlFuer,
    /** Ein Befehl je gewähltem Heer (ID-Reihenfolge) für einen Rechtsklick. @returns {object[]} */
    befehleFuer(zelle, strg) {
      return zelle >= 0 ? stand.heere.map((h) => befehlFuerHeer(h, zelle, strg)) : [];
    },
    /** Nach einem erfolgreichen Abteilen ist der abgeteilte Teil gewählt; sonst bleibt die Auswahl, Teilung aus. */
    nachBefehl(b, ergebnis) {
      if (!ergebnis.ok) return;
      if (b.anzahl !== undefined && ergebnis.heer !== undefined && ergebnis.heer !== b.heer) setze([ergebnis.heer]);
      else stand.teilung = 0;
    },
    /**
     * Route, Vorschau und Marsch-Hinweis auf den Stand bringen (Schlüssel und Drossel: siehe Kopf).
     * @param {number} zelle Zielzelle unter der Maus nach Heer → Burg → Feld (−1 = keine)
     * @param {boolean} strg @param {boolean} veraltet @param {number} jetzt ms
     */
    aktualisiere(zelle, strg, veraltet, jetzt) {
      const heer = stand.heere.length ? stand.heere[0] : -1;
      const neuRoute = veraltet || heer !== stand.routeHeer || zustand.tag !== stand.routeTag;
      const neuVorschau = neuRoute || heer !== stand.vorschauHeer || zelle !== stand.vorschauZelle
        || strg !== stand.vorschauStrg || zustand.tag !== stand.vorschauTag || stand.teilung !== stand.vorschauTeilung;
      if (!neuVorschau) return stand.marsch;
      if (!neuRoute && jetzt - stand.letzteSuche < VORSCHAU_ABSTAND_MS) return stand.marsch;
      const info = heer >= 0 ? heerInfo(zustand, karte, heer) : null;
      if (neuRoute) { stand.routeHeer = heer; stand.routeTag = zustand.tag; ansicht.zeigeRoute(info ? heer : -1); }
      stand.vorschauHeer = heer; stand.vorschauZelle = zelle; stand.vorschauStrg = strg; stand.vorschauTag = zustand.tag;
      stand.vorschauTeilung = stand.teilung;
      stand.letzteSuche = jetzt;
      stand.marsch = vorschauRechnen(info, zelle, strg);
      return stand.marsch;
    },
  };
}
