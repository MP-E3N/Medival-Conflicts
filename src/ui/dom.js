/**
 * dom.js — kleine DOM-Hilfen für das HUD: nur schreiben, wenn sich wirklich etwas ändert.
 *
 * ZWECK:   Das HUD wird jedes Bild aufgerufen (60×/s). Ohne diese Hilfen schriebe es jedes Mal dieselben Texte
 *          neu in die Seite — unnötige Arbeit für den Browser, und ein ersetzter Knoten schluckt Klicks.
 * LIEFERT: baue(html) → Element · setzeText(el, text) · setzeTitel(el, text) · setzeKlasse(el, klasse, an)
 *          · setzeVerborgen(el, aus) · setzeStil(el, eigenschaft, wert)
 *          · knopfOhneFokus(wurzel)
 * REGEL:   Nur in src/ui/ benutzen. Hier steht kein Spielstand und keine Spielregel.
 * DEBUG:   Im Stillstand (Pause, Maus ruhig) darf ein MutationObserver auf #hud nichts melden.
 */

/**
 * Baut genau ein Element aus einem HTML-Stück (einmal beim Aufbau, nie je Bild).
 * @param {string} html
 * @returns {HTMLElement}
 */
export function baue(html) {
  const vorlage = document.createElement('template');
  vorlage.innerHTML = html.trim();
  return /** @type {HTMLElement} */ (vorlage.content.firstElementChild);
}

/** @param {HTMLElement} el @param {string} text */
export function setzeText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

/** Tooltip (title) nur bei Änderung setzen. @param {HTMLElement} el @param {string} text */
export function setzeTitel(el, text) {
  if (el.title !== text) el.title = text;
}

/** @param {HTMLElement} el @param {string} klasse @param {boolean} an */
export function setzeKlasse(el, klasse, an) {
  if (el.classList.contains(klasse) !== an) el.classList.toggle(klasse, an);
}

/** @param {HTMLElement} el @param {boolean} aus true = verborgen */
export function setzeVerborgen(el, aus) {
  if (el.hidden !== aus) el.hidden = aus;
}

/** Zuletzt gesetzte Stilwerte je Element. WARUM eigener Speicher: Der Browser liest Farben als „rgb(…)“ zurück,
 *  ein Vergleich mit el.style hielte „#3b5ba5“ also immer für neu. */
const letzterStil = new WeakMap();

/**
 * Setzt eine CSS-Eigenschaft nur, wenn sie sich gegenüber dem letzten Aufruf ändert.
 * @param {HTMLElement} el @param {string} eigenschaft z. B. 'width', 'background-color' @param {string} wert
 */
export function setzeStil(el, eigenschaft, wert) {
  let werte = letzterStil.get(el);
  if (!werte) { werte = {}; letzterStil.set(el, werte); }
  if (werte[eigenschaft] === wert) return;
  werte[eigenschaft] = wert;
  el.style.setProperty(eigenschaft, wert);
}

/**
 * Knöpfe im HUD nehmen beim Klicken keinen Fokus.
 * WARUM: Ein Knopf mit Fokus würde von Leertaste/Enter ein zweites Mal ausgelöst — „Pause“ klicken und dann
 *        Leertaste drücken schaltete sonst doppelt um (= keine Wirkung). Der Klick selbst kommt trotzdem an.
 * @param {HTMLElement} wurzel
 */
export function knopfOhneFokus(wurzel) {
  wurzel.addEventListener('mousedown', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) e.preventDefault();
  });
}
