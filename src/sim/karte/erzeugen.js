/**
 * erzeugen.js — baut aus Geodaten, Gebirgen, Zonen und Regionsliste die fertige Karte.
 *
 * ZWECK:    Ein Aufruf liefert alles, was Simulation, Grafik und Oberfläche über die Karte wissen müssen.
 * LIEST:    data/geo/land.js, data/karte.js, data/regionen.js, data/reiche.js, data/gebirge.js,
 *           data/landschaft.js, data/gelaende.js
 * SCHREIBT: nichts — die Karte ist nach dem Erzeugen unveränderlich und NICHT Teil des Spielstands
 *           (sie entsteht bei jedem Start gleich neu, E-003).
 * REGEL:    PROJEKT.md „Schnittstellen → Karte“. Kein DOM, kein Math.random: läuft unverändert in Node.
 * ABLAUF:   Land rastern → Meerengen aufschneiden → Höhe → Gelände → Regionen wachsen → Inseln anhängen →
 *           Splitter aufräumen → Flächen, Nachbarn, vorherrschendes Gelände, Meerengen-Liste.
 * DEBUG:    `spiel.karte` im Browser; `node tests/karte.mjs` für Zahlen.
 */
import { KARTE, MEERENGEN } from '../../../data/karte.js';
import { LAND_GEO } from '../../../data/geo/land.js';
import { REGIONEN } from '../../../data/regionen.js';
import { REICHE } from '../../../data/reiche.js';
import { KAEMME, SOCKEL, HOEHE_REGELN } from '../../../data/gebirge.js';
import { ZONEN, ZONEN_REGELN } from '../../../data/landschaft.js';
import { G } from '../../../data/gelaende.js';
import { erstelleGitter, naechsteLandzelle } from './gitter.js';
import { rasterisiereLand } from './raster.js';
import { schneideKanaele, erstelleMeerengen } from './meerengen.js';
import { berechneHoehe } from './hoehe.js';
import { berechneGelaende, berechneWachstumskosten, vorherrschendesGelaende } from './gelaende.js';
import { lasseRegionenWachsen, inselnAnhaengen, raeumeSplitterAuf, findeNachbarn } from './regionen.js';

/** Regions-IDs ≤ 254 (Grafik legt die ID in ein 8-Bit-Bild, 255 = Meer). */
const HOECHSTE_REGIONS_ID = 254;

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
 * @property {number} gelaende   Kennzahl der häufigsten Geländeart (Gleichstand → kleinere Kennzahl)
 */

/**
 * @typedef {Object} Karte
 * @property {number} breite      Zellen in Ost-West-Richtung
 * @property {number} hoehe       Zellen in Nord-Süd-Richtung (Zeile 0 = Norden)
 * @property {number} zellBreite  km je Zelle in x
 * @property {number} zellTiefe   km je Zelle in z
 * @property {number} weltBreite  km gesamt in x
 * @property {number} weltTiefe   km gesamt in z
 * @property {Uint8Array} land    1 = Land — Land/Meer immer hieraus lesen, nie aus region < 0
 * @property {Int16Array} region  Regions-ID je Zelle, −1 = Meer
 * @property {Uint8Array} gelaende Kennzahl je Zelle (Index in data/gelaende.js, 0 = Meer)
 * @property {Float32Array} hoehenwert 0..1 je Zelle (0 = Küstenniveau, 1 = Hochgebirge), glatt
 * @property {Region[]} regionen
 * @property {{ id: number, schluessel: string, name: string, farbe: string }[]} reiche
 * @property {import('./meerengen.js').Meerenge[]} meerengen
 * @property {(lon: number, lat: number) => { x: number, z: number }} zuWelt
 * @property {(zelle: number) => { x: number, z: number }} zelleZuWelt  Mitte der Zelle
 * @property {(x: number, z: number) => number} weltZuZelle             −1 außerhalb
 */

/**
 * Erzeugt die Europakarte.
 * @param {{ regionen?: typeof REGIONEN, reiche?: typeof REICHE }} [ueberschreiben] für kleine Testkarten
 * @returns {Karte}
 */
export function erstelleKarte(ueberschreiben = {}) {
  const regionDefs = ueberschreiben.regionen ?? REGIONEN;
  const reichDefs = ueberschreiben.reiche ?? REICHE;
  if (regionDefs.length - 1 > HOECHSTE_REGIONS_ID) throw new Error(`${regionDefs.length} Regionen — höchstens ${HOECHSTE_REGIONS_ID + 1} erlaubt`);
  const g = erstelleGitter(KARTE);
  const { breite, hoehe } = g;

  const land = rasterisiereLand(LAND_GEO, g);
  schneideKanaele(land, g, MEERENGEN);

  const hoehen = berechneHoehe(land, g, { kaemme: KAEMME, sockel: SOCKEL, regeln: HOEHE_REGELN, startwert: KARTE.rauschStartwert });
  const gelaende = berechneGelaende(land, g, hoehen, { zonen: ZONEN, verwackelnZellen: ZONEN_REGELN.verwackelnZellen, startwert: KARTE.rauschStartwert });

  const quellen = regionDefs.map((r) => [
    naechsteLandzelle(land, g, g.lonLatZuZelle(r.lon, r.lat), `Region ${r.name} (${r.ort} ${r.lon}, ${r.lat})`),
    ...(r.anker ?? []).map(([lon, lat]) => naechsteLandzelle(land, g, g.lonLatZuZelle(lon, lat), `Anker von ${r.name} (${lon}, ${lat})`)),
  ]);
  // Ein Hauptort steht auf freiem Feld: nie mitten im Wald oder Sumpf (Stichprobe „Paris = Ebene“).
  for (const [hauptort] of quellen) if (gelaende[hauptort] === G.WALD || gelaende[hauptort] === G.SUMPF) gelaende[hauptort] = G.EBENE;

  const region = lasseRegionenWachsen(land, breite, hoehe, quellen, berechneWachstumskosten(gelaende, hoehen.hoehenwert));
  inselnAnhaengen(region, land, breite, hoehe);
  raeumeSplitterAuf(region, breite, hoehe, quellen);

  const flaechen = new Array(regionDefs.length).fill(0);
  for (let i = 0; i < region.length; i++) if (region[i] >= 0) flaechen[region[i]]++;
  const nachbarn = findeNachbarn(region, breite, hoehe, regionDefs.length);
  const regionGelaende = vorherrschendesGelaende(region, gelaende, regionDefs.length);

  const reichId = new Map(reichDefs.map((r, i) => [r.schluessel, i]));
  /** @type {Region[]} */
  const regionen = regionDefs.map((r, id) => {
    const rid = reichId.get(r.reich);
    if (rid === undefined) throw new Error(`Region ${r.name}: unbekanntes Reich „${r.reich}“`);
    return {
      id, name: r.name, ort: r.ort, reich: rid, lon: r.lon, lat: r.lat,
      zelle: quellen[id][0], ...g.zuWelt(r.lon, r.lat), flaeche: flaechen[id], nachbarn: nachbarn[id],
      gelaende: regionGelaende[id],
    };
  });

  return {
    breite, hoehe,
    zellBreite: g.zellBreite, zellTiefe: g.zellTiefe, weltBreite: g.weltBreite, weltTiefe: g.weltTiefe,
    land, region, gelaende, hoehenwert: hoehen.hoehenwert,
    regionen,
    reiche: reichDefs.map((r, id) => ({ id, ...r })),
    meerengen: erstelleMeerengen(land, region, g, MEERENGEN),
    zuWelt: g.zuWelt, zelleZuWelt: g.zelleZuWelt, weltZuZelle: g.weltZuZelle,
  };
}
