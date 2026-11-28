/**
 * wirtschaftslauf.mjs — Messwerkzeuge für tests/wirtschaft.mjs (keine eigenen Tests, steht NICHT in alle.mjs).
 *
 * ZWECK:   Langlauf mit der echten Simulation (neuerZustand → befehl → tick) und einem „gierigen Bauern“,
 *          der jeden Monat die Kasse gegen das Kassenbuch prüft.
 * LIEFERT: lauf(karte, optionen) → { z, verstoesse, ausbauMonat, fertig, ms } · klon(z) · summeBuch(teil) ·
 *          amortisation(g) · besterBau(...) · messGold(z, reich, betrag)
 * REGEL:   Ändert den Spielstand nur über befehl() und tick() — wie das Spiel selbst.
 * WARUM gieriger Bauer hier und nicht in src/sim/ki/: Er ist ein Messwerkzeug, keine KI. Er baut über befehl()
 *          das Gebäude mit der kürzesten Amortisation (≤ 120 Monate), sobald das Gold reicht, sonst spart er
 *          (Vorlage: Spielmechanik, wirtschaft-langlauf-sim.mjs).
 * WARUM der Bauer nur bei Änderungen rechnet: Gold und Bauplätze ändern sich nur an Monatsbuchungen und beim
 *          Bauende. An allen anderen Tagen käme er zum selben Ergebnis (sparen), nur 30-mal langsamer.
 */
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { gebaeudeDerRegion } from '../src/sim/abfragen.js';
import { buche } from '../src/sim/kasse.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';

/** Über so vielen Monaten Amortisation gilt ein Gebäude als „nicht lohnend“ (Protokoll Runde 2, Entscheidung 5). */
export const MAX_AMORT_MONATE = 120;

/** Tiefe Kopie über JSON — zugleich die JSON-Rundreise des Spielstands. */
export const klon = (z) => JSON.parse(JSON.stringify(z));

/**
 * MESSAUFBAU: gibt einem Reich Gold (betrag > 0) oder nimmt es (betrag < 0), damit ein Test genau die Lage
 * herstellt, die er prüfen will (z. B. „Gold = Preis − 1“).
 * WARUM über buche() und an einer Stelle: Die Kasse bleibt stimmig (gold = Σ Kassenbuch), und welche Buchungsart
 *        Messgold trägt, steht nur hier — Plus als „start“, Minus als „bau“ (die Arten verlangen ihr Vorzeichen).
 * @param {object} z Spielstand (wird verändert) @param {number} reich @param {number} betrag ganze Zahl
 */
export function messGold(z, reich, betrag) {
  buche(z, reich, betrag >= 0 ? 'start' : 'bau', betrag);
}

/** Summe aller Buchungsarten eines Buchteils (monat, vormonat oder gesamt). */
export const summeBuch = (teil) => Object.values(teil).reduce((a, b) => a + b, 0);

/** Amortisation laut Abfrage (nur für die Bau-Entscheidung des Bauern, NICHT für die Balance-Messung). */
export function amortisation(g) {
  const netto = g.ertrag - g.unterhalt;
  return netto > 0 ? g.kosten / netto : Infinity;
}

/** Bester freier Bau eines Reichs (kürzeste Amortisation ≤ 120), auch wenn das Gold noch fehlt; null = nichts. */
export function besterBau(z, karte, reich, eigene) {
  let best = null;
  for (const id of eigene) {
    if (z.holdings[id].bau) continue;
    for (const g of gebaeudeDerRegion(z, karte, id, reich)) {
      if (g.stand !== 'frei' || (g.grund && g.grund.code !== 'GOLD')) continue;
      const a = amortisation(g);
      if (a <= MAX_AMORT_MONATE && (!best || a < best.amort)) best = { id, g, amort: a };
    }
  }
  return best;
}

function baueGierig(z, karte, bauer, eigeneJeReich) {
  for (const reich of bauer) {
    for (;;) {
      const b = besterBau(z, karte, reich, eigeneJeReich[reich]);
      if (!b || b.g.grund) break; // bester Bau zu teuer → sparen
      const r = befehl(z, karte, { art: 'BAUEN', reich, region: b.id, gebaeude: b.g.schluessel });
      if (!r.ok) throw new Error(`Bauer: ${r.grund.code} ${r.grund.text}`);
    }
  }
}

/**
 * Ein Lauf über `jahre` Spieljahre. Prüft in JEDEM Monat je Reich: gold ganzzahlig und ≥ 0,
 * gold = Σ gesamt, Δgold seit der letzten Monatsbuchung = Σ vormonat.
 * @param {object} karte
 * @param {{ jahre: number, bauer: number[], rundreiseTag?: number, spieler?: number }} o
 */
export function lauf(karte, { jahre, bauer, rundreiseTag = -1, spieler = 0 }) {
  const t0 = performance.now();
  let z = neuerZustand(karte, spieler);
  const eigeneJeReich = z.reiche.map((_, r) => z.besitz.flatMap((b, id) => (b === r ? [id] : [])));
  const ausbauMonat = z.reiche.map(() => 0);
  const verstoesse = [];
  let fertig = 0;
  let goldVorher = z.reiche.map(() => 0); // vor der Startbuchung: das Startgold steht im ersten Monat
  let aenderung = true;
  const tage = jahre * 12 * TAGE_PRO_MONAT;
  for (let t = 1; t <= tage; t++) {
    if (aenderung) baueGierig(z, karte, bauer, eigeneJeReich);
    const imBau = z.holdings.map((h) => h.bau !== null);
    tick(z, karte);
    aenderung = z.tag % TAGE_PRO_MONAT === 0;
    z.holdings.forEach((h, id) => {
      if (imBau[id] && h.bau === null) { aenderung = true; fertig++; ausbauMonat[z.besitz[id]] = Math.ceil(z.tag / TAGE_PRO_MONAT); }
    });
    if (z.tag % TAGE_PRO_MONAT === 0) {
      z.reiche.forEach((k, r) => {
        const fehler = [];
        if (!Number.isInteger(k.gold) || k.gold < 0) fehler.push(`gold ${k.gold}`);
        if (k.gold !== summeBuch(k.buch.gesamt)) fehler.push(`gold ${k.gold} ≠ Σ gesamt ${summeBuch(k.buch.gesamt)}`);
        if (k.gold - goldVorher[r] !== summeBuch(k.buch.vormonat)) fehler.push(`Δgold ${k.gold - goldVorher[r]} ≠ Σ vormonat ${summeBuch(k.buch.vormonat)}`);
        if (fehler.length) verstoesse.push(`Tag ${z.tag} Reich ${r}: ${fehler.join(', ')}`);
      });
      goldVorher = z.reiche.map((k) => k.gold);
    }
    if (z.tag === rundreiseTag) z = klon(z);
  }
  // Ausgebaut = kein Bau läuft und kein lohnender freier Bauplatz mehr; sonst gilt der Ausbau als nicht fertig.
  z.reiche.forEach((_, r) => {
    const laeuft = eigeneJeReich[r].some((id) => z.holdings[id].bau);
    if (laeuft || besterBau(z, karte, r, eigeneJeReich[r])) ausbauMonat[r] = Infinity;
  });
  return { z, verstoesse, ausbauMonat, fertig, ms: performance.now() - t0 };
}
