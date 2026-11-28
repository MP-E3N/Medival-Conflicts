/**
 * wirtschaft-befehle.mjs — Befehlstests für tests/wirtschaft.mjs (steht NICHT in alle.mjs, wird von dort aufgerufen).
 *
 * ZWECK:   Jeder Grund-Code aus src/sim/befehle.js hat einen verbotenen und einen erlaubten Fall (die Heer-Befehle
 *          stehen in tests/heere-befehle.mjs, der Abdeckungstest hier prüft beide Quellen). Ein verbotener
 *          Befehl ändert den Spielstand nicht (Prüfsumme gleich), befehl() und befehlPruefen() nennen denselben
 *          Grund, der Text passt ins HUD (1–25 Zeichen).
 * LIEFERT: pruefeBefehle(karte, lage) → gesehene Paare · pruefeAbdeckung(quellen, gesehen) · verboten · erlaubt
 * REGEL:   Fälle über Eigenschaften gesucht (erste eigene Binnenregion …), nie über feste IDs. `gesehen` sammelt je
 *          verbotenem Fall das Paar „ART:CODE“ (paar() in abdeckung.mjs); die Abdeckung prüft je Code UND je Paar.
 * WARUM die Quellen mitlesen: Kommt ein neuer Code hinzu, wird der Test rot, bis es einen Fall dafür gibt.
 * WARUM alle Dateien aus src/sim mit grund('…'): Bis Runde 3 las der Test nur befehle.js und war für die Heer-Codes
 *          falsch grün (Befund Lead, Abnahme Runde 3).
 * WARUM je Befehlsart (Pflege nach M2, Runde 4): Je Code reichte ein FREMD-Fall von BAUEN auch für MARSCHIEREN.
 */
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { gebaeudeDerRegion } from '../src/sim/abfragen.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { GEBAEUDE } from '../data/gebaeude.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { pruefe } from './hilfen.mjs';
import { klon, messGold } from './wirtschaftslauf.mjs';
import { paar, codesJeArt, fehlendePaare } from './abdeckung.mjs';

const MAX_TEXT = 25;
const VORLAUF_JAHRE = 3;
const summe = (z) => pruefsumme(JSON.stringify(z));
const kosten = (s) => GEBAEUDE.find((g) => g.schluessel === s).kosten;

/** Verbotener Fall: richtiger Code, gleicher Grund in beiden Funktionen, HUD-Text, Spielstand unverändert. */
export function verboten(name, z, karte, b, code, gesehen) {
  gesehen.add(paar(b, code));
  const vorher = summe(z);
  const p = befehlPruefen(z, karte, b);
  const r = befehl(z, karte, b);
  const textOk = !r.ok && typeof r.grund.text === 'string' && r.grund.text.length >= 1 && r.grund.text.length <= MAX_TEXT;
  pruefe(`verboten ${code}: ${name}`, !r.ok && r.grund.code === code && textOk && JSON.stringify(p) === JSON.stringify(r.grund) && summe(z) === vorher,
    r.ok ? 'ausgeführt!' : `${r.grund.code} „${r.grund.text}“${summe(z) === vorher ? '' : ' · Spielstand GEÄNDERT'}`);
}

/** Erlaubter Fall: befehlPruefen → null, befehl() in einer Kopie → { ok: true } und ändert den Spielstand. */
export function erlaubt(name, z, karte, b) {
  const p = befehlPruefen(z, karte, b);
  const k = klon(z);
  const r = befehl(k, karte, b);
  pruefe(`erlaubt: ${name}`, p === null && r.ok === true && summe(k) !== summe(z), p ? `${p.code} „${p.text}“` : '');
}

const bau = (reich, region, gebaeude) => ({ art: 'BAUEN', reich, region, gebaeude });
const ersteEigene = (karte, z, r) => karte.regionen.find((reg) => z.besitz[reg.id] === r).id;
const ersteFremde = (karte, z, r) => karte.regionen.find((reg) => z.besitz[reg.id] !== r).id;

/** Alle Befehlsfälle der Wirtschaft. @returns {Set<string>} geprüfte Paare „ART:CODE“ für den Abdeckungstest */
export function pruefeBefehle(karte, lage) {
  const gesehen = new Set();
  const z0 = neuerZustand(karte, 0);
  faelleTag0(karte, z0, gesehen);
  faelleReichWaehlen(karte, z0, gesehen);
  faelleLageUndBauplatz(karte, lage, z0, gesehen);
  pruefeSicht(karte, z0);
  return gesehen;
}

function faelleTag0(karte, z0, gesehen) {
  const e0 = ersteEigene(karte, z0, 0);
  const fremd = ersteFremde(karte, z0, 0);
  // Tag 0: Startgold = Gutshof-Preis → Gold = Preis erlaubt, Preis − 1 verboten.
  pruefe('Startgold reicht genau für einen Gutshof (Voraussetzung für den GOLD-Grenzfall)', z0.reiche[0].gold === kosten('gutshof'),
    `${z0.reiche[0].gold} / ${kosten('gutshof')}`);
  erlaubt('Gutshof mit Gold = Preis', z0, karte, bau(0, e0, 'gutshof'));
  const knapp = klon(z0);
  messGold(knapp, 0, -1); // 1 Gold weniger
  verboten('Gutshof mit Gold = Preis − 1', knapp, karte, bau(0, e0, 'gutshof'), 'GOLD', gesehen);
  verboten('Markt mit Startgold', z0, karte, bau(0, e0, 'markt'), 'GOLD', gesehen);

  verboten('unbekannte Art', z0, karte, { art: 'FLIEGEN' }, 'BEFEHL', gesehen);
  verboten('null statt Befehl', z0, karte, null, 'BEFEHL', gesehen);
  verboten('Text statt Befehl', z0, karte, 'BAUEN', 'BEFEHL', gesehen);
  verboten('Reich 999', z0, karte, bau(999, e0, 'gutshof'), 'REICH', gesehen);
  verboten('Reich als Text', z0, karte, bau('0', e0, 'gutshof'), 'REICH', gesehen);
  verboten('Region −1', z0, karte, bau(0, -1, 'gutshof'), 'REGION', gesehen);
  verboten('Region NaN', z0, karte, bau(0, NaN, 'gutshof'), 'REGION', gesehen);
  verboten('Region 1,5', z0, karte, bau(0, 1.5, 'gutshof'), 'REGION', gesehen);
  verboten('Region hinter der letzten', z0, karte, bau(0, karte.regionen.length, 'gutshof'), 'REGION', gesehen);
  verboten('Gebäude „constructor“', z0, karte, bau(0, e0, 'constructor'), 'GEBAEUDE', gesehen);
  verboten('Gebäude fehlt', z0, karte, bau(0, e0, undefined), 'GEBAEUDE', gesehen);
  verboten('fremde Region', z0, karte, bau(0, fremd, 'gutshof'), 'FREMD', gesehen);
  erlaubt('dieselbe Region für ihren Besitzer', z0, karte, bau(z0.besitz[fremd], fremd, 'gutshof'));
}

/** Reich wählen: nur Tag 0, nicht das eigene, nicht ohne Land. */
function faelleReichWaehlen(karte, z0, gesehen) {
  erlaubt('Reich wählen an Tag 0', z0, karte, { art: 'REICH_WAEHLEN', reich: 1 });
  verboten('eigenes Reich wählen', z0, karte, { art: 'REICH_WAEHLEN', reich: 0 }, 'EIGEN', gesehen);
  verboten('Reich als Text wählen', z0, karte, { art: 'REICH_WAEHLEN', reich: '1' }, 'REICH', gesehen);
  const ohneLand = klon(z0);
  ohneLand.besitz = ohneLand.besitz.map((b) => (b === 1 ? 2 : b)); // MESSAUFBAU: Reich 1 verliert alles Land
  verboten('Reich ohne Land wählen', ohneLand, karte, { art: 'REICH_WAEHLEN', reich: 1 }, 'OHNE_LAND', gesehen);
  const tag1 = klon(z0);
  tick(tag1, karte);
  verboten('Reich wählen an Tag 1', tag1, karte, { art: 'REICH_WAEHLEN', reich: 1 }, 'NUR_TAG_0', gesehen);
}

/** Nach einigen Jahren ohne Bau hat jedes Reich genug Gold → Lage- und Bauplatz-Gründe allein prüfbar. */
function faelleLageUndBauplatz(karte, lage, z0, gesehen) {
  const reich = klon(z0);
  for (let t = 0; t < VORLAUF_JAHRE * 12 * TAGE_PRO_MONAT; t++) tick(reich, karte);
  const teuerstes = Math.max(...GEBAEUDE.map((g) => g.kosten));
  pruefe(`nach ${VORLAUF_JAHRE} Jahren hat jedes Reich Gold für das teuerste Gebäude`, reich.reiche.every((k) => k.gold >= teuerstes),
    `ärmstes ${Math.min(...reich.reiche.map((k) => k.gold))} / ${teuerstes}`);
  const istKueste = karte.regionen.find((r) => lage[r.id].kueste);
  const binnen = karte.regionen.find((r) => !lage[r.id].kueste);
  const flach = karte.regionen.find((r) => lage[r.id].bergland < 0.25);
  const berg = karte.regionen.find((r) => lage[r.id].bergland >= 0.25);
  const fall = (r, s) => bau(reich.besitz[r.id], r.id, s);
  verboten(`Hafen im Binnenland (${binnen.name})`, reich, karte, fall(binnen, 'hafen'), 'KUESTE', gesehen);
  erlaubt(`Hafen an der Küste (${istKueste.name})`, reich, karte, fall(istKueste, 'hafen'));
  verboten(`Bergwerk im Flachland (${flach.name})`, reich, karte, fall(flach, 'bergwerk'), 'BERGLAND', gesehen);
  erlaubt(`Bergwerk im Bergland (${berg.name})`, reich, karte, fall(berg, 'bergwerk'));

  // Bauplatz: ein Bau je Holding; danach FERTIG.
  const e = ersteEigene(karte, reich, 0);
  const bauZ = klon(reich);
  const vorBau = bauZ.reiche[0].gold;
  const r = befehl(bauZ, karte, bau(0, e, 'gutshof'));
  pruefe('erlaubter Bau: Gold sinkt um den Preis, Kassenbuch „bau“ = −Preis, Bau läuft',
    r.ok && vorBau - bauZ.reiche[0].gold === kosten('gutshof') && bauZ.reiche[0].buch.monat.bau === -kosten('gutshof') && bauZ.holdings[e].bau?.gebaeude === 'gutshof');
  verboten('derselbe Bau noch einmal', bauZ, karte, bau(0, e, 'gutshof'), 'IM_BAU', gesehen);
  verboten('zweiter Bau in derselben Holding', bauZ, karte, bau(0, e, 'markt'), 'BAUPLATZ', gesehen);
  erlaubt('Markt in derselben Holding ohne laufenden Bau', reich, karte, bau(0, e, 'markt'));
  faelleReihenfolge(karte, lage, z0, reich, gesehen);
  // WARUM Obergrenze: Endet ein Bau nie (Fehler in tick), soll der Test rot werden statt hängen.
  for (let t = 0; bauZ.holdings[e].bau && t <= GEBAEUDE.find((g) => g.schluessel === 'gutshof').bauTage; t++) tick(bauZ, karte);
  verboten('fertiges Gebäude noch einmal', bauZ, karte, bau(0, e, 'gutshof'), 'FERTIG', gesehen);
  messGold(bauZ, 0, kosten('markt')); // Gold für den Markt, damit nur der Bauplatz zählt
  erlaubt('nach Bauende ein anderes Gebäude', bauZ, karte, bau(0, e, 'markt'));
}

/**
 * Regressionstest Testrunde 2: Dauerhafte Gründe (KUESTE, BERGLAND) stehen vor vorübergehenden (BAUPLATZ, GOLD).
 * WARUM: Früher meldete ein Hafen im Binnenland während eines anderen Baus „Anderer Bau läuft“ — der Spieler
 *        wartete auf einen Bau, der nie möglich wird.
 */
function faelleReihenfolge(karte, lage, z0, reich, gesehen) {
  const binnen = karte.regionen.find((r) => !lage[r.id].kueste);
  const flach = karte.regionen.find((r) => lage[r.id].bergland < 0.25);
  const mitBau = klon(reich);
  for (const r of new Set([binnen, flach])) {
    const ok = befehl(mitBau, karte, bau(mitBau.besitz[r.id], r.id, 'gutshof')).ok;
    pruefe(`Vorbereitung: Gutshof im Bau in ${r.name}`, ok && mitBau.holdings[r.id].bau !== null);
  }
  const fall = (z, r, s) => bau(z.besitz[r.id], r.id, s);
  verboten(`anderer Bau läuft, Hafen im Binnenland (${binnen.name}) → trotzdem KUESTE`, mitBau, karte, fall(mitBau, binnen, 'hafen'), 'KUESTE', gesehen);
  verboten(`anderer Bau läuft, Bergwerk ohne Bergland (${flach.name}) → trotzdem BERGLAND`, mitBau, karte, fall(mitBau, flach, 'bergwerk'), 'BERGLAND', gesehen);
  verboten(`anderer Bau läuft, Markt (${binnen.name}) → BAUPLATZ`, mitBau, karte, fall(mitBau, binnen, 'markt'), 'BAUPLATZ', gesehen);
  const arm = z0.reiche[z0.besitz[binnen.id]].gold;
  pruefe('Vorbereitung: an Tag 0 fehlt das Gold für den Hafen', arm < kosten('hafen'), `${arm} / ${kosten('hafen')}`);
  verboten(`Gold fehlt und Küste fehlt (${binnen.name}) → KUESTE`, z0, karte, fall(z0, binnen, 'hafen'), 'KUESTE', gesehen);
}

/** Sicht des Spielers auf fremdes Land (Soll-Befund der Abnahme): jedes Gebäude FREMD. */
function pruefeSicht(karte, z0) {
  const fremd = ersteFremde(karte, z0, z0.spieler);
  const sicht = gebaeudeDerRegion(z0, karte, fremd);
  pruefe('gebaeudeDerRegion aus Sicht des Spielers in fremdem Land: jedes Gebäude FREMD',
    sicht.length === GEBAEUDE.length && sicht.every((g) => g.grund?.code === 'FREMD'), sicht.map((g) => g.grund?.code).join(','));
  const besitzerSicht = gebaeudeDerRegion(z0, karte, fremd, z0.besitz[fremd]).find((g) => g.schluessel === 'gutshof');
  pruefe('… aus Sicht des Besitzers ist der Gutshof dort baubar', besitzerSicht?.grund === null, besitzerSicht?.grund?.code);
}

/**
 * Jeder Code, der in einer der Quellen vorkommt, braucht einen verbotenen Fall — und jede Befehlsart einen Fall für
 * jeden Code, den sie liefern kann (Paare aus den Quellen abgeleitet, abdeckung.mjs).
 * @param {{ datei: string, text: string }[]} quellen alle Dateien aus src/sim mit grund('…')
 * @param {Set<string>} gesehen Paare „ART:CODE“ mit Fall (Wirtschaft + Heere)
 */
export function pruefeAbdeckung(quellen, gesehen) {
  const namen = quellen.map((q) => q.datei);
  pruefe('Abdeckung liest befehle.js und befehle-heere.js', namen.includes('befehle.js') && namen.includes('befehle-heere.js'), namen.join(', '));
  const codesGesehen = new Set([...gesehen].map((p) => p.slice(p.indexOf(':') + 1)));
  const ohneFall = [];
  let anzahl = 0;
  for (const q of quellen) {
    const codes = new Set([...q.text.matchAll(/grund\('([A-Z_0-9]+)'/g)].map((m) => m[1]));
    anzahl += codes.size;
    for (const c of codes) if (!codesGesehen.has(c)) ohneFall.push(`${c} (${q.datei})`);
  }
  pruefe('jeder Grund-Code aus src/sim hat einen verbotenen Fall', anzahl > 0 && ohneFall.length === 0,
    ohneFall.length ? `ohne Fall: ${ohneFall.join(', ')}` : `${codesGesehen.size} Codes in ${quellen.length} Dateien`);
  const a = codesJeArt(quellen);
  pruefe('Ableitung aus src/sim: Verteiler gefunden, jede Art mit Codes, kein Code ohne Art',
    a.fehler.length === 0 && a.ohneArt.length === 0 && a.jeArt.size > 0 && [...a.jeArt.values()].every((c) => c.size > 0),
    [...a.fehler, ...a.ohneArt.map((c) => `ohne Art: ${c}`)].join(', '));
  const fehlt = fehlendePaare(a, gesehen);
  const paare = [...a.jeArt.values()].reduce((s, c) => s + c.size, 0);
  pruefe('jede Befehlsart hat für jeden ihrer Codes einen verbotenen Fall', paare > 0 && fehlt.length === 0,
    fehlt.length ? `ohne Fall: ${fehlt.join(', ')}` : `${paare} Paare: ${[...a.jeArt].map(([art, c]) => `${art} ${c.size}`).join(' · ')}`);
}
