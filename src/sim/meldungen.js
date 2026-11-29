/**
 * meldungen.js — die EINE Stelle, die Meldungen in den Spielstand schreibt (Schlacht, Belagerung, Krieg …).
 *
 * ZWECK:    Die Sim meldet, was passiert ist; die Oberfläche zeigt neue Meldungen in der Meldungszeile.
 * LIEST:    data/krieg.js (MELDUNGEN)
 * SCHREIBT: zustand.meldungen, zustand.naechsteMeldungNr
 * LIEFERT:  melde(zustand, art, felder) → Meldung · REICHS_FELDER
 *           meldungBetrifft(zustand, meldung, reich) → boolean (betrifft die Meldung dieses Reich?)
 * REGEL:    Protokoll Runde 6, Entscheidung 9. Meldung = { nr, tag, art, …IDs und Zahlen } (nie Texte — den Text baut
 *           meldungText in abfragen-krieg.js). Arten: KRIEG, FRIEDEN, SCHLACHT, BELAGERUNG, BELAGERUNG_AUF, STURM,
 *           EINNAHME, HAUPTSTADT, VERNICHTET, HEIMKEHR. Höchstens MELDUNGEN.hoechstens, die älteste fällt heraus.
 *           Runde 7, Entscheidung 5: Jede Meldung nennt alle Reiche, die sie betrifft, in einem der REICHS_FELDER
 *           (BELAGERUNG_AUF also auch den Besitzer als `verteidiger`).
 * WARUM `nr` fortlaufend: Die Oberfläche merkt sich die letzte gesehene Nummer; am Tag allein erkennte sie nicht, ob
 *           zwei Meldungen am selben Tag neu sind, und die Kappung verschiebt die Indizes.
 * DEBUG:    `spiel.zustand.meldungen.filter((m) => meldungBetrifft(spiel.zustand, m, spiel.zustand.spieler))`
 */
import { MELDUNGEN } from '../../data/krieg.js';

/** Felder einer Meldung, die ein Reich nennen (Runde 7, Entscheidung 5; ein Test prüft alle melde()-Aufrufe). */
export const REICHS_FELDER = Object.freeze(['reich', 'gegner', 'sieger', 'verlierer', 'verteidiger', 'von']);

/**
 * Betrifft die Meldung dieses Reich? Genau dann, wenn eines ihrer REICHS_FELDER es nennt.
 * WARUM nicht der Besitz der Region: Die Oberfläche liest Meldungen später als sie entstehen; nach einer Einnahme
 * gehört die Region schon dem Eroberer, und der alte Besitzer sähe seine eigene Belagerung nicht mehr.
 * WARUM `zustand` als Parameter: Die Schnittstelle bleibt gleich, wenn später Bündnisse mitzählen.
 * @param {import('./zustand.js').Zustand} zustand @param {Record<string, unknown>} meldung @param {number} reich
 * @returns {boolean}
 */
export function meldungBetrifft(zustand, meldung, reich) {
  for (const f of REICHS_FELDER) if (meldung[f] === reich) return true;
  return false;
}

/** Erlaubte Arten (Tippfehler werfen statt still eine Meldung zu verlieren). */
const ARTEN = new Set(['KRIEG', 'FRIEDEN', 'SCHLACHT', 'BELAGERUNG', 'BELAGERUNG_AUF', 'STURM', 'EINNAHME', 'HAUPTSTADT',
  'VERNICHTET', 'HEIMKEHR']);

/**
 * Hängt eine Meldung an.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {string} art eine der ARTEN
 * @param {Record<string, number|boolean>} felder IDs und Zahlen (keine Objekte)
 * @returns {{ nr: number, tag: number, art: string }} die neue Meldung
 */
export function melde(zustand, art, felder) {
  if (!ARTEN.has(art)) throw new Error(`melde: unbekannte Art „${String(art)}“`);
  const meldung = { nr: zustand.naechsteMeldungNr, tag: zustand.tag, art, ...felder };
  zustand.naechsteMeldungNr += 1;
  zustand.meldungen.push(meldung);
  if (zustand.meldungen.length > MELDUNGEN.hoechstens) zustand.meldungen.shift();
  return meldung;
}
