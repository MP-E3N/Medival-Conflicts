/**
 * wegkosten.js — das Wegnetz einer Karte: Kosten je Schritt und die Regel, welche Zellen und Schritte ein Heer gehen darf.
 *
 * ZWECK:    Die EINE Kostenregel je Schritt, nach der Suche (wege.js) und Tick (marsch.js) rechnen (schrittKosten), und
 *           die EINE Regel „darf ein Heer diese Zelle betreten / diesen Schritt gehen“ (gehtFuer, schrittErlaubt) —
 *           auch für erreichbar.js. Dazu das Netz je Karte mit festen Kosten und den Suchpuffern von wege.js.
 * LIEST:    karte.land, karte.region, karte.gelaende, karte.meerengen, data/heere.js (MARSCH), data/gelaende.js
 * SCHREIBT: nichts im Spielstand (Netz je Karte in einer WeakMap, Protokoll Runde 3, Entscheidung 2)
 * LIEFERT:  schrittKosten(karte, von, nach) → Marschpunkte (Meter, ganzzahlig); wirft bei von === nach
 *           restKosten(karte, pfad, schritt, punkte) → Marschpunkte bis zum Ziel
 *           gehtFuer(karte, maske) → (zelle) => boolean · schrittErlaubt(karte, geht, von, nach) → boolean
 *           engenVon(karte, zelle) → [{ ziel, kosten }] | undefined
 *           für wege.js: netzDerKarte(karte) → Netz · nachbarKosten(netz, land, von, nach, sx, sy) · NACHBARN
 * REGEL:    Protokoll Runde 3, Entscheidungen 1 und 2; Runde 4, Entscheidung 5; Runde 6, Entscheidungen 1 und 10;
 *           Runde 7, Entscheidung 6 (aus wege.js herausgelöst). Land nur, wenn begehbareRegionen (krieg.js) es
 *           erlaubt — eigenes Land und Land der Kriegsgegner, die Hauptort-Zelle eines Feindes nie; Meer immer; der
 *           Schritt Land → Meer kostet das Einschiffen; Meerengen verbinden ihre Ufer ohne Einschiffen.
 *           Diagonal nur, wenn eine gerade Nachbarzelle passierbar ist und dasselbe Medium (Land/Meer) hat wie das Ziel.
 * WARUM deterministisch: Kosten sind ganze Meter (Math.round), Diagonale und Meerengen mit Math.sqrt (Math.hypot
 *           rundet je Browser verschieden).
 * DEBUG:    `schrittKosten(spiel.karte, a, b)` · `engenVon(spiel.karte, zelle)`
 */
import { MARSCH } from '../../data/heere.js';
import { GELAENDE_ARTEN, G } from '../../data/gelaende.js';
import { Haufen } from '../kern/haufen.js';
import { EIGEN, FEIND } from './krieg.js';

const METER_JE_KM = 1000; // Geometrie: km → m (Marschpunkte sind Meter, damit alle Kosten ganze Zahlen sind)
const PROZENT = 100;      // Prozentangaben in data/heere.js beziehen sich auf 100
/** Die 8 Nachbarn einer Zelle als [dx, dy]; gerade zuerst. */
export const NACHBARN = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * @typedef {Object} Netz  feste Kosten und Suchpuffer je Karte (nie im Spielstand)
 * @property {number} breite @property {number} anzahl Zellen
 * @property {number} dx @property {number} dz @property {number} dd  Meter je gerader/diagonaler Schritt
 * @property {Uint16Array} prozent  Marsch-Prozent je Zelle (Meer = seeProzent)
 * @property {Uint8Array} hauptort  1 = auf dieser Zelle steht eine Burg (Hauptort einer Region)
 * @property {number} einschiffen   Marschpunkte für den Schritt Land → Meer
 * @property {number} minProzent    kleinstes Prozent überhaupt (für die Heuristik)
 * @property {number} hFaktor       Meter Luftlinie → Heuristik: minProzent / 100 × Rundungsfaktor (≤ 1, schrittFaktor)
 * @property {Map<number, { ziel: number, kosten: number }[]>} engen  Überfahrten je Uferzelle
 * @property {Map<number, number>} engeKosten  Schlüssel von × anzahl + nach → Marschpunkte
 * @property {Float64Array} g @property {Int32Array} vor @property {Uint32Array} gesehen @property {Uint32Array} fertig
 * @property {number} lauf  Nummer der laufenden Suche (Stempel statt Puffer leeren)
 * @property {Int32Array} nachbar @property {Float64Array} nachbarKosten  Nachbarn der gerade untersuchten Zelle
 * @property {Haufen} offen  offene Zellen der laufenden Suche (Rang 0, Wert = Zelle → Gleichstand: kleinere Zelle)
 */

/** @type {WeakMap<object, Netz>} */
const NETZE = new WeakMap();

/** @param {import('./karte/erzeugen.js').Karte} karte @returns {Netz} */
export function netzDerKarte(karte) {
  let netz = NETZE.get(karte);
  if (netz) return netz;
  const anzahl = karte.breite * karte.hoehe;
  const dx = Math.round(karte.zellBreite * METER_JE_KM);
  const dz = Math.round(karte.zellTiefe * METER_JE_KM);
  const prozent = new Uint16Array(anzahl);
  const proGelaende = GELAENDE_ARTEN.map((g, i) => (i === G.MEER ? MARSCH.seeProzent : MARSCH.gelaendeProzent[g.schluessel]));
  for (let i = 0; i < anzahl; i++) prozent[i] = karte.land[i] ? proGelaende[karte.gelaende[i]] : MARSCH.seeProzent;
  const ddExakt = Math.sqrt(dx * dx + dz * dz);
  const hauptort = new Uint8Array(anzahl);
  for (const r of karte.regionen) hauptort[r.zelle] = 1;
  netz = {
    breite: karte.breite, anzahl, dx, dz, dd: Math.round(ddExakt), prozent, hauptort,
    einschiffen: MARSCH.einschiffenTage * MARSCH.tempoMeter, minProzent: Math.min(...proGelaende), hFaktor: 1,
    engen: new Map(), engeKosten: new Map(),
    g: new Float64Array(anzahl), vor: new Int32Array(anzahl), gesehen: new Uint32Array(anzahl), fertig: new Uint32Array(anzahl), lauf: 0,
    // Platz für die Nachbarn einer Zelle: 8 Richtungen + höchstens jede Meerenge in beide Richtungen
    nachbar: new Int32Array(NACHBARN.length + 2 * karte.meerengen.length),
    nachbarKosten: new Float64Array(NACHBARN.length + 2 * karte.meerengen.length),
    offen: new Haufen(), // wird je Suche geleert, behält aber seinen Speicher
  };
  let faktor = schrittFaktor(netz, proGelaende, ddExakt);
  for (const m of karte.meerengen) faktor = Math.min(faktor, verbindeUfer(netz, m.zellen[0], m.zellen[1]));
  netz.hFaktor = (netz.minProzent / PROZENT) * faktor;
  NETZE.set(karte, netz);
  return netz;
}

/**
 * Kleinstes Verhältnis „gerundete Kosten : Luftlinie × kleinstes Prozent“ über alle gewöhnlichen Schritte (gerade und
 * diagonal, jedes Gelände), höchstens 1.
 * WARUM: Der Diagonalschritt ist auf ganze Meter abgerundet (13.554 statt 13.554,36 m). Eine Heuristik aus der
 * ungerundeten Luftlinie schätzt dann einen Diagonalschritt minimal teurer, als er ist — sie wäre nicht konsistent,
 * und A* mit „fertig“-Stempel könnte im Grenzfall einen um Meter längeren Weg liefern. Mit diesem Faktor nie.
 * @returns {number} 0 < Faktor ≤ 1
 */
function schrittFaktor(netz, proGelaende, ddExakt) {
  let faktor = 1;
  for (const p of proGelaende) {
    for (const [gerundet, exakt] of [[netz.dx, netz.dx], [netz.dz, netz.dz], [netz.dd, ddExakt]]) {
      faktor = Math.min(faktor, Math.round(gerundet * p / PROZENT) / (exakt * netz.minProzent / PROZENT));
    }
  }
  return faktor;
}

/**
 * Trägt eine Meerenge als Überfahrt in beide Richtungen ein: Strecke zwischen den Uferzellen zum See-Prozent.
 * WARUM nicht bei Nachbarzellen: Die verbindet schon der gewöhnliche Schritt; zwei Kostenregeln für dasselbe Paar
 * hießen zwei Wahrheiten.
 * @returns {number} Verhältnis „gerundete Kosten : Luftlinie × kleinstes Prozent“ (für die Heuristik, ≤ 1 wenn
 *   abgerundet; 1 bei Nachbarzellen)
 */
function verbindeUfer(netz, a, b) {
  const ax = a % netz.breite;
  const bx = b % netz.breite;
  const sx = Math.abs(ax - bx);
  const sy = Math.abs((a - ax) / netz.breite - (b - bx) / netz.breite);
  if (sx <= 1 && sy <= 1) return 1;
  const strecke = Math.sqrt((sx * netz.dx) ** 2 + (sy * netz.dz) ** 2);
  const kosten = Math.round(strecke * MARSCH.seeProzent / PROZENT);
  for (const [von, nach] of [[a, b], [b, a]]) {
    if (!netz.engen.has(von)) netz.engen.set(von, []);
    netz.engen.get(von).push({ ziel: nach, kosten });
    netz.engeKosten.set(von * netz.anzahl + nach, kosten);
  }
  return kosten / (strecke * netz.minProzent / PROZENT);
}

/**
 * Kosten eines gewöhnlichen Schritts zur Nachbarzelle — die EINE Formel für Suche und Tick.
 * @param {Netz} netz @param {Uint8Array} land @param {number} von @param {number} nach
 * @param {number} sx @param {number} sy Schritt in x und y (0 = keiner; nur ob ≠ 0 zählt)
 * @returns {number} Marschpunkte
 */
export function nachbarKosten(netz, land, von, nach, sx, sy) {
  const strecke = sx && sy ? netz.dd : sx ? netz.dx : netz.dz;
  const kosten = Math.round(strecke * netz.prozent[nach] / PROZENT);
  return land[von] && !land[nach] ? kosten + netz.einschiffen : kosten;
}

/**
 * Marschpunkte für einen Schritt eines Pfads (Nachbarzelle oder Meerenge).
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {number} von @param {number} nach
 * @returns {number}
 */
export function schrittKosten(karte, von, nach) {
  // WARUM werfen: Sonst kostete „von → von“ still einen geraden Schritt (≈ ein halber Tag) — eine doppelte Zelle an
  // der Naht zweier Etappen bliebe unbemerkt (Frühwarnung Lead, Runde 4).
  if (von === nach) throw new Error(`schrittKosten: ${von} → ${nach} ist kein Schritt`);
  const netz = netzDerKarte(karte);
  const ax = von % netz.breite;
  const bx = nach % netz.breite;
  const sx = Math.abs(ax - bx);
  const sy = Math.abs((von - ax) / netz.breite - (nach - bx) / netz.breite);
  if (sx <= 1 && sy <= 1) return nachbarKosten(netz, karte.land, von, nach, sx, sy);
  const kosten = netz.engeKosten.get(von * netz.anzahl + nach);
  if (kosten === undefined) throw new Error(`schrittKosten: ${von} → ${nach} ist weder Nachbar noch Meerenge`);
  return kosten;
}

/**
 * Marschpunkte vom Stand (schritt, punkte) bis ans Ende des Pfads.
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {number[]} pfad @param {number} schritt Index der aktuellen Zelle @param {number} punkte schon gegangen
 * @returns {number}
 */
export function restKosten(karte, pfad, schritt, punkte) {
  let summe = -punkte;
  for (let i = schritt; i < pfad.length - 1; i++) summe += schrittKosten(karte, pfad[i], pfad[i + 1]);
  return summe;
}

/**
 * Darf ein Heer mit dieser Begehbar-Maske die Zelle betreten? Meer immer; Land eigener Regionen; Land eines
 * Kriegsgegners außer seiner Hauptort-Zelle (die Burg nimmt man durch Belagerung, nicht durch Betreten).
 * WARUM als Fabrik: Die Suche fragt das für bis zu 66.000 Zellen; die Felder werden einmal gegriffen, nicht je Zelle.
 * @param {import('./karte/erzeugen.js').Karte} karte @param {Uint8Array} maske aus begehbareRegionen (krieg.js)
 * @returns {(c: number) => boolean}
 */
export function gehtFuer(karte, maske) {
  const { land, region } = karte;
  const { hauptort } = netzDerKarte(karte);
  return (c) => {
    if (!land[c]) return true;
    const m = maske[region[c]];
    return m === EIGEN || (m === FEIND && hauptort[c] === 0);
  };
}

/**
 * Darf ein Heer von `von` auf die Nachbarzelle `nach` gehen? Ziel passierbar; diagonal nur, wenn eine der beiden
 * geraden Zwischenzellen passierbar ist und dasselbe Medium (Land/Meer) hat wie das Ziel.
 * WARUM eine Funktion: Suche (folgeNachbarn) und Komponenten (erreichbar.js) müssen GENAU dieselben Schritte kennen,
 * sonst sagt die Vormerkung „kein Weg“, wo die Suche einen fände.
 * @param {(c: number) => boolean} geht @returns {boolean}
 */
export function schrittErlaubt(karte, geht, von, nach) {
  if (!geht(nach)) return false;
  const { breite, land } = karte;
  const vx = von % breite;
  const nx = nach % breite;
  if (vx === nx || von - vx === nach - nx) return true; // gerader Schritt
  const a = von - vx + nx; // gleiche Zeile wie von, Spalte von nach
  const b = nach - nx + vx; // gleiche Zeile wie nach, Spalte von von
  return (geht(a) && land[a] === land[nach]) || (geht(b) && land[b] === land[nach]);
}

/** @returns {{ ziel: number, kosten: number }[] | undefined} Überfahrten über Meerengen ab dieser Uferzelle */
export function engenVon(karte, c) {
  return netzDerKarte(karte).engen.get(c);
}
