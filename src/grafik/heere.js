/**
 * heere.js — Heer-Figuren auf der Karte: Spielstein mit Banner in Reichsfarbe, Gleiten auf der geglätteten Kurve,
 *            Stellplätze neben der Burg, Lager auf freiem Feld, Übergang beim Umlenken, Auswahl-Ringe,
 *            „Heer unter dem Strahl“, „Heere im Rahmen“.
 *
 * ZWECK:   Bis zu KAPAZITAET Heere in 3 Draw-Calls (Figur, Banner, Ringe — je ein InstancedMesh).
 * LIEST:   karte.reiche[].farbe, Höhenfeld, Burg-Standorte (holdings.orte), Heer-Liste aus heereAnsicht (nur lesen),
 *          Kurven je Heer (heerkurven.js), Bildgröße (kartenansicht.js: bild, je Bild gemessen)
 * LIEFERT: erstelleHeere(karte, feld, orte, bild) → { gruppe, setze(liste, tag?, kurven?), waehle(ids), unter(strahl),
 *          imRechteck(camera, rechteck), vorBild(abstand, tagesAnteil), lage(id, ziel), info(), entsorge() }
 * REGEL:   PROJEKT.md §9 „Grafik“, Runde 3 Entscheidungen 4 + 5, Runde 4 Entscheidung 7, Runde 5 Entscheidung 2.
 *          Heere täglich setzen (und nach Befehlen), nie je Bild. Je Bild nur Matrizen schreiben, und nur, wenn sich
 *          Tagesanteil, Maßstab, Liste oder Auswahl geändert haben. Höhe nur über hoeheBei. Größe = Burgmaßstab.
 *          Marschiert ein Heer und ist seine Kurve fertig, ist der Tagesweg das Stück der Kurve von s0 bis s1
 *          (heerkurven.tagesweg); sonst der Zellweg der Sim (`weg`). Ein Lager steht genau auf seiner Zellmitte.
 * WARUM Stellplatz am Weg-Ende: Ein stationiertes Heer steht neben der Burg, die Sim führt den Weg aber zum
 *          Holding-Punkt selbst → am Weg-Anfang/-Ende gleitet die Figur zwischen Stellplatz und Weg.
 * WARUM Tempo glatt (tagesAnteilGlatt): Die Strecke je Tag wechselt je Gelände; die Figur nimmt das Tempo von
 *          gestern mit und das von morgen vorweg (Längen gestern/heute/morgen je Heer), läuft an und bremst.
 * WARUM Übergang: Ein neuer Marschbefehl mitten am Tag ersetzt den Tagesweg → der Versatz alt → neu läuft bis
 *          Tagesende aus (heeruebergang.js); am Tageswechsel bleibt die Naht 0.
 * DEBUG:   spiel.ansicht.info().heere / .uebergaenge / .ringe, spiel.ansicht.heerLage(id)
 */
import * as THREE from 'three';
import { hoeheBei } from './hoehe.js';
import { massstabBei } from './holdings.js';
import { heerTeile, MASSE } from './heerfigur.js';
import {
  staerkeStufe, wegLaenge, punktAufWeg, strahlZuSaeule, verdeckt, holdingAm, stellplatzBei, tagesAnteilGlatt,
} from './heerweg.js';
import { erstelleUebergaenge } from './heeruebergang.js';
import { klemme, mische } from '../kern/mathe.js';

/** Höchstens so viele Heere werden gezeichnet (Rest: info().ueberlauf). */
const KAPAZITAET = 256;
/** Höchstens so viele Punkte je Tagesweg (25 km/Tag, Stützstellen ≤ ½ Zelle ≈ 8–10). Längere: Rest abgeschnitten. */
const MAX_WEG_PUNKTE = 32;
/** Figurgröße in Burgbreiten. WARUM größer als die Burg: Bei 1,0 war das Banner nah nur ~4 px breit (Bild R3). */
const FIGUR_ANTEIL = 1.6;
/** Banner fern größer: Faktor 1 bis BANNER_FERN.ab, dann logarithmisch bis BANNER_FERN.faktor (ganz Europa). */
const BANNER_FERN = { ab: 1000, abstand: 5000, faktor: 1.6 };
/** Banner nach hinten gekippt, damit es bei steiler Kamera (42–60°) nicht zum Strich verkürzt. */
const BANNER_NEIGUNG_GRAD = 30;
/** Erst ab dieser relativen Maßstabsänderung neu schreiben (wie holdings.js → Stellplätze passen zur Burg). */
const MASSSTAB_SCHWELLE = 0.01;
/** Picking: Figur mindestens so viele Bildpunkte breit treffbar (Radius). */
const PICK_MIN_PX = 9;

/**
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {import('./hoehe.js').Hoehenfeld} feld
 * @param {{ x: number, z: number }[]} orte Burg-Standort je Region (holdings.orte = holdingPunkt der Sim)
 * @param {{ breite: number, hoehe: number, kmJePx: number }} bild Bildmaße, je Bild von kartenansicht.js geschrieben
 */
export function erstelleHeere(karte, feld, orte, bild) {
  const { gruppe, figuren, banner, ringe, entsorge } = heerTeile(KAPAZITAET);
  const reichFarben = karte.reiche.map((r) => new THREE.Color(r.farbe));
  const weiss = new THREE.Color('#ffffff');
  for (let i = 0; i < KAPAZITAET; i++) banner.setColorAt(i, weiss); // Instanzfarbe vor dem ersten Bild anlegen

  // ── Je Heer (Index i), einmal angelegt ─────
  const ids = new Int32Array(KAPAZITAET);
  const stufe = new Uint8Array(KAPAZITAET);
  const wege = new Float32Array(KAPAZITAET * MAX_WEG_PUNKTE * 2); // Tagesweg x, z je Punkt
  const wegAnzahl = new Uint8Array(KAPAZITAET);
  const wegLaengen = new Float32Array(KAPAZITAET);
  /** Tagesstrecke gestern und morgen (km, −1 = unbekannt) für das glatte Tempo */
  const gestern = new Float32Array(KAPAZITAET);
  const morgen = new Float32Array(KAPAZITAET);
  const gewaehlt = new Uint8Array(KAPAZITAET);
  /** Holding (Region) und Stellplatz-Rang am Weg-Anfang und -Ende; −1 = kein Stellplatz */
  const platz = new Int16Array(KAPAZITAET * 4);
  /** Stellplatz-Versatz in Burgbreiten am Weg-Anfang (x, z) und -Ende (x, z); neu nur nach setze/Maßstabwechsel */
  const versatz = new Float32Array(KAPAZITAET * 4);
  const lagen = new Float32Array(KAPAZITAET * 3); // zuletzt gezeichneter Fuß x, y, z (Picking, Ring, Rahmen)
  const uebergaenge = erstelleUebergaenge(KAPAZITAET, MAX_WEG_PUNKTE * 2);
  /** Vorige Liste für das Tempo von gestern: ID, Länge, Anfang/Ende des Wegs, Punkte, gestern */
  const alt = { ids: new Int32Array(KAPAZITAET), laenge: new Float32Array(KAPAZITAET), gestern: new Float32Array(KAPAZITAET),
    rand: new Float32Array(KAPAZITAET * 4), punkte: new Uint8Array(KAPAZITAET), anzahl: 0, tag: -1 };
  let anzahl = 0;
  let ueberlauf = 0;
  /** @type {Set<number>} gewählte Heer-IDs */
  let auswahl = new Set();
  let ringAnzahl = 0;
  let neu = true;
  let versatzNeu = true;
  let massstab = 0;       // Burgbreite in km, wie holdings.js gezeichnet
  let anteil = -1;        // −1 = noch nie gezeichnet

  // Vorlagen (keine neuen Objekte je Bild)
  const matrix = new THREE.Matrix4();
  const lage = new THREE.Vector3();
  const ohneDrehung = new THREE.Quaternion();
  const neigung = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (-BANNER_NEIGUNG_GRAD * Math.PI) / 180);
  const groesse = new THREE.Vector3();
  const sicht = new THREE.Matrix4();
  const p = { x: 0, z: 0 };
  const va = { x: 0, z: 0 };
  const ve = { x: 0, z: 0 };
  const saeule = { t: 0, abstand: 0 };
  const boden = { x: 0, y: 0, z: 0 };
  const laengen = { tag: 0, morgen: 0 };

  /** Tagesweg in den eigenen Puffer übernehmen (höchstens MAX_WEG_PUNKTE). @returns {number} Punkte */
  function wegUebernehmen(i, weg) {
    const n = Math.min(weg.length >> 1, MAX_WEG_PUNKTE);
    const o = i * MAX_WEG_PUNKTE * 2;
    for (let k = 0; k < 2 * n; k++) wege[o + k] = weg[k];
    if (n > 0 && n < weg.length >> 1) { wege[o + 2 * n - 2] = weg[weg.length - 2]; wege[o + 2 * n - 1] = weg[weg.length - 1]; }
    return n;
  }

  /** Stellplatz-Rang in der Holding `region`: Zahl der dort stationierten Heere mit kleinerer ID (auch für Weg-Enden). */
  function rangVon(liste, i, region) {
    let rang = 0;
    for (let k = 0; k < anzahl; k++) if (k !== i && liste[k].region === region && liste[k].id < liste[i].id) rang++;
    return rang;
  }

  /** Ein Heer der Liste in Index i übernehmen (Weg, Stellplätze, Farbe, Längen). */
  function eintragSetzen(liste, i, kurven) {
    const h = liste[i];
    const q = 4 * i;
    const o = i * MAX_WEG_PUNKTE * 2;
    ids[i] = h.id;
    gewaehlt[i] = auswahl.has(h.id) ? 1 : 0;
    stufe[i] = staerkeStufe(h.staerke);
    banner.setColorAt(i, reichFarben[h.reich] ?? weiss);
    morgen[i] = -1;
    if (h.region >= 0 && orte[h.region]) {
      // Stationiert: weg = ein Punkt = holdingPunkt der Sim (dort steht auch die Burg, holdings.js)
      wegAnzahl[i] = wegUebernehmen(i, h.weg?.length >= 2 ? h.weg : [orte[h.region].x, orte[h.region].z]);
      platz[q] = platz[q + 2] = h.region;
      platz[q + 1] = platz[q + 3] = rangVon(liste, i, h.region);
    } else {
      // Unterwegs (Kurve, sonst Zellweg) oder im Lager (ein Punkt, nie auf einer Hauptort-Zelle → Versatz 0)
      const nKurve = kurven ? kurven.tagesweg(h, wege, o, MAX_WEG_PUNKTE) : 0;
      if (nKurve > 0) morgen[i] = kurven.laengen(h, laengen).morgen;
      const n = nKurve > 0 ? nKurve : wegUebernehmen(i, h.weg ?? []);
      wegAnzahl[i] = n;
      platz[q] = n > 0 ? holdingAm(orte, wege[o], wege[o + 1]) : -1;
      platz[q + 2] = n > 0 ? holdingAm(orte, wege[o + 2 * n - 2], wege[o + 2 * n - 1]) : -1;
      platz[q + 1] = rangVon(liste, i, platz[q]);
      platz[q + 3] = rangVon(liste, i, platz[q + 2]);
    }
    wegLaengen[i] = wegLaenge(wege, o, wegAnzahl[i]);
  }

  /** Vorige Liste merken (vor dem Überschreiben): Länge, Anfang/Ende, gestern je Heer. */
  function altMerken(tag) {
    alt.anzahl = anteil >= 0 ? anzahl : 0;
    for (let j = 0; j < alt.anzahl; j++) {
      const o = j * MAX_WEG_PUNKTE * 2;
      const n = Math.max(1, wegAnzahl[j]);
      alt.ids[j] = ids[j]; alt.laenge[j] = wegLaengen[j]; alt.gestern[j] = gestern[j]; alt.punkte[j] = wegAnzahl[j];
      alt.rand[4 * j] = wege[o]; alt.rand[4 * j + 1] = wege[o + 1];
      alt.rand[4 * j + 2] = wege[o + 2 * n - 2]; alt.rand[4 * j + 3] = wege[o + 2 * n - 1];
    }
    return alt.tag;
  }

  /**
   * Tagesstrecke von gestern je Heer: Folgetag mit stetigem Weg → die alte Länge; gleicher Tag, gleicher Weg → wie
   * bisher; Umlenken → die alte Länge (läuft weiter); stand es vorher (ein Punkt) oder ist es neu → 0 (läuft an).
   */
  function gesternSetzen(tagAlt, tag) {
    for (let i = 0; i < anzahl; i++) {
      let j = -1;
      for (let k = 0; k < alt.anzahl && j < 0; k++) if (alt.ids[k] === ids[i]) j = k;
      const o = i * MAX_WEG_PUNKTE * 2;
      const n = Math.max(1, wegAnzahl[i]);
      if (j < 0 || alt.punkte[j] < 2) { gestern[i] = 0; continue; }
      const gleicherAnfang = alt.rand[4 * j] === wege[o] && alt.rand[4 * j + 1] === wege[o + 1];
      const gleich = gleicherAnfang && alt.rand[4 * j + 2] === wege[o + 2 * n - 2] && alt.rand[4 * j + 3] === wege[o + 2 * n - 1];
      gestern[i] = tag >= 0 && tag === tagAlt && gleich ? alt.gestern[j] : alt.laenge[j];
    }
  }

  /** Stellplatz-Versatz aller Heere für Maßstab s (Landprüfung hängt vom Maßstab ab) — nicht je Bild. */
  function versatzRechnen(s) {
    for (let i = 0; i < anzahl; i++) {
      const q = 4 * i;
      stellplatzBei(feld, orte, platz[q], platz[q + 1], s, va);
      stellplatzBei(feld, orte, platz[q + 2], platz[q + 3], s, ve);
      versatz[q] = va.x; versatz[q + 1] = va.z; versatz[q + 2] = ve.x; versatz[q + 3] = ve.z;
    }
  }

  /** Lage aller Figuren (und Ringe) für Tagesanteil a, Maßstab s und Bannerfaktor b schreiben. */
  function lagenSchreiben(a, s, b) {
    const f = s * FIGUR_ANTEIL;
    ringAnzahl = 0;
    for (let i = 0; i < anzahl; i++) {
      const n = wegAnzahl[i];
      const q = 4 * i;
      const u = n > 1 ? tagesAnteilGlatt(a, gestern[i], wegLaengen[i], morgen[i]) : a;
      punktAufWeg(wege, i * MAX_WEG_PUNKTE * 2, Math.max(1, n), wegLaengen[i], u, p);
      uebergaenge.wende(i, p.x + mische(versatz[q], versatz[q + 2], u) * s, p.z + mische(versatz[q + 1], versatz[q + 3], u) * s, a, p);
      const y = hoeheBei(feld, p.x, p.z);
      lagen[3 * i] = p.x; lagen[3 * i + 1] = y; lagen[3 * i + 2] = p.z;
      const g = n > 0 ? f : 0; // Heer ohne Weg: unsichtbar statt am Kartenursprung
      matrix.compose(lage.set(p.x, y, p.z), ohneDrehung, groesse.set(g, g, g));
      figuren.setMatrixAt(i, matrix);
      if (gewaehlt[i] && n > 0) ringe.setMatrixAt(ringAnzahl++, matrix);
      lage.y = y + MASSE.stangeOben * f;
      matrix.compose(lage, neigung, groesse.set(g * b, g * b * MASSE.bannerHoehe[stufe[i]], g * b));
      banner.setMatrixAt(i, matrix);
    }
    figuren.instanceMatrix.needsUpdate = true;
    banner.instanceMatrix.needsUpdate = true;
    ringe.instanceMatrix.needsUpdate = true;
    ringe.count = ringAnzahl;
    ringe.visible = ringAnzahl > 0;
  }

  return {
    gruppe,
    /**
     * Heere setzen — einmal am Tag und nach Befehlen (Liste aus heereAnsicht, Runde 3 Entscheidung 4).
     * @param {{ id: number, reich: number, staerke: number, region: number, weg: number[], pfad?: number[]|null,
     *   s0?: number, s1?: number, s2?: number }[]} liste
     * @param {number} [tag] Spieltag der Liste (zustand.tag); ohne Tag kein Übergang beim Umlenken (wie Runde 3)
     * @param {ReturnType<import('./heerkurven.js').erstelleHeerkurven>} [kurven] vorher mit derselben Liste gesetzt
     */
    setze(liste, tag = -1, kurven = null) {
      // WARUM nur, wenn schon gezeichnet: Vorher gibt es keine Lage, von der ein Übergang ausgehen könnte.
      uebergaenge.merke(anteil >= 0 ? anzahl : 0, ids, lagen, wege, wegAnzahl, wegLaengen);
      const tagAlt = altMerken(tag);
      anzahl = Math.min(liste.length, KAPAZITAET);
      ueberlauf = liste.length - anzahl;
      for (let i = 0; i < anzahl; i++) eintragSetzen(liste, i, kurven);
      gesternSetzen(tagAlt, tag);
      alt.tag = tag;
      uebergaenge.entscheide(anzahl, ids, wege, wegAnzahl, wegLaengen, tag);
      if (banner.instanceColor) banner.instanceColor.needsUpdate = true;
      figuren.count = banner.count = anzahl;
      figuren.visible = banner.visible = anzahl > 0;
      neu = true;
      versatzNeu = true;
    },
    /** @param {ArrayLike<number>} liste gewählte Heer-IDs (leer = keins) → je Heer ein Ring */
    waehle(liste) {
      auswahl = new Set(Array.from(liste));
      for (let i = 0; i < anzahl; i++) gewaehlt[i] = auswahl.has(ids[i]) ? 1 : 0;
      neu = true;
    },
    /**
     * Heer unter einem Strahl (Maus): nächste Figur, deren Säule der Strahl streift; verdeckt, wenn das Relief
     * deutlich davor liegt. Nutzt die zuletzt gezeichneten Lagen (= was der Spieler sieht).
     * @param {THREE.Ray} strahl @returns {number} Heer-ID oder −1
     */
    unter(strahl) {
      const o = strahl.origin;
      const d = strahl.direction;
      const f = massstab * FIGUR_ANTEIL;
      let beste = -1;
      let besteT = Infinity;
      let besterRadius = 0;
      for (let i = 0; i < anzahl; i++) {
        if (wegAnzahl[i] === 0) continue;
        strahlZuSaeule(o, d, lagen[3 * i], lagen[3 * i + 1], lagen[3 * i + 2], MASSE.hoehe * f, saeule);
        if (!(saeule.t > 0)) continue;
        const radius = Math.max(MASSE.radius * f, PICK_MIN_PX * bild.kmJePx * saeule.t);
        if (saeule.abstand <= radius && saeule.t < besteT) { beste = i; besteT = saeule.t; besterRadius = radius; }
      }
      if (beste < 0 || verdeckt(feld, o, d, besteT, besterRadius, boden)) return -1;
      return ids[beste];
    },
    /**
     * Heere, deren gezeichneter Fuß im Rechteck (CSS-Bildpunkte, Ursprung oben links) liegt — für die Rahmenauswahl.
     * Hinter der Kamera zählt nicht; verdeckte Heere zählen mit (man zieht den Rahmen über die Karte, nicht über Sicht).
     * @param {THREE.PerspectiveCamera} camera (Matrizen wie zuletzt gezeichnet)
     * @param {{ x0: number, y0: number, x1: number, y1: number }} r @returns {number[]} Heer-IDs
     */
    imRechteck(camera, r) {
      const x0 = Math.min(r.x0, r.x1); const x1 = Math.max(r.x0, r.x1);
      const y0 = Math.min(r.y0, r.y1); const y1 = Math.max(r.y0, r.y1);
      const e = sicht.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
      const treffer = [];
      for (let i = 0; i < anzahl; i++) {
        if (wegAnzahl[i] === 0) continue;
        const x = lagen[3 * i]; const y = lagen[3 * i + 1]; const z = lagen[3 * i + 2];
        const w = e[3] * x + e[7] * y + e[11] * z + e[15];
        if (!(w > 0)) continue;
        const px = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) * 0.5 * bild.breite;
        const py = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) * 0.5 * bild.hoehe;
        if (px >= x0 && px <= x1 && py >= y0 && py <= y1) treffer.push(ids[i]);
      }
      return treffer;
    },
    /**
     * Je Bild vor dem Zeichnen. @param {number} abstand km
     * @param {number} [tagesAnteil] 0..1 seit dem letzten Spieltag (main.js: lauf.rest)
     */
    vorBild(abstand, tagesAnteil = 0) {
      const s = massstabBei(abstand);
      const a = klemme(tagesAnteil, 0, 1);
      const neuerMassstab = Math.abs(s - massstab) > massstab * MASSSTAB_SCHWELLE;
      if (neuerMassstab) massstab = s;
      if (versatzNeu || neuerMassstab) { versatzRechnen(massstab); versatzNeu = false; }
      if (!neu && !neuerMassstab && a === anteil) return;
      neu = false;
      anteil = a;
      const fern = klemme(Math.log(abstand / BANNER_FERN.ab) / Math.log(BANNER_FERN.abstand / BANNER_FERN.ab), 0, 1);
      lagenSchreiben(a, massstab, mische(1, BANNER_FERN.faktor, fern));
    },
    /** Debug: gezeichneter Fuß eines Heers → ziel ({x, y, z}) oder null, wenn nicht gezeichnet. */
    lage(id, ziel) {
      for (let i = 0; i < anzahl; i++) {
        if (ids[i] !== id || wegAnzahl[i] === 0) continue;
        ziel.x = lagen[3 * i]; ziel.y = lagen[3 * i + 1]; ziel.z = lagen[3 * i + 2];
        return ziel;
      }
      return null;
    },
    info: () => ({
      heere: anzahl, ueberlauf, gewaehlt: [...auswahl], ringe: ringAnzahl, massstab: +massstab.toFixed(2),
      uebergaenge: uebergaenge.aktiv(anzahl),
    }),
    entsorge,
  };
}
