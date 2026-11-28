/**
 * gelaende.js — Geländeart je Zelle (Ebene, Wald, Hügel, Gebirge, Wüste, Steppe, Sumpf) und je Region.
 *
 * ZWECK:    Liefert `karte.gelaende` (Kennzahl je Zelle) und die vorherrschende Art je Region.
 * LIEST:    data/gelaende.js (G, GELAENDE_REGELN, Wachstumskosten), data/landschaft.js (ZONEN), Höhen aus hoehe.js
 * SCHREIBT: nichts außerhalb der Rückgabewerte
 * REGEL:    Vorrang: Gebirge (hoehenwert ≥ gebirgeAb) > Hügelland (Kammanteil ≥ huegelAb) > erste passende Zone
 *           > Ebene. Kennzahlen nur über G.*, nie als nackte Zahl.
 * DEBUG:    Filter „Gelände“ im Browser · Messskript des Kartenbauers (Anteile, Stichproben).
 */
import { G, GELAENDE_ARTEN, GELAENDE_REGELN } from '../../../data/gelaende.js';
import { rasterisierePolygon } from './raster.js';
import { rauschen2 } from '../../kern/zufall.js';

const KENNZAHL = Object.freeze({ ebene: G.EBENE, wald: G.WALD, wueste: G.WUESTE, steppe: G.STEPPE, sumpf: G.SUMPF });
/** Maßstäbe des Rauschens in Zellen: Ränder verwackeln grob, Wald fleckig in zwei Lagen. */
const VERWACKELN_MASSSTAB = 12;
const WALD_FEIN = 5;
const WALD_GROB = 14;
const WALD_ANTEIL_FEIN = 0.6;
/** Feinheit der Häufigkeitsliste, aus der die Waldschwelle je Dichte abgelesen wird. */
const STUFEN = 1000;
/** Versatz der Startwerte, damit Höhen-, Verwackel- und Waldrauschen verschiedene Muster haben. */
const VERSATZ = Object.freeze({ verwackelnX: 2, verwackelnY: 3, waldFein: 4, waldGrob: 5 });

/**
 * Geländeart je Zelle.
 * @param {Uint8Array} land
 * @param {import('./gitter.js').Gitter} g
 * @param {{ hoehenwert: Float32Array, kammanteil: Float32Array }} hoehe
 * @param {{ zonen: { art: string, dichte?: number, punkte: number[][] }[], verwackelnZellen: number, startwert: number }} p
 * @returns {Uint8Array}
 */
export function berechneGelaende(land, g, hoehe, p) {
  const { breite: B, hoehe: H } = g;
  const masken = p.zonen.map((z) => rasterisierePolygon(z.punkte, g));
  const arten = p.zonen.map((z) => {
    const art = KENNZAHL[z.art];
    if (art === undefined) throw new Error(`Zone ${z.art}: unbekannte Art (data/landschaft.js)`);
    return art;
  });
  const wald = waldRauschen(land, B, p.startwert);
  const schwelle = p.zonen.map((z) => (z.art === 'wald' ? quantil(wald, land, z.dichte ?? 0) : 0));
  const v = p.verwackelnZellen;
  const s = p.startwert;

  const gelaende = new Uint8Array(land.length);
  for (let i = 0; i < land.length; i++) {
    if (!land[i]) continue;
    if (hoehe.hoehenwert[i] >= GELAENDE_REGELN.gebirgeAb) { gelaende[i] = G.GEBIRGE; continue; }
    if (hoehe.kammanteil[i] >= GELAENDE_REGELN.huegelAb) { gelaende[i] = G.HUEGEL; continue; }
    const x = i % B;
    const y = (i - x) / B;
    // Verwackelte Abfragestelle: ausgefranste Zonenränder statt gerader Polygonkanten.
    const wx = klemmeGanz(x + Math.round((2 * rauschen2(x / VERWACKELN_MASSSTAB, y / VERWACKELN_MASSSTAB, s + VERSATZ.verwackelnX) - 1) * v), B);
    const wy = klemmeGanz(y + Math.round((2 * rauschen2(x / VERWACKELN_MASSSTAB, y / VERWACKELN_MASSSTAB, s + VERSATZ.verwackelnY) - 1) * v), H);
    const j = wy * B + wx;
    let art = G.EBENE;
    for (let z = 0; z < masken.length; z++) {
      if (!masken[z][j]) continue;
      art = arten[z] === G.WALD && wald[i] >= schwelle[z] ? G.EBENE : arten[z];
      break;
    }
    gelaende[i] = art;
  }
  return gelaende;
}

/** Ganze Zahl auf 0..anzahl−1 begrenzen. */
function klemmeGanz(wert, anzahl) {
  return wert < 0 ? 0 : wert >= anzahl ? anzahl - 1 : wert;
}

/** Fleckiges Waldrauschen je Landzelle (0..1). */
function waldRauschen(land, B, s) {
  const werte = new Float32Array(land.length);
  for (let i = 0; i < land.length; i++) {
    if (!land[i]) continue;
    const x = i % B;
    const y = (i - x) / B;
    werte[i] = WALD_ANTEIL_FEIN * rauschen2(x / WALD_FEIN, y / WALD_FEIN, s + VERSATZ.waldFein) +
      (1 - WALD_ANTEIL_FEIN) * rauschen2(x / WALD_GROB, y / WALD_GROB, s + VERSATZ.waldGrob);
  }
  return werte;
}

/**
 * Wert, unter dem `anteil` aller Landzellen liegt.
 * WARUM: Rauschwerte häufen sich um 0,5. Erst über die Häufigkeit heißt „dichte 0,4“ wirklich ≈ 40 % Wald.
 * @param {Float32Array} werte 0..1
 * @param {Uint8Array} land
 * @param {number} anteil 0..1
 */
function quantil(werte, land, anteil) {
  const zaehler = new Uint32Array(STUFEN + 1);
  let n = 0;
  for (let i = 0; i < werte.length; i++) {
    if (!land[i]) continue;
    zaehler[Math.min(STUFEN, Math.floor(werte[i] * STUFEN))]++;
    n++;
  }
  let summe = 0;
  for (let k = 0; k <= STUFEN; k++) {
    summe += zaehler[k];
    if (summe >= anteil * n) return k / STUFEN;
  }
  return 1;
}

/**
 * Wachstumskosten je Zelle für die Regionen: Geländeart (data/gelaende.js) plus Höhenanteil.
 * @param {Uint8Array} gelaende
 * @param {Float32Array} hoehenwert
 * @returns {Float32Array}
 */
export function berechneWachstumskosten(gelaende, hoehenwert) {
  const kosten = new Float32Array(gelaende.length);
  for (let i = 0; i < kosten.length; i++) {
    kosten[i] = GELAENDE_ARTEN[gelaende[i]].wachstum + hoehenwert[i] * GELAENDE_REGELN.wachstumJeHoehe;
  }
  return kosten;
}

/**
 * Häufigste Geländeart je Region (ohne Meer); Gleichstand → kleinere Kennzahl.
 * @param {Int16Array} region
 * @param {Uint8Array} gelaende
 * @param {number} anzahl Anzahl Regionen
 * @returns {number[]} Kennzahl je Regions-ID
 */
export function vorherrschendesGelaende(region, gelaende, anzahl) {
  const arten = GELAENDE_ARTEN.length;
  const zaehler = new Uint32Array(anzahl * arten);
  for (let i = 0; i < region.length; i++) {
    if (region[i] >= 0 && gelaende[i] !== G.MEER) zaehler[region[i] * arten + gelaende[i]]++;
  }
  const ergebnis = [];
  for (let r = 0; r < anzahl; r++) {
    // Nur ein echtes „mehr“ ersetzt den Favoriten → bei Gleichstand bleibt die kleinere Kennzahl.
    let beste = G.EBENE;
    for (let a = G.EBENE; a < arten; a++) if (zaehler[r * arten + a] > zaehler[r * arten + beste]) beste = a;
    ergebnis.push(beste);
  }
  return ergebnis;
}
