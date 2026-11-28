/**
 * regionen.js — Regionen auf dem Landraster wachsen lassen, Inseln anhängen, Splitter aufräumen, Nachbarn finden.
 *
 * ZWECK:    Jede Landzelle bekommt genau eine Region. Grenzen entstehen dort, wo sich die Regionen treffen.
 * LIEST:    Landmaske, Startzellen je Region (Hauptort + Anker), Wachstumskosten je Zelle
 * SCHREIBT: nichts außerhalb der Rückgabewerte (inselnAnhaengen/raeumeSplitterAuf ändern das übergebene Raster)
 * REGEL:    PROJEKT.md „Karte“: Regionen wachsen nur über Land; ein Diagonalschritt nur, wenn eine der beiden
 *           geraden Nachbarzellen Land ist. Ergebnis hängt nur von den Eingaben ab (Gleichstand → kleinere ID).
 *           Danach ist jede Region auf ihrem Festland ab Hauptort/Anker über gerade Nachbarn zusammenhängend;
 *           weitere Teile sind nur Inseln ohne eigenen Hauptort.
 * DEBUG:    `spiel.karte.regionen[i]` im Browser zeigt Fläche, Nachbarn und Hauptort einer Region.
 */
import { Haufen } from '../../kern/haufen.js';

const WURZEL2 = Math.SQRT2;
/** Gerade Nachbarn [dx, dy] — überall dieselbe Reihenfolge (Lernbuch: Reihenfolge ist Teil des Ergebnisses). */
const GERADE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Splitter-Aufräumen wiederholt sich, bis nichts mehr umzuhängen ist; mehr Runden braucht es nie (gemessen 1–2). */
const MAX_AUFRAEUMRUNDEN = 10;

/**
 * Lässt alle Regionen gleichzeitig von ihren Startzellen aus wachsen (Dijkstra mit mehreren Quellen).
 * WARUM Dijkstra statt Breitensuche: Mit Wegkosten folgen Grenzen Gebirgskämmen; Diagonalschritte (√2) machen
 * die Formen rund statt rautenförmig.
 * WARUM die Diagonal-Regel: Sonst springt eine Region über eine Wasserecke (Messina, Øresund), und die
 * Nachbarschaft über gerade Kanten fände diese Verbindung nicht.
 * @param {Uint8Array} land
 * @param {number} breite
 * @param {number} hoehe
 * @param {number[][]} quellen je Region (Index = ID) die Startzellen: Hauptort zuerst, dann Anker
 * @param {Float32Array|null} kosten Kosten je Zelle (≥ 1), null = überall 1
 * @returns {Int16Array} Regions-ID je Zelle, −1 = Meer oder (noch) ohne Region
 */
export function lasseRegionenWachsen(land, breite, hoehe, quellen, kosten) {
  const n = breite * hoehe;
  const region = new Int16Array(n).fill(-1);
  const dist = new Float64Array(n).fill(Infinity);
  const heap = new Haufen();
  quellen.forEach((zellen, id) => {
    for (const zelle of zellen) {
      if (region[zelle] !== -1) throw new Error(`Region ${id} und ${region[zelle]} starten in derselben Zelle ${zelle}`);
      dist[zelle] = 0;
      region[zelle] = id;
      heap.rein(0, id, zelle);
    }
  });
  while (heap.groesse > 0) {
    const zelle = heap.raus();
    const d = heap.letzteKosten;
    const id = heap.letzterRang;
    if (d > dist[zelle] || region[zelle] !== id) continue;
    const x = zelle % breite;
    const y = (zelle - x) / breite;
    for (let k = 0; k < GERADE.length + DIAGONAL.length; k++) {
      const diagonal = k >= GERADE.length;
      const [dx, dy] = diagonal ? DIAGONAL[k - GERADE.length] : GERADE[k];
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const nz = ny * breite + nx;
      if (!land[nz]) continue;
      if (diagonal && !land[y * breite + nx] && !land[ny * breite + x]) continue; // Wasserecke
      const neu = d + (diagonal ? WURZEL2 : 1) * (kosten ? kosten[nz] : 1);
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
 * Hängt Landstücke ohne Region (Inseln ohne Hauptort und Anker) an die Region mit der nächsten Küste an.
 * WARUM nächste Küste statt nächster Hauptort: Lesbos gehört zum gegenüberliegenden Festland, nicht zur
 * Hauptstadt, die zufällig am nächsten liegt. Wo das nicht passt, legt data/regionen.js einen Anker fest.
 * @param {Int16Array} region wird verändert
 * @param {Uint8Array} land
 * @param {number} breite
 * @param {number} hoehe
 * @returns {number} Anzahl angehängter Landstücke
 */
export function inselnAnhaengen(region, land, breite, hoehe) {
  const n = region.length;
  const marke = new Int16Array(n).fill(-1);
  const dist = new Int32Array(n).fill(-1);
  const schlange = new Int32Array(n);
  let kopf = 0;
  let ende = 0;
  for (let i = 0; i < n; i++) if (region[i] >= 0) { marke[i] = region[i]; dist[i] = 0; schlange[ende++] = i; }
  // Breitensuche über Meer und regionsloses Land: jede Zelle erfährt die nächste Region und den Abstand.
  while (kopf < ende) {
    const z = schlange[kopf++];
    const x = z % breite;
    const y = (z - x) / breite;
    for (const [dx, dy] of GERADE) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const nz = ny * breite + nx;
      if (dist[nz] >= 0 || (land[nz] && region[nz] !== -1)) continue;
      dist[nz] = dist[z] + 1;
      marke[nz] = marke[z];
      schlange[ende++] = nz;
    }
  }
  let stuecke = 0;
  for (let start = 0; start < n; start++) {
    if (!land[start] || region[start] !== -1) continue;
    const stueck = flutfuellung(start, breite, hoehe, (z) => land[z] === 1 && region[z] === -1);
    let beste = stueck[0];
    for (const z of stueck) if (dist[z] < dist[beste] || (dist[z] === dist[beste] && marke[z] < marke[beste])) beste = z;
    if (marke[beste] < 0) throw new Error(`Landstück bei Zelle ${start} erreicht keine Region`);
    for (const z of stueck) region[z] = marke[beste];
    stuecke++;
  }
  return stuecke;
}

/**
 * Hängt Splitter um: Teile einer Region, die mit Hauptort/Anker nur diagonal oder gar nicht über gerade
 * Nachbarn verbunden sind und an eine andere Region grenzen. Sie gehen an die Nachbarregion mit der längsten
 * gemeinsamen Kante (Gleichstand → kleinere ID).
 * WARUM: Dijkstra mit Diagonalschritten kann einzelne Zellen hinter fremden Ecken erreichen. Für Grenzen,
 * Nachbarschaft und spätere Wegfindung muss jede Region über gerade Nachbarn zusammenhängen.
 * @param {Int16Array} region wird verändert
 * @param {number} breite
 * @param {number} hoehe
 * @param {number[][]} quellen Startzellen je Region
 * @returns {number} Anzahl umgehängter Zellen
 */
export function raeumeSplitterAuf(region, breite, hoehe, quellen) {
  let umgehaengt = 0;
  for (let runde = 0; runde < MAX_AUFRAEUMRUNDEN; runde++) {
    const erreicht = erreichbarVonQuellen(region, breite, hoehe, quellen);
    const besucht = new Uint8Array(region.length);
    let geaendert = 0;
    for (let start = 0; start < region.length; start++) {
      if (region[start] < 0 || erreicht[start] || besucht[start]) continue;
      const eigen = region[start];
      const stueck = flutfuellung(start, breite, hoehe, (z) => region[z] === eigen && !erreicht[z]);
      for (const z of stueck) besucht[z] = 1;
      const ziel = staerksterNachbar(stueck, region, breite, hoehe, eigen);
      if (ziel < 0) continue; // Insel ohne Hauptort: darf getrennt liegen
      for (const z of stueck) region[z] = ziel;
      geaendert += stueck.length;
    }
    umgehaengt += geaendert;
    if (geaendert === 0) return umgehaengt;
  }
  throw new Error(`Splitter-Aufräumen kommt nach ${MAX_AUFRAEUMRUNDEN} Runden nicht zur Ruhe`);
}

/** Markiert alle Zellen, die von den Startzellen ihrer Region über gerade Nachbarn derselben Region erreichbar sind. */
function erreichbarVonQuellen(region, breite, hoehe, quellen) {
  const erreicht = new Uint8Array(region.length);
  const schlange = [];
  for (const zellen of quellen) for (const z of zellen) { erreicht[z] = 1; schlange.push(z); }
  for (let kopf = 0; kopf < schlange.length; kopf++) {
    const z = schlange[kopf];
    const x = z % breite;
    const y = (z - x) / breite;
    for (const [dx, dy] of GERADE) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const nz = ny * breite + nx;
      if (!erreicht[nz] && region[nz] === region[z]) { erreicht[nz] = 1; schlange.push(nz); }
    }
  }
  return erreicht;
}

/** Fremde Region mit den meisten geraden Kontakten zum Stück; −1, wenn das Stück an keine fremde Region grenzt. */
function staerksterNachbar(stueck, region, breite, hoehe, eigen) {
  const kontakte = new Map();
  for (const z of stueck) {
    const x = z % breite;
    const y = (z - x) / breite;
    for (const [dx, dy] of GERADE) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const r = region[ny * breite + nx];
      if (r >= 0 && r !== eigen) kontakte.set(r, (kontakte.get(r) ?? 0) + 1);
    }
  }
  let beste = -1;
  for (const [r, anzahl] of kontakte) {
    const bisher = beste < 0 ? -1 : kontakte.get(beste);
    if (anzahl > bisher || (anzahl === bisher && r < beste)) beste = r;
  }
  return beste;
}

/**
 * Alle über gerade Nachbarn zusammenhängenden Zellen ab `start`, für die `gehoert(z)` gilt.
 * @param {number} start
 * @param {number} breite
 * @param {number} hoehe
 * @param {(z: number) => boolean} gehoert
 * @returns {number[]}
 */
function flutfuellung(start, breite, hoehe, gehoert) {
  const stueck = [start];
  const drin = new Set([start]);
  for (let kopf = 0; kopf < stueck.length; kopf++) {
    const z = stueck[kopf];
    const x = z % breite;
    const y = (z - x) / breite;
    for (const [dx, dy] of GERADE) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
      const nz = ny * breite + nx;
      if (!drin.has(nz) && gehoert(nz)) { drin.add(nz); stueck.push(nz); }
    }
  }
  return stueck;
}

/**
 * Nachbarregionen über gemeinsame gerade Zellkanten — nur über Land.
 * Seewege (England ↔ Frankreich usw.) kommen ab M2 über `karte.meerengen` und eine eigene Liste dazu.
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
