/**
 * befehle.js — der einzige Weg, wie Spieler (und ab M4 die KI) den Spielstand ändern.
 *
 * ZWECK:    Erst prüfen (`befehlPruefen` → Grund in einer Zeile für das HUD), dann ausführen (`befehl`).
 *           Ein verbotener Befehl ändert NICHTS am Spielstand.
 * LIEST:    zustand, src/sim/lage.js (Küste, Bergland), data/gebaeude.js; Heer-Befehle in befehle-heere.js
 * SCHREIBT: zustand.holdings[id].bau, zustand.spieler; Gold nur über buche() (kasse.js)
 * LIEFERT:  befehlPruefen(zustand, karte, befehl) → null | { code, text }
 *           befehl(zustand, karte, befehl) → { ok: true } | { ok: false, grund: { code, text } }; bei MARSCHIEREN
 *             { ok: true, heer } = ID des marschierenden Heers (bei `anzahl` < Stärke die des abgeteilten Teils)
 *           bedingungErfuellt(def, lage) · GEBAEUDE_NACH_SCHLUESSEL
 * REGEL:    Protokoll Runde 2, Entscheidungen 2 und 9; Runde 3, Entscheidung 3. Befehle:
 *             { art: 'BAUEN', reich, region, gebaeude }  — reich muss die Region besitzen
 *             { art: 'REICH_WAEHLEN', reich }            — nur an Tag 0, ändert nur `spieler`
 *             { art: 'AUSBILDEN', … } und { art: 'MARSCHIEREN', … } — siehe befehle-heere.js
 *             { art: 'KRIEG_ERKLAEREN', … } und { art: 'FRIEDEN', … } — siehe befehle-krieg.js (Runde 6)
 *           Grund-Codes hier: BEFEHL, REICH, REGION, GEBAEUDE, FREMD, FERTIG, IM_BAU, BAUPLATZ, KUESTE, BERGLAND,
 *           GOLD, NUR_TAG_0, EIGEN, OHNE_LAND; die Heer- und Kriegs-Codes stehen in befehle-heere.js und
 *           befehle-krieg.js. Der Text ist deutsch und
 *           höchstens 25 Zeichen lang (HUD-Zeile).
 * WARUM Code + Text: KI und Tests prüfen den Code, das HUD zeigt den Text — Umformulieren bricht nichts.
 * DEBUG:    `befehlPruefen(spiel.zustand, spiel.karte, { art: 'BAUEN', reich: 0, region: 0, gebaeude: 'markt' })`
 */
import { GEBAEUDE } from '../../data/gebaeude.js';
import { lageDerKarte } from './lage.js';
import { buche } from './kasse.js';
import { grund, istId } from './grund.js';
import { pruefeAusbilden, ausbilden, planeMarsch, marschiere } from './befehle-heere.js';
import { pruefeKriegErklaeren, kriegErklaeren, pruefeFrieden, frieden } from './befehle-krieg.js';
import { goldText } from '../kern/format.js';

/** Gebäude nach Schlüssel. WARUM Map: `'constructor' in {}` ist wahr — ein Objekt hielte das für ein Gebäude. */
export const GEBAEUDE_NACH_SCHLUESSEL = new Map(GEBAEUDE.map((g) => [g.schluessel, g]));

/** @typedef {import('./grund.js').Grund} Grund */

/**
 * Darf das Gebäude in einer Region mit dieser Lage stehen?
 * @param {import('../../data/gebaeude.js').GebaeudeDef} def
 * @param {import('./lage.js').RegionsLage} lage
 * @returns {boolean}
 */
export function bedingungErfuellt(def, lage) {
  if (!def.bedingung) return true;
  if (def.bedingung.art === 'kueste') return lage.kueste;
  if (def.bedingung.art === 'bergland') return lage.bergland >= (def.bedingung.ab ?? 0);
  throw new Error(`Gebäude ${def.schluessel}: unbekannte Bedingung „${def.bedingung.art}“`);
}

// ── Prüfen ─────

/**
 * Prüft einen Befehl, ohne etwas zu ändern.
 * @param {import('./zustand.js').Zustand} zustand
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {any} b Befehl
 * @returns {Grund|null} null = erlaubt
 */
export function befehlPruefen(zustand, karte, b) {
  if (!b || typeof b !== 'object') return grund('BEFEHL', 'Unbekannter Befehl');
  if (b.art === 'BAUEN') return pruefeBauen(zustand, karte, b);
  if (b.art === 'REICH_WAEHLEN') return pruefeReichWaehlen(zustand, b);
  if (b.art === 'AUSBILDEN') return pruefeAusbilden(zustand, karte, b);
  if (b.art === 'MARSCHIEREN') return planeMarsch(zustand, karte, b).grund;
  if (b.art === 'KRIEG_ERKLAEREN') return pruefeKriegErklaeren(zustand, b);
  if (b.art === 'FRIEDEN') return pruefeFrieden(zustand, b);
  return grund('BEFEHL', 'Unbekannter Befehl');
}

/**
 * Reihenfolge: erst Gültigkeit (REICH, REGION, GEBAEUDE, FREMD), dann dauerhafte Gründe (FERTIG, KUESTE,
 * BERGLAND), zuletzt vorübergehende (IM_BAU, BAUPLATZ, GOLD).
 * WARUM dauerhaft vor vorübergehend: Der dauerhafte Grund sagt „hier nie“, der vorübergehende nur „jetzt nicht“.
 * Sonst stand beim Hafen im Binnenland „Anderer Bau läuft“, und der Spieler hätte vergeblich gewartet (Testrunde 2).
 * @returns {Grund|null}
 */
function pruefeBauen(zustand, karte, b) {
  if (!istId(b.reich, zustand.reiche.length)) return grund('REICH', 'Unbekanntes Reich');
  if (!istId(b.region, zustand.holdings.length)) return grund('REGION', 'Unbekannte Region');
  const def = typeof b.gebaeude === 'string' ? GEBAEUDE_NACH_SCHLUESSEL.get(b.gebaeude) : undefined;
  if (!def) return grund('GEBAEUDE', 'Unbekanntes Gebäude');
  if (zustand.besitz[b.region] !== b.reich) return grund('FREMD', 'Nicht dein Land');
  const holding = zustand.holdings[b.region];
  if (holding.gebaeude.includes(def.schluessel)) return grund('FERTIG', 'Schon gebaut');
  const lage = lageDerKarte(karte).regionen[b.region];
  if (!bedingungErfuellt(def, lage)) {
    return def.bedingung?.art === 'kueste' ? grund('KUESTE', 'Nur an der Küste') : grund('BERGLAND', 'Zu wenig Bergland');
  }
  if (holding.bau && holding.bau.gebaeude === def.schluessel) return grund('IM_BAU', 'Wird gebaut');
  if (holding.bau) return grund('BAUPLATZ', 'Anderer Bau läuft');
  const fehlt = def.kosten - zustand.reiche[b.reich].gold;
  if (fehlt > 0) return grund('GOLD', `Es fehlen ${goldText(fehlt)} Gold`);
  return null;
}

/** @returns {Grund|null} */
function pruefeReichWaehlen(zustand, b) {
  if (!istId(b.reich, zustand.reiche.length)) return grund('REICH', 'Unbekanntes Reich');
  if (zustand.tag !== 0) return grund('NUR_TAG_0', 'Nur zu Spielbeginn');
  if (b.reich === zustand.spieler) return grund('EIGEN', 'Schon dein Reich');
  if (!zustand.besitz.includes(b.reich)) return grund('OHNE_LAND', 'Reich ohne Land');
  return null;
}

// ── Ausführen ─────

/**
 * Prüft und führt aus. Verbotene Befehle ändern nichts.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @param {any} b Befehl
 * @returns {{ ok: true, heer?: number } | { ok: false, grund: Grund }} heer nur bei MARSCHIEREN
 * WARUM MARSCHIEREN vorab: Prüfen und Ausführen brauchen denselben geplanten Marsch — so wird er nur einmal gesucht.
 * WARUM `heer` zurück: Nach dem Abteilen wählt die Auswahl den neuen Teil (Runde 5, Entscheidung 3) — dessen ID
 *   kennt nur befehl().
 */
export function befehl(zustand, karte, b) {
  if (b && typeof b === 'object' && b.art === 'MARSCHIEREN') {
    const plan = planeMarsch(zustand, karte, b);
    if (plan.grund) return { ok: false, grund: plan.grund };
    const heer = marschiere(zustand, b, /** @type {import('./heere.js').Marsch} */ (plan.marsch));
    return { ok: true, heer };
  }
  const g = befehlPruefen(zustand, karte, b);
  if (g) return { ok: false, grund: g };
  if (b.art === 'BAUEN') {
    const def = /** @type {import('../../data/gebaeude.js').GebaeudeDef} */ (GEBAEUDE_NACH_SCHLUESSEL.get(b.gebaeude));
    buche(zustand, b.reich, 'bau', -def.kosten);
    zustand.holdings[b.region].bau = { gebaeude: def.schluessel, startTag: zustand.tag, fertigTag: zustand.tag + def.bauTage };
  } else if (b.art === 'AUSBILDEN') {
    ausbilden(zustand, b);
  } else if (b.art === 'KRIEG_ERKLAEREN') {
    kriegErklaeren(zustand, b);
  } else if (b.art === 'FRIEDEN') {
    frieden(zustand, karte, b);
  } else if (b.art === 'REICH_WAEHLEN') {
    zustand.spieler = b.reich;
  }
  return { ok: true };
}
