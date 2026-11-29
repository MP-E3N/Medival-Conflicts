/**
 * hilfe.js — die Hilfe-Klappe „?“: alle Tasten und die Farben des Geländefilters.
 *
 * ZWECK:   Bedienhilfe auf Abruf (Taste H oder Knopf „?“), kein Dauerfenster. Darf neben dem Regions- bzw.
 *          Heer-Fenster offen sein (Protokoll Runde 1, Entscheidung 6). Schließen mit H, Esc oder ×.
 * LIEST:   data/gelaende.js (Legende), src/ui/tasten.js (Tastentabelle)
 * LIEFERT: erstelleHilfe(wurzel, knopf) → { offen(), umschalten(), schliessen(), setze(an) }
 * REGEL:   Tasten stehen nur in src/ui/tasten.js — hier werden sie nur angezeigt.
 *          Bedienhilfen nie selbst ausblenden (CLAUDE.md 8).
 */
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { TASTEN, STRG, hilfeZeilen } from './tasten.js';
import { baue, setzeKlasse, setzeVerborgen } from './dom.js';

/**
 * @param {HTMLElement} wurzel
 * @param {HTMLElement} knopf der „?“-Knopf in der Leiste (zeigt „an“, solange die Hilfe offen ist)
 */
export function erstelleHilfe(wurzel, knopf) {
  const zeilen = hilfeZeilen().map((z) => `<tr><td><kbd>${z.anzeige}</kbd></td><td>${z.wirkung}</td></tr>`).join('');
  const legende = GELAENDE_ARTEN.map((g) => `<li><i class="farbfeld" style="background:${g.farbe}"></i>${g.name}</li>`).join('');
  const el = baue(`
    <section id="hilfe" hidden>
      <button class="zu" title="Schließen (${TASTEN.HILFE.anzeige} oder ${TASTEN.ESC.anzeige})">×</button>
      <h3>Steuerung</h3>
      <table>${zeilen}</table>
      <h3>Gelände</h3>
      <ul class="legende">${legende}</ul>
      <p class="hinweis">Am Mauszeiger steht die Region und ihr Wert im gewählten Kartenfilter.
        Über Gold, Ertrag und Gebäudenamen zeigt die Maus, woraus sich die Zahl ergibt.</p>
      <p class="hinweis">Heere: ${TASTEN.WAEHLEN.anzeige} auf die Figur oder auf „Heer“ im Regionsfenster wählt
        es, der Mauszeiger zeigt dann die Marschdauer. ${TASTEN.MARSCHIEREN.anzeige} auf eigenes Land: Burg =
        stationieren, Feld = lagern, mit ${STRG} = Wegpunkte anhängen.</p>
      <p class="hinweis">Krieg: „Krieg erklären“ (zweimal klicken) und „Frieden“ stehen im Fenster einer fremden
        Region. Im Krieg darf das Heer ins Land des Gegners; Meldungen erscheinen kurz unter der Leiste.</p>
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
