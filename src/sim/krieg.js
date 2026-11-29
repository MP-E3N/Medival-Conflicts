/**
 * krieg.js — der Kriegsstand: wer gegen wen Krieg führt, wo Waffenruhe gilt, welches Land ein Reich betreten darf.
 *
 * ZWECK:    Unterste Regel-Schicht für M3 (nur Spielstand und Karte, keine Heer-Systeme). Wege, Befehle, Systeme und
 *           Grafik fragen hier, ob eine Region begehbar ist — EINE Regel (begehbareRegionen).
 * LIEST:    zustand.kriege, zustand.waffenruhe, zustand.besitz, zustand.heere (Garnison), karte.regionen, data/krieg.js
 * SCHREIBT: zustand.kriege, zustand.waffenruhe, zustand.holdings[].belagerung (nur beginneKrieg/beendeKrieg)
 * LIEFERT:  kriegZwischen(z, a, b) · kriegEintrag · waffenruheEintrag · gegnerVon(z, reich) · hatLand(z, reich)
 *           begehbareRegionen(z, reich) → Uint8Array je Region (0 gesperrt, 1 eigen, 2 Feind)
 *           belagerungsZelle(k, region) → Zelle · belagerungsZiel(k, zelle) → Region | −1 · belagertVon(z, k, heer)
 *           belagerungsDauer(z, region) → Tage · beginneKrieg(z, a, b) · beendeKrieg(z, a, b, mitWaffenruhe)
 *           · vergissReich(z, reich)
 * REGEL:    Protokoll Runde 6, Entscheidungen 1, 4, 7 und 10. kriege: [{ a, b, seitTag }] mit a < b, sortiert nach
 *           (a, b); waffenruhe: [{ a, b, bisTag }] gleich sortiert, gilt solange tag < bisTag. Begehbar ist eigenes
 *           Land und das Land jedes Kriegsgegners; die Hauptort-Zelle eines Feindes nie (dort steht die Burg — wer sie
 *           will, lagert auf ihrer Belagerungszelle).
 * WARUM Belagerungszelle: Ein Lager auf der Hauptort-Zelle bräche die Lager-Regel und machte den Belagerer in
 *           komme() zur Garnison der Feindburg (Frühwarnung Runde 6). Die Zelle ist der erste gerade Land-Nachbar des
 *           Hauptorts in derselben Region (alle 100 Hauptorte haben einen), einmal je Karte gerechnet.
 * DEBUG:    `begehbareRegionen(spiel.zustand, 0)` · `spiel.zustand.kriege`
 */
import { KRIEG, BELAGERUNG } from '../../data/krieg.js';
import { SCHAR_MANN } from '../../data/heere.js';
import { melde } from './meldungen.js';

/** Gerade Nachbarn in fester Reihenfolge (Osten, Westen, Süden, Norden) für die Belagerungszelle. */
const GERADE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Wert in begehbareRegionen: gesperrt / eigenes Land / Land eines Kriegsgegners. */
export const GESPERRT = 0;
export const EIGEN = 1;
export const FEIND = 2;

/** @returns {[number, number]} das Paar sortiert (kleinere ID zuerst) */
function paar(a, b) {
  return a < b ? [a, b] : [b, a];
}

/** Index des Eintrags für das Paar in einer nach (a, b) sortierten Liste, sonst −1. */
function index(liste, a, b) {
  const [x, y] = paar(a, b);
  return liste.findIndex((e) => e.a === x && e.b === y);
}

/** Fügt einen Eintrag so ein, dass die Liste nach (a, b) sortiert bleibt (feste Reihenfolge im Spielstand). */
function einfuegen(liste, eintrag) {
  const stelle = liste.findIndex((e) => e.a > eintrag.a || (e.a === eintrag.a && e.b > eintrag.b));
  if (stelle < 0) liste.push(eintrag);
  else liste.splice(stelle, 0, eintrag);
}

// ── Kriegsstand lesen ─────

/** @returns {{ a: number, b: number, seitTag: number } | undefined} */
export function kriegEintrag(zustand, a, b) {
  const i = index(zustand.kriege, a, b);
  return i >= 0 ? zustand.kriege[i] : undefined;
}

/** @returns {boolean} führen a und b Krieg gegeneinander? */
export function kriegZwischen(zustand, a, b) {
  return a !== b && index(zustand.kriege, a, b) >= 0;
}

/** Laufende Waffenruhe zwischen a und b (abgelaufene zählen nicht). @returns {{ a, b, bisTag } | undefined} */
export function waffenruheEintrag(zustand, a, b) {
  const i = index(zustand.waffenruhe, a, b);
  return i >= 0 && zustand.waffenruhe[i].bisTag > zustand.tag ? zustand.waffenruhe[i] : undefined;
}

/** @returns {number[]} Kriegsgegner von `reich`, aufsteigend */
export function gegnerVon(zustand, reich) {
  const gegner = [];
  for (const k of zustand.kriege) {
    if (k.a === reich) gegner.push(k.b);
    else if (k.b === reich) gegner.push(k.a);
  }
  return gegner.sort((x, y) => x - y);
}

/** @returns {boolean} besitzt `reich` mindestens eine Region? */
export function hatLand(zustand, reich) {
  return zustand.besitz.includes(reich);
}

/**
 * Welche Regionen darf ein Heer von `reich` betreten? Die EINE Regel für Wegsuche, Befehlsprüfung, Heimkehr und
 * Glättung der Grafik (Entscheidung 10).
 * @returns {Uint8Array} je Region GESPERRT (0), EIGEN (1) oder FEIND (2); neues Feld je Aufruf
 */
export function begehbareRegionen(zustand, reich) {
  const feind = new Uint8Array(zustand.reiche.length);
  for (const g of gegnerVon(zustand, reich)) feind[g] = 1;
  const maske = new Uint8Array(zustand.besitz.length);
  for (let r = 0; r < maske.length; r++) {
    const besitzer = zustand.besitz[r];
    maske[r] = besitzer === reich ? EIGEN : feind[besitzer] ? FEIND : GESPERRT;
  }
  return maske;
}

// ── Belagerungszelle ─────

/** @type {WeakMap<object, { zelle: Int32Array, ziel: Map<number, number> }>} */
const BELAGERUNGSZELLEN = new WeakMap();

function belagerungsZellen(karte) {
  let b = BELAGERUNGSZELLEN.get(karte);
  if (b) return b;
  b = { zelle: new Int32Array(karte.regionen.length).fill(-1), ziel: new Map() };
  for (const reg of karte.regionen) {
    const x = reg.zelle % karte.breite;
    const y = (reg.zelle - x) / karte.breite;
    for (const [sx, sy] of GERADE) {
      const nx = x + sx;
      const ny = y + sy;
      if (nx < 0 || ny < 0 || nx >= karte.breite || ny >= karte.hoehe) continue;
      const n = ny * karte.breite + nx;
      if (karte.land[n] && karte.region[n] === reg.id) {
        b.zelle[reg.id] = n;
        b.ziel.set(n, reg.id);
        break;
      }
    }
    if (b.zelle[reg.id] < 0) throw new Error(`belagerungsZelle: ${reg.name} hat keinen geraden Land-Nachbarn am Hauptort`);
  }
  BELAGERUNGSZELLEN.set(karte, b);
  return b;
}

/** @returns {number} Zelle, auf der Belagerer dieser Burg lagern (fest je Karte) */
export function belagerungsZelle(karte, region) {
  return belagerungsZellen(karte).zelle[region];
}

/** @returns {number} Region, deren Belagerungszelle `zelle` ist, sonst −1 */
export function belagerungsZiel(karte, zelle) {
  return belagerungsZellen(karte).ziel.get(zelle) ?? -1;
}

/**
 * Welche Burg belagert dieses Heer gerade? Es lagert auf ihrer Belagerungszelle, und die laufende Belagerung gehört
 * seinem Reich. @param {{ reich: number, lager: number }} heer @returns {number} Region oder −1
 */
export function belagertVon(zustand, karte, heer) {
  const r = heer.lager >= 0 ? belagerungsZiel(karte, heer.lager) : -1;
  return r >= 0 && zustand.holdings[r].belagerung?.reich === heer.reich ? r : -1;
}

/**
 * Dauer einer Belagerung, die jetzt begänne: Grundtage + Tage je Schar der Garnison des Besitzers, gedeckelt.
 * @returns {number} Tage
 */
export function belagerungsDauer(zustand, region) {
  const besitzer = zustand.besitz[region];
  const garnison = zustand.heere.find((h) => h.reich === besitzer && h.region === region);
  const scharen = garnison ? garnison.staerke / SCHAR_MANN : 0;
  return Math.min(BELAGERUNG.hoechstTage, BELAGERUNG.grundTage + scharen * BELAGERUNG.tageJeSchar);
}

// ── Kriegsstand ändern (nur Befehle und Tick-Systeme) ─────

/** Beginnt einen Krieg (nur nach der Prüfung in befehle-krieg.js) und meldet ihn. */
export function beginneKrieg(zustand, reich, gegner) {
  const [a, b] = paar(reich, gegner);
  einfuegen(zustand.kriege, { a, b, seitTag: zustand.tag });
  melde(zustand, 'KRIEG', { reich, gegner });
}

/**
 * Beendet den Krieg zwischen a und b: Eintrag weg, Belagerungen zwischen beiden aufgehoben. Mit Waffenruhe (Frieden)
 * gilt danach KRIEG.waffenruheTage lang kein neuer Krieg; ohne (ein Reich ist vernichtet) nicht.
 * WARUM Belagerungen hier: Sonst stünde bis zum nächsten Tick „Belagert von …“ ohne Krieg im Regionsfenster.
 * @param {boolean} mitWaffenruhe
 */
export function beendeKrieg(zustand, a, b, mitWaffenruhe) {
  const i = index(zustand.kriege, a, b);
  if (i < 0) return;
  zustand.kriege.splice(i, 1);
  zustand.holdings.forEach((holding, region) => {
    const bel = holding.belagerung;
    const besitzer = zustand.besitz[region];
    if (bel && ((bel.reich === a && besitzer === b) || (bel.reich === b && besitzer === a))) {
      holding.belagerung = null;
      melde(zustand, 'BELAGERUNG_AUF', { region, reich: bel.reich, verteidiger: besitzer });
    }
  });
  zustand.waffenruhe = zustand.waffenruhe.filter((w) => w.bisTag > zustand.tag && !(w.a === Math.min(a, b) && w.b === Math.max(a, b)));
  if (mitWaffenruhe) {
    const [x, y] = paar(a, b);
    einfuegen(zustand.waffenruhe, { a: x, b: y, bisTag: zustand.tag + KRIEG.waffenruheTage });
  }
}

/**
 * Ein vernichtetes Reich verschwindet aus dem Kriegsstand: seine Kriege enden ohne Waffenruhe, seine Waffenruhen
 * und Belagerungen fallen weg (Entscheidung 5, besitz.js ruft das).
 */
export function vergissReich(zustand, reich) {
  for (const g of gegnerVon(zustand, reich)) beendeKrieg(zustand, reich, g, false);
  zustand.waffenruhe = zustand.waffenruhe.filter((w) => w.a !== reich && w.b !== reich);
  for (const holding of zustand.holdings) if (holding.belagerung?.reich === reich) holding.belagerung = null;
}
