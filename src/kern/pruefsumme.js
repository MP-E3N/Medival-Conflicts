/**
 * pruefsumme.js — eine Zahl, die sich ändert, sobald sich irgendein Wert in den Daten ändert.
 *
 * ZWECK:   Schnell und bitgenau vergleichen: „Ist die Karte bei jedem Start gleich?“, „Ist der Umbau
 *          verhaltensneutral?“, ab M1 der Gleichlauf-Test (gleiche Befehle → gleicher Spielstand).
 * LIEFERT: pruefsumme(...teile) → ganze Zahl 0 .. 2³²−1 (FNV-1a, 32 Bit)
 *          teile: Typed Arrays (Uint8Array, Int16Array, Float32Array …), Zahlen, Texte, Listen davon (auch verschachtelt)
 * REGEL:   Rein wie src/sim/ (CLAUDE.md Regel 2). Keine Sicherheits-Prüfsumme, nur zum Vergleichen.
 * WARUM Art und Länge mit in die Summe: Sonst hätten [[1, 2], [3]] und [[1], [2, 3]] dieselbe Summe.
 * WARUM bitgenau: Typed Arrays gehen Byte für Byte ein, Zahlen als 8-Byte-Gleitkommazahl. Schon 0,1 → 0,1000001
 *          ändert die Summe; 0 und −0 gelten als verschieden. Bytefolge = die der Maschine (überall little-endian).
 * DEBUG:   `pruefsumme(karte.region, karte.gelaende).toString(16)` im Browser oder in Node vergleichen.
 */

const FNV_START = 0x811c9dc5;
const FNV_FAKTOR = 0x01000193;

/** Kennung der Datenart, geht vor jedem Teil in die Summe ein. */
const ART = Object.freeze({ FELD: 1, ZAHL: 2, TEXT: 3, LISTE: 4 });

// WARUM fester Puffer: Zahlen werden Byte für Byte gelesen, ohne für jede Zahl ein neues Feld anzulegen.
const zahlPuffer = new Float64Array(1);
const zahlBytes = new Uint8Array(zahlPuffer.buffer);

/**
 * Prüfsumme über beliebig viele Teile, in der angegebenen Reihenfolge.
 * @param {...(ArrayBufferView|number|string|any[])} teile
 * @returns {number} 0 .. 4294967295
 */
export function pruefsumme(...teile) {
  let h = FNV_START | 0;
  for (const teil of teile) h = teilEin(h, teil);
  return h >>> 0;
}

/** @param {number} h @param {any} teil @returns {number} */
function teilEin(h, teil) {
  if (ArrayBuffer.isView(teil)) {
    h = ganzEin(byteEin(h, ART.FELD), teil.byteLength);
    return bytesEin(h, new Uint8Array(teil.buffer, teil.byteOffset, teil.byteLength));
  }
  if (typeof teil === 'number') {
    zahlPuffer[0] = teil;
    return bytesEin(byteEin(h, ART.ZAHL), zahlBytes);
  }
  if (typeof teil === 'string') {
    h = ganzEin(byteEin(h, ART.TEXT), teil.length);
    for (let i = 0; i < teil.length; i++) {
      const c = teil.charCodeAt(i);
      h = byteEin(byteEin(h, c & 255), c >>> 8);
    }
    return h;
  }
  if (Array.isArray(teil)) {
    h = ganzEin(byteEin(h, ART.LISTE), teil.length);
    for (const element of teil) h = teilEin(h, element);
    return h;
  }
  throw new Error(`pruefsumme: Teil der Art „${typeof teil}“ geht nicht — erlaubt: Typed Array, Zahl, Text, Liste`);
}

/** Ein Byte einrechnen (FNV-1a: erst XOR, dann malnehmen, modulo 2³²). */
function byteEin(h, b) {
  return Math.imul(h ^ b, FNV_FAKTOR);
}

/** Alle Bytes eines Uint8Array einrechnen. */
function bytesEin(h, bytes) {
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], FNV_FAKTOR);
  return h;
}

/** Eine ganze Zahl (Länge) als 4 Bytes einrechnen. */
function ganzEin(h, n) {
  h = byteEin(h, n & 255);
  h = byteEin(h, (n >>> 8) & 255);
  h = byteEin(h, (n >>> 16) & 255);
  return byteEin(h, n >>> 24);
}
