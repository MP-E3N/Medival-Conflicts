/**
 * route.js — eine Linie auf dem Relief (ein Draw-Call): der laufende Marsch oder die Vorschau am Mauszeiger,
 *            mit roten Stücken über langsamem Gelände.
 *
 * ZWECK:   Weltpunkte (x, z, …) einer Route → Linienstücke auf der Oberfläche, in Bildpunkten breit
 *          (LineMaterial aus three/addons, Vertexfarben). kartenansicht.js legt zwei Linien an: Marsch kräftig hell,
 *          Vorschau dünner und blasser — beide gleichzeitig sichtbar (Runde 4, Entscheidung 7).
 * LIEST:   Höhenfeld (hoeheBei), Routenpunkte und Rot-Kennung je Stück (nur lesen), Bildgröße (kartenansicht.js)
 * LIEFERT: erstelleRoute(feld, stil = 'marsch'|'vorschau') → { linie, zeige(punkte | null, rot?), vorBild(bild),
 *          stuecke(), roteStuecke(), entsorge() }
 * REGEL:   Puffer (Lage und Farbe) einmal angelegt (MAX_STUECKE); zeige() schreibt nur hinein → kein Speicherzuwachs
 *          bei Routenwechsel. Ohne Tiefentest und mit Reihenfolge 1 bzw. 1,1: nie im Relief versunken, der Marsch
 *          liegt über der Vorschau, Marker (1,5), Burgen und Figuren (2) liegen darüber. Nur bei Routenwechsel.
 *          Rot = Runde 5, Entscheidung 1 (MARSCH.langsamGelaende, Zielzelle des Schritts; gerechnet in heerkurven.js).
 * WARUM Vertexfarben: Rot je Stück kostet so keinen weiteren Draw-Call (Instanzfarbe Anfang/Ende je Stück).
 * WARUM unterteilt: Zwischen zwei Punkten folgt eine gerade Linie dem Relief nur auf Mesh-Kanten; lange Stücke
 *          schnitten sonst durch Hänge oder schwebten. Stücke ≤ ½ Zelle, Höhe je Stützpunkt.
 * WARUM Schrittweite adaptiv: Mit 8 Halten wird eine Route bis ~5.200 Stücke lang (Frühwarnung Runde 4) → für
 *          lange Routen werden die Stücke länger statt die Route abzuschneiden.
 */
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { hoeheBei } from './hoehe.js';

/** Höchstens so viele Linienstücke (Paris → Konstantinopel braucht etwa 700). */
const MAX_STUECKE = 4096;
/** Länge eines Stücks in Zellen (kürzeste Länge; lange Routen bekommen längere Stücke). */
const STUECK_ZELLEN = 0.5;
/** km über der Oberfläche (nur fürs Auge; ohne Tiefentest gibt es kein Flimmern). */
export const ANHEBUNG = 0.3;
/**
 * Farbe, Rot über langsamem Gelände, Breite in Bildpunkten und Zeichenreihenfolge je Linie. Weiß/Blaugrau statt
 * Gold/Gelb (PROJEKT.md §11); Rot als Warnung (Nutzerwunsch Runde 5), bei der Vorschau blasser.
 */
const STIL = {
  marsch: { farbe: '#fbf6ea', rot: '#d8432f', breite: 3, reihenfolge: 1.1 },
  vorschau: { farbe: '#d5dde2', rot: '#e0826f', breite: 2, reihenfolge: 1 },
};

/**
 * @param {import('./hoehe.js').Hoehenfeld} feld
 * @param {'marsch'|'vorschau'} [stilName]
 */
export function erstelleRoute(feld, stilName = 'marsch') {
  const stil = STIL[stilName];
  const puffer = new Float32Array(MAX_STUECKE * 6); // je Stück: Anfang x, y, z, Ende x, y, z
  const farben = new Float32Array(MAX_STUECKE * 6); // je Stück: Anfang r, g, b, Ende r, g, b
  const geometrie = new LineSegmentsGeometry();
  geometrie.setPositions(puffer); // übernimmt genau diesen Puffer (Float32Array) → später nur hineinschreiben
  geometrie.setColors(farben);
  const daten = /** @type {any} */ (geometrie.attributes.instanceStart).data;
  const farbDaten = /** @type {any} */ (geometrie.attributes.instanceColorStart).data;
  geometrie.instanceCount = 0;
  const material = new LineMaterial({ color: '#ffffff', vertexColors: true, linewidth: stil.breite, depthTest: false, depthWrite: false });
  const linie = new LineSegments2(geometrie, material);
  linie.name = `route-${stilName}`;
  linie.frustumCulled = false; // WARUM: Hüllkugel stammt vom leeren Puffer
  linie.renderOrder = stil.reihenfolge;
  linie.visible = false;
  const weiss = new THREE.Color(stil.farbe);
  const rot = new THREE.Color(stil.rot);
  const kuerzest = STUECK_ZELLEN * Math.min(feld.dx, feld.dz);
  /** Zahl der geschriebenen Stücke, davon rot, und der letzte Stützpunkt */
  let n = 0;
  let roteStuecke = 0;
  const letzter = { x: 0, y: 0, z: 0, da: false };

  function stuetzpunkt(x, z, farbe) {
    const y = hoeheBei(feld, x, z) + ANHEBUNG;
    if (letzter.da && n < MAX_STUECKE) {
      const o = 6 * n++;
      puffer[o] = letzter.x; puffer[o + 1] = letzter.y; puffer[o + 2] = letzter.z;
      puffer[o + 3] = x; puffer[o + 4] = y; puffer[o + 5] = z;
      farben[o] = farben[o + 3] = farbe.r; farben[o + 1] = farben[o + 4] = farbe.g; farben[o + 2] = farben[o + 5] = farbe.b;
      if (farbe === rot) roteStuecke++;
    }
    letzter.x = x; letzter.y = y; letzter.z = z; letzter.da = true;
  }

  /**
   * Stücklänge in km, sodass die ganze Route in den Puffer passt: Jede Teilstrecke wird auf ganze Stücke
   * aufgerundet (höchstens +1 je Teilstrecke) → Länge / (MAX_STUECKE − Teilstrecken) reicht immer.
   */
  function stueckLaenge(punkte) {
    let laenge = 0;
    for (let i = 2; i + 1 < punkte.length; i += 2) {
      const dx = punkte[i] - punkte[i - 2];
      const dz = punkte[i + 1] - punkte[i - 1];
      laenge += Math.sqrt(dx * dx + dz * dz);
    }
    const teilstrecken = (punkte.length >> 1) - 1;
    return Math.max(kuerzest, laenge / Math.max(1, MAX_STUECKE - teilstrecken));
  }

  return {
    linie,
    /**
     * Route zeigen oder ausblenden.
     * @param {ArrayLike<number> | null} punkte Weltpunkte x0, z0, x1, z1, … in km (mindestens zwei Punkte)
     * @param {ArrayLike<number> | null} [rotJeStueck] 1 = Stück von Punkt k nach k+1 rot (langsames Gelände)
     */
    zeige(punkte, rotJeStueck = null) {
      n = 0;
      roteStuecke = 0;
      letzter.da = false;
      if (punkte && punkte.length >= 4) {
        const schritt = stueckLaenge(punkte);
        stuetzpunkt(punkte[0], punkte[1], weiss);
        for (let i = 2; i + 1 < punkte.length; i += 2) {
          const ax = punkte[i - 2];
          const az = punkte[i - 1];
          const dx = punkte[i] - ax;
          const dz = punkte[i + 1] - az;
          const farbe = rotJeStueck && rotJeStueck[(i >> 1) - 1] ? rot : weiss;
          const teile = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / schritt));
          for (let k = 1; k <= teile; k++) stuetzpunkt(ax + (dx * k) / teile, az + (dz * k) / teile, farbe);
        }
      }
      geometrie.instanceCount = n;
      for (const d of [daten, farbDaten]) {
        d.clearUpdateRanges();
        d.addUpdateRange(0, Math.max(1, n) * 6);
        d.needsUpdate = true;
      }
      linie.visible = n > 0;
    },
    /** Je Bild: Linienbreite in Bildpunkten braucht die Bildgröße. @param {{ breite: number, hoehe: number }} bild */
    vorBild(bild) { material.resolution.set(bild.breite, bild.hoehe); },
    /** Debug: Zahl der gezeichneten Stücke */
    stuecke: () => n,
    /** Debug: davon rot */
    roteStuecke: () => roteStuecke,
    entsorge() { geometrie.dispose(); material.dispose(); },
  };
}
