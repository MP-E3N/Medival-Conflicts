/**
 * heere.js — die Systeme der Heere im Tageslauf: Ausbildung fertig, Marsch, Ankunft, Desertion; dazu Grundbausteine.
 *
 * ZWECK:    tick.js ruft die Systeme in fester Reihenfolge auf. Befehle (befehle-heere.js) und Abfragen
 *           (abfragen-heere.js) nutzen dieselben Bausteine — so bewegt der Tick ein Heer genau so, wie die Anzeige es
 *           vorhersagt (gehe).
 * LIEST:    zustand.heere, zustand.holdings[].ausbildung, zustand.besitz, zustand.reiche[].gold, data/heere.js
 * SCHREIBT: zustand.heere, zustand.naechsteHeerId, zustand.holdings[].ausbildung (Gold nie — Sold bucht wirtschaft.js)
 * LIEFERT:  heerNachId · garnison · heerZelle · neuesHeer · soldHeer · soldReich · startheerStaerke · gehe
 *           beendeAusbildungen(zustand) · bewegeHeere(zustand, karte) · desertiere(zustand)
 * REGEL:    Protokoll Runde 3, Entscheidung 3. Heer = { id, reich, staerke, region, marsch }: region ≥ 0 heißt
 *           stationiert (Garnison dieser Holding), dann ist marsch null; unterwegs ist region −1 und marsch gesetzt.
 *           Die Zelle steht nicht im Heer (sonst zwei Wahrheiten): stationiert = Hauptort-Zelle, unterwegs =
 *           marsch.pfad[marsch.schritt]. Ankunft in einer Holding mit eigener Garnison → zusammengelegt (die Garnison
 *           behält ihre ID). IDs fest und fortlaufend (naechsteHeerId), nie wiederverwendet.
 * DEBUG:    `spiel.zustand.heere` · `spiel.zustand.holdings.filter((h) => h.ausbildung)`
 */
import { SCHAR_MANN, SOLD_JE_SCHAR, STARTHEER, DESERTION_PROZENT, MARSCH } from '../../data/heere.js';
import { schrittKosten } from './wege.js';

/** Prozentangaben in data/heere.js beziehen sich auf 100. */
const PROZENT = 100;

/**
 * @typedef {Object} Marsch
 * @property {number} ziel     Regions-ID der Ziel-Holding
 * @property {number[]} pfad   Zellen vom Start bis zur Hauptort-Zelle des Ziels
 * @property {number} schritt  Index der Zelle in `pfad`, auf der das Heer gerade steht
 * @property {number} punkte   Marschpunkte (Meter), die es seit pfad[schritt] schon gegangen ist
 */

/**
 * @typedef {Object} Heer
 * @property {number} id @property {number} reich
 * @property {number} staerke  Mann, Vielfaches von SCHAR_MANN
 * @property {number} region   Regions-ID (stationiert) oder −1 (unterwegs)
 * @property {Marsch|null} marsch
 */

// ── Grundbausteine ─────

/** @returns {Heer|undefined} */
export function heerNachId(zustand, id) {
  return zustand.heere.find((h) => h.id === id);
}

/** Die stationierte Garnison eines Reichs in einer Holding. @returns {Heer|undefined} */
export function garnison(zustand, reich, region) {
  return zustand.heere.find((h) => h.reich === reich && h.region === region);
}

/** Zelle, auf der das Heer steht. @param {Heer} heer @returns {number} */
export function heerZelle(karte, heer) {
  return heer.marsch ? heer.marsch.pfad[heer.marsch.schritt] : karte.regionen[heer.region].zelle;
}

/**
 * Legt ein Heer an (nächste freie ID) und hängt es hinten an — die Liste bleibt nach ID sortiert.
 * @returns {Heer}
 */
export function neuesHeer(zustand, reich, staerke, region, marsch) {
  const heer = { id: zustand.naechsteHeerId, reich, staerke, region, marsch };
  zustand.naechsteHeerId += 1;
  zustand.heere.push(heer);
  return heer;
}

/** @param {number} staerke Mann @returns {number} Sold in Gold je Monat */
export function soldHeer(staerke) {
  return (staerke / SCHAR_MANN) * SOLD_JE_SCHAR;
}

/** @returns {number} Sold aller Heere eines Reichs in Gold je Monat */
export function soldReich(zustand, reich) {
  let summe = 0;
  for (const h of zustand.heere) if (h.reich === reich) summe += soldHeer(h.staerke);
  return summe;
}

/** Startheer: Mann je Gold Monatseinnahmen, auf Scharen gerundet, mindestens eine Schar. @returns {number} */
export function startheerStaerke(einnahmen) {
  return Math.max(STARTHEER.mindestMann, Math.round((einnahmen * STARTHEER.mannJeGold) / SCHAR_MANN) * SCHAR_MANN);
}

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
  else neuesHeer(zustand, reich, anzahl, region, null);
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

/** Entfernt ein Heer aus der Liste (Reihenfolge der übrigen bleibt). */
function entferne(zustand, heer) {
  zustand.heere.splice(zustand.heere.indexOf(heer), 1);
}

/**
 * Jedes Heer im Marsch geht einen Tag weiter (Tempo aus data/heere.js); am Ziel ist es stationiert.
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
    if (m.schritt < m.pfad.length - 1) continue;
    const da = garnison(zustand, heer.reich, m.ziel);
    if (da) {
      da.staerke += heer.staerke;
      entferne(zustand, heer);
    } else {
      heer.region = m.ziel;
      heer.marsch = null;
    }
  }
}

/**
 * Schulden: Jedes Heer eines Reichs mit Gold < 0 verliert DESERTION_PROZENT (abgerundet auf Scharen, mindestens
 * eine Schar). Ein Heer ohne Mann löst sich auf. Ohne Zufall.
 * REGEL: nach der Monatsbuchung (tick.js). Laufende Ausbildungen sind bezahlt und bleiben.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 */
export function desertiere(zustand) {
  for (const heer of [...zustand.heere]) {
    if (zustand.reiche[heer.reich].gold >= 0) continue;
    const scharen = Math.floor((heer.staerke * DESERTION_PROZENT) / PROZENT / SCHAR_MANN);
    heer.staerke -= Math.max(1, scharen) * SCHAR_MANN;
    if (heer.staerke <= 0) entferne(zustand, heer);
  }
}
