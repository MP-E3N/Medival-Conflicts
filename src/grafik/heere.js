/**
 * heere.js — Heer-Figuren auf der Karte: Spielstein mit Banner in Reichsfarbe, Gleiten über den Tag,
 *            Stellplätze neben der Burg, Auswahl-Ring, „Heer unter dem Strahl“.
 *
 * ZWECK:   Bis zu KAPAZITAET Heere in 2 Draw-Calls (Figur, Banner als InstancedMesh) + 1 für den Ring.
 * LIEST:   karte.reiche[].farbe, Höhenfeld, Burg-Standorte (holdings.orte), Heer-Liste aus heereAnsicht (nur lesen)
 * LIEFERT: erstelleHeere(karte, feld, orte) → { gruppe, setze(liste), waehle(id), unter(strahl),
 *          vorBild(camera, abstand, tagesAnteil), lage(id, ziel), info(), entsorge() }
 * REGEL:   PROJEKT.md §9 „Grafik“, Runde 3 Entscheidungen 4 + 5. Heere täglich setzen (und nach Befehlen), nie je
 *          Bild. Je Bild nur Matrizen schreiben (keine neuen Objekte), und nur, wenn sich Tagesanteil, Maßstab oder
 *          Liste geändert haben. Höhe nur über hoeheBei. Größe = Burgmaßstab (massstabBei, holdings.js).
 * WARUM Stellplatz am Weg-Ende: Ein stationiertes Heer steht neben der Burg, die Sim führt den Weg aber zum
 *          Holding-Punkt selbst. Beginnt oder endet ein Weg dort, gleitet die Figur zwischen Stellplatz und Weg
 *          (Versatz × Tagesanteil) — sonst spränge sie bei Abmarsch und Ankunft um eine Burgbreite.
 * DEBUG:   spiel.ansicht.info().heere, spiel.ansicht.heerLage(id)
 */
import * as THREE from 'three';
import { hoeheBei, landAnteil, strahlTreffer, KUESTEN_SCHWELLE } from './hoehe.js';
import { massstabBei, REIHENFOLGE_MODELLE } from './holdings.js';
import { figurGeometrie, bannerGeometrie, ringGeometrie, MASSE } from './heerfigur.js';
import { staerkeStufe, stellplatz, wegLaenge, punktAufWeg, strahlZuSaeule, STELLPLAETZE } from './heerweg.js';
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
/** km: so nah am Holding-Punkt gilt ein Weg-Ende als „in der Holding“. */
const HOLDING_TOLERANZ = 0.5;
/** Erst ab dieser relativen Maßstabsänderung neu schreiben (wie holdings.js → Stellplätze passen zur Burg). */
const MASSSTAB_SCHWELLE = 0.01;
/** Picking: Figur mindestens so viele Bildpunkte breit treffbar (Radius). */
const PICK_MIN_PX = 9;
/** Zeichenreihenfolge des Rings: nach dem Relief, vor Burgen und Figuren (ohne Tiefentest → nie im Hang). */
const RING_REIHENFOLGE = 1;
const RING_FARBE = '#ffffff';

/**
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {import('./hoehe.js').Hoehenfeld} feld
 * @param {{ x: number, z: number }[]} orte Burg-Standort je Region (holdings.orte; später holdingPunkt der Sim)
 */
export function erstelleHeere(karte, feld, orte) {
  const { gruppe, figuren, banner, ring, entsorge } = zeichenteile();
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
  const lagen = new Float32Array(KAPAZITAET * 3); // zuletzt gezeichneter Fuß x, y, z (Picking, Ring)
  let anzahl = 0;
  let ueberlauf = 0;
  let gewaehlt = -1;      // Heer-ID
  let gewaehltIndex = -1;
  let neu = true;
  let massstab = 0;       // Burgbreite in km, wie holdings.js gezeichnet
  let anteil = -1;
  let kmJePx = 0;         // km je Bildpunkt je km Abstand (für den Picking-Mindestradius)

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

  /** Region, deren Holding-Punkt höchstens HOLDING_TOLERANZ entfernt ist, sonst −1 (täglich, ≤ 100 Vergleiche). */
  function holdingAm(x, z) {
    for (let r = 0; r < orte.length; r++) {
      const dx = orte[r].x - x;
      const dz = orte[r].z - z;
      if (dx * dx + dz * dz <= HOLDING_TOLERANZ * HOLDING_TOLERANZ) return r;
    }
    return -1;
  }

  /** Stellplatz `rang` der Holding `region` bei Maßstab s (Burgbreiten) → ziel; bevorzugt Plätze an Land. */
  function stellplatzBei(region, rang, s, ziel) {
    if (region < 0) { ziel.x = 0; ziel.z = 0; return ziel; }
    const o = orte[region];
    let anLand = 0;
    for (let k = 0; k < STELLPLAETZE.length; k++) {
      stellplatz(k, ziel);
      if (landAnteil(feld, o.x + ziel.x * s, o.z + ziel.z * s) >= KUESTEN_SCHWELLE && anLand++ === rang) return ziel;
    }
    // WARUM Rückfall: An Küsten und kleinen Inseln liegen nicht genug Plätze an Land → Reihenfolge wie gewohnt.
    return stellplatz(rang, ziel);
  }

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

  /** Lage aller Figuren für Tagesanteil a, Maßstab s und Bannerfaktor b schreiben. */
  function lagenSchreiben(a, s, b) {
    const f = s * FIGUR_ANTEIL;
    for (let i = 0; i < anzahl; i++) {
      const n = wegAnzahl[i];
      const q = 4 * i;
      punktAufWeg(wege, i * MAX_WEG_PUNKTE * 2, Math.max(1, n), wegLaengen[i], a, p);
      stellplatzBei(platz[q], platz[q + 1], s, va);
      stellplatzBei(platz[q + 2], platz[q + 3], s, ve);
      const x = p.x + mische(va.x, ve.x, a) * s;
      const z = p.z + mische(va.z, ve.z, a) * s;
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
     * @param {{ id: number, reich: number, staerke: number, region: number, ziel: number, weg: number[] }[]} liste
     */
    setze(liste) {
      anzahl = Math.min(liste.length, KAPAZITAET);
      ueberlauf = liste.length - anzahl;
      gewaehltIndex = -1;
      for (let i = 0; i < anzahl; i++) {
        const h = liste[i];
        const q = 4 * i;
        const o = i * MAX_WEG_PUNKTE * 2;
        ids[i] = h.id;
        if (h.id === gewaehlt) gewaehltIndex = i;
        stufe[i] = staerkeStufe(h.staerke);
        banner.setColorAt(i, reichFarben[h.reich] ?? weiss);
        if (h.region >= 0 && orte[h.region]) {
          // Stationiert: an der Burg (Burg-Standort statt Sim-Punkt, damit Burg und Figur nie auseinanderliegen)
          wege[o] = orte[h.region].x; wege[o + 1] = orte[h.region].z; wegAnzahl[i] = 1;
          platz[q] = platz[q + 2] = h.region;
          platz[q + 1] = platz[q + 3] = rangVon(liste, i, h.region);
        } else {
          const n = wegUebernehmen(i, h.weg ?? []);
          wegAnzahl[i] = n;
          platz[q] = n > 0 ? holdingAm(wege[o], wege[o + 1]) : -1;
          platz[q + 2] = n > 0 ? holdingAm(wege[o + 2 * n - 2], wege[o + 2 * n - 1]) : -1;
          platz[q + 1] = rangVon(liste, i, platz[q]);
          platz[q + 3] = rangVon(liste, i, platz[q + 2]);
        }
        wegLaengen[i] = wegLaenge(wege, o, wegAnzahl[i]);
      }
      if (banner.instanceColor) banner.instanceColor.needsUpdate = true;
      figuren.count = banner.count = anzahl;
      figuren.visible = banner.visible = anzahl > 0;
      neu = true;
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
        const radius = Math.max(MASSE.radius * f, PICK_MIN_PX * kmJePx * saeule.t);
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
     * Je Bild vor dem Zeichnen. @param {THREE.PerspectiveCamera} camera @param {number} abstand km
     * @param {number} [tagesAnteil] 0..1 seit dem letzten Spieltag (main.js: lauf.rest)
     */
    vorBild(camera, abstand, tagesAnteil = 0) {
      kmJePx = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, window.innerHeight);
      const s = massstabBei(abstand);
      const a = klemme(tagesAnteil, 0, 1);
      const neuerMassstab = Math.abs(s - massstab) > massstab * MASSSTAB_SCHWELLE;
      if (neuerMassstab) massstab = s;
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
    info: () => ({ heere: anzahl, ueberlauf, gewaehlt, massstab: +massstab.toFixed(2) }),
    entsorge,
  };
}

/** Meshes der Heere: Figuren und Banner (je KAPAZITAET Instanzen) und der Auswahl-Ring, in einer Gruppe. */
function zeichenteile() {
  const figurGeo = figurGeometrie();
  const bannerGeo = bannerGeometrie();
  const ringGeo = ringGeometrie();
  const figurMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  // WARUM unbeleuchtet: Die Vorderseite zeigt nach Süden, die Sonne steht im Nordwesten → beleuchtet wäre das
  // Banner immer im Schatten und die Reichsfarbe falsch.
  const bannerMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const ringMaterial = new THREE.MeshBasicMaterial({ color: RING_FARBE, depthTest: false, depthWrite: false });
  const figuren = new THREE.InstancedMesh(figurGeo, figurMaterial, KAPAZITAET);
  const banner = new THREE.InstancedMesh(bannerGeo, bannerMaterial, KAPAZITAET);
  const ring = new THREE.Mesh(ringGeo, ringMaterial);
  for (const m of [figuren, banner]) {
    m.frustumCulled = false; // WARUM: Hüllkugel der Instanzen ändert sich mit Lage und Maßstab
    m.renderOrder = REIHENFOLGE_MODELLE;
    m.count = 0;
    m.visible = false;
  }
  ring.renderOrder = RING_REIHENFOLGE;
  ring.visible = false;
  const gruppe = new THREE.Group();
  gruppe.name = 'heere';
  gruppe.add(figuren, banner, ring);
  return {
    gruppe, figuren, banner, ring,
    entsorge() {
      figurGeo.dispose(); bannerGeo.dispose(); ringGeo.dispose();
      figurMaterial.dispose(); bannerMaterial.dispose(); ringMaterial.dispose();
      figuren.dispose(); banner.dispose();
    },
  };
}
