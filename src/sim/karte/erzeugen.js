/**
 * erzeugen.js — baut aus Geodaten und Regionsliste die fertige Karte.
 *
 * ZWECK:    Ein Aufruf liefert alles, was Simulation, Grafik und Oberfläche über die Karte wissen müssen.
 * LIEST:    data/geo/land.js, data/regionen.js, data/reiche.js, data/karte.js
 * SCHREIBT: nichts — die Karte ist nach dem Erzeugen unveränderlich und NICHT Teil des Spielstands
 *           (sie entsteht bei jedem Start gleich neu, E-003).
 * REGEL:    PROJEKT.md „Schnittstellen → Karte“. Kein DOM, kein Zufall: läuft unverändert in Node.
 * DEBUG:    `spiel.karte` im Browser; `node tests/karte.mjs` für Zahlen.
 */
import { KARTE } from '../../../data/karte.js';
import { LAND_GEO } from '../../../data/geo/land.js';
import { REGIONEN } from '../../../data/regionen.js';
import { REICHE } from '../../../data/reiche.js';
import { rasterisiereLand } from './raster.js';
import { lasseRegionenWachsen, inselnAnhaengen, findeNachbarn } from './regionen.js';

/** Geländearten je Zelle. 0 = Meer. Farben und Wirkung kommen später aus data/gelaende.js. */
export const GELAENDE = { MEER: 0, EBENE: 1 };

/**
 * @typedef {Object} Region
 * @property {number} id
 * @property {string} name
 * @property {string} ort        Name des Hauptorts (= Holding)
 * @property {number} reich      Reichs-ID beim Spielstart
 * @property {number} lon
 * @property {number} lat
 * @property {number} zelle      Rasterzelle des Hauptorts
 * @property {number} x          Weltposition des Hauptorts (km)
 * @property {number} z
 * @property {number} flaeche    Anzahl Landzellen
 * @property {number[]} nachbarn Regions-IDs über Land
 */

/**
 * @typedef {Object} Karte
 * @property {number} breite      Zellen in Ost-West-Richtung
 * @property {number} hoehe       Zellen in Nord-Süd-Richtung (Zeile 0 = Norden)
 * @property {number} zellBreite  km je Zelle in x
 * @property {number} zellTiefe   km je Zelle in z
 * @property {number} weltBreite  km gesamt in x
 * @property {number} weltTiefe   km gesamt in z
 * @property {Uint8Array} land
 * @property {Int16Array} region  Regions-ID je Zelle, −1 = Meer
 * @property {Uint8Array} gelaende GELAENDE-Wert je Zelle
 * @property {Float32Array} hoehenwert 0..1 je Zelle (0 = Küstenniveau, 1 = Hochgebirge)
 * @property {Region[]} regionen
 * @property {{ id: number, schluessel: string, name: string, farbe: string }[]} reiche
 * @property {(lon: number, lat: number) => { x: number, z: number }} zuWelt
 * @property {(zelle: number) => { x: number, z: number }} zelleZuWelt  Mitte der Zelle
 * @property {(x: number, z: number) => number} weltZuZelle             −1 außerhalb
 */

/**
 * Erzeugt die Europakarte.
 * @param {{ regionen?: typeof REGIONEN, reiche?: typeof REICHE }} [ueberschreiben] für Tests
 * @returns {Karte}
 */
export function erstelleKarte(ueberschreiben = {}) {
  const regionDefs = ueberschreiben.regionen ?? REGIONEN;
  const reichDefs = ueberschreiben.reiche ?? REICHE;
  const k = KARTE;
  const breite = Math.round((k.lonMax - k.lonMin) / k.schritt);
  const hoehe = Math.round((k.latMax - k.latMin) / k.schritt);
  const kmX = k.kmProGrad * Math.cos((k.latMitte * Math.PI) / 180);
  const lonMitte = (k.lonMin + k.lonMax) / 2;
  const latMitte = (k.latMin + k.latMax) / 2;

  const zuWelt = (lon, lat) => ({ x: (lon - lonMitte) * kmX, z: -(lat - latMitte) * k.kmProGrad });
  const zelleZuLonLat = (zelle) => {
    const sx = zelle % breite;
    const sy = (zelle - sx) / breite;
    return { lon: k.lonMin + (sx + 0.5) * k.schritt, lat: k.latMax - (sy + 0.5) * k.schritt };
  };
  const zelleZuWelt = (zelle) => { const p = zelleZuLonLat(zelle); return zuWelt(p.lon, p.lat); };
  const weltZuZelle = (x, z) => {
    const lon = x / kmX + lonMitte;
    const lat = -z / k.kmProGrad + latMitte;
    const sx = Math.floor((lon - k.lonMin) / k.schritt);
    const sy = Math.floor((k.latMax - lat) / k.schritt);
    if (sx < 0 || sy < 0 || sx >= breite || sy >= hoehe) return -1;
    return sy * breite + sx;
  };

  const land = rasterisiereLand(LAND_GEO, { breite, hoehe, lonMin: k.lonMin, latMax: k.latMax, schritt: k.schritt });

  const reichId = new Map(reichDefs.map((r, i) => [r.schluessel, i]));
  const startzellen = regionDefs.map((r) => naechsteLandzelle(land, breite, hoehe, weltZuZelle(zuWelt(r.lon, r.lat).x, zuWelt(r.lon, r.lat).z)));
  const region = lasseRegionenWachsen(land, breite, hoehe, startzellen, null);
  const hauptorte = regionDefs.map((r) => zuWelt(r.lon, r.lat));
  inselnAnhaengen(region, land, breite, hoehe, zelleZuWelt, hauptorte);

  const flaechen = new Array(regionDefs.length).fill(0);
  for (let i = 0; i < region.length; i++) if (region[i] >= 0) flaechen[region[i]]++;
  const nachbarn = findeNachbarn(region, breite, hoehe, regionDefs.length);

  const gelaende = new Uint8Array(land.length);
  for (let i = 0; i < land.length; i++) gelaende[i] = land[i] ? GELAENDE.EBENE : GELAENDE.MEER;

  /** @type {Region[]} */
  const regionen = regionDefs.map((r, id) => {
    const rid = reichId.get(r.reich);
    if (rid === undefined) throw new Error(`Region ${r.name}: unbekanntes Reich „${r.reich}“`);
    return {
      id, name: r.name, ort: r.ort, reich: rid, lon: r.lon, lat: r.lat,
      zelle: startzellen[id], ...hauptorte[id], flaeche: flaechen[id], nachbarn: nachbarn[id],
    };
  });

  return {
    breite, hoehe,
    zellBreite: k.schritt * kmX, zellTiefe: k.schritt * k.kmProGrad,
    weltBreite: breite * k.schritt * kmX, weltTiefe: hoehe * k.schritt * k.kmProGrad,
    land, region, gelaende, hoehenwert: new Float32Array(land.length),
    regionen,
    reiche: reichDefs.map((r, id) => ({ id, ...r })),
    zuWelt, zelleZuWelt, weltZuZelle,
  };
}

/**
 * Sucht ab `zelle` spiralförmig die nächste Landzelle (Hauptorte an der Küste fallen sonst ins Meer).
 * @returns {number} Zellindex oder −1, wenn im Umkreis von 6 Zellen kein Land liegt
 */
function naechsteLandzelle(land, breite, hoehe, zelle) {
  if (zelle >= 0 && land[zelle]) return zelle;
  if (zelle < 0) return -1;
  const x0 = zelle % breite;
  const y0 = (zelle - x0) / breite;
  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = x0 + dx;
        const y = y0 + dy;
        if (x < 0 || y < 0 || x >= breite || y >= hoehe) continue;
        if (land[y * breite + x]) return y * breite + x;
      }
    }
  }
  return -1;
}
