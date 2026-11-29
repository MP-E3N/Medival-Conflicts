/**
 * kriegszeichen.js — „⚔ 2“ hinter dem Gold in der Leiste (nur im Krieg) und „Dein Reich ist untergegangen“.
 *
 * ZWECK:   Ob und mit wie vielen Reichen man im Krieg liegt, sieht man immer; gegen wen, steht im Tooltip. Ohne
 *          Krieg ist das Zeichen weg (dauerhaft bleiben 12 Teile, im Krieg 13). Hat der Spieler kein Land mehr
 *          (Entscheidung 11: das Spiel läuft als Zuschauer weiter), ersetzt der Satz Gold und Zeichen.
 * LIEST:   src/sim/abfragen-krieg.js (kriegsLage), zustand.reiche[spieler].hauptstadt (−1 = vernichtet),
 *          karte.reiche, src/sim/kalender.js, src/kern/format.js
 * LIEFERT: erstelleKriegszeichen(gold, karte) → { aktualisiere(zustand, neu) }   (steht direkt hinter `gold`)
 * REGEL:   Nicht rot (Bedeutungsfarbe gegen rote Reichsfarben) und nicht gold (Akzent, §11): Schrift der Leiste.
 *          Nicht klickbar. Abfrage nur bei `neu` (hud.js), nie je Bild.
 * DEBUG:   `kriegsLage(spiel.zustand, spiel.zustand.spieler)`
 */
import { kriegsLage } from '../sim/abfragen-krieg.js';
import { datumText } from '../sim/kalender.js';
import { zahlText } from '../kern/format.js';
import { baue, setzeText, setzeTitel, setzeVerborgen } from './dom.js';

/**
 * @param {HTMLElement} gold das Gold in der Leiste (#hud-gold)
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 */
export function erstelleKriegszeichen(gold, karte) {
  const zeichen = baue(`<span id="hud-krieg" hidden>⚔ <b class="zahl"></b></span>`);
  const untergang = baue(`<span id="hud-untergang" hidden>Dein Reich ist untergegangen</span>`);
  gold.after(zeichen, untergang);
  const zahl = /** @type {HTMLElement} */ (zeichen.querySelector('.zahl'));

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {boolean} neu Tag, Spieler, Kasse oder Befehl gewechselt (hud.js)
     */
    aktualisiere(z, neu) {
      if (!neu) return;
      const weg = z.reiche[z.spieler].hauptstadt < 0;
      setzeVerborgen(untergang, !weg);
      setzeVerborgen(gold, weg);
      const kriege = weg ? [] : kriegsLage(z, z.spieler);
      setzeVerborgen(zeichen, kriege.length === 0);
      if (kriege.length === 0) return;
      setzeText(zahl, zahlText(kriege.length));
      const gegner = kriege.map((k) => `${karte.reiche[k.gegner].name} (seit ${datumText(k.seitTag)})`).join(', ');
      setzeTitel(zeichen, `Im Krieg mit ${gegner} · Frieden im Fenster einer Region des Gegners`);
    },
  };
}
