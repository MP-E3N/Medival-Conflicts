/**
 * raster.js — Landflächen (GeoJSON-Polygone) in ein Zellenraster umrechnen.
 *
 * ZWECK:    Liefert die Landmaske: 1 = Land, 0 = Meer, je Rasterzelle. Dieselbe Scanline füllt auch die
 *           Landschaftszonen aus data/landschaft.js.
 * LIEST:    GeoJSON-FeatureCollection (data/geo/land.js), Gitter aus data/karte.js
 * SCHREIBT: nichts außerhalb des Rückgabewerts
 * REGEL:    Zeile 0 = Norden (latMax). Zellmitte entscheidet: liegt sie im Polygon, ist die Zelle Land.
 * DEBUG:    In Node: `node tests/karte.mjs` misst Landanteil und Laufzeit.
 */

/**
 * @typedef {{ breite: number, hoehe: number, lonMin: number, latMax: number, schritt: number }} Gitter
 */

/**
 * Füllt alle Polygone zeilenweise (Scanline, gerade-ungerade-Regel) in eine Landmaske.
 * WARUM Scanline statt Punkt-in-Polygon je Zelle: 180 000 Zellen × 30 000 Kanten wären zu langsam;
 * so wird jede Kante nur für die Zeilen angefasst, die sie schneidet.
 * @param {{ features: { geometry: { type: string, coordinates: number[][][] } }[] }} geo
 * @param {Gitter} g
 * @returns {Uint8Array} Länge breite × hoehe
 */
export function rasterisiereLand(geo, g) {
  const land = new Uint8Array(g.breite * g.hoehe);
  for (const f of geo.features) {
    if (f.geometry.type !== 'Polygon') continue;
    fuellePolygon(f.geometry.coordinates, g, land);
  }
  return land;
}

/**
 * Füllt ein einzelnes Polygon (z. B. eine Landschaftszone) in eine eigene Maske.
 * Der Ring wird geschlossen, falls der letzte Punkt nicht dem ersten entspricht.
 * @param {number[][]} punkte [lon, lat] des Außenrings
 * @param {Gitter} g
 * @returns {Uint8Array} 1 = Zellmitte liegt im Polygon
 */
export function rasterisierePolygon(punkte, g) {
  const maske = new Uint8Array(g.breite * g.hoehe);
  const erster = punkte[0];
  const letzter = punkte[punkte.length - 1];
  const ring = erster[0] === letzter[0] && erster[1] === letzter[1] ? punkte : [...punkte, erster];
  fuellePolygon([ring], g, maske);
  return maske;
}

/**
 * Ein Polygon (Außenring + Löcher) füllen. Löcher ergeben sich von selbst aus der Gerade-ungerade-Regel.
 * @param {number[][][]} ringe
 * @param {Gitter} g
 * @param {Uint8Array} land
 */
function fuellePolygon(ringe, g, land) {
  /** @type {number[][]} Schnittpunkte (Längengrade) je Zeile */
  const schnitte = Array.from({ length: g.hoehe }, () => []);
  for (const ring of ringe) {
    for (let i = 0; i + 1 < ring.length; i++) {
      kanteEintragen(ring[i], ring[i + 1], g, schnitte);
    }
  }
  for (let zeile = 0; zeile < g.hoehe; zeile++) {
    const s = schnitte[zeile];
    if (s.length < 2) continue;
    s.sort((a, b) => a - b);
    for (let k = 0; k + 1 < s.length; k += 2) spanneFuellen(s[k], s[k + 1], zeile, g, land);
  }
}

/**
 * Trägt den Schnitt einer Kante mit jeder Zeilenmitte ein, die sie kreuzt.
 * WARUM halboffen [unten, oben): Ein Eckpunkt genau auf einer Zeilenmitte darf nur einmal zählen,
 * sonst kippt die Gerade-ungerade-Regel und eine halbe Zeile wird falsch gefüllt.
 * @param {number[]} a [lon, lat]
 * @param {number[]} b [lon, lat]
 * @param {Gitter} g
 * @param {number[][]} schnitte
 */
function kanteEintragen(a, b, g, schnitte) {
  const [lon1, lat1] = a;
  const [lon2, lat2] = b;
  if (lat1 === lat2) return;
  const unten = Math.min(lat1, lat2);
  const oben = Math.max(lat1, lat2);
  const ersteZeile = Math.max(0, Math.floor((g.latMax - oben) / g.schritt - 0.5));
  const letzteZeile = Math.min(g.hoehe - 1, Math.ceil((g.latMax - unten) / g.schritt - 0.5));
  for (let zeile = ersteZeile; zeile <= letzteZeile; zeile++) {
    const lat = g.latMax - (zeile + 0.5) * g.schritt;
    if (lat < unten || lat >= oben) continue;
    schnitte[zeile].push(lon1 + ((lat - lat1) * (lon2 - lon1)) / (lat2 - lat1));
  }
}

/**
 * Setzt alle Zellen einer Zeile auf Land, deren Mitte zwischen zwei Schnittpunkten liegt.
 * @param {number} lonVon
 * @param {number} lonBis
 * @param {number} zeile
 * @param {Gitter} g
 * @param {Uint8Array} land
 */
function spanneFuellen(lonVon, lonBis, zeile, g, land) {
  const von = Math.max(0, Math.ceil((lonVon - g.lonMin) / g.schritt - 0.5));
  const bis = Math.min(g.breite - 1, Math.ceil((lonBis - g.lonMin) / g.schritt - 0.5) - 1);
  const basis = zeile * g.breite;
  for (let spalte = von; spalte <= bis; spalte++) land[basis + spalte] = 1;
}
