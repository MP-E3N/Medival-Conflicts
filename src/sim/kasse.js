/**
 * kasse.js — die EINZIGE Stelle, die Gold bewegt: Kasse je Reich mit Kassenbuch nach Buchungsarten.
 *
 * ZWECK:    Jede Goldänderung läuft über `buche()` und landet im Kassenbuch. So stimmen Anzeige („Gold 1.240“,
 *           Aufschlüsselung im Tooltip) und Kasse immer überein. Lehre aus Kronwege M4 (Lernbuch Spielmechanik).
 * LIEST:    data/wirtschaft.js (BUCHUNGSARTEN)
 * SCHREIBT: zustand.reiche[r].gold, zustand.reiche[r].buch
 * LIEFERT:  neueKasse() → { gold, buch } · buche(zustand, reich, art, betrag) · schliesseMonat(zustand)
 * REGEL:    Protokoll Runde 2, Entscheidungen 7–8; Regel-Prüfer `goldNurKasse` (`.gold` schreibt nur diese Datei).
 *           Invariante: gold === Σ buch.gesamt (das Startgold ist selbst eine Buchung).
 *           buche() prüft keine Deckung: Ob Gold reicht, prüft befehlPruefen (GOLD). Der Sold (ab M2) wird immer
 *           gebucht und darf das Gold negativ machen — die Folge (Desertion) regelt heere.js, nicht die Kasse.
 * WARUM kein Einzelbuchungs-Logbuch: 33 Reiche × 3 Buchungen × 100 Holdings je Monat wüchse ohne Ende; das Buch hat
 *           je Art einen Betrag für den laufenden Monat, den Vormonat und seit Spielbeginn — feste Größe, reines JSON.
 * DEBUG:    `spiel.zustand.reiche[spiel.zustand.spieler].buch`
 */
import { BUCHUNGSARTEN } from '../../data/wirtschaft.js';

/** Buchungsart nach Schlüssel. WARUM Map: `ARTEN.has('constructor')` ist false, bei einem Objekt nicht. */
const ARTEN = new Map(BUCHUNGSARTEN.map((a) => [a.schluessel, a]));

/** @typedef {Record<string, number>} Betraege  Gold je Buchungsart */
/** @typedef {{ monat: Betraege, vormonat: Betraege, gesamt: Betraege }} Kassenbuch */

/** @returns {Betraege} jede Buchungsart mit 0 — feste Form, damit HUD und Tests nie `undefined` sehen */
function leereBetraege() {
  return Object.fromEntries(BUCHUNGSARTEN.map((a) => [a.schluessel, 0]));
}

/**
 * Leere Kasse für ein neues Reich. Das Startgold kommt danach per `buche(…, 'start', …)` hinein.
 * @returns {{ gold: number, buch: Kassenbuch }}
 */
export function neueKasse() {
  return { gold: 0, buch: { monat: leereBetraege(), vormonat: leereBetraege(), gesamt: leereBetraege() } };
}

/**
 * Bucht Gold auf ein Reich. Wirft bei jedem falschen Aufruf, statt still falsch zu rechnen.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {number} reich Reichs-ID
 * @param {string} art Schlüssel aus BUCHUNGSARTEN
 * @param {number} betrag ganze Zahl; Einnahmen ≥ 0, Ausgaben ≤ 0 (Vorzeichen = richtung der Art)
 */
export function buche(zustand, reich, art, betrag) {
  const def = ARTEN.get(art);
  if (!def) throw new Error(`buche: unbekannte Buchungsart „${String(art)}“`);
  if (!Number.isInteger(betrag)) throw new Error(`buche: Betrag muss eine ganze Zahl sein, war ${String(betrag)} (${art})`);
  if (betrag * def.richtung < 0) throw new Error(`buche: ${art} verlangt ${def.richtung > 0 ? 'Betrag ≥ 0' : 'Betrag ≤ 0'}, war ${betrag}`);
  const kasse = zustand.reiche[reich];
  if (!Number.isInteger(reich) || !kasse) throw new Error(`buche: unbekanntes Reich ${String(reich)}`);
  kasse.gold += betrag;
  kasse.buch.monat[art] += betrag;
  kasse.buch.gesamt[art] += betrag;
}

/**
 * Schließt den Monat aller Reiche ab: Der laufende Monat wird Vormonat, der neue beginnt bei 0.
 * REGEL: Erst alle Monatsbuchungen, dann abschließen (Entscheidung 8) — sonst fehlt der Ertrag im Vormonat.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 */
export function schliesseMonat(zustand) {
  for (const kasse of zustand.reiche) {
    kasse.buch.vormonat = kasse.buch.monat;
    kasse.buch.monat = leereBetraege();
  }
}
