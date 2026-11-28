/**
 * grenzketten.js — Regionsgrenzen ohne Treppenstufen: Ketten aus Zellkanten, geglättet, als Abstandsfeld.
 *
 * ZWECK:   Aus dem 0,1°-Raster die Zellkanten zwischen zwei Regionen sammeln, zu Ketten je Regionspaar
 *          verbinden (von Dreiländerpunkt zu Dreiländerpunkt oder Küste), glätten und daraus je Zelle den
 *          Abstand ihrer Mitte zur geglätteten Grenze rechnen. Der Relief-Shader (reliefshader.js) und die
 *          Auswahl (hoehe.js) legen die Farbgrenze und die Grenzlinie genau dorthin.
 * LIEFERT: grenzfeld(breite, hoehe, land, kennung) → Uint8Array (alles in einem) ·
 *          findeKetten(breite, hoehe, land, region) → [{ a, b, punkte, geschlossen }] ·
 *          mittele(punkte, runden, geschlossen) · glaette(punkte, runden, geschlossen) ·
 *          grenzAbstaende(breite, hoehe, kennung, ketten, maxZellen) → Uint8Array
 * REGEL:   Kein three, kein DOM → in Node testbar. Koordinaten in Ecken-Einheiten: Ecke (cx, cy) liegt zwischen
 *          den Zellen, Zelle (sx, sy) reicht von sx bis sx+1 und von sy bis sy+1 (Zeile 0 = Norden).
 *          Land/Meer nur aus `land` (PROJEKT.md §9); Küsten sind keine Regionsgrenzen.
 * WARUM Abstandsfeld statt Linien-Meshes: Linien aus eigenen Meshes lagen bis zu einer Zelle neben der Farbgrenze;
 *          aus dem Abstandsfeld entstehen Füllung und Linie an derselben Stelle, folgen dem Relief von selbst und
 *          kosten keinen Draw-Call. Ein Besitzwechsel ändert nur die Farbtabelle.
 */

/** Mittel-Runden ([1 2 1]) gegen Treppen: 6 Runden glätten über ≈ ±2 Zellen. */
const MITTEL_RUNDEN = 6;
/** Chaikin-Runden danach: runden die verbliebenen Knicke. */
const GLAETT_RUNDEN = 2;
/** Zellen: weiter weg von jeder Grenze gilt eine Zelle als „innen“ (Wert 255). */
const REICHWEITE = 2;

const OST = 0;
const SUED = 1;

/**
 * Alles in einem: Ketten finden, glätten, Abstandsfeld rechnen (für hoehe.js und den Relief-Shader).
 * @param {number} breite @param {number} hoehe @param {Uint8Array} land
 * @param {Int16Array} kennung Region je Zelle, −1 = Meer
 * @returns {Uint8Array} Abstand je Zelle zur geglätteten Grenze ihrer Region, 0..255 ≙ 0..REICHWEITE Zellen
 */
export function grenzfeld(breite, hoehe, land, kennung) {
  const ketten = findeKetten(breite, hoehe, land, kennung).map((k) => ({
    a: k.a, b: k.b, punkte: glaette(mittele(k.punkte, MITTEL_RUNDEN, k.geschlossen), GLAETT_RUNDEN, k.geschlossen),
  }));
  return grenzAbstaende(breite, hoehe, kennung, ketten, REICHWEITE);
}

/**
 * @param {number} breite @param {number} hoehe @param {Uint8Array} land @param {Int16Array} region
 * @returns {{ a: number, b: number, punkte: number[], geschlossen: boolean }[]}
 *   a < b: Regions-IDs beiderseits · punkte = [cx0, cy0, cx1, cy1, …] in Ecken-Einheiten
 */
export function findeKetten(breite, hoehe, land, region) {
  const B = breite + 1;
  const ecken = B * (hoehe + 1);
  /** Paar-Code (a·256 + b) der Kante nach Osten bzw. Süden ab einer Ecke, −1 = keine Grenze */
  const ost = new Int32Array(ecken).fill(-1);
  const sued = new Int32Array(ecken).fill(-1);
  const reg = (sx, sy) => {
    if (sx < 0 || sy < 0 || sx >= breite || sy >= hoehe) return -1;
    const i = sy * breite + sx;
    return land[i] && region[i] >= 0 ? region[i] : -1;
  };
  const code = (r1, r2) => (r1 < 0 || r2 < 0 || r1 === r2 ? -1 : Math.min(r1, r2) * 256 + Math.max(r1, r2));
  for (let cy = 0; cy <= hoehe; cy++) {
    for (let cx = 0; cx <= breite; cx++) {
      const k = cy * B + cx;
      if (cx < breite) ost[k] = code(reg(cx, cy - 1), reg(cx, cy));  // trennt Zelle darüber / darunter
      if (cy < hoehe) sued[k] = code(reg(cx - 1, cy), reg(cx, cy)); // trennt Zelle links / rechts
    }
  }
  // Eine Kante heißt hier [Feld, Index]: Feld OST verbindet Ecke Index mit Index+1, Feld SUED mit Index+B.
  const felder = [ost, sued];
  const schritt = [1, B];
  const besucht = [new Uint8Array(ecken), new Uint8Array(ecken)];

  /** Kanten an Ecke k (höchstens vier) als [Feld, Index] */
  function kanten(k) {
    const liste = [];
    if (ost[k] >= 0) liste.push([OST, k]);
    if (sued[k] >= 0) liste.push([SUED, k]);
    if (k % B > 0 && ost[k - 1] >= 0) liste.push([OST, k - 1]);
    if (k >= B && sued[k - B] >= 0) liste.push([SUED, k - B]);
    return liste;
  }
  const paar = (kante) => felder[kante[0]][kante[1]];
  const andereEcke = (kante, k) => (k === kante[1] ? kante[1] + schritt[kante[0]] : kante[1]);
  function istKnoten(k) {
    const l = kanten(k);
    return l.length !== 2 || paar(l[0]) !== paar(l[1]);
  }

  /** Läuft ab Ecke `start` über die Kante `erste`, bis ein Knoten oder wieder `start` erreicht ist. */
  function laufe(start, erste) {
    const punkte = [start % B, Math.floor(start / B)];
    const c = paar(erste);
    let kante = erste;
    let k = start;
    for (;;) {
      besucht[kante[0]][kante[1]] = 1;
      k = andereEcke(kante, k);
      punkte.push(k % B, Math.floor(k / B));
      if (k === start || istKnoten(k)) break;
      const weiter = kanten(k).find((e) => !besucht[e[0]][e[1]]);
      if (!weiter) break;
      kante = weiter;
    }
    return { a: Math.floor(c / 256), b: c % 256, punkte, geschlossen: k === start };
  }

  const ketten = [];
  for (let k = 0; k < ecken; k++) {
    if (!istKnoten(k)) continue;
    for (const e of kanten(k)) if (!besucht[e[0]][e[1]]) ketten.push(laufe(k, e));
  }
  // Übrig sind geschlossene Ringe ohne Knoten (Enklaven): an ihrer ersten Ecke beginnen.
  for (let k = 0; k < ecken; k++) {
    for (const f of [OST, SUED]) {
      if (felder[f][k] >= 0 && !besucht[f][k]) ketten.push(laufe(k, [f, k]));
    }
  }
  return ketten;
}

/**
 * Mittelt jeden inneren Punkt mit seinen Nachbarn ([1 2 1]/4), `runden`-mal. Endpunkte offener Ketten bleiben
 * (sonst entstehen Lücken an Dreiländerpunkten).
 * WARUM vor Chaikin: Chaikin schneidet nur Ecken ab — unregelmäßige Treppen (3 Zellen vor, 1 hoch) blieben als
 * Wellen sichtbar. Das Mitteln zieht sie über einige Zellen zu einer schrägen Linie glatt.
 * @param {number[]} punkte @param {number} runden @param {boolean} geschlossen (letzter Punkt = erster)
 * @returns {number[]}
 */
export function mittele(punkte, runden, geschlossen) {
  let a = punkte.slice();
  const n = a.length / 2;
  if (n < 3) return a;
  for (let r = 0; r < runden; r++) {
    const b = a.slice();
    for (let i = 0; i < n; i++) {
      let vor = i - 1;
      let nach = i + 1;
      if (geschlossen) {
        if (i === 0 || i === n - 1) { vor = n - 2; nach = 1; } // Ring: Punkt 0 = Punkt n−1
      } else if (i === 0 || i === n - 1) continue;
      for (let k = 0; k < 2; k++) b[2 * i + k] = (a[2 * vor + k] + 2 * a[2 * i + k] + a[2 * nach + k]) / 4;
    }
    a = b;
  }
  return a;
}

/**
 * Chaikin-Glättung: jede Strecke wird bei ¼ und ¾ geteilt, die Ecken fallen weg. Endpunkte offener Ketten bleiben.
 * @param {number[]} punkte [x0, y0, x1, y1, …] @param {number} runden
 * @param {boolean} geschlossen letzter Punkt = erster (wird beim Glätten weggelassen und am Ende wieder angehängt)
 * @returns {number[]}
 */
export function glaette(punkte, runden, geschlossen) {
  let a = geschlossen ? punkte.slice(0, -2) : punkte;
  for (let r = 0; r < runden; r++) {
    const n = a.length / 2;
    if (n < 2) break;
    const neu = [];
    if (!geschlossen) neu.push(a[0], a[1]);
    const strecken = geschlossen ? n : n - 1;
    for (let i = 0; i < strecken; i++) {
      const j = (i + 1) % n;
      const x0 = a[2 * i];
      const y0 = a[2 * i + 1];
      const x1 = a[2 * j];
      const y1 = a[2 * j + 1];
      neu.push(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1, 0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1);
    }
    if (!geschlossen) neu.push(a[2 * n - 2], a[2 * n - 1]);
    a = neu;
  }
  return geschlossen ? a.concat(a[0], a[1]) : a;
}

/**
 * Abstand jeder Landzelle (Mitte) zur nächsten geglätteten Grenze IHRER Region, in Zellen, auf 0..255 abgebildet
 * (255 = maxZellen oder weiter). Mindestens MIN_ABSTAND, damit jede Zellmitte in ihrer Region bleibt.
 * @param {number} breite @param {number} hoehe
 * @param {Int16Array} kennung Region je Zelle, −1 = Meer
 * @param {{ a: number, b: number, punkte: number[] }[]} ketten geglättete Ketten (Ecken-Einheiten)
 * @param {number} maxZellen Abstand, ab dem eine Zelle als „innen“ gilt
 * @returns {Uint8Array}
 */
export function grenzAbstaende(breite, hoehe, kennung, ketten, maxZellen) {
  const d = new Float32Array(breite * hoehe).fill(maxZellen);
  for (const k of ketten) {
    const p = k.punkte;
    for (let s = 0; s + 3 < p.length; s += 2) {
      const ax = p[s];
      const ay = p[s + 1];
      const bx = p[s + 2];
      const by = p[s + 3];
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - maxZellen));
      const x1 = Math.min(breite - 1, Math.ceil(Math.max(ax, bx) + maxZellen));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - maxZellen));
      const y1 = Math.min(hoehe - 1, Math.ceil(Math.max(ay, by) + maxZellen));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * breite + x;
          if (kennung[i] !== k.a && kennung[i] !== k.b) continue; // nur Grenzen der eigenen Region zählen
          const a = abstandZurStrecke(x + 0.5, y + 0.5, ax, ay, bx, by);
          if (a < d[i]) d[i] = a;
        }
      }
    }
  }
  const aus = new Uint8Array(breite * hoehe);
  for (let i = 0; i < aus.length; i++) aus[i] = Math.round((Math.max(MIN_ABSTAND, d[i]) / maxZellen) * 255);
  return aus;
}

/** Zellen: so nah darf die geglättete Grenze einer Zellmitte höchstens kommen. */
const MIN_ABSTAND = 0.05;

function abstandZurStrecke(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
