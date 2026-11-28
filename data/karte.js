/**
 * karte.js — feste Kartenwerte: Ausschnitt, Rastergröße, Projektion.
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
};
