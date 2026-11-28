/**
 * heere.js — Heer-Figuren auf der Karte: Spielstein mit Banner in Reichsfarbe, Gleiten über den Tag,
 *            Stellplätze neben der Burg, Lager auf freiem Feld, Übergang beim Umlenken, Auswahl-Ring,
 *            „Heer unter dem Strahl“.
 *
 * ZWECK:   Bis zu KAPAZITAET Heere in 2 Draw-Calls (Figur, Banner als InstancedMesh) + 1 für den Ring.
 * LIEST:   karte.reiche[].farbe, Höhenfeld, Burg-Standorte (holdings.orte), Heer-Liste aus heereAnsicht (nur lesen),
 *          Bildgröße (kartenansicht.js: bild.kmJePx, je Bild gemessen)
 * LIEFERT: erstelleHeere(karte, feld, orte, bild) → { gruppe, setze(liste, tag?), waehle(id), unter(strahl),
 *          vorBild(abstand, tagesAnteil), lage(id, ziel), info(), entsorge() }
 * REGEL:   PROJEKT.md §9 „Grafik“, Runde 3 Entscheidungen 4 + 5, Runde 4 Entscheidung 7. Heere täglich setzen (und
 *          nach Befehlen), nie je Bild. Je Bild nur Matrizen schreiben (keine neuen Objekte), und nur, wenn sich
 *          Tagesanteil, Maßstab oder Liste geändert haben. Höhe nur über hoeheBei. Größe = Burgmaßstab (massstabBei).
 *          Stationiert = `region ≥ 0`; ein Lager (`region −1`, `weg` = ein Punkt) steht genau auf seiner Zellmitte.
 *          Das Feld `ziel`/`zielZelle` der Liste wird hier nicht gelesen.
 * WARUM Stellplatz am Weg-Ende: Ein stationiertes Heer steht neben der Burg, die Sim führt den Weg aber zum
 *          Holding-Punkt selbst. Beginnt oder endet ein Weg dort, gleitet die Figur zwischen Stellplatz und Weg
 *          (Versatz × Tagesanteil) — sonst spränge sie bei Abmarsch und Ankunft um eine Burgbreite.
 * WARUM Übergang: Ein neuer Marschbefehl mitten am Tag ersetzt den Tagesweg; die Figur sprang bis 31,5 km (219 px
 *          bei 150 km Abstand, Frühwarnung Runde 4). Jetzt läuft der Versatz alt → neu bis Tagesende aus
 *          (heeruebergang.js); am Tageswechsel bleibt die Naht 0.
 * DEBUG:   spiel.ansicht.info().heere / .uebergaenge, spiel.ansicht.heerLage(id)
 */
import * as THREE from 'three';
import { hoeheBei, strahlTreffer } from './hoehe.js';
import { massstabBei } from './holdings.js';
import { heerTeile, MASSE } from './heerfigur.js';
import { staerkeStufe, wegLaenge, punktAufWeg, strahlZuSaeule, holdingAm, stellplatzBei } from './heerweg.js';
import { erstelleUebergaenge } from './heeruebergang.js';
import { klemme, mische } from '../kern/mathe.js';

/** Höchstens so viele Heere werden gezeichnet (Rest: info().ueberlauf). */
const KAPAZITAET = 256;
/** Höchstens so viele Punkte je Tagesweg (25 km/Tag ≈ 3–5 Zellmitten). Längere: erste + letzter Punkt bleiben. */
const MAX_WEG_PUNKTE = 32;
/** Figurgröße in Burgbreiten. WARUM größer als die Burg: Bei 1,0 war das Banner nah nur ~4 px breit (Bild R3). */
const FIGUR_ANTEIL = 1.6;
/**
 * Banner fern größer: Faktor 1 bis BANNER_FERN.abstand, dann logarithmisch bis BANNER_FERN.faktor (ganz Europa).
 * WARUM: In der Gesamtansicht war das Tuch nur ~4 px groß — die Reichsfarbe (wem gehört das Heer?) ging unter.
 */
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
 * @param {{ kmJePx: number }} bild Bildmaße, je Bild von kartenansicht.js geschrieben
 */
export function erstelleHeere(karte, feld, orte, bild) {
  const { gruppe, figuren, banner, ring, entsorge } = heerTeile(KAPAZITAET);
  const reichFarben = karte.reiche.map((r) => new THREE.Color(r.farbe));
  const weiss = new THREE.Color('#ffffff');
  for (let i = 0; i < KAPAZITAET; i++) banner.setColorAt(i, weiss); // Instanzfarbe vor dem ersten Bild anlegen

  // ── Je Heer (Index i), einmal angelegt ─────
  const ids = new Int32Array(KAPAZITAET);
  const stufe = new Uint8Array(KAPAZITAET);
  const wege = new Float32Array(KAPAZITAET * MAX_WEG_PUNKTE * 2); // Tagesweg x, z je Punkt
  const wegAnzahl = new Uint8Array(KAPAZITAET);
  const wegLaengen = new Float32Array(KAPAZITAET);
  /** Holding (Region) und Stellplatz-Rang am Weg-Anfang und -Ende; −1 = kein Stellplatz */
  const platz = new Int16Array(KAPAZITAET * 4);
  /** Stellplatz-Versatz in Burgbreiten am Weg-Anfang (x, z) und -Ende (x, z); neu nur nach setze/Maßstabwechsel */
  const versatz = new Float32Array(KAPAZITAET * 4);
  const lagen = new Float32Array(KAPAZITAET * 3); // zuletzt gezeichneter Fuß x, y, z (Picking, Ring)
  const uebergaenge = erstelleUebergaenge(KAPAZITAET, MAX_WEG_PUNKTE * 2);
  let anzahl = 0;
  let ueberlauf = 0;
  let gewaehlt = -1;      // Heer-ID
  let gewaehltIndex = -1;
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
  const p = { x: 0, z: 0 };
  const va = { x: 0, z: 0 };
  const ve = { x: 0, z: 0 };
  const saeule = { t: 0, abstand: 0 };
  const boden = { x: 0, y: 0, z: 0 };

  /** Tagesweg in den eigenen Puffer übernehmen (höchstens MAX_WEG_PUNKTE). @returns {number} Punkte */
  function wegUebernehmen(i, weg) {
    const n = Math.min(weg.length >> 1, MAX_WEG_PUNKTE);
    const o = i * MAX_WEG_PUNKTE * 2;
    for (let k = 0; k < 2 * n; k++) wege[o + k] = weg[k];
    if (n > 0 && n < weg.length >> 1) { wege[o + 2 * n - 2] = weg[weg.length - 2]; wege[o + 2 * n - 1] = weg[weg.length - 1]; }
    return n;
  }

  /**
   * Stellplatz-Rang in der Holding `region`: Zahl der dort stationierten Heere mit kleinerer ID.
   * WARUM auch für Weg-Enden: Ein ankommendes Heer gleitet so auf den Platz, den es morgen als stationiertes hat
   * (Messung R3: mit festem Platz 0 sprang es bei belegter Holding um eine Burgbreite).
   */
  function rangVon(liste, i, region) {
    let rang = 0;
    for (let k = 0; k < anzahl; k++) if (k !== i && liste[k].region === region && liste[k].id < liste[i].id) rang++;
    return rang;
  }

  /** Ein Heer der Liste in Index i übernehmen (Weg, Stellplätze, Farbe). */
  function eintragSetzen(liste, i) {
    const h = liste[i];
    const q = 4 * i;
    const o = i * MAX_WEG_PUNKTE * 2;
    ids[i] = h.id;
    if (h.id === gewaehlt) gewaehltIndex = i;
    stufe[i] = staerkeStufe(h.staerke);
    banner.setColorAt(i, reichFarben[h.reich] ?? weiss);
    if (h.region >= 0 && orte[h.region]) {
      // Stationiert: weg = ein Punkt = holdingPunkt der Sim (dort steht auch die Burg, holdings.js)
      wegAnzahl[i] = wegUebernehmen(i, h.weg?.length >= 2 ? h.weg : [orte[h.region].x, orte[h.region].z]);
      platz[q] = platz[q + 2] = h.region;
      platz[q + 1] = platz[q + 3] = rangVon(liste, i, h.region);
    } else {
      // Unterwegs oder im Lager (ein Punkt, nie auf einer Hauptort-Zelle → holdingAm −1 → Versatz 0)
      const n = wegUebernehmen(i, h.weg ?? []);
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

  /** Lage aller Figuren für Tagesanteil a, Maßstab s und Bannerfaktor b schreiben. */
  function lagenSchreiben(a, s, b) {
    const f = s * FIGUR_ANTEIL;
    for (let i = 0; i < anzahl; i++) {
      const n = wegAnzahl[i];
      const q = 4 * i;
      punktAufWeg(wege, i * MAX_WEG_PUNKTE * 2, Math.max(1, n), wegLaengen[i], a, p);
      uebergaenge.wende(i, p.x + mische(versatz[q], versatz[q + 2], a) * s, p.z + mische(versatz[q + 1], versatz[q + 3], a) * s, a, p);
      const x = p.x;
      const z = p.z;
      const y = hoeheBei(feld, x, z);
      lagen[3 * i] = x; lagen[3 * i + 1] = y; lagen[3 * i + 2] = z;
      const g = n > 0 ? f : 0; // Heer ohne Weg: unsichtbar statt am Kartenursprung
      matrix.compose(lage.set(x, y, z), ohneDrehung, groesse.set(g, g, g));
      figuren.setMatrixAt(i, matrix);
      lage.y = y + MASSE.stangeOben * f;
      matrix.compose(lage, neigung, groesse.set(g * b, g * b * MASSE.bannerHoehe[stufe[i]], g * b));
      banner.setMatrixAt(i, matrix);
    }
    figuren.instanceMatrix.needsUpdate = true;
    banner.instanceMatrix.needsUpdate = true;
  }

  return {
    gruppe,
    /**
     * Heere setzen — einmal am Tag und nach Befehlen (Liste aus heereAnsicht, Runde 3 Entscheidung 4).
     * @param {{ id: number, reich: number, staerke: number, region: number, weg: number[] }[]} liste
     * @param {number} [tag] Spieltag der Liste (zustand.tag); ohne Tag kein Übergang beim Umlenken (wie Runde 3)
     */
    setze(liste, tag = -1) {
      // WARUM nur, wenn schon gezeichnet: Vorher gibt es keine Lage, von der ein Übergang ausgehen könnte.
      uebergaenge.merke(anteil >= 0 ? anzahl : 0, ids, lagen, wege, wegAnzahl, wegLaengen);
      anzahl = Math.min(liste.length, KAPAZITAET);
      ueberlauf = liste.length - anzahl;
      gewaehltIndex = -1;
      for (let i = 0; i < anzahl; i++) eintragSetzen(liste, i);
      uebergaenge.entscheide(anzahl, ids, wege, wegAnzahl, wegLaengen, tag);
      if (banner.instanceColor) banner.instanceColor.needsUpdate = true;
      figuren.count = banner.count = anzahl;
      figuren.visible = banner.visible = anzahl > 0;
      neu = true;
      versatzNeu = true;
    },
    /** @param {number} id gewähltes Heer, −1 = keins */
    waehle(id) {
      gewaehlt = id;
      gewaehltIndex = -1;
      for (let i = 0; i < anzahl; i++) if (ids[i] === id) gewaehltIndex = i;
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
      if (beste < 0) return -1;
      if (strahlTreffer(feld, o, d, boden)) {
        const tBoden = (boden.x - o.x) * d.x + (boden.y - o.y) * d.y + (boden.z - o.z) * d.z;
        if (tBoden < besteT - 3 * besterRadius) return -1; // ein Berg steht davor
      }
      return ids[beste];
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
      ring.visible = gewaehltIndex >= 0 && wegAnzahl[gewaehltIndex] > 0;
      if (ring.visible) {
        const k = 3 * gewaehltIndex;
        ring.position.set(lagen[k], lagen[k + 1], lagen[k + 2]);
        ring.scale.setScalar(massstab * FIGUR_ANTEIL);
      }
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
    info: () => ({ heere: anzahl, ueberlauf, gewaehlt, massstab: +massstab.toFixed(2), uebergaenge: uebergaenge.aktiv(anzahl) }),
    entsorge,
  };
}
