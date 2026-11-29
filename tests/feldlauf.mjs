/**
 * feldlauf.mjs — kurzer Lauf mit Feldlagern und Wegpunkten (M2b) für tests/heere-feld.mjs (keine eigenen Tests, steht
 *                NICHT in alle.mjs).
 *
 * ZWECK:   Ein festes Marschprogramm über befehl() und tick(), das vor und nach jedem Tick misst: genau ein Ort je
 *          Heer, Lager nie auf Meer, fremdem Land oder einem Hauptort, höchstens ein Lager bzw. eine Garnison je Reich
 *          und Ort, Wegpunkte aufsteigend und vor dem Ziel; Vorschau = Befehl = Tick (ankunftTag); Tagesweg ohne
 *          Sprung (bitgenau, auch über Zwischenhalte) und kein Sprung beim Anhängen.
 * LIEFERT: feldLauf(karte, { tage, rundlaufTag?, messen? }) → { z, m, ms }
 * REGEL:   Ändert den Spielstand nur über befehl() und tick(). Programm mit eigenem Zufall des Tests (LCG, fester
 *          Startwert — nicht der Zufall der Sim). Es spielen die ersten TEILNEHMER Reiche mit ≥ MIN_ZELLEN Landzellen.
 *          Jedes hat wenige Plätze: die Hauptstadt-Burg und PLATZ_ABSTAENDE Feldzellen nahe der Hauptstadt (→ Ankünfte
 *          treffen sich, Zusammenlegen im Lager). Ein stehendes Heer bekommt alle STEH_TAKT Tage (je Heer versetzt)
 *          einen anderen Platz, im Lager ab 400 Mann zur Hälfte geteilt; danach 0–2 angehängte Halte, jedes vierte Mal
 *          so viele, bis WEGPUNKTE kommt. Im Marsch: alle ANHAENG_TAKT Tage ein Halt dazu, alle ERSETZ_TAKT Tage neu.
 *          Reiche mit ID % 3 = 0 bilden in der Hauptstadt aus (neue Heere, Garnison).
 * WARUM nahe Plätze: Weite Ziele kosten je Suche bis 8 ms (Frühwarnung Runde 4) und Märsche mit 8 Halten kämen in
 *          einem kurzen Lauf nie an. Ohne Lager-Ankünfte, Zusammenlegen und volle Halte wären die Invarianten
 *          trivial grün (Lernbuch: Partner-Tests) — heere-feld.mjs prüft deshalb die Zähler in `m`.
 */
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { marschVorschau, heerInfo, heereAnsicht, heerPosition, holdingAnZelle } from '../src/sim/abfragen-heere.js';
import { MARSCH, SCHAR_MANN } from '../data/heere.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { klon } from './wirtschaftslauf.mjs';

const TEILNEHMER = 6;
const MIN_ZELLEN = 400;
/** Feldplätze je Reich: erste eigene Nicht-Hauptort-Zelle in diesem Gitterabstand (Zellen) von der Hauptstadt. */
const PLATZ_ABSTAENDE = [4, 8, 12];
const STEH_TAKT = 11;
const ANHAENG_TAKT = 17;
const ERSETZ_TAKT = 37;
const AUSBILDUNG_MANN = 2 * SCHAR_MANN;
const TEILEN_AB_MANN = 4 * SCHAR_MANN;
/** So oft höchstens anhängen, wenn der Marsch voll werden soll (einige Versuche treffen das Ziel → SCHON_DA). */
const VOLL_VERSUCHE = 4 * MARSCH.hoechstWegpunkte;
/** Startwert und Faktoren des Test-Zufalls (LCG, Numerical Recipes). */
const SAAT = 4242;
const LCG_A = 1103515245;
const LCG_C = 12345;
const LCG_M = 4294967296;
/** Höchstens so viele Beispiele je Fehlerliste. */
const MAX_BEISPIELE = 5;

function neueMessung() {
  return {
    befehle: 0, ok: 0, codes: {}, burgZiele: 0, feldZiele: 0, angehaengt: 0, teilenImLager: 0, lagerAnkuenfte: 0,
    burgAnkuenfte: 0, zusammenLager: 0, zusammenBurg: 0, volleHalte: 0, invariante: [], vorschau: [], vorschauGleich: 0,
    ankunftGenau: 0, ankunftDaneben: [], nahtTage: 0, nahtSprung: [], positionDaneben: [], anhaengSprung: [],
    maxPfad: 0, imMarschMitHalten: 0, reiche: 0,
    // Runde 5: Fortschritts-Naht s0/s1/s2, pfad als Verweis, Heer-ID aus befehl()
    sNaht: 0, sSprung: [], pfadVerweis: 0, ansichtFalsch: [], heerIdTeil: 0, heerIdGanz: 0, heerIdFalsch: [],
  };
}

const notiere = (liste, text) => { if (liste.length < MAX_BEISPIELE) liste.push(text); };

/** Genau ein Ort, Lager/Garnison nur erlaubt, höchstens eins je Ort, Wegpunkte gültig. */
function pruefeInvariante(z, karte, m) {
  const orte = new Set();
  for (const h of z.heere) {
    const f = (t) => notiere(m.invariante, `Tag ${z.tag} Heer ${h.id}: ${t}`);
    const n = (h.region >= 0 ? 1 : 0) + (h.lager >= 0 ? 1 : 0) + (h.marsch ? 1 : 0);
    if (n !== 1) f(`${n} Orte`);
    const ort = h.region >= 0 ? `G${h.reich}:${h.region}` : h.lager >= 0 ? `L${h.reich}:${h.lager}` : '';
    if (ort && orte.has(ort)) f(`zweites Heer am selben Ort ${ort}`);
    orte.add(ort);
    if (h.region >= 0 && z.besitz[h.region] !== h.reich) f('Garnison auf fremdem Land');
    if (h.lager >= 0) {
      if (!karte.land[h.lager]) f('Lager auf dem Meer');
      else if (z.besitz[karte.region[h.lager]] !== h.reich) f('Lager auf fremdem Land');
      if (holdingAnZelle(karte, h.lager) >= 0) f('Lager auf einem Hauptort');
    }
    if (h.marsch) {
      const { pfad, schritt, wegpunkte } = h.marsch;
      m.maxPfad = Math.max(m.maxPfad, pfad.length);
      if (!(schritt >= 0 && schritt < pfad.length)) f(`schritt ${schritt} bei ${pfad.length} Zellen`);
      wegpunkte.forEach((w, i) => { if (!(w >= 0 && w < pfad.length - 1 && (i === 0 || w > wegpunkte[i - 1]))) f(`wegpunkte ${wegpunkte}`); });
      const ende = pfad[pfad.length - 1];
      if (!karte.land[ende] || z.besitz[karte.region[ende]] !== h.reich) f('Ziel auf Meer oder fremdem Land');
    }
    if (h.staerke <= 0 || h.staerke % SCHAR_MANN !== 0) f(`Stärke ${h.staerke}`);
  }
}

/**
 * Ansicht nach dem Tick gegen den Spielstand: `pfad` ist DERSELBE Verweis wie marsch.pfad (===, keine Kopie), `halte`
 * eine Kopie von wegpunkte, 0 ≤ s0 ≤ s1 ≤ s2 ≤ pfad.length − 1; stehend: pfad null, s0 = s1 = s2 = 0, halte [].
 */
function pruefeAnsicht(z, nachher, m) {
  for (const e of nachher) {
    const h = z.heere.find((x) => x.id === e.id);
    const f = (t) => notiere(m.ansichtFalsch, `Tag ${z.tag} Heer ${e.id}: ${t}`);
    if (!h.marsch) {
      if (e.pfad !== null || e.s0 !== 0 || e.s1 !== 0 || e.s2 !== 0 || e.halte.length) f('stehend mit Fortschritt');
      continue;
    }
    if (e.pfad === h.marsch.pfad) m.pfadVerweis++; else f('pfad ist kein Verweis auf marsch.pfad');
    if (e.halte === h.marsch.wegpunkte || e.halte.join() !== h.marsch.wegpunkte.join()) f(`halte ${e.halte}`);
    if (!(e.s0 <= e.s1 && e.s1 <= e.s2 && e.s2 <= e.pfad.length - 1)) f(`s ${e.s0} ${e.s1} ${e.s2}`);
  }
}

/**
 * Ende(weg vor dem Tick) = Anfang(weg nach dem Tick) bitgenau; heerPosition(…, 0 / 1) = Anfang / Ende von weg.
 * Runde 5: s1(vorher) = s0(nachher) und s2(vorher) = s1(nachher) bitgenau (Object.is), solange derselbe Marsch
 * (gleicher pfad-Verweis) weiterläuft — zwischen beiden Ansichten liegt nur der Tick, kein Befehl.
 */
function vergleicheWege(z, karte, vorher, nachher, m) {
  if (vorher.some((e) => e.zielZelle >= 0)) m.nahtTage++;
  const nach = new Map(nachher.map((e) => [e.id, e]));
  for (const a of vorher) {
    const b = nach.get(a.id);
    const n = a.weg.length;
    if (b && (a.weg[n - 2] !== b.weg[0] || a.weg[n - 1] !== b.weg[1])) notiere(m.nahtSprung, `Tag ${z.tag} Heer ${a.id}`);
    if (!b || !a.pfad || a.pfad !== b.pfad) continue;
    m.sNaht++;
    if (!Object.is(a.s1, b.s0) || !Object.is(a.s2, b.s1)) notiere(m.sSprung, `Tag ${z.tag} Heer ${a.id}: s1 ${a.s1}/${b.s0}, s2 ${a.s2}/${b.s1}`);
  }
  const p = { x: 0, z: 0, richtung: 0 };
  for (const b of nachher) {
    if (b.zielZelle < 0) continue;
    const n = b.weg.length;
    heerPosition(z, karte, b.id, 0, p);
    const anfang = p.x === b.weg[0] && p.z === b.weg[1];
    heerPosition(z, karte, b.id, 1, p);
    if (!anfang || p.x !== b.weg[n - 2] || p.z !== b.weg[n - 1]) notiere(m.positionDaneben, `Tag ${z.tag} Heer ${b.id}`);
  }
}

/** Plätze eines Reichs: Hauptstadt-Burg + je Abstand die erste eigene Feldzelle (Zeilen von oben). @returns {number[]} */
function plaetzeDesReichs(z, karte, reich) {
  const burg = karte.regionen[z.reiche[reich].hauptstadt].zelle;
  const bx = burg % karte.breite;
  const by = Math.floor(burg / karte.breite);
  const plaetze = [burg];
  for (const d of PLATZ_ABSTAENDE) {
    for (let c = 0; c < karte.land.length; c++) {
      const abstand = Math.max(Math.abs((c % karte.breite) - bx), Math.abs(Math.floor(c / karte.breite) - by));
      if (abstand === d && karte.land[c] && z.besitz[karte.region[c]] === reich && holdingAnZelle(karte, c) < 0) { plaetze.push(c); break; }
    }
  }
  return plaetze;
}

/**
 * @param {object} karte
 * @param {{ tage: number, rundlaufTag?: number, messen?: boolean }} o rundlaufTag: dort JSON-Rundreise des Spielstands
 */
export function feldLauf(karte, { tage, rundlaufTag = -1, messen = true }) {
  const t0 = performance.now();
  const m = neueMessung();
  let z = neuerZustand(karte, 0);
  let s = SAAT;
  const zufall = () => ((s = (s * LCG_A + LCG_C) >>> 0) / LCG_M);
  const zellen = karte.reiche.map(() => 0);
  for (let i = 0; i < karte.land.length; i++) if (karte.land[i]) zellen[z.besitz[karte.region[i]]]++;
  const teilnehmer = karte.reiche.map((r) => r.id).filter((r) => zellen[r] >= MIN_ZELLEN && z.reiche[r].hauptstadt >= 0).slice(0, TEILNEHMER);
  const plaetze = new Map(teilnehmer.map((r) => [r, plaetzeDesReichs(z, karte, r)]));
  m.reiche = teilnehmer.length;
  /** @type {Map<number, { tag: number, voll: boolean }>} */
  const erwartet = new Map();
  const p0 = { x: 0, z: 0, richtung: 0 };
  const p1 = { x: 0, z: 0, richtung: 0 };
  const platz = (reich) => { const p = plaetze.get(reich); return p[Math.floor(zufall() * p.length)]; };

  /** Ein Marschbefehl mit Vorschau davor; misst Vorschau = Befehl und „kein Sprung beim Anhängen“. @returns {object|null} */
  function schicke(heer, zelle, anhaengen, anzahl) {
    const b = { art: 'MARSCHIEREN', reich: heer.reich, heer: heer.id, zelle, anhaengen, anzahl };
    const imMarsch = !!heer.marsch;
    if (messen && anhaengen && imMarsch) heerPosition(z, karte, heer.id, 0, p0);
    const v = marschVorschau(z, karte, b);
    const neueId = z.naechsteHeerId;
    const teilt = anzahl !== undefined && anzahl < heer.staerke;
    const r = befehl(z, karte, b);
    m.befehle++;
    if (!r.ok) {
      m.codes[r.grund.code] = (m.codes[r.grund.code] ?? 0) + 1;
      if (v.grund?.code !== r.grund.code) notiere(m.vorschau, `Tag ${z.tag}: Vorschau ${v.grund?.code}, Befehl ${r.grund.code}`);
      return null;
    }
    m.ok++;
    const id = teilt ? neueId : heer.id;
    // Runde 5: befehl() liefert die ID des marschierenden Heers (Teilen: der neue Teil, sonst das Heer selbst)
    if (r.heer === id) { if (teilt) m.heerIdTeil++; else m.heerIdGanz++; }
    else notiere(m.heerIdFalsch, `Tag ${z.tag} Heer ${heer.id}${teilt ? ' geteilt' : ''}: befehl().heer ${r.heer}, erwartet ${id}`);
    const info = heerInfo(z, karte, id);
    if (v.grund || info.ankunftTag !== v.ankunftTag) notiere(m.vorschau, `Tag ${z.tag} Heer ${id}: Vorschau ${v.ankunftTag}, heerInfo ${info.ankunftTag}`);
    else m.vorschauGleich++;
    // voll = der Marsch hatte einmal alle Halte offen (bleibt beim Anhängen, fällt beim Ersetzen weg)
    const voll = info.wegpunkte.length + 1 === MARSCH.hoechstWegpunkte || (anhaengen === true && erwartet.get(id)?.voll === true);
    erwartet.set(id, { tag: v.ankunftTag, voll });
    if (holdingAnZelle(karte, zelle) >= 0) m.burgZiele++; else m.feldZiele++;
    if (messen && anhaengen && imMarsch) {
      m.angehaengt++;
      heerPosition(z, karte, heer.id, 0, p1);
      if (p0.x !== p1.x || p0.z !== p1.z) notiere(m.anhaengSprung, `Tag ${z.tag} Heer ${heer.id}`);
    }
    return z.heere.find((h) => h.id === id);
  }

  function befehleDesTags() {
    for (const r of teilnehmer) {
      const h = z.reiche[r].hauptstadt;
      if (z.tag === 0) befehl(z, karte, { art: 'BAUEN', reich: r, region: h, gebaeude: 'kaserne' });
      if (r % 3 === 0) befehl(z, karte, { art: 'AUSBILDEN', reich: r, region: h, anzahl: AUSBILDUNG_MANN });
    }
    for (const heer of [...z.heere]) {
      if (!plaetze.has(heer.reich)) continue;
      const k = z.tag + heer.id;
      if (!heer.marsch && k % STEH_TAKT === 0) {
        const teilen = heer.lager >= 0 && heer.staerke >= TEILEN_AB_MANN && zufall() < 0.5;
        const wer = schicke(heer, platz(heer.reich), false, teilen ? Math.floor(heer.staerke / 2 / SCHAR_MANN) * SCHAR_MANN : undefined);
        if (!wer) continue;
        if (teilen) m.teilenImLager++;
        // Jedes vierte Mal anhängen, bis die Grenze einmal WEGPUNKTE meldet (gleicher Platz wie das Ziel = SCHON_DA)
        const voll = zufall() < 0.25;
        const grenze = m.codes.WEGPUNKTE ?? 0;
        const extra = voll ? VOLL_VERSUCHE : Math.floor(zufall() * 3);
        for (let w = 0; w < extra && (m.codes.WEGPUNKTE ?? 0) === grenze; w++) schicke(wer, platz(wer.reich), true);
      } else if (heer.marsch && k % ANHAENG_TAKT === 0) schicke(heer, platz(heer.reich), true);
      else if (heer.marsch && k % ERSETZ_TAKT === 0) schicke(heer, platz(heer.reich), false);
    }
  }

  /** Nach dem Tick: wer ist angekommen, wo, und am vorhergesagten Tag? */
  function zaehleAnkuenfte(imMarsch) {
    for (const [id, ende] of imMarsch) {
      const h = z.heere.find((x) => x.id === id);
      if (h?.marsch) continue;
      const e = erwartet.get(id);
      erwartet.delete(id);
      if (!h && z.tag % TAGE_PRO_MONAT === 0 && e?.tag !== z.tag) continue; // im Marsch desertiert und aufgelöst
      if (!h) { if (holdingAnZelle(karte, ende) >= 0) m.zusammenBurg++; else m.zusammenLager++; }
      else if (h.lager >= 0) m.lagerAnkuenfte++;
      else m.burgAnkuenfte++;
      if (e?.tag === z.tag) { m.ankunftGenau++; if (e.voll) m.volleHalte++; }
      else notiere(m.ankunftDaneben, `Heer ${id}: erwartet ${e?.tag}, kam ${z.tag}`);
    }
  }

  for (let t = 0; t < tage; t++) {
    befehleDesTags();
    if (messen) pruefeInvariante(z, karte, m);
    if (z.tag === rundlaufTag) {
      m.imMarschMitHalten = z.heere.filter((h) => h.marsch && h.marsch.wegpunkte.some((w) => w > h.marsch.schritt)).length;
      z = klon(z);
    }
    const vorher = messen ? heereAnsicht(z, karte) : null;
    const imMarsch = new Map(z.heere.filter((h) => h.marsch).map((h) => [h.id, h.marsch.pfad[h.marsch.pfad.length - 1]]));
    tick(z, karte);
    if (messen) {
      const nachher = heereAnsicht(z, karte);
      vergleicheWege(z, karte, vorher, nachher, m);
      pruefeAnsicht(z, nachher, m);
      pruefeInvariante(z, karte, m);
    }
    zaehleAnkuenfte(imMarsch);
  }
  return { z, m, ms: performance.now() - t0 };
}
