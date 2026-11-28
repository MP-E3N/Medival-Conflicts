/**
 * hoehe.js — Höhenwert je Zelle aus Gebirgskämmen, Hochflächen, Küstenabstand und leisem Rauschen.
 *
 * ZWECK:    Liefert `karte.hoehenwert` (0..1) fürs Relief und den Kammanteil, aus dem Hügelland wird.
 * LIEST:    data/gebirge.js (KAEMME, SOCKEL, HOEHE_REGELN), Landmaske, Gitter
 * SCHREIBT: nichts außerhalb des Rückgabewerts
 * REGEL:    PROJEKT.md „Karte“: glatt (Kämme laufen weich aus), keine Stufen, Küste ≈ 0, Meer = 0.
 *           Rauschen nur über rauschen2 (src/kern/zufall.js, ohne Zustand) → jede Erzeugung gleich.
 * DEBUG:    `spiel.karte.hoehenwert[spiel.karte.regionen[0].zelle]` · Messskript des Kartenbauers (Stichproben).
 */
import { glatt, abstandZuStrecke } from '../../kern/mathe.js';
import { rauschen2 } from '../../kern/zufall.js';

/** Maßstab des Rauschens in Zellen (src/kern/zufall.js: /20 → Flecken ≈ 150–220 km, /6 feiner). */
const RAUSCH_GROB = 20;
const RAUSCH_FEIN = 6;
const ANTEIL_GROB = 0.7;
/** Maßstab des Kammverzugs in Zellen (≈ 100 km je Biegung). */
const VERZUG_MASSSTAB = 12;
/** Versatz der Startwerte, damit Verzug und Höhenrauschen verschiedene Muster haben (gelaende.js nutzt 2–5). */
const VERSATZ = Object.freeze({ verzugX: 6, verzugZ: 7, breite: 8 });

/**
 * Abstand jeder Landzelle zur Küstenlinie in km (Meer = 0).
 * WARUM Chamfer-Verfahren (zwei Durchläufe mit festen Schrittlängen): fast so genau wie echter Abstand, aber
 * nur zwei Schleifen über das Raster statt einer Suche je Zelle. Der Kartenrand zählt nicht als Küste.
 * @param {Uint8Array} land
 * @param {import('./gitter.js').Gitter} g
 * @returns {Float32Array} km
 */
export function berechneKuestenabstand(land, g) {
  const { breite: B, hoehe: H, zellBreite: wx, zellTiefe: wz } = g;
  const wd = Math.hypot(wx, wz);
  const d = new Float32Array(B * H);
  for (let i = 0; i < d.length; i++) d[i] = land[i] ? Infinity : 0;
  const nimm = (i, j, w) => { if (d[j] + w < d[i]) d[i] = d[j] + w; };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < B; x++) {
      const i = y * B + x;
      if (x > 0) nimm(i, i - 1, wx);
      if (y > 0) {
        nimm(i, i - B, wz);
        if (x > 0) nimm(i, i - B - 1, wd);
        if (x + 1 < B) nimm(i, i - B + 1, wd);
      }
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = B - 1; x >= 0; x--) {
      const i = y * B + x;
      if (x + 1 < B) nimm(i, i + 1, wx);
      if (y + 1 < H) {
        nimm(i, i + B, wz);
        if (x + 1 < B) nimm(i, i + B + 1, wd);
        if (x > 0) nimm(i, i + B - 1, wd);
      }
    }
  }
  // Abstand Zellmitte → Meerzellmitte minus halbe Zelle ≈ Abstand zur Küstenlinie (Geometrie, keine Spielzahl).
  for (let i = 0; i < d.length; i++) if (land[i]) d[i] = Math.max(0, d[i] - wz / 2);
  return d;
}

/**
 * Verzug je Landzelle: um wie viel km die Zelle beim Kammabstand verschoben gilt, und wie breit Kämme dort sind.
 * WARUM: Ohne Verzug wären alle Kämme gleich breite, schnurgerade Bänder („Würste“). Das glatte Rauschen biegt
 * die Kammlinie sanft und macht den Kamm mal breiter, mal schmaler — ohne Stufen.
 * WARUM vorab je Zelle: Kammrechtecke überlappen; so wird das Rauschen nur einmal je Zelle berechnet.
 * @returns {{ dx: Float32Array, dz: Float32Array, breite: Float32Array }}
 */
function berechneVerzug(land, g, regeln, startwert) {
  const dx = new Float32Array(land.length);
  const dz = new Float32Array(land.length);
  const breite = new Float32Array(land.length);
  for (let i = 0; i < land.length; i++) {
    if (!land[i]) continue;
    const x = i % g.breite;
    const y = (i - x) / g.breite;
    dx[i] = (2 * rauschen2(x / VERZUG_MASSSTAB, y / VERZUG_MASSSTAB, startwert + VERSATZ.verzugX) - 1) * regeln.kammVerzugKm;
    dz[i] = (2 * rauschen2(x / VERZUG_MASSSTAB, y / VERZUG_MASSSTAB, startwert + VERSATZ.verzugZ) - 1) * regeln.kammVerzugKm;
    breite[i] = 1 + regeln.kammBreiteSchwankung * (2 * rauschen2(x / VERZUG_MASSSTAB, y / VERZUG_MASSSTAB, startwert + VERSATZ.breite) - 1);
  }
  return { dx, dz, breite };
}

/**
 * Höchster Kammwert je Zelle: jeder Kamm fällt von `hoehe` auf der Linie weich (smoothstep) bis 0 bei der Halbbreite.
 * WARUM nur im Rechteck um jedes Segment: So kostet ein Kamm nur die Zellen in seiner Nähe, nicht das ganze Raster.
 * @param {Uint8Array} land
 * @param {import('./gitter.js').Gitter} g
 * @param {{ hoehe: number, halbbreiteKm: number, punkte: number[][] }[]} kaemme
 * @param {{ dx: Float32Array, dz: Float32Array, breite: Float32Array }} verzug
 * @param {{ kammVerzugKm: number, kammBreiteSchwankung: number }} regeln
 * @returns {Float32Array}
 */
function berechneKaemme(land, g, kaemme, verzug, regeln) {
  const kamm = new Float32Array(land.length);
  for (const k of kaemme) {
    const welt = k.punkte.map(([lon, lat]) => g.zuWelt(lon, lat));
    const hbMax = k.halbbreiteKm * (1 + regeln.kammBreiteSchwankung);
    // Verzug wirkt in x und z je bis kammVerzugKm → schräg bis √2-mal so weit; sonst Kante am Rechteckrand.
    const rand = hbMax + regeln.kammVerzugKm * Math.SQRT2;
    for (let s = 0; s + 1 < welt.length; s++) {
      const a = welt[s];
      const b = welt[s + 1];
      const [x0, x1] = zellBereich(Math.min(a.x, b.x) - rand, Math.max(a.x, b.x) + rand, g.weltBreite, g.zellBreite, g.breite);
      const [y0, y1] = zellBereich(Math.min(a.z, b.z) - rand, Math.max(a.z, b.z) + rand, g.weltTiefe, g.zellTiefe, g.hoehe);
      for (let y = y0; y <= y1; y++) {
        const cz = (y + 0.5) * g.zellTiefe - g.weltTiefe / 2;
        for (let x = x0; x <= x1; x++) {
          const i = y * g.breite + x;
          if (!land[i]) continue;
          const cx = (x + 0.5) * g.zellBreite - g.weltBreite / 2;
          const abstand = abstandZuStrecke(cx + verzug.dx[i], cz + verzug.dz[i], a.x, a.z, b.x, b.z);
          const hb = k.halbbreiteKm * verzug.breite[i];
          if (abstand >= hb) continue;
          const wert = k.hoehe * glatt(0, 1, 1 - abstand / hb);
          if (wert > kamm[i]) kamm[i] = wert;
        }
      }
    }
  }
  return kamm;
}

/**
 * Höchster Sockelwert je Zelle: flache Kuppel über der Ellipse, am Rand ohne Kante.
 * @param {Uint8Array} land
 * @param {import('./gitter.js').Gitter} g
 * @param {{ hoehe: number, mitte: number[], radienKm: number[] }[]} sockel
 * @returns {Float32Array}
 */
function berechneSockel(land, g, sockel) {
  const werte = new Float32Array(land.length);
  for (const s of sockel) {
    const m = g.zuWelt(s.mitte[0], s.mitte[1]);
    const [rx, rz] = s.radienKm;
    const [x0, x1] = zellBereich(m.x - rx, m.x + rx, g.weltBreite, g.zellBreite, g.breite);
    const [y0, y1] = zellBereich(m.z - rz, m.z + rz, g.weltTiefe, g.zellTiefe, g.hoehe);
    for (let y = y0; y <= y1; y++) {
      const dz = ((y + 0.5) * g.zellTiefe - g.weltTiefe / 2 - m.z) / rz;
      for (let x = x0; x <= x1; x++) {
        const i = y * g.breite + x;
        if (!land[i]) continue;
        const dx = ((x + 0.5) * g.zellBreite - g.weltBreite / 2 - m.x) / rx;
        const r = Math.sqrt(dx * dx + dz * dz);
        if (r >= 1) continue;
        const wert = s.hoehe * glatt(0, 1, 1 - r);
        if (wert > werte[i]) werte[i] = wert;
      }
    }
  }
  return werte;
}

/** Zellspalten/-zeilen, die ein Weltbereich [von, bis] berührt (geklemmt aufs Raster). */
function zellBereich(von, bis, weltGroesse, zellGroesse, anzahl) {
  const a = Math.max(0, Math.floor((von + weltGroesse / 2) / zellGroesse));
  const b = Math.min(anzahl - 1, Math.floor((bis + weltGroesse / 2) / zellGroesse));
  return [a, b];
}

/**
 * Leises Gelände-Rauschen aus zwei Lagen, 0..1 (meist um 0,5).
 * @param {number} x Zellspalte
 * @param {number} y Zellzeile
 * @param {number} startwert
 */
export function gelaendeRauschen(x, y, startwert) {
  return ANTEIL_GROB * rauschen2(x / RAUSCH_GROB, y / RAUSCH_GROB, startwert) +
    (1 - ANTEIL_GROB) * rauschen2(x / RAUSCH_FEIN, y / RAUSCH_FEIN, startwert + 1);
}

/**
 * Setzt Kämme, Sockel, Rauschen und Küstenauslauf zum Höhenwert zusammen.
 * @param {Uint8Array} land
 * @param {import('./gitter.js').Gitter} g
 * @param {{ kaemme: object[], sockel: object[], regeln: typeof import('../../../data/gebirge.js').HOEHE_REGELN, startwert: number }} p
 * @returns {{ hoehenwert: Float32Array, kammanteil: Float32Array }} kammanteil = Kammhöhe nach Rauschen und Küste
 */
export function berechneHoehe(land, g, p) {
  const { kuesteAuslaufKm, weichAb, rauschenFlach, rauschenBerg } = p.regeln;
  const verzug = berechneVerzug(land, g, p.regeln, p.startwert);
  const kamm = berechneKaemme(land, g, /** @type {any} */ (p.kaemme), verzug, p.regeln);
  const sockel = berechneSockel(land, g, /** @type {any} */ (p.sockel));
  const kueste = berechneKuestenabstand(land, g);
  const hoehenwert = new Float32Array(land.length);
  const kammanteil = new Float32Array(land.length);
  for (let i = 0; i < land.length; i++) {
    if (!land[i]) continue;
    const x = i % g.breite;
    const r = gelaendeRauschen(x, (i - x) / g.breite, p.startwert);
    // Kämme schwanken um ± rauschenBerg ihres Werts → Gipfel und Sättel statt einer gleich hohen Mauer.
    const kammR = kamm[i] * (1 + rauschenBerg * (2 * r - 1));
    let h = sockel[i] + kammR + rauschenFlach * r;
    // Weicher Deckel: oberhalb von weichAb nähert sich h der 1, ohne sie zu erreichen (kein flaches Plateau).
    if (h > weichAb) h = weichAb + (1 - weichAb) * (1 - Math.exp(-(h - weichAb) / (1 - weichAb)));
    const kuestenfaktor = glatt(0, kuesteAuslaufKm, kueste[i]);
    hoehenwert[i] = h * kuestenfaktor;
    kammanteil[i] = kammR * kuestenfaktor;
  }
  return { hoehenwert, kammanteil };
}
