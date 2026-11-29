/**
 * meldungen.js — die Meldungszeile unter der Leiste: die neueste Meldung, die den Spieler betrifft, verblasst nach 5 s.
 *
 * ZWECK:   Schlacht, Belagerung, Einnahme, Krieg, Frieden … erfährt der Spieler, ohne ein Fenster zu öffnen (§11:
 *          kein Fenster, kein Verlauf). Eine Zeile, z. B. „England nimmt Normandie ein (+2)“ — „(+2)“ = zwei weitere
 *          neue Meldungen, die er dabei verpasst hat (bei 4× kommen mehrere am selben Tag).
 * LIEST:   zustand.meldungen über src/sim/abfragen-krieg.js (meldungenSeit, meldungText), zustand.naechsteMeldungNr,
 *          zustand.spieler, src/sim/meldungen.js (meldungBetrifft — wen eine Meldung betrifft, sagt nur die Sim)
 * LIEFERT: erstelleMeldungen(leiste, karte) → { aktualisiere(zustand, jetzt) }   jetzt = ms (anzeige.jetzt)
 *          sammle(zustand, meldungen, reich) → { neueste, anzahl }
 *          zeilenText(text, anzahl) → „… (+n)“   (beide ohne DOM, getestet in tests/ui-meldungen.mjs)
 * REGEL:   Neue Meldungen erkennt die Zeile an der Nummer (`nr`), nie an der Länge der Liste (sie bleibt bei 30
 *          stehen) oder am Tag (mehrere je Tag). Die Objekte aus meldungenSeit gehören dem Spielstand: nur lesen.
 *          Beim ersten Aufruf und bei jedem Spielerwechsel (Reichswahl) gilt alles Bisherige als gesehen — sonst
 *          flutete die Vorgeschichte des anderen Reichs die Zeile.
 *          Je Bild nur ein Zahlenvergleich (naechsteMeldungNr); meldungenSeit (legt eine Liste an) nur bei Neuem.
 *          Klickt nie (`pointer-events: none`), damit Klicks auf die Karte darunter ankommen.
 * WARUM Echtzeit statt Spieltage: Bei 4× wären 5 Spieltage 0,6 s — zu kurz zum Lesen; in der Pause bliebe sie ewig.
 * DEBUG:   `spiel.zustand.meldungen.slice(-5)`
 */
import { meldungenSeit, meldungText } from '../sim/abfragen-krieg.js';
import { meldungBetrifft } from '../sim/meldungen.js';
import { zahlText } from '../kern/format.js';
import { baue, setzeText, setzeKlasse, setzeVerborgen } from './dom.js';

// Darstellung in Millisekunden (keine Spielwerte)
const SICHTBAR_MS = 5000;   // so lange steht die Zeile voll da (nach der letzten neuen Meldung)
const BLASS_MS = 600;       // danach blasst sie aus (= transition in style.css), dann `hidden`

/**
 * Aus neuen Meldungen (älteste zuerst) die neueste, die `reich` betrifft (meldungBetrifft der Sim), und wie viele.
 * @param {import('../sim/zustand.js').Zustand} z @param {readonly Record<string, any>[]} meldungen @param {number} reich
 * @returns {{ neueste: Record<string, any> | null, anzahl: number }}
 */
export function sammle(z, meldungen, reich) {
  let neueste = null, anzahl = 0;
  for (const m of meldungen) if (meldungBetrifft(z, m, reich)) { neueste = m; anzahl++; }
  return { neueste, anzahl };
}

/** @param {string} text @param {number} anzahl Meldungen in dieser Reihe (≥ 1) @returns {string} „text (+2)“ */
export function zeilenText(text, anzahl) {
  return anzahl > 1 ? `${text} (+${zahlText(anzahl - 1)})` : text;
}

/**
 * @param {HTMLElement} leiste die Leiste oben (die Zeile hängt mit top: 100 % darunter, auch wenn sie umbricht)
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 */
export function erstelleMeldungen(leiste, karte) {
  const el = baue(`<div id="meldung" hidden></div>`);
  leiste.append(el);

  let spieler = -1;   // für dieses Reich gilt `gesehen`
  let gesehen = -1;   // höchste schon verarbeitete Meldungsnummer
  let reihe = 0;      // Meldungen in der laufenden Reihe (bis die Zeile verblasst ist)
  let seit = -1;      // ms der letzten neuen Meldung, −1 = Zeile aus

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {number} jetzt ms (performance.now(), von main.js als anzeige.jetzt)
     */
    aktualisiere(z, jetzt) {
      const letzte = z.naechsteMeldungNr - 1;
      if (z.spieler !== spieler) {
        spieler = z.spieler; gesehen = letzte; reihe = 0; seit = -1;
        setzeVerborgen(el, true);
        return;
      }
      // WARUM zuerst abgelaufen prüfen: Lief zwischen zwei Aufrufen viel Zeit (verdecktes Fenster, Test), zählte
      // eine längst verblasste Reihe sonst noch mit („(+1)“ vor einer einzelnen neuen Meldung).
      if (seit >= 0 && jetzt - seit > SICHTBAR_MS + BLASS_MS) { seit = -1; reihe = 0; setzeVerborgen(el, true); }
      if (letzte > gesehen) {
        const { neueste, anzahl } = sammle(z, meldungenSeit(z, gesehen), spieler);
        gesehen = letzte;
        if (neueste) {
          reihe = (seit >= 0 ? reihe : 0) + anzahl;
          seit = jetzt;
          setzeText(el, zeilenText(meldungText(z, karte, neueste), reihe));
          setzeKlasse(el, 'blass', false);
          setzeVerborgen(el, false);
        }
      }
      if (seit < 0) return;
      const alter = jetzt - seit;
      setzeKlasse(el, 'blass', alter > SICHTBAR_MS);
      if (alter > SICHTBAR_MS + BLASS_MS) { seit = -1; reihe = 0; setzeVerborgen(el, true); }
    },
  };
}
