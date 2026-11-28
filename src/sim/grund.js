/**
 * grund.js — gemeinsame Bausteine der Befehlsprüfung: Grund { code, text } und ID-Prüfung.
 *
 * ZWECK:    befehle.js (Wirtschaft) und befehle-heere.js (Heere) bauen ihre Sperrgründe gleich.
 * LIEFERT:  grund(code, text) → { code, text } · istId(wert, anzahl) → boolean
 * REGEL:    Text deutsch, höchstens 25 Zeichen (HUD-Zeile). KI und Tests prüfen den Code, das HUD zeigt den Text.
 * WARUM eigene Datei: befehle.js ruft befehle-heere.js auf; läge `grund` in befehle.js, wäre das ein Importzyklus.
 */

/** @typedef {{ code: string, text: string }} Grund */

/** @param {string} code @param {string} text @returns {Grund} */
export function grund(code, text) {
  return { code, text };
}

/** @returns {boolean} ganze Zahl im Bereich 0 … anzahl − 1 */
export function istId(wert, anzahl) {
  return Number.isInteger(wert) && wert >= 0 && wert < anzahl;
}
