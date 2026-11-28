/**
 * abfragen-heere.js — Lese-Funktionen der Heere für HUD, Grafik und Tests (die EINE Stelle für Heer-Zahlen).
 *
 * ZWECK:    Wo steht welches Heer, was kostet es, wann kommt es an, welcher Weg wäre es — und wo steht es zwischen
 *           zwei Tagen (Gleiten). Alles nach demselben Marschgesetz wie der Tick (heere.js: gehe).
 * LIEST:    zustand (heere, holdings, besitz, reiche, tag), karte, src/sim/wege.js, data/heere.js
 * SCHREIBT: nichts
 * LIEFERT:  holdingPunkt(k, id) → { x, z }
 *           heereDesReichs(z, reich) → Heer-IDs · heereInRegion(z, region) → IDs der dort stationierten Heere
 *           heerInfo(z, k, id) → { id, reich, staerke, sold, region, ziel, ankunftTag, tage, pfad } | null
 *           ausbildungDerRegion(z, k, id, reich = Spieler) → { kaserne, laufend, tage, optionen }
 *           marschVorschau(z, k, heer, ziel) → { grund, tage, ankunftTag, pfad }
 *           heereAnsicht(z, k) → [{ id, reich, staerke, region, ziel, weg: [x, z, …] }]
 *           heerPosition(z, k, id, tagesAnteil, ziel?) → { x, z, richtung } | null
 * REGEL:    Protokoll Runde 3, Entscheidungen 3–5. Ein stationiertes Heer und seine Burg stehen am holdingPunkt;
 *           ein Heer im Marsch zwischen den Zellmitten seines Pfads. `weg` geht vom Stand bei Tagesbeginn bis zum
 *           Stand nach dem nächsten Tick → Ende(weg an Tag t) = Anfang(weg an Tag t + 1).
 * WARUM nur bei Änderung abfragen: marschVorschau sucht einen Weg (≤ 5 ms im eigenen Reich) — je Zielregion merken,
 *           nie je Bild. heereAnsicht einmal je Tag und nach jedem Befehl.
 * DEBUG:    `heereAnsicht(spiel.zustand, spiel.karte)` · `heerInfo(spiel.zustand, spiel.karte, 0)`
 */
import { MARSCH, AUSBILDUNG, SCHAR_MANN } from '../../data/heere.js';
import { heerNachId, soldHeer, gehe } from './heere.js';
import { restKosten, schrittKosten } from './wege.js';
import { planeMarsch, ausbildungsKosten } from './befehle-heere.js';
import { befehlPruefen } from './befehle.js';
import { klemme } from '../kern/mathe.js';

/** Schlüssel der Kaserne in data/gebaeude.js. */
const KASERNE = 'kaserne';

// ── Orte ─────

/**
 * Wo Burg und stationiertes Heer einer Holding stehen: Mitte der Hauptort-Zelle.
 * WARUM Zellmitte statt rohem lon/lat: Der Marschpfad endet auf dieser Zellmitte → kein Sprung bei der Ankunft;
 * Küstenstädte (Venedig, Konstantinopel) lägen roh im Wasser. Abweichung zum rohen Ort ≤ halbe Zelle (≤ 7 km).
 * @param {import('./karte/erzeugen.js').Karte} karte @param {number} id Regions-ID
 * @returns {{ x: number, z: number }}
 */
export function holdingPunkt(karte, id) {
  return karte.zelleZuWelt(karte.regionen[id].zelle);
}

/** @returns {number[]} IDs aller Heere eines Reichs (stationiert und unterwegs), nach ID */
export function heereDesReichs(zustand, reich) {
  return zustand.heere.filter((h) => h.reich === reich).map((h) => h.id);
}

/** @returns {number[]} IDs der in dieser Holding stationierten Heere (in M2 höchstens eins je Reich) */
export function heereInRegion(zustand, region) {
  return zustand.heere.filter((h) => h.region === region).map((h) => h.id);
}

/** Tage bis zur Ankunft vom Stand (schritt, punkte) aus; mindestens 1 (angekommen wird im nächsten Tick). */
function tageBisAnkunft(karte, pfad, schritt, punkte) {
  return Math.max(1, Math.ceil(restKosten(karte, pfad, schritt, punkte) / MARSCH.tempoMeter));
}

// ── Ein Heer ─────

/**
 * @returns {{ id: number, reich: number, staerke: number, sold: number, region: number, ziel: number,
 *   ankunftTag: number|null, tage: number, pfad: number[] } | null}
 *   region −1 = unterwegs; ziel −1 = stationiert; pfad = restliche Zellen ab der aktuellen (stationiert: leer)
 */
export function heerInfo(zustand, karte, id) {
  const heer = heerNachId(zustand, id);
  if (!heer) return null;
  const m = heer.marsch;
  const tage = m ? tageBisAnkunft(karte, m.pfad, m.schritt, m.punkte) : 0;
  return {
    id: heer.id, reich: heer.reich, staerke: heer.staerke, sold: soldHeer(heer.staerke), region: heer.region,
    ziel: m ? m.ziel : -1, ankunftTag: m ? zustand.tag + tage : null, tage, pfad: m ? m.pfad.slice(m.schritt) : [],
  };
}

/**
 * Was ein Marsch dieses Heers zur Holding `ziel` ergäbe (Hinweis am Mauszeiger). Prüft aus Sicht des Besitzers.
 * @returns {{ grund: import('./grund.js').Grund|null, tage: number, ankunftTag: number|null, pfad: number[]|null }}
 */
export function marschVorschau(zustand, karte, heer, ziel) {
  const h = heerNachId(zustand, heer);
  // Ohne Heer irgendein gültiges Reich, damit der Grund HEER lautet und nicht REICH.
  const plan = planeMarsch(zustand, karte, { art: 'MARSCHIEREN', reich: h ? h.reich : 0, heer, ziel });
  if (plan.grund || !plan.pfad) return { grund: plan.grund, tage: 0, ankunftTag: null, pfad: null };
  const tage = tageBisAnkunft(karte, plan.pfad, 0, 0);
  return { grund: null, tage, ankunftTag: zustand.tag + tage, pfad: plan.pfad };
}

/**
 * Ausbilden in einer Holding aus Sicht von `reich` (Regionsfenster, Muster wie gebaeudeDerRegion).
 * @param {number} [reich] wer ausbilden würde; Standard: der Spieler
 * @returns {{ kaserne: boolean, laufend: null | { anzahl: number, fortschritt: number, fertigTag: number },
 *   tage: number, optionen: { anzahl: number, kosten: number, sold: number, grund: import('./grund.js').Grund|null }[] }}
 */
export function ausbildungDerRegion(zustand, karte, id, reich = zustand.spieler) {
  const holding = zustand.holdings[id];
  const a = holding.ausbildung;
  const optionen = [];
  for (let anzahl = SCHAR_MANN; anzahl <= AUSBILDUNG.hoechstMann; anzahl += SCHAR_MANN) {
    optionen.push({ anzahl, kosten: ausbildungsKosten(anzahl), sold: soldHeer(anzahl),
      grund: befehlPruefen(zustand, karte, { art: 'AUSBILDEN', reich, region: id, anzahl }) });
  }
  const fortschritt = a ? klemme((zustand.tag - a.startTag) / Math.max(1, a.fertigTag - a.startTag), 0, 1) : 0;
  return {
    kaserne: holding.gebaeude.includes(KASERNE),
    laufend: a ? { anzahl: a.anzahl, fortschritt, fertigTag: a.fertigTag } : null,
    tage: AUSBILDUNG.tage, optionen,
  };
}

// ── Gleiten ─────

/**
 * Weltpunkt auf dem Pfad beim Stand (schritt, punkte): zwischen den Zellmitten von pfad[schritt] und pfad[schritt + 1].
 * @param {{ x: number, z: number, richtung?: number }} ziel bekommt x, z (und richtung, 0 = Norden, im Uhrzeigersinn)
 */
function punktAufPfad(karte, pfad, schritt, punkte, ziel) {
  const a = karte.zelleZuWelt(pfad[schritt]);
  if (schritt >= pfad.length - 1) {
    ziel.x = a.x;
    ziel.z = a.z;
    return ziel;
  }
  const b = karte.zelleZuWelt(pfad[schritt + 1]);
  const anteil = punkte / schrittKosten(karte, pfad[schritt], pfad[schritt + 1]);
  ziel.x = a.x + (b.x - a.x) * anteil;
  ziel.z = a.z + (b.z - a.z) * anteil;
  ziel.richtung = Math.atan2(b.x - a.x, a.z - b.z);
  return ziel;
}

/**
 * Tagesstrecke jedes Heers für die Grafik: Anfang = Stand jetzt, Ende = Stand nach dem nächsten Tick, dazwischen
 * die Zellmitten, durch die es kommt. Stationiert: nur der holdingPunkt ([x, z]).
 * @returns {{ id: number, reich: number, staerke: number, region: number, ziel: number, weg: number[] }[]}
 */
export function heereAnsicht(zustand, karte) {
  const stand = { schritt: 0, punkte: 0 };
  const punkt = { x: 0, z: 0, richtung: 0 };
  return zustand.heere.map((heer) => {
    const m = heer.marsch;
    const eintrag = { id: heer.id, reich: heer.reich, staerke: heer.staerke, region: heer.region, ziel: m ? m.ziel : -1, weg: [] };
    if (!m) {
      const p = holdingPunkt(karte, heer.region);
      eintrag.weg.push(p.x, p.z);
      return eintrag;
    }
    punktAufPfad(karte, m.pfad, m.schritt, m.punkte, punkt);
    eintrag.weg.push(punkt.x, punkt.z);
    gehe(karte, m.pfad, m.schritt, m.punkte + MARSCH.tempoMeter, stand);
    for (let s = m.schritt + 1; s <= stand.schritt; s++) {
      const c = karte.zelleZuWelt(m.pfad[s]);
      eintrag.weg.push(c.x, c.z);
    }
    if (stand.schritt < m.pfad.length - 1 && stand.punkte > 0) {
      punktAufPfad(karte, m.pfad, stand.schritt, stand.punkte, punkt);
      eintrag.weg.push(punkt.x, punkt.z);
    }
    return eintrag;
  });
}

/**
 * Position eines Heers zwischen zwei Tagen nach dem Marschgesetz (für Tests; die Grafik nimmt heereAnsicht).
 * tagesAnteil 1 ergibt genau die Position am nächsten Tag bei 0.
 * @param {number} tagesAnteil 0..1 (Anteil des laufenden Tags)
 * @param {{ x: number, z: number, richtung: number }} [ziel] wird beschrieben (keine neuen Objekte)
 * @returns {{ x: number, z: number, richtung: number } | null}
 */
export function heerPosition(zustand, karte, id, tagesAnteil, ziel = { x: 0, z: 0, richtung: 0 }) {
  const heer = heerNachId(zustand, id);
  if (!heer) return null;
  const m = heer.marsch;
  if (!m) {
    const p = holdingPunkt(karte, heer.region);
    ziel.x = p.x;
    ziel.z = p.z;
    return ziel;
  }
  const stand = gehe(karte, m.pfad, m.schritt, m.punkte + tagesAnteil * MARSCH.tempoMeter, { schritt: 0, punkte: 0 });
  return punktAufPfad(karte, m.pfad, stand.schritt, stand.punkte, ziel);
}
