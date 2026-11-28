/**
 * faerbung.js — färbt das Relief: Kartenmodus, Reichsfarben, Hervorhebung, Schummerung, Kartenrand.
 *
 * ZWECK:   Eine Zell-Textur (1 Texel = 1 Rasterzelle: Region, Grenzabstand, Gelände, Küstenwert) bleibt fest.
 *          Was sich ändert, steht in kleinen Farbtabellen und Uniforms:
 *          Moduswechsel / Besitz → Farbtabelle mit 256 Texeln neu · Hover / Auswahl → nur ein Uniform.
 * LIEST:   karte.land, karte.region, karte.gelaende, karte.reiche[].farbe, data/gelaende.js,
 *          Höhenfeld (Küstenwerte, Grenzabstände) — nur lesen
 * LIEFERT: erstelleFaerbung(karte, feld) → { material, setzeModus(name), modus(), setzeBesitz(besitz),
 *          setzeZoom(abstand), markiere(id), waehle(id), entsorge() }
 * REGEL:   Kein Neuzeichnen über alle Zellen nach dem Start. Auswahl hell/weiß, nicht gelb/gold (Entscheidung 6;
 *          der Kirchenstaat ist gelb). Der Shader steht in reliefshader.js (dort auch, warum die Grenzen ohne
 *          Treppen auskommen).
 */
import * as THREE from 'three';
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { hexZuRgb } from '../kern/farbe.js';
import { klemme, mische } from '../kern/mathe.js';
import { SONNE, RAND_FARBE, RAND_KM } from './stil.js';
import { KUESTEN_SCHWELLE } from './hoehe.js';
import { RELIEF_VERTEX, RELIEF_FRAGMENT } from './reliefshader.js';

/** Aufhellung zu Weiß (0..1, im linearen Farbraum — wirkt dort stärker als es klingt). */
const HELL_GEWAEHLT = 0.24;
const HELL_MARKIERT = 0.09;
/** Hochlagen (km Darstellungshöhe) werden zu einem hellen Fels-/Schneeton gemischt; politisch nur leicht. */
const HOCHLAGE = { von: 14, bis: 34, farbe: '#ece8de', staerke: { politisch: 0.15, gelaende: 0.4 } };
/** Helligkeit der feinen Küstenlinie (1 = keine Linie). */
const KUESTEN_LINIE = 0.62;
/** Stärke der Schummerung je Modus — politisch schwächer, damit Reichsfarben am Hang erkennbar bleiben. */
const RELIEF_STAERKE = { politisch: 0.55, gelaende: 1.0 };
/** Grenzlinien (Breite in Bildpunkten): Reich kräftig dunkel, Region fein hell, Rand der Auswahl weiß. */
const GRENZE_REICH = { farbe: '#2a2119', deckkraft: 0.85, breiteFern: 1.5, breiteNah: 3.0 };
const GRENZE_REGION = { farbe: '#f3ead6', deckkraft: 0.55, breite: 1.3 };
const GRENZE_AUSWAHL = { farbe: '#ffffff', breite: 2.5 };
/** km Kameraabstand: ab ABSTAND_FERN volle Fern-Breite, bei ABSTAND_NAH volle Nah-Breite (dazwischen logarithmisch). */
const ABSTAND_FERN = 3000;
const ABSTAND_NAH = 300;
/** Helligkeitsstreuung der Regionen eines Reichs (±), damit Nachbarregionen unterscheidbar sind. */
const REGION_STREUUNG = 0.08;
/** Farbe für Land ohne Region (sollte nicht vorkommen; fällt dann als Grau auf). */
const OHNE_REGION = hexZuRgb('#8e8c80');
const KEINE_REGION = 255; // Wert im Rot-Kanal der Zell-Textur (Farbtabelle: Grau)

const MODI = ['politisch', 'gelaende'];

/**
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {import('./hoehe.js').Hoehenfeld} feld liefert Küstenwerte und Grenzabstände (dieselben wie hoehe.js)
 */
export function erstelleFaerbung(karte, feld) {
  const zellen = zellTextur(karte, feld);
  const regionFarben = datenTextur(new Uint8Array(256 * 4), 256, 1, true);
  const gelaendeFarben = datenTextur(new Uint8Array(16 * 4), 16, 1, true);
  GELAENDE_ARTEN.forEach((g, i) => schreibeFarbe(gelaendeFarben.image.data, i, hexZuRgb(g.farbe), 1));
  schreibeFarbe(regionFarben.image.data, KEINE_REGION, OHNE_REGION, 1);

  const material = new THREE.ShaderMaterial({
    vertexShader: RELIEF_VERTEX,
    fragmentShader: RELIEF_FRAGMENT,
    alphaToCoverage: true, // weiche Küstenkante trotz discard (braucht antialias im Renderer)
    uniforms: uniformsAnlegen(karte, zellen, regionFarben, gelaendeFarben),
  });
  const u = material.uniforms;
  const reichRgb = karte.reiche.map((r) => hexZuRgb(r.farbe));
  let modus = 'politisch';

  return {
    material,
    /** @param {'politisch'|'gelaende'} name */
    setzeModus(name) {
      if (!MODI.includes(name) || name === modus) return;
      modus = name;
      u.uModus.value = MODI.indexOf(name);
      u.uRelief.value = RELIEF_STAERKE[name];
      u.uHochStaerke.value = HOCHLAGE.staerke[name];
    },
    modus: () => modus,
    /**
     * Farbtabelle der Regionen aus dem Besitz (Reichs-ID je Region) — 256 Texel, keine Zellschleife.
     * Alpha = Reichs-ID: daran erkennt der Shader Reichsgrenzen (zwei Regionen, verschiedene Reiche).
     */
    setzeBesitz(besitz) {
      const d = regionFarben.image.data;
      for (let id = 0; id < besitz.length && id < KEINE_REGION; id++) {
        const f = 1 + REGION_STREUUNG * ((((id * 37) % 17) / 8) - 1); // fest je Region, 1 ± Streuung
        schreibeFarbe(d, id, reichRgb[besitz[id]] ?? OHNE_REGION, f);
        d[4 * id + 3] = Math.min(KEINE_REGION, besitz[id]);
      }
      regionFarben.needsUpdate = true;
    },
    /** Je Bild: Reichsgrenze nah breiter als fern. @param {number} abstand Kameraabstand in km */
    setzeZoom(abstand) {
      const t = klemme(Math.log(abstand / ABSTAND_NAH) / Math.log(ABSTAND_FERN / ABSTAND_NAH), 0, 1);
      u.uReichBreite.value = mische(GRENZE_REICH.breiteNah, GRENZE_REICH.breiteFern, t);
    },
    /** @param {number} id Region unter der Maus, −1 = keine */
    markiere(id) { u.uMarkiert.value = id; },
    /** @param {number} id gewählte Region, −1 = keine */
    waehle(id) { u.uGewaehlt.value = id; },
    entsorge() { zellen.dispose(); regionFarben.dispose(); gelaendeFarben.dispose(); material.dispose(); },
  };
}

/** Zell-Textur: r = Region (255 = keine), g = Grenzabstand, b = Geländeart, a = Küstenwert. */
function zellTextur(karte, feld) {
  const { breite, hoehe } = karte;
  const textur = datenTextur(new Uint8Array(breite * hoehe * 4), breite, hoehe, false);
  const z = textur.image.data;
  for (let i = 0; i < breite * hoehe; i++) {
    const reg = karte.region[i];
    z[4 * i] = karte.land[i] && reg >= 0 ? reg : KEINE_REGION;
    z[4 * i + 1] = feld.grenze[i];
    z[4 * i + 2] = karte.gelaende[i];
    z[4 * i + 3] = feld.kueste[i];
  }
  return textur;
}

/** Alle Uniforms des Relief-Shaders mit Startwerten (Namen wie in reliefshader.js). */
function uniformsAnlegen(karte, zellen, regionFarben, gelaendeFarben) {
  const farbe = (hex) => ({ value: new THREE.Color(hex) });
  return {
    uZellen: { value: zellen },
    uRegionFarben: { value: regionFarben },
    uGelaendeFarben: { value: gelaendeFarben },
    uModus: { value: 0 },
    uMarkiert: { value: -1 },
    uGewaehlt: { value: -1 },
    uHellMarkiert: { value: HELL_MARKIERT },
    uHellGewaehlt: { value: HELL_GEWAEHLT },
    uRelief: { value: RELIEF_STAERKE.politisch },
    uRandKm: { value: RAND_KM },
    uKuestenSchwelle: { value: KUESTEN_SCHWELLE },
    uKuestenLinie: { value: KUESTEN_LINIE },
    uHochVon: { value: HOCHLAGE.von },
    uHochBis: { value: HOCHLAGE.bis },
    uHochStaerke: { value: HOCHLAGE.staerke.politisch },
    uHochFarbe: farbe(HOCHLAGE.farbe),
    uGitter: { value: new THREE.Vector2(karte.breite, karte.hoehe) },
    uZelle: { value: new THREE.Vector2(karte.zellBreite, karte.zellTiefe) },
    uWelt: { value: new THREE.Vector2(karte.weltBreite, karte.weltTiefe) },
    uSonne: { value: new THREE.Vector3(SONNE.x, SONNE.y, SONNE.z) },
    uRandFarbe: farbe(RAND_FARBE),
    uReichFarbe: farbe(GRENZE_REICH.farbe),
    uReichDeckkraft: { value: GRENZE_REICH.deckkraft },
    uReichBreite: { value: GRENZE_REICH.breiteFern },
    uRegionFarbe: farbe(GRENZE_REGION.farbe),
    uRegionDeckkraft: { value: GRENZE_REGION.deckkraft },
    uRegionBreite: { value: GRENZE_REGION.breite },
    uAuswahlFarbe: farbe(GRENZE_AUSWAHL.farbe),
    uAuswahlBreite: { value: GRENZE_AUSWAHL.breite },
  };
}

/** DataTexture ohne Filter (der Shader liest mit texelFetch); sRGB nur für Farbtabellen. */
function datenTextur(daten, b, h, istFarbe) {
  const t = new THREE.DataTexture(daten, b, h, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (istFarbe) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function schreibeFarbe(daten, i, rgb, faktor) {
  for (let k = 0; k < 3; k++) daten[4 * i + k] = klemme(Math.round(rgb[k] * faktor), 0, 255);
  daten[4 * i + 3] = 255;
}
