/**
 * route.js — die Marschroute als Linie auf dem Relief (ein Draw-Call).
 *
 * ZWECK:   Weltpunkte (x, z, …) einer Route → Linienstücke auf der Oberfläche, in Bildpunkten breit
 *          (LineMaterial aus three/addons). Marsch: kräftig hell; Vorschau am Mauszeiger: dünner und blasser.
 * LIEST:   Höhenfeld (hoeheBei), Routenpunkte (nur lesen)
 * LIEFERT: erstelleRoute(feld) → { linie, zeige(punkte | null, vorschau), vorBild(), stuecke(), entsorge() }
 * REGEL:   Puffer einmal angelegt (MAX_STUECKE); zeige() schreibt nur hinein → kein Speicherzuwachs bei
 *          Routenwechsel. Ohne Tiefentest und mit Reihenfolge 1: nie im Relief versunken, Burgen und Figuren
 *          (Reihenfolge 2) liegen darüber. Nur bei Routenwechsel aufrufen, nicht je Bild.
 * WARUM unterteilt: Zwischen zwei Zellmitten folgt eine gerade Linie dem Relief nur auf Mesh-Kanten; die Diagonale
 *          a–c und lange Seewege schnitten sonst durch Hänge oder schwebten. Stücke ≤ ½ Zelle, Höhe je Stützpunkt.
 */
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { hoeheBei } from './hoehe.js';

/** Höchstens so viele Linienstücke (Paris → Konstantinopel braucht etwa 700). Längere Routen werden gekürzt. */
const MAX_STUECKE = 4096;
/** Länge eines Stücks in Zellen. */
const STUECK_ZELLEN = 0.5;
/** km über der Oberfläche (nur fürs Auge; ohne Tiefentest gibt es kein Flimmern). */
const ANHEBUNG = 0.3;
/** Farbe und Breite in Bildpunkten. Weiß statt Gold/Gelb (PROJEKT.md §11). */
const STIL = { marsch: { farbe: '#fbf6ea', breite: 3 }, vorschau: { farbe: '#d5dde2', breite: 2 } };
/** Zeichenreihenfolge: nach Relief und Meer (≤ 0), vor Burgen und Figuren (2). */
const REIHENFOLGE = 1;

/** @param {import('./hoehe.js').Hoehenfeld} feld */
export function erstelleRoute(feld) {
  const puffer = new Float32Array(MAX_STUECKE * 6); // je Stück: Anfang x, y, z, Ende x, y, z
  const geometrie = new LineSegmentsGeometry();
  geometrie.setPositions(puffer); // übernimmt genau diesen Puffer (Float32Array) → später nur hineinschreiben
  const daten = /** @type {any} */ (geometrie.attributes.instanceStart).data;
  geometrie.instanceCount = 0;
  const material = new LineMaterial({ color: STIL.marsch.farbe, linewidth: STIL.marsch.breite, depthTest: false, depthWrite: false });
  const linie = new LineSegments2(geometrie, material);
  linie.name = 'route';
  linie.frustumCulled = false; // WARUM: Hüllkugel stammt vom leeren Puffer
  linie.renderOrder = REIHENFOLGE;
  linie.visible = false;
  const schritt = STUECK_ZELLEN * Math.min(feld.dx, feld.dz);
  /** Zahl der geschriebenen Stücke und der letzte Stützpunkt */
  let n = 0;
  const letzter = { x: 0, y: 0, z: 0, da: false };

  function stuetzpunkt(x, z) {
    const y = hoeheBei(feld, x, z) + ANHEBUNG;
    if (letzter.da && n < MAX_STUECKE) {
      const o = 6 * n++;
      puffer[o] = letzter.x; puffer[o + 1] = letzter.y; puffer[o + 2] = letzter.z;
      puffer[o + 3] = x; puffer[o + 4] = y; puffer[o + 5] = z;
    }
    letzter.x = x; letzter.y = y; letzter.z = z; letzter.da = true;
  }

  return {
    linie,
    /**
     * Route zeigen oder ausblenden.
     * @param {ArrayLike<number> | null} punkte Weltpunkte x0, z0, x1, z1, … in km (mindestens zwei Punkte)
     * @param {boolean} [vorschau] true = Vorschau am Mauszeiger (dünner, blasser)
     */
    zeige(punkte, vorschau = false) {
      n = 0;
      letzter.da = false;
      if (punkte && punkte.length >= 4) {
        stuetzpunkt(punkte[0], punkte[1]);
        for (let i = 2; i + 1 < punkte.length; i += 2) {
          const ax = punkte[i - 2];
          const az = punkte[i - 1];
          const dx = punkte[i] - ax;
          const dz = punkte[i + 1] - az;
          const teile = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / schritt));
          for (let k = 1; k <= teile; k++) stuetzpunkt(ax + (dx * k) / teile, az + (dz * k) / teile);
        }
      }
      geometrie.instanceCount = n;
      daten.clearUpdateRanges();
      daten.addUpdateRange(0, Math.max(1, n) * 6);
      daten.needsUpdate = true;
      linie.visible = n > 0;
      const stil = vorschau ? STIL.vorschau : STIL.marsch;
      material.color.set(stil.farbe);
      material.linewidth = stil.breite;
    },
    /** Je Bild: Linienbreite in Bildpunkten braucht die Fenstergröße (wie schilder.js: Fenster = Leinwand). */
    vorBild() { material.resolution.set(window.innerWidth, window.innerHeight); },
    /** Debug: Zahl der gezeichneten Stücke */
    stuecke: () => n,
    entsorge() { geometrie.dispose(); material.dispose(); },
  };
}
