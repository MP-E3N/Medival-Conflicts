/**
 * regionsfenster.js — das EINE Fenster: zeigt die gewählte Region (unten links, Pergament).
 *
 * ZWECK:   Vier Zeilen, die man zum Entscheiden braucht: Name, Herrscher (mit Farbfeld, „dein Reich“),
 *          Hauptort, Gelände. Fläche & Co. fehlen absichtlich (PROJEKT.md §11 „Zahlen nur, wenn …“).
 * LIEST:   karte.regionen, karte.reiche, karte.gelaende, zustand.besitz/spieler, data/gelaende.js, src/ui/tasten.js
 * LIEFERT: erstelleRegionsfenster(wurzel, karte, schliessen) → { aktualisiere(zustand, auswahl) }
 * REGEL:   Aufbauen + Aktualisieren — Texte nur bei Wechsel der Region oder des Herrschers setzen.
 *          Ab M1 kommen Holding/Gebäude als Abschnitt oder Reiter HIER hinein, nie als zweites Fenster.
 */
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { baue, setzeText, setzeVerborgen } from './dom.js';
import { TASTEN } from './tasten.js';

/**
 * Name der Geländeart einer Region.
 * WARUM Ersatzwert: Die Roh-Karte hat noch kein `region.gelaende` (kommt vom Kartenbauer in Runde 1) —
 *       bis dahin gilt das Gelände der Hauptort-Zelle.
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {any} r Region
 */
function gelaendeName(karte, r) {
  const kennzahl = r.gelaende ?? karte.gelaende[r.zelle];
  return GELAENDE_ARTEN[kennzahl]?.name ?? '—';
}

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {() => void} schliessen
 */
export function erstelleRegionsfenster(wurzel, karte, schliessen) {
  const el = baue(`
    <aside id="regionsfenster" hidden>
      <button class="zu" title="Schließen (${TASTEN.ESC.anzeige})">×</button>
      <h2 class="name"></h2>
      <dl>
        <dt>Herrscher</dt>
        <dd><span class="herr"><i class="farbfeld"></i><span class="reich"></span></span> <span class="eigen">· dein Reich</span></dd>
        <dt>Hauptort</dt><dd class="ort"></dd>
        <dt>Gelände</dt><dd class="gelaende"></dd>
      </dl>
    </aside>`);
  wurzel.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const name = $('.name'), reich = $('.reich'), farbfeld = $('.farbfeld'), eigen = $('.eigen');
  const ort = $('.ort'), gelaende = $('.gelaende');
  $('.zu').onclick = schliessen;

  let gezeigt = -1;   // Regions-ID, deren Texte gerade im Fenster stehen
  let herr = -1;      // Reichs-ID, die gerade als Herrscher dasteht

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {number} auswahl Regions-ID oder −1
     */
    aktualisiere(z, auswahl) {
      setzeVerborgen(el, auswahl < 0);
      if (auswahl < 0) return;
      if (auswahl !== gezeigt) {
        gezeigt = auswahl;
        herr = -1; // Herrscher neu schreiben
        const r = karte.regionen[auswahl];
        setzeText(name, r.name);
        setzeText(ort, r.ort);
        setzeText(gelaende, gelaendeName(karte, r));
      }
      const besitzer = z.besitz[auswahl];
      if (besitzer !== herr) {
        herr = besitzer;
        setzeText(reich, karte.reiche[besitzer].name);
        farbfeld.style.background = karte.reiche[besitzer].farbe;
        setzeVerborgen(eigen, besitzer !== z.spieler);
      }
    },
  };
}
