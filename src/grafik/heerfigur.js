/**
 * heerfigur.js — Form der Heer-Figur: Spielstein mit Fahnenstange, senkrechtes Banner mit dunklem Rahmen, Ring.
 *
 * ZWECK:   Geometrien aus Grundkörpern und die Meshes dazu, einmal gebaut. heere.js setzt die Instanzen.
 * LIEFERT: figurGeometrie(), bannerGeometrie(), ringGeometrie(), heerTeile(kapazitaet, ringKapazitaet?) → { gruppe,
 *          figuren, banner, ringe, entsorge() } (3 InstancedMesh = 3 Draw-Calls), MASSE (Maße in Figur-Einheiten)
 * REGEL:   1 Figur-Einheit = 1 Burgbreite (holdings.js) × FIGUR_ANTEIL. Fuß bei y = 0, Sockel reicht etwas tiefer
 *          (am Hang schwebt nichts). Das Banner hängt mit der Oberkante bei y = 0 und ist 1 Einheit hoch: heere.js
 *          setzt es auf die Stange und streckt es je Stärke-Stufe nur in y.
 * WARUM senkrechtes Banner: Die Burg trägt einen waagerechten Wimpel — so verwechselt man Heer und Burg nicht.
 * WARUM Rahmen: Ein Banner in Reichsfarbe verschwände sonst auf dem eigenen, gleich gefärbten Land.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { teil, REIHENFOLGE_MODELLE } from './holdings.js';

/** Zeichenreihenfolge des Rings: nach Relief und Linien, vor Burgen und Figuren (ohne Tiefentest → nie im Hang). */
const RING_REIHENFOLGE = 1.2;
/** Ringrand vor dem Einfärben (× Instanzfarbe, heerringe.js) → dunkel getönt; das Band bleibt in der Instanzfarbe. */
const RING_RAND_FARBE = '#2a2a2a';

/** Maße in Figur-Einheiten. */
export const MASSE = {
  stangeX: 0.24,        // Fahnenstange rechts neben dem Fahnenträger
  stangeOben: 1.5,      // Höhe des Querholzes = Oberkante des Banners
  bannerBreite: 0.56,
  bannerHoehe: [0.46, 0.64, 0.82], // je Stärke-Stufe (heerweg.js staerkeStufe)
  hoehe: 1.72,          // ganze Figur mit Spitze (für das Picking)
  radius: 0.5,          // Picking-Radius um die Achse (deckt Sockel und Banner)
  ringInnen: 0.5,
  ringAussen: 0.64,
  ringRand: 0.035,      // dunkler Rand innen und außen um das Band
};
/** WARUM Körper hell (Burgstein-Töne): dunkel las sich die Figur fern als schwarzer Punkt, das Banner ging unter. */
const FARBEN = { sockel: '#6e5c43', koerper: '#a08a6c', kopf: '#ece2cc', stange: '#3a2f24', spitze: '#d8d0bf' };
/** Rahmenfarbe vor dem Einfärben: wird mit der Reichsfarbe multipliziert → immer dunkel, leicht getönt. */
const RAHMEN_FARBE = '#4a4a4a';
const RAHMEN = 0.028;   // Rahmenbreite seitlich und oben (Figur-Einheiten)
const KERBE = { rahmen: 0.22, tuch: 0.27 }; // Tiefe des V-Ausschnitts unten (Anteil der Höhe)

/** Fahnenträger auf Sockel, Stange, Querholz, Spitze — EINE Geometrie mit Vertexfarben. */
export function figurGeometrie() {
  const { stangeX: sx, stangeOben: oben } = MASSE;
  const stange = oben + 0.08;
  const teile = [
    teil(new THREE.CylinderGeometry(0.3, 0.36, 0.14, 16), FARBEN.sockel, 0, 0, 0),
    teil(new THREE.ConeGeometry(0.2, 0.62, 12), FARBEN.koerper, 0, 0.38, 0),
    teil(new THREE.SphereGeometry(0.1, 12, 8), FARBEN.kopf, 0, 0.76, 0),
    teil(new THREE.CylinderGeometry(0.022, 0.022, stange, 6), FARBEN.stange, sx, stange / 2, 0),
    teil(new THREE.BoxGeometry(MASSE.bannerBreite + 2 * RAHMEN + 0.04, 0.035, 0.035), FARBEN.stange, sx, oben, 0),
    teil(new THREE.ConeGeometry(0.04, 0.12, 6), FARBEN.spitze, sx, stange + 0.06, 0),
  ];
  const geo = mergeGeometries(teile);
  for (const t of teile) t.dispose();
  return geo;
}

/**
 * Banner: dunkler Rahmen und weißes Tuch (die Instanzfarbe färbt beides), Oberkante bei y = 0, 1 Einheit hoch,
 * unten mit V-Ausschnitt. Das Tuch liegt knapp vor dem Rahmen (Richtung Kamera = +z).
 */
export function bannerGeometrie() {
  const b = MASSE.bannerBreite;
  const rahmen = new THREE.ShapeGeometry(wimpel(b + 2 * RAHMEN, 1, KERBE.rahmen));
  const tuch = new THREE.ShapeGeometry(wimpel(b, 1 - 2 * RAHMEN - 0.05, KERBE.tuch));
  const teile = [teil(rahmen, RAHMEN_FARBE, MASSE.stangeX, 0, 0), teil(tuch, '#ffffff', MASSE.stangeX, -RAHMEN, 0.004)];
  const geo = mergeGeometries(teile);
  for (const t of teile) t.dispose();
  return geo;
}

/**
 * Flacher Ring um den Fuß (liegt in der x-z-Ebene): dunkler Rand, darüber das helle Band (Vertexfarben).
 * WARUM Rand: Ein Ring in Warnfarbe auf gleich hellem Land braucht Kontrast, wie das Banner (Runde 3).
 * WARUM Reihenfolge Rand → Band: Ohne Tiefentest zeichnet die GPU in Dreiecksreihenfolge, das Band liegt oben.
 */
export function ringGeometrie() {
  const { ringInnen: i, ringAussen: a, ringRand: r } = MASSE;
  const teile = [
    teil(new THREE.RingGeometry(i - r, a + r, 48).rotateX(-Math.PI / 2), RING_RAND_FARBE, 0, 0, 0),
    teil(new THREE.RingGeometry(i, a, 48).rotateX(-Math.PI / 2), '#ffffff', 0, 0, 0),
  ];
  const geo = mergeGeometries(teile);
  for (const t of teile) t.dispose();
  return geo;
}

/**
 * Meshes der Heere: Figuren, Banner und Auswahl-Ringe (je `kapazitaet` Instanzen), in einer Gruppe.
 * WARUM Ringe als InstancedMesh: Mit der Rahmenauswahl (Runde 5) sind mehrere Heere gewählt — weiter 1 Draw-Call;
 * seit Runde 6 auch Feind- und Belagerungsringe (heerringe.js, Instanzfarbe).
 * @param {number} kapazitaet Figuren @param {number} [ringKapazitaet] Ringe (Vorgabe: kapazitaet) @returns {{ gruppe: THREE.Group, figuren: THREE.InstancedMesh,
 *   banner: THREE.InstancedMesh, ringe: THREE.InstancedMesh, entsorge: () => void }}
 */
export function heerTeile(kapazitaet, ringKapazitaet = kapazitaet) {
  const figurGeo = figurGeometrie();
  const bannerGeo = bannerGeometrie();
  const ringGeo = ringGeometrie();
  const figurMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  // WARUM unbeleuchtet: Die Vorderseite zeigt nach Süden, die Sonne steht im Nordwesten → beleuchtet wäre das
  // Banner immer im Schatten und die Reichsfarbe falsch.
  const bannerMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const ringMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false });
  const figuren = new THREE.InstancedMesh(figurGeo, figurMaterial, kapazitaet);
  const banner = new THREE.InstancedMesh(bannerGeo, bannerMaterial, kapazitaet);
  const ringe = new THREE.InstancedMesh(ringGeo, ringMaterial, ringKapazitaet);
  for (const m of [figuren, banner, ringe]) {
    m.frustumCulled = false; // WARUM: Hüllkugel der Instanzen ändert sich mit Lage und Maßstab
    m.renderOrder = REIHENFOLGE_MODELLE;
    m.count = 0;
    m.visible = false;
  }
  ringe.renderOrder = RING_REIHENFOLGE;
  const gruppe = new THREE.Group();
  gruppe.name = 'heere';
  gruppe.add(figuren, banner, ringe);
  return {
    gruppe, figuren, banner, ringe,
    entsorge() {
      figurGeo.dispose(); bannerGeo.dispose(); ringGeo.dispose();
      figurMaterial.dispose(); bannerMaterial.dispose(); ringMaterial.dispose();
      figuren.dispose(); banner.dispose(); ringe.dispose();
    },
  };
}

/** Umriss eines Banners: oben gerade, unten ein V-Ausschnitt. */
function wimpel(breite, hoehe, kerbe) {
  const h = breite / 2;
  const form = new THREE.Shape();
  form.moveTo(-h, 0);
  form.lineTo(h, 0);
  form.lineTo(h, -hoehe);
  form.lineTo(0, -hoehe * (1 - kerbe));
  form.lineTo(-h, -hoehe);
  form.closePath();
  return form;
}
