/**
 * rahmen.js — der Auswahlrahmen beim Linksklick-Ziehen (Runde 5, Nutzerwunsch 2).
 *
 * ZWECK:   Zeigt, welches Rechteck gerade aufgezogen wird; beim Loslassen wählt main.js die eigenen Heere darin.
 * LIEST:   anzeige.rahmen = { x0, y0, x1, y1 } in Bildpunkten relativ zur Leinwand (Start- und Mauspunkt, in
 *          beliebiger Richtung gezogen) oder null
 * LIEFERT: erstelleRahmen(wurzel) → { aktualisiere(rahmen) }
 * REGEL:   Ein DOM-Kasten, einmal gebaut; je Bild ändern sich nur left/top/width/height (setzeStil schreibt nur
 *          Änderungen). `pointer-events: none` (style.css): Er darf das Loslassen über der Leinwand nicht schlucken.
 *          Farbe hell und dünn, nicht Gold/Gelb (PROJEKT.md §11: kollidiert mit Reichsfarben und dem Akzent).
 * WARUM die Leinwand-Koordinaten direkt passen: #leinwand und #hud liegen beide `position: fixed; inset: 0`.
 * DEBUG:   document.getElementById('rahmen')
 */
import { baue, setzeStil, setzeVerborgen } from './dom.js';

/** @param {HTMLElement} wurzel */
export function erstelleRahmen(wurzel) {
  const el = baue(`<div id="rahmen" hidden></div>`);
  wurzel.append(el);
  return {
    /** @param {{ x0: number, y0: number, x1: number, y1: number } | null | undefined} r */
    aktualisiere(r) {
      setzeVerborgen(el, !r);
      if (!r) return;
      setzeStil(el, 'left', `${Math.min(r.x0, r.x1)}px`);
      setzeStil(el, 'top', `${Math.min(r.y0, r.y1)}px`);
      setzeStil(el, 'width', `${Math.abs(r.x1 - r.x0)}px`);
      setzeStil(el, 'height', `${Math.abs(r.y1 - r.y0)}px`);
    },
  };
}
