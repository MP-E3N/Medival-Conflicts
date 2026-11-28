/**
 * eingabe.js — Tastatur und Maus → einfache Eingabewerte für Kamera, Auswahl und HUD.
 *
 * ZWECK:   Sammelt Ereignisse zwischen zwei Bildern; `lese()` gibt sie gebündelt aus und setzt sie zurück.
 * LIEFERT: erstelleEingabe(canvas) → { lese(), maus }
 * REGEL:   Nur einmal erstellen (Fenster-Listener!). Spielaktionen laufen nicht hier, sondern über main.js.
 *          PROJEKT.md §9 „Eingabe“.
 */

/** Ab so vielen Bildpunkten Bewegung wird aus „rechte Taste gedrückt“ ein Ziehen der Karte (sonst Rechtsklick). */
const ZIEH_SCHWELLE_PX = 5;

/** @param {HTMLCanvasElement} canvas */
export function erstelleEingabe(canvas) {
  const gedrueckt = new Set();
  let rad = 0;
  let ziehenX = 0;
  let ziehenZ = 0;
  let zieht = false;
  /** Rechte/mittlere Taste gedrückt, aber noch nicht weit genug bewegt, um als Ziehen zu gelten. */
  let haelt = false;
  const druckStart = { x: 0, y: 0, taste: -1 };
  /** Maus: x/y in Gerätekoordinaten −1..1 (für den Strahl), px/py in Bildpunkten (für das HUD) */
  const maus = { x: 0, y: 0, px: 0, py: 0, ueberKarte: false };
  /** @type {{ x: number, y: number }[]} Linksklicks seit dem letzten lese() */
  let klicks = [];
  /** @type {{ x: number, y: number }[]} Rechtsklicks OHNE Ziehen seit dem letzten lese() (Marschbefehl) */
  let rechtsklicks = [];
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
    // WARUM erst „halten“, nicht sofort „ziehen“: Ein Rechtsklick ohne Bewegung ist ein Marschbefehl (M2);
    // erst ab ZIEH_SCHWELLE_PX Bewegung verschiebt die rechte Taste die Karte.
    if (e.button === 2 || e.button === 1) {
      haelt = true;
      druckStart.x = e.clientX; druckStart.y = e.clientY; druckStart.taste = e.button;
      // WARUM try: Bei künstlichen Ereignissen (Tests, Spieltester) gibt es keinen aktiven Zeiger → würde werfen.
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ohne Capture geht Ziehen nur innerhalb der Leinwand */ }
    }
  });
  const loslassen = () => { haelt = false; zieht = false; druckStart.taste = -1; };
  canvas.addEventListener('pointercancel', loslassen);
  canvas.addEventListener('lostpointercapture', loslassen);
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
    if (e.button === 2 && haelt && !zieht) rechtsklicks.push({ x: maus.x, y: maus.y });
    if (e.button === 2 || e.button === 1) loslassen();
  });
  canvas.addEventListener('pointermove', (e) => {
    mausSetzen(e);
    // WARUM Anteil der Bildhöhe: dann bewegt sich die Karte bei jeder Fenstergröße gleich weit mit.
    const hoeheBild = canvas.clientHeight || 1;
    if (haelt && !zieht && Math.hypot(e.clientX - druckStart.x, e.clientY - druckStart.y) >= ZIEH_SCHWELLE_PX) {
      zieht = true;
      // Die Strecke bis zur Schwelle nachholen, damit die Karte unter dem Zeiger „klebt“.
      ziehenX += (e.clientX - druckStart.x) / hoeheBild;
      ziehenZ += (e.clientY - druckStart.y) / hoeheBild;
      return;
    }
    if (zieht) {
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
     *   klicks: { x: number, y: number }[], rechtsklicks: { x: number, y: number }[], tasten: string[] }}
     *   x/z: Tasten −1..1 · rad: Zoom-Schritte · ziehenX/Z: gezogene Strecke in Bildhöhen ·
     *   maus: Gerätekoordinaten (null = Maus nicht über der Karte) · mausPx: Bildpunkte ·
     *   rechtsklicks: Rechtsklicks ohne Ziehen (Gerätekoordinaten)
     */
    lese() {
      const ueber = maus.ueberKarte;
      const e = {
        x: achse(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
        z: achse(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
        rad, ziehenX, ziehenZ, zieht,
        maus: ueber ? { x: maus.x, y: maus.y } : null,
        mausPx: ueber ? { x: maus.px, y: maus.py } : null,
        klicks, rechtsklicks, tasten,
      };
      rad = 0; ziehenX = 0; ziehenZ = 0; klicks = []; rechtsklicks = []; tasten = [];
      return e;
    },
  };
}
