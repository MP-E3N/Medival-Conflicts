/**
 * faerbung.js — färbt das Relief: Kartenmodus, Reichsfarben, Wertestufen, Hervorhebung, Schummerung, Kartenrand.
 *
 * ZWECK:   Eine Zell-Textur (1 Texel = 1 Rasterzelle: Region, Grenzabstand, Gelände, Küstenwert) bleibt fest.
 *          Was sich ändert, steht in kleinen Farbtabellen und Uniforms:
 *          Modus / Besitz / Werte → Farbtabelle mit 256 Texeln neu · Hover / Auswahl → nur ein Uniform.
 * LIEST:   karte.land, karte.region, karte.gelaende, karte.reiche[].farbe, data/gelaende.js,
 *          Höhenfeld (Küstenwerte, Grenzabstände), Besitz und Werte (nur lesen)
 * LIEFERT: erstelleFaerbung(karte, feld) → { material, setzeModus(name), modus(), setzeBesitz(besitz),
 *          setzeWerte(modus, werte, spielerReich), grenzen(), setzeZoom(abstand), markiere(id), waehle(id),
 *          entsorge() } — Modi: politisch, gelaende, einnahmen, ausgaben.
 * REGEL:   Kein Neuzeichnen über alle Zellen nach dem Start. Auswahl hell/weiß, nicht gelb/gold (Entscheidung 6;
 *          der Kirchenstaat ist gelb). Die Farbtabelle entsteht nur in tabelleNeu() (werteskala.js).
 *          Der Shader steht in reliefshader.js (dort auch, warum die Grenzen ohne Treppen auskommen).
 */
import * as THREE from 'three';
import { GELAENDE_ARTEN } from '../../data/gelaende.js';
import { hexZuRgb } from '../kern/farbe.js';
import { klemme, mische } from '../kern/mathe.js';
import { SONNE, RAND_FARBE, RAND_KM } from './stil.js';
import { KUESTEN_SCHWELLE } from './hoehe.js';
import { RELIEF_VERTEX, RELIEF_FRAGMENT } from './reliefshader.js';
import { WERTE_MODI, TABELLE_GROESSE, TABELLE_LEER, stufenGrenzen, brauchtNeueGrenzen, stufenFarben, schreibeFarbtabelle } from './werteskala.js';

/** Aufhellung zu Weiß (0..1, im linearen Farbraum — wirkt dort stärker als es klingt). */
const HELL_GEWAEHLT = 0.24;
const HELL_MARKIERT = 0.09;
/** Hochlagen (km Darstellungshöhe) werden zu einem hellen Fels-/Schneeton gemischt; politisch nur leicht. */
const HOCHLAGE = { von: 14, bis: 34, farbe: '#ece8de', staerke: { politisch: 0.15, gelaende: 0.4, einnahmen: 0.1, ausgaben: 0.1 } };
/** Helligkeit der feinen Küstenlinie (1 = keine Linie). */
const KUESTEN_LINIE = 0.62;
/** Stärke der Schummerung je Modus — politisch und bei Werten schwächer, damit Farben am Hang erkennbar bleiben. */
const RELIEF_STAERKE = { politisch: 0.55, gelaende: 1.0, einnahmen: 0.4, ausgaben: 0.4 };
/** Grenzlinien (Breite in Bildpunkten): Reich kräftig dunkel, Region fein hell, Rand der Auswahl weiß. */
const GRENZE_REICH = { farbe: '#2a2119', deckkraft: 0.85, breiteFern: 1.5, breiteNah: 3.0 };
const GRENZE_REGION = { farbe: '#f3ead6', deckkraft: 0.55, breite: 1.3 };
const GRENZE_AUSWAHL = { farbe: '#ffffff', breite: 2.5 };
/** km Kameraabstand: ab ABSTAND_FERN volle Fern-Breite, bei ABSTAND_NAH volle Nah-Breite (dazwischen logarithmisch). */
const ABSTAND_FERN = 3000;
const ABSTAND_NAH = 300;
/** Farbe für Land ohne Region (sollte nicht vorkommen; fällt dann als Grau auf). */
const OHNE_REGION = hexZuRgb('#8e8c80');
const KEINE_REGION = TABELLE_LEER; // Wert im Rot-Kanal der Zell-Textur (Farbtabelle: Grau)

const MODI = ['politisch', 'gelaende', ...WERTE_MODI];

/**
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {import('./hoehe.js').Hoehenfeld} feld liefert Küstenwerte und Grenzabstände (dieselben wie hoehe.js)
 */
export function erstelleFaerbung(karte, feld) {
  const zellen = zellTextur(karte, feld);
  const regionFarben = datenTextur(new Uint8Array(TABELLE_GROESSE * 4), TABELLE_GROESSE, 1, true);
  const gelaendeFarben = datenTextur(new Uint8Array(16 * 4), 16, 1, true);
  GELAENDE_ARTEN.forEach((g, i) => schreibeFarbe(gelaendeFarben.image.data, i, hexZuRgb(g.farbe)));
  schreibeFarbe(regionFarben.image.data, KEINE_REGION, OHNE_REGION);

  const material = new THREE.ShaderMaterial({
    vertexShader: RELIEF_VERTEX,
    fragmentShader: RELIEF_FRAGMENT,
    alphaToCoverage: true, // weiche Küstenkante trotz discard (braucht antialias im Renderer)
    uniforms: uniformsAnlegen(karte, zellen, regionFarben, gelaendeFarben),
  });
  const u = material.uniforms;
  /** Alles, woraus die Farbtabelle entsteht (werteskala.js schreibeFarbtabelle). */
  const lage = {
    modus: 'politisch', besitz: [], spieler: -1,
    reichRgb: karte.reiche.map((r) => hexZuRgb(r.farbe)),
    werte: Object.fromEntries(WERTE_MODI.map((m) => [m, null])),
    grenzen: Object.fromEntries(WERTE_MODI.map((m) => [m, null])),
    farben: Object.fromEntries(WERTE_MODI.map((m) => [m, stufenFarben(m)])),
  };
  /** Die EINE Stelle, an der die Farbtabelle neu entsteht (256 Texel, keine Zellschleife). */
  function tabelleNeu() {
    schreibeFarbtabelle(regionFarben.image.data, lage);
    regionFarben.needsUpdate = true;
  }

  return {
    material,
    /** @param {'politisch'|'gelaende'|'einnahmen'|'ausgaben'} name */
    setzeModus(name) {
      if (!MODI.includes(name) || name === lage.modus) return;
      lage.modus = name;
      u.uModus.value = name === 'gelaende' ? 1 : 0; // Wertefilter nutzen die scharfe Regionsfüllung wie „politisch“
      u.uRelief.value = RELIEF_STAERKE[name];
      u.uHochStaerke.value = HOCHLAGE.staerke[name];
      // WARUM: Aufhellen würde die Stufe einer gewählten Region verfälschen — dort zeigt nur der weiße Rand die Auswahl.
      u.uHellGewaehlt.value = WERTE_MODI.includes(name) ? 0 : HELL_GEWAEHLT;
      tabelleNeu();
    },
    modus: () => lage.modus,
    /** @param {number[]} besitz Reichs-ID je Region (Alpha der Tabelle = Reich → Reichsgrenzen im Shader) */
    setzeBesitz(besitz) {
      lage.besitz = besitz;
      tabelleNeu();
    },
    /**
     * Werte eines Wertefilters (Gold/Monat je Region oder null). Stufen beim ersten Setzen aus den Quintilen,
     * danach fest; neu nur, wenn ein Wert die oberste Stufe sprengt. Fremde Regionen werden gedämpft.
     * @param {'einnahmen'|'ausgaben'} modus @param {(number|null)[]} werte Index = Regions-ID
     * @param {number} spielerReich Reichs-ID des Spielers
     */
    setzeWerte(modus, werte, spielerReich) {
      if (!WERTE_MODI.includes(modus)) throw new Error(`setzeWerte: unbekannter Wertefilter „${modus}“`);
      if (!werte || werte.length !== karte.regionen.length) {
        throw new Error(`setzeWerte: ${werte?.length} Werte für ${karte.regionen.length} Regionen`);
      }
      const alt = lage.werte[modus];
      if (alt && spielerReich === lage.spieler && werte.every((w, i) => w === alt[i])) return;
      lage.werte[modus] = werte.slice();
      lage.spieler = spielerReich;
      if (brauchtNeueGrenzen(werte, lage.grenzen[modus])) lage.grenzen[modus] = stufenGrenzen(werte) ?? lage.grenzen[modus];
      if (WERTE_MODI.includes(lage.modus)) tabelleNeu();
    },
    /** Debug: Stufengrenzen je Wertefilter ({ schwellen[4], max } oder null) */
    grenzen: () => lage.grenzen,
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

function schreibeFarbe(daten, i, rgb) {
  for (let k = 0; k < 3; k++) daten[4 * i + k] = rgb[k];
  daten[4 * i + 3] = 255;
}
