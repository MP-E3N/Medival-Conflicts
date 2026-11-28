/**
 * gebirge.js — Gebirgskämme und Hochflächen Europas als einfache Formen (es gibt keine Höhendaten).
 *
 * ZWECK:  Daraus entsteht `karte.hoehenwert` (0..1) und damit die Geländeart Gebirge/Hügelland.
 * REGEL:  PROJEKT.md „Karte“. Eigene, grobe Nachzeichnung aus Allgemeinwissen (kein Fremddatensatz).
 * FORMEN: Kamm   = Linienzug [lon, lat] mit `hoehe` (0..1, Gipfellinie) und `halbbreiteKm` (bis dorthin läuft
 *                  der Kamm weich auf 0 aus). Gebirge entsteht nur, wo der Wert ≥ GELAENDE_REGELN.gebirgeAb
 *                  liegt: bei hoehe 1 im inneren halben Band, bei hoehe 0,7 im inneren Drittel; Kämme unter
 *                  0,5 ergeben nur Hügelland.
 *         Sockel = Hochfläche als Ellipse um `mitte` mit `radienKm` [Ost-West, Nord-Süd] und `hoehe`; als
 *                  flache Kuppel ohne Kante. Sockel heben das Relief, machen aber selbst kein Hügelland.
 * WARUM so: Linienzüge sind mit einer Zeile verschiebbar und laufen ohne Stufen aus (Relief des Grafikers).
 */

/** @typedef {{ name: string, hoehe: number, halbbreiteKm: number, punkte: number[][] }} KammDef */
/** @typedef {{ name: string, hoehe: number, mitte: number[], radienKm: number[] }} SockelDef */

/** @type {KammDef[]} */
export const KAEMME = [
  // ── Alpen und Vorland ─────
  { name: 'Alpenhauptkamm', hoehe: 1.0, halbbreiteKm: 110, punkte: [[7.2, 44.1], [6.9, 45.0], [6.9, 45.85], [7.96, 46.5], [8.7, 46.55], [9.9, 46.55], [11.0, 46.9], [12.6, 47.1], [13.6, 47.2]] },
  { name: 'Ostalpenrand', hoehe: 0.62, halbbreiteKm: 55, punkte: [[13.6, 47.2], [14.6, 47.4], [15.6, 47.6]] },
  { name: 'Südalpen', hoehe: 0.75, halbbreiteKm: 55, punkte: [[9.6, 46.05], [11.0, 46.2], [12.2, 46.4], [13.7, 46.35], [14.7, 46.4]] },
  { name: 'Nördliche Kalkalpen', hoehe: 0.65, halbbreiteKm: 45, punkte: [[9.8, 47.35], [11.0, 47.45], [12.5, 47.6], [14.2, 47.7], [15.6, 47.8]] },
  { name: 'Jura', hoehe: 0.42, halbbreiteKm: 40, punkte: [[5.7, 46.2], [6.4, 46.8], [7.2, 47.3], [8.3, 47.6]] },
  { name: 'Vogesen', hoehe: 0.45, halbbreiteKm: 32, punkte: [[6.9, 47.75], [7.1, 48.2], [7.25, 48.6]] },
  { name: 'Schwarzwald', hoehe: 0.45, halbbreiteKm: 32, punkte: [[8.05, 47.7], [8.2, 48.2], [8.35, 48.7]] },
  // ── Mittelgebirge ─────
  { name: 'Zentralmassiv', hoehe: 0.58, halbbreiteKm: 110, punkte: [[2.4, 44.4], [2.8, 45.2], [3.3, 45.7]] },
  { name: 'Cevennen', hoehe: 0.45, halbbreiteKm: 45, punkte: [[3.4, 44.0], [3.9, 44.4], [4.3, 44.9]] },
  { name: 'Ardennen und Eifel', hoehe: 0.35, halbbreiteKm: 45, punkte: [[4.6, 49.9], [5.6, 50.1], [6.7, 50.3]] },
  { name: 'Harz', hoehe: 0.42, halbbreiteKm: 25, punkte: [[10.3, 51.75], [11.0, 51.7]] },
  { name: 'Thüringer Wald', hoehe: 0.36, halbbreiteKm: 30, punkte: [[9.9, 50.5], [10.6, 50.7], [11.4, 50.5]] },
  { name: 'Erzgebirge und Sudeten', hoehe: 0.52, halbbreiteKm: 40, punkte: [[12.2, 50.35], [13.4, 50.6], [14.8, 50.8], [15.9, 50.65], [17.2, 50.25]] },
  { name: 'Böhmerwald', hoehe: 0.45, halbbreiteKm: 35, punkte: [[12.4, 49.7], [13.4, 49.0], [14.2, 48.65]] },
  // ── Karpaten ─────
  { name: 'Karpaten', hoehe: 0.78, halbbreiteKm: 60, punkte: [[18.0, 48.9], [19.6, 49.2], [21.5, 49.3], [23.0, 48.9], [24.5, 48.05], [25.2, 47.3], [25.8, 46.4], [26.0, 45.65], [25.0, 45.4], [23.5, 45.35], [22.5, 45.2], [22.2, 44.75]] },
  { name: 'Westrumänisches Gebirge', hoehe: 0.45, halbbreiteKm: 40, punkte: [[22.4, 46.75], [22.8, 46.3], [22.9, 45.95]] },
  // ── Iberien ─────
  { name: 'Pyrenäen', hoehe: 0.92, halbbreiteKm: 70, punkte: [[-1.9, 43.1], [-0.6, 42.85], [0.65, 42.63], [1.8, 42.5], [2.9, 42.45]] },
  { name: 'Kantabrisches Gebirge', hoehe: 0.72, halbbreiteKm: 45, punkte: [[-7.0, 42.85], [-5.6, 43.0], [-4.4, 43.1], [-3.3, 43.05], [-2.4, 42.95]] },
  { name: 'Iberisches Randgebirge', hoehe: 0.56, halbbreiteKm: 60, punkte: [[-3.0, 42.05], [-2.2, 41.5], [-1.5, 40.7], [-0.9, 40.15]] },
  { name: 'Kastilisches Scheidegebirge', hoehe: 0.66, halbbreiteKm: 45, punkte: [[-7.4, 40.25], [-6.0, 40.3], [-5.0, 40.3], [-3.9, 40.8], [-3.2, 41.1]] },
  { name: 'Sierra Morena', hoehe: 0.38, halbbreiteKm: 40, punkte: [[-7.0, 38.0], [-5.0, 38.2], [-3.0, 38.4]] },
  { name: 'Betische Kordillere', hoehe: 0.78, halbbreiteKm: 55, punkte: [[-5.4, 36.7], [-4.4, 36.95], [-3.3, 37.05], [-2.3, 37.6], [-1.1, 38.2], [-0.2, 38.65]] },
  // ── Italien und Inseln ─────
  { name: 'Apennin', hoehe: 0.62, halbbreiteKm: 50, punkte: [[8.6, 44.45], [10.0, 44.3], [11.5, 43.9], [12.5, 43.4], [13.3, 42.6], [13.9, 42.0], [14.6, 41.4], [15.5, 40.6], [16.0, 39.8], [16.3, 39.0], [16.0, 38.3]] },
  { name: 'Abruzzen', hoehe: 0.76, halbbreiteKm: 35, punkte: [[13.2, 42.7], [13.7, 42.3], [14.1, 41.9]] },
  { name: 'Sizilianische Berge', hoehe: 0.45, halbbreiteKm: 30, punkte: [[13.2, 37.85], [14.2, 37.85], [15.0, 37.75]] },
  { name: 'Korsika', hoehe: 0.66, halbbreiteKm: 30, punkte: [[8.9, 42.6], [9.2, 41.8]] },
  { name: 'Sardinien', hoehe: 0.45, halbbreiteKm: 35, punkte: [[9.3, 40.4], [9.4, 39.8]] },
  // ── Balkan und Griechenland ─────
  { name: 'Dinariden', hoehe: 0.66, halbbreiteKm: 60, punkte: [[14.3, 45.6], [15.5, 44.6], [16.8, 43.8], [18.2, 43.1], [19.4, 42.5], [20.2, 42.0]] },
  { name: 'Pindos', hoehe: 0.7, halbbreiteKm: 50, punkte: [[20.0, 42.2], [20.5, 41.3], [20.9, 40.2], [21.4, 39.3], [21.9, 38.7]] },
  { name: 'Olymp', hoehe: 0.62, halbbreiteKm: 30, punkte: [[22.0, 40.15], [22.4, 40.0]] },
  { name: 'Peloponnes', hoehe: 0.55, halbbreiteKm: 35, punkte: [[22.0, 37.95], [22.3, 37.0]] },
  { name: 'Kretische Berge', hoehe: 0.55, halbbreiteKm: 25, punkte: [[23.7, 35.3], [24.8, 35.25], [25.9, 35.1]] },
  { name: 'Rhodopen', hoehe: 0.62, halbbreiteKm: 50, punkte: [[23.2, 42.1], [23.6, 41.75], [24.5, 41.6], [25.5, 41.5]] },
  { name: 'Balkangebirge', hoehe: 0.56, halbbreiteKm: 40, punkte: [[22.4, 43.5], [23.5, 43.0], [24.8, 42.75], [26.0, 42.8], [27.3, 42.75]] },
  // ── Britische Inseln und Skandinavien ─────
  { name: 'Schottisches Hochland', hoehe: 0.56, halbbreiteKm: 50, punkte: [[-5.5, 56.7], [-4.5, 56.9], [-3.5, 57.0], [-3.0, 57.1]] },
  { name: 'Nordwestliches Hochland', hoehe: 0.5, halbbreiteKm: 40, punkte: [[-5.3, 57.4], [-4.9, 57.9], [-4.6, 58.3]] },
  { name: 'Südliches Bergland', hoehe: 0.3, halbbreiteKm: 35, punkte: [[-4.5, 55.3], [-2.8, 55.4]] },
  { name: 'Pennines', hoehe: 0.35, halbbreiteKm: 30, punkte: [[-2.3, 55.0], [-2.1, 54.2], [-1.9, 53.3]] },
  { name: 'Kambrisches Bergland', hoehe: 0.45, halbbreiteKm: 40, punkte: [[-3.9, 53.05], [-3.7, 52.4], [-3.6, 51.9]] },
  { name: 'Skanden', hoehe: 0.76, halbbreiteKm: 110, punkte: [[6.6, 59.2], [7.5, 60.0], [8.3, 61.0], [9.5, 61.8], [11.0, 62.3]] },
  { name: 'Småländisches Hochland', hoehe: 0.3, halbbreiteKm: 60, punkte: [[14.3, 57.3], [15.5, 57.6]] },
  // ── Nordafrika ─────
  { name: 'Hoher Atlas', hoehe: 0.9, halbbreiteKm: 70, punkte: [[-9.3, 30.7], [-8.0, 31.1], [-6.5, 31.6], [-5.0, 32.2], [-3.6, 32.6]] },
  { name: 'Mittlerer Atlas', hoehe: 0.7, halbbreiteKm: 45, punkte: [[-5.6, 33.5], [-4.5, 33.0], [-3.8, 32.65]] },
  { name: 'Rif', hoehe: 0.5, halbbreiteKm: 30, punkte: [[-5.5, 35.1], [-4.5, 35.0], [-3.5, 34.9]] },
  { name: 'Antiatlas', hoehe: 0.5, halbbreiteKm: 45, punkte: [[-9.0, 29.8], [-7.0, 30.2], [-5.5, 30.6]] },
  { name: 'Tellatlas', hoehe: 0.52, halbbreiteKm: 40, punkte: [[0.0, 35.6], [2.0, 36.3], [3.5, 36.5], [5.0, 36.4], [7.0, 36.4], [8.5, 36.3]] },
  { name: 'Saharaatlas', hoehe: 0.55, halbbreiteKm: 45, punkte: [[-1.5, 32.8], [0.5, 33.6], [2.5, 34.3], [4.5, 34.9], [6.3, 35.2], [8.0, 35.3]] },
  { name: 'Dschebel Nafusa', hoehe: 0.3, halbbreiteKm: 30, punkte: [[10.5, 31.9], [12.0, 32.0], [13.0, 32.1]] },
  { name: 'Dschebel Achdar', hoehe: 0.32, halbbreiteKm: 25, punkte: [[20.5, 32.4], [21.5, 32.6], [22.5, 32.7]] },
  // ── Anatolien, Kaukasus, Levante ─────
  { name: 'Taurus', hoehe: 0.76, halbbreiteKm: 55, punkte: [[29.6, 36.6], [30.4, 37.1], [31.5, 37.3], [32.8, 36.9], [34.0, 37.2], [35.0, 37.6], [36.0, 38.0], [37.5, 38.3], [39.0, 38.5], [40.5, 38.4], [42.0, 38.4], [43.5, 38.2]] },
  { name: 'Pontisches Gebirge', hoehe: 0.7, halbbreiteKm: 50, punkte: [[31.5, 41.0], [33.5, 41.4], [35.5, 41.1], [37.5, 40.7], [39.0, 40.6], [40.5, 40.7], [41.5, 41.0]] },
  { name: 'Bithynischer Olymp', hoehe: 0.5, halbbreiteKm: 30, punkte: [[28.8, 40.0], [29.6, 40.1]] },
  { name: 'Großer Kaukasus', hoehe: 1.0, halbbreiteKm: 80, punkte: [[37.5, 44.9], [39.0, 44.0], [40.5, 43.6], [42.45, 43.35], [44.0, 42.75], [45.5, 42.4], [46.6, 42.0]] },
  { name: 'Kleiner Kaukasus', hoehe: 0.7, halbbreiteKm: 50, punkte: [[42.5, 41.4], [43.5, 41.0], [44.5, 40.9], [45.5, 40.6], [46.2, 40.0]] },
  { name: 'Kurdische Berge', hoehe: 0.62, halbbreiteKm: 45, punkte: [[42.5, 37.35], [44.0, 37.05], [45.5, 36.3], [46.4, 35.6]] },
  { name: 'Libanon', hoehe: 0.6, halbbreiteKm: 25, punkte: [[35.95, 34.6], [35.8, 33.9], [35.6, 33.4]] },
  { name: 'Antilibanon', hoehe: 0.55, halbbreiteKm: 25, punkte: [[36.4, 34.2], [35.9, 33.4]] },
  { name: 'Amanos', hoehe: 0.45, halbbreiteKm: 20, punkte: [[36.3, 36.5], [36.6, 37.1]] },
  { name: 'Dschebel Ansariye', hoehe: 0.42, halbbreiteKm: 22, punkte: [[36.15, 35.9], [36.2, 35.3], [36.3, 34.8]] },
  { name: 'Judäisches Bergland', hoehe: 0.3, halbbreiteKm: 25, punkte: [[35.1, 31.4], [35.2, 32.0], [35.3, 32.6]] },
  { name: 'Troodos', hoehe: 0.45, halbbreiteKm: 20, punkte: [[32.7, 34.95], [33.1, 34.9]] },
  { name: 'Krimgebirge', hoehe: 0.4, halbbreiteKm: 20, punkte: [[33.6, 44.5], [34.5, 44.75], [35.2, 44.9]] },
];

/** @type {SockelDef[]} */
export const SOCKEL = [
  { name: 'Meseta', hoehe: 0.22, mitte: [-4.0, 40.0], radienKm: [300, 270] },
  { name: 'Anatolisches Hochland', hoehe: 0.28, mitte: [33.5, 38.8], radienKm: [400, 190] },
  { name: 'Armenisches Hochland', hoehe: 0.36, mitte: [41.5, 39.8], radienKm: [330, 190] },
  { name: 'Hochplateaus des Maghreb', hoehe: 0.2, mitte: [1.5, 34.6], radienKm: [420, 100] },
  { name: 'Siebenbürgisches Becken', hoehe: 0.14, mitte: [24.3, 46.5], radienKm: [130, 110] },
];

/**
 * Wie Kämme, Sockel, Küste und Rauschen zum `hoehenwert` zusammengehen (src/sim/karte/hoehe.js).
 * WARUM Küstenauslauf: Das Relief soll an der Küste auf Meereshöhe enden (Grafiker), auch an Steilküsten.
 * WARUM weicher Deckel: Wo sich Kamm und Sockel addieren, würde hartes Abschneiden bei 1 ein flaches Plateau
 * ergeben; ab `weichAb` nähert sich der Wert der 1 nur noch langsam.
 */
export const HOEHE_REGELN = Object.freeze({
  kuesteAuslaufKm: 50,   // bis zu diesem Abstand von der Küstenlinie steigt das Land weich an
  weichAb: 0.8,          // ab hier wird nicht abgeschnitten, sondern sanft gegen 1 gebremst
  rauschenFlach: 0.05,   // leises Auf und Ab im Flachland (höchstens so viel)
  rauschenBerg: 0.22,    // Kämme schwanken um ± so viel ihres Werts (Gipfel und Sättel)
  kammVerzugKm: 20,      // Kammlinien biegen sich um höchstens so viel zur Seite (keine schnurgeraden Bänder)
  kammBreiteSchwankung: 0.35, // Halbbreite schwankt um ± so viel ihres Werts
});
