/**
 * zeiger.js — das Kästchen am Mauszeiger: „Region · Wert des Kartenfilters“.
 *
 * ZWECK:   Ersetzt jede Legende (PROJEKT.md §11). Je Filter steht daneben:
 *            Reiche    → Herrscher (mit Farbfeld)       Gelände  → Geländeart der Zelle (mit Farbfeld)
 *            Einnahmen → „+24 Gold/Monat“              Ausgaben → „−3 Gold/Monat“, fremde Regionen „—“
 *          Die Karte zeigt bei Einnahmen/Ausgaben nur Stufen; die genaue Zahl steht hier.
 * LIEST:   karte.regionen, karte.reiche, karte.gelaende, zustand.besitz, src/sim/abfragen.js (kartenWerte),
 *          data/gelaende.js, src/kern/format.js
 * LIEFERT: erstelleZeiger(wurzel, karte) → { aktualisiere(zustand, anzeige, stand) }
 * REGEL:   Aus beim Ziehen der Karte, über dem HUD und über dem Meer. Klappt am rechten/unteren Rand um.
 *          Klickt nie: `pointer-events: none` (style.css), damit Klicks auf der Karte ankommen.
 *          Zahlen aus kartenWerte (dieselbe Quelle wie die Kartenfarben), nur bei neuem `stand` neu geholt.
 * DEBUG:   document.getElementById('zeiger')
 */
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { kartenWerte } from '../sim/abfragen.js';
import { saldoText } from '../kern/format.js';
import { baue, setzeText, setzeVerborgen, setzeStil } from './dom.js';

// Geometrie in Bildpunkten (Darstellung, keine Spielwerte)
const ABSTAND = 16;        // Lücke zwischen Zeigerspitze und Kästchen
const RAND_RECHTS = 280;   // näher am rechten Rand → Kästchen links vom Zeiger (≥ max-width in style.css)
const RAND_UNTEN = 70;     // näher am unteren Rand → Kästchen über dem Zeiger

/** Filter mit Goldzahl statt Farbfeld; Vorzeichen: Ausgaben sind Abflüsse (−). */
const GOLD_FILTER = { einnahmen: 1, ausgaben: -1 };

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 */
export function erstelleZeiger(wurzel, karte) {
  const el = baue(`
    <div id="zeiger" hidden><b class="name"></b><span class="trenner">·</span><i class="farbfeld"></i><span class="wert"></span></div>`);
  wurzel.append(el);
  const name = /** @type {HTMLElement} */ (el.querySelector('.name'));
  const farbfeld = /** @type {HTMLElement} */ (el.querySelector('.farbfeld'));
  const wert = /** @type {HTMLElement} */ (el.querySelector('.wert'));

  // Was gerade dasteht — nur bei Änderung neu schreiben (dom.js).
  let region = -1, modus = '', wertId = -1, mausX = NaN, mausY = NaN, letzterStand = -1;
  /** @type {(number|null)[]} Gold je Region im Goldfilter (kartenWerte), nur bei neuem Stand geholt */
  let goldWerte = [];

  /** Inhalt neu schreiben: Regionsname + Wert des Filters @param {import('../sim/zustand.js').Zustand} z */
  function schreibeInhalt(z) {
    setzeText(name, karte.regionen[region].name);
    const richtung = GOLD_FILTER[modus];
    setzeVerborgen(farbfeld, richtung !== undefined);
    if (richtung !== undefined) {
      const betrag = goldWerte[region];
      setzeText(wert, betrag === null || betrag === undefined ? '—' : `${saldoText(richtung * betrag)} Gold/Monat`);
      return;
    }
    const def = modus === 'gelaende' ? GELAENDE_ARTEN[wertId] : karte.reiche[z.besitz[region]];
    setzeText(wert, def ? def.name : '—');
    setzeStil(farbfeld, 'background-color', def ? def.farbe : 'transparent');
  }

  /** Lage neben dem Zeiger, am Rand auf die andere Seite geklappt (ohne Messen des Kästchens) */
  function schreibeLage() {
    const links = mausX > window.innerWidth - RAND_RECHTS;
    const oben = mausY > window.innerHeight - RAND_UNTEN;
    const x = mausX + (links ? -ABSTAND : ABSTAND);
    const y = mausY + (oben ? -ABSTAND : ABSTAND);
    // WARUM zweites translate in %: verschiebt um die eigene Breite/Höhe, ohne sie per offsetWidth zu messen.
    el.style.transform = `translate(${x}px, ${y}px) translate(${links ? '-100%' : '0'}, ${oben ? '-100%' : '0'})`;
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {{ ueber: number, zelle: number, modus: string, mausPx: {x:number,y:number}|null, zieht: boolean }} anzeige
     * @param {number} stand Zähler aus hud.js (Spielstand geändert → Zahlen neu holen)
     */
    aktualisiere(z, anzeige, stand) {
      const p = anzeige.mausPx;
      const sichtbar = p !== null && !anzeige.zieht && anzeige.ueber >= 0 && anzeige.zelle >= 0;
      setzeVerborgen(el, !sichtbar);
      if (!sichtbar) return;
      const istGold = GOLD_FILTER[anzeige.modus] !== undefined;
      const neuerStand = stand !== letzterStand || anzeige.modus !== modus;
      if (istGold && neuerStand) goldWerte = kartenWerte(z, karte, /** @type {any} */ (anzeige.modus));
      const neuerWert = anzeige.modus === 'gelaende' ? karte.gelaende[anzeige.zelle] : -1;
      if (anzeige.ueber !== region || neuerStand || neuerWert !== wertId) {
        region = anzeige.ueber; modus = anzeige.modus; wertId = neuerWert; letzterStand = stand;
        schreibeInhalt(z);
      }
      if (p.x !== mausX || p.y !== mausY) {
        mausX = p.x; mausY = p.y;
        schreibeLage();
      }
    },
  };
}
