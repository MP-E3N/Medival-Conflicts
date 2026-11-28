/**
 * main.js — Einstieg: Karte erzeugen, Ansicht/Kamera/HUD verbinden, Spieluhr laufen lassen.
 *
 * ZWECK:  Hauptschleife. Simulation in festen Spieltagen (tick.js), Darstellung jedes Bild.
 * REGEL:  PROJEKT.md §9 „Schnittstellen“ und §10 „Zeit“. Hier steht keine Spielregel — nur Verdrahtung.
 * DEBUG:  `window.spiel` (PROJEKT.md „Testhilfen“).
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
import { TASTEN, TEMPO_TASTEN, trifft } from './ui/tasten.js';
import { TAGE_PRO_SEKUNDE, TEMPI, MAX_TAGE_PRO_BILD } from '../data/zeit.js';
import { installiereTesthilfen } from './testhilfen.js';

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('leinwand'));
const karte = erstelleKarte();
const spielerReich = karte.reiche.findIndex((r) => r.schluessel === 'frankreich');
const zustand = neuerZustand(karte, Math.max(0, spielerReich));

const grafik = erstelleRenderer(canvas);
const ansicht = erstelleKartenansicht(grafik.scene, karte);
const kamera = erstelleKamera(grafik.camera, karte, ansicht);
const eingabe = erstelleEingabe(canvas);

/** Laufzustand der Sitzung — gehört NICHT zum Spielstand (Tempo/Pause/Auswahl sind Bedienung, keine Regel). */
const lauf = { pause: true, tempo: 1, auswahl: -1, rest: 0 };

/** Was das HUD je Bild anzeigen soll (PROJEKT.md §9 „Oberfläche“). Ein Objekt, wird wiederverwendet. */
const anzeige = { auswahl: -1, ueber: -1, zelle: -1, tempo: 1, pause: true, modus: 'politisch', mausPx: null, zieht: false };

const hud = erstelleHud(/** @type {HTMLElement} */ (document.getElementById('hud')), karte, {
  pause: () => { lauf.pause = !lauf.pause; },
  tempo: (t) => { lauf.tempo = t; lauf.pause = false; },
  modus: (m) => ansicht.setzeModus(/** @type {any} */ (m)),
  schliessen: () => { lauf.auswahl = -1; },
});

// Startansicht: eigenes Reich in der Mitte.
const hauptstadt = karte.regionen.find((r) => r.reich === zustand.spieler);
if (hauptstadt) kamera.blickAuf(hauptstadt.x, hauptstadt.z, 1400);

// ── Auswahl per Strahl gegen die Karte (Relief: siehe ansicht.zelleUnter) ─────
const strahl = new THREE.Raycaster();
const mausVektor = new THREE.Vector2();

/** @returns {number} Zelle unter dem Bildpunkt (Gerätekoordinaten) oder −1 */
function zelleUnter(x, y) {
  mausVektor.set(x, y);
  strahl.setFromCamera(mausVektor, grafik.camera);
  return ansicht.zelleUnter(strahl.ray);
}

/** @returns {number} Regions-ID unter dem Bildpunkt oder −1 (Meer, außerhalb) */
function regionUnter(x, y) {
  const zelle = zelleUnter(x, y);
  return zelle < 0 ? -1 : karte.region[zelle];
}

// ── Tasten mit Einmal-Wirkung (Tabelle: src/ui/tasten.js) ─────
function tasteAusfuehren(code) {
  if (hud.taste(code)) return; // das HUD verbraucht z. B. H (Hilfe) und Esc bei offener Hilfe
  if (trifft(TASTEN.PAUSE, code)) lauf.pause = !lauf.pause;
  else if (trifft(TASTEN.ESC, code)) lauf.auswahl = -1;
  else if (trifft(TASTEN.FILTER_REICHE, code)) ansicht.setzeModus('politisch');
  else if (trifft(TASTEN.FILTER_GELAENDE, code)) ansicht.setzeModus('gelaende');
  else {
    const stufe = TEMPO_TASTEN.findIndex((t) => trifft(t, code));
    if (stufe >= 0) { lauf.tempo = TEMPI[stufe]; lauf.pause = false; }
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

/**
 * Bringt Ansicht und HUD auf den Stand und zeichnet ein Bild. Auch von den Testhilfen benutzt.
 * @param {{ maus: {x:number,y:number}|null, mausPx: {x:number,y:number}|null, zieht: boolean }} [e]
 */
function anzeigeAktualisieren(e = { maus: null, mausPx: null, zieht: false }) {
  const zelle = e.maus && !e.zieht ? zelleUnter(e.maus.x, e.maus.y) : -1;
  const ueber = zelle < 0 ? -1 : karte.region[zelle];
  ansicht.aktualisiere(zustand.besitz);
  ansicht.markiere(ueber);
  ansicht.waehle(lauf.auswahl);
  Object.assign(anzeige, {
    auswahl: lauf.auswahl, ueber, zelle, tempo: lauf.tempo, pause: lauf.pause,
    modus: ansicht.modus(), mausPx: e.mausPx, zieht: e.zieht,
  });
  hud.aktualisiere(zustand, anzeige);
  ansicht.vorBild(grafik.camera, kamera.abstand());
  grafik.zeichnen();
}

/** Längste Zeitspanne, die die Spieluhr aus einem Bild übernimmt (s). Darüber: Tab war im Hintergrund. */
const UHR_DT_MAX = 1;
/** Längste Zeitspanne für Kamera-Gleiten (s) — sonst springt die Kamera nach einem Ruckler. */
const KAMERA_DT_MAX = 0.1;

let letzteZeit = performance.now();
function bild(jetzt) {
  // WARUM zwei Kappen: Bei niedriger Bildrate (z. B. verdecktes Fenster, ~2 Bilder/s) soll die Spielzeit trotzdem
  // im richtigen Tempo laufen; die Kamera dagegen soll nach einem Ruckler nicht springen (Runde 1, Spieltest).
  const dtRoh = (jetzt - letzteZeit) / 1000;
  letzteZeit = jetzt;
  const e = eingabe.lese();
  for (const code of e.tasten) tasteAusfuehren(code);
  for (const k of e.klicks) lauf.auswahl = regionUnter(k.x, k.y);
  kamera.update(Math.min(KAMERA_DT_MAX, dtRoh), e);
  uhr(Math.min(UHR_DT_MAX, dtRoh));
  anzeigeAktualisieren(e);
  requestAnimationFrame(bild);
}
requestAnimationFrame(bild);
document.getElementById('laden')?.remove();

installiereTesthilfen({ karte, zustand, grafik, ansicht, kamera, hud, lauf, regionUnter, zelleUnter, tick, anzeigeAktualisieren });
