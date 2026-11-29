/**
 * krieg-erreichbar.mjs — Tests M3 (Runde 6): vorgemerkte Erreichbarkeit (erreichbar.js).
 *
 * ZWECK:  „Komponente verschieden ⇒ sucheWeg null“ über Zufallspaare, KEIN_WEG < 2 ms nach der Vormerkung (Median, über
 *         den echten Befehl), Schlüssel = Maske (ein neuer Krieg öffnet den Weg, der Frieden schließt ihn wieder).
 * REGEL:  Protokoll Runde 6, Entscheidungen 2, 10 und 12. Die Paare zieht der Test mit eigenem Zufall (LCG) aus den
 *         begehbaren Landzellen nach der Test-Regel (invarianten.mjs), nicht nach der Regel der Sim.
 * DEBUG:  `node tests/krieg-erreichbar.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { begehbareRegionen, belagerungsZelle } from '../src/sim/krieg.js';
import { erreichbar } from '../src/sim/erreichbar.js';
import { sucheWeg } from '../src/sim/wege.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { KRIEG } from '../data/krieg.js';
import { pruefe, bericht } from './hilfen.mjs';
import { begehbarImTest } from './invarianten.mjs';

const t0 = performance.now();
const karte = erstelleKarte();
const summe = (z) => pruefsumme(JSON.stringify(z));
const reich = (s) => karte.reiche.find((r) => r.schluessel === s).id;
const FR = reich('frankreich');
const EN = reich('england');
const BAYERN = reich('bayern');
const STAUFER = reich('staufer');
const krieg = (z, a, b) => befehl(z, karte, { art: 'KRIEG_ERKLAEREN', reich: a, gegner: b });

{
  // Zufallspaare: Komponente verschieden (erreichbar false) ⇒ sucheWeg null
  const z = neuerZustand(karte, FR);
  krieg(z, FR, BAYERN); krieg(z, EN, BAYERN); krieg(z, reich('oesterreich'), reich('ungarn'));
  let s = 4711;
  const lcg = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const reiche = [FR, EN, BAYERN, reich('oesterreich'), reich('ungarn'), reich('boehmen')];
  // Je Reich die begehbaren Landzellen (Test-Regel, nicht die der Sim); Paare nur daraus
  const begehbar = reiche.map((r) => {
    const geht = begehbarImTest(z, karte, r);
    const liste = [];
    for (let c = 0; c < karte.land.length; c++) if (karte.land[c] && geht(c)) liste.push(c);
    return liste;
  });
  let verschieden = 0; let gleich = 0; let gleichMitWeg = 0; const falsch = [];
  const tz = performance.now();
  for (let i = 0; i < 400 && (verschieden < 12 || gleich < 12); i++) {
    const r = reiche[i % reiche.length];
    const maske = begehbareRegionen(z, r);
    const liste = begehbar[i % reiche.length];
    const a = liste[Math.floor(lcg() * liste.length)];
    const b = liste[Math.floor(lcg() * liste.length)];
    if (a === b) continue;
    if (!erreichbar(karte, maske, a, b)) {
      if (verschieden >= 12) continue;
      verschieden++;
      if (sucheWeg(z, karte, r, a, b, maske) !== null) falsch.push(`${r}: ${a} → ${b}`);
    } else if (gleich < 12) {
      gleich++;
      if (sucheWeg(z, karte, r, a, b, maske) !== null) gleichMitWeg++;
    }
  }
  pruefe('Zufallspaare: Komponente verschieden ⇒ sucheWeg null', verschieden >= 10 && falsch.length === 0,
    `${verschieden} verschieden, ${falsch.length} mit Weg · ${gleich} gleich (davon ${gleichMitWeg} mit Weg) · ${(performance.now() - tz).toFixed(0)} ms`);
  pruefe('Partner: gleiche Komponente hat meist einen Weg', gleich >= 10 && gleichMitWeg >= gleich - 1, `${gleichMitWeg}/${gleich}`);

  // KEIN_WEG nach der Vormerkung: Median < 2 ms über den echten Befehl (verboten → Spielstand gleich)
  const paris = z.heere.find((h) => h.reich === FR).id;
  const b = { art: 'MARSCHIEREN', reich: FR, heer: paris, zelle: karte.regionen[z.reiche[BAYERN].hauptstadt].zelle };
  befehl(z, karte, b);
  const vorher = summe(z);
  const zeiten = [];
  let codes = 0;
  for (let i = 0; i < 21; i++) {
    const t = performance.now();
    const r = befehl(z, karte, b);
    zeiten.push(performance.now() - t);
    if (r.grund?.code === 'KEIN_WEG') codes++;
  }
  zeiten.sort((x, y) => x - y);
  pruefe('KEIN_WEG nach Bayern über befehl(): Median < 2 ms nach der Vormerkung, Spielstand gleich', codes === 21
    && zeiten[10] < 2 && summe(z) === vorher, `Median ${zeiten[10].toFixed(3)} ms, max ${zeiten.at(-1).toFixed(2)} ms`);

  // Schlüssel = Maske: Neuer Krieg mit den Staufern öffnet den Weg nach Bayern. Ein nicht erneuerter Schlüssel
  // (alte Vormerkung) sagte weiter „kein Weg“.
  // Ziel = Belagerungszelle (die Hauptort-Zelle eines Feindes ist nie begehbar, zielVon lenkt dorthin um).
  const pariser = karte.regionen[z.reiche[FR].hauptstadt].zelle;
  const vorBayern = belagerungsZelle(karte, z.reiche[BAYERN].hauptstadt);
  const vorStaufer = erreichbar(karte, begehbareRegionen(z, FR), pariser, vorBayern);
  krieg(z, FR, STAUFER);
  const plan = befehlPruefen(z, karte, b);
  const nachStaufer = erreichbar(karte, begehbareRegionen(z, FR), pariser, vorBayern);
  pruefe('Schlüssel erneuert: nach dem Krieg mit den Staufern ist Bayern erreichbar (vorher nicht), MARSCHIEREN erlaubt',
    vorStaufer === false && nachStaufer === true && plan === null, `vorher ${vorStaufer}, nachher ${nachStaufer}, ${plan ? plan.code : 'ok'}`);
  befehl(z, karte, { art: 'FRIEDEN', reich: FR, gegner: STAUFER }); // ZU_FRUEH (Tag 0) → nichts geändert
  while (z.tag < KRIEG.friedenAbTage) tick(z, karte);
  befehl(z, karte, { art: 'FRIEDEN', reich: FR, gegner: STAUFER });
  pruefe('Schlüssel erneuert nach dem Frieden: Bayern wieder unerreichbar, KEIN_WEG', !erreichbar(karte, begehbareRegionen(z, FR), pariser, vorBayern)
    && befehlPruefen(z, karte, b)?.code === 'KEIN_WEG');
}


console.log(`  krieg-erreichbar: ${(performance.now() - t0).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('krieg-erreichbar');
