/**
 * relief.js — die Landfläche als ein Gitter-Mesh mit Höhen (ein Draw-Call für ganz Europa).
 *
 * ZWECK:   Ein Gitterpunkt je Rasterzelle auf der Zellmitte (570 × 325 ≈ 185 000 Punkte, ≈ 370 000 Dreiecke).
 *          Meerzellen liegen unter der Meeresfläche; wo das Relief sie schneidet, entsteht die Küste.
 * LIEST:   Höhenfeld aus hoehe.js (nur lesen)
 * LIEFERT: erstelleRelief(feld, material) → THREE.Mesh
 * REGEL:   Dreiecksteilung exakt wie rohHoehe() in hoehe.js: (a, b, d) + (b, c, d), Diagonale b–d.
 *          Sonst schweben Holdings und Grenzen über dem Mesh oder versinken darin.
 * WARUM 1:1 statt jede 2. Zelle: Bei halber Auflösung verschwinden Inseln und Landzungen aus einer Zelle.
 */
import * as THREE from 'three';

/**
 * @param {import('./hoehe.js').Hoehenfeld} feld
 * @param {THREE.Material} material färbt die Fläche (faerbung.js)
 * @returns {THREE.Mesh}
 */
export function erstelleRelief(feld, material) {
  const { breite, hoehe, werte, x0, z0, dx, dz } = feld;
  const lage = new Float32Array(breite * hoehe * 3);
  const normale = new Float32Array(breite * hoehe * 3);
  for (let j = 0; j < hoehe; j++) {
    for (let i = 0; i < breite; i++) {
      const k = j * breite + i;
      lage[3 * k] = x0 + i * dx;
      lage[3 * k + 1] = werte[k];
      lage[3 * k + 2] = z0 + j * dz;
      // Normale aus zentralen Differenzen: Fläche y = h(x, z) → n ∝ (−∂h/∂x, 1, −∂h/∂z)
      const links = i > 0 ? k - 1 : k;
      const rechts = i < breite - 1 ? k + 1 : k;
      const oben = j > 0 ? k - breite : k;
      const unten = j < hoehe - 1 ? k + breite : k;
      const nx = -(werte[rechts] - werte[links]) / ((rechts - links) * dx);
      const nz = -(werte[unten] - werte[oben]) / (((unten - oben) / breite) * dz);
      const l = Math.hypot(nx, 1, nz);
      normale[3 * k] = nx / l;
      normale[3 * k + 1] = 1 / l;
      normale[3 * k + 2] = nz / l;
    }
  }
  const index = new Uint32Array((breite - 1) * (hoehe - 1) * 6);
  let n = 0;
  for (let j = 0; j < hoehe - 1; j++) {
    for (let i = 0; i < breite - 1; i++) {
      const a = j * breite + i; // links oben (Norden = −z)
      const b = a + breite;     // links unten
      const c = b + 1;          // rechts unten
      const d = a + 1;          // rechts oben
      index[n++] = a; index[n++] = b; index[n++] = d;
      index[n++] = b; index[n++] = c; index[n++] = d;
    }
  }
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.BufferAttribute(lage, 3));
  geometrie.setAttribute('normal', new THREE.BufferAttribute(normale, 3));
  geometrie.setIndex(new THREE.BufferAttribute(index, 1));
  geometrie.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometrie, material);
  mesh.name = 'relief';
  return mesh;
}
