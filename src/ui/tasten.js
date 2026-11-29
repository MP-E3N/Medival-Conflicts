/**
 * tasten.js — die EINE Tastentabelle: welche Taste was tut und wie sie in Hilfe und Tooltips heißt.
 *
 * ZWECK:   main.js (Auswertung), hud.js (Titel, Filterknöpfe), hilfe.js (Tabelle), regionsfenster.js und
 *          heerfenster.js (Titel, Bedienzeile) lesen nur von hier. Eine Taste ändern = eine Zeile hier ändern.
 * LIEFERT: TASTEN (benannte Einträge) · TEMPO_TASTEN (je Tempostufe eine) · TASTEN_LISTE (Reihenfolge der Hilfe)
 *          · STRG (Name der Zusatztaste) · trifft(taste, code) → boolean · hilfeZeilen() → [{ anzeige, wirkung }]
 * LIEST:   data/zeit.js (Tempostufen)
 * REGEL:   Eintrag = { codes, anzeige, wirkung, gruppe }. `codes` sind KeyboardEvent.code-Werte, leer für die Maus.
 *          Einträge derselben `gruppe` stehen in der Hilfe in EINER Zeile („P / G“). Die Kamera-Tasten (W A S D,
 *          Pfeile) wertet eingabe.js als gehaltene Tasten aus; tests/tasten.mjs prüft, dass sie dort stehen.
 *          Strg + Rechtsklick (M2b) ist ein Maus-Eintrag ohne Codes: eingabe.js liest Strg aus `ctrlKey` des
 *          Ereignisses (tests/tasten.mjs prüft, dass es dort steht).
 * DEBUG:   `node tests/tasten.mjs` (kein Code doppelt, jede Taste wird ausgewertet, Hilfe-Texte)
 */
import { TEMPI } from '../../data/zeit.js';

/** @typedef {{ codes: readonly string[], anzeige: string, wirkung: string, gruppe: string }} Taste */

/** @returns {Taste} */
const taste = (codes, anzeige, wirkung, gruppe) => Object.freeze({ codes: Object.freeze(codes), anzeige, wirkung, gruppe });

/** So heißt die Zusatztaste für Wegpunkte überall (Hilfe, Bedienzeile im Heer-Fenster). */
export const STRG = 'Strg';
const RECHTSKLICK = 'Rechtsklick';

export const TASTEN = Object.freeze({
  VERSCHIEBEN: taste(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'],
    'W A S D / Pfeile', 'Karte verschieben', 'verschieben'),
  ZIEHEN: taste([], 'Rechte / mittlere Maus ziehen', 'Karte verschieben', 'ziehen'),
  ZOOM: taste([], 'Mausrad', 'Zoomen', 'zoom'),
  WAEHLEN: taste([], 'Linksklick', 'Region oder Heer wählen', 'waehlen'),
  // Links-Ziehen ab 5 px = Rahmen (eingabe.js), Umschalt beim Loslassen = zur Auswahl hinzu (Runde 5, Entscheidung 3).
  RAHMEN: taste([], 'Linksklick ziehen', 'Heere im Rahmen wählen (Umschalt: hinzufügen)', 'rahmen'),
  // Rechtsklick ohne Ziehen (main.js, ab 5 px ist es Ziehen = Kamera). Steht auch im Heer-Fenster (heerfenster.js).
  MARSCHIEREN: taste([], RECHTSKLICK, 'Heer marschieren lassen', 'marschieren'),
  // Strg beim Loslassen gehalten → Punkt wird an den laufenden Marsch angehängt (Runde 4, Entscheidung 3).
  WEGPUNKT: taste([], `${STRG} + ${RECHTSKLICK}`, 'Wegpunkt anhängen', 'wegpunkt'),
  // Krieg (Runde 6): derselbe Rechtsklick, das Ziel entscheidet (main.js zielZelleUnter: Heer → Burg → Feld).
  BELAGERN: taste([], `${RECHTSKLICK} auf Feindburg`, 'Burg belagern (im Krieg)', 'belagern'),
  ANGREIFEN: taste([], `${RECHTSKLICK} auf Feindheer`, 'Heer angreifen (im Krieg)', 'angreifen'),
  ESC: taste(['Escape'], 'Esc', 'Hilfe zu, sonst Auswahl weg', 'esc'),
  PAUSE: taste(['Space'], 'Leertaste', 'Pause an/aus', 'pause'),
  FILTER_REICHE: taste(['KeyP'], 'P', 'Kartenfilter Reiche', 'filter'),
  FILTER_GELAENDE: taste(['KeyG'], 'G', 'Kartenfilter Gelände', 'filter'),
  // WARUM E/U (Runde 2): A gehört zu WASD; E = Einnahmen, U = Unterhalt/Ausgaben.
  FILTER_EINNAHMEN: taste(['KeyE'], 'E', 'Kartenfilter Einnahmen', 'filter'),
  FILTER_AUSGABEN: taste(['KeyU'], 'U', 'Kartenfilter Ausgaben', 'filter'),
  HILFE: taste(['KeyH'], 'H', 'Diese Hilfe an/aus', 'hilfe'),
});

/** Taste 1, 2, 3 … je Tempostufe aus data/zeit.js (Index = Index in TEMPI). */
export const TEMPO_TASTEN = Object.freeze(TEMPI.map((t, i) => taste([`Digit${i + 1}`], String(i + 1), `Tempo ${t}×`, 'tempo')));

/** Reihenfolge in der Hilfe (wie PROJEKT.md §6). */
export const TASTEN_LISTE = Object.freeze([
  TASTEN.VERSCHIEBEN, TASTEN.ZIEHEN, TASTEN.ZOOM, TASTEN.WAEHLEN, TASTEN.RAHMEN, TASTEN.MARSCHIEREN, TASTEN.WEGPUNKT,
  TASTEN.BELAGERN, TASTEN.ANGREIFEN, TASTEN.ESC,
  TASTEN.PAUSE, ...TEMPO_TASTEN, TASTEN.FILTER_REICHE, TASTEN.FILTER_GELAENDE, TASTEN.FILTER_EINNAHMEN, TASTEN.FILTER_AUSGABEN,
  TASTEN.HILFE,
]);

/**
 * Gehört ein KeyboardEvent.code zu dieser Taste?
 * @param {Taste} t
 * @param {string} code
 * @returns {boolean}
 */
export function trifft(t, code) {
  return t.codes.includes(code);
}

/**
 * Zeilen der Hilfe: je Gruppe eine Zeile. Gleicher Wortanfang der Wirkungen steht nur einmal:
 * „Kartenfilter Reiche“ + „Kartenfilter Gelände“ → „Kartenfilter Reiche / Gelände“.
 * @returns {{ anzeige: string, wirkung: string }[]}
 */
export function hilfeZeilen() {
  /** @type {Taste[][]} */
  const gruppen = [];
  for (const t of TASTEN_LISTE) {
    const letzte = gruppen[gruppen.length - 1];
    if (letzte && letzte[0].gruppe === t.gruppe) letzte.push(t);
    else gruppen.push([t]);
  }
  return gruppen.map((g) => ({ anzeige: g.map((t) => t.anzeige).join(' / '), wirkung: zusammenfassen(g.map((t) => t.wirkung)) }));
}

/** @param {string[]} texte @returns {string} gemeinsamer Wortanfang einmal, Rest mit „ / “ verbunden */
function zusammenfassen(texte) {
  if (texte.length === 1) return texte[0];
  const woerter = texte.map((t) => t.split(' '));
  let gleich = 0;
  while (woerter.every((w) => gleich < w.length - 1 && w[gleich] === woerter[0][gleich])) gleich++;
  const anfang = woerter[0].slice(0, gleich).join(' ');
  const reste = woerter.map((w) => w.slice(gleich).join(' ')).join(' / ');
  return anfang ? `${anfang} ${reste}` : reste;
}
