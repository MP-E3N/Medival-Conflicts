/**
 * glaettung.js — Aus dem Zellpfad eines Marschs wird eine glatte, geschwungene Kurve (ohne three, nur Rechnung).
 *
 * ZWECK:   Route, Vorschau und Heer-Figur benutzen dieselbe Kurve → die Figur gleitet genau auf der gezeichneten
 *          Linie. Die Sim bleibt bei Zellen und Tagen; hier wird nur gezeichnet.
 * LIEST:   karte (land, region, zelleZuWelt, Rastermaße), Begehbar-Maske je Region des Heer-Reichs (nur lesen)
 * LIEFERT: glaetteZellpfad(karte, maske, pfad, halte?, erbe?) → Kurve · KURVE (Darstellungswerte)
 *          Abfragen auf der Kurve und Erbe (erbeVersatz): kurve.js
 * REGEL:   Protokoll Runde 5, Entscheidungen 1 + 2 (Frühwarnung gemessen); Runde 6, Entscheidung 10: Welches Land
 *          die Linie betreten darf, sagt NUR die Maske der Sim (begehbarAnsicht, Zeile des Heer-Reichs: 0 gesperrt,
 *          1 eigen, 2 Feind) — die Grafik hat keine eigene Regel „eigenes Land“. Verfahren:
 *          1. Feste Anker: Anfang, Ende, jeder Halt, beide Ufer einer Meerenge, jeder Wechsel Land ↔ Meer.
 *          2. Dazwischen gieriges String-Pulling: Sichtlinie (mit seitlichem Abstand RAND_ZELLEN) nur über Zellen
 *             derselben Art (begehbares Land bzw. Meer) UND im Korridor (≤ KORRIDOR_ZELLEN um den Zellpfad).
 *          3. Zentripetale Catmull-Rom durch die Anker, Stützstellen ≤ ½ Zelle; jede Stützstelle wird geprüft.
 *             Liegt eine auf einer falschen Zelle, kommt ein Anker dazu; bleibt ein Ein-Zellen-Schritt falsch,
 *             wird er gerade gezeichnet — genau wie die Sim ihn geht.
 *          Fortschritt s = Zellindex + Bruchteil (wie die Sim: schritt + punkte / schrittKosten). Jede Stützstelle
 *          trägt ihr s; innerhalb eines Ankerstücks wird nach km-Anteil abgebildet (Zellpfad ↔ Kurve).
 * WARUM Korridor: Ohne ihn schneidet die Linie quer über Gebirge, um die der Marsch herumführt (bis 246 km neben
 *          dem Pfad); mit 1 Zelle höchstens 15,9 km (Frühwarnung Runde 5).
 * WARUM Erbe: Die Anker hängen vom Startpunkt ab. Neu ab der Figur geglättet, spränge sie bis 15,5 km. Kürzt die
 *          Sim den Pfad beim Anhängen (pfad = alt.slice(k) + neue Etappe), übernimmt die neue Kurve die alten
 *          Stützstellen bis zum vorletzten alten Anker unverändert (nur s − k).
 * WARUM Maske: Mit „nur eigenes Land“ wurde ein Marsch im Feindesland zur Treppe (2.551 gerade Ein-Zellen-Stücke
 *          statt 22 auf 67 Routen, Frühwarnung Runde 6).
 * DEBUG:   `glaetteZellpfad(spiel.karte, maske, pfad)` · tests/grafik-glaettung.mjs
 */
import { catmullRom, erbeUebernehmen } from './kurve.js';

/** Darstellungswerte der Glättung (in Zellen). */
export const KURVE = Object.freeze({
  korridorZellen: 1,   // Sichtlinie höchstens so weit (Chebyshev) neben dem Zellpfad
  randZellen: 0.2,     // seitlicher Abstand der Sichtlinie zu fremden Zellen
  pruefSchritt: 0.1,   // Abtastung der Sichtlinie
  stuetzZellen: 0.5,   // Abstand der Stützstellen (kürzere Zellseite)
  nachbessern: 8,      // höchstens so viele Runden „Anker dazu“
});
/** Art der Zelle für die Sichtlinie: nur begehbares Land, nur Meer, beides (Stück über die Küste). */
const ART = { LAND: 1, MEER: 0, BEIDE: 2 };
/** Stempel-Puffer je Karte (Korridor), einmal angelegt. @type {WeakMap<object, { stempel: Uint32Array, lauf: number }>} */
const PUFFER = new WeakMap();

/**
 * @typedef {Object} Kurve
 * @property {ArrayLike<number>} pfad  Zellen (Verweis, nie verändert)
 * @property {number} n  Stützstellen
 * @property {Float64Array} x @property {Float64Array} z  km
 * @property {Float64Array} s  Fortschritt je Stützstelle (monoton steigend, erste 0, letzte pfad.length − 1)
 * @property {Float64Array} l  Kurvenlänge vom Anfang bis zur Stützstelle (km)
 * @property {number[]} anker  Zellindizes der Anker (kann negativ sein: geerbt von vor dem Kürzen)
 * @property {number[]} ankerX @property {number[]} ankerZ
 * @property {number} gerade  Ein-Zellen-Stücke, die gerade gezeichnet werden mussten (Debug)
 */

/**
 * Glatte Kurve zu einem Zellpfad.
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {ArrayLike<number>} maske je Region: 0 = gesperrt, > 0 = die Linie darf darüber (Zeile der Sim-Maske)
 * @param {ArrayLike<number>} pfad Zellen [start … ziel] (mindestens 1)
 * @param {ArrayLike<number>} [halte] Zellindizes der Zwischenhalte (feste Anker)
 * @param {{ alt: Kurve, k: number } | null} [erbe] alte Kurve und Versatz: pfad[i] = alt.pfad[i + k] (erbeVersatz)
 * @returns {Kurve}
 */
export function glaetteZellpfad(karte, maske, pfad, halte = [], erbe = null) {
  if (typeof pfad === 'number' || !pfad) throw new Error('glaetteZellpfad(karte, maske, pfad): ohne Reich seit Runde 6');
  const r = rechner(karte, maske, pfad);
  const out = { x: [], z: [], s: [] };
  const anker = []; const ankerX = []; const ankerZ = [];
  let ab = 0; // ab diesem Zellindex wird neu geglättet
  if (erbe) ab = erbeUebernehmen(erbe, out, anker, ankerX, ankerZ);
  const hart = harteAnker(karte, pfad, halte, ab);
  for (const i of ankerFolge(r, pfad, hart)) {
    if (anker.length > 0 && anker[anker.length - 1] === i) continue; // geerbter letzter Anker = ab
    const p = karte.zelleZuWelt(pfad[i]);
    anker.push(i); ankerX.push(p.x); ankerZ.push(p.z);
  }
  const erstesStueck = anker.indexOf(ab);
  const gerade = stueckeZeichnen(r, anker, ankerX, ankerZ, erstesStueck, out);
  if (out.x.length === 0) { out.x.push(ankerX[0]); out.z.push(ankerZ[0]); out.s.push(0); } // Pfad aus einer Zelle
  return fertig(pfad, out, anker, ankerX, ankerZ, gerade);
}

// ── Anker ─────

/** Feste Anker ab Zellindex `ab`: ab, Ende, Halte, Meerengen- und Küstenschritte. @returns {number[]} sortiert */
function harteAnker(karte, pfad, halte, ab) {
  const ende = pfad.length - 1;
  const hart = new Set([ab, ende]);
  for (let k = 0; k < halte.length; k++) if (halte[k] > ab && halte[k] < ende) hart.add(halte[k]);
  for (let i = ab; i < ende; i++) {
    if (!nachbarn(karte.breite, pfad[i], pfad[i + 1]) || karte.land[pfad[i]] !== karte.land[pfad[i + 1]]) {
      hart.add(i); hart.add(i + 1);
    }
  }
  return [...hart].sort((a, b) => a - b);
}

/** Alle Anker: zwischen zwei festen Ankern gierig so weit, wie die Sichtlinie reicht. @returns {number[]} */
function ankerFolge(r, pfad, hart) {
  const folge = [hart[0]];
  for (let k = 0; k + 1 < hart.length; k++) {
    const ende = hart[k + 1];
    let i = hart[k];
    const art = r.land[pfad[i]] ? ART.LAND : ART.MEER;
    while (i < ende) {
      let j = i + 1;
      while (j < ende && r.sicht(pfad[i], pfad[j + 1], art)) j++;
      folge.push(j);
      i = j;
    }
  }
  return folge;
}

/** Sind zwei Zellen Nachbarn (auch diagonal)? */
function nachbarn(breite, a, b) {
  const ax = a % breite;
  const bx = b % breite;
  return Math.abs(ax - bx) <= 1 && Math.abs((a - ax) / breite - (b - bx) / breite) <= 1;
}

// ── Prüfen: Zelle erlaubt, Sichtlinie ─────

/** Rasterrechnungen eines Pfads: erlaubt(zelle, art), sicht(a, b, art), zelleBei(x, z), Korridor gestempelt. */
function rechner(karte, maske, pfad) {
  const breite = karte.breite;
  const anzahl = breite * karte.hoehe;
  let puffer = PUFFER.get(karte);
  if (!puffer) { puffer = { stempel: new Uint32Array(anzahl), lauf: 0 }; PUFFER.set(karte, puffer); }
  const lauf = ++puffer.lauf;
  const stempel = puffer.stempel;
  const kr = KURVE.korridorZellen;
  for (let i = 0; i < pfad.length; i++) {
    for (let dy = -kr; dy <= kr; dy++) for (let dx = -kr; dx <= kr; dx++) {
      const c = pfad[i] + dy * breite + dx;
      if (c >= 0 && c < anzahl) stempel[c] = lauf;
    }
  }
  const c0 = karte.zelleZuWelt(0);
  const x0 = c0.x - karte.zellBreite / 2;
  const z0 = c0.z - karte.zellTiefe / 2;
  const land = karte.land;
  /** Zelle an Rasterstelle (gx, gy) in Zellen, −1 außerhalb. */
  const zelleRaster = (gx, gy) => {
    if (gx < 0 || gy < 0 || gx >= breite || gy >= karte.hoehe) return -1;
    return Math.floor(gy) * breite + Math.floor(gx);
  };
  const erlaubt = (c, art) => {
    if (c < 0 || stempel[c] !== lauf) return false;
    if (!land[c]) return art !== ART.LAND;
    return art !== ART.MEER && maske[karte.region[c]] > 0;
  };
  const gx = (c) => (c % breite) + 0.5;
  const gy = (c) => Math.floor(c / breite) + 0.5;
  return {
    land, erlaubt,
    zelleBei: (x, z) => zelleRaster((x - x0) / karte.zellBreite, (z - z0) / karte.zellTiefe),
    sicht(a, b, art) {
      const ax = gx(a); const ay = gy(a);
      const lx = gx(b) - ax; const ly = gy(b) - ay;
      const laenge = Math.sqrt(lx * lx + ly * ly);
      const nx = (-ly / laenge) * KURVE.randZellen;
      const ny = (lx / laenge) * KURVE.randZellen;
      const teile = Math.ceil(laenge / KURVE.pruefSchritt);
      for (let k = 0; k <= teile; k++) {
        const x = ax + (lx * k) / teile;
        const y = ay + (ly * k) / teile;
        if (!erlaubt(zelleRaster(x, y), art) || !erlaubt(zelleRaster(x + nx, y + ny), art) ||
          !erlaubt(zelleRaster(x - nx, y - ny), art)) return false;
      }
      return true;
    },
    pfad, breite,
    stuetz: KURVE.stuetzZellen * Math.min(karte.zellBreite, karte.zellTiefe),
    welt: (i) => karte.zelleZuWelt(pfad[i]),
  };
}

// ── Kurve zeichnen ─────

/**
 * Stützstellen aller Ankerstücke ab `erstes` schreiben; falsche Stücke bekommen Anker dazu.
 * @returns {number} gerade gezeichnete Ein-Zellen-Stücke
 */
function stueckeZeichnen(r, anker, ankerX, ankerZ, erstes, out) {
  const basis = out.x.length;
  for (let runde = 0; ; runde++) {
    out.x.length = basis; out.z.length = basis; out.s.length = basis;
    const falsch = [];
    let gerade = 0;
    for (let k = erstes; k + 1 < anker.length; k++) {
      const art = stueckArt(r, anker[k], anker[k + 1]);
      const linear = art < 0 || (runde >= KURVE.nachbessern && anker[k + 1] - anker[k] === 1);
      if (art >= 0 && linear) gerade++;
      const ok = stueck(r, anker, ankerX, ankerZ, k, linear, art, out, out.x.length === 0);
      if (!ok) falsch.push(k);
    }
    if (falsch.length === 0) return gerade;
    if (!ankerDazu(r, anker, ankerX, ankerZ, falsch)) runde = Math.max(runde, KURVE.nachbessern - 1);
  }
}

/** Art eines Ankerstücks: −1 = Meerenge (immer gerade), sonst ART für die Prüfung. */
function stueckArt(r, ia, ib) {
  const a = r.pfad[ia]; const b = r.pfad[ib];
  if (ib - ia === 1 && !nachbarn(r.breite, a, b)) return -1;
  if (r.land[a] !== r.land[b]) return ART.BEIDE;
  return r.land[a] ? ART.LAND : ART.MEER;
}

/** Je falschem Stück einen Anker dazu (Mitte). @returns {boolean} ob etwas dazukam */
function ankerDazu(r, anker, ankerX, ankerZ, falsch) {
  let dazu = false;
  for (let q = falsch.length - 1; q >= 0; q--) {
    const k = falsch[q];
    if (anker[k + 1] - anker[k] < 2) continue;
    const m = (anker[k] + anker[k + 1]) >> 1;
    const p = r.welt(m);
    anker.splice(k + 1, 0, m); ankerX.splice(k + 1, 0, p.x); ankerZ.splice(k + 1, 0, p.z);
    dazu = true;
  }
  return dazu;
}

/**
 * Ein Ankerstück k → k+1 als Stützstellen (ohne seinen Anfangspunkt, außer `mitAnfang`), s nach km-Anteil.
 * @returns {boolean} alle Stützstellen auf erlaubten Zellen (gerade Stücke gelten als erlaubt)
 */
function stueck(r, anker, ankerX, ankerZ, k, linear, art, out, mitAnfang) {
  const ia = anker[k]; const ib = anker[k + 1];
  const p1x = ankerX[k]; const p1z = ankerZ[k]; const p2x = ankerX[k + 1]; const p2z = ankerZ[k + 1];
  const p0x = k > 0 ? ankerX[k - 1] : 2 * p1x - p2x; const p0z = k > 0 ? ankerZ[k - 1] : 2 * p1z - p2z;
  const p3x = k + 2 < anker.length ? ankerX[k + 2] : 2 * p2x - p1x;
  const p3z = k + 2 < anker.length ? ankerZ[k + 2] : 2 * p2z - p1z;
  const sehne = Math.hypot(p2x - p1x, p2z - p1z);
  const teile = Math.max(1, Math.ceil(sehne / r.stuetz));
  const xs = []; const zs = []; const ls = [0];
  for (let j = 0; j <= teile; j++) {
    const t = j / teile;
    if (linear) { xs.push(p1x + (p2x - p1x) * t); zs.push(p1z + (p2z - p1z) * t); }
    else catmullRom(p0x, p0z, p1x, p1z, p2x, p2z, p3x, p3z, t, xs, zs);
    if (j > 0) ls.push(ls[j - 1] + Math.hypot(xs[j] - xs[j - 1], zs[j] - zs[j - 1]));
  }
  // km-Anteil auf dem Zellpfad je Zelle des Stücks
  const zl = [0];
  for (let i = ia; i < ib; i++) { const a = r.welt(i); const b = r.welt(i + 1); zl.push(zl[zl.length - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
  let ok = true;
  let zelle = 0;
  for (let j = mitAnfang ? 0 : 1; j <= teile; j++) {
    const ziel = (ls[j] / ls[teile]) * zl[zl.length - 1];
    while (zelle + 2 < zl.length && zl[zelle + 1] <= ziel) zelle++;
    const d = zl[zelle + 1] - zl[zelle];
    const s = j === teile ? ib : ia + zelle + (d > 0 ? Math.min(1, (ziel - zl[zelle]) / d) : 0);
    out.x.push(xs[j]); out.z.push(zs[j]); out.s.push(s);
    if (!linear && !r.erlaubt(r.zelleBei(xs[j], zs[j]), art)) ok = false;
  }
  return ok;
}

/** Puffer fertigstellen: Float64Arrays, Kurvenlänge je Stützstelle. @returns {Kurve} */
function fertig(pfad, out, anker, ankerX, ankerZ, gerade) {
  const n = out.x.length;
  const x = Float64Array.from(out.x); const z = Float64Array.from(out.z); const s = Float64Array.from(out.s);
  const l = new Float64Array(n);
  for (let j = 1; j < n; j++) l[j] = l[j - 1] + Math.hypot(x[j] - x[j - 1], z[j] - z[j - 1]);
  return { pfad, n, x, z, s, l, anker, ankerX, ankerZ, gerade };
}
