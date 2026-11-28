/**
 * eingabe.js — Tastatur und Maus → einfache Eingabewerte für Kamera und Auswahl.
 *
 * ZWECK:   Sammelt Ereignisse zwischen zwei Bildern; `lese()` gibt sie gebündelt aus und setzt sie zurück.
 * LIEFERT: erstelleEingabe(canvas) → { lese(), maus, tasteGedrueckt(code) }
 * REGEL:   Nur einmal erstellen (Fenster-Listener!). Spielaktionen laufen nicht hier, sondern über main.js.
 */

/** @param {HTMLCanvasElement} canvas */
export function erstelleEingabe(canvas) {
  const gedrueckt = new Set();
  let rad = 0;
  let ziehenX = 0;
  let ziehenZ = 0;
  let zieht = false;
  /** Mausposition in Gerätekoordinaten −1..1 (für den Strahl); null = Maus nicht über der Karte */
  const maus = { x: 0, y: 0, ueberKarte: false };
  /** @type {{ x: number, y: number }[]} Linksklicks seit dem letzten lese() */
  let klicks = [];
  /** @type {string[]} Einmal-Tasten seit dem letzten lese() */
  let tasten = [];

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (!e.repeat) tasten.push(e.code);
    gedrueckt.add(e.code);
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => gedrueckt.delete(e.code));
  window.addEventListener('blur', () => gedrueckt.clear());

  canvas.addEventListener('wheel', (e) => { rad += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || e.button === 1) { zieht = true; canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.button === 0) klicks.push({ x: maus.x, y: maus.y });
    if (e.button === 2 || e.button === 1) zieht = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    maus.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    maus.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    maus.ueberKarte = true;
    if (zieht) {
      // WARUM Anteil der Bildhöhe: dann bewegt sich die Karte bei jeder Fenstergröße gleich weit mit.
      ziehenX += e.movementX / r.height;
      ziehenZ += e.movementY / r.height;
    }
  });
  canvas.addEventListener('pointerleave', () => { maus.ueberKarte = false; });

  const achse = (plus, minus) => (plus.some((c) => gedrueckt.has(c)) ? 1 : 0) - (minus.some((c) => gedrueckt.has(c)) ? 1 : 0);

  return {
    maus,
    /** @returns {{ x: number, z: number, rad: number, ziehenX: number, ziehenZ: number, klicks: {x:number,y:number}[], tasten: string[] }} */
    lese() {
      const e = {
        x: achse(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
        z: achse(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
        rad, ziehenX, ziehenZ, klicks, tasten,
      };
      rad = 0; ziehenX = 0; ziehenZ = 0; klicks = []; tasten = [];
      return e;
    },
  };
}
