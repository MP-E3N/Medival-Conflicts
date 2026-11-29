/**
 * heere.js — Heer-Figuren auf der Karte: Spielstein mit Banner in Reichsfarbe, Gleiten auf der geglätteten Kurve,
 *            Stellplätze neben der Burg (auch für Belagerer), Lager auf freiem Feld, Übergang beim Umlenken, Ringe
 *            (Auswahl, Feind, belagerte und gewählte Burg — heerringe.js), „Heer unter dem Strahl“, „Heere im Rahmen“.
 *
 * ZWECK:   Bis zu KAPAZITAET Heere in 3 Draw-Calls (Figur, Banner, Ringe — je ein InstancedMesh).
 * LIEST:   karte.reiche[].farbe, Höhenfeld, Burg-Standorte (holdings.orte), Heer-Liste aus heereAnsicht (nur lesen,
 *          mit feind/belagert ab Runde 6), Kurven je Heer (heerkurven.js), Bildgröße (kartenansicht.js: bild)
 * LIEFERT: erstelleHeere(karte, feld, orte, bild) → { gruppe, setze(liste, tag?, kurven?), setzeBelagerungen(liste),
 *          waehle(ids), waehleBurg(id), unter(strahl), imRechteck(camera, rechteck), vorBild(abstand, tagesAnteil),
 *          lage(id, ziel), info(), entsorge() }
 * REGEL:   PROJEKT.md §9 „Grafik“, Runde 3 Entscheidungen 4 + 5, Runde 4 Entscheidung 7, Runde 5 Entscheidung 2,
 *          Runde 6 Entscheidung 1: Ein Belagerer (`belagert` = r) steht auf einem Belagerer-Stellplatz der Burg r,
 *          nicht auf seiner Rasterzelle (Belagerungszelle); beim Eintreffen gleitet er über heeruebergang.js dorthin.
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
  BELAGERER_RANG, fuesseImRechteck,
} from './heerweg.js';
import { erstelleUebergaenge, erstelleTempoGedaechtnis } from './heeruebergang.js';
import { erstelleHeerringe, ringKapazitaet } from './heerringe.js';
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
  const { gruppe, figuren, banner, ringe: ringMesh, entsorge } = heerTeile(KAPAZITAET, ringKapazitaet(KAPAZITAET, orte.length));
  const ringe = erstelleHeerringe(ringMesh);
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
  /** 1 = Kriegsgegner des Spielers (heereAnsicht `feind`, fehlt → 0) → Warnring */
  const feind = new Uint8Array(KAPAZITAET);
  /** Holding (Region) und Stellplatz-Rang am Weg-Anfang und -Ende; −1 = kein Stellplatz; Rang ≥ BELAGERER_RANG = Belagerer */
  const platz = new Int16Array(KAPAZITAET * 4);
  /** Stellplatz-Versatz in Burgbreiten am Weg-Anfang (x, z) und -Ende (x, z); neu nur nach setze/Maßstabwechsel */
  const versatz = new Float32Array(KAPAZITAET * 4);
  const lagen = new Float32Array(KAPAZITAET * 3); // zuletzt gezeichneter Fuß x, y, z (Picking, Ring, Rahmen)
  const uebergaenge = erstelleUebergaenge(KAPAZITAET, MAX_WEG_PUNKTE * 2);
  const tempo = erstelleTempoGedaechtnis(KAPAZITAET, MAX_WEG_PUNKTE * 2);
  let anzahl = 0;
  let ueberlauf = 0;
  /** @type {Set<number>} gewählte Heer-IDs */
  let auswahl = new Set();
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

  /**
   * Stellplatz-Rang in der Holding `region`: Zahl der dort stationierten Heere mit kleinerer ID (auch für Weg-Enden);
   * für Belagerer (feld 'belagert') die Zahl der Belagerer derselben Burg mit kleinerer ID + BELAGERER_RANG.
   */
  function rangVon(liste, i, region, feld = 'region') {
    let rang = feld === 'belagert' ? BELAGERER_RANG : 0;
    for (let k = 0; k < anzahl; k++) if (k !== i && liste[k][feld] === region && liste[k].id < liste[i].id) rang++;
    return rang;
  }

  /** Ein Heer der Liste in Index i übernehmen (Weg, Stellplätze, Farbe, Längen). */
  function eintragSetzen(liste, i, kurven) {
    const h = liste[i];
    const q = 4 * i;
    const o = i * MAX_WEG_PUNKTE * 2;
    ids[i] = h.id;
    gewaehlt[i] = auswahl.has(h.id) ? 1 : 0;
    feind[i] = h.feind ? 1 : 0;
    stufe[i] = staerkeStufe(h.staerke);
    banner.setColorAt(i, reichFarben[h.reich] ?? weiss);
    morgen[i] = -1;
    const belagert = h.belagert ?? -1;
    if (belagert >= 0 && orte[belagert]) {
      // Belagerer: fester Platz neben der Burg statt auf der Belagerungszelle (Runde 6, Entscheidung 1)
      wegAnzahl[i] = wegUebernehmen(i, [orte[belagert].x, orte[belagert].z]);
      platz[q] = platz[q + 2] = belagert;
      platz[q + 1] = platz[q + 3] = rangVon(liste, i, belagert, 'belagert');
    } else if (h.region >= 0 && orte[h.region]) {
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
    ringe.beginne();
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
      if (n > 0) ringe.heer(p.x, y, p.z, f, gewaehlt[i] === 1, feind[i] === 1);
      lage.y = y + MASSE.stangeOben * f;
      matrix.compose(lage, neigung, groesse.set(g * b, g * b * MASSE.bannerHoehe[stufe[i]], g * b));
      banner.setMatrixAt(i, matrix);
    }
    ringe.burgen(orte, s);
    ringe.fertig();
    figuren.instanceMatrix.needsUpdate = true;
    banner.instanceMatrix.needsUpdate = true;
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
      const gezeichnet = anteil >= 0 ? anzahl : 0;
      uebergaenge.merke(gezeichnet, ids, lagen, wege, wegAnzahl, wegLaengen);
      const tagAlt = tempo.merke(gezeichnet, ids, wege, wegAnzahl, wegLaengen, gestern);
      anzahl = Math.min(liste.length, KAPAZITAET);
      ueberlauf = liste.length - anzahl;
      for (let i = 0; i < anzahl; i++) eintragSetzen(liste, i, kurven);
      tempo.gestern(anzahl, ids, wege, wegAnzahl, gestern, tagAlt, tag);
      uebergaenge.entscheide(anzahl, ids, wege, wegAnzahl, wegLaengen, tag);
      if (banner.instanceColor) banner.instanceColor.needsUpdate = true;
      figuren.count = banner.count = anzahl;
      figuren.visible = banner.visible = anzahl > 0;
      neu = true;
      versatzNeu = true;
    },
    /** @param {ArrayLike<number> | null} liste Reich des Belagerers je Region (−1 = keine) → Ring um die Burg */
    setzeBelagerungen(liste) { if (ringe.setzeBelagerungen(liste)) neu = true; },
    /** @param {number} id gewählte Region (−1 = keine) → weißer Burgring; gleiche ID schreibt nichts neu (Runde 7) */
    waehleBurg(id) { if (ringe.waehleBurg(id)) neu = true; },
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
      const e = sicht.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
      return fuesseImRechteck(e, bild, r, lagen, wegAnzahl, ids, anzahl);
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
      heere: anzahl, ueberlauf, gewaehlt: [...auswahl], ringe: ringe.anzahl(), belagert: ringe.belagert(), burgRing: ringe.burg(),
      feinde: feind.subarray(0, anzahl).reduce((a, b) => a + b, 0), massstab: +massstab.toFixed(2),
      uebergaenge: uebergaenge.aktiv(anzahl),
    }),
    entsorge,
  };
}
