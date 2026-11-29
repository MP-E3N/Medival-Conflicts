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
import { befehl } from './sim/befehle.js';
import { kartenWerte } from './sim/abfragen.js';
import { heereAnsicht } from './sim/abfragen-heere.js';
import { begehbarAnsicht, belagerungenAnsicht } from './sim/abfragen-krieg.js';
import { heerNachId, heerZelle } from './sim/heere.js';
import { erstelleHeerauswahl } from './heerauswahl.js';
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
// WARUM ohne Leinwand: Die Leinwand füllt das Fenster; mit ihr läse die Ansicht je Bild clientWidth nach den
// DOM-Änderungen des HUD (= erzwungenes Layout, Abnahme Runde 4, Kann 4).
const ansicht = erstelleKartenansicht(grafik.scene, karte);
const kamera = erstelleKamera(grafik.camera, karte, ansicht);
const eingabe = erstelleEingabe(canvas);

/** Laufzustand der Sitzung — gehört NICHT zum Spielstand (Tempo/Pause/Auswahl sind Bedienung, keine Regel). */
const lauf = { pause: true, tempo: 1, auswahl: -1, rest: 0 };

/**
 * Was das HUD je Bild anzeigen soll (PROJEKT.md §9 „Oberfläche“). Ein Objekt, wird wiederverwendet.
 * heer = gewähltes Heer, heerUeber = Heer unter der Maus, marsch = Marsch-Hinweis zur Zielzelle unter der Maus
 * ({ zelle, region, zielHolding, tage, grund, anhaengen, anzahl }, heerauswahl.js),
 * heere = alle gewählten Heere (heer = das erste), teilung = Mann für den nächsten Rechtsklick (0 = ganzes Heer),
 * rahmen = laufender Auswahlrahmen in Bildpunkten oder null,
 * befehle = Zähler erfolgreicher Spielerbefehle (auch per Rechtsklick) → das HUD holt dann seine Zahlen neu,
 * jetzt = Uhrzeit in ms (performance.now) — die Meldungszeile verblasst in Echtzeit, auch in der Pause (Runde 6).
 */
const anzeige = {
  auswahl: -1, ueber: -1, zelle: -1, tempo: 1, pause: true, modus: 'politisch', mausPx: null, zieht: false,
  heer: -1, heere: /** @type {readonly number[]} */ ([]), teilung: 0, rahmen: null, heerUeber: -1, marsch: null, befehle: 0,
  jetzt: 0,
};

/** Spieltag, für den Kartenwerte und Heere zuletzt an die Ansicht gingen (−1 = neu setzen). */
let ansichtTag = -1;

const heerauswahl = erstelleHeerauswahl({ karte, zustand, ansicht });

/**
 * Führt einen Spielerbefehl aus (der EINZIGE Weg, wie Knöpfe und Rechtsklicks den Spielstand ändern) und markiert
 * Kartenwerte, Heere und Route als veraltet.
 * @param {object} b Befehl laut PROJEKT.md §9 „Befehle“
 * @returns {{ ok: boolean, grund?: { code: string, text: string } }}
 */
function spielerBefehl(b) {
  const ergebnis = befehl(zustand, karte, b);
  if (ergebnis.ok) { ansichtTag = -1; anzeige.befehle++; }
  return ergebnis;
}

/** Genau eine Auswahl: Region ODER Heer (−1 = keine). */
function waehleRegion(id) { lauf.auswahl = id; if (id >= 0) heerauswahl.waehle(-1); }
function waehleHeer(id) { heerauswahl.waehle(id); if (id >= 0) lauf.auswahl = -1; }

/** Kamera auf die Hauptstadt des Spielers (Startansicht, nach der Reichswahl). */
function zurHauptstadt(abstand = 1400) {
  const id = zustand.reiche[zustand.spieler].hauptstadt;
  const r = karte.regionen[id];
  if (r) kamera.blickAuf(r.x, r.z, abstand);
}

const hud = erstelleHud(/** @type {HTMLElement} */ (document.getElementById('hud')), karte, {
  pause: () => { lauf.pause = !lauf.pause; },
  tempo: (t) => { lauf.tempo = t; lauf.pause = false; },
  modus: (m) => ansicht.setzeModus(/** @type {any} */ (m)),
  schliessen: () => { waehleRegion(-1); waehleHeer(-1); },
  bauen: (region, gebaeude) => spielerBefehl({ art: 'BAUEN', reich: zustand.spieler, region, gebaeude }),
  ausbilden: (region, anzahl) => spielerBefehl({ art: 'AUSBILDEN', reich: zustand.spieler, region, anzahl }),
  waehleHeer: (id) => waehleHeer(id),
  teilung: (anzahl) => heerauswahl.setzeTeilung(anzahl),
  kriegErklaeren: (gegner) => spielerBefehl({ art: 'KRIEG_ERKLAEREN', reich: zustand.spieler, gegner }),
  frieden: (gegner) => spielerBefehl({ art: 'FRIEDEN', reich: zustand.spieler, gegner }),
  reichWaehlen: (reich) => {
    const ergebnis = spielerBefehl({ art: 'REICH_WAEHLEN', reich });
    if (ergebnis.ok) zurHauptstadt();
    return ergebnis;
  },
});

zurHauptstadt();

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

/** @returns {number} Heer-ID unter dem Bildpunkt oder −1. WARUM vor der Region: Figuren stehen auf der Karte. */
function heerUnter(x, y) {
  mausVektor.set(x, y);
  strahl.setFromCamera(mausVektor, grafik.camera);
  return ansicht.heerUnter(strahl.ray);
}

/**
 * Zielzelle für einen Marsch unter dem Bildpunkt — Reihenfolge Heer → Burg → Feld (Runde 4, Entscheidung 9):
 * ein stehendes Heer = sein Ort (Garnison: die Hauptort-Zelle; Lager: die Lagerzelle → zusammenlegen), eine Burg =
 * ihre Hauptort-Zelle (→ stationieren), sonst die Zelle unter der Maus (→ lagern; Meer prüft die Sim).
 * Krieg (Runde 6): ein feindliches Heer = seine Zelle (→ angreifen), eine feindliche Burg = ihre Hauptort-Zelle — die
 * Sim lenkt auf die Belagerungszelle um (zielVon, eine Stelle für Vorschau und Befehl).
 * @param {number} heerUeber Heer unter dem Bildpunkt (schon bekannt) oder −1
 * @returns {number} Zelle oder −1
 */
function zielZelleUnter(x, y, heerUeber) {
  const heer = heerUeber >= 0 ? heerNachId(zustand, heerUeber) : undefined;
  // WARUM ein fremdes Heer auch im Marsch: dorthin ziehen = angreifen (die Sim nimmt seine heutige Zelle, keine
  // Verfolgung in M3). Ein eigenes marschierendes Heer ist kein Ziel (zusammenlegen geht nur mit stehenden).
  if (heer && (!heer.marsch || heer.reich !== zustand.spieler)) return heerZelle(karte, heer);
  mausVektor.set(x, y);
  strahl.setFromCamera(mausVektor, grafik.camera);
  const burg = ansicht.holdingUnter(strahl.ray);
  return burg >= 0 ? karte.regionen[burg].zelle : ansicht.zelleUnter(strahl.ray);
}

/** Linksklick: zuerst ein Heer, sonst die Region. */
function linksklick(x, y) {
  const heer = heerUnter(x, y);
  if (heer >= 0) waehleHeer(heer);
  else waehleRegion(regionUnter(x, y));
}

/**
 * Rechtsklick ohne Ziehen: ein Marschbefehl je gewähltem Heer (jeder für sich; ein Heer, das schon dort steht, bleibt
 * einfach stehen); mit Strg wird der Punkt als Wegpunkt angehängt.
 */
function rechtsklick(x, y, strg) {
  for (const b of heerauswahl.befehleFuer(zielZelleUnter(x, y, heerUnter(x, y)), strg)) {
    heerauswahl.nachBefehl(b, spielerBefehl(b));
  }
}

/** Losgelassener Auswahlrahmen: alle eigenen Heere darin wählen (Umschalt = hinzufügen). */
function rahmenWaehlen(r) {
  const ids = ansicht.heereImRechteck(grafik.camera, r)
    .filter((id) => heerNachId(zustand, id)?.reich === zustand.spieler);
  if (!ids.length && r.umschalt) return;
  heerauswahl.waehleListe(ids, r.umschalt);
  if (ids.length) lauf.auswahl = -1;
}

// ── Tasten mit Einmal-Wirkung (Tabelle: src/ui/tasten.js) ─────
function tasteAusfuehren(code) {
  if (hud.taste(code)) return; // das HUD verbraucht z. B. H (Hilfe) und Esc bei offener Hilfe
  if (trifft(TASTEN.PAUSE, code)) lauf.pause = !lauf.pause;
  else if (trifft(TASTEN.ESC, code)) { waehleRegion(-1); waehleHeer(-1); }
  else if (trifft(TASTEN.FILTER_REICHE, code)) ansicht.setzeModus('politisch');
  else if (trifft(TASTEN.FILTER_GELAENDE, code)) ansicht.setzeModus('gelaende');
  else if (trifft(TASTEN.FILTER_EINNAHMEN, code)) ansicht.setzeModus('einnahmen');
  else if (trifft(TASTEN.FILTER_AUSGABEN, code)) ansicht.setzeModus('ausgaben');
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
 * @param {{ maus: {x:number,y:number}|null, mausPx: {x:number,y:number}|null, zieht: boolean, strg?: boolean,
 *   rahmen?: { x0: number, y0: number, x1: number, y1: number } | null }} [e]
 */
function anzeigeAktualisieren(e = { maus: null, mausPx: null, zieht: false, strg: false, rahmen: null }) {
  const zelle = e.maus && !e.zieht ? zelleUnter(e.maus.x, e.maus.y) : -1;
  const ueber = zelle < 0 ? -1 : karte.region[zelle];
  const heerUeber = e.maus && !e.zieht ? heerUnter(e.maus.x, e.maus.y) : -1;
  // Zielzelle nur mit gewähltem Heer suchen (Burg-Treffer kostet sonst umsonst).
  const zielZelle = e.maus && !e.zieht && heerauswahl.gewaehlt >= 0 ? zielZelleUnter(e.maus.x, e.maus.y, heerUeber) : -1;
  ansicht.aktualisiere(zustand.besitz);
  // WARUM nur bei neuem Spieltag oder nach einem Befehl: kartenWerte und heereAnsicht legen Listen an; Bauten und
  // Märsche ändern sich an beliebigen Tagen. setzeWerte/setzeHeere kehren bei gleichen Daten schnell zurück.
  const veraltet = zustand.tag !== ansichtTag;
  if (veraltet) {
    ansichtTag = zustand.tag;
    ansicht.setzeWerte('einnahmen', kartenWerte(zustand, karte, 'einnahmen'), zustand.spieler);
    ansicht.setzeWerte('ausgaben', kartenWerte(zustand, karte, 'ausgaben'), zustand.spieler);
    // tag: am selben Tag umgelenkt → die Figur gleitet vom alten Ort aus (Übergang, grafik/heeruebergang.js).
    // begehbar: über welches Land Linien laufen dürfen (die EINE Regel der Sim, Runde 6, Entscheidung 10)
    ansicht.setzeHeere(heereAnsicht(zustand, karte), zustand.tag, begehbarAnsicht(zustand));
    ansicht.setzeBelagerungen(belagerungenAnsicht(zustand));
    heerauswahl.pruefe();
  }
  ansicht.markiere(ueber);
  ansicht.waehle(lauf.auswahl);
  const marsch = heerauswahl.aktualisiere(zielZelle, Boolean(e.strg), veraltet, performance.now());
  Object.assign(anzeige, {
    auswahl: lauf.auswahl, ueber, zelle, tempo: lauf.tempo, pause: lauf.pause,
    modus: ansicht.modus(), mausPx: e.mausPx, zieht: e.zieht,
    heer: heerauswahl.gewaehlt, heere: heerauswahl.heere, teilung: heerauswahl.teilung, rahmen: e.rahmen ?? null,
    heerUeber, marsch, jetzt: performance.now(),
  });
  hud.aktualisiere(zustand, anzeige);
  // tagesAnteil = lauf.rest (0..1): wie weit der laufende Spieltag fortgeschritten ist → Heere gleiten.
  ansicht.vorBild(grafik.camera, kamera.abstand(), lauf.rest);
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
  // WARUM zuerst das nächste Bild anmelden: Eine Ausnahme weiter unten (z. B. im HUD) hielt sonst die ganze Schleife
  // an — das Spiel fror ein (Runde 4). So steht der Fehler in der Konsole, das Spiel läuft weiter.
  requestAnimationFrame(bild);
  const dtRoh = (jetzt - letzteZeit) / 1000;
  letzteZeit = jetzt;
  const e = eingabe.lese();
  for (const code of e.tasten) tasteAusfuehren(code);
  for (const k of e.klicks) linksklick(k.x, k.y);
  for (const r of e.rahmenAuswahl) rahmenWaehlen(r);
  for (const k of e.rechtsklicks) rechtsklick(k.x, k.y, k.strg);
  kamera.update(Math.min(KAMERA_DT_MAX, dtRoh), e);
  uhr(Math.min(UHR_DT_MAX, dtRoh));
  anzeigeAktualisieren(e);
}
// WARUM sofort ein Bild: Bei gedrosseltem requestAnimationFrame (verdecktes Fenster) wären Leiste und Gold sonst
// bis zum ersten Bild leer (Runde 2, Oberfläche).
anzeigeAktualisieren();
requestAnimationFrame(bild);
document.getElementById('laden')?.remove();

installiereTesthilfen({
  karte, zustand, grafik, ansicht, kamera, hud, lauf, regionUnter, zelleUnter, heerUnter, zielZelleUnter, tick,
  anzeigeAktualisieren, spielerBefehl, heerauswahl, waehleHeer,
});
