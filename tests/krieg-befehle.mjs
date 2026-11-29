/**
 * krieg-befehle.mjs — Befehlsfälle von M3 für tests/wirtschaft.mjs (steht NICHT in alle.mjs, wird von dort aufgerufen).
 *
 * ZWECK:   Jeder Grund-Code von KRIEG_ERKLAEREN, FRIEDEN und AUSBILDEN:BELAGERT hat einen verbotenen Fall (Muster
 *          verboten/erlaubt aus wirtschaft-befehle.mjs), damit der gemeinsame Abdeckungstest grün bleibt.
 * LIEFERT: pruefeKriegBefehle(karte, gesehen) — trägt die geprüften Paare in `gesehen` ein
 *          Prüfer (Runde 6): Grenzen genau — ZU_FRUEH an Tag 59, erlaubt an Tag 60; WAFFENRUHE bis bisTag − 1, erlaubt
 *          am bisTag; Krieg gegen ein unerreichbares Reich erlaubt; Frieden von beiden Seiten.
 * REGEL:   Angelegt von der Spielmechanik (Runde 6), erweitert vom Prüfer; Schlacht/Belagerung in krieg*.mjs.
 *          Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert.
 */
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { KRIEG } from '../data/krieg.js';
import { pruefe } from './hilfen.mjs';
import { klon } from './wirtschaftslauf.mjs';
import { verboten, erlaubt } from './wirtschaft-befehle.mjs';

const FR = 0;
const EN = 1;
const krieg = (reich, gegner) => ({ art: 'KRIEG_ERKLAEREN', reich, gegner });
const frieden = (reich, gegner) => ({ art: 'FRIEDEN', reich, gegner });

/** @param {object} karte @param {Set<string>} gesehen */
export function pruefeKriegBefehle(karte, gesehen) {
  const v = (name, zz, b, code) => verboten(`${b.art} ${name}`, zz, karte, b, code, gesehen);
  const z = neuerZustand(karte, FR);
  v('Reich 99', z, krieg(99, EN), 'REICH');
  v('Gegner −1', z, krieg(FR, -1), 'GEGNER');
  v('gegen sich selbst', z, krieg(FR, FR), 'EIGEN');
  const ohneLand = klon(z);
  ohneLand.besitz = ohneLand.besitz.map((r) => (r === EN ? FR : r)); // MESSAUFBAU: England ohne Land
  v('gegen ein Reich ohne Land', ohneLand, krieg(FR, EN), 'OHNE_LAND');
  v('Frieden ohne Krieg', z, frieden(FR, EN), 'KEIN_KRIEG');
  v('Reich 99', z, frieden(99, EN), 'REICH');
  v('Gegner 1,5', z, frieden(FR, 1.5), 'GEGNER');
  v('mit sich selbst', z, frieden(EN, EN), 'EIGEN');
  erlaubt('Frankreich erklärt England den Krieg', z, karte, krieg(FR, EN));
  // Entscheidung 7: auch gegen ein Reich, das man nicht erreicht (Bayern hat keine Küste und liegt hinter Dritten)
  const bayern = karte.reiche.find((x) => x.schluessel === 'bayern').id;
  erlaubt('Krieg gegen ein unerreichbares Reich (Bayern)', z, karte, krieg(FR, bayern));
  const r = befehl(z, karte, krieg(EN, FR));
  pruefe('Krieg erklärt (von der größeren ID): ein Eintrag a < b, seitTag = heute, Meldung KRIEG',
    r.ok && z.kriege.length === 1 && z.kriege[0].a === FR && z.kriege[0].b === EN && z.kriege[0].seitTag === z.tag
    && z.meldungen.at(-1)?.art === 'KRIEG', JSON.stringify(z.kriege));
  v('doppelt', z, krieg(EN, FR), 'SCHON_KRIEG');
  // Grenzen genau: Frieden an Tag seitTag + 59 noch zu früh, an + 60 erlaubt (von beiden Seiten)
  const seit = z.kriege[0].seitTag;
  while (z.tag < seit + KRIEG.friedenAbTage - 1) tick(z, karte);
  v(`Frieden an Tag ${KRIEG.friedenAbTage - 1} des Kriegs`, z, frieden(EN, FR), 'ZU_FRUEH');
  v(`Frieden an Tag ${KRIEG.friedenAbTage - 1} des Kriegs (andere Seite)`, z, frieden(FR, EN), 'ZU_FRUEH');
  tick(z, karte);
  erlaubt(`Frieden an Tag ${KRIEG.friedenAbTage} des Kriegs`, z, karte, frieden(FR, EN));
  erlaubt(`Frieden an Tag ${KRIEG.friedenAbTage} des Kriegs (andere Seite schlägt vor)`, z, karte, frieden(EN, FR));
  pruefe('Vorbereitung: Frieden geschlossen', befehl(z, karte, frieden(FR, EN)).ok && z.kriege.length === 0 && z.waffenruhe.length === 1);
  const bis = z.waffenruhe[0].bisTag;
  pruefe(`Waffenruhe ${KRIEG.waffenruheTage} Tage ab dem Frieden`, bis === z.tag + KRIEG.waffenruheTage, `bisTag ${bis}, Tag ${z.tag}`);
  v('in der Waffenruhe (erster Tag)', z, krieg(FR, EN), 'WAFFENRUHE');
  while (z.tag < bis - 1) tick(z, karte);
  v('in der Waffenruhe (letzter Tag, bisTag − 1)', z, krieg(EN, FR), 'WAFFENRUHE');
  tick(z, karte);
  erlaubt('Krieg am bisTag der Waffenruhe', z, karte, krieg(EN, FR));
  const london = z.reiche[EN].hauptstadt;
  const belagert = klon(z);
  belagert.holdings[london].gebaeude.push('kaserne'); // MESSAUFBAU: Kaserne und laufende Belagerung
  belagert.holdings[london].belagerung = { reich: FR, startTag: belagert.tag, fertigTag: belagert.tag + 1 };
  v('belagerte Burg', belagert, { art: 'AUSBILDEN', reich: EN, region: london, anzahl: 100 }, 'BELAGERT');
}
