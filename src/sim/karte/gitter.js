/**
 * gitter.js — das Zellenraster der Europakarte: Größe, Projektion, Umrechnung Grad ↔ Zelle ↔ Welt.
 *
 * ZWECK:    Eine Stelle für alle Umrechnungen, damit Raster, Höhen, Zonen und Regionen dieselben Zellen meinen.
 * LIEST:    data/karte.js (Ausschnitt, Schrittweite, Projektion)
 * SCHREIBT: nichts
 * LIEFERT:  erstelleGitter(karteWerte) → Gitter · naechsteLandzelle(land, gitter, zelle, wer)
 * REGEL:    Zeile 0 = Norden. 1 Welteinheit = 1 km, Welt-Ursprung = Kartenmitte, Norden = −z (E-004).
 * DEBUG:    `spiel.karte.zuWelt(2.35, 48.86)` → Weltpunkt von Paris.
 */

/** Wie weit (in Zellen) ein Hauptort neben dem Land liegen darf; Küstenorte fallen im Raster oft ins Meer. */
const SUCHRADIUS_ZELLEN = 6;

/**
 * @typedef {Object} Gitter
 * @property {number} breite  @property {number} hoehe       Zellen
 * @property {number} lonMin  @property {number} latMax      Grad (Nordwestecke)
 * @property {number} schritt                                Grad je Zelle
 * @property {number} zellBreite @property {number} zellTiefe km je Zelle
 * @property {number} weltBreite @property {number} weltTiefe km gesamt
 * @property {(lon: number, lat: number) => { x: number, z: number }} zuWelt
 * @property {(zelle: number) => { x: number, z: number }} zelleZuWelt   Mitte der Zelle
 * @property {(x: number, z: number) => number} weltZuZelle             −1 außerhalb
 * @property {(lon: number, lat: number) => number} lonLatZuZelle       −1 außerhalb
 */

/**
 * Baut das Raster aus den festen Kartenwerten.
 * @param {{ lonMin: number, lonMax: number, latMin: number, latMax: number, schritt: number, latMitte: number, kmProGrad: number }} k
 * @returns {Gitter}
 */
export function erstelleGitter(k) {
  const breite = Math.round((k.lonMax - k.lonMin) / k.schritt);
  const hoehe = Math.round((k.latMax - k.latMin) / k.schritt);
  const kmX = k.kmProGrad * Math.cos((k.latMitte * Math.PI) / 180); // 180: Grad → Bogenmaß
  const lonZentrum = (k.lonMin + k.lonMax) / 2;
  const latZentrum = (k.latMin + k.latMax) / 2;

  const zuWelt = (lon, lat) => ({ x: (lon - lonZentrum) * kmX, z: -(lat - latZentrum) * k.kmProGrad });
  const lonLatZuZelle = (lon, lat) => {
    const sx = Math.floor((lon - k.lonMin) / k.schritt);
    const sy = Math.floor((k.latMax - lat) / k.schritt);
    if (sx < 0 || sy < 0 || sx >= breite || sy >= hoehe) return -1;
    return sy * breite + sx;
  };
  const zelleZuWelt = (zelle) => {
    const sx = zelle % breite;
    const sy = (zelle - sx) / breite;
    return zuWelt(k.lonMin + (sx + 0.5) * k.schritt, k.latMax - (sy + 0.5) * k.schritt);
  };
  const weltZuZelle = (x, z) => lonLatZuZelle(x / kmX + lonZentrum, -z / k.kmProGrad + latZentrum);

  return {
    breite, hoehe, lonMin: k.lonMin, latMax: k.latMax, schritt: k.schritt,
    zellBreite: k.schritt * kmX, zellTiefe: k.schritt * k.kmProGrad,
    weltBreite: breite * k.schritt * kmX, weltTiefe: hoehe * k.schritt * k.kmProGrad,
    zuWelt, zelleZuWelt, weltZuZelle, lonLatZuZelle,
  };
}

/**
 * Sucht ab `zelle` ringförmig die nächste Landzelle (Hauptorte an der Küste fallen sonst ins Meer).
 * WARUM Fehler statt −1: Ein Hauptort im Meer oder außerhalb der Karte ist ein Datenfehler in data/regionen.js;
 * still −1 hieße, die Region fehlt ohne Hinweis (Frühwarnung des Lead-Programmierers, Runde 1).
 * @param {Uint8Array} land
 * @param {Gitter} g
 * @param {number} zelle Startzelle (−1 = außerhalb der Karte)
 * @param {string} wer   Beschreibung für die Fehlermeldung, z. B. „Region Flandern (Brügge 3.22, 51.21)“
 * @returns {number} Zellindex einer Landzelle
 */
export function naechsteLandzelle(land, g, zelle, wer) {
  if (zelle < 0) throw new Error(`${wer}: liegt außerhalb der Karte (data/karte.js)`);
  if (land[zelle]) return zelle;
  const x0 = zelle % g.breite;
  const y0 = (zelle - x0) / g.breite;
  for (let r = 1; r <= SUCHRADIUS_ZELLEN; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = x0 + dx;
        const y = y0 + dy;
        if (x < 0 || y < 0 || x >= g.breite || y >= g.hoehe) continue;
        if (land[y * g.breite + x]) return y * g.breite + x;
      }
    }
  }
  throw new Error(`${wer}: kein Land im Umkreis von ${SUCHRADIUS_ZELLEN} Zellen — Koordinaten prüfen`);
}
