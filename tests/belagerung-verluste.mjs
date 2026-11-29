/**
 * belagerung-verluste.mjs — Tests Runde 7: Belagerung ohne Belagerer nach der Desertion (Entscheidung 3).
 *
 * ZWECK:  Mit der ECHTEN Sim (neuerZustand → befehl → tick): Desertiert der Belagerer am Monatsende, endet seine
 *         Belagerung am selben Tag (vorher stand einen Tag „Belagert von … 0 Mann“).
 * REGEL:  Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert.
 * DEBUG:  `node tests/belagerung-verluste.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { belagererVon } from '../src/sim/belagerung.js';
import { belagerungInfo } from '../src/sim/abfragen-krieg.js';
import { SCHAR_MANN } from '../data/heere.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { pruefe, bericht } from './hilfen.mjs';
import { messGold } from './wirtschaftslauf.mjs';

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

console.log(`  belagerung-verluste: ${(performance.now() - t0).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('belagerung-verluste');
