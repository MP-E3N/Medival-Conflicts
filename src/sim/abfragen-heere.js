/**
 * abfragen-heere.js — Lese-Funktionen der Heere für HUD, Grafik und Tests (die EINE Stelle für Heer-Zahlen).
 *
 * ZWECK:    Wo steht welches Heer, was kostet es, wann kommt es an, welcher Weg wäre es — und wo steht es zwischen
 *           zwei Tagen (Gleiten). Alles nach demselben Marschgesetz wie der Tick (marsch.js: gehe).
 * LIEST:    zustand (heere, holdings, besitz, reiche, tag), karte, src/sim/wege.js, data/heere.js
 * SCHREIBT: nichts
 * LIEFERT:  holdingPunkt(k, id) → { x, z } · holdingAnZelle(k, zelle) → Region | −1 (aus heere.js)
 *           heereDesReichs(z, reich) → Heer-IDs · heereInRegion(z, region) → IDs der dort stationierten Heere
 *           heerInfo(z, k, id) → { id, reich, staerke, sold, lage, region, lager, zielZelle, zielHolding, wegpunkte,
 *             ankunftTag, tage, pfad, belagert, zielBelagerung, schutzBis, rueckzug } | null
 *           ausbildungDerRegion(z, k, id, reich = Spieler) → { kaserne, laufend, tage, optionen }
 *           marschVorschau(z, k, befehl) → { grund, tage, ankunftTag, pfad, belagern, belagerungTage, angreifen }
 *           heereAnsicht(z, k) → [{ id, reich, staerke, region, lager, zielZelle, weg: [x, z, …], pfad, s0, s1, s2,
 *             halte, feind, belagert }]
 *           heerPosition(z, k, id, tagesAnteil, ziel?) → { x, z, richtung } | null
 * REGEL:    Protokoll Runde 3, Entscheidungen 3–5; Runde 4, Entscheidung 6. Ein stehendes Heer (Garnison oder Lager)
 *           steht auf der Mitte seiner Zelle (heerZelle) — bei der Garnison ist das der holdingPunkt; ein Heer im
 *           Marsch zwischen den Zellmitten seines Pfads. `weg` geht vom Stand bei Tagesbeginn bis zum Stand nach dem
 *           nächsten Tick → Ende(weg an Tag t) = Anfang(weg an Tag t + 1); ebenso s1(Tag t) = s0(Tag t + 1) bitgenau
 *           (Fortschritt auf dem ganzen Pfad, Runde 5, Entscheidung 1). Es gibt kein Feld `ziel` mehr: Wer es
 *           liest, bekommt undefined und soll laut scheitern statt still falsch zu rechnen (Entscheidung 1).
 *           Runde 6, Entscheidung 10: `lage` behält seine 3 Werte; Belagerung und Rückzug stehen in eigenen Feldern.
 * WARUM nur bei Änderung abfragen: marschVorschau sucht einen Weg (alle Reiche Median 0,06–0,09 ms, Wüstenreiche bis
 *           ≈ 12 ms) — je Zelle merken und gedrosselt rufen, nie je Bild. heereAnsicht einmal je Tag und nach jedem
 *           Befehl.
 * DEBUG:    `heereAnsicht(spiel.zustand, spiel.karte)` · `heerInfo(spiel.zustand, spiel.karte, 0)`
 */
import { MARSCH, AUSBILDUNG, SCHAR_MANN } from '../../data/heere.js';
import { heerNachId, heerZelle, holdingAnZelle, soldHeer } from './heere.js';
import { gehe } from './marsch.js';
import { kriegZwischen, belagertVon, belagerungsZiel, belagerungsDauer } from './krieg.js';
import { restKosten, schrittKosten } from './wegkosten.js';
import { aufRueckzug } from './schlacht.js';
import { planeMarsch, ausbildungsKosten } from './befehle-heere.js';
import { befehlPruefen } from './befehle.js';
import { klemme } from '../kern/mathe.js';

export { holdingAnZelle };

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

/** @returns {number[]} IDs aller Heere eines Reichs (stationiert, im Lager und unterwegs), nach ID */
export function heereDesReichs(zustand, reich) {
  return zustand.heere.filter((h) => h.reich === reich).map((h) => h.id);
}

/** @returns {number[]} IDs der in dieser Holding stationierten Heere (Garnisonen; höchstens eins je Reich) */
export function heereInRegion(zustand, region) {
  return zustand.heere.filter((h) => h.region === region).map((h) => h.id);
}

/**
 * Tage bis zur Ankunft vom Stand (schritt, punkte) aus; mindestens 1 (angekommen wird im nächsten Tick).
 * WARUM geschlossen statt Tag für Tag mit gehe: gehe legt je Tick genau tempoMeter drauf, und der Rest eines Schritts
 * läuft in den nächsten weiter (nichts wird je Tag gerundet) → nach k Ticks sind k × tempoMeter gegangen, die Ankunft
 * fällt in den Tick ⌈Rest / tempoMeter⌉ (Abnahme Runde 3: 26 von 26 gleich). Das gilt über Wegpunkte hinweg nur,
 * weil sie kein Halt sind (Runde 4, Entscheidung 3). Mindestens 1: Ein Pfad aus nur einer Zelle (Halt an der
 * aktuellen Zelle) hat Rest ≤ 0, angekommen wird trotzdem erst im nächsten Tick.
 */
function tageBisAnkunft(karte, pfad, schritt, punkte) {
  return Math.max(1, Math.ceil(restKosten(karte, pfad, schritt, punkte) / MARSCH.tempoMeter));
}

/** @returns {'stationiert'|'lager'|'marsch'} */
function lageVon(heer) {
  if (heer.marsch) return 'marsch';
  return heer.lager >= 0 ? 'lager' : 'stationiert';
}

// ── Ein Heer ─────

/**
 * @returns {{ id: number, reich: number, staerke: number, sold: number, lage: 'stationiert'|'lager'|'marsch',
 *   region: number, lager: number, zielZelle: number, zielHolding: number, wegpunkte: number[],
 *   ankunftTag: number|null, tage: number, pfad: number[] } | null}
 *   region = Garnison oder −1 · lager = Zelle des Feldlagers oder −1 · zielZelle = letzte Zelle des Marschs (−1 =
 *   steht) · zielHolding = Region am Ziel (Hauptort-Zelle) oder −1 (Feld/steht) · wegpunkte = Zellen der noch offenen
 *   Zwischenhalte (ohne Ziel) · tage/ankunftTag bis zum Endziel · pfad = restliche Zellen ab der aktuellen (steht: leer)
 *   · belagert = Region der Burg, die es gerade belagert, sonst −1 · zielBelagerung = Region, vor deren Burg der Marsch
 *   endet (Belagerungszelle), sonst −1 · schutzBis = bis zu diesem Tag kämpft es nicht (Rückzug), sonst −1
 *   · rueckzug = auf dem Rückzug (aufRueckzug in schlacht.js: im Marsch und schutzBis ≥ Tag; Runde 7, Entscheidung 4)
 */
export function heerInfo(zustand, karte, id) {
  const heer = heerNachId(zustand, id);
  if (!heer) return null;
  const m = heer.marsch;
  const tage = m ? tageBisAnkunft(karte, m.pfad, m.schritt, m.punkte) : 0;
  const zielZelle = m ? m.pfad[m.pfad.length - 1] : -1;
  return {
    id: heer.id, reich: heer.reich, staerke: heer.staerke, sold: soldHeer(heer.staerke), lage: lageVon(heer),
    region: heer.region, lager: heer.lager, zielZelle, zielHolding: m ? holdingAnZelle(karte, zielZelle) : -1,
    wegpunkte: m ? m.wegpunkte.filter((i) => i > m.schritt).map((i) => m.pfad[i]) : [],
    ankunftTag: m ? zustand.tag + tage : null, tage, pfad: m ? m.pfad.slice(m.schritt) : [],
    belagert: belagertVon(zustand, karte, heer), zielBelagerung: m ? belagerungsZiel(karte, zielZelle) : -1,
    schutzBis: heer.schutzBis, rueckzug: aufRueckzug(heer, zustand.tag),
  };
}

/**
 * Was der Marschbefehl `befehl` ergäbe (Hinweis am Mauszeiger) — derselbe Befehl wie beim Rechtsklick.
 * @param {{ art: 'MARSCHIEREN', reich: number, heer: number, zelle: number, anhaengen?: boolean, anzahl?: number }} befehl
 * @returns {{ grund: import('./grund.js').Grund|null, tage: number, ankunftTag: number|null, pfad: number[]|null,
 *   belagern: number, belagerungTage: number, angreifen: number }}
 *   tage/ankunftTag gesamt bis zum neuen Ende (bei belagern: bis zur Belagerungszelle) · pfad = nur die neue Etappe
 *   (Zellen) · belagern = Region der Feindburg, die das Heer dort belagern wird, sonst −1 · belagerungTage = Dauer
 *   der Belagerung, begänne sie jetzt (0 ohne belagern) · angreifen = ID eines feindlichen Feldheers auf der
 *   Zielzelle (Gegner im Krieg, kleinste ID), sonst −1
 */
export function marschVorschau(zustand, karte, befehl) {
  if (!befehl || befehl.art !== 'MARSCHIEREN') throw new Error('marschVorschau: braucht einen MARSCHIEREN-Befehl');
  const plan = planeMarsch(zustand, karte, befehl);
  const angreifen = feindAufZelle(zustand, karte, befehl.reich, befehl.zelle);
  if (plan.grund || !plan.marsch) {
    return { grund: plan.grund, tage: 0, ankunftTag: null, pfad: null, belagern: -1, belagerungTage: 0, angreifen };
  }
  const m = plan.marsch;
  const tage = tageBisAnkunft(karte, m.pfad, m.schritt, m.punkte);
  const belagerungTage = plan.belagern >= 0 ? belagerungsDauer(zustand, plan.belagern) : 0;
  return { grund: null, tage, ankunftTag: zustand.tag + tage, pfad: m.pfad.slice(plan.etappe), belagern: plan.belagern,
    belagerungTage, angreifen };
}

/** Feindliches Feldheer (Lager oder Marsch, Gegner im Krieg) auf dieser Zelle, kleinste ID. @returns {number} ID | −1 */
function feindAufZelle(zustand, karte, reich, zelle) {
  const feind = zustand.heere.find((h) => h.region < 0 && kriegZwischen(zustand, reich, h.reich) && heerZelle(karte, h) === zelle);
  return feind ? feind.id : -1;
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
 * Fortschritt auf dem Pfad beim Stand (schritt, punkte): schritt + Anteil des angebrochenen Schritts; am Pfadende
 * genau pfad.length − 1 (Reststrecke nach der Ankunft zählt nicht).
 * @returns {number} 0 … pfad.length − 1
 */
function fortschritt(karte, pfad, schritt, punkte) {
  if (schritt >= pfad.length - 1) return pfad.length - 1;
  return schritt + punkte / schrittKosten(karte, pfad[schritt], pfad[schritt + 1]);
}

/**
 * Tagesstrecke jedes Heers für die Grafik: Anfang = Stand jetzt, Ende = Stand nach dem nächsten Tick, dazwischen
 * die Zellmitten, durch die es kommt. Steht es (Garnison oder Lager): nur die Mitte seiner Zelle ([x, z]).
 * Dazu für die geglättete Route (Runde 5, Entscheidung 1): `pfad` = Verweis auf marsch.pfad (KEINE Kopie, nur lesen;
 * null ohne Marsch), `s0`/`s1`/`s2` = Fortschritt jetzt, nach dem nächsten und nach dem übernächsten Tick (ohne
 * Marsch 0), `halte` = Kopie von marsch.wegpunkte (Indizes in pfad; ohne Marsch []).
 * WARUM s2: Die Figur gleitet über die Tagesgrenze hinweg monoton glatt, wenn sie das Ziel des Folgetags kennt.
 * WARUM bitgenau: s1 und s2 entstehen mit gehe aus denselben Ganzzahlen wie der Tick → s1(t) = s0(t + 1).
 * @returns {{ id: number, reich: number, staerke: number, region: number, lager: number, zielZelle: number,
 *   weg: number[], pfad: number[]|null, s0: number, s1: number, s2: number, halte: number[], feind: boolean,
 *   belagert: number }[]}  feind = Reich führt Krieg mit dem Spieler · belagert = Region der belagerten Burg | −1
 */
export function heereAnsicht(zustand, karte) {
  const stand = { schritt: 0, punkte: 0 };
  const punkt = { x: 0, z: 0, richtung: 0 };
  return zustand.heere.map((heer) => {
    const m = heer.marsch;
    const eintrag = { id: heer.id, reich: heer.reich, staerke: heer.staerke, region: heer.region, lager: heer.lager,
      zielZelle: m ? m.pfad[m.pfad.length - 1] : -1, weg: [], pfad: m ? m.pfad : null, s0: 0, s1: 0, s2: 0,
      halte: m ? [...m.wegpunkte] : [], feind: kriegZwischen(zustand, zustand.spieler, heer.reich),
      belagert: belagertVon(zustand, karte, heer) };
    if (!m) {
      const p = karte.zelleZuWelt(heerZelle(karte, heer));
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
    eintrag.s0 = fortschritt(karte, m.pfad, m.schritt, m.punkte);
    eintrag.s1 = fortschritt(karte, m.pfad, stand.schritt, stand.punkte);
    gehe(karte, m.pfad, stand.schritt, stand.punkte + MARSCH.tempoMeter, stand);
    eintrag.s2 = fortschritt(karte, m.pfad, stand.schritt, stand.punkte);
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
    const p = karte.zelleZuWelt(heerZelle(karte, heer));
    ziel.x = p.x;
    ziel.z = p.z;
    return ziel;
  }
  const stand = gehe(karte, m.pfad, m.schritt, m.punkte + tagesAnteil * MARSCH.tempoMeter, { schritt: 0, punkte: 0 });
  return punktAufPfad(karte, m.pfad, stand.schritt, stand.punkte, ziel);
}
