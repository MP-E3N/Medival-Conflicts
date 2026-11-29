/**
 * krieg.mjs — Tests M3 (Runde 6): Schlacht (Eigenschaften, Determinismus, Begegnung, Garnison, Rückzug, Schutzzeit),
 *             Abfragen ohne Zufall. Erreichbarkeit: krieg-erreichbar.mjs.
 *
 * ZWECK:  Protokoll Runde 6, Aufgabe 6 (Prüfer) mit der ECHTEN Sim. Belagerung/Einnahme/Heimkehr: krieg-belagerung.mjs,
 *         Langlauf mit Kriegen: krieglanglauf.mjs, Befehlsgrenzen: krieg-befehle.mjs (in wirtschaft.mjs).
 * REGEL:  Entscheidung 8: Eigenschaften statt fester Schlachtzahlen. Den Spielstand ändern nur befehl() und tick();
 *         Ausnahmen sind als MESSAUFBAU markiert (Heere an gebaute Orte setzen, die ein Befehl nicht in einem Tag erreicht).
 * DEBUG:  `node tests/krieg.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { marschVorschau, heerInfo, heereAnsicht } from '../src/sim/abfragen-heere.js';
import { begehbarAnsicht, belagerungenAnsicht, diplomatie, kriegsLage, belagerungInfo, eingliederungInfo, meldungText }
  from '../src/sim/abfragen-krieg.js';
import { bilanzReich } from '../src/sim/abfragen.js';
import { kaempfe } from '../src/sim/schlacht.js';
import { belagerungsZelle } from '../src/sim/krieg.js';
import { neuesHeer } from '../src/sim/heere.js';
import { erstelleZufall, zufallZahl } from '../src/kern/zufall.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { SCHLACHT } from '../data/krieg.js';
import { SCHAR_MANN } from '../data/heere.js';
import { pruefe, bericht, feld } from './hilfen.mjs';

const t0 = performance.now();
const karte = erstelleKarte();
const summe = (z) => pruefsumme(JSON.stringify(z));
const reich = (s) => karte.reiche.find((r) => r.schluessel === s).id;
const regionNamens = (n) => karte.regionen.find((r) => r.name === n);
const FR = reich('frankreich');
const EN = reich('england');
const BAYERN = reich('bayern');
const RADIUS_KM = SCHLACHT.trefferRadiusMeter / 1000;
const krieg = (z, a, b) => befehl(z, karte, { art: 'KRIEG_ERKLAEREN', reich: a, gegner: b });
const schlachtMit = (z, id, abTag) => z.meldungen.filter((m) => m.art === 'SCHLACHT' && m.tag >= abTag && (m.siegerHeer === id || m.verliererHeer === id));
const marsch = (pfad) => ({ pfad, schritt: 0, punkte: 0, wegpunkte: [] });

// ── 1. kaempfe: Eigenschaften über viele Züge ─────
{
  const zf = erstelleZufall(7);
  const f = [];
  let n = 0; let gleich = 0; let gleichGross = 0; let staerkerSiegt = 0; let staerkerFaelle = 0;
  for (let a = SCHAR_MANN; a <= 3000; a += SCHAR_MANN) {
    for (let b = SCHAR_MANN; b <= 3000; b += 2 * SCHAR_MANN) {
      for (const bonus of [0, 20, 50, 100]) {
        const vor = { stand: zf.stand };
        const e = kaempfe(zf, a, 0, b, bonus);
        zufallZahl(vor); zufallZahl(vor);
        n++;
        const [sw, sl] = e.aSiegt ? [a, b] : [b, a];
        if (vor.stand !== zf.stand) f.push(`${a}/${b}: nicht genau 2 Züge`);
        if (e.verlustSieger % SCHAR_MANN || e.verlustVerlierer % SCHAR_MANN) f.push(`${a}/${b}: keine Scharen`);
        if (e.verlustVerlierer < SCHAR_MANN || e.verlustVerlierer > sl) f.push(`${a}/${b}: Verlierer −${e.verlustVerlierer}`);
        if (e.verlustSieger < 0 || e.verlustSieger > sw - SCHAR_MANN) f.push(`${a}/${b}: Sieger −${e.verlustSieger} von ${sw}`);
        if (e.verlustSieger > e.verlustVerlierer) f.push(`${a}/${b}: Sieger verliert mehr`);
        if (e.verlustSieger === e.verlustVerlierer) { gleich++; if (e.verlustVerlierer >= 2 * SCHAR_MANN) gleichGross++; }
        // effektiv ≥ 2× stärker (schlechtester gegen besten Zufall: 75 gegen 125 → Faktor 5/3) siegt immer
        if (a * 75 > b * (100 + bonus) * 125 / 100 * 1) { staerkerFaelle++; if (e.aSiegt) staerkerSiegt++; }
      }
    }
  }
  pruefe('kaempfe: genau 2 Zufallszüge, Verluste in Scharen, Verlierer ≥ 1 Schar, Sieger behält ≥ 1 Schar, Sieger nie mehr',
    f.length === 0 && n > 1000, `${n} Schlachten${f.length ? ` · ${f.slice(0, 3).join(' | ')}` : ''}`);
  pruefe('kaempfe: wer trotz schlechtestem Zufall stärker ist, siegt immer', staerkerFaelle > 100 && staerkerSiegt === staerkerFaelle,
    `${staerkerSiegt}/${staerkerFaelle}`);
  pruefe('kaempfe: Sieger verliert weniger, sobald der Verlierer ≥ 2 Scharen verliert', gleichGross === 0, `${gleichGross}`);
  // Beschlossene Regel (Runde 7, Entscheidung 10 — vorher bekannt() als BEFUND): schlacht.js rundet die halbe Schar des
  // Siegers auf (Math.round(0,5) = 1). Bei Gleichstand kleiner Heere (200 gegen 200) verlieren deshalb manchmal beide
  // genau 1 Schar; mehr als der Verlierer verliert der Sieger nie. Abrunden verschöbe große Schlachten (gemessen).
  // Partner: Der Fall kommt vor — wer die Rundung ändert, sieht das hier und muss die Entscheidung erneuern.
  const klein = erstelleZufall(7);
  let kleinGleich = 0; let kleinFalsch = 0;
  for (let i = 0; i < 20000; i++) {
    const e = kaempfe(klein, 200, 0, 200, 0);
    if (e.verlustSieger === e.verlustVerlierer) kleinGleich++;
    if (e.verlustSieger > e.verlustVerlierer || (e.verlustSieger === e.verlustVerlierer && e.verlustVerlierer !== SCHAR_MANN)) kleinFalsch++;
  }
  pruefe('200 gegen 200: Gleichstand nur mit genau 1 Schar je Seite (Rundung der halben Schar bleibt, Entscheidung 10)',
    kleinGleich > 0 && kleinFalsch === 0, `${kleinGleich}/20000 gleich, ${kleinFalsch} falsch; im Raster ${gleich}/${n}`);
}

// ── 2. kaempfe deterministisch ─────
{
  const folge = (s) => { const zf = erstelleZufall(s); const r = []; for (let i = 0; i < 50; i++) r.push(JSON.stringify(kaempfe(zf, 1500, 0, 1400, 20))); return r.join(); };
  const a = folge(1200);
  pruefe('gleicher Startwert → gleiche 50 Schlachten', a === folge(1200));
  const anders = [1, 2, 3, 4, 5].filter((s) => folge(1200 + s) !== a).length;
  pruefe('anderer Startwert → anderer Ausgang (mindestens 4 von 5 Startwerten)', anders >= 4, `${anders}/5`);
}

// ── 3. Begegnung: aneinander vorbeiziehen ─────
/** Zwei Zeilen Land (y, y + 2) über `laenge` Zellen ab x0? WARUM 2 Zeilen Abstand: 22 km < 25 km Radius, aber Anfang/Ende je 32 km. */
function zweiZeilen(x0, y, laenge) {
  for (let i = 0; i < laenge; i++) for (const dy of [0, 2]) if (!karte.land[(y + dy) * karte.breite + x0 + i]) return false;
  return true;
}
const welt = (c) => karte.zelleZuWelt(c);
/** Kürzeste Annäherung zweier gleichförmiger Tagesstrecken (Gleitkomma, unabhängig von der Sim). @returns {number} km */
function annaeherung(a0, a1, b0, b1) {
  const [p, q, r, s] = [welt(a0), welt(a1), welt(b0), welt(b1)];
  const px = p.x - r.x; const pz = p.z - r.z;
  const vx = q.x - p.x - (s.x - r.x); const vz = q.z - p.z - (s.z - r.z);
  const vv = vx * vx + vz * vz;
  const t = vv ? Math.min(1, Math.max(0, -(px * vx + pz * vz) / vv)) : 0;
  return Math.hypot(px + t * vx, pz + t * vz);
}
/**
 * MESSAUFBAU: A zieht in Reihe y ab x0 + 6 nach Osten, B in Reihe y + 2 ab x0 + 6 + versatz nach Westen (je 10 Zellen,
 * alle in [x0, x0 + laenge)).
 */
function vorbei(mitKrieg, x0, y, versatz, laenge) {
  const z = neuerZustand(karte, FR);
  if (mitKrieg) krieg(z, FR, EN);
  const B = karte.breite;
  const pa = []; const pb = [];
  const n = laenge - 6;
  for (let i = 0; i < n; i++) pa.push(y * B + x0 + 6 + i);
  for (let i = 0; i < n; i++) pb.push((y + 2) * B + x0 + 6 + versatz - i);
  const a = neuesHeer(z, FR, 1500, -1, -1, marsch(pa));
  const b = neuesHeer(z, EN, 1500, -1, -1, marsch(pb));
  const start = [a.marsch.pfad[0], b.marsch.pfad[0]];
  tick(z, karte);
  return { z, a: a.id, b: b.id, start };
}
let vorbeiFall = null;
for (let y = 200; y < karte.hoehe - 2 && !vorbeiFall; y += 3) {
  for (let x0 = 100; x0 < karte.breite - 20 && !vorbeiFall; x0 += 5) {
    if (!zweiZeilen(x0, y, 16)) continue;
    const ohne = vorbei(false, x0, y, 3, 16);
    const za = ohne.z.heere.find((h) => h.id === ohne.a).marsch;
    const zb = ohne.z.heere.find((h) => h.id === ohne.b).marsch;
    const ea = za.pfad[za.schritt]; const eb = zb.pfad[zb.schritt];
    const dStart = Math.hypot(welt(ohne.start[0]).x - welt(ohne.start[1]).x, welt(ohne.start[0]).z - welt(ohne.start[1]).z);
    const dEnde = Math.hypot(welt(ea).x - welt(eb).x, welt(ea).z - welt(eb).z);
    const dMin = annaeherung(ohne.start[0], ea, ohne.start[1], eb);
    if (dStart > RADIUS_KM + 1 && dEnde > RADIUS_KM + 1 && dMin < RADIUS_KM - 1) vorbeiFall = { x0, y, dStart, dEnde, dMin };
  }
}
pruefe('Messaufbau: zwei Heere, die sich am Tagesanfang und -ende > 25 km fern sind und dazwischen < 25 km nah', !!vorbeiFall,
  vorbeiFall ? `Anfang ${vorbeiFall.dStart.toFixed(1)} km, Ende ${vorbeiFall.dEnde.toFixed(1)} km, nächste ${vorbeiFall.dMin.toFixed(1)} km` : 'keiner');
if (vorbeiFall) {
  const v = vorbei(true, vorbeiFall.x0, vorbeiFall.y, 3, 16);
  pruefe('aneinander vorbeiziehende Feinde kämpfen (kürzeste Annäherung, nicht nur Tagesende)', schlachtMit(v.z, v.a, 0).length === 1,
    `${schlachtMit(v.z, v.a, 0).length} Schlachten`);
  const ohneKrieg = vorbei(false, vorbeiFall.x0, vorbeiFall.y, 3, 16);
  pruefe('Partner: ohne Krieg keine Schlacht, Zufall unberührt', !ohneKrieg.z.meldungen.some((m) => m.art === 'SCHLACHT')
    && ohneKrieg.z.zufall.stand === neuerZustand(karte, FR).zufall.stand);
}

// ── 4. Schlacht im Tick: Verluste, Rückzug, Schutzzeit, Auflösen ─────
const WESSEX = regionNamens('Wessex');
const feldWessex = feld(karte, WESSEX, 3);
/** EN-Lager in Wessex, ein FR-Heer zieht eine Zelle daneben ins Lager (MESSAUFBAU). */
function lagerSchlacht(startwert, frMann, enMann) {
  const z = neuerZustand(karte, FR, startwert);
  krieg(z, FR, EN);
  const en = neuesHeer(z, EN, enMann, -1, feldWessex, null);
  const fr = neuesHeer(z, FR, frMann, -1, -1, marsch([feldWessex + 2, feldWessex + 1]));
  return { z, en, fr };
}
{
  let fall = null;
  for (let s = 1; s <= 20 && !fall; s++) {
    const { z, en, fr } = lagerSchlacht(s, 1500, 1500);
    const vorher = { en: en.staerke, fr: fr.staerke };
    tick(z, karte);
    const m = z.meldungen.find((x) => x.art === 'SCHLACHT');
    const verlierer = m && z.heere.find((h) => h.id === m.verliererHeer);
    if (m && verlierer) fall = { z, m, verlierer, vorher, s };
  }
  pruefe('Schlacht mit Rückzug gefunden (Startwerte 1–20)', !!fall, fall ? `Startwert ${fall.s}` : '');
  if (fall) {
    const { z, m, verlierer, vorher } = fall;
    const sieger = z.heere.find((h) => h.id === m.siegerHeer);
    const vorS = m.sieger === FR ? vorher.fr : vorher.en;
    const vorV = m.verlierer === FR ? vorher.fr : vorher.en;
    pruefe('Schlacht: Sieger verliert weniger als der Verlierer, beide in Scharen, gebucht wie gemeldet',
      m.siegerVerlust < m.verliererVerlust && m.siegerVerlust % SCHAR_MANN === 0 && m.verliererVerlust % SCHAR_MANN === 0
      && sieger.staerke === vorS - m.siegerVerlust && verlierer.staerke === vorV - m.verliererVerlust, JSON.stringify(m));
    pruefe('Rückzug: Verlierer ≥ 300 Mann marschiert, schutzBis = Tag + 5, nicht aufgelöst', !m.aufgeloest && !!verlierer.marsch
      && verlierer.staerke >= SCHLACHT.aufloesenUnterMann && verlierer.schutzBis === z.tag + SCHLACHT.schutzTage
      && heerInfo(z, karte, verlierer.id).schutzBis === verlierer.schutzBis, `schutzBis ${verlierer.schutzBis}, Tag ${z.tag}`);
    const ziel = verlierer.marsch.pfad.at(-1);
    pruefe('Rückzug zur eigenen, nicht belagerten Holding', z.besitz[karte.region[ziel]] === verlierer.reich
      && karte.regionen[karte.region[ziel]].zelle === ziel);
    // Schutzzeit: jeden Tag steht ein frisches Feindheer AUF seiner Zelle (MESSAUFBAU) — trotzdem keine Schlacht
    const tagSchlacht = z.tag;
    let geschuetzt = 0; let danach = -1;
    for (let t = 0; t < SCHLACHT.schutzTage + 1; t++) {
      const h = z.heere.find((x) => x.id === verlierer.id);
      if (!h || !h.marsch) break;
      const c = h.marsch.pfad[h.marsch.schritt];
      if (karte.land[c] && !z.heere.some((x) => x.reich === m.sieger && x.lager === c)) neuesHeer(z, m.sieger, 2000, -1, c, null);
      const imSchutz = z.tag + 1 <= h.schutzBis;
      tick(z, karte);
      if (imSchutz) { geschuetzt++; if (schlachtMit(z, verlierer.id, z.tag).length) danach = -2; }
      else if (danach === -1) danach = schlachtMit(z, verlierer.id, z.tag).length;
    }
    pruefe('Schutzzeit: in den 5 Tagen nach der Schlacht keine zweite Schlacht, obwohl ein Feind auf der Zelle steht',
      geschuetzt >= 3 && danach !== -2, `${geschuetzt} geschützte Tage geprüft, Schlacht ab Tag ${tagSchlacht}`);
    if (danach >= 0) pruefe('Partner: am Tag nach schutzBis kämpft er wieder', danach === 1);
  }
}
{
  const { z, en } = lagerSchlacht(3, 3000, 300);
  tick(z, karte);
  const m = z.meldungen.find((x) => x.art === 'SCHLACHT');
  pruefe('< 300 Mann nach der Schlacht → aufgelöst (Heer weg, Meldung aufgeloest)', !!m && m.verliererHeer === en.id && m.aufgeloest === true
    && !z.heere.some((h) => h.id === en.id), JSON.stringify(m));
}

// ── 5. Garnisonen kämpfen nicht im Feld ─────
{
  const LONDON = regionNamens('Middlesex');
  const z = neuerZustand(karte, FR);
  krieg(z, FR, EN);
  const garnison = z.heere.find((h) => h.region === LONDON.id);
  const nah = [1, 2].map((d) => feld(karte, LONDON, d)).find((c) => c >= 0 && c !== belagerungsZelle(karte, LONDON.id));
  neuesHeer(z, FR, 1000, -1, nah, null); // MESSAUFBAU: FR-Lager neben London, nicht auf der Belagerungszelle
  const d = Math.hypot(welt(nah).x - welt(LONDON.zelle).x, welt(nah).z - welt(LONDON.zelle).z);
  const vorher = garnison.staerke;
  for (let t = 0; t < 3; t++) tick(z, karte);
  pruefe('Garnison kämpft nicht gegen ein Feindlager in 25 km (keine Schlacht, Stärke gleich)', d <= RADIUS_KM
    && !z.meldungen.some((m) => m.art === 'SCHLACHT') && garnison.staerke === vorher && z.heere.includes(garnison), `${d.toFixed(1)} km`);
  const daneben = [1, -1, karte.breite, -karte.breite].map((d) => nah + d)
    .find((c) => karte.land[c] && c !== LONDON.zelle && !z.heere.some((h) => h.lager === c));
  neuesHeer(z, EN, 500, -1, daneben, null); // MESSAUFBAU
  tick(z, karte);
  pruefe('Partner: ein englisches Feldlager daneben kämpft sofort', z.meldungen.some((m) => m.art === 'SCHLACHT'));
}

// ── 6. Abfragen und Vorschau ziehen nie Zufall ─────
{
  const z = neuerZustand(karte, FR, 99);
  krieg(z, FR, EN);
  const paris = z.heere.find((h) => h.reich === FR);
  const lon = z.reiche[EN].hauptstadt;
  neuesHeer(z, EN, 800, -1, feldWessex, null);
  const fr = neuesHeer(z, FR, 900, -1, -1, marsch([feldWessex + 2, feldWessex + 1]));
  const vorher = summe(z);
  const stand = z.zufall.stand;
  const ziele = [karte.regionen[lon].zelle, feldWessex, feldWessex + 1, karte.regionen[z.reiche[BAYERN].hauptstadt].zelle];
  for (const zelle of ziele) {
    marschVorschau(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: paris.id, zelle });
    befehlPruefen(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: fr.id, zelle, anhaengen: true });
  }
  for (const h of z.heere) heerInfo(z, karte, h.id);
  heereAnsicht(z, karte); begehbarAnsicht(z); belagerungenAnsicht(z); kriegsLage(z, FR);
  for (const r of karte.reiche) diplomatie(z, karte, FR, r.id);
  for (const r of karte.regionen) { belagerungInfo(z, karte, r.id); eingliederungInfo(z, karte, r.id); }
  for (const m of z.meldungen) meldungText(z, karte, m);
  for (const r of karte.reiche) bilanzReich(z, karte, r.id);
  pruefe('Abfragen, Vorschau und Prüfen ändern weder Zufall noch Spielstand', z.zufall.stand === stand && summe(z) === vorher);
  tick(z, karte);
  pruefe('Partner: der nächste Tick zieht (Schlacht in Wessex)', z.zufall.stand !== stand && z.meldungen.some((m) => m.art === 'SCHLACHT'));
}

const ms = performance.now() - t0;
console.log(`  krieg: ${ms.toFixed(0)} ms (Karte eingeschlossen)`);
bericht('krieg');
