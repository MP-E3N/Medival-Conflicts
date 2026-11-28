/**
 * renderer.js — WebGL-Renderer, Szene, Kamera-Objekt und Licht.
 *
 * ZWECK:  Grundaufbau der 3D-Darstellung. Passt die Auflösung an die Fenstergröße an.
 * LIEFERT: erstelleRenderer(canvas) → { renderer, scene, camera, zeichnen() }
 * REGEL:  PROJEKT.md „Schnittstellen → Grafik“. 1 Einheit = 1 km. Keine Spiellogik hier.
 * STAND:  ROHFASSUNG der Projektleitung — Licht, Himmel/Meer und Leistung macht der Grafiker.
 */
import * as THREE from 'three';

/**
 * @param {HTMLCanvasElement} canvas
 */
export function erstelleRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c2f3d');

  // WARUM near = 1 km: Die Kamera ist nie näher als ~100 km an der Karte; ein kleiner near-Wert
  // würde nur Tiefenpuffer-Genauigkeit kosten (Flimmern an Grenzen).
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 20000);

  scene.add(new THREE.HemisphereLight('#fff7e8', '#40506a', 1.6));
  const sonne = new THREE.DirectionalLight('#fff2d8', 1.4);
  sonne.position.set(-1500, 3000, 1200);
  scene.add(sonne);

  function groesseAnpassen() {
    const b = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(b * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(b, h, false);
      camera.aspect = b / h;
      camera.updateProjectionMatrix();
    }
  }

  return {
    renderer, scene, camera,
    zeichnen() { groesseAnpassen(); renderer.render(scene, camera); },
  };
}
