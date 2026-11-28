/**
 * hoehe.js — die EINE Oberflächenregel der Karte: Reliefhöhe je Gitterpunkt, Küste, Höhe an jeder Weltposition,
 *            Strahl gegen Relief und Meer, sichtbare Zelle unter einem Punkt.
 *
 * ZWECK:   Relief-Mesh, Relief-Shader, Holdings, Schilder, Kamera und Auswahl benutzen genau diese Rechnung —
 *          dann schwebt nichts, nichts versinkt, und ein Klick trifft die Region, die man sieht.
 * LIEST:   karte.land, karte.region, karte.hoehenwert, Rastermaße (nur lesen)
 * LIEFERT: erstelleHoehenfeld(karte) → feld · rohHoehe · landAnteil · hoeheBei · strahlTreffer · zelleAmPunkt
 * REGEL:   Kein three, kein DOM → in Node testbar. Ein Gitterpunkt je Zelle, auf der Zellmitte.
 *          Dreiecke eines Vierecks (a = links oben, b = links unten, c = rechts unten, d = rechts oben):
 *          (a, b, d) und (b, c, d), Diagonale b–d. relief.js baut das Mesh mit genau dieser Teilung.
 *          KÜSTE: Land ist, wo der bilinear gemischte Landanteil (geglättete Landmarke der vier umgebenden
 *          Zellmitten) ≥ ½ ist. reliefshader.js liest dieselben Werte (Alpha der Zell-Textur), mischt genauso und
 *          verwirft das Relief dort, wo Meer ist. REGION: siehe zelleAmPunkt / mitgliedschaft (= Shader).
 * WARUM Küste im Shader statt aus der Geometrie: Der Schnitt von Dreiecken mit der Meeresfläche hat eine feste
 *          Diagonale — Küsten in der anderen Richtung bleiben Treppen. Geglättete Landmarke + bilineare Mischung
 *          runden in jede Richtung; Inseln aus einer Zelle bleiben als kleine runde Insel stehen.
 * DEBUG:   spiel.ansicht.hoeheBei(x, z) im Browser; alle Werte in km (1 Welteinheit = 1 km).
 */

import { grenzfeld } from './grenzketten.js';

/** km: Höhe der Meeresfläche (meer.js zeichnet sie hier). */
export const MEERESSPIEGEL = 0;
/**
 * km: Höhe des flachen Landes und des Küstenstreifens (Meerzellen direkt neben Land) über dem Meer.
 * WARUM klein: Das Relief endet an der Küste ohne Wand; je niedriger, desto weniger „schwebt“ die Küste
 * beim nahen Zoom über dem Wasser (0,25 km ≈ 2 px). Tiefengenauigkeit reicht, weil near mit dem Zoom wandert.
 */
export const SOCKEL = 0.25;
/** km: offene Meerzellen liegen so tief unter der Meeresfläche (dort zeichnet nur meer.js). */
export const MEERESTIEFE = 1;
/** km Darstellungshöhe für hoehenwert = 1 (Hochgebirge), stark überhöht, damit Gebirge fern lesbar bleiben. */
export const UEBERHOEHUNG = 35;
/** Landanteil, ab dem ein Punkt als Land gilt (Küstenlinie). */
export const KUESTEN_SCHWELLE = 0.5;
/** Weichzeichen-Runden der Landmarke: mehr = rundere Küsten (jede Runde ≈ eine Zelle Reichweite). */
const KUESTEN_GLAETTUNG = 2;
/** Klemmung nach dem Weichzeichnen: Landzellen nie unter, Meerzellen nie über diesen Anteil. */
const LAND_MIN = 0.56;
const MEER_MAX = 0.44;

/**
 * Abtastschritt des Strahls in Zellen (waagerecht). WARUM ⅛: Mit ½ Zelle sprang ein flach einfallender Strahl
 * über schmale Küstenstreifen hinweg (Palermo bei nahem Zoom traf das Meer dahinter).
 */
const STRAHL_SCHRITT = 0.125;
/** Schritte beim Abtasten des Strahls; Schutz gegen fast waagerechte Strahlen. */
const MAX_SCHRITTE = 4000;
/** Halbierungen nach dem ersten Treffer: ⅛ Zelle (≈ 1 km) / 2^10 ≈ 1 m Genauigkeit. */
const HALBIERUNGEN = 10;
/** Gitterkoordinaten so knapp außerhalb zählen noch als Randpunkt (Rundungsfehler aus lon/lat). */
const RAND_TOLERANZ = 1e-6;

/**
 * @typedef {Object} Hoehenfeld
 * @property {number} breite      Gitterpunkte in x (= Zellen)
 * @property {number} hoehe       Gitterpunkte in z (= Zellen), Zeile 0 = Norden
 * @property {Float32Array} werte Höhe je Gitterpunkt in km
 * @property {Uint8Array} kueste  geglättete Landmarke je Zelle 0..255 (Land ≥ 143, Meer ≤ 112), siehe kuestenwerte()
 * @property {Int16Array} region  Regions-ID je Zelle, −1 = Meer (Land/Meer aus karte.land)
 * @property {Uint8Array} grenze  Abstand je Zelle zur geglätteten Grenze ihrer Region, 0..255 (grenzketten.js)
 * @property {number} max         höchster Wert (Oberkante für den Strahl)
 * @property {number} dx          km zwischen zwei Gitterpunkten in x
 * @property {number} dz          km zwischen zwei Gitterpunkten in z
 * @property {number} x0          Weltposition des ersten Gitterpunkts (Mitte der Zelle 0)
 * @property {number} z0
 */

/**
 * @param {{ breite: number, hoehe: number, land: Uint8Array, region: Int16Array, hoehenwert: Float32Array,
 *   zellBreite: number, zellTiefe: number, weltBreite: number, weltTiefe: number }} karte
 * @returns {Hoehenfeld}
 */
export function erstelleHoehenfeld(karte) {
  const { breite, hoehe, land, hoehenwert } = karte;
  const werte = new Float32Array(breite * hoehe);
  let max = MEERESSPIEGEL;
  for (let j = 0; j < hoehe; j++) {
    for (let i = 0; i < breite; i++) {
      const k = j * breite + i;
      let h;
      if (land[k]) h = SOCKEL + Math.min(1, Math.max(0, hoehenwert[k])) * UEBERHOEHUNG;
      else h = nebenLand(land, breite, hoehe, i, j) ? SOCKEL : -MEERESTIEFE;
      werte[k] = h;
      if (h > max) max = h;
    }
  }
  const region = new Int16Array(breite * hoehe);
  for (let i = 0; i < region.length; i++) region[i] = land[i] ? karte.region[i] : -1;
  return {
    breite, hoehe, werte, max, region,
    kueste: kuestenwerte(land, breite, hoehe),
    grenze: grenzfeld(breite, hoehe, land, region),
    dx: karte.zellBreite, dz: karte.zellTiefe,
    x0: -karte.weltBreite / 2 + karte.zellBreite / 2,
    z0: -karte.weltTiefe / 2 + karte.zellTiefe / 2,
  };
}

/**
 * Geglättete Landmarke je Zelle (0..255): Landmarke zweimal mit [1 2 1]-Kern weichgezeichnet, dann geklemmt —
 * Land ≥ 56 %, Meer ≤ 44 %. WARUM geklemmt: Jede Zellmitte bleibt auf ihrer Seite der Küste (Inseln aus einer
 * Zelle bleiben, Meerengen aus einer Zelle bleiben offen); geglättet wird nur der Verlauf dazwischen.
 * @returns {Uint8Array}
 */
function kuestenwerte(land, breite, hoehe) {
  let a = Float32Array.from(land);
  for (let runde = 0; runde < KUESTEN_GLAETTUNG; runde++) {
    a = falte(a, breite, hoehe, true);
    a = falte(a, breite, hoehe, false);
  }
  const k = new Uint8Array(land.length);
  for (let i = 0; i < k.length; i++) {
    const s = land[i] ? Math.max(LAND_MIN, a[i]) : Math.min(MEER_MAX, a[i]);
    k[i] = Math.round(s * 255);
  }
  return k;
}

/** Eine Richtung des [1 2 1]/4-Kerns; am Rand wird die Randzelle wiederholt. */
function falte(a, breite, hoehe, waagerecht) {
  const b = new Float32Array(a.length);
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const i = y * breite + x;
      const vor = waagerecht ? (x > 0 ? i - 1 : i) : (y > 0 ? i - breite : i);
      const nach = waagerecht ? (x < breite - 1 ? i + 1 : i) : (y < hoehe - 1 ? i + breite : i);
      b[i] = (a[vor] + 2 * a[i] + a[nach]) / 4;
    }
  }
  return b;
}

/**
 * Höhe des Reliefs selbst, exakt wie die Dreiecke des Meshes (ohne Rücksicht auf die Küste).
 * Außerhalb des Gitters (halbe Zelle am Rand und jenseits der Karte) liegt Meeresboden.
 * @param {Hoehenfeld} feld @param {number} x @param {number} z @returns {number} km
 */
export function rohHoehe(feld, x, z) {
  const g = gitter(feld, x, z);
  if (!g) return -MEERESTIEFE;
  const w = feld.werte;
  const ha = w[g.a];
  const hd = w[g.a + 1];
  const hb = w[g.a + feld.breite];
  const hc = w[g.a + feld.breite + 1];
  if (g.u + g.v <= 1) return ha + (hd - ha) * g.u + (hb - ha) * g.v; // Dreieck (a, b, d)
  return hc + (hb - hc) * (1 - g.u) + (hd - hc) * (1 - g.v);          // Dreieck (b, c, d)
}

/**
 * Landanteil 0..1: bilineare Mischung der Landmarken der vier umgebenden Zellmitten (wie im Shader).
 * @param {Hoehenfeld} feld @param {number} x @param {number} z @returns {number}
 */
export function landAnteil(feld, x, z) {
  const g = gitter(feld, x, z);
  if (!g) return 0;
  const l = feld.kueste;
  const { u, v, a } = g;
  const summe = (1 - u) * (1 - v) * l[a] + u * (1 - v) * l[a + 1] + (1 - u) * v * l[a + feld.breite] + u * v * l[a + feld.breite + 1];
  return summe / 255;
}

/**
 * Sichtbare Oberfläche: Relief, wo Land ist, sonst die Meeresfläche.
 * @param {Hoehenfeld} feld @param {number} x @param {number} z @returns {number} km
 */
export function hoeheBei(feld, x, z) {
  if (landAnteil(feld, x, z) < KUESTEN_SCHWELLE) return MEERESSPIEGEL;
  const h = rohHoehe(feld, x, z);
  return h > MEERESSPIEGEL ? h : MEERESSPIEGEL;
}

/**
 * Schnittpunkt eines Strahls mit der sichtbaren Oberfläche (Meer zählt auf Meereshöhe, auch jenseits der Karte).
 * Verfahren: ab der Oberkante des Reliefs in Schritten von ⅛ Zelle abtasten, bis der Strahl unter der
 * Oberfläche liegt, dann den Abschnitt halbieren. Etwa 20–60 Höhenabfragen (wenige µs), keine neuen Objekte.
 * @param {Hoehenfeld} feld
 * @param {{ x: number, y: number, z: number }} o Ursprung
 * @param {{ x: number, y: number, z: number }} d Richtung (normiert)
 * @param {{ x: number, y: number, z: number }} ziel bekommt den Treffer
 * @returns {boolean} false, wenn der Strahl nicht nach unten zeigt
 */
export function strahlTreffer(feld, o, d, ziel) {
  if (!(d.y < 0)) return false;
  const tMeer = (o.y - MEERESSPIEGEL) / -d.y;
  if (tMeer < 0) return false;
  let tA = o.y > feld.max ? (o.y - feld.max) / -d.y : 0;
  if (unter(feld, o, d, tA)) return setze(ziel, o, d, tA);
  const waagerecht = Math.hypot(d.x, d.z);
  const schritt = waagerecht > 1e-9 ? (STRAHL_SCHRITT * Math.min(feld.dx, feld.dz)) / waagerecht : tMeer - tA;
  let tB = tA;
  let gefunden = false;
  for (let n = 0; n < MAX_SCHRITTE && !gefunden; n++) {
    tB = Math.min(tMeer, tA + schritt);
    // WARUM spätestens bei tMeer: dort ist y = Meeresspiegel und die Oberfläche nie tiefer → sicherer Treffer.
    if (unter(feld, o, d, tB) || tB >= tMeer) gefunden = true;
    else tA = tB;
  }
  if (!gefunden) return setze(ziel, o, d, tMeer);
  for (let k = 0; k < HALBIERUNGEN; k++) {
    const m = (tA + tB) / 2;
    if (unter(feld, o, d, m)) tB = m; else tA = m;
  }
  return setze(ziel, o, d, tB);
}

/**
 * Rasterzelle an einem Oberflächenpunkt — so, wie das Bild sie zeigt. Küste und Regionsgrenzen sind geglättet
 * und weichen bis zu einer halben Zelle vom Raster ab; deshalb wird dieselbe Regel wie im Shader (faerbung.js)
 * gerechnet: Meer → nächste Meerzelle der vier umgebenden Zellmitten; Land → die Region mit der größten
 * Mitgliedschaft (siehe mitgliedschaft), davon die Zelle mit dem größten Gewicht.
 * @param {Hoehenfeld} feld
 * @param {{ weltZuZelle: (x: number, z: number) => number }} karte
 * @returns {number} Zelle oder −1 außerhalb der Karte
 */
export function zelleAmPunkt(feld, karte, x, z) {
  const zelle = karte.weltZuZelle(x, z);
  if (zelle < 0) return -1;
  const g = gitter(feld, x, z);
  if (!g) return zelle;
  const { a, u, v } = g;
  const ecken = ECKEN;
  const gewichte = GEWICHTE;
  ecken[0] = a; ecken[1] = a + 1; ecken[2] = a + feld.breite; ecken[3] = a + feld.breite + 1;
  gewichte[0] = (1 - u) * (1 - v); gewichte[1] = u * (1 - v); gewichte[2] = (1 - u) * v; gewichte[3] = u * v;
  const meer = landAnteil(feld, x, z) < KUESTEN_SCHWELLE;
  let beste = -1;
  let besterWert = -Infinity;
  for (let i = 0; i < 4; i++) {
    const istLand = feld.kueste[ecken[i]] > KUESTEN_SCHWELLE * 255;
    if (istLand === meer) continue;
    // Meer: größtes Gewicht gewinnt. Land: Mitgliedschaft der Region dieser Ecke, dann Gewicht als Gleichstandsregel.
    const wert = meer ? gewichte[i] : mitgliedschaft(feld, ecken, gewichte, feld.region[ecken[i]]) + gewichte[i] * 1e-6;
    if (wert > besterWert) { besterWert = wert; beste = ecken[i]; }
  }
  return beste >= 0 ? beste : zelle;
}

/**
 * Mitgliedschaft einer Region am Punkt: bilinear gemischter, vorzeichenbehafteter Grenzabstand der vier Ecken
 * (eigene Region +Abstand, fremde −Abstand, Meer zählt nicht). Null genau auf der geglätteten Grenze.
 * Gleiche Formel wie in reliefshader.js.
 */
function mitgliedschaft(feld, ecken, gewichte, region) {
  let m = 0;
  for (let j = 0; j < 4; j++) {
    const e = ecken[j];
    if (feld.kueste[e] <= KUESTEN_SCHWELLE * 255) continue;
    m += ((feld.region[e] === region ? 1 : -1) * gewichte[j] * feld.grenze[e]) / 255;
  }
  return m;
}

/** Vorlagen für zelleAmPunkt (läuft jedes Bild für die Maus → keine neuen Objekte). */
const ECKEN = new Int32Array(4);
const GEWICHTE = new Float64Array(4);

/** Gitterzelle (a = Index links oben) und Lage u, v darin; null außerhalb. Ein Objekt, wiederverwendet. */
const lage = { a: 0, u: 0, v: 0 };
function gitter(feld, x, z) {
  const fx = (x - feld.x0) / feld.dx;
  const fz = (z - feld.z0) / feld.dz;
  if (!(fx >= -RAND_TOLERANZ && fz >= -RAND_TOLERANZ && fx <= feld.breite - 1 + RAND_TOLERANZ && fz <= feld.hoehe - 1 + RAND_TOLERANZ)) {
    return null;
  }
  const i = Math.max(0, Math.min(feld.breite - 2, Math.floor(fx)));
  const j = Math.max(0, Math.min(feld.hoehe - 2, Math.floor(fz)));
  lage.a = j * feld.breite + i;
  lage.u = Math.min(1, Math.max(0, fx - i));
  lage.v = Math.min(1, Math.max(0, fz - j));
  return lage;
}

/** Hat die Zelle (i, j) eine Landzelle unter ihren 8 Nachbarn? */
function nebenLand(land, breite, hoehe, i, j) {
  for (let y = Math.max(0, j - 1); y <= Math.min(hoehe - 1, j + 1); y++) {
    for (let x = Math.max(0, i - 1); x <= Math.min(breite - 1, i + 1); x++) if (land[y * breite + x]) return true;
  }
  return false;
}

/** Liegt der Strahlpunkt bei t auf oder unter der sichtbaren Oberfläche? */
function unter(feld, o, d, t) {
  return o.y + d.y * t <= hoeheBei(feld, o.x + d.x * t, o.z + d.z * t);
}

function setze(ziel, o, d, t) {
  ziel.x = o.x + d.x * t;
  ziel.y = o.y + d.y * t;
  ziel.z = o.z + d.z * t;
  return true;
}
