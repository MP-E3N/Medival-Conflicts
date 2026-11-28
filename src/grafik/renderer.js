/**
 * renderer.js — WebGL-Renderer, Schilder-Renderer, Szene, Kamera-Objekt und Licht.
 *
 * ZWECK:   Grundaufbau der 3D-Darstellung. Passt die Auflösung an die Fenstergröße an. Zeichnet je Bild
 *          erst die Szene (WebGL), dann die Namensschilder (CSS2DRenderer, DOM-Ebene zwischen Leinwand und HUD).
 * LIEFERT: erstelleRenderer(canvas) → { renderer, scene, camera, zeichnen() }
 * REGEL:   PROJEKT.md §9 „Grafik“. 1 Einheit = 1 km. Keine Spiellogik hier. Lichtanzahl fest (sonst übersetzt
 *          three alle Shader neu), nur die Stärke darf sich ändern.
 * DEBUG:   spiel.grafik.renderer.info (Draw-Calls, Speicher), spiel.bildzeit(30).
 */
import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { SONNE, RAND_FARBE } from './stil.js';

/** Licht für Burgen und Banner (das Relief schummert im eigenen Shader mit derselben Sonne). */
const HIMMEL = { oben: '#fff7e8', unten: '#40506a', staerke: 1.5 };
const SONNE_LICHT = { farbe: '#fff2d8', staerke: 1.6, abstand: 3000 };
/** Startwerte; kamera.js führt near/far mit dem Zoom mit. */
const SICHTFELD_GRAD = 40;

/** @param {HTMLCanvasElement} canvas */
export function erstelleRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const schilder = new CSS2DRenderer();
  schilder.sortObjects = false; // Schilder überlappen nie (schilder.js), Sortieren wäre nur Arbeit
  schilder.domElement.className = 'schild-ebene';
  canvas.after(schilder.domElement); // vor #hud im DOM → HUD liegt darüber

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(RAND_FARBE);

  const camera = new THREE.PerspectiveCamera(SICHTFELD_GRAD, 1, 1, 20000);

  scene.add(new THREE.HemisphereLight(HIMMEL.oben, HIMMEL.unten, HIMMEL.staerke));
  const sonne = new THREE.DirectionalLight(SONNE_LICHT.farbe, SONNE_LICHT.staerke);
  sonne.position.set(SONNE.x * SONNE_LICHT.abstand, SONNE.y * SONNE_LICHT.abstand, SONNE.z * SONNE_LICHT.abstand);
  scene.add(sonne);

  function groesseAnpassen() {
    const b = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(b * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(b, h, false);
      schilder.setSize(b, h);
      camera.aspect = b / h;
      camera.updateProjectionMatrix();
    }
  }

  return {
    renderer, scene, camera,
    zeichnen() {
      groesseAnpassen();
      renderer.render(scene, camera);
      schilder.render(scene, camera);
    },
  };
}
