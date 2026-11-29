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

let bekannte = 0;

/**
 * Bekannter Befund (in der Sim noch nicht behoben): läuft mit, macht `npm test` aber NICHT rot. Wird die Bedingung
 * wahr, steht „BEHOBEN?“ in der Ausgabe — dann aus bekannt() ein pruefe() machen.
 * @param {string} name Aussage wie bei pruefe, mit „BEFUND“ und Datei:Zeile
 * @param {boolean} bedingung
 * @param {string} [info]
 */
export function bekannt(name, bedingung, info = '') {
  bekannte++;
  console.log(`  ${bedingung ? 'BEHOBEN?' : 'bekannt '} ${name}${info ? `  (${info})` : ''}`);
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

/**
 * Freies Feld: die nächste Landzelle der Region `r` (kein Hauptort) mit mindestens `ab` Zellen Abstand zum Hauptort
 * (Luftlinie im Gitter; Gleichstand: kleinere Zelle).
 * WARUM hier: Stand bis Runde 6 als Kopie in heerauswahl.mjs, heere-feld.mjs und (Variante) heere-bausteine.mjs.
 * @param {{ breite: number, land: Uint8Array, region: Int16Array|Int32Array }} karte
 * @param {{ id: number, zelle: number }} r Region aus karte.regionen
 * @param {number} ab Zellen
 * @returns {number} Zelle oder −1
 */
export function feld(karte, r, ab) {
  const hx = r.zelle % karte.breite;
  const hy = Math.floor(r.zelle / karte.breite);
  let beste = -1;
  let bd = Infinity;
  for (let c = 0; c < karte.region.length; c++) {
    if (karte.region[c] !== r.id || c === r.zelle || !karte.land[c]) continue;
    const d = Math.hypot((c % karte.breite) - hx, Math.floor(c / karte.breite) - hy);
    if (d >= ab && d < bd) { beste = c; bd = d; }
  }
  return beste;
}

/**
 * Feld im Ring: die erste Landzelle der Region `r` mit Gitterabstand (Chebyshev) GENAU `ab` zum Hauptort.
 * @returns {number} Zelle oder −1
 */
export function feldImRing(karte, r, ab) {
  const hx = r.zelle % karte.breite;
  const hy = Math.floor(r.zelle / karte.breite);
  for (let c = 0; c < karte.land.length; c++) {
    const d = Math.max(Math.abs((c % karte.breite) - hx), Math.abs(Math.floor(c / karte.breite) - hy));
    if (d === ab && karte.land[c] && karte.region[c] === r.id) return c;
  }
  return -1;
}

/** @param {string} datei */
export function bericht(datei) {
  console.log(`${datei}: ${ok} ok · ${fehler} FEHLER${bekannte ? ` · ${bekannte} bekannt (übersprungen)` : ''}`);
  if (fehler) process.exitCode = 1;
}
