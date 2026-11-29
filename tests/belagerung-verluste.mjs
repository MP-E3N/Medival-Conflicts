/**
 * belagerung-verluste.mjs — Tests Runde 7: Verluste beim Belagern (Entscheidung 1) und Desertion (Entscheidung 3).
 *
 * ZWECK:  Mit der ECHTEN Sim (neuerZustand → befehl → tick): Desertiert der Belagerer am Monatsende, endet seine
 *         Belagerung am selben Tag (vorher stand einen Tag „Belagert von … 0 Mann“). Das Verlustkonto trifft die Fälle
 *         der Messtabelle exakt; Auflösung des Belagerers, leere Garnison, JSON-Rundlauf mitten in der Belagerung.
 * REGEL:  Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert.
 * DEBUG:  `node tests/belagerung-verluste.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { belagererVon } from '../src/sim/belagerung.js';
import { neuesHeer } from '../src/sim/heere.js';
import { belagerungInfo } from '../src/sim/abfragen-krieg.js';
import { SCHAR_MANN } from '../data/heere.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { pruefe, bericht } from './hilfen.mjs';
import { messGold, klon } from './wirtschaftslauf.mjs';
import { pruefsumme } from '../src/kern/pruefsumme.js';

const t0 = performance.now();
const karte = erstelleKarte();
const reich = (s) => karte.reiche.find((r) => r.schluessel === s).id;
const FR = reich('frankreich');
const EN = reich('england');
const NORMANDIE = karte.regionen.find((r) => r.name === 'Normandie');
const MAX_TAGE = 400;
const garnisonVon = (z, r) => z.heere.find((h) => h.region === r);

/** Tickt, bis fertig(z) gilt (höchstens MAX_TAGE). @returns {boolean} erreicht */
function tickeBis(z, fertig) {
  for (let t = 0; t < MAX_TAGE && !fertig(z); t++) tick(z, karte);
  return fertig(z);
}

/** Frankreich im Krieg mit England; `anzahl` Mann aus Paris ziehen vor die Burg der Normandie, bis die Belagerung läuft. */
function belagereNormandie(anzahl, startwert = 1) {
  const z = neuerZustand(karte, FR, startwert);
  befehl(z, karte, { art: 'KRIEG_ERKLAEREN', reich: FR, gegner: EN });
  const paris = garnisonVon(z, z.reiche[FR].hauptstadt);
  const r = befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: paris.id, zelle: NORMANDIE.zelle, anzahl });
  const laeuft = tickeBis(z, (x) => x.holdings[NORMANDIE.id].belagerung !== null);
  return { z, heer: r.heer, laeuft };
}

/** Alle Regionen mit Belagerung, aber ohne Belagerer (darf es am Tagesende nie geben). */
const ohneBelagerer = (z) => z.holdings.flatMap((h, r) => (h.belagerung && !belagererVon(z, karte, r) ? [r] : []));

// ── 1. Desertion am Monatsende löst den Belagerer auf → Belagerung endet am selben Tag ─────
{
  const { z, heer, laeuft } = belagereNormandie(SCHAR_MANN);
  // MESSAUFBAU: Frankreich verschuldet sich, damit am nächsten Monatsende desertiert wird (eine Schar → aufgelöst)
  messGold(z, FR, -z.reiche[FR].gold - 1000);
  const monatsende = tickeBis(z, (x) => x.tag % TAGE_PRO_MONAT === 0);
  const auf = z.meldungen.filter((m) => m.art === 'BELAGERUNG_AUF' && m.region === NORMANDIE.id && m.tag === z.tag);
  pruefe('Desertion am Monatsende: Belagerer weg, Belagerung am selben Tagesende aufgehoben (BELAGERUNG_AUF)',
    laeuft && monatsende && !z.heere.some((h) => h.id === heer) && z.holdings[NORMANDIE.id].belagerung === null
    && belagerungInfo(z, karte, NORMANDIE.id) === null && auf.length === 1,
    `Tag ${z.tag}, Belagerung ${JSON.stringify(z.holdings[NORMANDIE.id].belagerung)}, Meldungen ${auf.length}`);
  pruefe('kein Tagesende mit Belagerung ohne Belagerer (Desertion)', ohneBelagerer(z).length === 0, ohneBelagerer(z).join());
}

// ── 2. Verlustkonto: die Fälle der Messtabelle (data/krieg.js, BELAGERUNG) exakt ─────

/**
 * `a` Mann belagern die Normandie mit `g` Mann Garnison, `tage` Belagerungstage lang (Sturm verschoben).
 * @returns {{ z: object, heer: object, dauer: number, b: object, vorher: object }}
 */
function belagereMit(a, g, { verschieben = true, startwert = 1 } = {}) {
  const z = neuerZustand(karte, FR, startwert);
  // MESSAUFBAU: genug Gold für beide Reiche (keine Desertion), Garnison der Normandie auf g Mann
  messGold(z, FR, 100000);
  messGold(z, EN, 100000);
  const da = garnisonVon(z, NORMANDIE.id);
  if (da && g > 0) da.staerke = g;
  else if (g > 0) neuesHeer(z, EN, g, NORMANDIE.id, -1, null);
  befehl(z, karte, { art: 'KRIEG_ERKLAEREN', reich: FR, gegner: EN });
  const paris = garnisonVon(z, z.reiche[FR].hauptstadt);
  const r = befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: paris.id, zelle: NORMANDIE.zelle, anzahl: SCHAR_MANN });
  tickeBis(z, (x) => x.holdings[NORMANDIE.id].belagerung !== null);
  const b = z.holdings[NORMANDIE.id].belagerung;
  const heer = z.heere.find((h) => h.id === r.heer);
  heer.staerke = a; // MESSAUFBAU: Stärke des Belagerers am ersten Tag (noch kein Verlust)
  const dauer = b.fertigTag - b.startTag;
  const vorher = { ...b };
  if (verschieben) b.fertigTag += MAX_TAGE; // MESSAUFBAU: Sturm verschoben, um nur die Verluste zu messen
  return { z, heer, dauer, b, vorher };
}

const FAELLE = [
  // [Belagerer, Garnison, Tage, Belagerer danach, Garnison danach] — Messtabelle Frühwarnung Runde 7
  [1000, 0, 30, 900, 0], [1500, 700, 58, 1200, 600], [2000, 700, 58, 1500, 600], [300, 0, 30, 300, 0],
  [300, 100, 34, 300, 100], [5000, 1500, 90, 3200, 1200],
];
for (const [a, g, tage, a2, g2] of FAELLE) {
  const { z, heer, dauer, b, vorher } = belagereMit(a, g);
  for (let t = 0; t < tage; t++) tick(z, karte);
  const gar = garnisonVon(z, NORMANDIE.id);
  const info = belagerungInfo(z, karte, NORMANDIE.id);
  const gNach = gar ? gar.staerke : 0;
  pruefe(`${a} gegen ${g} (${tage} Tage): Belagerer ${a2}, Garnison ${g2}, Summen = Abnahme, Konto 0–999`,
    dauer === tage && vorher.kontoBelagerer === 0 && vorher.verlustGarnison === 0 && heer.staerke === a2 && gNach === g2
    && b.verlustBelagerer === a - a2 && b.verlustGarnison === g - g2 && info?.verlustBelagerer === a - a2
    && info.verlustGarnison === g - g2 && [b.kontoBelagerer, b.kontoGarnison].every((k) => Number.isInteger(k) && k >= 0 && k < 1000),
    JSON.stringify({ dauer, staerke: heer.staerke, garnison: gNach, b }));
}

// ── 3. Belagerer nach einem Verlust unter aufloesenUnterMann → aufgelöst, Belagerung im selben Schritt weg ─────
{
  const { z, heer } = belagereMit(2 * SCHAR_MANN, 700);
  const klein = { ...z.holdings[NORMANDIE.id].belagerung };
  let tage = 0;
  while (z.heere.includes(heer) && tage < MAX_TAGE) { tick(z, karte); tage++; }
  const auf = z.meldungen.filter((m) => m.art === 'BELAGERUNG_AUF' && m.region === NORMANDIE.id && m.tag === z.tag);
  // 2 Scharen × 5 ‰ = 10 je Tag → nach 100 Tagen die erste Schar, dann unter 300 → aufgelöst
  pruefe('200 Mann: am ersten Verlusttag (Tag 100) aufgelöst, Belagerung am selben Tag weg (BELAGERUNG_AUF)',
    klein.reich === FR && tage === 100 && z.holdings[NORMANDIE.id].belagerung === null && auf.length === 1
    && ohneBelagerer(z).length === 0, `nach ${tage} Tagen, Meldungen ${auf.length}`);
}

// ── 4. Garnison auf 0 → entfernt, die Burg fällt am Sturmtag kampflos ─────
{
  const { z, b } = belagereMit(5000, SCHAR_MANN);
  let tage = 0;
  while (garnisonVon(z, NORMANDIE.id) && tage < MAX_TAGE) { tick(z, karte); tage++; }
  const leer = !garnisonVon(z, NORMANDIE.id) && b.verlustGarnison === SCHAR_MANN;
  b.fertigTag = z.tag + 1; // MESSAUFBAU: Sturm morgen
  tick(z, karte);
  const sturm = z.meldungen.filter((m) => m.art === 'STURM' && m.region === NORMANDIE.id);
  pruefe('Garnison 100 Mann: nach 334 Tagen verloren, Burg fällt am Sturmtag kampflos (kein STURM, Besitz Frankreich)',
    leer && tage === 334 && z.besitz[NORMANDIE.id] === FR && sturm.length === 0, `nach ${tage} Tagen, Besitz ${z.besitz[NORMANDIE.id]}`);
}

// ── 5. JSON-Rundlauf mitten in der Belagerung (Konto ≠ 0) → gleicher Spielstand nach dem Sturm ─────
{
  const lauf = (rundlaufTag) => {
    let { z } = belagereMit(1500, 700, { verschieben: false });
    let kontoBeimRundlauf = -1;
    for (let t = 0; t < 70; t++) {
      tick(z, karte);
      if (t === rundlaufTag) {
        kontoBeimRundlauf = z.holdings[NORMANDIE.id].belagerung?.kontoBelagerer ?? -1;
        z = klon(z);
      }
    }
    return { z, kontoBeimRundlauf };
  };
  const A = lauf(-1);
  const B = lauf(20);
  const sturm = A.z.meldungen.filter((m) => m.art === 'STURM' && m.region === NORMANDIE.id);
  pruefe('JSON-Rundlauf an Belagerungstag 21 (Konto > 0) → gleiche Prüfsumme nach dem Sturm',
    B.kontoBeimRundlauf > 0 && sturm.length === 1 && pruefsumme(JSON.stringify(A.z)) === pruefsumme(JSON.stringify(B.z)),
    `Konto ${B.kontoBeimRundlauf}, Stürme ${sturm.length}`);
}

console.log(`  belagerung-verluste: ${(performance.now() - t0).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('belagerung-verluste');
