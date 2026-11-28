/**
 * hilfe.js — die Hilfe-Klappe „?“: alle Tasten und die Farben des Geländefilters.
 *
 * ZWECK:   Bedienhilfe auf Abruf (Taste H oder Knopf „?“), kein Dauerfenster. Darf neben dem Regionsfenster
 *          offen sein (Protokoll Runde 1, Entscheidung 6). Schließen mit H, Esc oder ×.
 * LIEST:   data/gelaende.js (Legende), data/zeit.js (Tempostufen)
 * LIEFERT: erstelleHilfe(wurzel, knopf) → { offen(), umschalten(), schliessen(), setze(an) }
 * REGEL:   Die Tastentabelle muss zu main.js (tasteAusfuehren), eingabe.js und PROJEKT.md §6 passen —
 *          wer dort eine Taste ändert, ändert sie auch hier. Bedienhilfen nie selbst ausblenden (CLAUDE.md 8).
 */
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { TEMPI } from '../../data/zeit.js';
import { baue, setzeKlasse, setzeVerborgen } from './dom.js';

/** [Taste, Wirkung] — Reihenfolge wie PROJEKT.md §6 */
const TASTEN = [
  ['W A S D / Pfeile', 'Karte verschieben'],
  ['Rechte Maus ziehen', 'Karte verschieben'],
  ['Mausrad', 'Zoomen'],
  ['Linksklick', 'Region wählen'],
  ['Esc', 'Hilfe zu, sonst Auswahl weg'],
  ['Leertaste', 'Pause an/aus'],
  [TEMPI.map((_, i) => i + 1).join(' / '), `Tempo ${TEMPI.map((t) => `${t}×`).join(' / ')}`],
  ['P / G', 'Kartenfilter Reiche / Gelände'],
  ['H', 'Diese Hilfe an/aus'],
];

/**
 * @param {HTMLElement} wurzel
 * @param {HTMLElement} knopf der „?“-Knopf in der Leiste (zeigt „an“, solange die Hilfe offen ist)
 */
export function erstelleHilfe(wurzel, knopf) {
  const zeilen = TASTEN.map(([taste, wirkung]) => `<tr><td><kbd>${taste}</kbd></td><td>${wirkung}</td></tr>`).join('');
  const legende = GELAENDE_ARTEN.map((g) => `<li><i class="farbfeld" style="background:${g.farbe}"></i>${g.name}</li>`).join('');
  const el = baue(`
    <section id="hilfe" hidden>
      <button class="zu" title="Schließen (H oder Esc)">×</button>
      <h3>Steuerung</h3>
      <table>${zeilen}</table>
      <h3>Gelände</h3>
      <ul class="legende">${legende}</ul>
      <p class="hinweis">Am Mauszeiger steht die Region und ihr Wert im gewählten Kartenfilter.</p>
    </section>`);
  wurzel.append(el);

  const hilfe = {
    offen: () => !el.hidden,
    umschalten() { hilfe.setze(el.hidden); },
    schliessen() { hilfe.setze(false); },
    /** @param {boolean} an */
    setze(an) { setzeVerborgen(el, !an); setzeKlasse(knopf, 'an', an); },
  };
  /** @type {HTMLElement} */ (el.querySelector('.zu')).onclick = hilfe.schliessen;
  knopf.onclick = hilfe.umschalten;
  return hilfe;
}
