/**
 * kartenmass.mjs — Messhilfen für die Kartentests (keine eigenen Tests, steht NICHT in alle.mjs).
 *
 * ZWECK:  Gemeinsame Rechnungen für karte.mjs, karte-form.mjs und karte-gelaende.mjs: Zelle zu Koordinate,
 *         Landmassen und Teilstücke nach der Diagonal-Regel, Prüfsumme, Kartenrand.
 * REGEL:  Liest nur die Karte (PROJEKT.md §9). Land/Meer immer aus `karte.land`, nie aus `region < 0`.
 *         Diagonal-Regel wie PROJEKT.md: ein Diagonalschritt zählt nur, wenn eine der beiden geraden
 *         Nachbarzellen Land ist (sonst wären Messina/Øresund über Eck verbunden).
 * DEBUG:  Jede Funktion ist ohne Browser in Node aufrufbar.
 */

/** Zelle zu einer geographischen Koordinate (−1 außerhalb des Rasters). */
export function zelleBei(karte, lon, lat) {
  const p = karte.zuWelt(lon, lat);
  return karte.weltZuZelle(p.x, p.z);
}

/** Wie `every`, aber eine leere Liste ist FALSCH (sonst wäre jeder Test über 0 Regionen grün). */
export function alleNichtLeer(liste, bedingung) {
  return liste.length > 0 && liste.every(bedingung);
}

const GERADE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Ruft `tu(nz)` für jede Nachbarzelle von `z` auf, die über Land erreichbar ist (gerade immer,
 * diagonal nur nach Diagonal-Regel). Ob `z`/`nz` selbst Land sind, prüft der Aufrufer.
 */
export function nachbarzellen(karte, z, tu) {
  const { breite: B, hoehe: H, land } = karte;
  const x = z % B;
  const y = (z - x) / B;
  for (const [dx, dy] of GERADE) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < B && ny < H) tu(ny * B + nx);
  }
  for (const [dx, dy] of DIAGONAL) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= B || ny >= H) continue;
    if (land[y * B + nx] || land[ny * B + x]) tu(ny * B + nx);
  }
}

/**
 * Färbt zusammenhängende Gebiete: `gleich(a, b)` sagt, ob Nachbarzelle b zum Gebiet von a gehört.
 * @returns {{ id: Int32Array, groesse: number[] }} id je Zelle (−1 = nicht erfasst)
 */
function gebiete(karte, aufnehmen, gleich) {
  const id = new Int32Array(karte.land.length).fill(-1);
  const groesse = [];
  const stapel = [];
  for (let start = 0; start < id.length; start++) {
    if (id[start] !== -1 || !aufnehmen(start)) continue;
    const g = groesse.length;
    let n = 0;
    id[start] = g;
    stapel.push(start);
    while (stapel.length) {
      const z = stapel.pop();
      n++;
      nachbarzellen(karte, z, (nz) => {
        if (id[nz] === -1 && aufnehmen(nz) && gleich(z, nz)) { id[nz] = g; stapel.push(nz); }
      });
    }
    groesse.push(n);
  }
  return { id, groesse };
}

/** Landmassen (Festland, Inseln) nach Diagonal-Regel. */
export function landmassen(karte) {
  return gebiete(karte, (z) => karte.land[z] === 1, () => true);
}

/** Teilstücke je Region: zusammenhängende Zellen gleicher Region nach Diagonal-Regel. */
export function teilstuecke(karte) {
  const r = karte.region;
  return gebiete(karte, (z) => karte.land[z] === 1 && r[z] >= 0, (a, b) => r[a] === r[b]);
}

/** true, wenn die Region eine Zelle am Rasterrand hat (Randregionen dürfen größer sein). */
export function randRegionen(karte) {
  const { breite: B, hoehe: H, region } = karte;
  const amRand = new Set();
  for (let x = 0; x < B; x++) { amRand.add(region[x]); amRand.add(region[(H - 1) * B + x]); }
  for (let y = 0; y < H; y++) { amRand.add(region[y * B]); amRand.add(region[y * B + B - 1]); }
  amRand.delete(-1);
  return amRand;
}

/**
 * LOKALE Prüfsumme FNV-1a (32 Bit) über region, gelaende, hoehenwert und nachbarn.
 * WARUM lokal: `src/kern/pruefsumme.js` des Lead ist noch nicht in main; danach wird hierauf umgestellt.
 */
export function kartenPruefsumme(karte) {
  let h = 0x811c9dc5;
  const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const mische = (b) => { for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; } };
  mische(bytes(karte.region));
  mische(bytes(karte.gelaende));
  mische(bytes(karte.hoehenwert));
  const nb = [];
  for (const r of karte.regionen) nb.push(r.id, r.nachbarn.length, ...r.nachbarn);
  mische(bytes(Int32Array.from(nb)));
  return h >>> 0;
}

/** Median einer Zahlenliste (bei gerader Anzahl der obere der beiden mittleren Werte). */
export function median(werte) {
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
