/**
 * karte.js — feste Kartenwerte: Ausschnitt, Rastergröße, Projektion, Meerengen, Startwert des Rauschens.
 *
 * ZWECK:  Eine Stelle für alle Zahlen, die die Europakarte aufspannen.
 * REGEL:  PROJEKT.md „Karte“. 1 Welteinheit = 1 km. Norden = −z, Osten = +x, oben = +y.
 * WARUM Plattkarte mit cos(46°): rechteckiges Raster, einfache Umrechnung Welt ↔ Zelle, Picking ohne
 *        Strahltest möglich. Skandinavien wird etwas breiter, Nordafrika etwas schmaler (E-004).
 */
export const KARTE = {
  lonMin: -11,      // Westrand: Atlantik vor Portugal
  lonMax: 46,       // Ostrand: Kaukasus bis vor das Kaspische Meer
  latMin: 29.5,     // Südrand: Nildelta, Nordafrika-Küste
  latMax: 62,       // Nordrand: Ende der Geodaten (siehe data/geo/QUELLEN.md)
  schritt: 0.1,     // Grad pro Rasterzelle (≈ 7,7 × 11,1 km)
  latMitte: 46,     // Breite, an der die Ost-West-Strecken stimmen
  kmProGrad: 111.32,
  rauschStartwert: 1200, // Startwert für rauschen2 (src/kern/zufall.js); anderer Wert = andere Gelände-Flecken
};

/**
 * Meerengen: schmale Wasserstraßen zwischen zwei Ufern. Daraus entsteht `karte.meerengen` (für Seewege ab M2).
 * FELDER: ufer  = [[lon, lat], [lon, lat]] je ein Punkt auf (oder dicht an) jedem Ufer; die Karte nimmt die
 *                 nächste Landzelle.
 *         kanal = optionaler Linienzug [lon, lat], dessen Zellen zu Meer werden (am besten Zellmitten, x,x5°).
 *         land  = optionale Punkte [lon, lat], deren Zellen zu Land werden (vor dem Kanal angewandt).
 * WARUM kanal: Im 0,1°-Raster (≈ 8 km) verschwinden die Dardanellen (1–6 km breit); ohne Kanal wären Europa und
 *       Asien dort über Land verbunden und eine Region wüchse über die Meerenge. Der Bosporus ist im Raster offen.
 * WARUM land: Im Raster hängt Gallipoli an Asien statt an Thrakien; der Hals bei Bolayır fehlt, die Westküste
 *       hat eine Lücke. Zwei Zellen stellen die Halbinsel wieder her (gemessen, Runde 1).
 */
export const MEERENGEN = [
  {
    name: 'Dardanellen', ufer: [[26.45, 40.35], [26.45, 40.05]],
    kanal: [[26.35, 40.05], [26.35, 40.15], [26.55, 40.15], [26.55, 40.25], [26.65, 40.25], [26.65, 40.35], [26.75, 40.35], [26.75, 40.45]],
    land: [[26.25, 40.25], [26.65, 40.55]],
  },
  { name: 'Bosporus', ufer: [[28.95, 41.1], [29.12, 41.1]] },
  { name: 'Straße von Messina', ufer: [[15.5, 38.2], [15.7, 38.15]] },
  { name: 'Øresund', ufer: [[12.55, 56.0], [12.75, 56.05]] },
  { name: 'Großer Belt', ufer: [[10.75, 55.3], [11.15, 55.35]] },
  { name: 'Kleiner Belt', ufer: [[9.6, 55.5], [9.85, 55.45]] },
  { name: 'Straße von Kertsch', ufer: [[36.4, 45.35], [36.75, 45.25]] },
  { name: 'Straße von Gibraltar', ufer: [[-5.35, 36.15], [-5.4, 35.85]] },
  { name: 'Straße von Bonifacio', ufer: [[9.15, 41.42], [9.2, 41.2]] },
  { name: 'Straße von Dover', ufer: [[1.3, 51.12], [1.75, 50.95]] },
];
