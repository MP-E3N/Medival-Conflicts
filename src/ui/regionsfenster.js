/**
 * regionsfenster.js — das EINE Fenster zur Region: zeigt die gewählte Region (unten links, Pergament).
 *
 * ZWECK:   Kopf mit Name, „Hauptort · Gelände“ und Herrscher (Farbfeld, „dein Reich“); darunter die Abschnitte
 *          Krieg (krieg.js, M3: Krieg erklären/Frieden, Belagerung, Eingliederung — jede Zeile nur bei Bedarf),
 *          Holding (holding.js: Ertrag, Gebäude, an Tag 0 bei fremden Regionen „Als … spielen“) und — nur in
 *          eigenen Regionen — Truppen (truppen.js: Heer in der Garnison, Ausbilden).
 *          Fläche & Co. fehlen absichtlich (PROJEKT.md §11 „Zahlen nur, wenn …“).
 * LIEST:   karte.regionen (auch region.gelaende), karte.reiche, zustand.besitz/spieler, data/gelaende.js,
 *          src/ui/tasten.js
 * LIEFERT: erstelleRegionsfenster(wurzel, karte, aktionen) → { aktualisiere(zustand, auswahl, stand) }
 *          stand = Zähler aus hud.js; ändert er sich, holt das Fenster seine Zahlen neu
 * REGEL:   Aufbauen + Aktualisieren — Texte nur bei Wechsel der Region, des Herrschers, des Spielers oder des
 *          Stands setzen. Neues kommt als Abschnitt oder Reiter HIER hinein, nie als zweites Fenster.
 *          Ist ein Heer gewählt, bekommt dieses Fenster −1 (hud.js) und das Heer-Fenster steht an seinem Platz.
 * WARUM `gezeigt = −1` beim Verbergen: Wer vom Heer zurück zur selben Region wechselt, bekommt frische Zahlen.
 */
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { baue, setzeText, setzeVerborgen, setzeStil } from './dom.js';
import { erstelleKrieg } from './krieg.js';
import { erstelleHolding } from './holding.js';
import { erstelleTruppen } from './truppen.js';
import { TASTEN } from './tasten.js';

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ schliessen: () => void, bauen: (region: number, gebaeude: string) => any, reichWaehlen: (reich: number) => any,
 *   ausbilden: (region: number, anzahl: number) => any, waehleHeer: (id: number) => void,
 *   kriegErklaeren?: (gegner: number) => any, frieden?: (gegner: number) => any }} aktionen
 */
export function erstelleRegionsfenster(wurzel, karte, aktionen) {
  const el = baue(`
    <aside id="regionsfenster" hidden>
      <button class="zu" title="Schließen (${TASTEN.ESC.anzeige})">×</button>
      <h2 class="name"></h2>
      <div class="unterzeile"></div>
      <div class="herrscher"><span class="leise">Herrscher</span>
        <span class="herr"><i class="farbfeld"></i><span class="reich"></span></span> <span class="eigen">· dein Reich</span></div>
    </aside>`);
  wurzel.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const name = $('.name'), unterzeile = $('.unterzeile'), reich = $('.reich'), farbfeld = $('.farbfeld'), eigen = $('.eigen');
  $('.zu').onclick = aktionen.schliessen;
  const krieg = erstelleKrieg(el, karte, aktionen);   // Reihenfolge der Aufrufe = Reihenfolge im Fenster
  const holding = erstelleHolding(el, karte, aktionen);
  const truppen = erstelleTruppen(el, karte, aktionen);

  let gezeigt = -1;   // Regions-ID, deren Texte gerade im Fenster stehen
  let herr = -1;      // Reichs-ID, die gerade als Herrscher dasteht
  let spieler = -1;   // Spieler, für den „dein Reich“ gerade gilt (ändert sich bei der Reichswahl)
  let letzterStand = -1;

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {number} auswahl Regions-ID oder −1
     * @param {number} stand Zähler aus hud.js
     */
    aktualisiere(z, auswahl, stand) {
      setzeVerborgen(el, auswahl < 0);
      if (auswahl < 0) { gezeigt = -1; return; }
      const neueRegion = auswahl !== gezeigt;
      if (neueRegion) {
        gezeigt = auswahl;
        const r = karte.regionen[auswahl];
        setzeText(name, r.name);
        setzeText(unterzeile, `${r.ort} · ${GELAENDE_ARTEN[r.gelaende].name}`);
      }
      const besitzer = z.besitz[auswahl];
      if (besitzer !== herr || z.spieler !== spieler) {
        herr = besitzer; spieler = z.spieler;
        setzeText(reich, karte.reiche[besitzer].name);
        setzeStil(farbfeld, 'background-color', karte.reiche[besitzer].farbe);
        setzeVerborgen(eigen, besitzer !== z.spieler);
      }
      const neu = neueRegion || stand !== letzterStand;
      krieg.aktualisiere(z, auswahl, neu);
      holding.aktualisiere(z, auswahl, neu);
      truppen.aktualisiere(z, auswahl, neu);
      letzterStand = stand;
    },
  };
}
