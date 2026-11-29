/**
 * schlacht.js — Begegnung feindlicher Feldheere, Schlacht (berechnet, nicht gezeigt) und Rückzug des Verlierers.
 *
 * ZWECK:    tick.js merkt sich vor dem Marsch, wo jedes Heer stand (tagesStart), und ruft nach dem Marsch schlachten().
 *           belagerung.js nutzt kaempfe() und zieheZurueck() für den Sturm.
 * LIEST:    zustand.heere, zustand.kriege, zustand.holdings[].belagerung, karte, data/krieg.js (SCHLACHT)
 * SCHREIBT: zustand.heere (Stärke, Ort, schutzBis, aufgelöste Heere), zustand.zufall (über kern/zufall.js),
 *           Meldungen über melde()
 * LIEFERT:  tagesStart(zustand, karte) → Map Heer-ID → Zelle · schlachten(zustand, karte, start)
 *           kaempfe(zufall, staerkeA, bonusA, staerkeB, bonusB) → { aSiegt, verlustSieger, verlustVerlierer }
 *           zieheZurueck(zustand, karte, heer) → boolean (false = kein Ziel, Heer aufgelöst)
 *           aufRueckzug(heer, tag) → boolean — die EINE Rückzugsregel (heerInfo.rueckzug)
 * REGEL:    Protokoll Runde 6, Entscheidungen 2, 3 und 8. Es kämpfen nur Feldheere (Lager oder Marsch) an Land, deren
 *           Reiche Krieg führen und nicht auf dem Rückzug sind (aufRueckzug). Sie treffen sich, wenn ihre kürzeste
 *           Annäherung zwischen Tagesanfang und Tagesende ≤ SCHLACHT.trefferRadiusMeter ist. Paare in ID-Reihenfolge,
 *           je Heer höchstens eine Schlacht am Tag, je Schlacht genau zwei Zufallszüge (A, dann B).
 *           Verteidiger = wer im Lager steht, während der andere marschiert: +verteidigerProzent und der Geländebonus
 *           seiner Zelle. Gleichstand der effektiven Stärke → B siegt (B = Verteidiger, sonst die größere ID).
 * WARUM ganzzahlig in Hektometern: Die Annäherung braucht Quadrate von Kreuzprodukten; mit Vorfilter bleiben sie weit
 *           unter 2⁵³ → exakt, in jedem Browser gleich. Gleitkomma-Wurzeln bräuchte man nur für die Anzeige.
 * DEBUG:    `spiel.zustand.meldungen.filter((m) => m.art === 'SCHLACHT')`
 */
import { SCHLACHT } from '../../data/krieg.js';
import { SCHAR_MANN, MARSCH } from '../../data/heere.js';
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { zufallGanz } from '../kern/zufall.js';
import { kriegZwischen, begehbareRegionen } from './krieg.js';
import { sucheWeg } from './wege.js';
import { erreichbar } from './erreichbar.js';
import { heerZelle, entferne, setzeOrt, stationiere } from './heere.js';
import { naechsteHolding } from './heimkehr.js';
import { melde } from './meldungen.js';

/** Prozentangaben beziehen sich auf 100, Verhältnisse rechnen in Promille (ganzzahlig). */
const PROZENT = 100;
const PROMILLE = 1000;
/** Geometrie: Koordinaten in Hektometern (100 m), damit alle Produkte exakte ganze Zahlen bleiben. */
const METER_JE_HM = 100;
const HM_JE_KM = 10;
/** Vorfilter: weiter auseinander als Radius + zwei Tagesmärsche + zwei Zellen → treffen sich sicher nicht. */
const VORFILTER_ZELLEN = 2;

// ── Schlacht ─────

/**
 * Rechnet eine Schlacht aus (zwei Zufallszüge: erst A, dann B). Ändert nur den Zufallszustand.
 * @param {{ stand: number }} zufall wird verändert
 * @param {number} staerkeA @param {number} bonusA  Mann, Bonus in Prozent (0 = keiner)
 * @param {number} staerkeB @param {number} bonusB
 * @returns {{ aSiegt: boolean, verlustSieger: number, verlustVerlierer: number }} Verluste in Mann (Vielfache einer Schar)
 */
export function kaempfe(zufall, staerkeA, bonusA, staerkeB, bonusB) {
  const ea = staerkeA * (PROZENT + bonusA) * zufallGanz(zufall, SCHLACHT.zufallMin, SCHLACHT.zufallMax);
  const eb = staerkeB * (PROZENT + bonusB) * zufallGanz(zufall, SCHLACHT.zufallMin, SCHLACHT.zufallMax);
  const aSiegt = ea > eb;
  const [ew, el, sw, sl] = aSiegt ? [ea, eb, staerkeA, staerkeB] : [eb, ea, staerkeB, staerkeA];
  const verhaeltnis = Math.floor((ew * PROMILLE) / el); // ≥ 1000
  const prozent = Math.min(PROZENT, SCHLACHT.verlustGrundProzent
    + Math.floor((SCHLACHT.verlustJeVerhaeltnisProzent * (verhaeltnis - PROMILLE)) / PROMILLE));
  const verlierer = Math.min(sl, Math.max(SCHAR_MANN, Math.round((sl * prozent) / PROZENT / SCHAR_MANN) * SCHAR_MANN));
  const sieger = Math.round((verlierer * SCHLACHT.siegerAnteilProzent * PROMILLE) / verhaeltnis / PROZENT / SCHAR_MANN) * SCHAR_MANN;
  return { aSiegt, verlustSieger: Math.max(0, Math.min(sw - SCHAR_MANN, sieger)), verlustVerlierer: verlierer };
}

/**
 * Rückzug zur nächsten eigenen, nicht belagerten Holding derselben Komponente (Luftlinie, dann EINE Suche). Bis
 * schutzBis kämpft das Heer nicht. Ohne Ziel oder Weg löst es sich auf.
 * @returns {boolean} true = zieht sich zurück (oder steht schon in der Holding), false = aufgelöst
 */
export function zieheZurueck(zustand, karte, heer) {
  const zelle = heerZelle(karte, heer);
  const maske = begehbareRegionen(zustand, heer.reich);
  const ziel = naechsteHolding(zustand, karte, heer.reich, zelle,
    (r) => !zustand.holdings[r].belagerung && erreichbar(karte, maske, zelle, karte.regionen[r].zelle));
  const pfad = ziel >= 0 ? sucheWeg(zustand, karte, heer.reich, zelle, karte.regionen[ziel].zelle, maske) : null;
  if (!pfad) {
    entferne(zustand, heer);
    return false;
  }
  if (pfad.length === 1) {
    stationiere(zustand, heer, ziel);
    return true;
  }
  setzeOrt(heer, -1, -1, { pfad, schritt: 0, punkte: 0, wegpunkte: [] });
  heer.schutzBis = zustand.tag + SCHLACHT.schutzTage;
  return true;
}

/**
 * Ist das Heer auf dem Rückzug? Im Marsch und noch geschützt (schutzBis ≥ tag) — die EINE Regel für heerInfo.rueckzug
 * (Runde 7, Entscheidung 4) und die Begegnung (schlachten). Ein umgelenkter Rückzug behält seinen Schutz, solange er
 * marschiert; kommt er im Feldlager an, kämpft er wieder.
 * @param {import('./heere.js').Heer} heer @param {number} tag @returns {boolean}
 */
export function aufRueckzug(heer, tag) {
  return heer.marsch !== null && heer.schutzBis >= tag;
}

// ── Begegnung ─────

/** @returns {Map<number, number>} Heer-ID → Zelle bei Tagesbeginn (vor bewegeHeere; nicht im Spielstand) */
export function tagesStart(zustand, karte) {
  const start = new Map();
  for (const heer of zustand.heere) start.set(heer.id, heerZelle(karte, heer));
  return start;
}

/** Zelle → [x, z] in Hektometern (Zellmitte; ganzzahlig). */
function hm(karte, zelle) {
  const x = zelle % karte.breite;
  const y = (zelle - x) / karte.breite;
  return [x * Math.round(karte.zellBreite * HM_JE_KM), y * Math.round(karte.zellTiefe * HM_JE_KM)];
}

/**
 * Kürzeste Annäherung zweier Strecken, die beide gleichmäßig in einem Tag zurückgelegt werden, ≤ Radius?
 * p = Abstand bei Tagesbeginn, v = Änderung des Abstands über den Tag; geprüft ohne Division und ohne Wurzel.
 * @returns {boolean}
 */
function begegnen(a0, a1, b0, b1, radius) {
  const px = a0[0] - b0[0];
  const pz = a0[1] - b0[1];
  const vx = a1[0] - a0[0] - (b1[0] - b0[0]);
  const vz = a1[1] - a0[1] - (b1[1] - b0[1]);
  const r2 = radius * radius;
  const pv = px * vx + pz * vz;
  const vv = vx * vx + vz * vz;
  if (pv >= 0 || vv === 0) return px * px + pz * pz <= r2;           // kommen sich nicht näher → Tagesbeginn
  if (pv + vv <= 0) return (px + vx) ** 2 + (pz + vz) ** 2 <= r2;    // am nächsten erst am Tagesende
  const kreuz = px * vz - pz * vx;                                    // dazwischen: Abstand² = kreuz² / vv
  return kreuz * kreuz <= r2 * vv;
}

/** Bonus des Verteidigers in Prozent auf seiner Zelle (Lager gegen Marsch), sonst 0. */
function verteidigerBonus(karte, heer) {
  const gelaende = GELAENDE_ARTEN[karte.gelaende[heer.lager]].schluessel;
  return SCHLACHT.verteidigerProzent + (SCHLACHT.gelaendeProzent[gelaende] ?? 0);
}

/** Eine Schlacht zwischen a und b (a < b nach ID) ausführen, Verluste buchen, Verlierer zurückziehen, melden. */
function schlacht(zustand, karte, a, b) {
  // Verteidiger steht im Lager, der andere marschiert → er ist B (bekommt Bonus und Gleichstand)
  const [x, y] = !a.marsch && b.marsch ? [b, a] : [a, b];
  const bonus = !y.marsch && x.marsch ? verteidigerBonus(karte, y) : 0;
  const zelle = heerZelle(karte, y);
  const e = kaempfe(zustand.zufall, x.staerke, 0, y.staerke, bonus);
  const [sieger, verlierer] = e.aSiegt ? [x, y] : [y, x];
  sieger.staerke -= e.verlustSieger;
  verlierer.staerke -= e.verlustVerlierer;
  const verliererId = verlierer.id;
  let aufgeloest = true;
  if (verlierer.staerke < SCHLACHT.aufloesenUnterMann) entferne(zustand, verlierer);
  else aufgeloest = !zieheZurueck(zustand, karte, verlierer);
  melde(zustand, 'SCHLACHT', { zelle, sieger: sieger.reich, verlierer: verlierer.reich, siegerHeer: sieger.id,
    verliererHeer: verliererId, siegerVerlust: e.verlustSieger, verliererVerlust: e.verlustVerlierer, aufgeloest });
}

/**
 * Alle Begegnungen des Tages ausfechten (nach bewegeHeere).
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {Map<number, number>} start aus tagesStart (vor dem Marsch)
 */
export function schlachten(zustand, karte, start) {
  const radius = SCHLACHT.trefferRadiusMeter / METER_JE_HM;
  const zelleHm = Math.round(Math.max(karte.zellBreite, karte.zellTiefe) * HM_JE_KM);
  const vorfilter = radius + (2 * MARSCH.tempoMeter) / METER_JE_HM + VORFILTER_ZELLEN * zelleHm;
  const feld = [];
  for (const heer of zustand.heere) {
    const ende = heerZelle(karte, heer);
    // WARUM aufRueckzug statt schutzBis allein: EINE Rückzugsregel für Kampf und Anzeige — ein umgelenkter Rückzug, der
    // im Feldlager ankommt, ist nicht mehr auf dem Rückzug und kämpft wieder (Abnahme Runde 7).
    if (heer.region >= 0 || aufRueckzug(heer, zustand.tag) || !karte.land[ende]) continue;
    feld.push({ heer, a0: hm(karte, start.get(heer.id) ?? ende), a1: hm(karte, ende) });
  }
  const gekaempft = new Set();
  for (let i = 0; i < feld.length; i++) {
    for (let j = i + 1; j < feld.length && !gekaempft.has(feld[i].heer.id); j++) {
      const p = feld[i];
      const q = feld[j];
      if (gekaempft.has(q.heer.id) || !kriegZwischen(zustand, p.heer.reich, q.heer.reich)) continue;
      if (Math.abs(p.a1[0] - q.a1[0]) > vorfilter || Math.abs(p.a1[1] - q.a1[1]) > vorfilter) continue;
      if (!begegnen(p.a0, p.a1, q.a0, q.a1, radius)) continue;
      gekaempft.add(p.heer.id);
      gekaempft.add(q.heer.id);
      schlacht(zustand, karte, p.heer, q.heer);
    }
  }
}
