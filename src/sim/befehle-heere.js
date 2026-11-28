/**
 * befehle-heere.js — die Heer-Befehle AUSBILDEN und MARSCHIEREN: prüfen und ausführen.
 *
 * ZWECK:    befehle.js verteilt nach `art` hierher. Prüfen ändert nichts; Ausführen nur nach erfolgreicher Prüfung.
 * LIEST:    zustand (heere, holdings, besitz, reiche[].gold), karte (land, region), src/sim/wege.js, data/heere.js
 * SCHREIBT: zustand.heere, zustand.holdings[].ausbildung; Gold nur über buche() (kasse.js)
 * LIEFERT:  pruefeAusbilden(zustand, karte, b) → Grund|null · ausbilden(zustand, b)
 *           planeMarsch(zustand, karte, b) → { grund, marsch, etappe } · marschiere(zustand, b, marsch)
 *           · ausbildungsKosten(anzahl)
 * REGEL:    Protokoll Runde 3, Entscheidung 3; Runde 4, Entscheidungen 1–5. Befehle:
 *             { art: 'AUSBILDEN', reich, region, anzahl }      — eigene Holding mit fertiger Kaserne
 *             { art: 'MARSCHIEREN', reich, heer, zelle, anzahl? } — zelle = Hauptort-Zelle einer eigenen Holding;
 *                                                                    anzahl teilt ab (nur im Stand, der Teil
 *                                                                    bekommt eine neue ID)
 *           Reihenfolge der Gründe wie bei BAUEN: Gültigkeit → „hier nie“ → „jetzt nicht“ → Suche (KEIN_WEG).
 *           Codes hier: REICH, REGION, ANZAHL, FREMD, KASERNE, AUSBILDUNG, GOLD, HEER, ZELLE, MEER, SCHON_DA,
 *           KEIN_WEG.
 * WARUM planeMarsch liefert den fertigen Marsch: befehl() setzt genau ihn, marschVorschau rechnet die Tage aus genau
 *           ihm — eine Stelle, und die Suche läuft je Befehl nur einmal.
 * DEBUG:    `planeMarsch(spiel.zustand, spiel.karte, { art: 'MARSCHIEREN', reich: 1, heer: 1, zelle: 12345 })`
 */
import { SCHAR_MANN, AUSBILDUNG } from '../../data/heere.js';
import { grund, istId } from './grund.js';
import { buche } from './kasse.js';
import { sucheWeg } from './wege.js';
import { heerNachId, heerZelle, holdingAnZelle, neuesHeer, setzeOrt } from './heere.js';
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
 * @typedef {Object} Plan
 * @property {import('./grund.js').Grund|null} grund  null = erlaubt
 * @property {import('./heere.js').Marsch|null} marsch der Marsch, den befehl() setzen würde (neues Objekt)
 * @property {number} etappe  Index in marsch.pfad, ab dem die neue Etappe beginnt (für die Vorschau-Linie)
 */

/**
 * Prüft einen Marschbefehl, sucht den Weg und baut den fertigen Marsch. Ändert nichts am Spielstand.
 * @returns {Plan}
 */
export function planeMarsch(zustand, karte, b) {
  const g = pruefeMarschOhneWeg(zustand, karte, b);
  if (g) return { grund: g, marsch: null, etappe: 0 };
  const heer = /** @type {import('./heere.js').Heer} */ (heerNachId(zustand, b.heer));
  const pfad = sucheWeg(zustand, karte, b.reich, heerZelle(karte, heer), b.zelle);
  if (!pfad) return { grund: grund('KEIN_WEG', 'Kein Weg dorthin'), marsch: null, etappe: 0 };
  return { grund: null, marsch: { pfad, schritt: 0, punkte: 0, wegpunkte: [] }, etappe: 0 };
}

/** Alle Gründe außer KEIN_WEG (ohne Suche). @returns {import('./grund.js').Grund|null} */
function pruefeMarschOhneWeg(zustand, karte, b) {
  if (!istId(b.reich, zustand.reiche.length)) return grund('REICH', 'Unbekanntes Reich');
  const heer = Number.isInteger(b.heer) ? heerNachId(zustand, b.heer) : undefined;
  if (!heer) return grund('HEER', 'Unbekanntes Heer');
  if (heer.reich !== b.reich) return grund('FREMD', 'Nicht dein Heer');
  if (!istId(b.zelle, karte.land.length)) return grund('ZELLE', 'Unbekannter Ort');
  if (b.anzahl !== undefined && !istScharen(b.anzahl, heer.staerke)) return grund('ANZAHL', 'Ungültige Anzahl');
  if (!karte.land[b.zelle]) return grund('MEER', 'Nicht auf dem Meer');
  if (zustand.besitz[karte.region[b.zelle]] !== b.reich) return grund('FREMD', 'Nicht dein Land');
  if (holdingAnZelle(karte, b.zelle) < 0) return grund('ZELLE', 'Nur Burgen als Ziel');
  if (heer.marsch && b.anzahl !== undefined && b.anzahl < heer.staerke) return grund('ANZAHL', 'Im Marsch nicht teilbar');
  if (!heer.marsch && heerZelle(karte, heer) === b.zelle) return grund('SCHON_DA', 'Steht schon dort');
  if (heer.marsch && heer.marsch.pfad[heer.marsch.pfad.length - 1] === b.zelle) return grund('SCHON_DA', 'Zieht schon dorthin');
  return null;
}

/**
 * Setzt das Heer (oder den abgeteilten Teil) auf den geplanten Marsch (nur nach planeMarsch ohne Grund).
 * WARUM die angebrochene Strecke beim Umlenken verfällt: Der neue Pfad muss nicht über die nächste Zelle des alten
 * führen; das kostet höchstens einen Schritt (≤ 14 km).
 * @param {import('./heere.js').Marsch} marsch aus planeMarsch
 */
export function marschiere(zustand, b, marsch) {
  const heer = /** @type {import('./heere.js').Heer} */ (heerNachId(zustand, b.heer));
  if (b.anzahl !== undefined && b.anzahl < heer.staerke) {
    heer.staerke -= b.anzahl;
    neuesHeer(zustand, heer.reich, b.anzahl, -1, -1, marsch);
    return;
  }
  setzeOrt(heer, -1, -1, marsch);
}
