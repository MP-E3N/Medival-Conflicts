/**
 * eingabe.js — Tastatur und Maus → einfache Eingabewerte für Kamera, Auswahl und HUD.
 *
 * ZWECK:   Sammelt Ereignisse zwischen zwei Bildern; `lese()` gibt sie gebündelt aus und setzt sie zurück.
 * LIEFERT: erstelleEingabe(canvas) → { lese(), maus }
 * REGEL:   Nur einmal erstellen (Fenster-Listener!). Spielaktionen laufen nicht hier, sondern über main.js.
 *          PROJEKT.md §9 „Eingabe“.
 */

/** @param {HTMLCanvasElement} canvas */
export function erstelleEingabe(canvas) {
  const gedrueckt = new Set();
  let rad = 0;
  let ziehenX = 0;
  let ziehenZ = 0;
  let zieht = false;
  /** Maus: x/y in Gerätekoordinaten −1..1 (für den Strahl), px/py in Bildpunkten (für das HUD) */
  const maus = { x: 0, y: 0, px: 0, py: 0, ueberKarte: false };
  /** @type {{ x: number, y: number }[]} Linksklicks seit dem letzten lese() */
  let klicks = [];
  /** @type {string[]} Einmal-Tasten seit dem letzten lese() */
  let tasten = [];

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    // WARUM: Hat ein Knopf den Fokus (per Tab erreicht), löst der Browser ihn mit Leertaste/Enter selbst aus —
    // würden wir die Taste zusätzlich auswerten, schaltete z. B. Pause doppelt (= gar nicht).
    if ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof HTMLButtonElement) return;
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
  /** Übernimmt die Zeigerposition eines Ereignisses in `maus`. */
  function mausSetzen(e) {
    const r = canvas.getBoundingClientRect();
    maus.px = e.clientX - r.left;
    maus.py = e.clientY - r.top;
    maus.x = (maus.px / r.width) * 2 - 1;
    maus.y = -(maus.py / r.height) * 2 + 1;
    maus.ueberKarte = true;
  }
  canvas.addEventListener('pointerup', (e) => {
    // WARUM Position aus dem Ereignis selbst: Ohne vorheriges pointermove (Touch, Tablet) wäre `maus` veraltet.
    mausSetzen(e);
    if (e.button === 0) klicks.push({ x: maus.x, y: maus.y });
    if (e.button === 2 || e.button === 1) zieht = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    mausSetzen(e);
    if (zieht) {
      // WARUM Anteil der Bildhöhe: dann bewegt sich die Karte bei jeder Fenstergröße gleich weit mit.
      const hoeheBild = canvas.clientHeight || 1;
      ziehenX += e.movementX / hoeheBild;
      ziehenZ += e.movementY / hoeheBild;
    }
  });
  // WARUM pointerleave: Über dem HUD (eigene Elemente) soll weder Hover-Name noch Markierung erscheinen.
  canvas.addEventListener('pointerleave', () => { maus.ueberKarte = false; });

  const achse = (plus, minus) => (plus.some((c) => gedrueckt.has(c)) ? 1 : 0) - (minus.some((c) => gedrueckt.has(c)) ? 1 : 0);

  return {
    maus,
    /**
     * @returns {{ x: number, z: number, rad: number, ziehenX: number, ziehenZ: number, zieht: boolean,
     *   maus: { x: number, y: number } | null, mausPx: { x: number, y: number } | null,
     *   klicks: { x: number, y: number }[], tasten: string[] }}
     *   x/z: Tasten −1..1 · rad: Zoom-Schritte · ziehenX/Z: gezogene Strecke in Bildhöhen ·
     *   maus: Gerätekoordinaten (null = Maus nicht über der Karte) · mausPx: Bildpunkte
     */
    lese() {
      const ueber = maus.ueberKarte;
      const e = {
        x: achse(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
        z: achse(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
        rad, ziehenX, ziehenZ, zieht,
        maus: ueber ? { x: maus.x, y: maus.y } : null,
        mausPx: ueber ? { x: maus.px, y: maus.py } : null,
        klicks, tasten,
      };
      rad = 0; ziehenX = 0; ziehenZ = 0; klicks = []; tasten = [];
      return e;
    },
  };
}
