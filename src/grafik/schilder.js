/**
 * schilder.js — Namen auf der Karte: Reichsnamen groß bei fernem Zoom, Regionsnamen beim Heranzoomen.
 *
 * ZWECK:   Je Region und Reich ein Schild (CSS2DObject, gezeichnet vom CSS2DRenderer in renderer.js).
 *          Je Bild wird ausgewählt, welche sichtbar sind: wichtigste zuerst (größte Fläche), keine
 *          Überlappung auf dem Bildschirm, höchstens MAX_SCHILDER zugleich.
 * LIEST:   karte (Regionen, Reiche, Raster), Höhenfeld; besitz[] (nur lesen)
 * LIEFERT: erstelleSchilder(karte, feld) → { gruppe, setzeBesitz(besitz), vorBild(camera, abstand),
 *          sichtbar(), entsorge() }
 * REGEL:   Schilder nehmen keine Maus an (pointer-events: none, schilder.css) und liegen unter dem HUD.
 *          Keine neuen Objekte je Bild.
 * WARUM Anker = innerste Zelle: Am Hauptort steht schon die Burg, und der Schwerpunkt liegt bei Sichel-
 *          formen außerhalb des Gebiets.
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
/** px Luft zwischen zwei Schildern. */
const LUFT_PX = 6;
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

  function platziere(folge, schilder, camera, b, h) {
    for (const id of folge) {
      if (gesetzt >= MAX_SCHILDER) return;
      const s = schilder[id];
      if (!s.hatAnker) continue;
      v.copy(s.objekt.position).project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const mx = (v.x + 1) * 0.5 * b;
      const my = (1 - v.y) * 0.5 * h;
      const hb = s.halbeBreite + LUFT_PX;
      const hh = s.halbeHoehe + LUFT_PX;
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
      const anker = innersteZellen(karte.breite, karte.hoehe, kennung, reiche.length, karte.zellBreite, karte.zellTiefe);
      reiche.forEach((s, id) => {
        setzeAnker(s, anker.zelle[id]);
        const px = Math.round(klemme(REICH_PX_MIN + Math.sqrt(anker.flaeche[id]) * REICH_PX_JE_WURZEL, REICH_PX_MIN, REICH_PX_MAX));
        groesseSetzen(s, px);
      });
      reichFolge = reiche.map((_, id) => id).filter((id) => anker.flaeche[id] > 0).sort((a, b) => anker.flaeche[b] - anker.flaeche[a]);
    },
    /** Je Bild: sichtbare Schilder wählen. Kamera-Matrizen müssen aktuell sein (kamera.js sorgt dafür). */
    vorBild(camera, abstand) {
      for (const s of regionen) { if (s.objekt.visible) messen(s); s.objekt.visible = false; }
      for (const s of reiche) { if (s.objekt.visible) messen(s); s.objekt.visible = false; }
      gesetzt = 0;
      const b = window.innerWidth;
      const h = window.innerHeight;
      if (abstand >= REICH_AB) platziere(reichFolge, reiche, camera, b, h);
      if (abstand <= REGION_BIS) platziere(regionFolge, regionen, camera, b, h);
    },
    /** Debug: Anzahl sichtbarer Schilder */
    sichtbar: () => gesetzt,
    entsorge() { for (const s of [...regionen, ...reiche]) s.objekt.element.remove(); },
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
  const schild = { objekt, text, art, hatAnker: false, halbeBreite: 0, halbeHoehe: 0, gemessen: false };
  groesseSetzen(schild, px);
  return schild;
}

/** Größe zuerst geschätzt; sobald das Schild einmal im DOM stand, einmalig echt gemessen. */
function groesseSetzen(schild, px) {
  schild.objekt.element.style.fontSize = `${px}px`;
  schild.halbeBreite = (schild.text.length * px * ZEICHEN_EM[schild.art]) / 2;
  schild.halbeHoehe = (px * 1.25) / 2;
  schild.gemessen = false;
}

/** WARUM nur einmal: offsetWidth erzwingt ein Layout — je Schild einmal ist billig, je Bild wäre es teuer. */
function messen(schild) {
  if (schild.gemessen) return;
  const e = schild.objekt.element;
  if (!e.isConnected || e.offsetWidth === 0) return;
  schild.halbeBreite = e.offsetWidth / 2;
  schild.halbeHoehe = e.offsetHeight / 2;
  schild.gemessen = true;
}
