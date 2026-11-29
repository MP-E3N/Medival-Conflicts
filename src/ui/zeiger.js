/**
 * zeiger.js — das EINE Kästchen am Mauszeiger: „Region · Wert des Kartenfilters“ — oder, mit Heeren, „Heer ·
 *             800 Mann“ bzw. der Marsch-Hinweis.
 *
 * ZWECK:   Ersetzt jede Legende (PROJEKT.md §11). Was dasteht, in dieser Reihenfolge:
 *            Maus über einer Heer-Figur  → „Heer · ▪ 800 Mann“ (Farbfeld = Reich)
 *            eigenes Heer gewählt        → Marsch-Hinweis (anzeige.marsch, M2b):
 *                                            Burg      „Rouen · 7 Tage Marsch“ (Ort der Burg → stationieren)
 *                                            Feld      „Champagne · 7 Tage, Lager“ (Region → lagern)
 *                                            mit Strg  „Champagne · + Wegpunkt · 11 Tage“ (gesamt bis zum neuen Ende)
 *                                            Grund     „Champagne · Kein Weg dorthin“, über dem Meer „Meer · Nicht auf
 *                                                      dem Meer“
 *                                            Abteilen  „300 Mann · Champagne · 5 Tage, Lager“ (anzeige.teilung > 0, nicht bei einem Grund)
 *                                            Krieg     „Rouen · 7 Tage, belagern“ (Feindburg), „Heer · angreifen ·
 *                                                      5 Tage“ (feindliches Heer; Dauer der Belagerung im Heer-Fenster)
 *            sonst je Filter             → Reiche: Herrscher (Farbfeld) · Gelände: Geländeart der Zelle (Farbfeld)
 *                                          Einnahmen: „+24 Gold/Monat“ · Ausgaben: „−3 Gold/Monat“, fremd „—“
 *          Die Karte zeigt bei Einnahmen/Ausgaben nur Stufen; die genaue Zahl steht hier.
 * LIEST:   karte.regionen, karte.reiche, karte.gelaende, zustand.besitz, src/sim/abfragen.js (kartenWerte),
 *          src/sim/abfragen-heere.js (heerInfo), data/gelaende.js, src/kern/format.js
 * LIEFERT: erstelleZeiger(wurzel, karte) → { aktualisiere(zustand, anzeige, stand) }
 * REGEL:   Aus beim Ziehen der Karte und des Auswahlrahmens (anzeige.rahmen), über dem HUD und über dem Meer — außer über einer Heer-Figur oder mit einem
 *          Marsch-Hinweis (gewähltes eigenes Heer: sonst täte ein Rechtsklick aufs Meer stumm nichts). Klappt am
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
const RAND_RECHTS = 360;   // näher am rechten Rand → Kästchen links vom Zeiger (≥ max-width 340 in style.css)
const RAND_UNTEN = 70;     // näher am unteren Rand → Kästchen über dem Zeiger

/** Filter mit Goldzahl statt Farbfeld; Vorzeichen: Ausgaben sind Abflüsse (−). */
const GOLD_FILTER = { einnahmen: 1, ausgaben: -1 };

/** Was im Kästchen steht (siehe ZWECK). */
const ART = Object.freeze({ HEER: 'heer', MARSCH: 'marsch', FILTER: 'filter' });

/** Name über dem Meer (Wasserzellen haben keine Region). */
const MEER = 'Meer';

/**
 * Marsch-Hinweis aus heerauswahl.js (Runde 4, Entscheidung 9): region −1 = Meer, zielHolding −1 = Feld,
 * tage = gesamt bis zum (neuen) Ende, anhaengen = Strg UND das Heer marschiert schon.
 * Runde 6: belagern = Region der Feindburg (−1 = keine), angreifen = feindliches Heer am Ziel (−1 = keins).
 * @typedef {{ zelle: number, region: number, zielHolding: number, tage: number,
 *   grund: { code: string, text: string } | null, anhaengen: boolean, belagern?: number, angreifen?: number,
 *   belagerungTage?: number }} Marsch
 */

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 */
export function erstelleZeiger(wurzel, karte) {
  const el = baue(`
    <div id="zeiger" hidden><span class="teil" hidden></span><b class="name"></b><span class="trenner">·</span><i class="farbfeld"></i><span class="wert"></span></div>`);
  wurzel.append(el);
  const name = /** @type {HTMLElement} */ (el.querySelector('.name'));
  const farbfeld = /** @type {HTMLElement} */ (el.querySelector('.farbfeld'));
  const wert = /** @type {HTMLElement} */ (el.querySelector('.wert'));
  const teil = /** @type {HTMLElement} */ (el.querySelector('.teil'));

  // Was gerade dasteht — nur bei Änderung neu schreiben (dom.js).
  let art = '', mausX = NaN, mausY = NaN;
  let region = -1, modus = '', wertId = -1, filterStand = -1;   // Art FILTER
  let heerId = -1, heerStand = -1;                              // Art HEER
  /** @type {Marsch|null} zuletzt geschriebener Marsch-Hinweis (Art MARSCH); neues Objekt = neu gerechnet */
  let marsch = null;
  let marschTeilung = 0;   // anzeige.teilung beim letzten Marsch-Hinweis (Runde 5)
  /** @type {(number|null)[]} Gold je Region im Goldfilter (kartenWerte), nur bei neuem Stand geholt */
  let goldWerte = [];

  /** Inhalt „Region · Wert des Filters“. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeFilter(z) {
    setzeVerborgen(teil, true);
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
    setzeVerborgen(teil, true);
    setzeVerborgen(farbfeld, !info);
    setzeText(wert, info ? `${zahlText(info.staerke)} Mann` : '—');
    if (info) setzeStil(farbfeld, 'background-color', karte.reiche[info.reich].farbe);
  }

  /**
   * Marsch-Hinweis (siehe ZWECK). Name: Burg → ihr Ort, Feld → Region, Meer → „Meer“ (die Karte kennt keine
   * Meeresnamen). Wert: Grund der Sim, sonst die Tage — bei `anhaengen` gesamt bis zum neuen Ende.
   * Beim Abteilen steht die Anzahl davor: „300 Mann · Champagne · 5 Tage, Lager“ (nur dieser Teil zieht los).
   * @param {Marsch} m
   * @param {number} teilung Mann (0 = ganzes Heer)
   */
  function schreibeMarsch(m, teilung) {
    // WARUM nicht beim Grund: Dann zieht niemand los, und „300 Mann · Niederlothringen · Höchstens 8 Wegpunkte“
    // bräche die Breite von 320 px (Messung Runde 5).
    const mitTeil = teilung > 0 && !m.grund;
    setzeVerborgen(teil, !mitTeil);
    if (mitTeil) setzeText(teil, `${zahlText(teilung)} Mann · `);
    // Krieg (Runde 6): ein feindliches Heer heißt „Heer“ (wie über der Figur), eine feindliche Burg ihren Ort.
    const angreifen = !m.grund && !m.anhaengen && (m.angreifen ?? -1) >= 0;
    const belagern = !m.grund && !m.anhaengen && (m.belagern ?? -1) >= 0;
    const ziel = angreifen ? 'Heer' : belagern ? karte.regionen[/** @type {number} */ (m.belagern)].ort
      : m.zielHolding >= 0 ? karte.regionen[m.zielHolding].ort : m.region >= 0 ? karte.regionen[m.region].name : MEER;
    setzeText(name, ziel);
    setzeVerborgen(farbfeld, true);
    const tage = tageText(m.tage);
    if (m.grund) setzeText(wert, m.grund.text);
    else if (m.anhaengen) setzeText(wert, `+ Wegpunkt · ${tage}`);
    else if (angreifen) setzeText(wert, `angreifen · ${tage}`);
    else if (belagern) setzeText(wert, `${tage}, belagern`);
    else setzeText(wert, m.zielHolding >= 0 ? `${tage} Marsch` : `${tage}, Lager`);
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
     *   heer: number, heerUeber: number, marsch: Marsch | null, teilung?: number,
     *   rahmen?: object | null }} anzeige
     * @param {number} stand Zähler aus hud.js (Spielstand geändert → Zahlen neu holen)
     */
    aktualisiere(z, anzeige, stand) {
      const p = anzeige.mausPx;
      const ueberHeer = anzeige.heerUeber >= 0;
      const ueberLand = anzeige.ueber >= 0 && anzeige.zelle >= 0;
      // Hinweis nur für ein gewähltes eigenes Heer (heerauswahl.js liefert für fremde null) — auch über dem Meer.
      const mitMarsch = anzeige.heer >= 0 && anzeige.marsch !== null;
      const sichtbar = p !== null && !anzeige.zieht && !anzeige.rahmen && (ueberHeer || ueberLand || mitMarsch);
      setzeVerborgen(el, !sichtbar);
      if (!sichtbar) return;
      const jetzt = ueberHeer ? ART.HEER : mitMarsch ? ART.MARSCH : ART.FILTER;
      const artNeu = jetzt !== art;
      art = jetzt;
      if (jetzt === ART.HEER && (artNeu || anzeige.heerUeber !== heerId || stand !== heerStand)) {
        heerId = anzeige.heerUeber; heerStand = stand;
        schreibeHeer(z);
      } else if (jetzt === ART.MARSCH && (artNeu || anzeige.marsch !== marsch || (anzeige.teilung ?? 0) !== marschTeilung)) {
        marsch = anzeige.marsch; marschTeilung = anzeige.teilung ?? 0;
        schreibeMarsch(anzeige.marsch, marschTeilung);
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
