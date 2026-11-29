/**
 * eingabe.js — Tastatur und Maus → einfache Eingabewerte für Kamera, Auswahl und HUD.
 *
 * ZWECK:   Sammelt Ereignisse zwischen zwei Bildern; `lese()` gibt sie gebündelt aus und setzt sie zurück.
 * LIEFERT: erstelleEingabe(canvas) → { lese(), maus }
 * REGEL:   Nur einmal erstellen (Fenster-Listener!). Spielaktionen laufen nicht hier, sondern über main.js.
 *          PROJEKT.md §9 „Eingabe“. Strg (M2b): beim Rechtsklick mitgeliefert (`strg` = Wegpunkt anhängen) und als
 *          gehaltener Zustand (`lese().strg`, für die Vorschau ab dem letzten Wegpunkt).
 * WARUM Strg-Schutz: Wer Strg für Wegpunkte hält und dabei mit W A S D die Karte schiebt, löst Browser-Kürzel aus.
 *          Strg + S/D/A/P … fangen wir ab; Strg + W (Tab schließen) lässt kein Browser abfangen → solange Strg
 *          gehalten wird, fragt der Browser vor dem Verlassen nach (beforeunload), im fertigen Build immer. In der
 *          Entwicklung ohne Strg nie (Vite lädt sonst bei jeder Codeänderung mit Rückfrage neu).
 */
import { TASTEN, TEMPO_TASTEN } from './ui/tasten.js';

/** Ab so vielen Bildpunkten Bewegung wird aus „rechte Taste gedrückt“ ein Ziehen der Karte (sonst Rechtsklick). */
const ZIEH_SCHWELLE_PX = 5;
/**
 * Spieltasten, deren Browser-Kürzel mit Strg wir abfangen (Strg + S = Speichern, Strg + D = Lesezeichen …).
 * WARUM aus der Tastentabelle: eine Wahrheit — kommt eine Spieltaste dazu, ist sie automatisch geschützt.
 */
const STRG_ABFANGEN = new Set([...Object.values(TASTEN), ...TEMPO_TASTEN].flatMap((t) => t.codes));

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
  /** @type {{ x: number, y: number, strg: boolean }[]} Rechtsklicks OHNE Ziehen seit dem letzten lese() (Marschbefehl) */
  let rechtsklicks = [];
  /** @type {string[]} Einmal-Tasten seit dem letzten lese() */
  let tasten = [];
  /** Strg gerade gehalten (aus jedem Tasten- und Zeigerereignis, damit es auch nach Fokuswechsel stimmt). */
  let strg = false;
  /**
   * Linke Taste (Runde 5): eigener Satz, damit Linksziehen nie die Kamera schiebt. Unter ZIEH_SCHWELLE_PX = Klick,
   * darüber = Auswahlrahmen. x0/y0 in Bildpunkten relativ zur Leinwand.
   */
  const links = { haelt: false, zieht: false, x0: 0, y0: 0 };
  /** @type {{ x0: number, y0: number, x1: number, y1: number, umschalt: boolean }[]} fertige Rahmen seit lese() */
  let rahmenAuswahl = [];

  window.addEventListener('keydown', (e) => {
    strg = e.ctrlKey;
    if (e.target instanceof HTMLInputElement) return;
    // WARUM: Hat ein Knopf den Fokus (per Tab erreicht), löst der Browser ihn mit Leertaste/Enter selbst aus —
    // würden wir die Taste zusätzlich auswerten, schaltete z. B. Pause doppelt (= gar nicht).
    if ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof HTMLButtonElement) return;
    if (!e.repeat) tasten.push(e.code);
    gedrueckt.add(e.code);
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.ctrlKey && STRG_ABFANGEN.has(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { strg = e.ctrlKey; gedrueckt.delete(e.code); });
  window.addEventListener('blur', () => { strg = false; gedrueckt.clear(); loslassen(); });
  window.addEventListener('beforeunload', (e) => {
    // Im fertigen Spiel (npm run build) immer nachfragen — es gibt noch kein Speichern (M5); in der Entwicklung nur
    // mit Strg, sonst fragte jedes Neuladen durch Vite nach.
    if (!strg && !import.meta.env?.PROD) return;
    e.preventDefault();
    e.returnValue = ''; // ältere Browser brauchen den Wert, damit sie nachfragen
  });

  canvas.addEventListener('wheel', (e) => { rad += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      mausSetzen(e);
      links.haelt = true; links.zieht = false; links.x0 = maus.px; links.y0 = maus.py;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* künstliches Ereignis ohne aktiven Zeiger */ }
      return;
    }
    // WARUM erst „halten“, nicht sofort „ziehen“: Ein Rechtsklick ohne Bewegung ist ein Marschbefehl (M2);
    // erst ab ZIEH_SCHWELLE_PX Bewegung verschiebt die rechte Taste die Karte.
    if (e.button === 2 || e.button === 1) {
      haelt = true;
      druckStart.x = e.clientX; druckStart.y = e.clientY; druckStart.taste = e.button;
      // WARUM try: Bei künstlichen Ereignissen (Tests, Spieltester) gibt es keinen aktiven Zeiger → würde werfen.
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ohne Capture geht Ziehen nur innerhalb der Leinwand */ }
    }
  });
  // WARUM beide Sätze: Geht die Zeigerbindung mitten im Ziehen verloren (Alt+Tab), bliebe sonst ein Geister-Rahmen
  // stehen (Abnahme Runde 5). Jeder Ausstieg setzt rechte/mittlere UND linke Taste zurück.
  const loslassen = () => { haelt = false; zieht = false; druckStart.taste = -1; links.haelt = false; links.zieht = false; };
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
    strg = e.ctrlKey;
    if (e.button === 0) {
      if (links.zieht) rahmenAuswahl.push({ x0: links.x0, y0: links.y0, x1: maus.px, y1: maus.py, umschalt: e.shiftKey });
      else klicks.push({ x: maus.x, y: maus.y });
      links.haelt = false; links.zieht = false;
    }
    if (e.button === 2 && haelt && !zieht) rechtsklicks.push({ x: maus.x, y: maus.y, strg: e.ctrlKey });
    if (e.button === 2 || e.button === 1) loslassen();
  });
  canvas.addEventListener('pointermove', (e) => {
    mausSetzen(e);
    strg = e.ctrlKey;
    if (links.haelt && !links.zieht && Math.hypot(maus.px - links.x0, maus.py - links.y0) >= ZIEH_SCHWELLE_PX) links.zieht = true;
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
     * @returns {{ x: number, z: number, rad: number, ziehenX: number, ziehenZ: number, zieht: boolean, strg: boolean,
     *   maus: { x: number, y: number } | null, mausPx: { x: number, y: number } | null,
     *   klicks: { x: number, y: number }[], rechtsklicks: { x: number, y: number, strg: boolean }[], tasten: string[] }}
     *   x/z: Tasten −1..1 · rad: Zoom-Schritte · ziehenX/Z: gezogene Strecke in Bildhöhen · strg: gerade gehalten ·
     *   maus: Gerätekoordinaten (null = Maus nicht über der Karte) · mausPx: Bildpunkte ·
     *   rechtsklicks: Rechtsklicks ohne Ziehen (Gerätekoordinaten; strg = beim Loslassen gehalten → Wegpunkt) ·
     *   rahmen: laufender Auswahlrahmen { x0, y0, x1, y1 } in Bildpunkten oder null · rahmenAuswahl: losgelassene
     *   Rahmen seit dem letzten lese() (umschalt = zur Auswahl hinzufügen)
     */
    lese() {
      const ueber = maus.ueberKarte;
      const e = {
        x: achse(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
        z: achse(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
        rad, ziehenX, ziehenZ, zieht, strg,
        maus: ueber ? { x: maus.x, y: maus.y } : null,
        mausPx: ueber ? { x: maus.px, y: maus.py } : null,
        klicks, rechtsklicks, tasten, rahmenAuswahl,
        rahmen: links.zieht ? { x0: links.x0, y0: links.y0, x1: maus.px, y1: maus.py } : null,
      };
      rad = 0; ziehenX = 0; ziehenZ = 0; klicks = []; rechtsklicks = []; tasten = []; rahmenAuswahl = [];
      return e;
    },
  };
}
