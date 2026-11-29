/**
 * heerringe.js — alle Ringe auf der Karte in EINEM InstancedMesh: Auswahl (weiß), Feind (Warnfarbe), belagerte Burg
 *                (Warnfarbe, groß um die Burg), gewählte Burg (weiß, groß um die Burg; Runde 7).
 *
 * ZWECK:   heere.js schreibt je Bild die Lage der Figuren; hier entstehen daraus die Ring-Instanzen samt Farbe.
 *          Ein Draw-Call für alle Ringe (Runde 6: die Grafik steht schon bei 10 Draw-Calls).
 * LIEST:   Lage und Größe der Figuren (von heere.js), Burg-Standorte (holdings.orte), Belagerungen je Region,
 *          gewählte Region (kartenansicht.waehle)
 * LIEFERT: RING_FARBEN, RING_GROESSE, ringKapazitaet(heere, regionen),
 *          erstelleHeerringe(ringe) → { setzeBelagerungen(liste) → geändert?, waehleBurg(id) → geändert?, beginne(),
 *          heer(x, y, z, f, gewaehlt, feind), burgen(orte, s), fertig(), anzahl(), belagert(), burg() }
 * REGEL:   Runde 6, Entscheidungen 1 + 10 und Frühwarnung Grafiker. Warnfarbe #ff1fa8 (ΔE ≥ 40 zu allen 33
 *          Reichsfarben, 67 zum Routen-Rot; nicht Gold/Gelb, §11). Instanzfarbe ist schon vor dem ersten Bild angelegt
 *          (sonst übersetzt Three den Shader neu). Je Bild keine neuen Objekte.
 * WARUM zwei Ringe: Ein gewähltes Feindheer trägt beide — der weiße liegt innen (RING_GROESSE.innen), der Warnring außen.
 *          Eine gewählte belagerte Burg ebenso, nur wandert dort der Warnring nach außen (RING_GROESSE.burgAussen) und
 *          der weiße bleibt so groß wie ohne Belagerung — die Auswahl sieht immer gleich aus (Runde 7, Entscheidung 8).
 * DEBUG:   spiel.ansicht.info().ringe / .belagert / .burgRing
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
 * WARUM burgAussen 2,5 (Warnring einer gewählten belagerten Burg): Band innen 0,5 × 2,5 = 1,25 > Außenkante des weißen
 *          Bands 0,64 × 1,9 = 1,22 → nur die dunklen Ränder berühren sich; außen 1,6 < Belagerer (≥ 2,4 von der Achse).
 */
export const RING_GROESSE = Object.freeze({ innen: 0.74, burg: 1.9, burgAussen: 2.5 });

/**
 * Instanzen, die das Ring-Mesh höchstens braucht: je Heer Auswahl + Feind, je Region ein Burgring, + 1 für den
 * Auswahlring der gewählten Burg (Runde 7).
 * @param {number} heere @param {number} regionen @returns {number}
 */
export function ringKapazitaet(heere, regionen) {
  return 2 * heere + regionen + 1;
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
  /** Gewählte Region (−1 = keine) → weißer Ring um ihre Burg */
  let burgAuswahl = -1;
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
    /**
     * Gewählte Region setzen. WARUM mit Rückgabe: main.js ruft kartenansicht.waehle in JEDEM Bild — nur eine neue ID
     * darf das Neuschreiben der Ringe anstoßen.
     * @param {number} id Region, −1 = keine @returns {boolean} ob sie sich geändert hat
     */
    waehleBurg(id) {
      const neu = Number.isInteger(id) && id >= 0 ? id : -1;
      if (neu === burgAuswahl) return false;
      burgAuswahl = neu;
      return true;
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
    /**
     * Ringe um alle belagerten Burgen und um die gewählte (weiß; ist sie auch belagert, liegt ihr Warnring außen).
     * @param {{ x: number, y: number, z: number }[]} orte @param {number} s Burgbreite km
     */
    burgen(orte, s) {
      for (let k = 0; k < belagert.length; k++) {
        const o = orte[belagert[k]];
        const g = belagert[k] === burgAuswahl ? RING_GROESSE.burgAussen : RING_GROESSE.burg;
        if (o) ring(o.x, o.y, o.z, s * g, 1);
      }
      const o = burgAuswahl >= 0 ? orte[burgAuswahl] : null;
      if (o) ring(o.x, o.y, o.z, s * RING_GROESSE.burg, 0);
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
    /** Debug: Region mit weißem Burgring (−1 = keine) */
    burg: () => burgAuswahl,
  };
}
