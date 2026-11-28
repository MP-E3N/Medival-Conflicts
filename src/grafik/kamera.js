/**
 * kamera.js — Strategiekamera: schräg von oben, sanft gleitend, Zoom zum Mauszeiger, über dem Relief.
 *
 * ZWECK:   WASD/Pfeile = verschieben (gleitend), rechte Maustaste ziehen = Karte „anfassen“ (folgt sofort),
 *          Mausrad = zoomen zum Punkt unter dem Mauszeiger. Fern steiler (60°), nah flacher (42°).
 * LIEFERT: erstelleKamera(camera, karte, ansicht) → { update(dt, eingabe), blickAuf(x, z, abstand?), ziel(), abstand() }
 * LIEST:   Eingabe (eingabe.js), ansicht.hoeheBei / ansicht.punktUnter (nur lesen)
 * REGEL:   Schreibt nur die THREE-Kamera. Ziel bleibt in den Kartengrenzen. near/far wandern mit dem Zoom:
 *          bei festem near = 1 km wäre die Tiefe fern nur auf ~3 km genau → Küste und Grenzen flimmerten.
 *          Nach jeder Änderung sind die Kamera-Matrizen aktuell (Auswahl-Strahl und Schilder brauchen das).
 * DEBUG:   spiel.kamera.ziel(), spiel.kamera.abstand()
 */
import * as THREE from 'three';

const NEIGUNG_FERN_GRAD = 60;   // Blickwinkel unter der Waagerechten bei ganz Europa
const NEIGUNG_NAH_GRAD = 42;    // … bei nächstem Zoom
const NEIGUNG_VOLL_FERN = 3000; // km: ab hier volle Fern-Neigung
const ABSTAND_MIN = 120;        // km — nah: einzelne Regionen
const ABSTAND_MAX = 5200;       // km — fern: ganz Europa
const ABSTAND_START = 2600;
const ZOOM_SCHRITT = 1.15;      // Faktor je Rad-Raste
const GLAETTE = 9;              // 1/s: wie schnell die Kamera ihrem Ziel folgt
const TASTEN_TEMPO = 0.9;       // Abstände je Sekunde
const NEAR_ANTEIL = 0.2;        // near = Anteil des Abstands (die Karte ist nie näher als ~0,5 × Abstand)
const FAR_FAKTOR = 3.5;         // far = Vielfaches des Abstands (oberer Bildrand bei flacher Neigung)
const FREI_UEBER_RELIEF = 15;   // km: so hoch bleibt die Kamera mindestens über dem Gelände

/**
 * @param {THREE.PerspectiveCamera} camera
 * @param {{ weltBreite: number, weltTiefe: number }} karte
 * @param {{ hoeheBei: (x: number, z: number) => number,
 *   punktUnter: (strahl: THREE.Ray, ziel: THREE.Vector3) => THREE.Vector3 | null }} ansicht
 */
export function erstelleKamera(camera, karte, ansicht) {
  const soll = { x: 0, z: 0, abstand: ABSTAND_START };
  const ist = { x: 0, y: 0, z: 0, abstand: ABSTAND_START };
  const strahl = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const punkt = new THREE.Vector3();

  function neigung(abstand) {
    const t = Math.min(1, Math.max(0, Math.log(abstand / ABSTAND_MIN) / Math.log(NEIGUNG_VOLL_FERN / ABSTAND_MIN)));
    return ((NEIGUNG_NAH_GRAD + (NEIGUNG_FERN_GRAD - NEIGUNG_NAH_GRAD) * t) * Math.PI) / 180;
  }
  const klemmeAbstand = (a) => Math.max(ABSTAND_MIN, Math.min(ABSTAND_MAX, a));
  function klemmeZiel(p) {
    p.x = Math.max(-karte.weltBreite / 2, Math.min(karte.weltBreite / 2, p.x));
    p.z = Math.max(-karte.weltTiefe / 2, Math.min(karte.weltTiefe / 2, p.z));
  }

  function anwenden() {
    const n = neigung(ist.abstand);
    const kz = ist.z + ist.abstand * Math.cos(n);
    const ky = Math.max(ist.y + ist.abstand * Math.sin(n), ansicht.hoeheBei(ist.x, kz) + FREI_UEBER_RELIEF);
    camera.position.set(ist.x, ky, kz);
    camera.lookAt(ist.x, ist.y, ist.z);
    camera.near = Math.max(1, ist.abstand * NEAR_ANTEIL);
    camera.far = ist.abstand * FAR_FAKTOR + karte.weltBreite;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** Punkt unter dem Mauszeiger (aktuelle Kamera) → `punkt`; false, wenn keiner. */
  function unterMaus(maus) {
    ndc.set(maus.x, maus.y);
    strahl.setFromCamera(ndc, camera);
    return ansicht.punktUnter(strahl.ray, punkt) !== null;
  }

  anwenden();

  return {
    /**
     * @param {number} dt Sekunden
     * @param {{ x: number, z: number, rad: number, ziehenX: number, ziehenZ: number,
     *   maus?: { x: number, y: number } | null }} e  x/z: Tasten −1..1 · rad: Rad-Rasten ·
     *   ziehenX/Z: gezogene Strecke in Bildhöhen · maus: Gerätekoordinaten oder null
     */
    update(dt, e) {
      if (e.rad) {
        const neu = klemmeAbstand(soll.abstand * Math.pow(ZOOM_SCHRITT, e.rad));
        // WARUM Streckung um den Mauspunkt: Der Punkt unter dem Zeiger bleibt (fast) unter dem Zeiger.
        if (e.maus && unterMaus(e.maus)) {
          const f = neu / soll.abstand;
          soll.x = punkt.x + (soll.x - punkt.x) * f;
          soll.z = punkt.z + (soll.z - punkt.z) * f;
        }
        soll.abstand = neu;
      }
      const tempo = ist.abstand * TASTEN_TEMPO * dt;
      soll.x += e.x * tempo;
      soll.z += e.z * tempo;
      if (e.ziehenX || e.ziehenZ) {
        // Eine Bildhöhe entspricht am Ziel 2·tan(Sichtfeld/2)·Abstand; in z wegen der Neigung gestreckt.
        const bildhoehe = 2 * Math.tan((camera.fov * Math.PI) / 360) * ist.abstand;
        const zx = e.ziehenX * bildhoehe;
        const zz = (e.ziehenZ * bildhoehe) / Math.sin(neigung(ist.abstand));
        soll.x -= zx; soll.z -= zz; ist.x -= zx; ist.z -= zz; // sofort, damit die Karte an der Maus klebt
      }
      klemmeZiel(soll);
      klemmeZiel(ist);
      const k = 1 - Math.exp(-GLAETTE * dt);
      ist.x += (soll.x - ist.x) * k;
      ist.z += (soll.z - ist.z) * k;
      ist.abstand *= Math.pow(soll.abstand / ist.abstand, k); // gleitet gleichmäßig in Zoomstufen
      ist.y += (ansicht.hoeheBei(ist.x, ist.z) - ist.y) * k;
      anwenden();
    },
    /** Springt ohne Gleiten (Testhilfen, Startansicht). @param {number} x @param {number} z @param {number} [neuerAbstand] */
    blickAuf(x, z, neuerAbstand) {
      soll.x = x; soll.z = z;
      if (neuerAbstand) soll.abstand = klemmeAbstand(neuerAbstand);
      klemmeZiel(soll);
      ist.x = soll.x; ist.z = soll.z; ist.abstand = soll.abstand;
      ist.y = ansicht.hoeheBei(ist.x, ist.z);
      anwenden();
    },
    ziel: () => ({ x: ist.x, z: ist.z }),
    abstand: () => ist.abstand,
  };
}
