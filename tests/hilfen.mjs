/**
 * hilfen.mjs — winzige Testhilfe: pruefe() sammelt Ergebnisse, bericht() gibt sie aus.
 *
 * ZWECK: Einheitliche Testausgabe ohne Testbibliothek („ok“ / „FEHLER“ je Zeile, Zusammenfassung am Ende).
 * REGEL: Ein FEHLER setzt den Prozess-Exitcode auf 1, damit `npm test` rot wird.
 */
let ok = 0;
let fehler = 0;

/**
 * @param {string} name   was geprüft wird (deutsch, als Aussage)
 * @param {boolean} bedingung
 * @param {string} [info] Zahl oder Detail, das bei FEHLER hilft
 */
export function pruefe(name, bedingung, info = '') {
  if (bedingung) { ok++; console.log(`  ok      ${name}${info ? `  (${info})` : ''}`); }
  else { fehler++; console.log(`  FEHLER  ${name}${info ? `  (${info})` : ''}`); }
}

/**
 * Zwischenzeile in der Ausgabe, wenn eine Testdatei Fälle aus einer anderen Datei mitlaufen lässt.
 * WARUM: Die Heer-Befehle laufen in wirtschaft.mjs (ein Abdeckungstest für alle Codes) und standen bis Runde 4
 *        ohne Kennzeichen unter „wirtschaft“ (Kann-Befund Abnahme Runde 3).
 * @param {string} titel
 */
export function abschnitt(titel) {
  console.log(`  ── ${titel} ──`);
}

/** @param {string} datei */
export function bericht(datei) {
  console.log(`${datei}: ${ok} ok · ${fehler} FEHLER`);
  if (fehler) process.exitCode = 1;
}
