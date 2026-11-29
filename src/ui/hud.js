/**
 * hud.js — schlichte Oberfläche: Leiste oben, Kartenfilter unten rechts, dazu EIN Fenster zur Auswahl (Region
 *          oder Heer), Kästchen am Mauszeiger und Hilfe-Klappe (je eigene Datei in src/ui/).
 *
 * ZWECK:   Nutzerwunsch „ein simples HUD, nicht so zugestopft“ (PROJEKT.md §11). Dauerhaft sichtbar sind nur
 *          12 Teile: Reich, Gold, Datum (+ „Pausiert“), ⏸ 1× 2× 4×, „?“ in der Leiste und
 *          Reiche | Gelände | Einnahmen | Ausgaben im Filter. Heere (M2), Auswahlrahmen und Abteilen (Runde 5) bringen KEIN
 *          dauerhaftes Teil dazu. Krieg (M3): „⚔ 2“ hinter dem Gold NUR im Krieg (13. Teil, kriegszeichen.js) und die
 *          Meldungszeile unter der Leiste nur für 5 s (meldungen.js); ohne Land „Dein Reich ist untergegangen“.
 * LIEST:   karte.reiche, zustand.tag/spieler/reiche, data/zeit.js, src/ui/tasten.js (Tastennamen in Titeln)
 * LIEFERT: erstelleHud(wurzel, karte, aktionen) → { aktualisiere(zustand, anzeige), taste(code) → boolean }
 *          anzeige = { auswahl, ueber, zelle, tempo, pause, modus, mausPx, zieht, heer, heere, teilung, rahmen,
 *          heerUeber, marsch, befehle, jetzt } (PROJEKT.md §9; heere/teilung/rahmen seit Runde 5, jetzt = ms seit Runde 6)
 * REGEL:   Liest den Spielstand nur. Knöpfe rufen `aktionen.*` auf — sie ändern nie selbst den Zustand.
 *          Aufbauen + Aktualisieren: DOM einmal bauen, danach nur geänderte Texte/Klassen setzen (dom.js).
 *          Abfragen (abfragen*.js) nur, wenn sich der `stand` ändert — nie je Bild (sie legen Listen an).
 *          Nie zwei Fenster: Ist ein Heer gewählt, bekommt das Regionsfenster −1 — auch wenn main.js (oder eine
 *          Testhilfe) einmal beides gesetzt hätte.
 *          Tasten nur aus src/ui/tasten.js, nie als Text oder Code hier.
 * WARUM `stand`: Ein Zähler, der bei neuem Tag, anderem Spieler, geänderter Kasse oder nach einem erfolgreichen
 *          Spielerbefehl (`anzeige.befehle`, auch Rechtsklick = Marsch) steigt. Fenster und Zeiger holen ihre
 *          Zahlen nur dann neu → 0 Arbeit im Stillstand.
 * DEBUG:   Im Stillstand schreibt das HUD nichts in die Seite — prüfbar mit einem MutationObserver auf #hud.
 */
import { datumText } from '../sim/kalender.js';
import { TEMPI } from '../../data/zeit.js';
import { setzeText, setzeKlasse, setzeStil, knopfOhneFokus } from './dom.js';
import { erstelleGold } from './gold.js';
import { erstelleRegionsfenster } from './regionsfenster.js';
import { erstelleHeerfenster } from './heerfenster.js';
import { erstelleZeiger } from './zeiger.js';
import { erstelleHilfe } from './hilfe.js';
import { erstelleRahmen } from './rahmen.js';
import { erstelleKriegszeichen } from './kriegszeichen.js';
import { erstelleMeldungen } from './meldungen.js';
import { TASTEN, TEMPO_TASTEN, trifft } from './tasten.js';

/** Filterknöpfe: Modus der Kartenansicht → Beschriftung und Taste (ausgewertet in main.js) */
const FILTER = [
  { modus: 'politisch', text: 'Reiche', taste: TASTEN.FILTER_REICHE },
  { modus: 'gelaende', text: 'Gelände', taste: TASTEN.FILTER_GELAENDE },
  { modus: 'einnahmen', text: 'Einnahmen', taste: TASTEN.FILTER_EINNAHMEN },
  { modus: 'ausgaben', text: 'Ausgaben', taste: TASTEN.FILTER_AUSGABEN },
];

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ pause: () => void, tempo: (t: number) => void, modus: (m: string) => void, schliessen: () => void,
 *   bauen: (region: number, gebaeude: string) => any, reichWaehlen: (reich: number) => any,
 *   ausbilden: (region: number, anzahl: number) => any, waehleHeer: (id: number) => void,
 *   teilung: (anzahl: number) => void, kriegErklaeren: (gegner: number) => any, frieden: (gegner: number) => any }} aktionen
 */
export function erstelleHud(wurzel, karte, aktionen) {
  // ── Aufbau (einmal) ─────
  wurzel.innerHTML = `
    <header id="leiste">
      <span id="hud-reich" title="Dein Reich"><i class="farbfeld"></i><span class="name"></span></span>
      <span class="rechts">
        <span id="hud-datum"><span class="pausiert" title="Weiter mit ${TASTEN.PAUSE.anzeige} oder ${TEMPO_TASTEN.map((t) => t.anzeige).join(' / ')}">Pausiert</span><span class="text"></span></span>
        <span class="gruppe" role="group" aria-label="Tempo">
          <button id="hud-pause" title="Pause (${TASTEN.PAUSE.anzeige})">⏸</button>
          ${TEMPI.map((t, i) => `<button class="tempo" data-tempo="${t}" title="${TEMPO_TASTEN[i].wirkung} (Taste ${TEMPO_TASTEN[i].anzeige})">${t}×</button>`).join('')}
        </span>
        <button id="hud-hilfe" title="Hilfe (${TASTEN.HILFE.anzeige})">?</button>
      </span>
    </header>
    <nav id="filter" aria-label="Kartenfilter">
      ${FILTER.map((f) => `<button data-modus="${f.modus}" title="${f.taste.wirkung} (${f.taste.anzeige})">${f.text}</button>`).join('')}
    </nav>`;
  knopfOhneFokus(wurzel);

  const $ = (sel) => /** @type {HTMLElement} */ (wurzel.querySelector(sel));
  const reichFeld = $('#hud-reich .farbfeld'), reichName = $('#hud-reich .name');
  const datum = $('#hud-datum .text'), pausiert = $('#hud-datum .pausiert');
  const pauseKnopf = $('#hud-pause');
  /** Knoten einmal merken — je Bild kein querySelectorAll */
  const tempoKnoepfe = TEMPI.map((t) => ({ el: $(`button.tempo[data-tempo="${t}"]`), tempo: t }));
  const filterKnoepfe = FILTER.map((f) => ({ el: $(`#filter button[data-modus="${f.modus}"]`), modus: f.modus }));

  pauseKnopf.onclick = aktionen.pause;
  for (const k of tempoKnoepfe) k.el.onclick = () => aktionen.tempo(k.tempo);
  for (const k of filterKnoepfe) k.el.onclick = () => aktionen.modus(k.modus);

  const gold = erstelleGold($('#hud-reich'), karte);
  const kriegszeichen = erstelleKriegszeichen($('#hud-gold'), karte);
  const meldungen = erstelleMeldungen($('#leiste'), karte);
  const regionsfenster = erstelleRegionsfenster(wurzel, karte, aktionen);
  const heerfenster = erstelleHeerfenster(wurzel, karte, aktionen);
  const zeiger = erstelleZeiger(wurzel, karte);
  const hilfe = erstelleHilfe(wurzel, $('#hud-hilfe'));
  const rahmen = erstelleRahmen(wurzel);
  /** @type {number[]} ein Heer, solange main.js kein `anzeige.heere` liefert (wiederverwendet, kein Neubau je Bild) */
  const einHeer = [];

  /**
   * Gewählte Heere: `anzeige.heere` (Runde 5), sonst — alte Verdrahtung — nur `anzeige.heer`.
   * @param {{ heer: number, heere?: readonly number[] }} anzeige
   * @returns {readonly number[]}
   */
  function gewaehlteHeere(anzeige) {
    if (Array.isArray(anzeige.heere)) return anzeige.heere;
    einHeer.length = 0;
    if (anzeige.heer >= 0) einHeer.push(anzeige.heer);
    return einHeer;
  }

  let spieler = -1;  // Reich, das gerade in der Leiste steht
  let tag = -1;      // Spieltag, der gerade in der Leiste steht
  let kasse = NaN;   // Gold des Spielers beim letzten Bild
  let befehle = -1;  // Zähler erfolgreicher Spielerbefehle beim letzten Bild (anzeige.befehle aus main.js)
  let stand = 0;     // steigt, wenn sich der Spielstand für das HUD geändert hat (siehe WARUM oben)

  // ── Aktualisieren (jedes Bild, schreibt nur Änderungen) ─────
  return {
    /**
     * Tasten, die das HUD selbst verbraucht: H = Hilfe an/aus, Esc schließt zuerst die Hilfe.
     * @param {string} code KeyboardEvent.code
     * @returns {boolean} true = Taste verbraucht, main.js tut nichts weiter
     */
    taste(code) {
      if (trifft(TASTEN.HILFE, code)) { hilfe.umschalten(); return true; }
      if (trifft(TASTEN.ESC, code) && hilfe.offen()) { hilfe.schliessen(); return true; }
      return false;
    },
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {{ auswahl: number, ueber: number, zelle: number, tempo: number, pause: boolean, modus: string,
     *   mausPx: {x:number,y:number}|null, zieht: boolean, heer: number, heere?: readonly number[], teilung?: number,
     *   rahmen?: { x0: number, y0: number, x1: number, y1: number } | null, heerUeber: number,
     *   marsch: null | import('./zeiger.js').Marsch, befehle: number, jetzt?: number }} anzeige
     */
    aktualisiere(z, anzeige) {
      const kasseJetzt = z.reiche[z.spieler].gold;
      const neu = z.tag !== tag || z.spieler !== spieler || kasseJetzt !== kasse || anzeige.befehle !== befehle;
      if (neu) { stand++; kasse = kasseJetzt; befehle = anzeige.befehle; }
      if (z.spieler !== spieler) {
        spieler = z.spieler;
        setzeText(reichName, karte.reiche[spieler].name);
        setzeStil(reichFeld, 'background-color', karte.reiche[spieler].farbe);
      }
      if (z.tag !== tag) { tag = z.tag; setzeText(datum, datumText(tag)); }
      gold.aktualisiere(z, neu);
      kriegszeichen.aktualisiere(z, neu);
      meldungen.aktualisiere(z, anzeige.jetzt ?? performance.now());
      setzeKlasse(pausiert, 'aus', !anzeige.pause);
      setzeKlasse(pauseKnopf, 'an', anzeige.pause);
      for (const k of tempoKnoepfe) setzeKlasse(k.el, 'an', !anzeige.pause && k.tempo === anzeige.tempo);
      for (const k of filterKnoepfe) setzeKlasse(k.el, 'an', k.modus === anzeige.modus);
      // Erst verbergen, dann zeigen: so stehen beim Wechsel Region ↔ Heer nie beide Fenster in der Seite.
      const heere = gewaehlteHeere(anzeige);
      const teilung = anzeige.teilung ?? 0;
      if (heere.length > 0) { regionsfenster.aktualisiere(z, -1, stand); heerfenster.aktualisiere(z, heere, teilung, stand); }
      else { heerfenster.aktualisiere(z, heere, 0, stand); regionsfenster.aktualisiere(z, anzeige.auswahl, stand); }
      rahmen.aktualisiere(anzeige.rahmen);
      zeiger.aktualisiere(z, anzeige, stand);
    },
  };
}
