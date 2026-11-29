/**
 * heerlauf.mjs — Langlauf mit Heeren für tests/heere.mjs (keine eigenen Tests, steht NICHT in alle.mjs).
 *
 * ZWECK:   Ein festes Bau- und Marschprogramm über befehl() und tick(), das jeden Tag misst: Kasse = Kassenbuch,
 *          Sold = gebuchter Sold, Desertion nur bei Schulden, Ort begehbar und Garnison nur in eigener Holding (Runde 6,
 *          invarianten.mjs), Ende des
 *          Tagesweg (`weg`) an Tag t = Anfang an Tag t + 1.
 * LIEFERT: heerLauf(karte, { tage, rundlaufTag?, messen? }) → { z, m, ms } · ANSICHT_TAGE
 * REGEL:   Ändert den Spielstand nur über befehl() und tick(). Programm (ohne Zufall):
 *          Tag 0 Kaserne in jeder Hauptstadt; Reiche mit gerader ID bilden dort aus, sooft befehl() es erlaubt
 *          (→ Sold wächst über die Einnahmen, Schulden, Desertion); Reiche mit ungerader ID nie (→ Vergleich ohne
 *          Schulden). Alle MARSCH_TAKT Tage (je Reich versetzt) teilt das Heer in der Hauptstadt ab 200 Mann die Hälfte
 *          ab und schickt sie reihum in eine andere eigene Region (→ Teilen, Seefahrt, Ankunft, Zusammenlegen).
 *          MESSAUFBAU: Reich SCHULDNER verliert an SCHULDEN_TAG Gold (sicherer Schuldenfall neben den natürlichen).
 * WARUM nur aus der Hauptstadt: Jede Wegsuche kostet ≈ 0,2 ms; 3.300 Märsche (jedes Heer alle 10 Tage) kosteten
 *          0,8 s je Lauf, so sind es einige Hundert.
 * WARUM das Programm Pflicht ist: Ohne Ausbildung und Märsche wären Sold-, Desertions- und Stetigkeitstests
 *          trivial grün (Lernbuch: Partner-Tests). heere.mjs prüft deshalb auch die Zähler in `m`.
 */
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { heereAnsicht, heerPosition } from '../src/sim/abfragen-heere.js';
import { AUSBILDUNG, SCHAR_MANN, SOLD_JE_SCHAR } from '../data/heere.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { klon, summeBuch, messGold } from './wirtschaftslauf.mjs';
import { pruefeOrte } from './invarianten.mjs';

/** Alle so viele Tage neue Marschbefehle. */
const MARSCH_TAKT = 40;
/** MESSAUFBAU Schulden: dieses Reich (ungerade ID, bildet nicht aus) verliert an diesem Tag Gold bis −SCHULDEN_GOLD. */
const SCHULDNER = 3;
const SCHULDEN_TAG = 360;
const SCHULDEN_GOLD = 400;
/** So viele Tage lang wird `weg` vor und nach jedem Tick verglichen (heereAnsicht kostet je Tag zwei Aufrufe). */
export const ANSICHT_TAGE = 150;
/** Zwei Weltpunkte gelten als gleich (km). */
const GLEICH_KM = 1e-9;

function befehleDesTags(z, karte, eigene) {
  for (let r = 0; r < z.reiche.length; r++) {
    const h = z.reiche[r].hauptstadt;
    if (h < 0) continue;
    if (z.tag === 0) befehl(z, karte, { art: 'BAUEN', reich: r, region: h, gebaeude: 'kaserne' });
    if (r % 2 === 0) befehl(z, karte, { art: 'AUSBILDEN', reich: r, region: h, anzahl: AUSBILDUNG.hoechstMann });
  }
  if (z.tag === SCHULDEN_TAG) messGold(z, SCHULDNER, -z.reiche[SCHULDNER].gold - SCHULDEN_GOLD);
  for (const heer of [...z.heere]) {
    const own = eigene[heer.reich];
    if ((z.tag + heer.reich) % MARSCH_TAKT !== 0 || heer.region !== z.reiche[heer.reich].hauptstadt) continue;
    if (heer.staerke < 2 * SCHAR_MANN || own.length < 2) continue;
    const ziel = own[(own.indexOf(heer.region) + 1 + Math.floor(z.tag / MARSCH_TAKT)) % own.length];
    if (ziel === heer.region) continue;
    const r = befehl(z, karte, { art: 'MARSCHIEREN', reich: heer.reich, heer: heer.id, zelle: karte.regionen[ziel].zelle, anzahl: Math.floor(heer.staerke / 2 / SCHAR_MANN) * SCHAR_MANN });
    if (r.ok) m0.maersche++;
  }
}

/** Zähler des laufenden Laufs (je Lauf neu gesetzt). */
let m0 = neueMessung();

function neueMessung() {
  return {
    maersche: 0, ankuenfte: 0, zusammengelegt: 0, seeTage: 0, ortFalsch: [], kasse: [], sold: [], soldGesamt: 0,
    ausbildungGesamt: 0, schuldenMonate: 0, desertionMonate: 0, ohneSchulden: 0, desertionOhneSchulden: [],
    schuldenOhneDesertion: [], staerkeSprung: [], ansichtTageMitMarsch: 0, wegSprung: [], positionDaneben: [],
    imMarschBeimRundlauf: 0,
  };
}

const staerkeJeReich = (z) => {
  const s = z.reiche.map(() => 0);
  for (const h of z.heere) s[h.reich] += h.staerke;
  return s;
};

/** Mann, die im nächsten Tick fertig ausgebildet werden, je Reich. */
function fertigImNaechstenTick(z) {
  const s = z.reiche.map(() => 0);
  z.holdings.forEach((h, id) => { if (h.ausbildung && h.ausbildung.fertigTag <= z.tag + 1) s[z.besitz[id]] += h.ausbildung.anzahl; });
  return s;
}

const gleich = (ax, az, bx, bz) => Math.abs(ax - bx) <= GLEICH_KM && Math.abs(az - bz) <= GLEICH_KM;

/** Ende(weg vor dem Tick) = Anfang(weg nach dem Tick); heerPosition(…, 0 / 1) = Anfang / Ende von weg. */
function vergleicheWege(z, karte, vorher, nachher, m) {
  if (vorher.some((e) => e.zielZelle >= 0)) m.ansichtTageMitMarsch++;
  const nach = new Map(nachher.map((e) => [e.id, e]));
  for (const a of vorher) {
    const b = nach.get(a.id);
    if (!b) continue; // zusammengelegt oder aufgelöst
    const n = a.weg.length;
    if (!gleich(a.weg[n - 2], a.weg[n - 1], b.weg[0], b.weg[1]) && m.wegSprung.length < 5) m.wegSprung.push(`Tag ${z.tag} Heer ${a.id}`);
  }
  const p = { x: 0, z: 0, richtung: 0 };
  for (const b of nachher) {
    if (b.zielZelle < 0) continue;
    const n = b.weg.length;
    heerPosition(z, karte, b.id, 0, p);
    const anfang = gleich(p.x, p.z, b.weg[0], b.weg[1]);
    heerPosition(z, karte, b.id, 1, p);
    if ((!anfang || !gleich(p.x, p.z, b.weg[n - 2], b.weg[n - 1])) && m.positionDaneben.length < 5) m.positionDaneben.push(`Tag ${z.tag} Heer ${b.id}`);
  }
}

function pruefeTag(z, karte, vor, m) {
  const ids = new Set(z.heere.map((h) => h.id));
  for (const id of vor.imMarsch) {
    const h = z.heere.find((x) => x.id === id);
    if (!h || !h.marsch) m.ankuenfte++;
    if (!ids.has(id) && z.tag % TAGE_PRO_MONAT !== 0) m.zusammengelegt++;
  }
  for (const h of z.heere) {
    if (!h.marsch) continue;
    const c = h.marsch.pfad[h.marsch.schritt];
    if (!karte.land[c]) m.seeTage++;
  }
  pruefeOrte(z, karte, (t) => { if (m.ortFalsch.length < 5) m.ortFalsch.push(t); });
  const nachher = staerkeJeReich(z);
  const monat = z.tag % TAGE_PRO_MONAT === 0;
  z.reiche.forEach((k, r) => {
    const verlust = vor.staerke[r] + vor.fertig[r] - nachher[r];
    if (!monat) {
      if (verlust !== 0 && m.staerkeSprung.length < 5) m.staerkeSprung.push(`Tag ${z.tag} Reich ${r}: ${verlust}`);
      return;
    }
    if (k.gold < 0) {
      m.schuldenMonate++;
      if (verlust > 0) m.desertionMonate++;
      else if (vor.staerke[r] + vor.fertig[r] > 0) m.schuldenOhneDesertion.push(`Tag ${z.tag} Reich ${r}`);
    } else {
      if (nachher[r] > 0) m.ohneSchulden++;
      if (verlust !== 0) m.desertionOhneSchulden.push(`Tag ${z.tag} Reich ${r}: −${verlust}`);
    }
    // Sold = Stärke bei der Buchung (vor der Desertion, mit den heute fertig gewordenen Truppen)
    const erwartet = -((vor.staerke[r] + vor.fertig[r]) / SCHAR_MANN) * SOLD_JE_SCHAR;
    if (k.buch.vormonat.sold !== erwartet && m.sold.length < 5) m.sold.push(`Tag ${z.tag} Reich ${r}: ${k.buch.vormonat.sold} statt ${erwartet}`);
    m.soldGesamt -= k.buch.vormonat.sold;
    m.ausbildungGesamt -= k.buch.vormonat.ausbildung;
    if (k.gold !== summeBuch(k.buch.gesamt) || k.gold - vor.gold[r] !== summeBuch(k.buch.vormonat)) {
      if (m.kasse.length < 5) m.kasse.push(`Tag ${z.tag} Reich ${r}: gold ${k.gold}, Σ gesamt ${summeBuch(k.buch.gesamt)}, Δ ${k.gold - vor.gold[r]} ≠ Σ vormonat ${summeBuch(k.buch.vormonat)}`);
    }
  });
  if (monat) vor.gold = z.reiche.map((k) => k.gold);
}

/**
 * @param {object} karte
 * @param {{ tage: number, rundlaufTag?: number, messen?: boolean }} o rundlaufTag: dort JSON-Rundreise des Spielstands
 */
export function heerLauf(karte, { tage, rundlaufTag = -1, messen = true }) {
  const t0 = performance.now();
  m0 = neueMessung();
  const m = m0;
  let z = neuerZustand(karte, 0);
  const eigene = z.reiche.map((_, r) => z.besitz.flatMap((b, id) => (b === r ? [id] : [])));
  const vor = { gold: z.reiche.map(() => 0), staerke: [], fertig: [], imMarsch: [] };
  for (let t = 1; t <= tage; t++) {
    befehleDesTags(z, karte, eigene);
    const ansicht = messen && t <= ANSICHT_TAGE ? heereAnsicht(z, karte) : null;
    if (messen) {
      vor.staerke = staerkeJeReich(z);
      vor.fertig = fertigImNaechstenTick(z);
      vor.imMarsch = z.heere.filter((h) => h.marsch).map((h) => h.id);
    }
    tick(z, karte);
    if (ansicht) vergleicheWege(z, karte, ansicht, heereAnsicht(z, karte), m);
    if (messen) pruefeTag(z, karte, vor, m);
    if (z.tag === rundlaufTag) {
      m.imMarschBeimRundlauf = z.heere.filter((h) => h.marsch).length;
      z = klon(z);
    }
  }
  return { z, m, ms: performance.now() - t0 };
}
