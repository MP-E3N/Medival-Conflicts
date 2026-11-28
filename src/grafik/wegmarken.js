/**
 * wegmarken.js — Marker auf der Marschroute: Wegpunkte (Zwischenhalte), Ziel und das Ende der Vorschau.
 *
 * ZWECK:   Flache Scheiben auf der Karte, hell mit dunklem Rand, als EIN InstancedMesh (1 Draw-Call). Wegpunkte
 *          klein, das Ziel größer, das Vorschau-Ende blass wie die Vorschau-Linie.
 * LIEST:   Höhenfeld (hoeheBei), Weltpunkte der Route und der Vorschau (nur lesen), data/heere.js (MARSCH.hoechstWegpunkte)
 * LIEFERT: erstelleWegmarken(feld) → { mesh, setzeRoute(punkte | null, wegpunkte | null), setzeVorschau(punkte | null),
 *          vorBild(abstand), anzahl(), entsorge() }
 * REGEL:   Runde 4, Entscheidung 7: Wegpunkte als Weltpunkte [x, z, …], Ziel = letzter Punkt der Route. Höchstens
 *          KAPAZITAET Marker (Rest wird nicht gezeichnet). Matrizen nur bei neuer Route/Vorschau oder merklich
 *          anderem Maßstab — nie je Bild. Größe folgt der Burg (massstabBei), Höhe nur über hoeheBei.
 * WARUM ohne Tiefentest, Reihenfolge 1,5: nie im Hang versunken, über den Linien (1 / 1,1), unter Burgen und Figuren
 *          (2) → ein Ziel in einer Holding liegt unter der Burg, nur der Rand schaut hervor.
 * WARUM Scheibe statt Fähnchen: Fahnen tragen schon Burg (Wimpel) und Heer (Banner); eine flache Scheibe verwechselt
 *          man mit keinem von beiden.
 * DEBUG:   spiel.ansicht.info().marker
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hoeheBei } from './hoehe.js';
import { massstabBei, teil } from './holdings.js';
import { ANHEBUNG } from './route.js';
import { MARSCH } from '../../data/heere.js';

/**
 * Höchstens so viele Marker: Halte eines Marschs + Ziel + Vorschau-Ende.
 * WARUM aus data/heere.js: Die Sim begrenzt die Halte (hoechstWegpunkte, das Ziel mitgezählt, Runde 4 Entscheidung 3);
 * mit einer eigenen Zahl hier fehlten Marker, sobald die Grenze steigt. + 2 hält Ziel und Vorschau-Ende immer frei —
 * auch wenn `wegpunkte` einmal alle hoechstWegpunkte Halte enthielte (heute höchstens einer weniger).
 */
const KAPAZITAET = MARSCH.hoechstWegpunkte + 2;
/**
 * Durchmesser in Burgbreiten → Wegpunkt nah ≈ 19 px, fern ≈ 10 px bei 760 px Bildhöhe.
 * WARUM so groß: Mit 0,9 (nah ≈ 12 px) las sich der Marker im Bild nur als weißer Knick der Linie, ohne Rand.
 */
const GROESSE = { wegpunkt: 1.4, ziel: 1.9, vorschau: 1.4 };
/** Füllfarbe je Art (Instanzfarbe); Weiß/Blaugrau wie die Linien, kein Gold/Gelb (PROJEKT.md §11). */
const FARBE = { route: '#fbf6ea', vorschau: '#d5dde2' };
/** Rand: dunkles Braungrau, liest sich auf hellen und dunklen Reichsfarben. Anteil des Radius. */
const RAND = { farbe: '#2e2a24', anteil: 0.3 };
const SEGMENTE = 24;
const REIHENFOLGE = 1.5;
/** Erst ab dieser relativen Maßstabsänderung neu schreiben (wie holdings.js). */
const MASSSTAB_SCHWELLE = 0.01;

/** @param {import('./hoehe.js').Hoehenfeld} feld */
export function erstelleWegmarken(feld) {
  const geometrie = scheibe();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geometrie, material, KAPAZITAET);
  mesh.name = 'wegmarken';
  mesh.frustumCulled = false; // WARUM: Hüllkugel der Instanzen ändert sich mit Lage und Maßstab
  mesh.renderOrder = REIHENFOLGE;
  mesh.count = 0;
  mesh.visible = false;
  const farben = { route: new THREE.Color(FARBE.route), vorschau: new THREE.Color(FARBE.vorschau) };
  for (let i = 0; i < KAPAZITAET; i++) mesh.setColorAt(i, farben.route); // Instanzfarbe vor dem ersten Bild anlegen

  // Marker je Art: x, z und Größe; Route = Wegpunkte + Ziel, Vorschau = ihr Ende. Einmal angelegt.
  const route = { x: new Float32Array(KAPAZITAET), z: new Float32Array(KAPAZITAET), groesse: new Float32Array(KAPAZITAET), n: 0 };
  const vorschau = { x: 0, z: 0, da: false };
  let neu = false;
  let massstab = 0;
  const matrix = new THREE.Matrix4();
  const lage = new THREE.Vector3();
  const ohneDrehung = new THREE.Quaternion();
  const groesse = new THREE.Vector3();

  function marke(i, x, z, d, farbe) {
    matrix.compose(lage.set(x, hoeheBei(feld, x, z) + ANHEBUNG, z), ohneDrehung, groesse.set(d, 1, d));
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, farbe);
  }

  function schreiben() {
    let i = 0;
    for (let k = 0; k < route.n && i < KAPAZITAET; k++) marke(i++, route.x[k], route.z[k], route.groesse[k] * massstab, farben.route);
    if (vorschau.da && i < KAPAZITAET) marke(i++, vorschau.x, vorschau.z, GROESSE.vorschau * massstab, farben.vorschau);
    mesh.count = i;
    mesh.visible = i > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return {
    mesh,
    /**
     * Marker der laufenden Route: je Wegpunkt eine kleine Scheibe, am letzten Punkt der Route das Ziel.
     * @param {ArrayLike<number> | null} punkte Weltpunkte der Route (null = keine Route)
     * @param {ArrayLike<number> | null} wegpunkte Weltpunkte der Zwischenhalte x0, z0, … (ohne Ziel)
     */
    setzeRoute(punkte, wegpunkte) {
      route.n = 0;
      if (punkte && punkte.length >= 2) {
        const halte = wegpunkte ? Math.min(wegpunkte.length >> 1, KAPAZITAET - 2) : 0;
        for (let k = 0; k < halte; k++) {
          route.x[k] = wegpunkte[2 * k]; route.z[k] = wegpunkte[2 * k + 1]; route.groesse[k] = GROESSE.wegpunkt;
        }
        // WARUM das Ziel zuletzt: ohne Tiefentest entscheidet die Reihenfolge → das Ziel liegt über einem Halt am selben Ort.
        route.x[halte] = punkte[punkte.length - 2]; route.z[halte] = punkte[punkte.length - 1]; route.groesse[halte] = GROESSE.ziel;
        route.n = halte + 1;
      }
      neu = true;
    },
    /** Ende der Vorschau (blass) oder null. @param {ArrayLike<number> | null} punkte Weltpunkte der Vorschau */
    setzeVorschau(punkte) {
      vorschau.da = !!punkte && punkte.length >= 4;
      if (vorschau.da) { vorschau.x = punkte[punkte.length - 2]; vorschau.z = punkte[punkte.length - 1]; }
      neu = true;
    },
    /** Je Bild: schreibt nur bei neuer Route/Vorschau oder merklich anderem Maßstab. @param {number} abstand km */
    vorBild(abstand) {
      const s = massstabBei(abstand);
      const neuerMassstab = Math.abs(s - massstab) > massstab * MASSSTAB_SCHWELLE;
      if (neuerMassstab) massstab = s;
      if (!neu && !neuerMassstab) return;
      neu = false;
      schreiben();
    },
    /** Debug: Zahl der gezeichneten Marker */
    anzahl: () => mesh.count,
    entsorge() { geometrie.dispose(); material.dispose(); mesh.dispose(); },
  };
}

/** Scheibe, Durchmesser 1, in der x-z-Ebene: dunkler Rand, darüber die weiße Füllung (die Instanzfarbe tönt sie). */
function scheibe() {
  const flach = (r) => new THREE.CircleGeometry(r, SEGMENTE).rotateX(-Math.PI / 2);
  // WARUM Rand zuerst: ohne Tiefentest zeichnet die Reihenfolge der Dreiecke → die Füllung liegt oben.
  const teile = [teil(flach(0.5), RAND.farbe, 0, 0, 0), teil(flach(0.5 * (1 - RAND.anteil)), '#ffffff', 0, 0, 0)];
  const geo = mergeGeometries(teile);
  for (const t of teile) t.dispose();
  return geo;
}
