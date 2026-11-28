/**
 * haufen.js — binärer Min-Haufen mit Typed Arrays: liefert immer den Eintrag mit den kleinsten Kosten zuerst.
 *
 * ZWECK:   Die EINE Prioritätsschlange für Dijkstra und A*: Regionswachstum beim Kartenbau (src/sim/karte/regionen.js)
 *          und ab M2 die Wegfindung der Heere (src/sim/wege.js).
 * LIEFERT: new Haufen(kapazitaet?) → rein(kosten, rang, wert) · raus() → wert · groesse · leeren()
 *          · letzteKosten / letzterRang (des zuletzt mit raus() genommenen Eintrags)
 * REGEL:   Reihenfolge: kleinere Kosten zuerst; Gleichstand → kleinerer Rang, dann kleinerer Wert. Die Reihenfolge
 *          ist damit eine feste Ordnung über alle Einträge und hängt nicht von der Einfüge-Reihenfolge ab
 *          (deterministisch, CLAUDE.md Regel 2). Rang und Wert sind ganze Zahlen (Int32), Kosten jede Zahl außer NaN.
 * WARUM Typed Arrays: Der alte Haufen legte je Eintrag ein Array [kosten, id, zelle] an — 100 000 kleine Objekte je
 *          Suche für die Speicherbereinigung. Hier liegen Kosten, Rang und Wert in drei festen Feldern, die beim
 *          Wachsen verdoppelt werden; `leeren()` behält den Speicher für die nächste Suche.
 * WARUM Kosten als Float64: genau die JS-Zahl, die der Aufrufer übergibt — kein Runden, also dieselben Vergleiche
 *          wie mit gewöhnlichen Zahlen (Karten-Prüfsumme unverändert).
 * DEBUG:   `node tests/kern.mjs` (Abschnitt Haufen)
 */

/** Startgröße der Felder; sie verdoppeln sich bei Bedarf. */
const START_KAPAZITAET = 1024;

/**
 * Steht Eintrag 1 vor Eintrag 2? Kosten, dann Rang, dann Wert.
 * @returns {boolean}
 */
function vor(k1, r1, w1, k2, r2, w2) {
  if (k1 !== k2) return k1 < k2;
  if (r1 !== r2) return r1 < r2;
  return w1 < w2;
}

export class Haufen {
  /** @param {number} [kapazitaet] Startgröße (wächst von selbst) */
  constructor(kapazitaet = START_KAPAZITAET) {
    const n = Math.max(1, kapazitaet | 0);
    /** @private */ this.kosten = new Float64Array(n);
    /** @private */ this.rang = new Int32Array(n);
    /** @private */ this.wert = new Int32Array(n);
    /** @private */ this.anzahl = 0;
    /** Kosten des zuletzt mit raus() genommenen Eintrags */
    this.letzteKosten = NaN;
    /** Rang des zuletzt mit raus() genommenen Eintrags */
    this.letzterRang = 0;
  }

  /** @returns {number} Anzahl der Einträge */
  get groesse() { return this.anzahl; }

  /** Alle Einträge entfernen; der Speicher bleibt für die nächste Suche. */
  leeren() { this.anzahl = 0; }

  /**
   * @param {number} kosten Vorrang (kleiner = früher), nicht NaN
   * @param {number} rang erster Gleichstands-Entscheid (ganze Zahl, z. B. Regions-ID)
   * @param {number} wert was zurückkommt (ganze Zahl, z. B. Zelle); zweiter Gleichstands-Entscheid
   */
  rein(kosten, rang, wert) {
    // WARUM prüfen: Int32Array schneidet 2,5 still zu 2 ab, und NaN bricht jede Ordnung — beides laut statt still.
    if (Number.isNaN(kosten) || (rang | 0) !== rang || (wert | 0) !== wert) {
      throw new Error(`Haufen.rein: ungültiger Eintrag (kosten ${kosten}, rang ${rang}, wert ${wert})`);
    }
    if (this.anzahl === this.kosten.length) this.wachse();
    const { kosten: k, rang: r, wert: w } = this;
    let i = this.anzahl++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!vor(kosten, rang, wert, k[p], r[p], w[p])) break;
      k[i] = k[p]; r[i] = r[p]; w[i] = w[p];
      i = p;
    }
    k[i] = kosten; r[i] = rang; w[i] = wert;
  }

  /**
   * Nimmt den vordersten Eintrag heraus. Seine Kosten und sein Rang stehen danach in letzteKosten/letzterRang.
   * WARUM so statt [kosten, rang, wert]: keine Liste je Aufruf (läuft 100 000-mal je Suche).
   * @returns {number} wert
   */
  raus() {
    if (this.anzahl === 0) throw new Error('Haufen.raus: Haufen ist leer (vorher groesse prüfen)');
    const { kosten: k, rang: r, wert: w } = this;
    const oben = w[0];
    this.letzteKosten = k[0];
    this.letzterRang = r[0];
    const n = --this.anzahl;
    if (n > 0) {
      const lk = k[n], lr = r[n], lw = w[n]; // der letzte Eintrag sinkt von oben ein
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const m = l + 1 < n && vor(k[l + 1], r[l + 1], w[l + 1], k[l], r[l], w[l]) ? l + 1 : l;
        if (!vor(k[m], r[m], w[m], lk, lr, lw)) break;
        k[i] = k[m]; r[i] = r[m]; w[i] = w[m];
        i = m;
      }
      k[i] = lk; r[i] = lr; w[i] = lw;
    }
    return oben;
  }

  /** Verdoppelt die Felder. @private */
  wachse() {
    const n = this.kosten.length * 2;
    const k = new Float64Array(n); k.set(this.kosten); this.kosten = k;
    const r = new Int32Array(n); r.set(this.rang); this.rang = r;
    const w = new Int32Array(n); w.set(this.wert); this.wert = w;
  }
}
