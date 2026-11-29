/**
 * wege.js — Wegfindung der Heere: Zellen-A* über begehbares Land und Meer, Meerengen als direkte Überfahrt.
 *
 * ZWECK:    Findet den günstigsten Marschweg von einer Zelle zu einer anderen. Kosten und Schrittregeln kommen aus
 *           wegkosten.js — dieselben, nach denen der Tick die Heere bewegt.
 * LIEST:    karte (über wegkosten.js), zustand (über krieg.js)
 * SCHREIBT: nichts im Spielstand (Suchpuffer im Netz der Karte, wegkosten.js)
 * LIEFERT:  sucheWeg(zustand, karte, reich, start, ziel, maske?) → Zellen [start … ziel] | null
 * REGEL:    Protokoll Runde 3, Entscheidungen 1 und 2; Runde 4, Entscheidung 5; Runde 7, Entscheidung 6.
 *           Die Heuristik ist konsistent (Rundungsfaktor, heuristik) → der gefundene Weg ist immer der günstigste.
 * WARUM teure Fehlfälle: Ein Ziel ohne Weg flutet das ganze Meer (18–59 ms) — deshalb prüft befehle-heere.js Meer,
 *           fremdes Land, Grenzen und die Erreichbarkeit (erreichbar.js) vor der Suche.
 * WARUM deterministisch: Kosten sind ganze Meter, Gleichstand im Haufen → kleinere Zelle, Heuristik mit Math.sqrt
 *           (Math.hypot rundet je Browser verschieden) — sonst wählen zwei Rechner bei gleich teuren Wegen verschieden.
 * DEBUG:    `sucheWeg(spiel.zustand, spiel.karte, 1, londonZelle, rouenZelle)` · Messskript heere-mess.mjs (Scratch)
 */
import { begehbareRegionen } from './krieg.js';
import { netzDerKarte, nachbarKosten, gehtFuer, schrittErlaubt, NACHBARN } from './wegkosten.js';

/**
 * Günstigster Weg für ein Heer von `reich`. Die Startzelle muss nicht passierbar sein (ein Heer darf losziehen,
 * wo es steht); jede weitere Zelle muss gehtFuer erfüllen.
 * @param {import('./zustand.js').Zustand} zustand @param {import('./karte/erzeugen.js').Karte} karte
 * @param {number} reich @param {number} start @param {number} ziel Zellen
 * @param {Uint8Array} [maske] begehbareRegionen(zustand, reich), wenn der Aufrufer sie schon hat
 * @returns {number[]|null} Zellen von start bis ziel (beide eingeschlossen) oder null = kein Weg
 */
export function sucheWeg(zustand, karte, reich, start, ziel, maske = begehbareRegionen(zustand, reich)) {
  const netz = netzDerKarte(karte);
  const geht = gehtFuer(karte, maske);
  const lauf = ++netz.lauf;
  const { g, vor, gesehen, fertig, offen } = netz;
  offen.leeren();
  const schaetze = heuristik(netz, ziel);
  const merke = (n, kosten, c) => {
    if (gesehen[n] === lauf && kosten >= g[n]) return;
    gesehen[n] = lauf;
    g[n] = kosten;
    vor[n] = c;
    offen.rein(kosten + schaetze(n), 0, n); // Rang 0 → Gleichstand entscheidet die kleinere Zelle
  };
  merke(start, 0, -1);
  const { nachbar, nachbarKosten: kosten } = netz;
  while (offen.groesse > 0) {
    const c = offen.raus();
    if (fertig[c] === lauf) continue;
    fertig[c] = lauf;
    if (c === ziel) return pfadBis(vor, ziel);
    const anzahl = folgeNachbarn(netz, karte, c, geht);
    for (let i = 0; i < anzahl; i++) merke(nachbar[i], g[c] + kosten[i], c);
  }
  return null;
}

/**
 * Schreibt jeden passierbaren Nachbarn und jede Überfahrt von `c` mit Kosten in netz.nachbar / netz.nachbarKosten.
 * WARUM Puffer statt Rückruf: Die Suche besucht bis zu 10.000 Zellen; ein neuer Rückruf je Zelle kostete messbar Zeit.
 * @returns {number} Anzahl der eingetragenen Nachbarn
 */
function folgeNachbarn(netz, karte, c, geht) {
  const { breite, land } = karte;
  const cx = c % breite;
  const cy = (c - cx) / breite;
  let anzahl = 0;
  for (const [sx, sy] of NACHBARN) {
    const x = cx + sx;
    const y = cy + sy;
    if (x < 0 || y < 0 || x >= breite || y >= karte.hoehe) continue;
    const n = y * breite + x;
    if (!geht(n) || (sx && sy && !schrittErlaubt(karte, geht, c, n))) continue; // gerade: nur geht (schneller)
    netz.nachbar[anzahl] = n;
    netz.nachbarKosten[anzahl++] = nachbarKosten(netz, land, c, n, sx, sy);
  }
  const engen = netz.engen.get(c);
  if (engen) {
    for (const e of engen) {
      if (!geht(e.ziel)) continue;
      netz.nachbar[anzahl] = e.ziel;
      netz.nachbarKosten[anzahl++] = e.kosten;
    }
  }
  return anzahl;
}

/**
 * Heuristik zum Ziel: Luftlinie in Metern × kleinstes Prozent × Rundungsfaktor (netz.hFaktor), abgerundet.
 * Konsistent: Kein einzelner Schritt kostet weniger, als die Heuristik über ihn hinweg abnimmt (schrittFaktor,
 * verbindeUfer); das Abrunden hält das, weil alle Kosten ganze Zahlen sind → A* liefert immer den günstigsten Weg.
 * @returns {(n: number) => number}
 */
function heuristik(netz, ziel) {
  const zx = ziel % netz.breite;
  const zy = (ziel - zx) / netz.breite;
  return (n) => {
    const nx = n % netz.breite;
    const mx = (nx - zx) * netz.dx;
    const mz = ((n - nx) / netz.breite - zy) * netz.dz;
    return Math.floor(Math.sqrt(mx * mx + mz * mz) * netz.hFaktor);
  };
}

/** @returns {number[]} Zellen vom Start (vor = −1) bis `ziel` */
function pfadBis(vor, ziel) {
  const pfad = [];
  for (let c = ziel; c >= 0; c = vor[c]) pfad.push(c);
  return pfad.reverse();
}
