/**
 * kurve.js — Abfragen auf einer geglätteten Marschkurve (glaettung.js): Punkt und Länge beim Fortschritt s,
 *            Punkt bei einer Länge, rote Stücke; Bausteine der Glättung (Catmull-Rom, Erbe beim Anhängen). Ohne three.
 *
 * ZWECK:   Figur (heere.js über heerkurven.js), Route und Vorschau lesen die Kurve mit denselben Funktionen.
 * LIEST:   Kurve (nur lesen), karte (land, gelaende), data/heere.js (MARSCH.langsamGelaende)
 * LIEFERT: punktBeiS(kurve, s, ziel) · laengeBeiS(kurve, s) · punktBeiLaenge(kurve, l, ziel) · sBeiLaenge(kurve, l)
 *          langsamBeiS(karte, kurve, s) · catmullRom(…) · erbeVersatz(alt, pfad) → k | −1 · erbeUebernehmen(…)
 * REGEL:   Runde 5, Entscheidungen 1 + 2. Schreibt nur in übergebene `ziel`-Objekte (keine neuen Objekte) → je Bild
 *          erlaubt. Zwischen zwei Stützstellen linear (die Route zeichnet dieselben Stützstellen).
 *          Runde 6: „Wem gehört der Pfad?“ fragt die Grafik nicht mehr selbst (reichDesPfads entfernt, Entscheidung 10).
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

// ── Catmull-Rom und Erbe beim Anhängen (aus glaettung.js, Pflege Runde 6) ─────

/** Zentripetale Catmull-Rom (Barry-Goldman) zwischen P1 und P2 bei t ∈ [0, 1]; hängt x, z an. */
export function catmullRom(p0x, p0z, p1x, p1z, p2x, p2z, p3x, p3z, t, xs, zs) {
  const d01 = Math.sqrt(Math.hypot(p1x - p0x, p1z - p0z)) || 1e-6;
  const d12 = Math.sqrt(Math.hypot(p2x - p1x, p2z - p1z)) || 1e-6;
  const d23 = Math.sqrt(Math.hypot(p3x - p2x, p3z - p2z)) || 1e-6;
  const t1 = d01; const t2 = t1 + d12; const t3 = t2 + d23;
  const u = t1 + d12 * t;
  const mix = (a, b, ta, tb) => ((tb - u) * a + (u - ta) * b) / (tb - ta);
  const a1x = mix(p0x, p1x, 0, t1); const a1z = mix(p0z, p1z, 0, t1);
  const a2x = mix(p1x, p2x, t1, t2); const a2z = mix(p1z, p2z, t1, t2);
  const a3x = mix(p2x, p3x, t2, t3); const a3z = mix(p2z, p3z, t2, t3);
  const b1x = mix(a1x, a2x, 0, t2); const b1z = mix(a1z, a2z, 0, t2);
  const b2x = mix(a2x, a3x, t1, t3); const b2z = mix(a2z, a3z, t1, t3);
  xs.push(mix(b1x, b2x, t1, t2)); zs.push(mix(b1z, b2z, t1, t2));
}

/**
 * Versatz k, falls `pfad` die gekürzte Verlängerung der alten Kurve ist (pfad[i] = alt.pfad[i + k] für den ganzen
 * alten Rest), sonst −1. Prüft den ganzen alten Rest (einmal je Befehl).
 * @param {Kurve} alt @param {ArrayLike<number>} pfad @returns {number}
 */
export function erbeVersatz(alt, pfad) {
  const ap = alt.pfad;
  for (let k = 0; k < ap.length - 1; k++) {
    if (ap[k] !== pfad[0] || ap.length - k > pfad.length) continue;
    let gleich = true;
    for (let i = 1; gleich && i + k < ap.length; i++) gleich = ap[i + k] === pfad[i];
    if (gleich) return k;
  }
  return -1;
}

/**
 * Alte Stützstellen bis zum vorletzten alten Anker übernehmen (s − k) und die alten Anker davor als Tangente.
 * @returns {number} Zellindex, ab dem neu geglättet wird (0 = nichts übernommen)
 */
export function erbeUebernehmen({ alt, k }, out, anker, ankerX, ankerZ) {
  const bis = alt.anker[alt.anker.length - 2] - k; // vorletzter alter Anker, im neuen Pfad
  if (!(bis > 0)) return 0;
  for (let q = 0; q < alt.anker.length - 1; q++) {
    anker.push(alt.anker[q] - k); ankerX.push(alt.ankerX[q]); ankerZ.push(alt.ankerZ[q]);
  }
  const p = { x: 0, z: 0 };
  punktBeiS(alt, k, p);
  out.x.push(p.x); out.z.push(p.z); out.s.push(0);
  for (let j = 0; j < alt.n; j++) {
    const s = alt.s[j] - k;
    if (s > 0 && s <= bis) { out.x.push(alt.x[j]); out.z.push(alt.z[j]); out.s.push(s); }
  }
  return bis;
}
