/**
 * regionen.js — Regionen auf dem Landraster wachsen lassen und Nachbarn bestimmen.
 *
 * ZWECK:    Jede Landzelle bekommt genau eine Region. Grenzen entstehen dort, wo sich die Regionen treffen.
 * LIEST:    Landmaske, Startzellen der Regionen, optional Kosten je Zelle (Gebirge = teuer)
 * SCHREIBT: nichts außerhalb des Rückgabewerts
 * REGEL:    PROJEKT.md „Karte“. Ergebnis hängt nur von den Eingaben ab (kein Zufall, Gleichstand → kleinere ID).
 * DEBUG:    `spiel.karte.regionen[i]` im Browser zeigt Fläche, Nachbarn und Hauptort einer Region.
 */

const WURZEL2 = 1.41421356;

/**
 * Lässt alle Regionen gleichzeitig von ihren Startzellen aus wachsen (Dijkstra mit mehreren Quellen).
 * WARUM Dijkstra statt einfacher Breitensuche: Mit Wegkosten folgen die Grenzen später Gebirgskämmen;
 * Diagonalschritte (√2) machen die Formen rund statt rautenförmig.
 * @param {Uint8Array} land
 * @param {number} breite
 * @param {number} hoehe
 * @param {number[]} startzellen Zellindex je Region (Index = Regions-ID)
 * @param {Float32Array|null} kosten Kosten je Zelle (≥ 1), null = überall 1
 * @returns {Int16Array} Regions-ID je Zelle, −1 = Meer oder nicht erreichbar
 */
export function lasseRegionenWachsen(land, breite, hoehe, startzellen, kosten) {
  const n = breite * hoehe;
  const region = new Int16Array(n).fill(-1);
  const dist = new Float64Array(n).fill(Infinity);
  const heap = new Haufen();
  startzellen.forEach((zelle, id) => {
    if (zelle < 0) return;
    dist[zelle] = 0;
    region[zelle] = id;
    heap.rein(0, id, zelle);
  });
  const nachbarn = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, WURZEL2], [1, -1, WURZEL2], [-1, 1, WURZEL2], [-1, -1, WURZEL2]];
  while (heap.groesse > 0) {
    const [d, id, zelle] = heap.raus();
    if (d > dist[zelle] || region[zelle] !== id) continue;
    const x = zelle % breite;
    const y = (zelle - x) / breite;
    for (const [dx, dy, schritt] of nachbarn) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const nz = ny * breite + nx;
      if (!land[nz]) continue;
      const neu = d + schritt * (kosten ? kosten[nz] : 1);
      // Gleichstand: kleinere Regions-ID gewinnt — so ist das Ergebnis unabhängig von der Heap-Reihenfolge.
      if (neu < dist[nz] || (neu === dist[nz] && id < region[nz])) {
        dist[nz] = neu;
        region[nz] = id;
        heap.rein(neu, id, nz);
      }
    }
  }
  return region;
}

/**
 * Hängt Landstücke ohne Region (Inseln ohne Hauptort) an die nächstgelegene Region an.
 * WARUM: Sonst blieben Korsika, Kreta usw. als graue Flecken übrig, die niemand erobern kann.
 * @param {Int16Array} region wird verändert
 * @param {Uint8Array} land
 * @param {number} breite
 * @param {number} hoehe
 * @param {(zelle: number) => { x: number, z: number }} zuWelt
 * @param {{ x: number, z: number }[]} hauptorte Weltposition je Region
 * @returns {number} Anzahl angehängter Landstücke
 */
export function inselnAnhaengen(region, land, breite, hoehe, zuWelt, hauptorte) {
  let stuecke = 0;
  for (let start = 0; start < region.length; start++) {
    if (!land[start] || region[start] !== -1) continue;
    const stueck = flutfuellung(start, region, land, breite, hoehe);
    const mitte = zuWelt(stueck[0]);
    let beste = 0;
    let besteDist = Infinity;
    hauptorte.forEach((h, id) => {
      const d = (h.x - mitte.x) ** 2 + (h.z - mitte.z) ** 2;
      if (d < besteDist) { besteDist = d; beste = id; }
    });
    for (const z of stueck) region[z] = beste;
    stuecke++;
  }
  return stuecke;
}

/**
 * Alle zusammenhängenden Landzellen ohne Region ab `start` (4er-Nachbarschaft).
 * @returns {number[]}
 */
function flutfuellung(start, region, land, breite, hoehe) {
  const stueck = [];
  const stapel = [start];
  region[start] = -2; // vorläufig markiert, damit keine Zelle doppelt in den Stapel kommt
  while (stapel.length) {
    const z = /** @type {number} */ (stapel.pop());
    stueck.push(z);
    const x = z % breite;
    const y = (z - x) / breite;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const nz = ny * breite + nx;
      if (land[nz] && region[nz] === -1) { region[nz] = -2; stapel.push(nz); }
    }
  }
  return stueck;
}

/**
 * Nachbarregionen über gemeinsame Zellkanten (4er-Nachbarschaft) — nur über Land.
 * Seewege (England ↔ Frankreich usw.) kommen später als eigene Liste dazu.
 * @param {Int16Array} region
 * @param {number} breite
 * @param {number} hoehe
 * @param {number} anzahl Anzahl Regionen
 * @returns {number[][]} je Region aufsteigend sortierte Nachbar-IDs
 */
export function findeNachbarn(region, breite, hoehe, anzahl) {
  const sets = Array.from({ length: anzahl }, () => new Set());
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const a = region[y * breite + x];
      if (a < 0) continue;
      const rechts = x + 1 < breite ? region[y * breite + x + 1] : -1;
      const unten = y + 1 < hoehe ? region[(y + 1) * breite + x] : -1;
      for (const b of [rechts, unten]) {
        if (b >= 0 && b !== a) { sets[a].add(b); sets[b].add(a); }
      }
    }
  }
  return sets.map((s) => [...s].sort((p, q) => p - q));
}

/** Binärer Min-Haufen über (Kosten, Regions-ID, Zelle). Gleichstand → kleinere ID, dann kleinere Zelle. */
class Haufen {
  constructor() {
    /** @type {[number, number, number][]} */
    this.daten = [];
  }
  get groesse() { return this.daten.length; }
  /** @param {number} d @param {number} id @param {number} zelle */
  rein(d, id, zelle) {
    const a = this.daten;
    a.push([d, id, zelle]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!kleiner(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  /** @returns {[number, number, number]} */
  raus() {
    const a = this.daten;
    const oben = a[0];
    const letztes = /** @type {[number, number, number]} */ (a.pop());
    if (a.length) {
      a[0] = letztes;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && kleiner(a[l], a[m])) m = l;
        if (r < a.length && kleiner(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return oben;
  }
}

/** @param {[number, number, number]} p @param {[number, number, number]} q */
function kleiner(p, q) {
  if (p[0] !== q[0]) return p[0] < q[0];
  if (p[1] !== q[1]) return p[1] < q[1];
  return p[2] < q[2];
}
