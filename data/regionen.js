/**
 * regionen.js — Regionen der Europakarte um 1200: Hauptort (= Holding) und Startbesitzer.
 *
 * ZWECK:  Jede Region wächst auf dem Landraster vom Hauptort aus, bis sie an Nachbarn oder Meer stößt.
 * REGEL:  PROJEKT.md „Karte“. Reihenfolge = Regions-ID. **Ab Runde 1 eingefroren:** nie umsortieren, nie löschen,
 *         nur hinten anhängen (sonst ändern sich IDs in Tests und Spielständen). Höchstens 255 Regionen (ID ≤ 254).
 * FELDER: name, ort (Hauptort), lon/lat des Hauptorts, reich (Schlüssel aus data/reiche.js),
 *         anker (optional): [lon, lat] je Insel ohne eigenen Hauptort, die zu dieser Region gehören soll.
 *         WARUM anker: Ohne ihn fällt eine Insel an den nächstgelegenen Hauptort — oft ein fremdes Reich.
 * QUELLE: Eigene Auswahl historischer Hauptorte (Allgemeinwissen), kein Zuschnitt aus einem anderen Spiel (E-002).
 *         Spielbarkeit geht vor Genauigkeit: dünn besiedelte Großräume (Rus, Steppe, Wüste) haben größere Regionen.
 */

/** @typedef {{ name: string, ort: string, lon: number, lat: number, reich: string, anker?: number[][] }} RegionDef */

/** @type {RegionDef[]} */
export const REGIONEN = [
  // ── Frankreich und das angevinische Festland ─────
  { name: 'Île-de-France', ort: 'Paris', lon: 2.35, lat: 48.86, reich: 'frankreich' },
  { name: 'Champagne', ort: 'Troyes', lon: 4.07, lat: 48.30, reich: 'frankreich' },
  { name: 'Burgund', ort: 'Dijon', lon: 5.04, lat: 47.32, reich: 'frankreich' },
  { name: 'Flandern', ort: 'Brügge', lon: 3.22, lat: 51.21, reich: 'frankreich' },
  { name: 'Languedoc', ort: 'Toulouse', lon: 1.44, lat: 43.60, reich: 'frankreich' },
  { name: 'Normandie', ort: 'Rouen', lon: 1.10, lat: 49.44, reich: 'england' },
  { name: 'Aquitanien', ort: 'Bordeaux', lon: -0.58, lat: 44.84, reich: 'england' },
  // ── Britische Inseln ─────
  { name: 'Middlesex', ort: 'London', lon: -0.12, lat: 51.51, reich: 'england' },
  { name: 'Wessex', ort: 'Winchester', lon: -1.31, lat: 51.06, reich: 'england' },
  { name: 'Northumbrien', ort: 'York', lon: -1.08, lat: 53.96, reich: 'england' },
  { name: 'Alba', ort: 'Scone', lon: -3.43, lat: 56.42, reich: 'schottland' },
  { name: 'Irland', ort: 'Cashel', lon: -7.89, lat: 52.52, reich: 'irland' },
  // ── Iberien und Provence ─────
  { name: 'Provence', ort: 'Aix', lon: 5.45, lat: 43.53, reich: 'aragon' },
  { name: 'Aragón', ort: 'Saragossa', lon: -0.88, lat: 41.65, reich: 'aragon' },
  { name: 'Katalonien', ort: 'Barcelona', lon: 2.17, lat: 41.39, reich: 'aragon' },
  { name: 'Kastilien', ort: 'Burgos', lon: -3.70, lat: 42.34, reich: 'kastilien' },
  { name: 'Galicien', ort: 'Santiago', lon: -8.54, lat: 42.88, reich: 'kastilien' },
  { name: 'Neukastilien', ort: 'Toledo', lon: -4.02, lat: 39.86, reich: 'kastilien' },
  { name: 'Portugal', ort: 'Coimbra', lon: -8.43, lat: 40.21, reich: 'portugal' },
  { name: 'Valencia', ort: 'Valencia', lon: -0.38, lat: 39.47, reich: 'almohaden', anker: [[2.95, 39.62], [4.0, 39.97], [1.43, 38.98]] },
  { name: 'Andalusien', ort: 'Sevilla', lon: -5.98, lat: 37.39, reich: 'almohaden' },
  // ── Maghreb und Libyen ─────
  { name: 'Fès', ort: 'Fès', lon: -4.98, lat: 34.03, reich: 'almohaden' },
  { name: 'Marrakesch', ort: 'Marrakesch', lon: -7.99, lat: 31.63, reich: 'almohaden' },
  { name: 'Tafilalt', ort: 'Sidschilmasa', lon: -4.27, lat: 31.28, reich: 'almohaden' },
  { name: 'Tlemcen', ort: 'Tlemcen', lon: -1.32, lat: 34.88, reich: 'almohaden' },
  { name: 'Wargla', ort: 'Wargla', lon: 5.33, lat: 31.95, reich: 'almohaden' },
  { name: 'Ifriqiya', ort: 'Tunis', lon: 10.18, lat: 36.80, reich: 'almohaden' },
  { name: 'Tripolitanien', ort: 'Tarabulus', lon: 13.19, lat: 32.89, reich: 'almohaden' },
  { name: 'Kyrenaika', ort: 'Barqa', lon: 20.88, lat: 32.50, reich: 'ayyubiden' },
  // ── Ägypten, Levante, Mesopotamien ─────
  { name: 'Ägypten', ort: 'Kairo', lon: 31.24, lat: 30.04, reich: 'ayyubiden' },
  { name: 'Palästina', ort: 'Jerusalem', lon: 35.21, lat: 31.77, reich: 'ayyubiden' },
  { name: 'Syrien', ort: 'Damaskus', lon: 36.29, lat: 33.51, reich: 'ayyubiden' },
  { name: 'Nordsyrien', ort: 'Aleppo', lon: 37.16, lat: 36.20, reich: 'ayyubiden' },
  { name: 'Palmyrene', ort: 'Tadmur', lon: 38.27, lat: 34.55, reich: 'ayyubiden' },
  { name: 'Dschasira', ort: 'Mosul', lon: 43.13, lat: 36.34, reich: 'ayyubiden' },
  { name: 'Antiochia', ort: 'Antiochia', lon: 36.16, lat: 36.20, reich: 'kreuzfahrer' },
  { name: 'Zypern', ort: 'Nikosia', lon: 33.36, lat: 35.17, reich: 'kreuzfahrer' },
  { name: 'Kilikien', ort: 'Sis', lon: 35.82, lat: 37.45, reich: 'kreuzfahrer' },
  // ── Anatolien ─────
  { name: 'Lykaonien', ort: 'Konya', lon: 32.48, lat: 37.87, reich: 'rum' },
  { name: 'Kappadokien', ort: 'Kayseri', lon: 35.49, lat: 38.73, reich: 'rum' },
  { name: 'Sebasteia', ort: 'Sivas', lon: 37.02, lat: 39.75, reich: 'rum' },
  { name: 'Bithynien', ort: 'Nikaia', lon: 29.72, lat: 40.43, reich: 'byzanz' },
  { name: 'Chaldia', ort: 'Trapezunt', lon: 39.72, lat: 41.00, reich: 'byzanz' },
  // ── Balkan und Griechenland ─────
  { name: 'Thrakien', ort: 'Konstantinopel', lon: 28.98, lat: 41.01, reich: 'byzanz' },
  { name: 'Makedonien', ort: 'Thessaloniki', lon: 22.94, lat: 40.64, reich: 'byzanz' },
  { name: 'Hellas', ort: 'Athen', lon: 23.73, lat: 37.98, reich: 'byzanz' },
  { name: 'Kreta', ort: 'Chandax', lon: 25.13, lat: 35.34, reich: 'byzanz', anker: [[28.0, 36.2]] },
  { name: 'Moesien', ort: 'Tarnowo', lon: 25.63, lat: 43.08, reich: 'bulgarien' },
  { name: 'Pannonien', ort: 'Gran', lon: 18.74, lat: 47.79, reich: 'ungarn' },
  { name: 'Siebenbürgen', ort: 'Weißenburg', lon: 23.58, lat: 46.07, reich: 'ungarn' },
  { name: 'Kroatien', ort: 'Agram', lon: 15.98, lat: 45.81, reich: 'ungarn' },
  { name: 'Raszien', ort: 'Ras', lon: 20.50, lat: 43.13, reich: 'ungarn' },
  // ── Italien ─────
  { name: 'Lombardei', ort: 'Mailand', lon: 9.19, lat: 45.46, reich: 'lombardei' },
  { name: 'Toskana', ort: 'Pisa', lon: 10.40, lat: 43.72, reich: 'lombardei' },
  { name: 'Sardinien', ort: 'Cagliari', lon: 9.11, lat: 39.22, reich: 'lombardei', anker: [[9.1, 42.2]] },
  { name: 'Venetien', ort: 'Venedig', lon: 12.33, lat: 45.44, reich: 'venedig' },
  { name: 'Latium', ort: 'Rom', lon: 12.50, lat: 41.90, reich: 'kirchenstaat' },
  { name: 'Mark Ancona', ort: 'Ancona', lon: 13.51, lat: 43.62, reich: 'kirchenstaat' },
  { name: 'Kampanien', ort: 'Neapel', lon: 14.27, lat: 40.85, reich: 'sizilien' },
  { name: 'Sizilien', ort: 'Palermo', lon: 13.36, lat: 38.12, reich: 'sizilien', anker: [[14.4, 35.9]] },
  // ── Heiliges Römisches Reich nördlich der Alpen ─────
  { name: 'Schwaben', ort: 'Ulm', lon: 9.99, lat: 48.40, reich: 'staufer' },
  { name: 'Elsass', ort: 'Straßburg', lon: 7.75, lat: 48.58, reich: 'staufer' },
  { name: 'Franken', ort: 'Würzburg', lon: 9.93, lat: 49.79, reich: 'staufer' },
  { name: 'Zürichgau', ort: 'Zürich', lon: 8.54, lat: 47.37, reich: 'staufer' },
  { name: 'Sachsen', ort: 'Braunschweig', lon: 10.52, lat: 52.27, reich: 'welfen' },
  { name: 'Niederlothringen', ort: 'Köln', lon: 6.96, lat: 50.94, reich: 'welfen' },
  { name: 'Bayern', ort: 'Regensburg', lon: 12.10, lat: 49.02, reich: 'bayern' },
  { name: 'Österreich', ort: 'Wien', lon: 16.37, lat: 48.21, reich: 'oesterreich' },
  { name: 'Steiermark', ort: 'Graz', lon: 15.44, lat: 47.07, reich: 'oesterreich' },
  { name: 'Böhmen', ort: 'Prag', lon: 14.42, lat: 50.08, reich: 'boehmen' },
  // ── Skandinavien und Ostseeküste ─────
  { name: 'Jütland', ort: 'Viborg', lon: 9.40, lat: 56.45, reich: 'daenemark' },
  { name: 'Seeland', ort: 'Roskilde', lon: 12.08, lat: 55.64, reich: 'daenemark' },
  { name: 'Schonen', ort: 'Lund', lon: 13.19, lat: 55.70, reich: 'daenemark', anker: [[14.9, 55.1]] },
  { name: 'Pommern', ort: 'Stettin', lon: 14.55, lat: 53.43, reich: 'daenemark' },
  { name: 'Svealand', ort: 'Uppsala', lon: 17.64, lat: 59.86, reich: 'schweden', anker: [[18.5, 57.5]] },
  { name: 'Götaland', ort: 'Skara', lon: 13.44, lat: 58.39, reich: 'schweden' },
  { name: 'Finnland', ort: 'Åbo', lon: 22.27, lat: 60.45, reich: 'schweden' },
  { name: 'Viken', ort: 'Oslo', lon: 10.75, lat: 59.91, reich: 'norwegen' },
  { name: 'Vestlandet', ort: 'Bergen', lon: 5.32, lat: 60.39, reich: 'norwegen', anker: [[-3.0, 59.0], [-1.25, 60.3]] },
  // ── Polen und Baltikum ─────
  { name: 'Großpolen', ort: 'Gnesen', lon: 17.60, lat: 52.53, reich: 'polen' },
  { name: 'Kleinpolen', ort: 'Krakau', lon: 19.94, lat: 50.06, reich: 'polen' },
  { name: 'Schlesien', ort: 'Breslau', lon: 17.04, lat: 51.11, reich: 'polen' },
  { name: 'Prußen', ort: 'Twangste', lon: 20.51, lat: 54.71, reich: 'balten' },
  { name: 'Litauen', ort: 'Kernave', lon: 24.86, lat: 54.89, reich: 'balten' },
  { name: 'Estland', ort: 'Tarbatu', lon: 26.72, lat: 58.38, reich: 'balten', anker: [[22.6, 58.4]] },
  // ── Rus ─────
  { name: 'Nowgorod', ort: 'Nowgorod', lon: 31.27, lat: 58.52, reich: 'nowgorod' },
  { name: 'Polozk', ort: 'Polozk', lon: 28.80, lat: 55.49, reich: 'nowgorod' },
  { name: 'Smolensk', ort: 'Smolensk', lon: 32.05, lat: 54.78, reich: 'kiew' },
  { name: 'Susdal', ort: 'Wladimir', lon: 40.41, lat: 56.13, reich: 'wladimir' },
  { name: 'Beloosero', ort: 'Beloosero', lon: 37.80, lat: 60.03, reich: 'wladimir' },
  { name: 'Rjasan', ort: 'Rjasan', lon: 40.11, lat: 54.27, reich: 'wladimir' },
  { name: 'Tschernigow', ort: 'Tschernigow', lon: 31.29, lat: 51.49, reich: 'kiew' },
  { name: 'Kiew', ort: 'Kiew', lon: 30.52, lat: 50.45, reich: 'kiew' },
  { name: 'Galizien', ort: 'Halitsch', lon: 24.72, lat: 49.12, reich: 'kiew' },
  // ── Steppe und Kaukasus ─────
  { name: 'Dnjepr-Steppe', ort: 'Oleschje', lon: 32.60, lat: 46.60, reich: 'kumanen' },
  { name: 'Don-Steppe', ort: 'Scharukan', lon: 36.23, lat: 49.99, reich: 'kumanen' },
  { name: 'Taurien', ort: 'Sudak', lon: 34.97, lat: 44.85, reich: 'kumanen' },
  { name: 'Kartlien', ort: 'Tiflis', lon: 44.79, lat: 41.69, reich: 'georgien' },
  { name: 'Armenien', ort: 'Ani', lon: 43.57, lat: 40.51, reich: 'georgien' },
  { name: 'Alanien', ort: 'Magas', lon: 44.20, lat: 43.35, reich: 'georgien' },
];
