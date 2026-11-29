/**
 * abteilen.js — Zeile „Abteilen  [−] 300 Mann [+]  [Hälfte]“ im Heer-Fenster (Runde 5, Nutzerwunsch 3).
 *
 * ZWECK:   Ein Teil eines stehenden Heers soll losziehen können, der Rest bleibt. Die Zeile stellt nur die Anzahl
 *          ein (anzeige.teilung, 0 = ganzes Heer); den Teil schickt erst der nächste Rechtsklick los (main.js →
 *          MARSCHIEREN mit `anzahl`). Heißt: Abteilen = Teil wählen und wegschicken — am selben Ort legt die Sim
 *          Heere zusammen (Regel M2/M2b), zwei Heere nebeneinander gibt es also nicht.
 * LIEST:   data/heere.js (SCHAR_MANN = Schrittweite), src/kern/format.js
 * LIEFERT: erstelleAbteilen(eltern, aktionen) → { aktualisiere(info, teilung) }
 *          · naechsteTeilung(staerke, teil, knopf) → Mann (rein, für Knöpfe und tests/tasten.mjs)
 *          info = heerInfo des EINEN gewählten eigenen Heers oder null (Zeile aus)
 * REGEL:   Sichtbar nur bei einem eigenen, stehenden Heer (Garnison oder Lager) mit mindestens zwei Scharen —
 *          die Sim teilt im Marsch nicht („Im Marsch nicht teilbar“), und ein Teil lässt mindestens eine Schar zurück.
 *          Werte 0, 100 … Stärke − 100 in Schritten von SCHAR_MANN. Die Knöpfe rechnen den nächsten Wert und rufen
 *          `aktionen.teilung(n)`; die Projektleitung kappt noch einmal auf gültige Werte (Vertrag Runde 5).
 *          Kein `disabled`: an den Grenzen bleibt der Knopf klickbar und ändert nichts (Klasse `gesperrt`).
 *          Aufbauen + Aktualisieren: Knoten einmal, danach nur Text/Klasse; ein Klick liest die Werte erst beim Klicken.
 * DEBUG:   spiel.hud.aktualisiere(spiel.zustand, { ...anzeige, heere: [id], teilung: 300 })
 */
import { SCHAR_MANN } from '../../data/heere.js';
import { zahlText } from '../kern/format.js';
import { baue, setzeText, setzeTitel, setzeKlasse, setzeVerborgen } from './dom.js';

/** Kleinste teilbare Stärke: ein Teil und ein Rest von je einer Schar. */
const MINDEST = 2 * SCHAR_MANN;

/** @param {number} n Mann @returns {number} auf ganze Scharen abgerundet */
const scharen = (n) => Math.floor(n / SCHAR_MANN) * SCHAR_MANN;

/**
 * Nächster Wert der Teilung nach einem Knopf (rein, in Node getestet: tests/tasten.mjs).
 * @param {number} staerke Mann im Heer @param {number} teil jetzige Teilung (0 = aus)
 * @param {'weniger'|'mehr'|'haelfte'} knopf
 * @returns {number} 0 oder SCHAR_MANN … staerke − SCHAR_MANN; unverändert an den Grenzen und unter MINDEST
 */
export function naechsteTeilung(staerke, teil, knopf) {
  if (staerke < MINDEST) return 0;
  const hoechstens = staerke - SCHAR_MANN;
  if (knopf === 'weniger') return Math.max(0, Math.min(hoechstens, teil - SCHAR_MANN));
  if (knopf === 'mehr') return Math.min(hoechstens, Math.max(0, teil + SCHAR_MANN));
  return Math.max(SCHAR_MANN, scharen(staerke / 2));
}

/**
 * @param {HTMLElement} eltern das Heer-Fenster
 * @param {{ teilung: (anzahl: number) => void }} aktionen
 */
export function erstelleAbteilen(eltern, aktionen) {
  const el = baue(`
    <div class="abteilen" hidden>
      <span class="name">Abteilen</span>
      <span class="tat">
        <button class="schritt weniger" title="${zahlText(SCHAR_MANN)} Mann weniger abteilen">−</button>
        <span class="wert"></span>
        <button class="schritt mehr" title="${zahlText(SCHAR_MANN)} Mann mehr abteilen">+</button>
        <button class="haelfte">Hälfte</button>
      </span>
    </div>`);
  eltern.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const wert = $('.wert'), weniger = $('.weniger'), mehr = $('.mehr'), haelfte = $('.haelfte');
  setzeTitel($('.name'), 'Einen Teil abzählen; der nächste Rechtsklick schickt nur ihn los, der Rest bleibt stehen');

  let staerke = 0;   // Stärke des Heers, für das die Zeile gerade steht (0 = Zeile aus)
  let teil = 0;      // zuletzt gezeigte Teilung

  const hoechstens = () => staerke - SCHAR_MANN;
  /** Knopf → nächster Wert; nur bei echter Änderung an main.js (an den Grenzen keine Wirkung). */
  const druecke = (knopf) => {
    const neu = naechsteTeilung(staerke, teil, knopf);
    if (neu !== teil) aktionen.teilung(neu);
  };
  weniger.onclick = () => druecke('weniger');
  mehr.onclick = () => druecke('mehr');
  haelfte.onclick = () => druecke('haelfte');

  return {
    /**
     * @param {null | { staerke: number, lage: string }} info eigenes gewähltes Heer (nur eines) oder null
     * @param {number} teilung anzeige.teilung (Mann, 0 = ganzes Heer)
     */
    aktualisiere(info, teilung) {
      const zeigen = info !== null && info.lage !== 'marsch' && info.staerke >= MINDEST;
      setzeVerborgen(el, !zeigen);
      if (!zeigen) { staerke = 0; teil = 0; return; }
      staerke = info.staerke; teil = teilung;
      // WARUM „—“ statt „0 Mann“: 0 heißt „nichts abgeteilt, das ganze Heer zieht“.
      setzeText(wert, teil > 0 ? `${zahlText(teil)} Mann` : '—');
      setzeTitel(wert, teil > 0 ? `Bleiben stehen: ${zahlText(staerke - teil)} Mann` : 'Nichts abgeteilt: das ganze Heer zieht');
      setzeKlasse(weniger, 'gesperrt', teil <= 0);
      setzeKlasse(mehr, 'gesperrt', teil >= hoechstens());
      setzeTitel(haelfte, `${zahlText(naechsteTeilung(staerke, teil, 'haelfte'))} Mann abteilen`);
    },
  };
}
