/**
 * heere-befehle.mjs — Befehlstests der Heere für tests/wirtschaft.mjs (steht NICHT in alle.mjs, wird von dort aufgerufen).
 *
 * ZWECK:   Jeder Grund-Code von AUSBILDEN und MARSCHIEREN (src/sim/befehle-heere.js) hat einen verbotenen und einen
 *          erlaubten Fall — nach demselben Muster wie die Wirtschaft (verboten/erlaubt aus wirtschaft-befehle.mjs):
 *          Spielstand unverändert, gleicher Grund bei befehl() und befehlPruefen(), HUD-Text 1–25 Zeichen.
 * LIEFERT: pruefeHeerBefehle(karte, gesehen) — trägt die geprüften Codes in `gesehen` ein
 * REGEL:   Läuft im Prozess von wirtschaft.mjs, damit EIN Abdeckungstest alle Codes aus src/sim gegen alle Fälle
 *          prüft (Befund Abnahme Runde 3: der alte Test las nur befehle.js und war für die Heer-Codes falsch grün).
 *          Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert.
 */
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { ausbildungDerRegion } from '../src/sim/abfragen-heere.js';
import { ausbildungsKosten } from '../src/sim/befehle-heere.js';
import { GEBAEUDE } from '../data/gebaeude.js';
import { AUSBILDUNG, SCHAR_MANN, MARSCH } from '../data/heere.js';
import { pruefe } from './hilfen.mjs';
import { klon, messGold } from './wirtschaftslauf.mjs';
import { verboten, erlaubt } from './wirtschaft-befehle.mjs';

const ENGLAND = 1;
const KASERNE_TAGE = GEBAEUDE.find((g) => g.schluessel === 'kaserne').bauTage;
const aus = (reich, region, anzahl) => ({ art: 'AUSBILDEN', reich, region, anzahl });
const mar = (reich, heer, zelle, anzahl) => ({ art: 'MARSCHIEREN', reich, heer, zelle, anzahl });

/** @param {object} karte @param {Set<string>} gesehen */
export function pruefeHeerBefehle(karte, gesehen) {
  const ort = (o) => karte.regionen.find((r) => r.ort === o || r.name === o).id;
  const o = { london: ort('London'), rouen: ort('Rouen'), paris: ort('Paris'), burgund: ort('Burgund') };
  const z = neuerZustand(karte, ENGLAND);
  pruefe('Vorbereitung: England hat sein Startheer in London, Frankreich Paris', z.besitz[o.london] === ENGLAND &&
    z.heere.some((h) => h.region === o.london) && z.besitz[o.paris] !== ENGLAND && z.besitz[o.rouen] === ENGLAND);
  faelleAusbilden(karte, z, o, gesehen);
  faelleMarsch(karte, z, o, gesehen);
}

function faelleAusbilden(karte, z, o, gesehen) {
  const v = (name, zz, b, code) => verboten(`AUSBILDEN ${name}`, zz, karte, b, code, gesehen);
  v('Reich 99', z, aus(99, o.london, 100), 'REICH');
  v('Region −1', z, aus(ENGLAND, -1, 100), 'REGION');
  v('Region 1,5', z, aus(ENGLAND, 1.5, 100), 'REGION');
  v('150 Mann (keine ganze Schar)', z, aus(ENGLAND, o.london, 150), 'ANZAHL');
  v(`${AUSBILDUNG.hoechstMann + SCHAR_MANN} Mann (über der Grenze)`, z, aus(ENGLAND, o.london, AUSBILDUNG.hoechstMann + SCHAR_MANN), 'ANZAHL');
  v('0 Mann', z, aus(ENGLAND, o.london, 0), 'ANZAHL');
  v('in Paris (fremd)', z, aus(ENGLAND, o.paris, 100), 'FREMD');
  v('ohne Kaserne', z, aus(ENGLAND, o.london, 100), 'KASERNE');
  const ohne = ausbildungDerRegion(z, karte, o.london, ENGLAND);
  pruefe('ausbildungDerRegion ohne Kaserne: kaserne false, jede Option KASERNE', !ohne.kaserne && ohne.optionen.length > 0 &&
    ohne.optionen.every((x) => x.grund?.code === 'KASERNE'), ohne.optionen.map((x) => x.grund?.code).join(','));
  const imBau = klon(z);
  const bau = befehl(imBau, karte, { art: 'BAUEN', reich: ENGLAND, region: o.london, gebaeude: 'kaserne' });
  pruefe('Vorbereitung: Kaserne in London im Bau', bau.ok);
  v('Kaserne wird gebaut', imBau, aus(ENGLAND, o.london, 100), 'KASERNE');
  for (let t = 0; t < KASERNE_TAGE; t++) tick(imBau, karte);
  pruefe('Vorbereitung: Kaserne nach den Bautagen fertig', imBau.holdings[o.london].gebaeude.includes('kaserne'));
  // MESSAUFBAU: genug Gold, damit jede Größe erlaubt ist
  messGold(imBau, ENGLAND, ausbildungsKosten(AUSBILDUNG.hoechstMann));
  for (let anzahl = SCHAR_MANN; anzahl <= AUSBILDUNG.hoechstMann; anzahl += SCHAR_MANN) erlaubt(`AUSBILDEN ${anzahl} Mann mit Kaserne`, imBau, karte, aus(ENGLAND, o.london, anzahl));
  const mit = ausbildungDerRegion(imBau, karte, o.london, ENGLAND);
  pruefe('ausbildungDerRegion mit Kaserne: kaserne true, jede Option erlaubt', mit.kaserne && mit.optionen.every((x) => x.grund === null));
  const knapp = klon(imBau);
  const preis = ausbildungsKosten(AUSBILDUNG.hoechstMann);
  messGold(knapp, ENGLAND, preis - 1 - knapp.reiche[ENGLAND].gold); // MESSAUFBAU: Gold = Preis − 1
  v(`Gold ${preis - 1} für ${AUSBILDUNG.hoechstMann} Mann`, knapp, aus(ENGLAND, o.london, AUSBILDUNG.hoechstMann), 'GOLD');
  messGold(knapp, ENGLAND, 1);
  erlaubt(`AUSBILDEN mit genau ${preis} Gold`, knapp, karte, aus(ENGLAND, o.london, AUSBILDUNG.hoechstMann));
  befehl(knapp, karte, aus(ENGLAND, o.london, AUSBILDUNG.hoechstMann));
  messGold(knapp, ENGLAND, preis);
  v('zweite Ausbildung in derselben Holding', knapp, aus(ENGLAND, o.london, SCHAR_MANN), 'AUSBILDUNG');
}

function faelleMarsch(karte, z, o, gesehen) {
  const v = (name, zz, b, code) => verboten(`MARSCHIEREN ${name}`, zz, karte, b, code, gesehen);
  const c = (region) => karte.regionen[region].zelle; // Holding als Ziel = ihre Hauptort-Zelle (Runde 4, E1)
  const heer = z.heere.find((h) => h.region === o.london);
  const frz = z.heere.find((h) => h.reich === z.besitz[o.paris]);
  v('Reich 99', z, mar(99, heer.id, c(o.rouen)), 'REICH');
  v('Heer 999', z, mar(ENGLAND, 999, c(o.rouen)), 'HEER');
  v('Heer-ID als Text', z, mar(ENGLAND, String(heer.id), c(o.rouen)), 'HEER');
  v('französisches Heer', z, mar(ENGLAND, frz.id, c(o.rouen)), 'FREMD');
  const g = befehl(klon(z), karte, mar(ENGLAND, frz.id, c(o.rouen)));
  pruefe('FREMD beim Heer sagt „Heer“, nicht „Land“', !g.ok && g.grund.text.includes('Heer'), g.ok ? '' : g.grund.text);
  v('Zelle −1', z, mar(ENGLAND, heer.id, -1), 'ZELLE');
  v('Zelle hinter der letzten', z, mar(ENGLAND, heer.id, karte.land.length), 'ZELLE');
  v('Zelle auf dem Meer', z, mar(ENGLAND, heer.id, karte.land.indexOf(0)), 'MEER');
  v('50 Mann abteilen', z, mar(ENGLAND, heer.id, c(o.rouen), 50), 'ANZAHL');
  v('mehr abteilen als da sind', z, mar(ENGLAND, heer.id, c(o.rouen), heer.staerke + SCHAR_MANN), 'ANZAHL');
  v('0 Mann abteilen', z, mar(ENGLAND, heer.id, c(o.rouen), 0), 'ANZAHL');
  v('Ziel Paris (fremd)', z, mar(ENGLAND, heer.id, c(o.paris)), 'FREMD');
  v('Ziel = eigene Holding', z, mar(ENGLAND, heer.id, c(o.london)), 'SCHON_DA');
  erlaubt('London → Rouen (ganzes Heer)', z, karte, mar(ENGLAND, heer.id, c(o.rouen)));
  erlaubt('London → Rouen (200 Mann abteilen)', z, karte, mar(ENGLAND, heer.id, c(o.rouen), 2 * SCHAR_MANN));
  erlaubt('London → Rouen (anzahl = ganze Stärke)', z, karte, mar(ENGLAND, heer.id, c(o.rouen), heer.staerke));
  const unterwegs = klon(z);
  befehl(unterwegs, karte, mar(ENGLAND, heer.id, c(o.rouen)));
  for (let t = 0; t < 2; t++) tick(unterwegs, karte);
  pruefe('Vorbereitung: Heer ist unterwegs', unterwegs.heere.find((h) => h.id === heer.id)?.marsch !== null);
  v('zieht schon nach Rouen', unterwegs, mar(ENGLAND, heer.id, c(o.rouen)), 'SCHON_DA');
  v('im Marsch teilen', unterwegs, mar(ENGLAND, heer.id, c(o.london), SCHAR_MANN), 'ANZAHL');
  erlaubt('im Marsch umkehren nach London', unterwegs, karte, mar(ENGLAND, heer.id, c(o.london)));
  // Wegpunkte (Runde 4, Entscheidung 3): Marsch nach Rouen + angehängte Halte bis zur Grenze → der nächste ist verboten
  const felder = [];
  for (let i = 0; i < karte.land.length; i++) if (karte.land[i] && z.besitz[karte.region[i]] === ENGLAND) felder.push(i);
  const abstand = Math.floor(felder.length / MARSCH.hoechstWegpunkte);
  const halte = [c(o.rouen), ...Array.from({ length: MARSCH.hoechstWegpunkte - 1 }, (_, k) => felder[(k + 1) * abstand])];
  const voll = klon(z);
  const gesetzt = halte.filter((zelle, k) => befehl(voll, karte, { ...mar(ENGLAND, heer.id, zelle), anhaengen: k > 0 }).ok).length;
  pruefe(`Vorbereitung: ${MARSCH.hoechstWegpunkte} offene Halte (1 Marsch + ${MARSCH.hoechstWegpunkte - 1} angehängt)`,
    gesetzt === MARSCH.hoechstWegpunkte, `${gesetzt} gesetzt`);
  v(`${MARSCH.hoechstWegpunkte + 1}. Wegpunkt`, voll, { ...mar(ENGLAND, heer.id, felder[1]), anhaengen: true }, 'WEGPUNKTE');
  // MESSAUFBAU: Burgund (Binnenland, nur französische Nachbarn) gehört England → kein Weg über eigenes Land oder Meer
  const insel = klon(z);
  insel.besitz[o.burgund] = ENGLAND;
  v('Burgund nur über fremdes Land', insel, mar(ENGLAND, heer.id, c(o.burgund)), 'KEIN_WEG');
  erlaubt('Gegenfall: Rouen bleibt erreichbar', insel, karte, mar(ENGLAND, heer.id, c(o.rouen)));
}
