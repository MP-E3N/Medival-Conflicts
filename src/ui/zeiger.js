/**
 * zeiger.js — das Kästchen am Mauszeiger: „Region · Wert des Kartenfilters“.
 *
 * ZWECK:   Ersetzt jede Legende (PROJEKT.md §11): Im Filter „Reiche“ steht der Herrscher daneben, im Filter
 *          „Gelände“ die Geländeart genau der Zelle unter der Maus — jeweils mit Farbfeld wie auf der Karte.
 *          Ab M1 kommt hier z. B. „+12 Gold/Monat“ hin, ohne neues Fenster.
 * LIEST:   karte.regionen, karte.reiche, karte.gelaende, zustand.besitz, data/gelaende.js
 * LIEFERT: erstelleZeiger(wurzel, karte) → { aktualisiere(zustand, anzeige) }
 * REGEL:   Aus beim Ziehen der Karte, über dem HUD und über dem Meer. Klappt am rechten/unteren Rand um.
 *          Klickt nie: `pointer-events: none` (style.css), damit Klicks auf der Karte ankommen.
 * DEBUG:   document.getElementById('zeiger')
 */
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { baue, setzeText, setzeVerborgen } from './dom.js';

// Geometrie in Bildpunkten (Darstellung, keine Spielwerte)
const ABSTAND = 16;        // Lücke zwischen Zeigerspitze und Kästchen
const RAND_RECHTS = 280;   // näher am rechten Rand → Kästchen links vom Zeiger (≥ max-width in style.css)
const RAND_UNTEN = 70;     // näher am unteren Rand → Kästchen über dem Zeiger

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
  let region = -1, modus = '', wertId = -1, mausX = NaN, mausY = NaN;

  /** Inhalt neu schreiben: Regionsname + Wert des Filters mit Farbfeld */
  function schreibeInhalt() {
    setzeText(name, karte.regionen[region].name);
    const def = modus === 'gelaende' ? GELAENDE_ARTEN[wertId] : karte.reiche[wertId];
    setzeText(wert, def ? def.name : '—');
    farbfeld.style.background = def ? def.farbe : 'transparent';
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
     */
    aktualisiere(z, anzeige) {
      const p = anzeige.mausPx;
      const sichtbar = p !== null && !anzeige.zieht && anzeige.ueber >= 0 && anzeige.zelle >= 0;
      setzeVerborgen(el, !sichtbar);
      if (!sichtbar) return;
      const neuerWert = anzeige.modus === 'gelaende' ? karte.gelaende[anzeige.zelle] : z.besitz[anzeige.ueber];
      if (anzeige.ueber !== region || anzeige.modus !== modus || neuerWert !== wertId) {
        region = anzeige.ueber; modus = anzeige.modus; wertId = neuerWert;
        schreibeInhalt();
      }
      if (p.x !== mausX || p.y !== mausY) {
        mausX = p.x; mausY = p.y;
        schreibeLage();
      }
    },
  };
}
