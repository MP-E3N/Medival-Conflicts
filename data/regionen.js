/**
 * regionen.js — Regionen der Europakarte: Hauptort (= Holding) und Startbesitzer.
 *
 * ZWECK:  Jede Region wächst auf dem Landraster vom Hauptort aus, bis sie an Nachbarn oder Meer stößt.
 * REGEL:  PROJEKT.md „Karte“. Reihenfolge = Regions-ID, also nie umsortieren, nur hinten anhängen
 *         (sonst ändern sich IDs in Tests und Spielständen).
 * STAND:  ROHFASSUNG der Projektleitung (37 Regionen) für das Grundgerüst. Der Kartenbauer baut in
 *         Runde 1 die richtige Fassung (Ziel 80–100 Regionen).
 */

/** @typedef {{ name: string, ort: string, lon: number, lat: number, reich: string }} RegionDef */

/** @type {RegionDef[]} */
export const REGIONEN = [
  { name: 'Île-de-France', ort: 'Paris', lon: 2.35, lat: 48.86, reich: 'frankreich' },
  { name: 'Toulouse', ort: 'Toulouse', lon: 1.44, lat: 43.6, reich: 'frankreich' },
  { name: 'Middlesex', ort: 'London', lon: -0.12, lat: 51.5, reich: 'england' },
  { name: 'Yorkshire', ort: 'York', lon: -1.08, lat: 53.96, reich: 'england' },
  { name: 'Lothian', ort: 'Edinburgh', lon: -3.19, lat: 55.95, reich: 'schottland' },
  { name: 'Leinster', ort: 'Dublin', lon: -6.26, lat: 53.35, reich: 'irland' },
  { name: 'Niederlothringen', ort: 'Aachen', lon: 6.08, lat: 50.78, reich: 'hrr' },
  { name: 'Franken', ort: 'Mainz', lon: 8.27, lat: 50.0, reich: 'hrr' },
  { name: 'Bayern', ort: 'Regensburg', lon: 12.1, lat: 49.0, reich: 'hrr' },
  { name: 'Sachsen', ort: 'Magdeburg', lon: 11.63, lat: 52.13, reich: 'hrr' },
  { name: 'Lombardei', ort: 'Mailand', lon: 9.19, lat: 45.46, reich: 'hrr' },
  { name: 'Böhmen', ort: 'Prag', lon: 14.42, lat: 50.08, reich: 'boehmen' },
  { name: 'Latium', ort: 'Rom', lon: 12.5, lat: 41.9, reich: 'kirchenstaat' },
  { name: 'Sizilien', ort: 'Palermo', lon: 13.36, lat: 38.12, reich: 'sizilien' },
  { name: 'Kampanien', ort: 'Neapel', lon: 14.27, lat: 40.85, reich: 'sizilien' },
  { name: 'Venetien', ort: 'Venedig', lon: 12.33, lat: 45.44, reich: 'venedig' },
  { name: 'Neukastilien', ort: 'Toledo', lon: -4.02, lat: 39.86, reich: 'kastilien' },
  { name: 'Estremadura', ort: 'Lissabon', lon: -9.14, lat: 38.72, reich: 'portugal' },
  { name: 'Aragón', ort: 'Saragossa', lon: -0.88, lat: 41.65, reich: 'aragon' },
  { name: 'Andalusien', ort: 'Sevilla', lon: -5.98, lat: 37.39, reich: 'almohaden' },
  { name: 'Ifriqiya', ort: 'Tunis', lon: 10.18, lat: 36.8, reich: 'almohaden' },
  { name: 'Marrakesch', ort: 'Marrakesch', lon: -7.99, lat: 31.63, reich: 'almohaden' },
  { name: 'Ägypten', ort: 'Kairo', lon: 31.24, lat: 30.04, reich: 'ayyubiden' },
  { name: 'Palästina', ort: 'Jerusalem', lon: 35.21, lat: 31.77, reich: 'ayyubiden' },
  { name: 'Thrakien', ort: 'Konstantinopel', lon: 28.98, lat: 41.01, reich: 'byzanz' },
  { name: 'Hellas', ort: 'Athen', lon: 23.73, lat: 37.98, reich: 'byzanz' },
  { name: 'Lykaonien', ort: 'Konya', lon: 32.48, lat: 37.87, reich: 'rum' },
  { name: 'Kiew', ort: 'Kiew', lon: 30.52, lat: 50.45, reich: 'kiew' },
  { name: 'Nowgorod', ort: 'Nowgorod', lon: 31.27, lat: 58.52, reich: 'nowgorod' },
  { name: 'Kleinpolen', ort: 'Krakau', lon: 19.94, lat: 50.06, reich: 'polen' },
  { name: 'Großpolen', ort: 'Gnesen', lon: 17.6, lat: 52.53, reich: 'polen' },
  { name: 'Pannonien', ort: 'Gran', lon: 18.74, lat: 47.79, reich: 'ungarn' },
  { name: 'Seeland', ort: 'Roskilde', lon: 12.08, lat: 55.64, reich: 'daenemark' },
  { name: 'Svealand', ort: 'Uppsala', lon: 17.64, lat: 59.86, reich: 'schweden' },
  { name: 'Vestlandet', ort: 'Bergen', lon: 5.32, lat: 60.39, reich: 'norwegen' },
  { name: 'Moesien', ort: 'Tarnowo', lon: 25.63, lat: 43.08, reich: 'bulgarien' },
  { name: 'Kartlien', ort: 'Tiflis', lon: 44.79, lat: 41.69, reich: 'georgien' },
];
