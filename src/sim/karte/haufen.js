/**
 * haufen.js — binärer Min-Haufen für das Regionswachstum (Dijkstra mit mehreren Quellen).
 *
 * ZWECK:   Liefert immer den Eintrag mit den kleinsten Kosten zuerst.
 * LIEFERT: new Haufen() mit rein(kosten, id, zelle), raus() → [kosten, id, zelle], groesse
 * REGEL:   Gleichstand → kleinere Regions-ID, dann kleinere Zelle. Damit hängt das Ergebnis nicht von der
 *          Einfüge-Reihenfolge ab (deterministisch, CLAUDE.md Regel 2).
 */

export class Haufen {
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
