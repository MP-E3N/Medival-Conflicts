/**
 * befehle-heere.js — die Heer-Befehle AUSBILDEN und MARSCHIEREN: prüfen und ausführen.
 *
 * ZWECK:    befehle.js verteilt nach `art` hierher. Prüfen ändert nichts; Ausführen nur nach erfolgreicher Prüfung.
 * LIEST:    zustand (heere, holdings, besitz, reiche[].gold), src/sim/wege.js, data/heere.js
 * SCHREIBT: zustand.heere, zustand.holdings[].ausbildung; Gold nur über buche() (kasse.js)
 * LIEFERT:  pruefeAusbilden(zustand, karte, b) → Grund|null · ausbilden(zustand, b)
 *           planeMarsch(zustand, karte, b) → { grund, pfad } · marschiere(zustand, b, pfad) · ausbildungsKosten(anzahl)
 * REGEL:    Protokoll Runde 3, Entscheidung 3. Befehle:
 *             { art: 'AUSBILDEN', reich, region, anzahl }      — eigene Holding mit fertiger Kaserne
 *             { art: 'MARSCHIEREN', reich, heer, ziel, anzahl? } — ziel = eigene Region; anzahl teilt ab (nur
 *                                                                    stationiert, der Teil bekommt eine neue ID)
 *           Reihenfolge der Gründe wie bei BAUEN: Gültigkeit → „hier nie“ → „jetzt nicht“.
 *           Codes hier: REICH, REGION, ANZAHL, FREMD, KASERNE, AUSBILDUNG, GOLD, HEER, SCHON_DA, KEIN_WEG.
 * WARUM planeMarsch liefert den Pfad mit: befehl() braucht ihn zum Ausführen — so läuft die Suche nur einmal.
 * DEBUG:    `planeMarsch(spiel.zustand, spiel.karte, { art: 'MARSCHIEREN', reich: 1, heer: 1, ziel: 5 })`
 */
import { SCHAR_MANN, AUSBILDUNG } from '../../data/heere.js';
import { grund, istId } from './grund.js';
import { buche } from './kasse.js';
import { sucheWeg } from './wege.js';
import { heerNachId, heerZelle, neuesHeer } from './heere.js';
import { goldText } from '../kern/format.js';

/** Schlüssel der Kaserne in data/gebaeude.js. */
const KASERNE = 'kaserne';

/** @param {number} anzahl Mann @returns {number} Gold für die Ausbildung */
export function ausbildungsKosten(anzahl) {
  return (anzahl / SCHAR_MANN) * AUSBILDUNG.kostenJeSchar;
}

/** @returns {boolean} ganze Scharen, mindestens eine, höchstens `hoechstens` Mann */
function istScharen(anzahl, hoechstens) {
  return Number.isInteger(anzahl) && anzahl > 0 && anzahl % SCHAR_MANN === 0 && anzahl <= hoechstens;
}

// ── AUSBILDEN ─────

/**
 * @returns {import('./grund.js').Grund|null}
 */
export function pruefeAusbilden(zustand, _karte, b) {
  if (!istId(b.reich, zustand.reiche.length)) return grund('REICH', 'Unbekanntes Reich');
  if (!istId(b.region, zustand.holdings.length)) return grund('REGION', 'Unbekannte Region');
  if (!istScharen(b.anzahl, AUSBILDUNG.hoechstMann)) return grund('ANZAHL', `${SCHAR_MANN} bis ${AUSBILDUNG.hoechstMann} Mann`);
  if (zustand.besitz[b.region] !== b.reich) return grund('FREMD', 'Nicht dein Land');
  const holding = zustand.holdings[b.region];
  if (!holding.gebaeude.includes(KASERNE)) {
    return holding.bau?.gebaeude === KASERNE ? grund('KASERNE', 'Kaserne wird gebaut') : grund('KASERNE', 'Keine Kaserne');
  }
  if (holding.ausbildung) return grund('AUSBILDUNG', 'Ausbildung läuft');
  const fehlt = ausbildungsKosten(b.anzahl) - zustand.reiche[b.reich].gold;
  if (fehlt > 0) return grund('GOLD', `Es fehlen ${goldText(fehlt)} Gold`);
  return null;
}

/** Bucht die Kosten und beginnt die Ausbildung (nur nach pruefeAusbilden). */
export function ausbilden(zustand, b) {
  buche(zustand, b.reich, 'ausbildung', -ausbildungsKosten(b.anzahl));
  zustand.holdings[b.region].ausbildung = { anzahl: b.anzahl, startTag: zustand.tag, fertigTag: zustand.tag + AUSBILDUNG.tage };
}

// ── MARSCHIEREN ─────

/**
 * Prüft einen Marschbefehl und sucht den Weg.
 * @returns {{ grund: import('./grund.js').Grund|null, pfad: number[]|null }}
 */
export function planeMarsch(zustand, karte, b) {
  const g = pruefeMarschOhneWeg(zustand, b);
  if (g) return { grund: g, pfad: null };
  const heer = /** @type {import('./heere.js').Heer} */ (heerNachId(zustand, b.heer));
  const pfad = sucheWeg(zustand, karte, b.reich, heerZelle(karte, heer), karte.regionen[b.ziel].zelle);
  return pfad ? { grund: null, pfad } : { grund: grund('KEIN_WEG', 'Kein Weg dorthin'), pfad: null };
}

/** Alle Gründe außer KEIN_WEG (ohne Suche). @returns {import('./grund.js').Grund|null} */
function pruefeMarschOhneWeg(zustand, b) {
  if (!istId(b.reich, zustand.reiche.length)) return grund('REICH', 'Unbekanntes Reich');
  const heer = Number.isInteger(b.heer) ? heerNachId(zustand, b.heer) : undefined;
  if (!heer) return grund('HEER', 'Unbekanntes Heer');
  if (heer.reich !== b.reich) return grund('FREMD', 'Nicht dein Heer');
  if (!istId(b.ziel, zustand.holdings.length)) return grund('REGION', 'Unbekannte Region');
  if (b.anzahl !== undefined && !istScharen(b.anzahl, heer.staerke)) return grund('ANZAHL', 'Ungültige Anzahl');
  if (zustand.besitz[b.ziel] !== b.reich) return grund('FREMD', 'Nicht dein Land');
  if (heer.marsch && b.anzahl !== undefined && b.anzahl < heer.staerke) return grund('ANZAHL', 'Teilen nur in Holding');
  if (heer.region === b.ziel) return grund('SCHON_DA', 'Steht schon dort');
  if (heer.marsch && heer.marsch.ziel === b.ziel) return grund('SCHON_DA', 'Zieht schon dorthin');
  return null;
}

/**
 * Setzt das Heer (oder den abgeteilten Teil) auf den Pfad. Ein Heer im Marsch beginnt neu ab seiner Zelle.
 * WARUM die angebrochene Strecke verfällt: Der neue Pfad muss nicht über die nächste Zelle des alten führen;
 * das kostet höchstens einen Schritt (≤ 14 km).
 */
export function marschiere(zustand, b, pfad) {
  const heer = /** @type {import('./heere.js').Heer} */ (heerNachId(zustand, b.heer));
  const marsch = { ziel: b.ziel, pfad, schritt: 0, punkte: 0 };
  if (b.anzahl !== undefined && b.anzahl < heer.staerke) {
    heer.staerke -= b.anzahl;
    neuesHeer(zustand, heer.reich, b.anzahl, -1, marsch);
    return;
  }
  heer.region = -1;
  heer.marsch = marsch;
}
