/**
 * landschaft.js — Landschaftszonen: wo Wüste, Steppe, Sumpf und Wald liegen (ohne Klimadaten, als Faustregel).
 *
 * ZWECK:  Grobe Polygone [lon, lat], aus denen src/sim/karte/gelaende.js die Geländeart je Zelle macht.
 * REGEL:  Reihenfolge = Vorrang: Die ERSTE Zone, in der eine Zelle liegt, entscheidet. Deshalb stehen die
 *         fruchtbaren Ausnahmen (Nil, Mesopotamien) vor der Wüste. Gebirge und Hügelland (aus data/gebirge.js)
 *         gehen allen Zonen vor. Was in keiner Zone liegt, ist Ebene.
 *         art: 'ebene' | 'wueste' | 'steppe' | 'sumpf' | 'wald'. Bei Wald gibt `dichte` (0..1) an, wie viel der
 *         Zone ungefähr bewaldet ist; den Rest macht das Rauschen zu Ebene.
 *         Polygone dürfen über das Meer und über den Kartenrand reichen (dort zählt nur Land).
 * WARUM Polygone statt Breitengrad-Regeln: Die Sahara reicht in Libyen bis ans Meer, im Maghreb nicht; das lässt
 *         sich mit einer Zeile Rechnung nicht ausdrücken, mit einem Linienzug schon.
 * QUELLE: Eigene grobe Nachzeichnung aus Allgemeinwissen.
 */

/** @typedef {{ name: string, art: string, dichte?: number, punkte: number[][] }} ZoneDef */

/** @type {ZoneDef[]} */
export const ZONEN = [
  // ── Fruchtbare Ausnahmen in der Wüste ─────
  { name: 'Nildelta', art: 'ebene', punkte: [[29.8, 31.0], [29.9, 31.3], [30.4, 31.6], [31.0, 31.65], [31.8, 31.45], [32.35, 31.2], [32.2, 30.6], [31.5, 30.2], [31.35, 29.9], [31.05, 29.9], [30.8, 30.2], [30.2, 30.6]] },
  { name: 'Niltal', art: 'ebene', punkte: [[31.0, 29.95], [31.4, 29.95], [31.45, 28.5], [30.95, 28.5]] },
  { name: 'Fayyum', art: 'ebene', punkte: [[30.4, 29.55], [31.0, 29.55], [31.0, 29.1], [30.4, 29.1]] },
  { name: 'Mesopotamien', art: 'ebene', punkte: [[43.2, 33.4], [43.6, 34.3], [44.5, 34.0], [45.5, 33.3], [46.6, 32.5], [46.6, 31.0], [45.5, 31.3], [44.3, 32.0], [43.6, 32.8]] },
  // ── Wüsten ─────
  { name: 'Sahara', art: 'wueste', punkte: [
    [-11.5, 28.0], [-11.5, 29.3], [-9.6, 29.5], [-8.0, 29.9], [-6.0, 30.4], [-4.5, 31.0], [-3.0, 31.8], [-1.5, 32.4],
    [0.5, 33.2], [2.5, 33.7], [4.5, 34.0], [6.5, 34.3], [8.0, 34.0], [9.5, 33.7], [10.2, 33.3], [11.0, 32.6], [12.0, 32.2],
    [13.5, 32.3], [14.5, 32.2], [15.3, 31.9], [17.0, 31.5], [19.0, 30.6], [20.0, 31.2], [20.2, 32.0], [21.0, 32.05],
    [22.5, 32.25], [23.5, 32.1], [25.0, 31.75], [26.5, 31.5], [29.0, 31.0], [29.8, 30.9], [30.8, 30.0], [30.8, 28.0]] },
  { name: 'Arabische Wüste und Sinai', art: 'wueste', punkte: [[31.5, 28.0], [31.6, 29.9], [32.3, 30.6], [32.4, 31.2], [34.2, 31.3], [34.85, 31.15], [35.0, 29.5], [35.0, 28.0]] },
  { name: 'Syrische Wüste', art: 'wueste', punkte: [
    [35.0, 28.0], [35.1, 29.5], [35.45, 30.5], [35.7, 31.3], [36.1, 31.9], [36.7, 32.6], [37.3, 33.2], [37.9, 33.85],
    [38.6, 34.25], [39.5, 34.6], [40.6, 34.35], [41.5, 34.0], [42.8, 33.3], [43.4, 32.6], [44.6, 31.7], [45.6, 31.1],
    [46.6, 30.7], [46.6, 28.0]] },
  // ── Sümpfe (sparsam) ─────
  { name: 'Pripjet-Sümpfe', art: 'sumpf', punkte: [[23.8, 51.6], [24.5, 52.3], [25.5, 52.6], [27.0, 52.55], [28.5, 52.35], [29.8, 52.05], [30.4, 51.55], [29.5, 51.3], [28.0, 51.4], [26.5, 51.5], [25.0, 51.3], [24.0, 51.3]] },
  { name: 'Donaudelta', art: 'sumpf', punkte: [[28.7, 45.1], [28.9, 45.45], [29.75, 45.4], [29.75, 44.8], [28.9, 44.8]] },
  { name: 'Kolchis', art: 'sumpf', punkte: [[41.55, 42.05], [41.7, 42.45], [42.35, 42.4], [42.4, 42.1], [41.8, 41.9]] },
  // ── Steppen ─────
  { name: 'Pontische Steppe', art: 'steppe', punkte: [
    [28.5, 45.6], [28.8, 46.6], [30.0, 47.4], [32.0, 48.0], [34.0, 48.6], [36.0, 49.2], [38.0, 50.0], [40.0, 50.6],
    [42.0, 51.2], [44.0, 51.6], [46.6, 52.0], [46.6, 43.7], [45.0, 43.7], [43.5, 44.2], [42.0, 44.5], [40.5, 44.7],
    [39.0, 45.0], [37.6, 45.1], [35.5, 45.1], [34.0, 44.95], [33.4, 45.2], [32.5, 45.4], [30.0, 45.6]] },
  { name: 'Bărăgan', art: 'steppe', punkte: [[26.0, 44.5], [27.8, 44.2], [28.6, 44.8], [28.5, 45.5], [27.0, 45.25], [26.0, 44.9]] },
  { name: 'Inneranatolien', art: 'steppe', punkte: [[31.3, 38.7], [32.5, 39.75], [33.8, 39.95], [35.1, 39.4], [35.1, 38.3], [34.0, 37.85], [33.0, 37.5], [32.0, 37.7]] },
  { name: 'Hochplateaus des Maghreb', art: 'steppe', punkte: [[-2.2, 33.6], [-2.0, 34.2], [-1.0, 34.6], [1.0, 35.15], [3.0, 35.6], [5.0, 35.65], [6.5, 35.55], [8.0, 35.4], [9.4, 35.9], [10.4, 35.4], [10.4, 34.6], [9.5, 33.8], [5.0, 33.6], [0.0, 33.0]] },
  { name: 'Syrische Steppe und Dschasira', art: 'steppe', punkte: [[36.7, 33.0], [36.9, 34.8], [37.6, 36.1], [39.5, 36.75], [42.0, 37.05], [43.5, 36.5], [44.6, 35.5], [43.6, 34.5], [41.0, 34.3], [38.5, 34.0], [37.5, 33.2]] },
  // ── Wälder (dichte = ungefährer Waldanteil der Zone) ─────
  { name: 'Nördliches Waldland', art: 'wald', dichte: 0.72, punkte: [
    [4.5, 62.5], [46.6, 62.5], [46.6, 53.2], [42.0, 52.7], [38.0, 52.4], [34.0, 51.9], [30.5, 51.3], [26.0, 51.1],
    [22.0, 52.2], [20.0, 53.6], [16.5, 54.6], [12.6, 56.3], [11.5, 57.6], [9.0, 58.0], [4.5, 58.6]] },
  { name: 'Mitteleuropäisches Waldland', art: 'wald', dichte: 0.42, punkte: [
    [5.0, 51.6], [8.5, 54.0], [14.0, 54.4], [20.0, 53.6], [22.0, 52.2], [26.0, 51.1], [30.5, 51.3], [29.0, 49.5],
    [26.5, 48.3], [24.0, 47.6], [22.0, 48.4], [19.5, 48.0], [17.2, 47.3], [16.0, 46.2], [14.0, 46.4], [10.0, 47.1],
    [7.0, 47.3], [6.0, 48.5], [4.5, 49.6]] },
  { name: 'Westeuropäisches Waldland', art: 'wald', dichte: 0.25, punkte: [
    [-11.0, 58.8], [2.0, 58.8], [5.0, 51.6], [4.5, 49.6], [6.0, 48.5], [7.0, 47.3], [6.6, 45.0], [3.2, 43.6],
    [-1.6, 43.4], [-2.2, 47.0], [-5.0, 48.0], [-11.0, 51.0]] },
  { name: 'Balkanwälder', art: 'wald', dichte: 0.48, punkte: [
    [13.8, 46.0], [16.0, 46.2], [18.6, 45.4], [21.0, 46.1], [22.0, 47.6], [24.0, 47.6], [26.5, 48.3], [26.8, 45.6],
    [28.0, 43.2], [27.2, 41.8], [23.5, 41.0], [21.0, 40.4], [19.5, 41.5], [16.0, 43.5], [14.0, 45.0]] },
  { name: 'Pontische und kaukasische Wälder', art: 'wald', dichte: 0.55, punkte: [
    [31.0, 40.7], [36.0, 40.6], [41.5, 40.6], [46.6, 41.5], [46.6, 43.0], [42.0, 43.9], [38.0, 44.7], [37.5, 44.3],
    [40.0, 43.0], [41.5, 42.4], [36.0, 41.7], [31.0, 41.5]] },
];

/**
 * Wie die Zonen im Raster ankommen.
 * WARUM Verwackeln: Gerade Polygonkanten sähen auf der Karte gestanzt aus. Jede Zelle fragt die Zone an einer
 * leicht verschobenen Stelle ab (Rauschen), so werden die Ränder ausgefranst, bleiben aber an ihrem Ort.
 */
export const ZONEN_REGELN = Object.freeze({
  verwackelnZellen: 7,   // so weit (in Zellen) wird die Abfragestelle höchstens verschoben
});
