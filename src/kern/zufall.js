/**
 * zufall.js — Pseudo-Zufall mit Startwert: gleiche Eingabe = gleiches Ergebnis, in Node und im Browser.
 *
 * ZWECK:   Ersetzt `Math.random` (in src/sim/ verboten). Zwei Werkzeuge für zwei Fälle:
 *          1. erstelleZufall(startwert) — Zufallsfolge MIT Zustand, für Spielregeln (Schlachten, Ereignisse ab M1).
 *             Der Zustand ist ein reines JSON-Objekt { stand } und gehört in den Spielstand.
 *          2. rauschen2(x, y, startwert) — glattes Wertrauschen OHNE Zustand, für die Kartenerzeugung.
 * LIEFERT: erstelleZufall(startwert) → { stand } · zufallZahl(zufall) → 0..<1 · zufallGanz(zufall, min, max)
 *          rauschen2(x, y, startwert) → 0..1
 * SKALA:   rauschen2 mit x, y in Zellen / 20 → Flecken von ~20 Zellen (≈ 150–220 km), für leises Gelände-Rauschen.
 *          Feiner: Zellen / 6. Mehrere Lagen mischen, z. B. 0,7 · rauschen2(x/20, y/20, s) + 0,3 · rauschen2(x/6, y/6, s + 1).
 * REGEL:   Rein wie src/sim/ (CLAUDE.md Regel 2). Kein Math.random, kein Date, kein DOM.
 * WARUM zustandslos für die Karte: Der Wert hängt nur von (x, y, startwert) ab, nicht davon, in welcher Reihenfolge
 *          die Zellen berechnet werden. Ändert der Kartenbauer seine Schleifen, bleibt die Karte gleich.
 * DEBUG:   `node tests/kern.mjs` · im Browser z. B. `spiel.zustand.zufall` (sobald ein System Zufall nutzt)
 */
import { glatt, mische } from './mathe.js';

const ZWEI_HOCH_32 = 4294967296;
const GROESSTE_U32 = 0xffffffff;

// ── Zufallsfolge mit Zustand (mulberry32) ─────

/**
 * Legt einen neuen Zufallszustand an.
 * @param {number} startwert beliebige endliche Zahl; gebraucht werden die unteren 32 Bit des ganzzahligen Teils
 * @returns {{ stand: number }} reines JSON — so in den Spielstand legen und speichern
 */
export function erstelleZufall(startwert) {
  if (!Number.isFinite(startwert)) throw new Error(`erstelleZufall: Startwert muss eine Zahl sein, war ${String(startwert)}`);
  return { stand: startwert >>> 0 };
}

/**
 * Nächste Zufallszahl; rückt `zufall.stand` weiter.
 * WARUM mulberry32: ein einziger 32-Bit-Zustand (passt als Zahl ins JSON), schnell, gute Verteilung fürs Spiel.
 * @param {{ stand: number }} zufall wird verändert
 * @returns {number} 0 ≤ x < 1
 */
export function zufallZahl(zufall) {
  zufall.stand = (zufall.stand + 0x6d2b79f5) >>> 0;
  let t = zufall.stand;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / ZWEI_HOCH_32;
}

/**
 * Ganze Zufallszahl von min bis max (beide eingeschlossen); rückt `zufall.stand` weiter.
 * @param {{ stand: number }} zufall wird verändert
 * @param {number} min ganze Zahl
 * @param {number} max ganze Zahl ≥ min
 * @returns {number}
 */
export function zufallGanz(zufall, min, max) {
  if (max < min) throw new Error(`zufallGanz: max (${max}) ist kleiner als min (${min})`);
  return min + Math.floor(zufallZahl(zufall) * (max - min + 1));
}

// ── Wertrauschen ohne Zustand ─────

/**
 * Glattes Wertrauschen: auf jedem ganzzahligen Gitterpunkt ein fester Pseudo-Zufallswert, dazwischen weich
 * überblendet (smoothstep). Stetig, ohne Knick an den Gitterlinien.
 * @param {number} x beliebig, auch negativ (Gitterabstand 1 → siehe SKALA im Dateikopf)
 * @param {number} y
 * @param {number} startwert ganze Zahl; anderer Startwert = anderes Muster
 * @returns {number} 0..1 (meist um 0,5 herum)
 */
export function rauschen2(x, y, startwert) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const tx = glatt(0, 1, x - ix);
  const ty = glatt(0, 1, y - iy);
  const oben = mische(gitterwert(ix, iy, startwert), gitterwert(ix + 1, iy, startwert), tx);
  const unten = mische(gitterwert(ix, iy + 1, startwert), gitterwert(ix + 1, iy + 1, startwert), tx);
  return mische(oben, unten, ty);
}

/**
 * Fester Pseudo-Zufallswert eines Gitterpunkts (Ganzzahl-Hash, Mischschritte nach MurmurHash3).
 * @param {number} ix
 * @param {number} iy
 * @param {number} startwert
 * @returns {number} 0..1
 */
function gitterwert(ix, iy, startwert) {
  let h = Math.imul(startwert | 0, 0x9e3779b1) ^ 0x7f4a7c15;
  h = Math.imul(h ^ (ix | 0), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h ^ (iy | 0), 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x27d4eb2d);
  h ^= h >>> 15;
  return (h >>> 0) / GROESSTE_U32;
}
