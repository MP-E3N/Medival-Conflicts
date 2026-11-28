/**
 * hud.js — schlichte Oberfläche: Leiste oben, Kartenfilter unten rechts, Regionsfenster unten links.
 *
 * ZWECK:   Zeigt Datum, Tempo, eigenes Reich und die gewählte Region. Leitlinie des Nutzers:
 *          „ein simples HUD, nicht so zugestopft“ (PROJEKT.md „Oberfläche“).
 * LIEFERT: erstelleHud(wurzel, karte, aktionen) → { aktualisiere(zustand, auswahl, tempo, pause, modus) }
 * REGEL:   Liest den Spielstand nur. Knöpfe rufen `aktionen.*` auf — sie ändern nie selbst den Zustand.
 *          Aufbauen + Aktualisieren: DOM einmal bauen, danach nur Texte setzen (sonst gehen Klicks verloren).
 * STAND:   ROHFASSUNG der Projektleitung — Gestaltung macht die Rolle Oberfläche.
 */
import { datumText } from '../sim/kalender.js';
import { TEMPI } from '../../data/zeit.js';

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ pause: () => void, tempo: (t: number) => void, modus: (m: string) => void, schliessen: () => void }} aktionen
 */
export function erstelleHud(wurzel, karte, aktionen) {
  wurzel.innerHTML = `
    <header id="leiste">
      <span class="titel">Bannerland</span>
      <span id="hud-reich"></span>
      <span class="rechts">
        <span id="hud-datum"></span>
        <button id="hud-pause" title="Pause (Leertaste)">⏸</button>
        ${TEMPI.map((t, i) => `<button class="tempo" data-tempo="${t}" title="Tempo ${t}× (Taste ${i + 1})">${t}×</button>`).join('')}
      </span>
    </header>
    <aside id="regionsfenster" hidden>
      <button class="zu" title="Schließen (Esc)">×</button>
      <h2 id="rf-name"></h2>
      <div id="rf-ort"></div>
      <div id="rf-reich"></div>
      <div id="rf-flaeche"></div>
    </aside>
    <nav id="filter">
      <button data-modus="politisch" title="Reiche (P)">Reiche</button>
      <button data-modus="gelaende" title="Gelände (G)">Gelände</button>
    </nav>`;

  const $ = (sel) => /** @type {HTMLElement} */ (wurzel.querySelector(sel));
  $('#hud-pause').onclick = aktionen.pause;
  wurzel.querySelectorAll('button.tempo').forEach((b) => { /** @type {HTMLElement} */ (b).onclick = () => aktionen.tempo(Number(/** @type {HTMLElement} */ (b).dataset.tempo)); });
  wurzel.querySelectorAll('#filter button').forEach((b) => { /** @type {HTMLElement} */ (b).onclick = () => aktionen.modus(/** @type {string} */ (/** @type {HTMLElement} */ (b).dataset.modus)); });
  $('#regionsfenster .zu').onclick = aktionen.schliessen;

  let letzteAuswahl = -2;

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {number} auswahl Regions-ID oder −1
     * @param {number} tempo
     * @param {boolean} pause
     * @param {string} modus
     */
    aktualisiere(z, auswahl, tempo, pause, modus) {
      $('#hud-reich').textContent = karte.reiche[z.spieler].name;
      $('#hud-datum').textContent = datumText(z.tag);
      $('#hud-pause').classList.toggle('an', pause);
      wurzel.querySelectorAll('button.tempo').forEach((b) => b.classList.toggle('an', !pause && Number(/** @type {HTMLElement} */ (b).dataset.tempo) === tempo));
      wurzel.querySelectorAll('#filter button').forEach((b) => b.classList.toggle('an', /** @type {HTMLElement} */ (b).dataset.modus === modus));
      if (auswahl !== letzteAuswahl) {
        letzteAuswahl = auswahl;
        const fenster = $('#regionsfenster');
        fenster.hidden = auswahl < 0;
        if (auswahl >= 0) {
          const r = karte.regionen[auswahl];
          $('#rf-name').textContent = r.name;
          $('#rf-ort').textContent = `Hauptort: ${r.ort}`;
          $('#rf-flaeche').textContent = `Fläche: ${Math.round(r.flaeche * karte.zellBreite * karte.zellTiefe).toLocaleString('de-DE')} km²`;
        }
      }
      if (auswahl >= 0) $('#rf-reich').textContent = `Herrscher: ${karte.reiche[z.besitz[auswahl]].name}`;
    },
  };
}
