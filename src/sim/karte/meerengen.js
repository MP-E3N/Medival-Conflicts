/**
 * meerengen.js — Meerengen: zu schmale Wasserstraßen im Raster aufschneiden und als Übergänge auflisten.
 *
 * ZWECK:    1. Kanäle (z. B. Dardanellen) als Meer ins Landraster schneiden, damit Regionen nicht darüber wachsen.
 *           2. `karte.meerengen` liefern: je Meerenge die beiden Uferzellen — Grundlage für Seewege ab M2.
 * LIEST:    data/karte.js (MEERENGEN), Landmaske, Regionsraster
 * SCHREIBT: schneideKanaele verändert die übergebene Landmaske (nur während der Erzeugung)
 * REGEL:    PROJEKT.md „Karte“: Regionen wachsen nur über Land; Meerengen verbinden erst ab M2 (Spielmechanik).
 * DEBUG:    `spiel.karte.meerengen` im Browser · Messskript des Kartenbauers prüft, dass der Kanal offen ist.
 */
import { naechsteLandzelle } from './gitter.js';

/** Schrittweite beim Abtasten eines Kanal-Linienzugs (Grad); deutlich feiner als eine Zelle (0,1°). */
const ABTASTUNG_GRAD = 0.01;

/**
 * @typedef {Object} Meerenge
 * @property {string} name
 * @property {[number, number]} zellen    Uferzelle A und B (Landzellen)
 * @property {[number, number]} regionen  Regions-ID am Ufer A und B
 * @property {number} breiteKm            Abstand der beiden Uferzellen (Mitte zu Mitte, ganze km)
 */

/**
 * Schneidet alle Kanäle aus MEERENGEN als 4er-zusammenhängende Meerzellen in die Landmaske.
 * WARUM 4er-zusammenhängend: Nur dann ist das Wasser auch für Wegfindung über gerade Nachbarn durchgängig;
 * eine nur diagonal offene Enge gilt im Raster als zu.
 * Vorher setzt es die Punkte aus `land` auf Land (Landbrücken, die das Raster verschluckt hat).
 * @param {Uint8Array} land wird verändert
 * @param {import('./gitter.js').Gitter} g
 * @param {{ kanal?: number[][], land?: number[][] }[]} defs
 * @returns {number} Anzahl der geänderten Zellen
 */
export function schneideKanaele(land, g, defs) {
  let geaendert = 0;
  for (const def of defs) {
    for (const [lon, lat] of def.land ?? []) {
      const zelle = g.lonLatZuZelle(lon, lat);
      if (zelle >= 0 && !land[zelle]) { land[zelle] = 1; geaendert++; }
    }
    if (!def.kanal) continue;
    for (const zelle of kanalZellen(def.kanal, g)) {
      if (land[zelle]) { land[zelle] = 0; geaendert++; }
    }
  }
  return geaendert;
}

/**
 * Alle Zellen, die ein Linienzug berührt, als Kette mit nur geraden Schritten.
 * @param {number[][]} punkte [lon, lat]
 * @param {import('./gitter.js').Gitter} g
 * @returns {number[]}
 */
function kanalZellen(punkte, g) {
  const zellen = [];
  let vorher = -1;
  for (let i = 0; i + 1 < punkte.length; i++) {
    const [lon1, lat1] = punkte[i];
    const [lon2, lat2] = punkte[i + 1];
    const schritte = Math.ceil(Math.max(Math.abs(lon2 - lon1), Math.abs(lat2 - lat1)) / ABTASTUNG_GRAD);
    for (let s = 0; s <= schritte; s++) {
      const zelle = g.lonLatZuZelle(lon1 + ((lon2 - lon1) * s) / schritte, lat1 + ((lat2 - lat1) * s) / schritte);
      if (zelle < 0 || zelle === vorher) continue;
      if (vorher >= 0) {
        // Diagonaler Sprung → eine Ecke einfügen (erst waagrecht, dann senkrecht), damit die Kette 4er-dicht ist.
        const ax = vorher % g.breite;
        const ay = (vorher - ax) / g.breite;
        const bx = zelle % g.breite;
        const by = (zelle - bx) / g.breite;
        if (ax !== bx && ay !== by) zellen.push(ay * g.breite + bx);
      }
      zellen.push(zelle);
      vorher = zelle;
    }
  }
  return zellen;
}

/**
 * Liste der Meerengen mit ihren Uferzellen und Regionen.
 * @param {Uint8Array} land
 * @param {Int16Array} region
 * @param {import('./gitter.js').Gitter} g
 * @param {{ name: string, ufer: number[][] }[]} defs
 * @returns {Meerenge[]}
 */
export function erstelleMeerengen(land, region, g, defs) {
  return defs.map((def) => {
    const [a, b] = def.ufer.map(([lon, lat], i) =>
      naechsteLandzelle(land, g, g.lonLatZuZelle(lon, lat), `Meerenge ${def.name}, Ufer ${i + 1} (${lon}, ${lat})`));
    const pa = g.zelleZuWelt(a);
    const pb = g.zelleZuWelt(b);
    return {
      name: def.name,
      zellen: [a, b],
      regionen: [region[a], region[b]],
      breiteKm: Math.round(Math.hypot(pa.x - pb.x, pa.z - pb.z)),
    };
  });
}
