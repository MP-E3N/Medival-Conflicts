/**
 * zeiger.js — das EINE Kästchen am Mauszeiger: „Region · Wert des Kartenfilters“ — oder, mit Heeren, „Heer ·
 *             800 Mann“ bzw. der Marsch-Hinweis.
 *
 * ZWECK:   Ersetzt jede Legende (PROJEKT.md §11). Was dasteht, in dieser Reihenfolge:
 *            Maus über einer Heer-Figur  → „Heer · ▪ 800 Mann“ (Farbfeld = Reich)
 *            eigenes Heer gewählt        → „Normandie · 3 Tage Marsch“ oder „Normandie · Kein Weg dorthin“
 *            sonst je Filter             → Reiche: Herrscher (Farbfeld) · Gelände: Geländeart der Zelle (Farbfeld)
 *                                          Einnahmen: „+24 Gold/Monat“ · Ausgaben: „−3 Gold/Monat“, fremd „—“
 *          Die Karte zeigt bei Einnahmen/Ausgaben nur Stufen; die genaue Zahl steht hier.
 * LIEST:   karte.regionen, karte.reiche, karte.gelaende, zustand.besitz, src/sim/abfragen.js (kartenWerte),
 *          src/sim/abfragen-heere.js (heerInfo), data/gelaende.js, src/kern/format.js
 * LIEFERT: erstelleZeiger(wurzel, karte) → { aktualisiere(zustand, anzeige, stand) }
 * REGEL:   Aus beim Ziehen der Karte, über dem HUD und über dem Meer (außer über einer Heer-Figur). Klappt am
 *          rechten/unteren Rand um. Klickt nie: `pointer-events: none` (style.css), damit Klicks ankommen.
 *          Zahlen nur bei neuem `stand` neu geholt. Den Marsch-Hinweis rechnet main.js (heerauswahl.js) nur bei
 *          Zielwechsel; hier wird er nur bei einem NEUEN `anzeige.marsch`-Objekt neu geschrieben.
 * DEBUG:   document.getElementById('zeiger')
 */
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { kartenWerte } from '../sim/abfragen.js';
import { heerInfo } from '../sim/abfragen-heere.js';
import { saldoText, zahlText, tageText } from '../kern/format.js';
import { baue, setzeText, setzeVerborgen, setzeStil } from './dom.js';

// Geometrie in Bildpunkten (Darstellung, keine Spielwerte)
const ABSTAND = 16;        // Lücke zwischen Zeigerspitze und Kästchen
const RAND_RECHTS = 280;   // näher am rechten Rand → Kästchen links vom Zeiger (≥ max-width in style.css)
const RAND_UNTEN = 70;     // näher am unteren Rand → Kästchen über dem Zeiger

/** Filter mit Goldzahl statt Farbfeld; Vorzeichen: Ausgaben sind Abflüsse (−). */
const GOLD_FILTER = { einnahmen: 1, ausgaben: -1 };

/** Was im Kästchen steht (siehe ZWECK). */
const ART = Object.freeze({ HEER: 'heer', MARSCH: 'marsch', FILTER: 'filter' });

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
  let art = '', mausX = NaN, mausY = NaN;
  let region = -1, modus = '', wertId = -1, filterStand = -1;   // Art FILTER
  let heerId = -1, heerStand = -1;                              // Art HEER
  /** @type {object|null} zuletzt geschriebener Marsch-Hinweis (Art MARSCH); neues Objekt = neu gerechnet */
  let marsch = null;
  /** @type {(number|null)[]} Gold je Region im Goldfilter (kartenWerte), nur bei neuem Stand geholt */
  let goldWerte = [];

  /** Inhalt „Region · Wert des Filters“. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeFilter(z) {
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

  /** Inhalt „Heer · 800 Mann“ mit Reichsfarbe. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeHeer(z) {
    const info = heerInfo(z, karte, heerId);
    setzeText(name, 'Heer');
    setzeVerborgen(farbfeld, !info);
    setzeText(wert, info ? `${zahlText(info.staerke)} Mann` : '—');
    if (info) setzeStil(farbfeld, 'background-color', karte.reiche[info.reich].farbe);
  }

  /** Inhalt „Normandie · 3 Tage Marsch“ oder der Grund. @param {{ ziel: number, tage: number, grund: any }} m */
  function schreibeMarsch(m) {
    setzeText(name, karte.regionen[m.ziel].name);
    setzeVerborgen(farbfeld, true);
    setzeText(wert, m.grund ? m.grund.text : `${tageText(m.tage)} Marsch`);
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

  /** Filter-Inhalt auf den Stand bringen (Gold-Werte nur bei neuem Stand oder Filter). */
  function filterAktualisieren(z, anzeige, stand, artNeu) {
    const istGold = GOLD_FILTER[anzeige.modus] !== undefined;
    const neuerStand = stand !== filterStand || anzeige.modus !== modus;
    if (istGold && neuerStand) goldWerte = kartenWerte(z, karte, /** @type {any} */ (anzeige.modus));
    const neuerWert = anzeige.modus === 'gelaende' ? karte.gelaende[anzeige.zelle] : -1;
    if (artNeu || anzeige.ueber !== region || neuerStand || neuerWert !== wertId) {
      region = anzeige.ueber; modus = anzeige.modus; wertId = neuerWert; filterStand = stand;
      schreibeFilter(z);
    }
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {{ ueber: number, zelle: number, modus: string, mausPx: {x:number,y:number}|null, zieht: boolean,
     *   heer: number, heerUeber: number, marsch: null | { ziel: number, tage: number, grund: any } }} anzeige
     * @param {number} stand Zähler aus hud.js (Spielstand geändert → Zahlen neu holen)
     */
    aktualisiere(z, anzeige, stand) {
      const p = anzeige.mausPx;
      const ueberHeer = anzeige.heerUeber >= 0;
      const ueberLand = anzeige.ueber >= 0 && anzeige.zelle >= 0;
      const sichtbar = p !== null && !anzeige.zieht && (ueberHeer || ueberLand);
      setzeVerborgen(el, !sichtbar);
      if (!sichtbar) return;
      const jetzt = ueberHeer ? ART.HEER : anzeige.heer >= 0 && anzeige.marsch ? ART.MARSCH : ART.FILTER;
      const artNeu = jetzt !== art;
      art = jetzt;
      if (jetzt === ART.HEER && (artNeu || anzeige.heerUeber !== heerId || stand !== heerStand)) {
        heerId = anzeige.heerUeber; heerStand = stand;
        schreibeHeer(z);
      } else if (jetzt === ART.MARSCH && (artNeu || anzeige.marsch !== marsch)) {
        marsch = anzeige.marsch;
        schreibeMarsch(anzeige.marsch);
      } else if (jetzt === ART.FILTER) {
        filterAktualisieren(z, anzeige, stand, artNeu);
      }
      if (p.x !== mausX || p.y !== mausY) {
        mausX = p.x; mausY = p.y;
        schreibeLage();
      }
    },
  };
}
