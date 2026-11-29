/**
 * kurve.js — Abfragen auf einer geglätteten Marschkurve (glaettung.js): Punkt und Länge beim Fortschritt s,
 *            Punkt bei einer Länge, rote Stücke, Besitzer eines Pfads. Ohne three.
 *
 * ZWECK:   Figur (heere.js über heerkurven.js), Route und Vorschau lesen die Kurve mit denselben Funktionen.
 * LIEST:   Kurve (nur lesen), karte (land, gelaende, region), data/heere.js (MARSCH.langsamGelaende)
 * LIEFERT: punktBeiS(kurve, s, ziel) · laengeBeiS(kurve, s) · punktBeiLaenge(kurve, l, ziel) · sBeiLaenge(kurve, l)
 *          langsamBeiS(karte, kurve, s) · reichDesPfads(karte, besitz, pfad)
 * REGEL:   Runde 5, Entscheidungen 1 + 2. Schreibt nur in übergebene `ziel`-Objekte (keine neuen Objekte) → je Bild
 *          erlaubt. Zwischen zwei Stützstellen linear (die Route zeichnet dieselben Stützstellen).
 * DEBUG:   tests/grafik-glaettung.mjs
 */
import { MARSCH } from '../../data/heere.js';
import { GELAENDE_ARTEN } from '../../data/gelaende.js';

/** @typedef {import('./glaettung.js').Kurve} Kurve */

/** Geländekennzahlen mit rotem Linienstück (Liste der Spielmechanik in data/heere.js). */
const LANGSAM = new Uint8Array(GELAENDE_ARTEN.length);
for (const s of MARSCH.langsamGelaende) LANGSAM[GELAENDE_ARTEN.findIndex((g) => g.schluessel === s)] = 1;

/** Größter Index j mit werte[j] ≤ v (binäre Suche), 0 bei v < werte[0]. */
function suche(werte, n, v) {
  let lo = 0; let hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (werte[m] <= v) lo = m; else hi = m - 1; }
  return lo;
}

/** Punkt beim Fortschritt s (geklemmt auf die Kurve). @param {Kurve} kurve @param {{ x: number, z: number }} ziel */
export function punktBeiS(kurve, s, ziel) {
  return zwischen(kurve, kurve.s, s, ziel);
}

/** Kurvenlänge (km) vom Anfang bis zum Fortschritt s. @param {Kurve} kurve @returns {number} */
export function laengeBeiS(kurve, s) {
  const j = suche(kurve.s, kurve.n, s);
  if (j >= kurve.n - 1 || s <= kurve.s[0]) return s <= kurve.s[0] ? 0 : kurve.l[kurve.n - 1];
  const t = (s - kurve.s[j]) / (kurve.s[j + 1] - kurve.s[j]);
  return kurve.l[j] + (kurve.l[j + 1] - kurve.l[j]) * t;
}

/** Punkt bei Kurvenlänge l (km, geklemmt). @param {Kurve} kurve @param {{ x: number, z: number }} ziel */
export function punktBeiLaenge(kurve, l, ziel) {
  return zwischen(kurve, kurve.l, l, ziel);
}

/** Fortschritt s bei Kurvenlänge l (km). @param {Kurve} kurve @returns {number} */
export function sBeiLaenge(kurve, l) {
  const j = suche(kurve.l, kurve.n, l);
  if (j >= kurve.n - 1) return kurve.s[kurve.n - 1];
  const d = kurve.l[j + 1] - kurve.l[j];
  const t = d > 0 ? Math.max(0, Math.min(1, (l - kurve.l[j]) / d)) : 0;
  return kurve.s[j] + (kurve.s[j + 1] - kurve.s[j]) * t;
}

function zwischen(kurve, werte, v, ziel) {
  const n = kurve.n;
  const j = suche(werte, n, v);
  if (j >= n - 1 || v <= werte[0]) {
    const q = v <= werte[0] ? 0 : n - 1;
    ziel.x = kurve.x[q]; ziel.z = kurve.z[q];
    return ziel;
  }
  const d = werte[j + 1] - werte[j];
  const t = d > 0 ? (v - werte[j]) / d : 0;
  ziel.x = kurve.x[j] + (kurve.x[j + 1] - kurve.x[j]) * t;
  ziel.z = kurve.z[j] + (kurve.z[j + 1] - kurve.z[j]) * t;
  return ziel;
}

/**
 * Liegt das Stück beim Fortschritt s auf langsamem Gelände? Es zählt die Zielzelle des Schritts (dort setzt die Sim
 * die Kosten an, wege.js schrittKosten), Meer nie.
 * @returns {boolean}
 */
export function langsamBeiS(karte, kurve, s) {
  const c = kurve.pfad[Math.min(kurve.pfad.length - 1, Math.max(0, Math.floor(s)) + 1)];
  return karte.land[c] === 1 && LANGSAM[karte.gelaende[c]] === 1;
}

/**
 * Wem gehört das Land eines Pfads? (Vorschau: die Sim führt Land nur über eigenes Land.) −1 = nur Meer.
 * @returns {number} Reichs-ID
 */
export function reichDesPfads(karte, besitz, pfad) {
  for (let i = 0; i < pfad.length; i++) if (karte.land[pfad[i]]) return besitz[karte.region[pfad[i]]];
  return -1;
}
