/**
 * holdings.js — eine kleine Burg je Region am Hauptort, mit Banner in der Farbe des Besitzers.
 *
 * ZWECK:   Burg aus Grundkörpern (Sockel, Mauer, Bergfried, vier Ecktürme, Dächer), zu EINER Geometrie
 *          verschmolzen und als InstancedMesh gezeichnet; das Banner ist ein zweites InstancedMesh, dessen
 *          Instanzfarbe den Besitzer zeigt. Zusammen 2 Draw-Calls für alle Holdings.
 * LIEST:   karte.regionen, karte.reiche[].farbe, Höhenfeld, holdingPunkt (sim/abfragen-heere.js); besitz[] (nur lesen)
 * LIEFERT: erstelleHoldings(karte, feld) → { gruppe, setzeBesitz(besitz), vorBild(abstand), unter(strahl, kmJePx)
 *          → Region | −1, orte, entsorge() } ·
 *          massstabBei(abstand) → Burgbreite in km (dieselbe Zoomregel gilt für die Heer-Figuren, heere.js) ·
 *          teil(geometrie, farbe, x, y, z) (Modellbaustein) · REIHENFOLGE_MODELLE
 * REGEL:   Größe folgt dem Zoom (ungefähr gleich viele Bildpunkte bei jedem Abstand); Matrizen werden nur neu
 *          geschrieben, wenn sich der Maßstab merklich ändert. Höhe nur über hoeheBei (eine Höhenregel).
 *          Zeichenreihenfolge 2: nach Route und Auswahl-Ring (1, ohne Tiefentest), damit Burgen sie überdecken.
 * WARUM holdingPunkt: EINE Regel (Sim, Runde 3 Entscheidung 5) für Burg, stationiertes Heer und Marschziel —
 *          mit eigener Regel lagen 88 von 100 Burgen bis 6,8 km daneben, die Heer-Figur sprang bei Ab- und Ankunft.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hoeheBei, strahlTreffer } from './hoehe.js';
import { strahlZuSaeule } from './heerweg.js';
import { holdingPunkt } from '../sim/abfragen-heere.js';
import { klemme, mische } from '../kern/mathe.js';

/** Burgbreite in km je km Kameraabstand → nah etwa 16, fern etwa 10 Bildpunkte breit. */
const BREITE_JE_ABSTAND = { nah: 0.013, fern: 0.0065 };
/** km Kameraabstand für „nah“ und „fern“ (dazwischen logarithmisch). WARUM fern kleiner: 100 Burgen sollen
 * ganz Europa nicht zustellen. */
const ABSTAND_NAH = 150;
const ABSTAND_FERN = 5000;
const BREITE_MIN = 1.2;
const BREITE_MAX = 70;
/** Erst ab dieser relativen Änderung werden die Matrizen neu geschrieben. */
const MASSSTAB_SCHWELLE = 0.01;
const FARBEN = { sockel: '#6e5c43', mauer: '#d8cdb4', turm: '#e8dfca', dach: '#7a3b2e', stange: '#3a2f24' };
/** Zeichenreihenfolge der Modelle auf der Karte (Burgen, Heere); Linien, Ring (1–1,1) und Marker (1,5) darunter. */
export const REIHENFOLGE_MODELLE = 2;
/**
 * Picking „Burg unter dem Strahl“: Säule um die Burg in Burgbreiten (Sockel ±0,55, Dach bis 1,17), mindestens
 * MIN_PX Bildpunkte Radius. WARUM 6 statt 9 px wie bei Heeren: fern wären 9 px schon 43 km → neben der Burg könnte
 * man nicht mehr lagern (Frühwarnung Runde 4). Bis 700 km liegt die Zone so etwa in der Hauptort-Zelle.
 */
const PICK = { radius: 0.55, hoehe: 1.2, minPx: 6 };
/** Ein Berg steht davor, wenn das Relief um mehr als so viele Pick-Radien vor der Säule liegt (wie heere.js). */
const VERDECKT_RADIEN = 3;

/**
 * Burgbreite in km für einen Kameraabstand — die EINE Zoomregel für alles, was neben der Burg steht.
 * @param {number} abstand Kameraabstand in km @returns {number} km
 */
export function massstabBei(abstand) {
  const t = klemme(Math.log(abstand / ABSTAND_NAH) / Math.log(ABSTAND_FERN / ABSTAND_NAH), 0, 1);
  return klemme(abstand * mische(BREITE_JE_ABSTAND.nah, BREITE_JE_ABSTAND.fern, t), BREITE_MIN, BREITE_MAX);
}

/**
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {import('./hoehe.js').Hoehenfeld} feld
 */
export function erstelleHoldings(karte, feld) {
  const anzahl = karte.regionen.length;
  const orte = karte.regionen.map((r) => {
    const p = holdingPunkt(karte, r.id);
    return { x: p.x, y: hoeheBei(feld, p.x, p.z), z: p.z };
  });
  const burgGeo = burgGeometrie();
  const bannerGeo = bannerGeometrie();
  const burgMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const bannerMaterial = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const burgen = new THREE.InstancedMesh(burgGeo, burgMaterial, anzahl);
  const banner = new THREE.InstancedMesh(bannerGeo, bannerMaterial, anzahl);
  const farbe = new THREE.Color();
  for (let i = 0; i < anzahl; i++) banner.setColorAt(i, farbe.set('#ffffff')); // Instanzfarbe vor dem ersten Bild anlegen
  for (const m of [burgen, banner]) {
    m.frustumCulled = false; // WARUM: Hüllkugel der Instanzen ändert sich mit dem Maßstab
    m.renderOrder = REIHENFOLGE_MODELLE;
  }
  const gruppe = new THREE.Group();
  gruppe.name = 'holdings';
  gruppe.add(burgen, banner);

  const matrix = new THREE.Matrix4();
  const lage = new THREE.Vector3();
  const drehung = new THREE.Quaternion();
  const groesse = new THREE.Vector3();
  let massstab = 0;
  function setzeMassstab(s) {
    massstab = s;
    groesse.set(s, s, s);
    for (let i = 0; i < anzahl; i++) {
      lage.set(orte[i].x, orte[i].y, orte[i].z);
      matrix.compose(lage, drehung, groesse);
      burgen.setMatrixAt(i, matrix);
      banner.setMatrixAt(i, matrix);
    }
    burgen.instanceMatrix.needsUpdate = true;
    banner.instanceMatrix.needsUpdate = true;
  }
  setzeMassstab(BREITE_MIN);
  // Vorlagen für unter() (kein neues Objekt je Aufruf)
  const saeule = { t: 0, abstand: 0 };
  const boden = { x: 0, y: 0, z: 0 };

  return {
    gruppe,
    orte,
    /** @param {number[]} besitz Reichs-ID je Region */
    setzeBesitz(besitz) {
      for (let i = 0; i < anzahl; i++) banner.setColorAt(i, farbe.set(karte.reiche[besitz[i]]?.farbe ?? '#ffffff'));
      if (banner.instanceColor) banner.instanceColor.needsUpdate = true;
    },
    /** @param {number} abstand Kameraabstand in km */
    vorBild(abstand) {
      const s = massstabBei(abstand);
      if (Math.abs(s - massstab) > massstab * MASSSTAB_SCHWELLE) setzeMassstab(s);
    },
    /**
     * Burg unter einem Strahl (Maus), analytisch gegen eine Säule je Holding im gezeichneten Maßstab.
     * Bei Überlappung gewinnt die Burg, deren Achse dem Strahl relativ zu ihrem Radius am nächsten liegt
     * (fern liegen die Zonen dicht, t unterscheidet sich dort kaum). Verdeckt, wenn das Relief deutlich davor liegt.
     * @param {THREE.Ray} strahl @param {number} kmJePx km je Bildpunkt je km Abstand (kartenansicht.js, je Bild)
     * @returns {number} Region oder −1
     */
    unter(strahl, kmJePx) {
      const o = strahl.origin;
      const d = strahl.direction;
      let beste = -1;
      let besteGuete = Infinity;
      let besteT = 0;
      let besterRadius = 0;
      for (let r = 0; r < anzahl; r++) {
        strahlZuSaeule(o, d, orte[r].x, orte[r].y, orte[r].z, PICK.hoehe * massstab, saeule);
        if (!(saeule.t > 0)) continue;
        const radius = Math.max(PICK.radius * massstab, PICK.minPx * kmJePx * saeule.t);
        const guete = saeule.abstand / radius;
        if (guete <= 1 && guete < besteGuete) { beste = r; besteGuete = guete; besteT = saeule.t; besterRadius = radius; }
      }
      if (beste < 0) return -1;
      if (strahlTreffer(feld, o, d, boden)) {
        const tBoden = (boden.x - o.x) * d.x + (boden.y - o.y) * d.y + (boden.z - o.z) * d.z;
        if (tBoden < besteT - VERDECKT_RADIEN * besterRadius) return -1;
      }
      return beste;
    },
    entsorge() { burgGeo.dispose(); bannerGeo.dispose(); burgMaterial.dispose(); bannerMaterial.dispose(); burgen.dispose(); banner.dispose(); },
  };
}

/**
 * Teil eines Modells (Burg, Heer-Figur): Geometrie verschieben und einfärben (Vertexfarben, damit alles EINE
 * Geometrie bleibt). @param {THREE.BufferGeometry} geometrie @param {string} farbe '#rrggbb'
 * @param {number} x @param {number} y @param {number} z @returns {THREE.BufferGeometry} geometrie
 */
export function teil(geometrie, farbe, x, y, z) {
  geometrie.translate(x, y, z);
  const c = new THREE.Color(farbe);
  const n = geometrie.attributes.position.count;
  const farben = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { farben[3 * i] = c.r; farben[3 * i + 1] = c.g; farben[3 * i + 2] = c.b; }
  geometrie.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return geometrie;
}

/** Burg, 1 Einheit breit, Fuß bei y = 0 (Sockel reicht etwas tiefer, damit sie am Hang nicht schwebt). */
function burgGeometrie() {
  const teile = [
    teil(new THREE.BoxGeometry(1.1, 0.35, 1.1), FARBEN.sockel, 0, -0.1, 0),
    teil(new THREE.BoxGeometry(0.86, 0.32, 0.86), FARBEN.mauer, 0, 0.23, 0),
    teil(new THREE.BoxGeometry(0.36, 0.78, 0.36), FARBEN.turm, -0.05, 0.46, -0.05),
    teil(new THREE.ConeGeometry(0.3, 0.32, 4).rotateY(Math.PI / 4), FARBEN.dach, -0.05, 1.01, -0.05),
    teil(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 4), FARBEN.stange, -0.05, 1.3, -0.05),
  ];
  for (const [ex, ez] of [[-0.43, -0.43], [0.43, -0.43], [-0.43, 0.43], [0.43, 0.43]]) {
    teile.push(teil(new THREE.CylinderGeometry(0.11, 0.12, 0.52, 8), FARBEN.turm, ex, 0.3, ez));
    teile.push(teil(new THREE.ConeGeometry(0.15, 0.2, 8), FARBEN.dach, ex, 0.66, ez));
  }
  const geo = mergeGeometries(teile);
  for (const t of teile) t.dispose();
  return geo;
}

/** Banner an der Stange des Bergfrieds (flaches Rechteck, nach Osten wehend). */
function bannerGeometrie() {
  return new THREE.PlaneGeometry(0.3, 0.18).translate(0.1, 1.42, -0.05);
}
