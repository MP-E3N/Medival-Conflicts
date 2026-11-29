/**
 * kalender.js — Spieltag → Datum.
 *
 * ZWECK:  Ein Jahr hat 12 Monate zu 30 Tagen (vereinfacht, wie data/zeit.js).
 * LIEST:  data/zeit.js
 * LIEFERT: datum(tag) → { jahr, monat, tagImMonat } · datumText(tag) → „1. März 1200“ · monatText(tag) → „Mai 1200“
 */
import { START_JAHR, TAGE_PRO_MONAT, MONATE } from '../../data/zeit.js';

/**
 * @param {number} tag vergangene Spieltage (0 = 1. Januar des Startjahres)
 * @returns {{ jahr: number, monat: number, tagImMonat: number }}
 */
export function datum(tag) {
  const tageProJahr = TAGE_PRO_MONAT * MONATE.length;
  const jahr = START_JAHR + Math.floor(tag / tageProJahr);
  const rest = tag % tageProJahr;
  return { jahr, monat: Math.floor(rest / TAGE_PRO_MONAT), tagImMonat: (rest % TAGE_PRO_MONAT) + 1 };
}

/** @param {number} tag @returns {string} z. B. „1. März 1200“ */
export function datumText(tag) {
  const d = datum(tag);
  return `${d.tagImMonat}. ${MONATE[d.monat]} ${d.jahr}`;
}

/** @param {number} tag @returns {string} z. B. „Mai 1200“ (Monat und Jahr, ohne Tag; Runde 7, Entscheidung 10) */
export function monatText(tag) {
  const d = datum(tag);
  return `${MONATE[d.monat]} ${d.jahr}`;
}
