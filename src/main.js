/**
 * main.js — Einstieg: Karte erzeugen, Ansicht/Kamera/HUD verbinden, Spieluhr laufen lassen.
 *
 * ZWECK:  Hauptschleife. Simulation in festen Spieltagen (tick.js), Darstellung jedes Bild.
 * REGEL:  PROJEKT.md „Zeit“ und „Schnittstellen“. Hier steht keine Spielregel — nur Verdrahtung.
 * DEBUG:  `window.spiel` (siehe PROJEKT.md „Testhilfen“).
 */
import * as THREE from 'three';
import { erstelleKarte } from './sim/karte/erzeugen.js';
import { neuerZustand } from './sim/zustand.js';
import { tick } from './sim/tick.js';
import { erstelleRenderer } from './grafik/renderer.js';
import { erstelleKartenansicht } from './grafik/kartenansicht.js';
import { erstelleKamera } from './grafik/kamera.js';
import { erstelleEingabe } from './eingabe.js';
import { erstelleHud } from './ui/hud.js';
import { TAGE_PRO_SEKUNDE, TEMPI, MAX_TAGE_PRO_BILD } from '../data/zeit.js';
import { installiereTesthilfen } from './testhilfen.js';

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('leinwand'));
const karte = erstelleKarte();
const spielerReich = karte.reiche.findIndex((r) => r.schluessel === 'frankreich');
const zustand = neuerZustand(karte, Math.max(0, spielerReich));

const grafik = erstelleRenderer(canvas);
const ansicht = erstelleKartenansicht(grafik.scene, karte);
const kamera = erstelleKamera(grafik.camera, karte);
const eingabe = erstelleEingabe(canvas);

const lauf = { pause: true, tempo: 1, auswahl: -1, rest: 0 };

const hud = erstelleHud(/** @type {HTMLElement} */ (document.getElementById('hud')), karte, {
  pause: () => { lauf.pause = !lauf.pause; },
  tempo: (t) => { lauf.tempo = t; lauf.pause = false; },
  modus: (m) => ansicht.setzeModus(/** @type {any} */ (m)),
  schliessen: () => { lauf.auswahl = -1; },
});

// Startansicht: eigenes Reich in der Mitte.
const hauptstadt = karte.regionen.find((r) => r.reich === zustand.spieler);
if (hauptstadt) kamera.blickAuf(hauptstadt.x, hauptstadt.z, 1400);

// ── Auswahl per Strahl auf die Kartenebene ─────
const strahl = new THREE.Raycaster();
const ebene = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const treffer = new THREE.Vector3();
const mausVektor = new THREE.Vector2();

/** @returns {number} Regions-ID unter dem Bildpunkt oder −1 */
function regionUnter(x, y) {
  mausVektor.set(x, y);
  strahl.setFromCamera(mausVektor, grafik.camera);
  if (!strahl.ray.intersectPlane(ebene, treffer)) return -1;
  const zelle = karte.weltZuZelle(treffer.x, treffer.z);
  return zelle < 0 ? -1 : karte.region[zelle];
}

// ── Tasten mit Einmal-Wirkung ─────
function tasteAusfuehren(code) {
  if (code === 'Space') lauf.pause = !lauf.pause;
  else if (code === 'Escape') lauf.auswahl = -1;
  else if (code === 'KeyP') ansicht.setzeModus('politisch');
  else if (code === 'KeyG') ansicht.setzeModus('gelaende');
  else if (code.startsWith('Digit')) {
    const t = TEMPI[Number(code.slice(5)) - 1];
    if (t) { lauf.tempo = t; lauf.pause = false; }
  }
}

// ── Spieluhr: feste Spieltage, unabhängig von der Bildrate ─────
function uhr(dt) {
  if (lauf.pause) return;
  lauf.rest += dt * TAGE_PRO_SEKUNDE * lauf.tempo;
  let tage = 0;
  while (lauf.rest >= 1 && tage < MAX_TAGE_PRO_BILD) { tick(zustand, karte); lauf.rest -= 1; tage++; }
  if (tage === MAX_TAGE_PRO_BILD) lauf.rest = 0; // nach einem Ruckler nicht nachholen
}

let letzteZeit = performance.now();
function bild(jetzt) {
  const dt = Math.min(0.1, (jetzt - letzteZeit) / 1000);
  letzteZeit = jetzt;
  const e = eingabe.lese();
  for (const code of e.tasten) tasteAusfuehren(code);
  for (const k of e.klicks) lauf.auswahl = regionUnter(k.x, k.y);
  kamera.update(dt, e);
  uhr(dt);

  ansicht.aktualisiere(zustand.besitz);
  ansicht.markiere(eingabe.maus.ueberKarte ? regionUnter(eingabe.maus.x, eingabe.maus.y) : -1);
  ansicht.waehle(lauf.auswahl);
  hud.aktualisiere(zustand, lauf.auswahl, lauf.tempo, lauf.pause, ansicht.modus());
  grafik.zeichnen();
  requestAnimationFrame(bild);
}
requestAnimationFrame(bild);
document.getElementById('laden')?.remove();

installiereTesthilfen({ karte, zustand, grafik, ansicht, kamera, hud, lauf, regionUnter, tick });
