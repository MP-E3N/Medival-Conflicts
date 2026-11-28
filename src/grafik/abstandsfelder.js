/**
 * abstandsfelder.js — Abstände im Kartenraster: Meer zur Küste, Gebietsinneres zur Grenze.
 *
 * ZWECK:   Küstensaum des Meeres (meer.js) und Ankerpunkte der Schilder (schilder.js): ein Name steht dort,
 *          wo das Gebiet am weitesten von seiner Grenze entfernt ist — nicht am Hauptort (dort steht die Burg)
 *          und nicht am Schwerpunkt (der liegt bei Sichelformen außerhalb).
 * LIEFERT: kuestenAbstand(breite, hoehe, land, grenze) · innersteZellen(breite, hoehe, kennung, anzahl, dx, dz, meide?)
 * REGEL:   Kein three, kein DOM → in Node testbar. Liest nur, was übergeben wird.
 */

/**
 * Abstand jeder Meerzelle zur nächsten Landzelle in Zellschritten (8 Nachbarn), höchstens `grenze`.
 * @param {number} breite @param {number} hoehe @param {Uint8Array} land @param {number} grenze
 * @returns {Uint8Array} Land = 0, Meer = 1 … grenze
 */
export function kuestenAbstand(breite, hoehe, land, grenze) {
  const n = breite * hoehe;
  const abstand = new Uint8Array(n).fill(grenze);
  /** Breitensuche ab allen Landzellen zugleich */
  let front = [];
  for (let i = 0; i < n; i++) if (land[i]) { abstand[i] = 0; front.push(i); }
  for (let schritt = 1; schritt < grenze && front.length; schritt++) {
    const neu = [];
    for (const i of front) {
      const x = i % breite;
      const y = (i - x) / breite;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
          const j = ny * breite + nx;
          if (abstand[j] > schritt) { abstand[j] = schritt; neu.push(j); }
        }
      }
    }
    front = neu;
  }
  return abstand;
}

/**
 * Für jede Kennung die Zelle mit dem größten Abstand (km) zur Gebietsgrenze. Grenze = Nachbar mit anderer
 * Kennung, Meer (−1) oder Kartenrand. Zwei Durchläufe Chamfer-Abstand mit echten Zellmaßen (dx ≠ dz).
 * @param {number} breite @param {number} hoehe
 * @param {Int32Array} kennung je Zelle, −1 = gehört zu keinem Gebiet
 * @param {number} anzahl Kennungen 0 … anzahl−1
 * @param {number} dx km je Zelle in x @param {number} dz km je Zelle in z
 * @param {Int32Array} [meide] je Kennung eine Zelle, von der der Anker Abstand halten soll (−1 = keine);
 *   gewertet wird dann min(Grenzabstand, Abstand zu dieser Zelle) — so rückt ein Name von der Burg weg.
 * @returns {{ zelle: Int32Array, abstand: Float32Array, flaeche: Int32Array }} zelle −1 = Gebiet leer
 */
export function innersteZellen(breite, hoehe, kennung, anzahl, dx, dz, meide) {
  const n = breite * hoehe;
  const d = new Float32Array(n).fill(Infinity);
  const dd = Math.hypot(dx, dz);
  for (let i = 0; i < n; i++) {
    const k = kennung[i];
    if (k < 0) { d[i] = 0; continue; }
    const x = i % breite;
    const y = (i - x) / breite;
    const rand = x === 0 || y === 0 || x === breite - 1 || y === hoehe - 1;
    if (rand || kennung[i - 1] !== k || kennung[i + 1] !== k || kennung[i - breite] !== k || kennung[i + breite] !== k) {
      d[i] = Math.min(dx, dz) / 2;
    }
  }
  // Vorwärts (links, oben) und rückwärts (rechts, unten); nur innerhalb derselben Kennung weiterreichen.
  const vor = [[-1, 0, dx], [-1, -1, dd], [0, -1, dz], [1, -1, dd]];
  const rueck = [[1, 0, dx], [1, 1, dd], [0, 1, dz], [-1, 1, dd]];
  durchlauf(breite, hoehe, kennung, d, vor, false);
  durchlauf(breite, hoehe, kennung, d, rueck, true);

  const zelle = new Int32Array(anzahl).fill(-1);
  const abstand = new Float32Array(anzahl);
  const flaeche = new Int32Array(anzahl);
  for (let i = 0; i < n; i++) {
    const k = kennung[i];
    if (k < 0 || k >= anzahl) continue;
    flaeche[k]++;
    let wert = d[i];
    const m = meide ? meide[k] : -1;
    if (m >= 0) {
      const ax = ((i % breite) - (m % breite)) * dx;
      const az = (Math.floor(i / breite) - Math.floor(m / breite)) * dz;
      wert = Math.min(wert, Math.hypot(ax, az));
    }
    if (wert > abstand[k] || zelle[k] < 0) { abstand[k] = wert; zelle[k] = i; }
  }
  return { zelle, abstand, flaeche };
}

function durchlauf(breite, hoehe, kennung, d, nachbarn, rueckwaerts) {
  const n = breite * hoehe;
  for (let s = 0; s < n; s++) {
    const i = rueckwaerts ? n - 1 - s : s;
    const k = kennung[i];
    if (k < 0) continue;
    const x = i % breite;
    const y = (i - x) / breite;
    let best = d[i];
    for (const [ox, oy, w] of nachbarn) {
      const nx = x + ox;
      const ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const j = ny * breite + nx;
      if (kennung[j] === k && d[j] + w < best) best = d[j] + w;
    }
    d[i] = best;
  }
}
