/**
 * heere.js — Grundbausteine der Heere: finden, Ort setzen, anlegen, stationieren, entfernen; Sold, Startheer, Desertion.
 *
 * ZWECK:    Die kleinen Regeln, die Tick-Systeme (marsch.js, heimkehr.js, schlacht.js, belagerung.js), Befehle
 *           (befehle-heere.js) und Abfragen (abfragen-heere.js) gemeinsam nutzen.
 * LIEST:    zustand.heere, zustand.besitz, zustand.reiche[].gold, data/heere.js
 * SCHREIBT: zustand.heere, zustand.naechsteHeerId (Gold nie — Sold bucht wirtschaft.js)
 * LIEFERT:  heerNachId · garnison · lagerHeer · holdingAnZelle · heerZelle · setzeOrt · neuesHeer · entferne
 *           · stationiere · soldHeer · soldReich · startheerStaerke · desertiere(zustand)
 * REGEL:    Protokoll Runde 4, Entscheidungen 2–4; Runde 7, Entscheidung 6 (Marsch und Heimkehr in eigenen Dateien).
 *           Heer = { id, reich, staerke, region, lager, marsch }: genau eins ist gesetzt — region ≥ 0 (Garnison dieser
 *           Holding), lager ≥ 0 (Zelle auf freiem Feld) oder marsch. Nur setzeOrt() schreibt diese drei Felder. Die
 *           Zelle eines Heers steht nicht doppelt im Heer: heerZelle() ist die EINE Ortsregel. Eine Holding als Ort =
 *           ihre Hauptort-Zelle (holdingAnZelle, die EINE Regel dafür). Höchstens ein Lager je Reich und Zelle (die
 *           Ankunft legt zusammen, marsch.js). IDs fest und fortlaufend (naechsteHeerId), nie wiederverwendet.
 * DEBUG:    `spiel.zustand.heere`
 */
import { SCHAR_MANN, SOLD_JE_SCHAR, STARTHEER, DESERTION_PROZENT } from '../../data/heere.js';

/** Prozentangaben in data/heere.js beziehen sich auf 100. */
const PROZENT = 100;

/**
 * @typedef {Object} Marsch
 * @property {number[]} pfad       Zellen vom Start bis zum Ziel (Ziel = letzte Zelle)
 * @property {number} schritt      Index der Zelle in `pfad`, auf der das Heer gerade steht
 * @property {number} punkte       Marschpunkte (Meter), die es seit pfad[schritt] schon gegangen ist
 * @property {number[]} wegpunkte  Indizes der Zwischenhalte in `pfad`, aufsteigend, alle < pfad.length − 1
 */

/**
 * @typedef {Object} Heer
 * @property {number} id @property {number} reich
 * @property {number} staerke  Mann, Vielfaches von SCHAR_MANN
 * @property {number} region   Regions-ID der Garnison oder −1
 * @property {number} lager    Zelle des Feldlagers oder −1
 * @property {Marsch|null} marsch
 * @property {number} schutzBis  bis zu diesem Tag (eingeschlossen) kämpft das Heer nicht (nach einem Rückzug), sonst −1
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

/**
 * Die EINE Regel „steht hier eine Holding?“: Region, deren Hauptort auf dieser Zelle liegt, sonst −1.
 * HUD und Grafik rechnen das nie selbst (Runde 4, Entscheidung 1).
 * @param {import('./karte/erzeugen.js').Karte} karte @param {number} zelle
 * @returns {number} Regions-ID oder −1
 */
export function holdingAnZelle(karte, zelle) {
  if (!Number.isInteger(zelle) || zelle < 0 || zelle >= karte.land.length || !karte.land[zelle]) return -1;
  const region = karte.region[zelle];
  return region >= 0 && karte.regionen[region].zelle === zelle ? region : -1;
}

/** Zelle, auf der das Heer steht — die EINE Ortsregel. @param {Heer} heer @returns {number} */
export function heerZelle(karte, heer) {
  if (heer.marsch) return heer.marsch.pfad[heer.marsch.schritt];
  return heer.lager >= 0 ? heer.lager : karte.regionen[heer.region].zelle;
}

/**
 * Der EINE Setter für den Ort eines Heers: genau eins von region ≥ 0, lager ≥ 0, marsch ist gesetzt.
 * WARUM ein Setter: Drei Felder für einen Zustand vertragen kein „vergessen zurückzusetzen“ — hier wirft es sofort.
 * @param {Heer} heer @param {number} region @param {number} lager @param {Marsch|null} marsch
 */
export function setzeOrt(heer, region, lager, marsch) {
  const gesetzt = (region >= 0 ? 1 : 0) + (lager >= 0 ? 1 : 0) + (marsch ? 1 : 0);
  if (gesetzt !== 1) throw new Error(`setzeOrt: Heer ${heer.id} braucht genau einen Ort (region ${region}, lager ${lager}, marsch ${!!marsch})`);
  heer.region = region;
  heer.lager = lager;
  heer.marsch = marsch;
}

/**
 * Legt ein Heer an (nächste freie ID) und hängt es hinten an — die Liste bleibt nach ID sortiert.
 * @returns {Heer}
 */
export function neuesHeer(zustand, reich, staerke, region, lager, marsch) {
  const heer = { id: zustand.naechsteHeerId, reich, staerke, region: -1, lager: -1, marsch: null, schutzBis: -1 };
  setzeOrt(heer, region, lager, marsch);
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

// ── Ort ändern ─────

/** Entfernt ein Heer aus der Liste (Reihenfolge der übrigen bleibt). */
export function entferne(zustand, heer) {
  zustand.heere.splice(zustand.heere.indexOf(heer), 1);
}

/**
 * Stationiert ein Heer in einer eigenen Holding: zur Garnison dazu (die Garnison behält ihre ID) oder als Garnison.
 * WARUM werfen bei fremder Holding: Eine Garnison steht nur in eigenen Burgen (Belagerer lagern davor, Runde 6,
 * Entscheidung 1) — sonst wäre ein Heer still in eine Feindburg gezogen.
 * @param {Heer} heer @param {number} region
 * @returns {Heer} das Heer, das danach dort steht
 */
export function stationiere(zustand, heer, region) {
  if (zustand.besitz[region] !== heer.reich) throw new Error(`stationiere: Region ${region} gehört nicht Reich ${heer.reich}`);
  const da = garnison(zustand, heer.reich, region);
  if (da && da !== heer) {
    da.staerke += heer.staerke;
    entferne(zustand, heer);
    return da;
  }
  setzeOrt(heer, region, -1, null);
  heer.schutzBis = -1;
  return heer;
}

/** Das Heer eines Reichs, das auf dieser Zelle im Feldlager steht. @returns {Heer|undefined} */
export function lagerHeer(zustand, reich, zelle) {
  return zustand.heere.find((h) => h.reich === reich && h.lager === zelle);
}

// ── Desertion ─────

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
