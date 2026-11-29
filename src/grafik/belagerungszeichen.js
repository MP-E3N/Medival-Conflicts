/**
 * belagerungszeichen.js — Zeichen über jeder belagerten Burg: zwei gekreuzte Schwerter in Warnfarbe mit dunklem Rand.
 *
 * ZWECK:   Nutzerwunsch Runde 7: „wenn eine burg belagert wird soll das sichtbar auf der karte sein, entsprechendes
 *          Icon über der burg, nicht nur rot eingekreist“. Der Warnring (heerringe.js) bleibt.
 * LIEST:   Burg-Standorte (holdings.orte, mit Höhe y), Belagerungen je Region (belagerungenAnsicht der Sim, nur lesen),
 *          Bildmaße (kartenansicht.js: bild)
 * LIEFERT: ZEICHEN, erstelleBelagerungszeichen(orte) → { gruppe, setze(liste) → geändert?, vorBild(abstand, bild),
 *          anzahl(), regionen(), groessePx(), entsorge() }
 * REGEL:   Runde 7, Entscheidung 7: CSS2D in der Schilder-Ebene (renderer.js) → 0 Draw-Calls, steht immer zur Kamera.
 *          Ein fester Vorrat von KAPAZITAET Elementen, einmal gebaut; danach nur sichtbar/unsichtbar, Lage und Größe.
 *          Lage und Größe nur bei neuer Liste, merklich anderem Maßstab oder anderer Bildgröße — nie je Bild.
 *          Nimmt keine Maus an (pointer-events: none) → stört weder holdings.unter noch heere.unter.
 * WARUM CSS2D statt InstancedMesh: Die Grafik steht schon bei 10 Draw-Calls (Grenze); ein Mesh wäre der 11.
 * WARUM nicht vom Relief verdeckt: Ein Warnzeichen soll auch hinter einem Grat zu sehen sein.
 * DEBUG:   spiel.ansicht.info().zeichen / .zeichenPx
 */
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { massstabBei } from './holdings.js';
import { klemme } from '../kern/mathe.js';
import './belagerungszeichen.css';

/** Höchstens so viele Zeichen zugleich (Rest: info().zeichenUeberlauf). 100 Regionen, belagert sind selten > 10. */
const KAPAZITAET = 32;
/**
 * Maße: `hoehe` = Unterkante des Zeichens über dem Burgfuß in Burgbreiten; `anteil` = Kantenlänge in Burgbreiten
 * (am Bildschirm), geklemmt auf `minPx`..`maxPx`.
 * WARUM hoehe 2,6: Das Banner einer Garnison (Stellplatz links vorn) reicht bis 2,4 Burgbreiten hinauf und fern bis
 *          0,15 Burgbreiten an die Burgachse heran — tiefer überdeckten sich Zeichen und Banner.
 * WARUM minPx 22 / anteil 2: Fern ist die Burg nur ~10 px breit; mit 18 px / 1,6 las sich das Zeichen im Bild bei 150 km
 *          nur als kleines dunkles Kreuz (Runde 7).
 */
export const ZEICHEN = Object.freeze({ hoehe: 2.6, anteil: 2, minPx: 22, maxPx: 36 });
/** Erst ab dieser relativen Änderung neu setzen (wie holdings.js). */
const SCHWELLE = 0.01;

/**
 * Ein Schwert senkrecht (Spitze oben) im 32er-Feld; zweimal um ±45° gedreht = gekreuzte Schwerter.
 * WARUM paint-order stroke: Der dunkle Rand liegt unter der Füllung → schmale Klinge bleibt in Warnfarbe lesbar.
 */
const SCHWERT = '<polygon points="14.3,21.5 14.3,7.5 16,3 17.7,7.5 17.7,21.5"/>' +
  '<rect x="10.2" y="21.2" width="11.6" height="2.8" rx="1.2"/>' +
  '<rect x="14.9" y="23.8" width="2.2" height="4"/><circle cx="16" cy="29.2" r="1.9"/>';
/**
 * WARUM dunkle Plakette: Schwerter allein (Bild Runde 7, 150 km) lasen sich als dunkles Kreuz — der Rand fraß die
 *          schmale Klinge. Auf der Plakette bleibt die Warnfarbe auf JEDER Reichsfarbe gleich gut lesbar.
 */
const SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle class="grund" cx="16" cy="16" r="15"/>' +
  '<g class="schwerter" transform="translate(16 16) scale(0.9) translate(-16 -16)">' +
  `<g transform="rotate(-45 16 16)">${SCHWERT}</g><g transform="rotate(45 16 16)">${SCHWERT}</g></g></svg>`;

/** @param {{ x: number, y: number, z: number }[]} orte Burg-Standort je Region (holdings.orte) */
export function erstelleBelagerungszeichen(orte) {
  const gruppe = new THREE.Group();
  gruppe.name = 'belagerungszeichen';
  const vorrat = [];
  for (let i = 0; i < KAPAZITAET; i++) {
    const element = document.createElement('div');
    element.className = 'belagerungszeichen';
    element.innerHTML = SVG;
    const objekt = new CSS2DObject(element);
    objekt.center.set(0.5, 1); // Unterkante mittig auf dem Anker
    objekt.visible = false;
    gruppe.add(objekt);
    vorrat.push(objekt);
  }
  /** Belagerte Regionen, dicht gepackt (wie heerringe.js): alle, und die gezeichneten (höchstens KAPAZITAET) */
  let alle = [];
  let regionen = [];
  let ueberlauf = 0;
  let neu = true;
  let massstab = 0;
  let px = 0;

  /** Lage und Größe aller sichtbaren Zeichen für Burgbreite s (km) und Kantenlänge p (px). */
  function schreiben(s, p) {
    const kante = `${p}px`;
    for (let i = 0; i < KAPAZITAET; i++) {
      const objekt = vorrat[i];
      const o = i < regionen.length ? orte[regionen[i]] : null;
      objekt.visible = !!o;
      if (!o) continue;
      objekt.position.set(o.x, o.y + ZEICHEN.hoehe * s, o.z);
      if (objekt.element.style.width !== kante) { objekt.element.style.width = kante; objekt.element.style.height = kante; }
    }
  }

  return {
    gruppe,
    /**
     * Belagerungen setzen — täglich und nach Befehlen (dieselbe Liste wie heerringe.setzeBelagerungen).
     * @param {ArrayLike<number> | null} liste Reich des Belagerers je Region, −1 = keine
     * @returns {boolean} ob sich die belagerten Burgen geändert haben
     */
    setze(liste) {
      const n = [];
      for (let r = 0; liste && r < liste.length; r++) if (liste[r] >= 0) n.push(r);
      if (n.length === alle.length && n.every((r, k) => alle[k] === r)) return false;
      alle = n;
      regionen = n.slice(0, KAPAZITAET);
      ueberlauf = n.length - regionen.length;
      neu = true;
      return true;
    },
    /**
     * Je Bild: Größe aus dem Burgmaßstab; schreibt nur bei Änderung.
     * @param {number} abstand km @param {{ kmJePx: number }} bild km je Bildpunkt je km Abstand
     */
    vorBild(abstand, bild) {
      const s = massstabBei(abstand);
      const burgPx = bild.kmJePx > 0 ? s / (abstand * bild.kmJePx) : 0;
      const p = Math.round(klemme(ZEICHEN.anteil * burgPx, ZEICHEN.minPx, ZEICHEN.maxPx));
      const anders = Math.abs(s - massstab) > massstab * SCHWELLE || p !== px;
      if (!neu && !anders) return;
      neu = false;
      massstab = s;
      px = p;
      schreiben(s, p);
    },
    anzahl: () => regionen.length,
    /** Debug: Regionen mit Zeichen, Überlauf, Kantenlänge in px */
    regionen: () => [...regionen],
    ueberlauf: () => ueberlauf,
    groessePx: () => px,
    entsorge() { for (const o of vorrat) { o.element.remove(); gruppe.remove(o); } },
  };
}
