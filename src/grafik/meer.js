/**
 * meer.js — die Meeresfläche: ruhig, Küstensaum heller, zum Kartenrand hin ausgeblendet.
 *
 * ZWECK:   Eine flache Fläche auf Meereshöhe, dreimal so groß wie die Karte (kein sichtbares Ende).
 *          Der helle Saum kommt aus dem Küstenabstand je Zelle (kleine Textur, weich gefiltert).
 * LIEST:   karte.land, Kartenmaße, data/gelaende.js (Farbe „Meer“)
 * LIEFERT: erstelleMeer(karte) → { mesh, entsorge() }
 * REGEL:   Kein Wellen-Shader (PROJEKT.md §2: keine aufwendigen Animationen). Land/Meer nur aus karte.land.
 */
import * as THREE from 'three';
import { GELAENDE_ARTEN, G } from '../../data/gelaende.js';
import { kuestenAbstand } from './abstandsfelder.js';
import { MEERESSPIEGEL } from './hoehe.js';
import { RAND_FARBE, RAND_KM } from './stil.js';

/** Zellen bis zum offenen Meer: so breit ist der helle Saum (≈ 40–55 km). */
const SAUM_ZELLEN = 5;
/** Farbe des flachen Küstenwassers; das offene Meer nimmt die Geländefarbe „Meer“. */
const FLACHWASSER = '#467790';
/** Meeresfläche so viel größer als die Karte, dass ihr Rand nie ins Bild kommt. */
const GROESSE_FAKTOR = 3;

const VERTEX = /* glsl */ `
  varying vec3 vWelt;
  void main() {
    vec4 welt = modelMatrix * vec4(position, 1.0);
    vWelt = welt.xyz;
    gl_Position = projectionMatrix * viewMatrix * welt;
  }`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uKueste; // 0 = an der Küste … 1 = offenes Meer
  uniform vec2 uWelt;
  uniform vec3 uFlach, uTief, uRandFarbe;
  uniform float uRandKm;
  varying vec3 vWelt;
  void main() {
    vec2 uv = (vWelt.xz + 0.5 * uWelt) / uWelt; // Texturzeile 0 = Norden (flipY aus)
    float offen = texture2D(uKueste, uv).r;
    vec3 farbe = mix(uFlach, uTief, smoothstep(0.0, 1.0, offen));
    vec2 rand = 0.5 * uWelt - abs(vWelt.xz);
    farbe = mix(uRandFarbe, farbe, smoothstep(0.0, uRandKm, min(rand.x, rand.y)));
    gl_FragColor = vec4(farbe, 1.0);
    #include <colorspace_fragment>
  }`;

/** @param {import('../sim/karte/erzeugen.js').Karte} karte */
export function erstelleMeer(karte) {
  const { breite, hoehe } = karte;
  const abstand = kuestenAbstand(breite, hoehe, karte.land, SAUM_ZELLEN + 1);
  const daten = new Uint8Array(breite * hoehe);
  for (let i = 0; i < daten.length; i++) daten[i] = Math.round((Math.max(0, abstand[i] - 1) / SAUM_ZELLEN) * 255);
  const textur = new THREE.DataTexture(daten, breite, hoehe, THREE.RedFormat, THREE.UnsignedByteType);
  textur.magFilter = THREE.LinearFilter;
  textur.minFilter = THREE.LinearFilter;
  textur.generateMipmaps = false;
  textur.unpackAlignment = 1; // WARUM: 570 Byte je Zeile sind kein Vielfaches von 4 (Standard) → Zeilen verrutschen
  textur.needsUpdate = true;

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uKueste: { value: textur },
      uWelt: { value: new THREE.Vector2(karte.weltBreite, karte.weltTiefe) },
      uFlach: { value: new THREE.Color(FLACHWASSER) },
      uTief: { value: new THREE.Color(GELAENDE_ARTEN[G.MEER].farbe) },
      uRandFarbe: { value: new THREE.Color(RAND_FARBE) },
      uRandKm: { value: RAND_KM },
    },
  });
  const geometrie = new THREE.PlaneGeometry(karte.weltBreite * GROESSE_FAKTOR, karte.weltTiefe * GROESSE_FAKTOR).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometrie, material);
  mesh.position.y = MEERESSPIEGEL;
  mesh.name = 'meer';
  // WARUM zuerst: Das Relief unter offenem Meer liegt tiefer und fällt dann schon im Tiefentest weg.
  mesh.renderOrder = -1;
  return {
    mesh,
    entsorge() { geometrie.dispose(); material.dispose(); textur.dispose(); },
  };
}
