/**
 * befehle-heere.js — die Heer-Befehle AUSBILDEN und MARSCHIEREN: prüfen und ausführen.
 *
 * ZWECK:    befehle.js verteilt nach `art` hierher. Prüfen ändert nichts; Ausführen nur nach erfolgreicher Prüfung.
 * LIEST:    zustand (heere, holdings, besitz, reiche[].gold), karte (land, region), src/sim/wege.js, data/heere.js
 * SCHREIBT: zustand.heere, zustand.holdings[].ausbildung; Gold nur über buche() (kasse.js)
 * LIEFERT:  pruefeAusbilden(zustand, karte, b) → Grund|null · ausbilden(zustand, b)
 *           planeMarsch(zustand, karte, b) → { grund, marsch, etappe, belagern } · marschiere(zustand, b, marsch) → Heer-ID
 *           · ausbildungsKosten(anzahl)
 * REGEL:    Protokoll Runde 3, Entscheidung 3; Runde 4, Entscheidungen 1–5; Runde 6, Entscheidungen 1, 4 und 10. Befehle:
 *             { art: 'AUSBILDEN', reich, region, anzahl }  — eigene, nicht belagerte Holding mit fertiger Kaserne
 *             { art: 'MARSCHIEREN', reich, heer, zelle, anhaengen?, anzahl? }
 *               zelle = jede begehbare Landzelle (begehbareRegionen: eigen oder Kriegsgegner). Eigene Hauptort-Zelle =
 *               zur Burg, dort stationiert; Hauptort-Zelle eines Feindes → umgelenkt auf ihre Belagerungszelle
 *               (belagern, an EINER Stelle für Vorschau und Befehl: zielVon); sonst Feldlager.
 *               anhaengen = true hängt an einen laufenden Marsch einen Halt an (ohne / stehendes Heer: neuer Marsch).
 *               anzahl teilt ab — nur wenn das Heer steht (Garnison oder Lager); der Teil bekommt eine neue ID.
 *           Reihenfolge der Gründe wie bei BAUEN: Gültigkeit → „hier nie“ → „jetzt nicht“ → Suche (KEIN_WEG); die
 *           billigen Prüfungen alle vor der Suche (eine Suche ohne Weg kostet 18–59 ms); KEIN_WEG zuerst über die
 *           vorgemerkte Erreichbarkeit (erreichbar.js, < 0,01 ms), erst dann die Suche.
 *           Codes hier: REICH, REGION, ANZAHL, FREMD, KASERNE, BELAGERT, AUSBILDUNG, GOLD, HEER, ZELLE, MEER,
 *           SCHON_DA, WEGPUNKTE, KEIN_WEG.
 * WARUM planeMarsch liefert den fertigen Marsch: befehl() setzt genau ihn, marschVorschau rechnet die Tage aus genau
 *           ihm — eine Stelle, und die Suche läuft je Befehl nur einmal.
 * DEBUG:    `planeMarsch(spiel.zustand, spiel.karte, { art: 'MARSCHIEREN', reich: 1, heer: 1, zelle: 12345 })`
 */
import { SCHAR_MANN, AUSBILDUNG, MARSCH } from '../../data/heere.js';
import { grund, istId } from './grund.js';
import { buche } from './kasse.js';
import { sucheWeg } from './wege.js';
import { begehbareRegionen, belagerungsZelle, belagerungsZiel, GESPERRT, FEIND } from './krieg.js';
import { erreichbar } from './erreichbar.js';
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
  if (holding.belagerung) return grund('BELAGERT', 'Burg wird belagert');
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
 * @property {number} belagern  Region, deren Burg das Ziel belagert (Ziel = ihre Belagerungszelle), sonst −1
 */

/**
 * Die EINE Umlenkung: Die Hauptort-Zelle eines Kriegsgegners wird zu ihrer Belagerungszelle (Entscheidung 1).
 * @param {Uint8Array} maske begehbareRegionen des marschierenden Reichs
 * @returns {number} Zielzelle des Marschs
 */
export function zielVon(karte, maske, zelle) {
  const region = holdingAnZelle(karte, zelle);
  return region >= 0 && maske[region] === FEIND ? belagerungsZelle(karte, region) : zelle;
}

/**
 * Prüft einen Marschbefehl, sucht den Weg und baut den fertigen Marsch. Ändert nichts am Spielstand.
 * Ohne `anhaengen` (oder bei einem stehenden Heer): neuer Marsch ab der Zelle, auf der das Heer steht. Mit
 * `anhaengen` bei einem Heer im Marsch: die bisherige Route bleibt, die neue Etappe beginnt an ihrem Ende.
 * @returns {Plan}
 */
export function planeMarsch(zustand, karte, b) {
  const maske = istId(b.reich, zustand.reiche.length) ? begehbareRegionen(zustand, b.reich) : null;
  const ziel = maske && istId(b.zelle, karte.land.length) ? zielVon(karte, maske, b.zelle) : b.zelle;
  const g = pruefeMarschOhneWeg(zustand, karte, b, maske, ziel);
  if (g || !maske) return { grund: g, marsch: null, etappe: 0, belagern: -1 };
  const heer = /** @type {import('./heere.js').Heer} */ (heerNachId(zustand, b.heer));
  const alt = b.anhaengen === true ? heer.marsch : null;
  const start = alt ? alt.pfad[alt.pfad.length - 1] : heerZelle(karte, heer);
  const pfad = erreichbar(karte, maske, start, ziel) ? sucheWeg(zustand, karte, b.reich, start, ziel, maske) : null;
  if (!pfad) return { grund: grund('KEIN_WEG', 'Kein Weg dorthin'), marsch: null, etappe: 0, belagern: -1 };
  const r = belagerungsZiel(karte, ziel);
  const belagern = r >= 0 && maske[r] === FEIND ? r : -1;
  if (!alt) return { grund: null, marsch: { pfad, schritt: 0, punkte: 0, wegpunkte: [] }, etappe: 0, belagern };
  return { grund: null, ...verlaengere(alt, pfad), belagern };
}

/**
 * Hängt eine Etappe an einen laufenden Marsch: Pfad ab `schritt` kürzen, Indizes verschieben, erreichte Halte
 * streichen, das alte Ziel wird Zwischenhalt. `punkte` bleiben.
 * WARUM kürzen und `punkte` behalten: Das Heer steht danach auf pfad[0] mit derselben angebrochenen Strecke wie
 * vorher auf pfad[schritt] → kein Sprung auf der Karte, keine verlorene Strecke, gleicher Tagesweg; und der Pfad
 * wächst nie über die offenen Halte hinaus (höchstens hoechstWegpunkte Etappen im Spielstand).
 * @param {import('./heere.js').Marsch} alt @param {number[]} etappe Zellen vom alten Ziel bis zum neuen
 * @returns {{ marsch: import('./heere.js').Marsch, etappe: number }}
 */
function verlaengere(alt, etappe) {
  const kurz = alt.pfad.slice(alt.schritt);
  const halte = alt.wegpunkte.filter((i) => i > alt.schritt).map((i) => i - alt.schritt);
  if (kurz.length > 1) halte.push(kurz.length - 1); // steht das Heer schon auf dem alten Ziel, ist es kein Halt
  const marsch = { pfad: kurz.concat(etappe.slice(1)), schritt: 0, punkte: alt.punkte, wegpunkte: halte };
  return { marsch, etappe: kurz.length - 1 };
}

/** Offene Halte eines Marschs, das Ziel eingeschlossen (= Rechtsklicks des Spielers). @returns {number} */
function offeneHalte(m) {
  return m.wegpunkte.filter((i) => i > m.schritt).length + 1;
}

/**
 * Alle Gründe außer KEIN_WEG (ohne Suche). `ziel` = b.zelle nach zielVon.
 * @param {Uint8Array|null} maske null = unbekanntes Reich
 * @returns {import('./grund.js').Grund|null}
 */
function pruefeMarschOhneWeg(zustand, karte, b, maske, ziel) {
  if (!istId(b.reich, zustand.reiche.length)) return grund('REICH', 'Unbekanntes Reich');
  const heer = Number.isInteger(b.heer) ? heerNachId(zustand, b.heer) : undefined;
  if (!heer) return grund('HEER', 'Unbekanntes Heer');
  if (heer.reich !== b.reich) return grund('FREMD', 'Nicht dein Heer');
  if (!istId(b.zelle, karte.land.length)) return grund('ZELLE', 'Unbekannter Ort');
  if (b.anzahl !== undefined && !istScharen(b.anzahl, heer.staerke)) return grund('ANZAHL', 'Ungültige Anzahl');
  if (!karte.land[b.zelle]) return grund('MEER', 'Nicht auf dem Meer');
  if (maske[karte.region[ziel]] === GESPERRT) return grund('FREMD', 'Nicht dein Land');
  const m = heer.marsch;
  if (m && b.anzahl !== undefined && b.anzahl < heer.staerke) return grund('ANZAHL', 'Im Marsch nicht teilbar');
  if (!m && heerZelle(karte, heer) === ziel) return grund('SCHON_DA', 'Steht schon dort');
  // WARUM ohne Strg mit offenen Halten erlaubt: Rechtsklick ersetzt die Route — „direkt zum Ziel, Halte weg“.
  if (m && m.pfad[m.pfad.length - 1] === ziel && (b.anhaengen === true || offeneHalte(m) === 1)) {
    return grund('SCHON_DA', 'Zieht schon dorthin');
  }
  if (m && b.anhaengen === true && offeneHalte(m) >= MARSCH.hoechstWegpunkte) {
    return grund('WEGPUNKTE', `Höchstens ${MARSCH.hoechstWegpunkte} Wegpunkte`);
  }
  return null;
}

/**
 * Setzt das Heer (oder den abgeteilten Teil) auf den geplanten Marsch (nur nach planeMarsch ohne Grund). Beim
 * Teilen bleibt der Rest, wo er steht (Garnison oder Lager).
 * WARUM die angebrochene Strecke beim Umlenken (ohne anhaengen) verfällt: Der neue Pfad muss nicht über die nächste
 * Zelle des alten führen; das kostet höchstens einen Schritt (≤ 14 km). Beim Anhängen bleibt sie (verlaengere).
 * @param {import('./heere.js').Marsch} marsch aus planeMarsch
 * @returns {number} ID des marschierenden Heers (beim Teilen die des neuen Teils)
 */
export function marschiere(zustand, b, marsch) {
  const heer = /** @type {import('./heere.js').Heer} */ (heerNachId(zustand, b.heer));
  if (b.anzahl !== undefined && b.anzahl < heer.staerke) {
    heer.staerke -= b.anzahl;
    return neuesHeer(zustand, heer.reich, b.anzahl, -1, -1, marsch).id;
  }
  setzeOrt(heer, -1, -1, marsch);
  return heer.id;
}
