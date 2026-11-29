/**
 * krieg-befehle.mjs — Befehlsfälle von M3 für tests/wirtschaft.mjs (steht NICHT in alle.mjs, wird von dort aufgerufen).
 *
 * ZWECK:   Jeder Grund-Code von KRIEG_ERKLAEREN, FRIEDEN und AUSBILDEN:BELAGERT hat einen verbotenen Fall (Muster
 *          verboten/erlaubt aus wirtschaft-befehle.mjs), damit der gemeinsame Abdeckungstest grün bleibt.
 * LIEFERT: pruefeKriegBefehle(karte, gesehen) — trägt die geprüften Paare in `gesehen` ein
 * REGEL:   Minimal von der Spielmechanik angelegt (Runde 6); die ausführlichen Krieg-Tests baut der Prüfer.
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
  const r = befehl(z, karte, krieg(FR, EN));
  pruefe('Vorbereitung: Krieg erklärt', r.ok && z.kriege.length === 1);
  v('doppelt', z, krieg(EN, FR), 'SCHON_KRIEG');
  v(`Frieden vor ${KRIEG.friedenAbTage} Tagen`, z, frieden(EN, FR), 'ZU_FRUEH');
  for (let t = 0; t < KRIEG.friedenAbTage; t++) tick(z, karte);
  erlaubt(`Frieden nach ${KRIEG.friedenAbTage} Tagen`, z, karte, frieden(FR, EN));
  pruefe('Vorbereitung: Frieden geschlossen', befehl(z, karte, frieden(FR, EN)).ok && z.kriege.length === 0 && z.waffenruhe.length === 1);
  v('in der Waffenruhe', z, krieg(FR, EN), 'WAFFENRUHE');
  const london = z.reiche[EN].hauptstadt;
  const belagert = klon(z);
  belagert.holdings[london].gebaeude.push('kaserne'); // MESSAUFBAU: Kaserne und laufende Belagerung
  belagert.holdings[london].belagerung = { reich: FR, startTag: belagert.tag, fertigTag: belagert.tag + 1 };
  v('belagerte Burg', belagert, { art: 'AUSBILDEN', reich: EN, region: london, anzahl: 100 }, 'BELAGERT');
}
