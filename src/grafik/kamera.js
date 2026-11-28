/**
 * kamera.js — Strategiekamera: schräg von oben, verschieben und zoomen.
 *
 * ZWECK:   WASD/Pfeile oder rechte Maustaste ziehen = verschieben, Mausrad = zoomen (zum Mauszeiger hin).
 * LIEFERT: erstelleKamera(camera, karte, ansicht) → { update(dt, eingabe), blickAuf(x, z, abstand?), ziel(), abstand() }
 *          `ansicht` liefert hoeheBei()/punktUnter() für „über dem Relief bleiben“ und „zum Mauszeiger zoomen“.
 * REGEL:   Liest nur die Eingabe, schreibt nur die THREE-Kamera. Bleibt über der Karte (Ränder geklemmt).
 * STAND:   ROHFASSUNG der Projektleitung — Feingefühl (Glättung, Neigung beim Zoomen) macht der Grafiker.
 */

const NEIGUNG_GRAD = 56;   // Blickwinkel unter der Waagerechten
const ABSTAND_MIN = 120;   // km — nah: einzelne Regionen
const ABSTAND_MAX = 5200;  // km — fern: ganz Europa

/**
 * @param {import('three').PerspectiveCamera} camera
 * @param {{ weltBreite: number, weltTiefe: number }} karte
 * @param {{ hoeheBei: (x: number, z: number) => number }} [_ansicht] Rohfassung nutzt sie noch nicht
 */
export function erstelleKamera(camera, karte, _ansicht) {
  const ziel = { x: 0, z: 0 };
  let abstand = 2600;
  const neigung = (NEIGUNG_GRAD * Math.PI) / 180;

  function anwenden() {
    ziel.x = Math.max(-karte.weltBreite / 2, Math.min(karte.weltBreite / 2, ziel.x));
    ziel.z = Math.max(-karte.weltTiefe / 2, Math.min(karte.weltTiefe / 2, ziel.z));
    camera.position.set(ziel.x, abstand * Math.sin(neigung), ziel.z + abstand * Math.cos(neigung));
    camera.lookAt(ziel.x, 0, ziel.z);
  }
  anwenden();

  return {
    /**
     * @param {number} dt Sekunden
     * @param {{ x: number, z: number, rad: number, ziehenX: number, ziehenZ: number, maus: {x:number,y:number}|null }} e
     *   x/z: Tasten −1..1, rad: Zoom-Schritte, ziehenX/Z: gezogene Strecke in Bildhöhen,
     *   maus: Mausposition in Gerätekoordinaten (für „zum Mauszeiger zoomen“), null = nicht über der Karte
     */
    update(dt, e) {
      // WARUM Tempo ∝ Abstand: nah fein, fern schnell — jede Zoomstufe fühlt sich gleich an.
      const tempo = abstand * 0.9;
      ziel.x += e.x * tempo * dt - e.ziehenX * abstand * 0.9;
      ziel.z += e.z * tempo * dt - e.ziehenZ * abstand * 0.9;
      if (e.rad) abstand = Math.max(ABSTAND_MIN, Math.min(ABSTAND_MAX, abstand * Math.pow(1.12, e.rad)));
      anwenden();
    },
    /** @param {number} x @param {number} z @param {number} [neuerAbstand] */
    blickAuf(x, z, neuerAbstand) {
      ziel.x = x; ziel.z = z;
      if (neuerAbstand) abstand = Math.max(ABSTAND_MIN, Math.min(ABSTAND_MAX, neuerAbstand));
      anwenden();
    },
    ziel: () => ({ ...ziel }),
    abstand: () => abstand,
  };
}
