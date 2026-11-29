/**
 * abfragen.js — Lese-Funktionen der Wirtschaft: die EINE Stelle für Zahlen, die Simulation und HUD brauchen.
 *
 * ZWECK:    Ertrag, Unterhalt, Bilanz, Gebäudestand und Kartenwerte je Region — die Monatsbuchung (wirtschaft.js)
 *           bucht genau diese Zahlen, also zeigt das HUD immer, was wirklich gebucht wird.
 * LIEST:    zustand (besitz, holdings, reiche, tag, heere), src/sim/lage.js, data/gebaeude.js, data/wirtschaft.js
 * SCHREIBT: nichts
 * LIEFERT:  grundertrag · gebaeudeErtrag · einnahmenRegion · ausgabenRegion (ganze Zahlen, Gold je Monat;
 *             ausgabenRegion = Gebäudeunterhalt, der Sold steht nur in bilanzReich — Runde 3, Entscheidung 3)
 *           ertragPosten(z, k, id) → [{ art, name, betrag, buchung }] (Eingliederung als Minus-Posten)
 *           eingliederungProzent(z, id) → 30…100 · eingliederungAbzug(z, k, id) → Gold ≥ 0
 *           bilanzReich(z, k, reich) → { einnahmen, ausgaben, saldo, posten: [{ schluessel, name, betrag }] }
 *           Heer-Abfragen: src/sim/abfragen-heere.js
 *           gebaeudeDerRegion(z, k, id, reich = Spieler) → je Gebäude in Datenreihenfolge { schluessel, name,
 *             stand, fortschritt, kosten, wirkung, ertrag, unterhalt, bauMonate, erklaerung, grund }
 *           kartenWerte(z, k, modus, reich = Spieler) → werte[] je Region
 *           kassenbuch(z, reich, teil) → [{ schluessel, name, betrag }]
 *           Aus wessen Sicht: nur gebaeudeDerRegion (grund) und kartenWerte (Ausgaben); alles andere sind Zahlen
 *           der Holding selbst und gilt für jeden Betrachter gleich.
 * REGEL:    Protokoll Runde 2, Entscheidungen 2 und 5. Nie über alle Zellen (die Lage kommt fertig aus lage.js).
 *           Jeder Posten ist eine ganze Zahl und wird hier genau einmal gerundet. Runde 6, Entscheidung 5: Eine
 *           eroberte Region bringt eingliederungProzent ihres vollen Ertrags; der Rest ist EIN Minus-Posten
 *           (Buchungsart „eingliederung“), einnahmenRegion = Σ ertragPosten.
 * WARUM Minus-Posten statt gekürzter Posten: Der Markt rechnet mit dem Grundertrag — wer den kürzt, kürzt den Markt
 *           doppelt; und fünf einzeln gerundete Posten ergäben eine andere Summe als ein Abzug.
 * WARUM Markt ohne Gebäude-Ertrag: Er verdoppelt den Grundertrag, nicht Gutshof oder Hafen → keine Zinseszinsen.
 * DEBUG:    `ertragPosten(spiel.zustand, spiel.karte, 0)` · `bilanzReich(spiel.zustand, spiel.karte, 0)`
 */
import { GEBAEUDE } from '../../data/gebaeude.js';
import { GRUNDERTRAG, ERTRAGSPOSTEN, BUCHUNGSARTEN } from '../../data/wirtschaft.js';
import { TAGE_PRO_MONAT } from '../../data/zeit.js';
import { EINGLIEDERUNG } from '../../data/krieg.js';
import { lageDerKarte } from './lage.js';
import { befehlPruefen, GEBAEUDE_NACH_SCHLUESSEL } from './befehle.js';
import { soldReich } from './heere.js';
import { klemme } from '../kern/mathe.js';
import { saldoText } from '../kern/format.js';

/** Prozentangaben in data/gebaeude.js beziehen sich auf 100. */
const PROZENT = 100;

/**
 * @typedef {{ art: string, name: string, betrag: number, buchung: 'ertrag'|'gebaeude'|'eingliederung' }} Posten
 */

// ── Rechnung je Region (ohne Listen, wenn nur die Summe gefragt ist) ─────

/**
 * Grundertrag aus Abgaben, Land, Stadt, Küste und Hof; hängt die Posten an `posten` an, wenn übergeben.
 * @param {Posten[]|null} posten
 * @returns {number}
 */
function rechneGrund(zustand, karte, id, posten) {
  const lage = lageDerKarte(karte).regionen[id];
  const kueste = lage.kueste ? GRUNDERTRAG.kueste : 0;
  const hof = zustand.reiche[zustand.besitz[id]].hauptstadt === id ? GRUNDERTRAG.hof : 0;
  if (posten) {
    merke(posten, 'abgaben', GRUNDERTRAG.abgaben, 'ertrag');
    merke(posten, 'land', lage.land, 'ertrag');
    merke(posten, 'stadt', lage.stadt, 'ertrag');
    merke(posten, 'kueste', kueste, 'ertrag');
    merke(posten, 'hof', hof, 'ertrag');
  }
  return GRUNDERTRAG.abgaben + lage.land + lage.stadt + kueste + hof;
}

/** Hängt einen Posten an, wenn er etwas bringt. Name aus ERTRAGSPOSTEN oder dem Gebäude. */
function merke(posten, art, betrag, buchung, name = ERTRAGSPOSTEN[art]) {
  if (betrag > 0) posten.push({ art, name, betrag, buchung });
}

/**
 * Gold je Monat, das ein Gebäude in dieser Region bringt (unabhängig davon, ob es steht oder erlaubt ist).
 * WARUM ohne Ersatzwerte: Fehlt ein Feld in data/gebaeude.js, wird der Betrag NaN und `buche()` wirft — laut statt
 * still 0.
 * @param {import('../../data/gebaeude.js').GebaeudeDef} def
 * @param {import('./lage.js').RegionsLage} lage
 * @param {number} grund Grundertrag der Region
 * @returns {number} ganze Zahl ≥ 0
 */
function wirkungsBetrag(def, lage, grund) {
  const w = def.wirkung;
  if (w.art === 'land') return Math.round(Number(w.faktor) * lage.land);
  if (w.art === 'grundertrag') return Math.round(grund * Number(w.prozent) / PROZENT);
  if (w.art === 'fest') return Number(w.betrag);
  if (w.art === 'bergland') return Math.round(Number(w.faktor) * lage.bergland);
  if (w.art === 'keine') return 0; // Kaserne: schaltet nur das Ausbilden frei
  throw new Error(`Gebäude ${def.schluessel}: unbekannte Wirkung „${w.art}“`);
}

/** Ertrag der fertigen Gebäude; Posten wie rechneGrund. @param {Posten[]|null} posten @returns {number} */
function rechneGebaeude(zustand, karte, id, grund, posten) {
  const lage = lageDerKarte(karte).regionen[id];
  const fertig = zustand.holdings[id].gebaeude;
  let summe = 0;
  for (const def of GEBAEUDE) {
    if (!fertig.includes(def.schluessel)) continue;
    const betrag = wirkungsBetrag(def, lage, grund);
    summe += betrag;
    if (posten) merke(posten, def.schluessel, betrag, 'gebaeude', def.name);
  }
  return summe;
}

// ── Zahlen je Region ─────

/** @returns {number} Grundertrag der Holding in Gold je Monat (ohne Gebäude) */
export function grundertrag(zustand, karte, id) {
  return rechneGrund(zustand, karte, id, null);
}

/** @returns {number} Ertrag der fertigen Gebäude in Gold je Monat */
export function gebaeudeErtrag(zustand, karte, id) {
  return rechneGebaeude(zustand, karte, id, rechneGrund(zustand, karte, id, null), null);
}

/**
 * Ertrags-Anteil einer Region in Prozent: ohne Eingliederung 100, sonst von EINGLIEDERUNG.startProzent gleichmäßig
 * (abgerundet) bis 100 am vollTag.
 * @returns {number} ganze Zahl startProzent … 100
 */
export function eingliederungProzent(zustand, id) {
  const e = zustand.holdings[id].eingliederung;
  if (!e || zustand.tag >= e.vollTag) return PROZENT;
  const start = EINGLIEDERUNG.startProzent;
  return start + Math.floor(((PROZENT - start) * (zustand.tag - e.abTag)) / (e.vollTag - e.abTag));
}

/** Abzug vom vollen Ertrag `voll` — die EINE Rundung. @returns {number} Gold ≥ 0 */
function rechneAbzug(zustand, id, voll) {
  return voll - Math.floor((voll * eingliederungProzent(zustand, id)) / PROZENT);
}

/** @returns {number} Abzug der Eingliederung in Gold je Monat (0 = voll eingegliedert) */
export function eingliederungAbzug(zustand, karte, id) {
  const grund = rechneGrund(zustand, karte, id, null);
  return rechneAbzug(zustand, id, grund + rechneGebaeude(zustand, karte, id, grund, null));
}

/** @returns {number} alle Einnahmen der Holding in Gold je Monat nach der Eingliederung (= Summe von ertragPosten) */
export function einnahmenRegion(zustand, karte, id) {
  const grund = rechneGrund(zustand, karte, id, null);
  const voll = grund + rechneGebaeude(zustand, karte, id, grund, null);
  return voll - rechneAbzug(zustand, id, voll);
}

/** @returns {number} Unterhalt der fertigen Gebäude in Gold je Monat (≥ 0; im Bau kostet nichts) */
export function ausgabenRegion(zustand, _karte, id) {
  let summe = 0;
  for (const s of zustand.holdings[id].gebaeude) summe += GEBAEUDE_NACH_SCHLUESSEL.get(s).unterhalt;
  return summe;
}

/**
 * Einnahmen einer Holding als Posten für den Tooltip („Abgaben +4 · Land +6 · Hof +5 · Markt +15“).
 * Posten mit 0 fehlen. `buchung` sagt, in welche Buchungsart der Posten fließt.
 * @returns {Posten[]}
 */
export function ertragPosten(zustand, karte, id) {
  /** @type {Posten[]} */
  const posten = [];
  const grund = rechneGrund(zustand, karte, id, posten);
  const abzug = rechneAbzug(zustand, id, grund + rechneGebaeude(zustand, karte, id, grund, posten));
  if (abzug > 0) posten.push({ art: 'eingliederung', name: ERTRAGSPOSTEN.eingliederung, betrag: -abzug, buchung: 'eingliederung' });
  return posten;
}

// ── Reich ─────

/**
 * Regelmäßige Monatsbilanz eines Reichs (ohne Startgold, Bauten und Ausbildung — die sind einmalig).
 * @returns {{ einnahmen: number, ausgaben: number, saldo: number, posten: { schluessel: string, name: string, betrag: number }[] }}
 *          ausgaben ist positiv (Unterhalt + Sold); einnahmen nach Abzug der Eingliederung; in `posten` stehen
 *          Unterhalt, Sold und Eingliederung mit Minus (wie gebucht)
 */
export function bilanzReich(zustand, karte, reich) {
  const summe = { ertrag: 0, gebaeude: 0, unterhalt: 0, sold: -soldReich(zustand, reich), eingliederung: 0 };
  for (let id = 0; id < zustand.besitz.length; id++) {
    if (zustand.besitz[id] !== reich) continue;
    const grund = rechneGrund(zustand, karte, id, null);
    const gebaeude = rechneGebaeude(zustand, karte, id, grund, null);
    summe.ertrag += grund;
    summe.gebaeude += gebaeude;
    summe.eingliederung -= rechneAbzug(zustand, id, grund + gebaeude);
    summe.unterhalt -= ausgabenRegion(zustand, karte, id);
  }
  const posten = BUCHUNGSARTEN.filter((a) => a.regelmaessig)
    .map((a) => ({ schluessel: a.schluessel, name: a.name, betrag: summe[a.schluessel] ?? 0 }));
  // WARUM die Eingliederung bei den Einnahmen: Sie ist kein Kostenpunkt, sondern Ertrag, der noch fehlt
  const einnahmen = summe.ertrag + summe.gebaeude + summe.eingliederung;
  const ausgaben = -summe.unterhalt - summe.sold;
  return { einnahmen, ausgaben, saldo: einnahmen - ausgaben, posten };
}

/**
 * Ein Teil des Kassenbuchs als Liste mit Namen (z. B. Tooltip „letzter Monat“, inklusive Bauten).
 * @param {'monat'|'vormonat'|'gesamt'} teil
 * @returns {{ schluessel: string, name: string, betrag: number }[]}
 */
export function kassenbuch(zustand, reich, teil) {
  const betraege = zustand.reiche[reich].buch[teil];
  return BUCHUNGSARTEN.map((a) => ({ schluessel: a.schluessel, name: a.name, betrag: betraege[a.schluessel] }));
}

// ── Gebäude einer Region ─────

/**
 * Alle Gebäudetypen in Datenreihenfolge mit Stand und Grund (für das Regionsfenster).
 * `grund` = befehlPruefen für BAUEN durch `reich` (null = jetzt baubar). Fremdes Land → FREMD „Nicht dein Land“.
 * WARUM aus Sicht eines Reichs, nicht des Besitzers: Sonst stand in der Normandie (England) für den Spieler
 * Frankreich „baubar“ (Abnahme Runde 2, Soll-Befund 1). Die KI übergibt ab M4 ihr eigenes Reich.
 * @param {number} [reich] wer bauen würde; Standard: der Spieler
 * @returns {{ schluessel: string, name: string, stand: 'frei'|'imBau'|'fertig', fortschritt: number,
 *   kosten: number, wirkung: string, ertrag: number, unterhalt: number, bauMonate: number, erklaerung: string,
 *   grund: import('./befehle.js').Grund|null }[]}
 */
export function gebaeudeDerRegion(zustand, karte, id, reich = zustand.spieler) {
  const holding = zustand.holdings[id];
  const lage = lageDerKarte(karte).regionen[id];
  const grund = rechneGrund(zustand, karte, id, null);
  return GEBAEUDE.map((def) => {
    const fertig = holding.gebaeude.includes(def.schluessel);
    const bau = holding.bau && holding.bau.gebaeude === def.schluessel ? holding.bau : null;
    const fortschritt = fertig ? 1 : bau ? klemme((zustand.tag - bau.startTag) / Math.max(1, bau.fertigTag - bau.startTag), 0, 1) : 0;
    const ertrag = wirkungsBetrag(def, lage, grund);
    return {
      schluessel: def.schluessel, name: def.name, stand: fertig ? 'fertig' : bau ? 'imBau' : 'frei', fortschritt,
      kosten: def.kosten, wirkung: def.wirkungText ?? `${saldoText(ertrag)} Gold`, ertrag, unterhalt: def.unterhalt,
      bauMonate: def.bauTage / TAGE_PRO_MONAT, erklaerung: def.erklaerung,
      grund: befehlPruefen(zustand, karte, { art: 'BAUEN', reich, region: id, gebaeude: def.schluessel }),
    };
  });
}

// ── Kartenfilter ─────

/**
 * Werte je Region für die Kartenfilter (Grafik: `setzeWerte(modus, werte, spielerReich)`).
 * 'einnahmen' → alle Regionen · 'ausgaben' → nur die von `reich`, fremde = null (Ausgaben anderer Reiche sind geheim).
 * @param {'einnahmen'|'ausgaben'} modus
 * @param {number} [reich] aus wessen Sicht; Standard: der Spieler
 * @returns {(number|null)[]} Gold je Monat, Index = Regions-ID
 */
export function kartenWerte(zustand, karte, modus, reich = zustand.spieler) {
  if (modus === 'einnahmen') return zustand.besitz.map((_, id) => einnahmenRegion(zustand, karte, id));
  if (modus === 'ausgaben') return zustand.besitz.map((r, id) => (r === reich ? ausgabenRegion(zustand, karte, id) : null));
  throw new Error(`kartenWerte: unbekannter Modus „${String(modus)}“`);
}
