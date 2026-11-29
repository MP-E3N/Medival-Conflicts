/**
 * heerringe.js — alle Ringe auf der Karte in EINEM InstancedMesh: Auswahl (weiß), Feind (Warnfarbe), belagerte Burg
 *                (Warnfarbe, groß um die Burg).
 *
 * ZWECK:   heere.js schreibt je Bild die Lage der Figuren; hier entstehen daraus die Ring-Instanzen samt Farbe.
 *          Ein Draw-Call für alle Ringe (Runde 6: die Grafik steht schon bei 10 Draw-Calls).
 * LIEST:   Lage und Größe der Figuren (von heere.js), Burg-Standorte (holdings.orte), Belagerungen je Region
 * LIEFERT: RING_FARBEN, RING_GROESSE, ringKapazitaet(heere, regionen),
 *          erstelleHeerringe(ringe) → { setzeBelagerungen(liste) → geändert?, beginne(), heer(x, y, z, f, gewaehlt,
 *          feind), burgen(orte, s), fertig(), anzahl(), belagert() }
 * REGEL:   Runde 6, Entscheidungen 1 + 10 und Frühwarnung Grafiker. Warnfarbe #ff1fa8 (ΔE ≥ 40 zu allen 33
 *          Reichsfarben, 67 zum Routen-Rot; nicht Gold/Gelb, §11). Instanzfarbe ist schon vor dem ersten Bild angelegt
 *          (sonst übersetzt Three den Shader neu). Je Bild keine neuen Objekte.
 * WARUM zwei Ringe: Ein gewähltes Feindheer trägt beide — der weiße liegt innen (RING_GROESSE.innen), der Warnring außen.
 * DEBUG:   spiel.ansicht.info().ringe / .belagert
 */
import * as THREE from 'three';

/** Ringfarben (Instanzfarbe; der dunkle Rand der Geometrie wird damit getönt, heerfigur.js). */
export const RING_FARBEN = Object.freeze({ auswahl: '#ffffff', feind: '#ff1fa8' });
/**
 * Größe je Ringart: `innen` = Auswahlring eines gewählten Feindheers (× Figurgröße, liegt im Warnring), `burg` in
 * Burgbreiten (Ringgeometrie in Figur-Einheiten: innen 0,5 → 0,5 × burg Burgbreiten).
 * WARUM Warnring so groß wie der Auswahlring: Größer (× 1,3) überdeckte er bei einer Garnison neben der belagerten
 * Burg den Burgring fast ganz (Bild Runde 6, 60 km).
 * WARUM burg 1,9: Innenradius 0,95 > halbe Burgdiagonale 0,78 → der Ring liegt sichtbar um den Sockel.
 */
export const RING_GROESSE = Object.freeze({ innen: 0.74, burg: 1.9 });

/**
 * Instanzen, die das Ring-Mesh höchstens braucht: je Heer Auswahl + Feind, je Region ein Burgring.
 * @param {number} heere @param {number} regionen @returns {number}
 */
export function ringKapazitaet(heere, regionen) {
  return 2 * heere + regionen;
}

/** @param {THREE.InstancedMesh} ringe Ring-Mesh aus heerfigur.js (Kapazität ringKapazitaet) */
export function erstelleHeerringe(ringe) {
  const kapazitaet = ringe.instanceMatrix.count;
  const farben = { auswahl: new THREE.Color(RING_FARBEN.auswahl), feind: new THREE.Color(RING_FARBEN.feind) };
  /** Art je Instanz (0 = Auswahl, 1 = Warnfarbe) — Farbe nur schreiben, wenn sich die Art eines Platzes ändert */
  const art = new Uint8Array(kapazitaet);
  for (let i = 0; i < kapazitaet; i++) ringe.setColorAt(i, farben.auswahl);
  /** Belagerte Regionen, dicht gepackt */
  let belagert = new Int16Array(0);
  let n = 0;
  let farbeNeu = true;
  const matrix = new THREE.Matrix4();
  const lage = new THREE.Vector3();
  const ohneDrehung = new THREE.Quaternion();
  const groesse = new THREE.Vector3();

  /** Eine Ring-Instanz schreiben (k = 0 Auswahl, 1 Warnfarbe). */
  function ring(x, y, z, g, k) {
    if (n >= kapazitaet) return;
    matrix.compose(lage.set(x, y, z), ohneDrehung, groesse.set(g, g, g));
    ringe.setMatrixAt(n, matrix);
    if (art[n] !== k) { art[n] = k; ringe.setColorAt(n, k ? farben.feind : farben.auswahl); farbeNeu = true; }
    n++;
  }

  return {
    /**
     * Belagerungen setzen — täglich und nach Befehlen (belagerungenAnsicht der Sim).
     * @param {ArrayLike<number> | null} liste Reich des Belagerers je Region, −1 = keine
     * @returns {boolean} ob sich die belagerten Burgen geändert haben
     */
    setzeBelagerungen(liste) {
      const neu = [];
      for (let r = 0; liste && r < liste.length; r++) if (liste[r] >= 0) neu.push(r);
      const gleich = neu.length === belagert.length && neu.every((r, k) => belagert[k] === r);
      if (!gleich) belagert = Int16Array.from(neu);
      return !gleich;
    },
    /** Je Bild vor dem Schreiben der Figuren. */
    beginne() { n = 0; },
    /**
     * Ringe eines Heers am Fuß (x, y, z), Figurgröße f km.
     * @param {boolean} gewaehlt weißer Auswahlring @param {boolean} feind Warnring (Kriegsgegner des Spielers)
     */
    heer(x, y, z, f, gewaehlt, feind) {
      if (feind) ring(x, y, z, f, 1);
      if (gewaehlt) ring(x, y, z, feind ? f * RING_GROESSE.innen : f, 0);
    },
    /** Ringe um alle belagerten Burgen. @param {{ x: number, y: number, z: number }[]} orte @param {number} s Burgbreite km */
    burgen(orte, s) {
      for (let k = 0; k < belagert.length; k++) {
        const o = orte[belagert[k]];
        if (o) ring(o.x, o.y, o.z, s * RING_GROESSE.burg, 1);
      }
    },
    /** Nach dem Schreiben: Puffer hochladen, Anzahl setzen. */
    fertig() {
      ringe.instanceMatrix.needsUpdate = true;
      if (farbeNeu && ringe.instanceColor) { ringe.instanceColor.needsUpdate = true; farbeNeu = false; }
      ringe.count = n;
      ringe.visible = n > 0;
    },
    anzahl: () => n,
    /** Debug: belagerte Regionen */
    belagert: () => [...belagert],
  };
}
