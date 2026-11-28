/**
 * schilder.js — Namen auf der Karte: Reichsnamen groß bei fernem Zoom, Regionsnamen beim Heranzoomen.
 *
 * ZWECK:   Je Region und Reich ein Schild (CSS2DObject, gezeichnet vom CSS2DRenderer in renderer.js).
 *          Je Bild wird ausgewählt, welche sichtbar sind: wichtigste zuerst (größte Fläche), keine
 *          Überlappung auf dem Bildschirm, höchstens MAX_SCHILDER zugleich.
 * LIEST:   karte (Regionen, Reiche, Raster), Höhenfeld, Burg-Standorte; besitz[] (nur lesen)
 * LIEFERT: erstelleSchilder(karte, feld, burgen) → { gruppe, setzeBesitz(besitz), vorBild(camera, abstand, bild),
 *          sichtbar(), entsorge() }
 * REGEL:   Schilder nehmen keine Maus an (pointer-events: none, schilder.css) und liegen unter dem HUD.
 *          Keine neuen Objekte je Bild. Ein Reichsname, der breiter ist als sein Reich, wird ausgelassen.
 * WARUM Anker = innerste Zelle mit Abstand zu Grenzen UND Burgen: Auf der Burg verdeckt der Name sie, und der
 *          Schwerpunkt liegt bei Sichelformen außerhalb des Gebiets.
 */
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { klemme } from '../kern/mathe.js';
import { innersteZellen } from './abstandsfelder.js';
import { hoeheBei } from './hoehe.js';
import './schilder.css';

/** Höchstens so viele Schilder zugleich (Leitlinie „nicht zugestopft“). */
const MAX_SCHILDER = 40;
/** km Kameraabstand: ab hier Reichsnamen, bis hier Regionsnamen (dazwischen beide). */
const REICH_AB = 1500;
const REGION_BIS = 1700;
/** Schriftgrößen in px; Reichsnamen wachsen mit der Wurzel ihrer Fläche (Zellen). */
const REGION_PX = 12;
const REICH_PX_MIN = 12;
const REICH_PX_MAX = 24;
const REICH_PX_JE_WURZEL = 0.1;
/** Geschätzte Zeichenbreite in em (Georgia; Reichsnamen in Versalien mit Sperrung) für die Überlappung. */
const ZEICHEN_EM = { region: 0.58, reich: 0.95 };
/** Zeilenhöhe in em (schilder.css line-height). */
const ZEILE_EM = 1.25;
/** Kleinste Schrift für Reichsnamen, bevor der Name wegfällt (er wird erst verkleinert, dann ausgelassen). */
const REICH_PX_KLEIN = 10;
/** px Luft zwischen zwei Schildern. */
const LUFT_PX = 6;
/** So viel breiter als sein Reich (waagerecht) darf ein Reichsname sein (Namen ragen auf Karten leicht über). */
const UEBERSTAND = 1.25;
/** km über der Oberfläche. */
const ANHEBUNG = 0.5;

/**
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {import('./hoehe.js').Hoehenfeld} feld
 * @param {{ x: number, z: number }[]} burgen Standort der Burg je Region — der Regionsname hält Abstand davon
 */
export function erstelleSchilder(karte, feld, burgen) {
  const gruppe = new THREE.Group();
  gruppe.name = 'schilder';
  const zellen = karte.land.length;
  const kennung = new Int32Array(zellen);

  const regionen = karte.regionen.map((r) => neuesSchild(gruppe, r.name, 'region', REGION_PX));
  for (let i = 0; i < zellen; i++) kennung[i] = karte.land[i] ? karte.region[i] : -1;
  const burgZelle = Int32Array.from(burgen, (b) => karte.weltZuZelle(b.x, b.z));
  const regionAnker = innersteZellen(karte.breite, karte.hoehe, kennung, regionen.length, karte.zellBreite, karte.zellTiefe, burgZelle);
  regionen.forEach((s, id) => setzeAnker(s, regionAnker.zelle[id]));
  const regionFolge = regionen.map((_, id) => id).sort((a, b) => regionAnker.flaeche[b] - regionAnker.flaeche[a]);

  const reiche = karte.reiche.map((r) => neuesSchild(gruppe, r.name, 'reich', REICH_PX_MIN));
  let reichFolge = [];

  function setzeAnker(schild, zelle) {
    schild.hatAnker = zelle >= 0;
    if (!schild.hatAnker) return;
    const p = karte.zelleZuWelt(zelle);
    schild.objekt.position.set(p.x, hoeheBei(feld, p.x, p.z) + ANHEBUNG, p.z);
  }

  // Überlappungsprüfung: belegte Rechtecke (Mitte x, y, halbe Breite, halbe Höhe) in px, wiederverwendet.
  const belegt = new Float32Array(MAX_SCHILDER * 4);
  let gesetzt = 0;
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();

  function platziere(folge, schilder, camera, b, h) {
    for (const id of folge) {
      if (gesetzt >= MAX_SCHILDER) return;
      const s = schilder[id];
      if (!s.hatAnker) continue;
      v.copy(s.objekt.position).project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const mx = (v.x + 1) * 0.5 * b;
      const my = (1 - v.y) * 0.5 * h;
      if (s.halbRaumKm > 0) {
        // Reichsname an die Breite des Reichs auf dem Bildschirm anpassen (waagerecht durch den Anker):
        // erst kleiner schreiben, unter REICH_PX_KLEIN weglassen.
        w.copy(s.objekt.position).setX(s.objekt.position.x + s.halbRaumKm).project(camera);
        const passt = Math.floor((Math.abs(w.x - v.x) * 0.5 * b * UEBERSTAND) / s.breiteJePx);
        const px = Math.min(s.pxGrund, passt);
        if (px < REICH_PX_KLEIN) continue;
        if (px !== s.px) schriftSetzen(s, px);
      }
      const hb = s.breiteJePx * s.px + LUFT_PX;
      const hh = s.hoeheJePx * s.px + LUFT_PX;
      if (mx - hb < 0 || mx + hb > b || my - hh < 0 || my + hh > h) continue; // nur ganz sichtbare Schilder
      let frei = true;
      for (let k = 0; k < gesetzt && frei; k++) {
        const o = 4 * k;
        if (Math.abs(belegt[o] - mx) < belegt[o + 2] + hb && Math.abs(belegt[o + 1] - my) < belegt[o + 3] + hh) frei = false;
      }
      if (!frei) continue;
      const o = 4 * gesetzt++;
      belegt[o] = mx; belegt[o + 1] = my; belegt[o + 2] = hb - LUFT_PX; belegt[o + 3] = hh - LUFT_PX;
      s.objekt.visible = true;
    }
  }

  return {
    gruppe,
    /** Reichsschilder an die Besitzverhältnisse anpassen (Anker, Größe, Reihenfolge). */
    setzeBesitz(besitz) {
      for (let i = 0; i < zellen; i++) kennung[i] = karte.land[i] && karte.region[i] >= 0 ? besitz[karte.region[i]] : -1;
      const anker = innersteZellen(karte.breite, karte.hoehe, kennung, reiche.length, karte.zellBreite, karte.zellTiefe, burgZelle);
      reiche.forEach((s, id) => {
        setzeAnker(s, anker.zelle[id]);
        s.halbRaumKm = 0;
        if (s.hatAnker) {
          // WARUM mittig auf die waagerechte Strecke: dort hat ein Name die meiste Breite im eigenen Reich.
          const raum = waagerechterRaum(karte, kennung, anker.zelle[id]);
          const p = s.objekt.position;
          p.set(raum.mitteX, hoeheBei(feld, raum.mitteX, p.z) + ANHEBUNG, p.z);
          s.halbRaumKm = raum.halbKm;
        }
        s.pxGrund = Math.round(klemme(REICH_PX_MIN + Math.sqrt(anker.flaeche[id]) * REICH_PX_JE_WURZEL, REICH_PX_MIN, REICH_PX_MAX));
        schriftSetzen(s, s.pxGrund);
      });
      reichFolge = reiche.map((_, id) => id).filter((id) => anker.flaeche[id] > 0).sort((a, b) => anker.flaeche[b] - anker.flaeche[a]);
    },
    /**
     * Je Bild: sichtbare Schilder wählen. Kamera-Matrizen müssen aktuell sein (kamera.js sorgt dafür).
     * @param {{ breite: number, hoehe: number }} bild Bildgröße in CSS-Pixeln (kartenansicht.js, je Bild gemessen)
     */
    vorBild(camera, abstand, bild) {
      for (const s of regionen) { if (s.objekt.visible) messen(s); s.objekt.visible = false; }
      for (const s of reiche) { if (s.objekt.visible) messen(s); s.objekt.visible = false; }
      gesetzt = 0;
      const b = bild.breite;
      const h = bild.hoehe;
      if (abstand >= REICH_AB) platziere(reichFolge, reiche, camera, b, h);
      if (abstand <= REGION_BIS) platziere(regionFolge, regionen, camera, b, h);
    },
    /** Debug: Anzahl sichtbarer Schilder */
    sichtbar: () => gesetzt,
    entsorge() { for (const s of [...regionen, ...reiche]) s.objekt.element.remove(); },
  };
}

/**
 * Waagerechte Strecke des Gebiets durch die Ankerzelle, bis die Kennung wechselt (Nachbar, Meer, Kartenrand).
 * @returns {{ mitteX: number, halbKm: number }} Weltmitte der Strecke (x) und halbe Länge in km
 */
function waagerechterRaum(karte, kennung, zelle) {
  const k = kennung[zelle];
  const x0 = zelle % karte.breite;
  const zeile = zelle - x0;
  let links = 0;
  while (x0 - links - 1 >= 0 && kennung[zeile + x0 - links - 1] === k) links++;
  let rechts = 0;
  while (x0 + rechts + 1 < karte.breite && kennung[zeile + x0 + rechts + 1] === k) rechts++;
  const mitteZelle = x0 + (rechts - links) / 2; // Zellmitte-Koordinate der Streckenmitte
  return {
    mitteX: -karte.weltBreite / 2 + (mitteZelle + 0.5) * karte.zellBreite,
    halbKm: ((links + rechts + 1) / 2) * karte.zellBreite,
  };
}

/** Ein Schild: DIV mit Text als CSS2DObject; Größe für die Überlappung geschätzt. */
function neuesSchild(gruppe, text, art, px) {
  const element = document.createElement('div');
  element.className = `schild schild-${art}`;
  element.textContent = text;
  const objekt = new CSS2DObject(element);
  objekt.visible = false;
  gruppe.add(objekt);
  // Größe je Schriftpixel: zuerst geschätzt, nach dem ersten Erscheinen einmal gemessen (messen).
  const schild = {
    objekt, text, art, hatAnker: false, halbRaumKm: 0, pxGrund: px, px,
    breiteJePx: (text.length * ZEICHEN_EM[art]) / 2, hoeheJePx: ZEILE_EM / 2, gemessen: false,
  };
  schriftSetzen(schild, px);
  return schild;
}

/** Schriftgröße setzen — nur bei Änderung aufrufen (Stil-Schreiben kostet ein Layout). */
function schriftSetzen(schild, px) {
  schild.objekt.element.style.fontSize = `${px}px`;
  schild.px = px;
}

/** WARUM nur einmal: offsetWidth erzwingt ein Layout — je Schild einmal ist billig, je Bild wäre es teuer. */
function messen(schild) {
  if (schild.gemessen) return;
  const e = schild.objekt.element;
  if (!e.isConnected || e.offsetWidth === 0) return;
  schild.breiteJePx = e.offsetWidth / 2 / schild.px;
  schild.hoeheJePx = e.offsetHeight / 2 / schild.px;
  schild.gemessen = true;
}
