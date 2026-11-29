/**
 * heere.mjs — Tests der Heere (M2): Ausbildung, Marsch, Teilen, Zusammenlegen, Seefahrt, Sold, Desertion, Gleiten.
 *
 * ZWECK:  Prüft mit der ECHTEN Simulation (neuerZustand → befehl → tick), dass Truppen nach 30 Tagen da sind,
 *         Märsche genau am vorhergesagten Tag ankommen, nur über eigenes Land oder Meer führen, Sold = Buchung ist,
 *         Desertion nur bei Schulden eintritt, der Tagesweg ohne Sprung weitergeht und alles deterministisch bleibt.
 *         Die Grund-Codes stehen in heere-befehle.mjs (läuft in wirtschaft.mjs, wegen des Abdeckungstests).
 * REGEL:  Protokoll Runde 3, Entscheidungen 1–5. Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als
 *         MESSAUFBAU markiert. Jede Invariante hat einen Partner-Test, der beweist, dass es das Geprüfte gibt.
 * DEBUG:  `node tests/heere.mjs` gibt Laufzeiten und die Zähler des Langlaufs aus.
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { marschVorschau, heerInfo, heereInRegion, heereDesReichs } from '../src/sim/abfragen-heere.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { GEBAEUDE } from '../data/gebaeude.js';
import { AUSBILDUNG } from '../data/heere.js';
import { pruefe, bericht } from './hilfen.mjs';
import { klon } from './wirtschaftslauf.mjs';
import { ausbildungsKosten } from '../src/sim/befehle-heere.js';
import { heerLauf, ANSICHT_TAGE } from './heerlauf.mjs';

const LANG_TAGE = 3 * 360;
const RUNDLAUF_TAG = 155;
const MAX_TICKS = 400;
const MAX_VORSCHAU_MS = 5;
const MIN_ANSICHT_TAGE = 100;
const KASERNE_TAGE = GEBAEUDE.find((g) => g.schluessel === 'kaserne').bauTage;

const tStart = performance.now();
const karte = erstelleKarte();
const id = (n) => karte.regionen.find((r) => r.ort === n || r.name === n).id;
const summe = (z) => pruefsumme(JSON.stringify(z));
const mann = (z, reich) => z.heere.filter((h) => h.reich === reich).reduce((s, h) => s + h.staerke, 0);
const heer = (z, i) => z.heere.find((h) => h.id === i);
/** Marschbefehl zur Holding `region` (Ziel = Hauptort-Zelle, Runde 4 Entscheidung 1). */
const mar = (reich, h, region, anzahl) => ({ art: 'MARSCHIEREN', reich, heer: h, zelle: karte.regionen[region].zelle, anzahl });
const LONDON = id('London');
const ROUEN = id('Rouen');
const ENGLAND = karte.regionen[LONDON].reich;

/** Tickt, bis `fertig(z)` gilt (höchstens MAX_TICKS) — ein Marsch, der nie ankommt, wird rot statt zu hängen. */
function tickeBis(z, fertig) {
  for (let t = 0; t < MAX_TICKS && !fertig(z); t++) tick(z, karte);
  return fertig(z);
}

// ── Ausbildung, Teilen, Ankunft, Zusammenlegen (England) ─────
function szenarioEngland() {
  const z = neuerZustand(karte, ENGLAND);
  pruefe('Vorbereitung: Kaserne in London gebaut', befehl(z, karte, { art: 'BAUEN', reich: ENGLAND, region: LONDON, gebaeude: 'kaserne' }).ok);
  for (let t = 0; t < KASERNE_TAGE; t++) tick(z, karte);
  const g = heereInRegion(z, LONDON).map((i) => heer(z, i)).find((h) => h.reich === ENGLAND);
  const S = g.staerke;
  // Teilen (in einer Kopie)
  const teil = klon(z);
  const neueId = teil.naechsteHeerId;
  const r = befehl(teil, karte, mar(ENGLAND, g.id, ROUEN, 200));
  const t1 = heer(teil, neueId);
  pruefe('MARSCHIEREN mit anzahl 200: Garnison behält ID und S − 200, der Teil hat eine neue ID und zieht nach Rouen',
    r.ok && heer(teil, g.id).staerke === S - 200 && heer(teil, g.id).region === LONDON && t1?.staerke === 200 &&
    t1.region === -1 && t1.marsch?.pfad.at(-1) === karte.regionen[ROUEN].zelle && teil.naechsteHeerId === neueId + 1 && mann(teil, ENGLAND) === mann(z, ENGLAND),
    `S ${S} → ${heer(teil, g.id).staerke}, Teil ${JSON.stringify(t1 && { id: t1.id, staerke: t1.staerke })}`);
  const da = tickeBis(teil, (k) => !heer(k, neueId)?.marsch);
  pruefe('Ankunft ohne Garnison: der Teil steht in Rouen und behält seine ID', da && heer(teil, neueId)?.region === ROUEN && heer(teil, neueId).staerke === 200);
  // Ganzes Heer nach Rouen, Ausbildung in London ohne Garnison
  const vg = marschVorschau(z, karte, mar(ENGLAND, g.id, ROUEN));
  befehl(z, karte, mar(ENGLAND, g.id, ROUEN));
  const gold = z.reiche[ENGLAND].gold;
  const buch = z.reiche[ENGLAND].buch.monat.ausbildung;
  const n = z.naechsteHeerId;
  const ok = befehl(z, karte, { art: 'AUSBILDEN', reich: ENGLAND, region: LONDON, anzahl: AUSBILDUNG.hoechstMann }).ok;
  const preis = ausbildungsKosten(AUSBILDUNG.hoechstMann);
  pruefe(`AUSBILDEN ${AUSBILDUNG.hoechstMann} Mann mit Kaserne: −${preis} Gold, gebucht als „ausbildung“`,
    ok && gold - z.reiche[ENGLAND].gold === preis && z.reiche[ENGLAND].buch.monat.ausbildung - buch === -preis, `Gold ${gold} → ${z.reiche[ENGLAND].gold}`);
  for (let t = 1; t < AUSBILDUNG.tage; t++) tick(z, karte);
  pruefe(`nach ${AUSBILDUNG.tage - 1} Tagen: noch keine Truppe in London, Ausbildung läuft`, heereInRegion(z, LONDON).length === 0 && z.holdings[LONDON].ausbildung !== null);
  tick(z, karte);
  const neu = heer(z, n);
  pruefe(`nach ${AUSBILDUNG.tage} Tagen: ${AUSBILDUNG.hoechstMann} Mann in London (neues Heer, nächste ID), Ausbildung leer`,
    neu?.region === LONDON && neu.staerke === AUSBILDUNG.hoechstMann && z.holdings[LONDON].ausbildung === null, JSON.stringify(neu));
  pruefe('das ganze Heer kam am vorhergesagten Tag in Rouen an (hier stationiert, gleiche ID)',
    heer(z, g.id)?.region === ROUEN && heer(z, g.id).staerke === S && vg.ankunftTag !== null && vg.ankunftTag < z.tag, `Vorschau Tag ${vg.ankunftTag}`);
  // Zusammenlegen
  const vorher = mann(z, ENGLAND);
  befehl(z, karte, mar(ENGLAND, n, ROUEN));
  const weg = tickeBis(z, (k) => !heer(k, n));
  pruefe('Ankunft bei eigener Garnison: zusammengelegt, die Garnison behält ihre ID, Mann bleiben gleich',
    weg && heer(z, g.id)?.staerke === S + AUSBILDUNG.hoechstMann && heereInRegion(z, ROUEN).join() === String(g.id) && mann(z, ENGLAND) === vorher,
    `Rouen: ${heereInRegion(z, ROUEN).map((i) => `${i}:${heer(z, i).staerke}`).join(', ')}`);
  pruefe('heereDesReichs nennt danach genau die Heere Englands', heereDesReichs(z, ENGLAND).length === z.heere.filter((h) => h.reich === ENGLAND).length);
}

// ── Seefahrt und Wege ─────
/** Überfahrten eines Pfads: Sprünge über eine Meerenge + Schritte Land → Meer (Einschiffen). */
function ueberfahrten(pfad) {
  let n = 0;
  for (let i = 0; i < pfad.length - 1; i++) {
    const a = pfad[i];
    const b = pfad[i + 1];
    const sprung = Math.abs((a % karte.breite) - (b % karte.breite)) > 1 || Math.abs(Math.floor(a / karte.breite) - Math.floor(b / karte.breite)) > 1;
    if (sprung || (karte.land[a] && !karte.land[b])) n++;
  }
  return n;
}
const nurEigenes = (z, reich, pfad) => pfad.slice(1).every((c) => !karte.land[c] || z.besitz[karte.region[c]] === reich);

function szenarioSeefahrt() {
  const z = neuerZustand(karte, 0);
  const seeland = id('Seeland');
  const dk = z.heere.find((h) => h.region === seeland);
  const v = dk ? marschVorschau(z, karte, mar(dk.reich, dk.id, id('Jütland'))) : null;
  pruefe('Seeland → Jütland: Weg gefunden, braucht genau 2 Überfahrten', v?.pfad?.at(-1) === karte.regionen[id('Jütland')].zelle && ueberfahrten(v.pfad) === 2,
    v?.pfad ? `${ueberfahrten(v.pfad)} Überfahrten, ${v.tage} Tage` : 'kein Weg');
  // Laufzeit-Partner: jede Vorschau eines Startheers zu jeder eigenen Region
  const zeiten = [];
  const ziele = [];
  for (const h of z.heere) {
    for (let ziel = 0; ziel < karte.regionen.length; ziel++) {
      if (z.besitz[ziel] !== h.reich || ziel === h.region) continue;
      const t0 = performance.now();
      const vv = marschVorschau(z, karte, mar(h.reich, h.id, ziel));
      zeiten.push(performance.now() - t0);
      ziele.push({ h, start: h.region, ziel, v: vv });
    }
  }
  zeiten.sort((a, b) => a - b);
  const median = zeiten[zeiten.length >> 1];
  const gefunden = ziele.filter((x) => x.v.pfad);
  pruefe(`Vorschau im eigenen Reich: Median unter ${MAX_VORSCHAU_MS} ms`, zeiten.length > 50 && median < MAX_VORSCHAU_MS,
    `${zeiten.length} Paare, Median ${median.toFixed(2)} ms, max ${zeiten.at(-1).toFixed(2)} ms`);
  pruefe('… und mindestens 50 davon finden einen Weg', gefunden.length >= 50, `${gefunden.length}`);
  pruefe('jeder Weg führt nur über eigenes Land oder Meer', gefunden.every((x) => nurEigenes(z, x.h.reich, x.v.pfad)));
  pruefe('… und es gibt Wege über das Meer (Partner)', gefunden.some((x) => x.v.pfad.some((c) => !karte.land[c])));
  vorschauGleichTick(z, gefunden);
}

/** Vorschau = Tick: jedes Startheer zieht zur fernsten erreichbaren eigenen Region, England nach Rouen (über See). */
function vorschauGleichTick(z, gefunden) {
  const erwartet = new Map();
  for (const h of [...z.heere]) {
    const kandidaten = gefunden.filter((x) => x.h.id === h.id && (h.reich !== ENGLAND || x.ziel === ROUEN));
    const best = kandidaten.reduce((a, b) => (!a || b.v.tage > a.v.tage ? b : a), null);
    if (best && befehl(z, karte, mar(h.reich, h.id, best.ziel)).ok) erwartet.set(h.id, best.v.ankunftTag);
  }
  const ankunft = new Map();
  let wanderndeVorhersage = 0;
  for (let t = 0; t < MAX_TICKS && ankunft.size < erwartet.size; t++) {
    tick(z, karte);
    for (const [i, tag] of erwartet) {
      if (ankunft.has(i)) continue;
      const info = heerInfo(z, karte, i);
      if (info.region >= 0) ankunft.set(i, z.tag);
      else if (info.ankunftTag !== tag) wanderndeVorhersage++;
    }
  }
  const daneben = [...erwartet].filter(([i, tag]) => ankunft.get(i) !== tag);
  pruefe('Vorschau = Tick: jedes Heer kommt genau am ankunftTag der Vorschau an', erwartet.size >= 20 && daneben.length === 0,
    `${erwartet.size} Märsche, daneben: ${daneben.slice(0, 3).map(([i, tag]) => `${i}: ${tag} ≠ ${ankunft.get(i)}`).join(', ')}`);
  pruefe('heerInfo().ankunftTag bleibt während des Marschs gleich', wanderndeVorhersage === 0, `${wanderndeVorhersage} Abweichungen`);
  const london = z.heere.find((h) => h.reich === ENGLAND && erwartet.has(h.id));
  const lr = gefunden.find((x) => x.start === LONDON && x.ziel === ROUEN);
  pruefe('London → Rouen fährt über See und kommt genau an ankunftTag an', lr?.v.pfad.some((c) => !karte.land[c]) && london &&
    ankunft.get(london.id) === lr.v.ankunftTag, lr ? `Vorschau Tag ${lr.v.ankunftTag}, Ankunft ${ankunft.get(london?.id)}` : 'kein Weg');
}

// ── Langlauf: Kasse, Sold, Desertion, Wege, Stetigkeit, Determinismus ─────
function langlauf() {
  const A = heerLauf(karte, { tage: LANG_TAGE });
  const B = heerLauf(karte, { tage: LANG_TAGE, rundlaufTag: RUNDLAUF_TAG, messen: false });
  const m = A.m;
  console.log(`Langlauf ${LANG_TAGE / 360} Jahre: ${A.ms.toFixed(0)} ms gemessen, ${B.ms.toFixed(0)} ms ohne Messung · ${m.maersche} Märsche, ` +
    `${m.ankuenfte} Ankünfte, ${m.zusammengelegt} zusammengelegt, ${m.seeTage} Heer-Tage auf See, ${A.z.heere.length} Heere am Ende`);
  console.log(`  Sold ${m.soldGesamt} Gold, Ausbildung ${m.ausbildungGesamt} Gold, Schulden ${m.schuldenMonate} Reich-Monate, ` +
    `davon mit Desertion ${m.desertionMonate}, ohne Schulden ${m.ohneSchulden}`);
  pruefe('Partner: Märsche befohlen, angekommen und zusammengelegt', m.maersche > 0 && m.ankuenfte > 0 && m.zusammengelegt > 0);
  pruefe('Partner: Sold und Ausbildung wurden gebucht', m.soldGesamt > 0 && m.ausbildungGesamt > 0);
  pruefe('Kasse je Monat: gold = Σ gesamt, Δgold = Σ vormonat (mit Sold und Ausbildung)', m.kasse.length === 0, m.kasse.join(' | '));
  pruefe('Sold = Buchung: vormonat.sold = Stärke bei der Buchung / 100 × Sold je Schar', m.sold.length === 0, m.sold.join(' | '));
  pruefe('Stärke ändert sich außerhalb der Monatsbuchung nur durch Ausbildung (Teilen/Zusammenlegen erhalten die Mann)', m.staerkeSprung.length === 0, m.staerkeSprung.join(' | '));
  pruefe('Desertion nie ohne Schulden', m.ohneSchulden > 0 && m.desertionOhneSchulden.length === 0, m.desertionOhneSchulden.slice(0, 3).join(' | '));
  pruefe('Desertion bei Schulden (jeder Schuldenmonat mit Heer)', m.schuldenMonate > 0 && m.desertionMonate > 0 && m.schuldenOhneDesertion.length === 0,
    m.schuldenOhneDesertion.slice(0, 3).join(' | '));
  pruefe('Ort begehbar, Garnison nur in eigener Holding (ohne Krieg: Landen nur an eigener Küste)', m.ortFalsch.length === 0 && m.seeTage > 0, m.ortFalsch.join(' | '));
  pruefe(`Stetigkeit: Ende von weg an Tag t = Anfang an Tag t + 1 (≥ ${MIN_ANSICHT_TAGE} Tage mit Märschen)`,
    m.ansichtTageMitMarsch >= MIN_ANSICHT_TAGE && m.wegSprung.length === 0, `${m.ansichtTageMitMarsch} von ${ANSICHT_TAGE} Tagen · ${m.wegSprung.join(', ')}`);
  pruefe('heerPosition(…, 0) / (…, 1) = Anfang / Ende von weg', m.positionDaneben.length === 0, m.positionDaneben.join(', '));
  pruefe('Determinismus + JSON-Rundlauf mitten im Marsch: gleiche Prüfsumme', B.m.imMarschBeimRundlauf > 0 && summe(A.z) === summe(B.z),
    `${B.m.imMarschBeimRundlauf} Heere im Marsch an Tag ${RUNDLAUF_TAG}`);
}

szenarioEngland();
szenarioSeefahrt();
langlauf();
console.log(`heere: ${(performance.now() - tStart).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('heere');
