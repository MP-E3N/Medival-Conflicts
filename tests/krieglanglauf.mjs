/**
 * krieglanglauf.mjs — Langlauf mit Kriegen (M3, Runde 6): ≥ 1.000 Tage, vier Kriegspaare, Krieg → Frieden →
 *                     Waffenruhe → Krieg, Märsche ins Feindesland, Belagerungen, Schlachten; Invarianten an jedem Tag.
 *
 * ZWECK:  Protokoll Runde 6, Aufgabe 6: Die Orts-Invariante heißt „Ort begehbar“ (Feindesland im Krieg erlaubt),
 *         dazu „Garnison nur in eigener Holding“ (invarianten.mjs, auch in heerlauf/feldlauf). Dazu Kriegsstand,
 *         Belagerung, Meldungen, Kasse, Schlacht-Eigenschaften, Schutzzeit, Garnison nie in Feldschlachten,
 *         einnahmenRegion = Σ ertragPosten. Determinismus mit JSON-Rundlauf mitten im Krieg.
 * REGEL:  Ändert den Spielstand nur über befehl() und tick(). Programm mit eigenem Zufall des Tests (LCG, fester
 *         Startwert — nicht der Zufall der Sim):
 *         - Tag 0 Kaserne in jeder Hauptstadt, danach alle AUSBILDUNG_TAKT Tage Ausbildung (→ Nachschub).
 *         - Jedes Paar erklärt Krieg, sobald erlaubt; nach KRIEGS_TAGE Tagen Frieden (→ Heimkehr, Waffenruhe, neuer Krieg).
 *         - Alle MARSCH_TAKT Tage (je Heer versetzt) bekommt ein stehendes Heer ein Ziel: im Krieg eine Feindburg
 *           (belagern) oder ein Feld nahe der Feind-Hauptstadt, sonst die eigene Hauptstadt; aus Garnisonen ab
 *           TEILEN_AB Mann zieht die Hälfte.
 *         WARUM wenige feste Ziele (Lernbuch Runde 4): Zufällige Ziele treffen sich nie und kosten Suchzeit; so treffen
 *         sich die Heere der Paare an denselben Burgen → Schlachten, Entsatz, Stürme.
 * DEBUG:  `node tests/krieglanglauf.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { einnahmenRegion, ertragPosten } from '../src/sim/abfragen.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { belagertVon, belagerungsZelle } from '../src/sim/krieg.js';
import { SCHLACHT, KRIEG } from '../data/krieg.js';
import { SCHAR_MANN } from '../data/heere.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { pruefe, bekannt, bericht, feld } from './hilfen.mjs';
import { klon, summeBuch } from './wirtschaftslauf.mjs';
import { pruefeOrte, kriegsFehler } from './invarianten.mjs';

const LAUF_TAGE = 1100;
const PAARE = [['frankreich', 'england'], ['kastilien', 'aragon'], ['staufer', 'bayern'], ['polen', 'boehmen']];
const KRIEGS_TAGE = 150;
const MARSCH_TAKT = 9;
const AUSBILDUNG_TAKT = 30;
const TEILEN_AB = 4 * SCHAR_MANN;
const FELD_ABSTAND = 3;
const SAAT = 5;
const MAX_BEISPIELE = 5;
/** Anteil der Marschbefehle im Krieg, die die eigene Burg verteidigen (Entsatz oder heim) statt anzugreifen. */
const VERTEIDIGEN = 0.4;
const START_MANN = 2400;

const karte = erstelleKarte();
const id = (s) => karte.reiche.find((r) => r.schluessel === s).id;
const paare = PAARE.map(([a, b]) => [id(a), id(b)]);
const gegnerVon = new Map();
for (const [a, b] of paare) { gegnerVon.set(a, b); gegnerVon.set(b, a); }
const summe = (z) => pruefsumme(JSON.stringify(z));

function neueMessung() {
  return { befehle: 0, ok: 0, kriege: 0, frieden: 0, orte: [], krieg: [], kasse: [], schlacht: [], schutz: [], garnison: [],
    posten: [], befundDesertion: [], eingliederungTage: 0, schutzGeprueft: 0, schutzTage: 0, belagererBleiben: 0, arten: {} };
}

/** Ziele eines Reichs im Krieg: Feindburgen und ein Feld nahe der Feind-Hauptstadt. */
function feindZiele(z, gegner) {
  const ziele = [];
  for (const reg of karte.regionen) if (z.besitz[reg.id] === gegner) ziele.push(reg.zelle);
  const h = z.reiche[gegner].hauptstadt;
  if (h >= 0) ziele.push(feld(karte, karte.regionen[h], FELD_ABSTAND));
  return ziele;
}

/** Verteidigen: zur Belagerungszelle der ersten eigenen belagerten Burg (Entsatz), sonst heim in die Hauptstadt. */
function belagerungsZelleOderBurg(z, reich) {
  const r = z.holdings.findIndex((h, i) => h.belagerung && z.besitz[i] === reich);
  return r >= 0 ? belagerungsZelle(karte, r) : karte.regionen[z.reiche[reich].hauptstadt].zelle;
}

/** @param {{ tage: number, rundlaufTag?: number, messen?: boolean }} o */
export function kriegLanglauf({ tage, rundlaufTag = -1, messen = true }) {
  const t0 = performance.now();
  const m = neueMessung();
  let z = neuerZustand(karte, paare[0][0]);
  let s = SAAT;
  const zufall = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const notiere = (liste, t) => { if (liste.length < MAX_BEISPIELE) liste.push(t); };
  const tu = (b) => { const r = befehl(z, karte, b); m.befehle++; if (r.ok) m.ok++; return r; };
  let gold = z.reiche.map(() => 0); // der erste Monat enthält die Startbuchung
  // MESSAUFBAU: große Startheere der Teilnehmer, damit Verlierer ≥ 300 Mann behalten (Rückzug, Schutzzeit, Entsatz)
  for (const h of z.heere) if (gegnerVon.has(h.reich)) h.staerke = START_MANN;

  function befehleDesTags() {
    for (const [a, b] of paare) {
      const k = z.kriege.find((x) => x.a === Math.min(a, b) && x.b === Math.max(a, b));
      if (!k && !befehlPruefen(z, karte, { art: 'KRIEG_ERKLAEREN', reich: a, gegner: b })) { tu({ art: 'KRIEG_ERKLAEREN', reich: a, gegner: b }); m.kriege++; }
      else if (k && z.tag - k.seitTag >= KRIEGS_TAGE && tu({ art: 'FRIEDEN', reich: b, gegner: a }).ok) m.frieden++;
    }
    for (const r of gegnerVon.keys()) {
      const h = z.reiche[r].hauptstadt;
      if (h < 0) continue;
      if (z.tag === 0) tu({ art: 'BAUEN', reich: r, region: h, gebaeude: 'kaserne' });
      if ((z.tag + r) % AUSBILDUNG_TAKT === 0) tu({ art: 'AUSBILDEN', reich: r, region: h, anzahl: 3 * SCHAR_MANN });
    }
    for (const heer of [...z.heere]) {
      const g = gegnerVon.get(heer.reich);
      if (g === undefined || heer.marsch || (z.tag + heer.id) % MARSCH_TAKT !== 0) continue;
      if (belagertVon(z, karte, heer) >= 0) { m.belagererBleiben++; continue; } // Belagerer bleiben bis zum Sturm
      const imKrieg = z.kriege.some((k) => (k.a === heer.reich && k.b === g) || (k.b === heer.reich && k.a === g));
      const h = z.reiche[heer.reich].hauptstadt;
      let ziel;
      if (imKrieg && zufall() < VERTEIDIGEN && h >= 0) ziel = heer.region === h ? -1 : belagerungsZelleOderBurg(z, heer.reich);
      else if (imKrieg) { const ziele = feindZiele(z, g); ziel = ziele[Math.floor(zufall() * ziele.length)]; }
      else if (h >= 0 && heer.region !== h) ziel = karte.regionen[h].zelle;
      if (ziel === undefined || ziel < 0) continue;
      const teilen = heer.region >= 0;
      if (teilen && heer.staerke < TEILEN_AB) continue; // kleine Garnisonen bleiben (→ Sturm statt kampfloser Einnahme)
      tu({ art: 'MARSCHIEREN', reich: heer.reich, heer: heer.id, zelle: ziel, anzahl: teilen ? Math.floor(heer.staerke / 2 / SCHAR_MANN) * SCHAR_MANN : undefined });
    }
  }

  function pruefeTag(vor) {
    pruefeOrte(z, karte, (t) => notiere(m.orte, t));
    for (const f of kriegsFehler(z, karte)) {
      // BEFUND (bekannt): Desertion nach der Monatsbuchung entfernt einen Belagerer, die Belagerung bleibt bis zum nächsten Tick
      if (z.tag % TAGE_PRO_MONAT === 0 && f.endsWith('ohne Belagerer')) notiere(m.befundDesertion, `Tag ${z.tag}: ${f}`);
      else notiere(m.krieg, `Tag ${z.tag}: ${f}`);
    }
    for (const x of z.meldungen) {
      if (x.nr <= vor.nr) continue;
      m.arten[x.art] = (m.arten[x.art] ?? 0) + 1;
      if (x.art !== 'SCHLACHT') continue;
      const weg = !z.heere.some((h) => h.id === x.verliererHeer);
      if (x.siegerVerlust > x.verliererVerlust || x.siegerVerlust % SCHAR_MANN || x.verliererVerlust % SCHAR_MANN || x.aufgeloest !== weg) {
        notiere(m.schlacht, `Tag ${z.tag}: ${JSON.stringify(x)}`);
      }
      for (const hid of [x.siegerHeer, x.verliererHeer]) {
        if (vor.schutz.has(hid)) { m.schutzGeprueft++; if (vor.schutz.get(hid) >= z.tag) notiere(m.schutz, `Tag ${z.tag} Heer ${hid}`); }
        if (vor.garnison.has(hid)) notiere(m.garnison, `Tag ${z.tag} Heer ${hid}`);
      }
    }
    z.holdings.forEach((h, r) => {
      if (!h.eingliederung) return;
      m.eingliederungTage++;
      if (einnahmenRegion(z, karte, r) !== ertragPosten(z, karte, r).reduce((a, p) => a + p.betrag, 0)) notiere(m.posten, `Tag ${z.tag} Region ${r}`);
    });
    if (z.tag % TAGE_PRO_MONAT === 0) {
      z.reiche.forEach((k, r) => {
        if (k.gold !== summeBuch(k.buch.gesamt) || k.gold - gold[r] !== summeBuch(k.buch.vormonat)) notiere(m.kasse, `Tag ${z.tag} Reich ${r}`);
      });
      gold = z.reiche.map((k) => k.gold);
    }
  }

  for (let t = 0; t < tage; t++) {
    befehleDesTags();
    if (z.tag === rundlaufTag) z = klon(z);
    const vor = messen ? {
      nr: z.naechsteMeldungNr - 1,
      schutz: new Map(z.heere.filter((h) => h.schutzBis >= 0).map((h) => [h.id, h.schutzBis])),
      garnison: new Set(z.heere.filter((h) => h.region >= 0).map((h) => h.id)),
    } : null;
    if (vor && z.heere.some((h) => h.schutzBis > z.tag && h.region < 0)) m.schutzTage++;
    tick(z, karte);
    if (vor) pruefeTag(vor);
  }
  return { z, m, ms: performance.now() - t0 };
}

const A = kriegLanglauf({ tage: LAUF_TAGE });
const { m } = A;
const B = kriegLanglauf({ tage: LAUF_TAGE, rundlaufTag: Math.floor(LAUF_TAGE / 3), messen: false });
console.log(`  Kriegslauf ${LAUF_TAGE} Tage, ${paare.length} Paare: ${A.ms.toFixed(0)} ms gemessen, ${B.ms.toFixed(0)} ms ohne · ${m.befehle} Befehle (${m.ok} ok)`);
console.log(`  Kriege ${m.kriege}, Frieden ${m.frieden}, Meldungen ${JSON.stringify(m.arten)}, Eingliederungs-Tage ${m.eingliederungTage}, Tage mit geschütztem Heer ${m.schutzTage}, Schutz-Fälle in Schlachten ${m.schutzGeprueft}`);
const a = m.arten;
pruefe('Partner: Kriege, Frieden, Schlachten, Belagerungen, Stürme, Einnahmen, Heimkehr, aufgehobene Belagerungen kommen vor',
  m.kriege >= 6 && m.frieden >= 4 && a.SCHLACHT >= 5 && a.BELAGERUNG >= 5 && a.STURM >= 1 && a.EINNAHME >= 2 && a.HEIMKEHR >= 1
  && a.BELAGERUNG_AUF >= 1 && m.eingliederungTage > 0 && m.schutzTage > 0);
pruefe(`Langlauf ≥ 1.000 Tage: Ort begehbar, Garnison nur in eigener Holding (0 Verstöße)`, A.z.tag >= 1000 && m.orte.length === 0, m.orte.join(' | '));
pruefe('Kriegsstand, Belagerungen, Eingliederungen, Hauptstädte, Meldungen stimmig (0 Verstöße)', m.krieg.length === 0, m.krieg.join(' | '));
pruefe('Kasse = Kassenbuch an jedem Monatsende (mit Eingliederung)', m.kasse.length === 0, m.kasse.join(' | '));
pruefe('jede Schlacht: Sieger verliert nicht mehr, Scharen, aufgeloest ⇔ Heer weg', a.SCHLACHT > 0 && m.schlacht.length === 0, m.schlacht.join(' | '));
pruefe('keine Schlacht eines geschützten Heers (schutzBis ≥ Tag) und nie eine Garnison im Feld', m.schutz.length === 0 && m.garnison.length === 0,
  [...m.schutz, ...m.garnison].join(' | '));
pruefe('einnahmenRegion = Σ ertragPosten an jedem Eingliederungs-Tag jeder Region', m.eingliederungTage > 0 && m.posten.length === 0, m.posten.join(' | '));
pruefe('deterministisch: zweiter Lauf mit JSON-Rundlauf mitten im Krieg → gleiche Prüfsumme', summe(A.z) === summe(B.z));

// Selbsttest der Orts-Invariante (Mutationsprobe im Test): Die Sim schützt „Garnison nur in eigener Holding“ doppelt
// (Sturm entfernt die Garnison, Heimkehr danach) — eine Mutation an EINER Stelle bleibt deshalb grün. Hier wird der
// verbotene Zustand gebaut und muss gemeldet werden.
{
  const meldet = (aendere, text) => {
    const p = klon(A.z);
    aendere(p);
    const f = [];
    pruefeOrte(p, karte, (t) => f.push(t));
    return f.some((t) => t.includes(text));
  };
  const g = A.z.heere.find((h) => h.region >= 0);
  const fremd = A.z.besitz.findIndex((b) => b !== g.reich && !gegnerVon.has(b));
  pruefe('Selbsttest: Garnison in fremder Holding, Lager im Land Dritter, Lager auf einem Hauptort werden gemeldet',
    meldet((p) => { p.besitz[g.region] = p.besitz[fremd]; }, 'Garnison nicht in eigener Holding')
    && meldet((p) => { const h = p.heere.find((x) => x.id === g.id); h.region = -1; h.lager = feld(karte, karte.regionen[fremd], 2); }, 'nicht begehbarem Land')
    && meldet((p) => { const h = p.heere.find((x) => x.id === g.id); h.region = -1; h.lager = karte.regionen[fremd].zelle; }, 'Hauptort'));
}
bekannt('BEFUND tick.js:44 (desertiere nach belagerungen): Belagerung endet, wenn der Belagerer desertiert — nicht erst am Folgetag',
  m.befundDesertion.length === 0, m.befundDesertion.join(' | '));
bericht('krieglanglauf');
