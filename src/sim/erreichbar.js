/**
 * erreichbar.js — vorgemerkte Erreichbarkeit: Zusammenhangskomponenten des begehbaren Landes und Meeres je Maske.
 *
 * ZWECK:    Ein Ziel, zu dem es keinen Weg gibt, kostet die Suche 18–59 ms (sie flutet das ganze Meer). Liegen Start
 *           und Ziel in verschiedenen Komponenten, gibt es sicher keinen Weg → KEIN_WEG ohne Suche (< 0,01 ms).
 * LIEST:    karte (land, region, breite, hoehe), wegkosten.js (gehtFuer, schrittErlaubt, engenVon)
 * SCHREIBT: nichts im Spielstand (Zwischenspeicher je Karte in einer WeakMap)
 * LIEFERT:  komponenten(karte, maske) → Int32Array Vorgänger je Zelle (−1 = nicht begehbar), nur lesen
 *           erreichbar(karte, maske, start, ziel) → boolean (false = sicher kein Weg)
 * REGEL:    Protokoll Runde 6, Entscheidungen 3 und 10 (Lead: rein über komponenten(karte, maske), Schlüssel = Maske).
 *           Schwache Komponenten: zwei Zellen hängen zusammen, wenn ein Schritt in EINE Richtung erlaubt ist.
 * WARUM schwach: Der Diagonalschritt verlangt dasselbe Medium wie die ZIELzelle, ist also nicht immer in beide
 *           Richtungen erlaubt (Frühwarnung Runde 6). Nur mit schwachen Komponenten gilt sicher „verschieden ⇒ kein
 *           Weg“; derselbe Teil ohne Weg bleibt eine (seltene) volle Suche, nie ein falsches KEIN_WEG.
 * WARUM Schlüssel = Maske: Die Vormerkung wird nie ungültig — ändern sich Besitz oder Krieg, ändert sich die Maske
 *           und damit der Schlüssel. Keine Buchführung „wann neu rechnen“, die man vergessen kann.
 * WARUM Meer vorab: Meerzellen sind für jede Maske begehbar und ihre Schritte untereinander hängen nicht von der
 *           Maske ab → die Meeresteile werden einmal je Karte verbunden; je Maske nur noch deren Landzellen.
 * DEBUG:    `erreichbar(spiel.karte, begehbareRegionen(spiel.zustand, 0), start, ziel)`
 */
import { gehtFuer, schrittErlaubt, engenVon } from './wegkosten.js';

/** So viele Masken bleiben gemerkt (je Eintrag 4 Byte × Zellen ≈ 0,7 MB). */
const HOECHSTENS_MASKEN = 8;
/** Die 8 Nachbarn einer Zelle als [dx, dy]. */
const NACHBARN = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * @typedef {Object} Vormerkung
 * @property {Int32Array} meer  Wurzel des Meeresteils je Meerzelle, −1 auf Land
 * @property {Int32Array[]} landJeRegion  Landzellen je Region
 * @property {Map<string, Int32Array>} masken  Schlüssel der Maske → Vorgänger je Zelle (Union-Find)
 */

/** @type {WeakMap<object, Vormerkung>} */
const VORMERKUNGEN = new WeakMap();

/** Wurzel von c mit Pfadhalbierung (ändert nur den Zwischenspeicher). */
function wurzel(vor, c) {
  while (vor[c] !== c) {
    vor[c] = vor[vor[c]];
    c = vor[c];
  }
  return c;
}

/** Verbindet die Teile von a und b; die kleinere Wurzel bleibt (feste Reihenfolge). */
function verbinde(vor, a, b) {
  const wa = wurzel(vor, a);
  const wb = wurzel(vor, b);
  if (wa < wb) vor[wb] = wa;
  else if (wb < wa) vor[wa] = wb;
}

/**
 * Verbindet c mit jedem Nachbarn, zu dem oder von dem ein Schritt erlaubt ist (und über Meerengen).
 * @param {(c: number) => boolean} geht
 */
function verbindeNachbarn(karte, vor, geht, c) {
  const { breite, hoehe } = karte;
  const cx = c % breite;
  const cy = (c - cx) / breite;
  for (const [sx, sy] of NACHBARN) {
    const x = cx + sx;
    const y = cy + sy;
    if (x < 0 || y < 0 || x >= breite || y >= hoehe) continue;
    const n = y * breite + x;
    if (vor[n] < 0) continue; // nicht begehbar
    if (schrittErlaubt(karte, geht, c, n) || schrittErlaubt(karte, geht, n, c)) verbinde(vor, c, n);
  }
  const engen = engenVon(karte, c);
  if (engen) for (const e of engen) if (vor[e.ziel] >= 0) verbinde(vor, c, e.ziel);
}

/** Meeresteile und Landzellen je Region, einmal je Karte. @returns {Vormerkung} */
function vormerkung(karte) {
  let v = VORMERKUNGEN.get(karte);
  if (v) return v;
  const anzahl = karte.land.length;
  const meer = new Int32Array(anzahl).fill(-1);
  for (let c = 0; c < anzahl; c++) if (!karte.land[c]) meer[c] = c;
  const nurMeer = (c) => !karte.land[c];
  for (let c = 0; c < anzahl; c++) if (meer[c] >= 0) verbindeNachbarn(karte, meer, nurMeer, c);
  for (let c = 0; c < anzahl; c++) if (meer[c] >= 0) meer[c] = wurzel(meer, c);
  const listen = karte.regionen.map(() => []);
  for (let c = 0; c < anzahl; c++) if (karte.land[c]) listen[karte.region[c]].push(c);
  v = { meer, landJeRegion: listen.map((l) => Int32Array.from(l)), masken: new Map() };
  VORMERKUNGEN.set(karte, v);
  return v;
}

/**
 * Komponenten für eine Begehbar-Maske (aus begehbareRegionen), gemerkt je Maske.
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {Uint8Array} maske je Region 0/1/2
 * @returns {Int32Array} Vorgänger je Zelle (Union-Find; −1 = nicht begehbar) — nur über erreichbar() lesen
 */
export function komponenten(karte, maske) {
  const v = vormerkung(karte);
  const schluessel = maske.join('');
  let vor = v.masken.get(schluessel);
  if (vor) return vor;
  vor = Int32Array.from(v.meer);
  const geht = gehtFuer(karte, maske);
  const offen = [];
  for (let r = 0; r < maske.length; r++) {
    if (!maske[r]) continue;
    for (const c of v.landJeRegion[r]) {
      if (!geht(c)) continue;
      vor[c] = c;
      offen.push(c);
    }
  }
  for (const c of offen) verbindeNachbarn(karte, vor, geht, c);
  // WARUM kappen: Jede Eroberung ergibt eine neue Maske; alte Kriegsstände kommen selten zurück.
  if (v.masken.size >= HOECHSTENS_MASKEN) v.masken.delete(v.masken.keys().next().value);
  v.masken.set(schluessel, vor);
  return vor;
}

/**
 * Kann es einen Weg von start nach ziel geben? false heißt sicher „kein Weg“; true heißt „vielleicht“ (die Suche
 * entscheidet). Eine nicht begehbare Startzelle (das Heer steht, wo es steht) gibt immer true.
 * @returns {boolean}
 */
export function erreichbar(karte, maske, start, ziel) {
  const vor = komponenten(karte, maske);
  if (vor[start] < 0) return true;
  if (vor[ziel] < 0) return false;
  return wurzel(vor, start) === wurzel(vor, ziel);
}
