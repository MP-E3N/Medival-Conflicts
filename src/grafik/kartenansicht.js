/**
 * kartenansicht.js — zeichnet die Europakarte: Land/Meer, Regionen, Reichsfarben, Holdings.
 *
 * ZWECK:   Die Karte als eine Fläche mit einer Farbtextur (1 Texel = 1 Rasterzelle). Kartenmodi und
 *          Hervorhebungen färben nur die Textur neu — keine neuen Meshes.
 * LIEFERT: erstelleKartenansicht(scene, karte) → siehe PROJEKT.md „Schnittstellen → Grafik“
 * LIEST:   karte (unveränderlich), besitz[] aus dem Spielstand (nur lesen)
 * REGEL:   Schreibt nie in den Spielstand. Farben der Modi stehen in FARBEN unten bzw. data/reiche.js.
 * STAND:   ROHFASSUNG der Projektleitung (flach, Grenzen als dunkle Zellen). Relief, Meer, Grenzlinien
 *          und Holding-Modelle baut der Grafiker.
 */
import * as THREE from 'three';

const FARBEN = {
  meer: [38, 74, 98],
  kueste: [64, 108, 132],
  ebene: [156, 176, 108],
};

/**
 * @param {THREE.Scene} scene
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 */
export function erstelleKartenansicht(scene, karte) {
  const { breite, hoehe } = karte;
  const daten = new Uint8Array(breite * hoehe * 4);
  const textur = new THREE.DataTexture(daten, breite, hoehe, THREE.RGBAFormat);
  textur.colorSpace = THREE.SRGBColorSpace;
  textur.magFilter = THREE.NearestFilter;
  textur.minFilter = THREE.LinearFilter;
  textur.generateMipmaps = false;

  const flaeche = new THREE.Mesh(
    new THREE.PlaneGeometry(karte.weltBreite, karte.weltTiefe).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: textur }),
  );
  scene.add(flaeche);

  // Holdings: ein einfacher Turm je Region (Instanzen → ein Draw-Call für alle).
  const turm = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(5, 7, 18, 8).translate(0, 9, 0),
    new THREE.MeshLambertMaterial({ color: '#e9e2cf' }),
    karte.regionen.length,
  );
  const m = new THREE.Matrix4();
  karte.regionen.forEach((r, i) => { m.makeTranslation(r.x, 0, r.z); turm.setMatrixAt(i, m); });
  scene.add(turm);

  const reichRgb = karte.reiche.map((r) => hexZuRgb(r.farbe));
  const kuestenZelle = berechneKueste(karte);
  const grenzZelle = berechneGrenzen(karte);

  let modus = 'politisch';
  /** @type {number[]} */
  let besitz = karte.regionen.map((r) => r.reich);
  let markiert = -1;
  let gewaehlt = -1;

  function neuFaerben() {
    for (let zelle = 0; zelle < karte.land.length; zelle++) {
      const sx = zelle % breite;
      const sy = (zelle - sx) / breite;
      const t = ((hoehe - 1 - sy) * breite + sx) * 4; // Texturzeile 0 = Süden, Rasterzeile 0 = Norden
      let rgb;
      const reg = karte.region[zelle];
      if (reg < 0) rgb = kuestenZelle[zelle] ? FARBEN.kueste : FARBEN.meer;
      else if (modus === 'gelaende') rgb = FARBEN.ebene;
      else rgb = reichRgb[besitz[reg]];
      let f = 1;
      if (reg >= 0) {
        if (modus === 'politisch') f *= 0.92 + ((reg * 37) % 17) / 100; // Regionen eines Reichs leicht unterscheidbar
        if (grenzZelle[zelle]) f *= 0.62;
      }
      let weiss = 0;
      if (reg >= 0 && reg === gewaehlt) weiss = 0.45;
      else if (reg >= 0 && reg === markiert) weiss = 0.22;
      for (let k = 0; k < 3; k++) daten[t + k] = Math.min(255, rgb[k] * f * (1 - weiss) + 255 * weiss);
      daten[t + 3] = 255;
    }
    textur.needsUpdate = true;
  }
  neuFaerben();

  return {
    flaeche,
    /** @param {'politisch'|'gelaende'} name */
    setzeModus(name) { if (name !== modus) { modus = name; neuFaerben(); } },
    modus: () => modus,
    /** @param {number[]} neuerBesitz Reichs-ID je Region aus dem Spielstand */
    aktualisiere(neuerBesitz) {
      if (neuerBesitz.some((v, i) => v !== besitz[i])) { besitz = neuerBesitz.slice(); neuFaerben(); }
    },
    /** @param {number} id −1 = keine */
    markiere(id) { if (id !== markiert) { markiert = id; neuFaerben(); } },
    /** @param {number} id −1 = keine */
    waehle(id) { if (id !== gewaehlt) { gewaehlt = id; neuFaerben(); } },
    /** Sichtbare Oberfläche an einer Weltposition in km (Rohfassung: flach). */
    hoeheBei: (_x, _z) => 0,
    /**
     * Schnittpunkt eines Strahls mit der sichtbaren Kartenoberfläche (Meer zählt auf Meereshöhe).
     * Rohfassung: Ebene y = 0. Kein neues Objekt pro Aufruf — Ergebnis landet in `ziel`.
     * @param {THREE.Ray} strahl @param {THREE.Vector3} ziel @returns {THREE.Vector3|null}
     */
    punktUnter(strahl, ziel) { return strahl.intersectPlane(BODEN, ziel); },
    /**
     * Rasterzelle unter einem Strahl; berücksichtigt, wo die sichtbare Küste von der Zelle abweicht.
     * @param {THREE.Ray} strahl @returns {number} Zelle oder −1 außerhalb der Karte
     */
    zelleUnter(strahl) {
      if (!this.punktUnter(strahl, trefferVorlage)) return -1;
      return karte.weltZuZelle(trefferVorlage.x, trefferVorlage.z);
    },
    /** Einmal je Bild vor dem Zeichnen (Schilder, Burggröße je Zoom). Rohfassung: nichts zu tun. */
    vorBild(_camera, _abstand) {},
  };
}

const BODEN = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const trefferVorlage = new THREE.Vector3();

/** @returns {Uint8Array} 1 = Meerzelle direkt neben Land (heller Küstensaum) */
function berechneKueste(karte) {
  const { breite, hoehe, land } = karte;
  const k = new Uint8Array(land.length);
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const i = y * breite + x;
      if (land[i]) continue;
      if ((x > 0 && land[i - 1]) || (x + 1 < breite && land[i + 1]) || (y > 0 && land[i - breite]) || (y + 1 < hoehe && land[i + breite])) k[i] = 1;
    }
  }
  return k;
}

/** @returns {Uint8Array} 1 = Landzelle, deren rechter oder unterer Nachbar zu einer anderen Region gehört */
function berechneGrenzen(karte) {
  const { breite, hoehe, region } = karte;
  const g = new Uint8Array(region.length);
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const i = y * breite + x;
      const a = region[i];
      if (a < 0) continue;
      const r = x + 1 < breite ? region[i + 1] : a;
      const u = y + 1 < hoehe ? region[i + breite] : a;
      if ((r >= 0 && r !== a) || (u >= 0 && u !== a)) g[i] = 1;
    }
  }
  return g;
}

/** @param {string} hex '#rrggbb' @returns {number[]} */
function hexZuRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
