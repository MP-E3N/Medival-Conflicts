/**
 * heerkurven.js — Die geglättete Kurve je marschierendem Heer: einmal je Pfad rechnen, merken, beim Anhängen erben,
 *                 beim Start über mehrere Bilder verteilt; daraus Tagesweg, Tageslängen und Routenpunkte.
 *
 * ZWECK:   Figur (heere.js) und Route (kartenansicht.js) lesen dieselbe Kurve → die Figur steht genau auf der Linie.
 * LIEST:   Heer-Liste aus heereAnsicht (pfad, s0, s1, s2, halte, reich — nur lesen), Begehbar-Maske je Reich, Karte
 * LIEFERT: erstelleHeerkurven(karte, maskeLesen, budgetZellen?) → { setze(liste), nachholen(), kurve(id, sofort?),
 *          tagesweg(h, puffer, anfang, max) → Punkte, laengen(h, ziel), routenPunkte(id, ziel) → { punkte, rot, halte },
 *          info() }
 * REGEL:   Runde 5, Entscheidung 2. Schlüssel ist der Verweis `pfad` (die Sim ersetzt ihn bei jedem Befehl, ändert
 *          ihn nie) → gleicher Verweis = gleiche Kurve = Naht 0 am Tageswechsel (s1(t) = s0(t+1) bitgenau, Sim).
 *          Neuer Pfad, der die gekürzte Verlängerung des alten ist (Strg-Anhängen) → Erbe (glaettung.js).
 * WARUM Budget: Alle Heere am Start auf einmal kosteten ~18 ms (Frühwarnung). Je Aufruf höchstens `budgetZellen`
 *          Pfadzellen; der Rest wird in nachholen() je Bild fertig und gilt ab dem nächsten setze() — bis dahin läuft
 *          das Heer auf dem Zellweg der Sim (`weg`), der Wechsel gleitet über heeruebergang.js (Tageswechsel, unstetig).
 * DEBUG:   spiel.ansicht.info().kurven
 */
import { glaetteZellpfad } from './glaettung.js';
import { punktBeiS, laengeBeiS, langsamBeiS, erbeVersatz } from './kurve.js';

/** Pfadzellen je setze()/Bild (≈ 8 µs je Zelle → ≈ 5 ms). */
const BUDGET_ZELLEN = 600;

/**
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {(reich: number) => ArrayLike<number>} maskeLesen Begehbar-Maske je Region für ein Reich (Zeile der Sim-Maske
 *   begehbarAnsicht, zuletzt mit setzeHeere gesetzt; Runde 6, Entscheidung 10)
 * @param {number} [budgetZellen]
 */
export function erstelleHeerkurven(karte, maskeLesen, budgetZellen = BUDGET_ZELLEN) {
  /** @type {Map<number, { pfad: ArrayLike<number>, kurve: import('./glaettung.js').Kurve | null, h: any }>} */
  const merk = new Map();
  /** IDs, deren Kurve noch fehlt (Reihenfolge der Liste) */
  let offen = [];
  let rest = budgetZellen;
  const p = { x: 0, z: 0 };

  /** Kurve für den Eintrag e (Heer h) rechnen, mit Erbe, wenn der neue Pfad die Verlängerung des alten ist. */
  function rechne(e, h) {
    const alt = e.alt;
    const k = alt ? erbeVersatz(alt, h.pfad) : -1;
    e.kurve = glaetteZellpfad(karte, maskeLesen(h.reich), h.pfad, h.halte, k >= 0 ? { alt, k } : null);
    e.alt = null;
    rest -= h.pfad.length;
  }

  function eintrag(id) { return merk.get(id) ?? null; }

  /** Gemerkte Kurve (sofort = notfalls jetzt rechnen) oder null. */
  function kurveVon(id, sofort) {
    const e = eintrag(id);
    if (!e) return null;
    if (!e.kurve && sofort) { rechne(e, e.h); offen = offen.filter((x) => x !== id); }
    return e.kurve;
  }

  return {
    /** Täglich und nach Befehlen: Kurven der Liste abgleichen (vor heere.setze). */
    setze(liste) {
      rest = budgetZellen;
      const da = new Set();
      offen = [];
      for (const h of liste) {
        if (!h.pfad || h.pfad.length < 2) continue;
        da.add(h.id);
        let e = merk.get(h.id);
        if (!e) { e = { pfad: h.pfad, kurve: null, alt: null, h }; merk.set(h.id, e); }
        else if (e.pfad !== h.pfad) { e.alt = e.kurve ?? e.alt; e.kurve = null; e.pfad = h.pfad; }
        e.h = h;
        if (e.kurve) continue;
        if (rest > 0) rechne(e, h); else offen.push(h.id);
      }
      for (const id of merk.keys()) if (!da.has(id)) merk.delete(id);
    },
    /**
     * Je Bild: fehlende Kurven im Budget nachrechnen (nur am Anfang oder nach vielen Befehlen gleichzeitig).
     * WARUM eigener Name statt vorBild: Hier entstehen Puffer — aber nur, solange `offen` nicht leer ist.
     * @returns {number} noch offene Kurven
     */
    nachholen() {
      if (offen.length === 0) return 0;
      rest = budgetZellen;
      while (offen.length > 0 && rest > 0) {
        const e = merk.get(offen.shift());
        if (e && !e.kurve) rechne(e, e.h);
      }
      return offen.length;
    },
    /** Gemerkte Kurve eines Heers (sofort = notfalls jetzt rechnen, z. B. für die gewählte Route) oder null. */
    kurve: (id, sofort = false) => kurveVon(id, sofort),
    /**
     * Tagesweg auf der Kurve: Punkt bei s0, alle Stützstellen dazwischen, Punkt bei s1 → puffer (x, z je Punkt).
     * @returns {number} Punkte (0 = keine Kurve → der Aufrufer nimmt den Zellweg der Sim)
     */
    tagesweg(h, puffer, anfang, max) {
      const e = h.pfad ? eintrag(h.id) : null;
      const k = e && e.pfad === h.pfad ? e.kurve : null;
      if (!k) return 0;
      let n = 0;
      punktBeiS(k, h.s0, p); puffer[anfang] = p.x; puffer[anfang + 1] = p.z; n++;
      let j = 0;
      while (j < k.n && k.s[j] <= h.s0) j++;
      for (; j < k.n && k.s[j] < h.s1 && n < max - 1; j++, n++) {
        puffer[anfang + 2 * n] = k.x[j]; puffer[anfang + 2 * n + 1] = k.z[j];
      }
      punktBeiS(k, h.s1, p); puffer[anfang + 2 * n] = p.x; puffer[anfang + 2 * n + 1] = p.z; n++;
      return n;
    },
    /** Kurvenlänge heute (s0 → s1) und morgen (s1 → s2) in km → ziel.tag, ziel.morgen; ohne Kurve −1. */
    laengen(h, ziel) {
      const e = h.pfad ? eintrag(h.id) : null;
      const k = e && e.pfad === h.pfad ? e.kurve : null;
      if (!k) { ziel.tag = -1; ziel.morgen = -1; return ziel; }
      const l1 = laengeBeiS(k, h.s1);
      ziel.tag = l1 - laengeBeiS(k, h.s0);
      ziel.morgen = laengeBeiS(k, h.s2) - l1;
      return ziel;
    },
    /**
     * Route eines Heers ab seinem Stand bei Tagesbeginn (s0) bis zum Ziel: Punkte, rot je Stück, offene Halte.
     * @returns {{ punkte: number[], rot: number[], halte: number[] } | null}
     */
    routenPunkte(id) {
      const e = eintrag(id);
      const k = e ? kurveVon(id, true) : null;
      if (!k) return null;
      return kurveAb(karte, k, e.h.s0, e.h.halte);
    },
    info: () => ({ gemerkt: merk.size, offen: offen.length }),
  };
}

/**
 * Punkte einer Kurve ab Fortschritt s0, Stück k rot, wenn sein Ende auf langsamem Gelände liegt (Zielzelle);
 * Halte mit Index > s0 als Weltpunkte. Für Route und Vorschau.
 * @param {import('../sim/karte/erzeugen.js').Karte} karte @param {import('./glaettung.js').Kurve} k
 * @param {number} s0 @param {ArrayLike<number>} halte
 * @returns {{ punkte: number[], rot: number[], halte: number[] }}
 */
export function kurveAb(karte, k, s0, halte) {
  const punkte = []; const rot = []; const marken = [];
  const p = { x: 0, z: 0 };
  punktBeiS(k, s0, p);
  punkte.push(p.x, p.z);
  let sVor = s0;
  for (let j = 0; j < k.n; j++) {
    if (k.s[j] <= s0) continue;
    punkte.push(k.x[j], k.z[j]);
    rot.push(langsamBeiS(karte, k, (sVor + k.s[j]) / 2) ? 1 : 0);
    sVor = k.s[j];
  }
  for (let q = 0; q < halte.length; q++) {
    if (halte[q] <= s0 || halte[q] >= k.pfad.length - 1) continue;
    punktBeiS(k, halte[q], p);
    marken.push(p.x, p.z);
  }
  return { punkte, rot, halte: marken };
}
