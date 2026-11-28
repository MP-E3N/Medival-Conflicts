/**
 * stil.js — gemeinsame Darstellungskonstanten der Karte (Licht, Kartenrand).
 *
 * ZWECK:   Eine Stelle für Werte, die mehrere Grafikdateien gleich brauchen (Relief, Meer, Renderer).
 * LIEFERT: SONNE, RAND_FARBE, RAND_KM
 * REGEL:   Entscheidung 4 (Runde 1): Darstellungskonstanten stehen benannt in src/grafik, Spielwerte in data/.
 *          Kein three-Import — die Werte sind auch in Node lesbar.
 */

/**
 * Richtung ZUR Sonne (normiert): aus Nordwest (−x = Westen, −z = Norden), etwa 45° hoch.
 * WARUM Nordwest: Kartenbrauch der Schummerung — Hänge nach NW hell, nach SO dunkel; so liest das Auge
 * Berge als erhaben und nicht als Täler.
 */
export const SONNE = normiert(-0.5, 0.72, -0.5);

/** Hintergrund und Farbe jenseits des Kartenrands; Land und Meer blenden dorthin aus. */
export const RAND_FARBE = '#1c2f3d';

/**
 * km, über die Land und Meer am Kartenrand ausblenden.
 * WARUM: Das Raster schneidet Skandinavien (62° N), Russland/Kaukasus (46° O) und Nordafrika (29,5° N)
 * hart ab — ohne Ausblenden sähe man eine Schnittkante.
 */
export const RAND_KM = 220;

/** @returns {{ x: number, y: number, z: number }} */
function normiert(x, y, z) {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
}
