/**
 * karte-gelaende.mjs — Gelände und Höhen der Karte: Wertebereiche, Anteile, Lage-Regeln, Stichproben.
 *
 * ZWECK:  Fängt leere oder vertauschte Gelände-/Höhenfelder (alles Ebene, alles 0, Achse gespiegelt) und prüft
 *         an bekannten Orten, ob Gebirge, Wüste, Steppe, Sumpf und Tiefland dort liegen, wo sie hingehören.
 * REGEL:  Stichproben sind unabhängige Geographie, NICHT aus data/gebirge.js gelesen (sonst prüfte der Test
 *         sich selbst). Bis der Kartenbauer sie bestätigt, gelten die Orte des Prüfers (Protokoll Runde 1).
 *         „(neue Karte)“ = erst mit der Karte des Kartenbauers grün, gegen die Roh-Karte absichtlich rot.
 * DEBUG:  `node tests/karte-gelaende.mjs` gibt Anteile je Geländeart und die Stichproben-Treffer aus.
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { GELAENDE_ARTEN, G } from '../data/gelaende.js';
import { pruefe, bericht } from './hilfen.mjs';
import { zelleBei, alleNichtLeer } from './kartenmass.mjs';

const GEBIRGE_ANTEIL_MIN = 0.04;
const GEBIRGE_ANTEIL_MAX = 0.2;
/** Nördlich davon keine Wüste (fängt gespiegelte Breite; Kalmückische Halbwüste reicht bis ≈ 47,5° N). */
const WUESTE_NORDGRENZE = 48;
/** Holland: flach, ohne Gebirge (lon/lat-Kasten). */
const HOLLAND = { lonMin: 3.5, lonMax: 7.0, latMin: 51.5, latMax: 53.5 };
const HOEHE_MAX_MIN = 0.8;
const HOEHE_ABSTAND_GEBIRGE_EBENE = 0.3;
const REGIONS_ARTEN_MIN = 4;
/** Stichprobe gilt, wenn mindestens 5 der 9 Zellen im 3×3-Feld (≈ 23 × 33 km) die Art haben (Rauschen erlaubt). */
const STICHPROBE_MIN = 5;

/** @type {{ ort: string, lon: number, lat: number, art: number, hoeheMin?: number, hoeheMax?: number }[]} */
const STICHPROBEN = [
  { ort: 'Jungfrau (Alpen)', lon: 8.0, lat: 46.55, art: G.GEBIRGE, hoeheMin: 0.6 },
  { ort: 'Aneto (Pyrenäen)', lon: 0.65, lat: 42.63, art: G.GEBIRGE },
  { ort: 'Elbrus (Kaukasus)', lon: 42.45, lat: 43.35, art: G.GEBIRGE },
  { ort: 'Grand Erg (Sahara)', lon: 3.0, lat: 31.0, art: G.WUESTE },
  { ort: 'Libysche Wüste', lon: 25.0, lat: 30.0, art: G.WUESTE },
  { ort: 'Don-Steppe', lon: 40.0, lat: 47.5, art: G.STEPPE },
  { ort: 'Pripjet-Sümpfe', lon: 27.5, lat: 52.0, art: G.SUMPF },
  { ort: 'Ungarische Tiefebene', lon: 20.0, lat: 47.0, art: G.EBENE, hoeheMax: 0.2 },
];
/** Tiefland ohne Gelände-Vorgabe, nur Höhe (Holland bei Gouda, unter dem Meeresspiegel). */
const TIEFLAND = { ort: 'Holland bei Gouda', lon: 4.6, lat: 52.0, hoeheMax: 0.1 };

const karte = erstelleKarte();
const { land, gelaende, hoehenwert, regionen, breite: B, hoehe: H } = karte;

// Wertebereiche (gelten für jede Karte)
pruefe('gelaende und hoehenwert decken das ganze Raster ab',
  gelaende.length === land.length && hoehenwert.length === land.length, `${gelaende.length} / ${hoehenwert.length}`);
let artFalsch = 0;
let meerFalsch = 0;
let hoeheFalsch = 0;
let meerHoch = 0;
const zaehler = new Array(GELAENDE_ARTEN.length).fill(0);
const hoeheSumme = new Array(GELAENDE_ARTEN.length).fill(0);
let hoeheMax = 0;
for (let i = 0; i < land.length; i++) {
  const g = gelaende[i];
  const h = hoehenwert[i];
  if (g >= GELAENDE_ARTEN.length) { artFalsch++; continue; }
  if ((land[i] === 1) !== (g !== G.MEER)) meerFalsch++;
  if (!Number.isFinite(h) || h < 0 || h > 1) hoeheFalsch++;
  if (!land[i] && h !== 0) meerHoch++;
  zaehler[g]++;
  if (land[i] && Number.isFinite(h)) { hoeheSumme[g] += h; hoeheMax = Math.max(hoeheMax, h); }
}
const landZellen = zaehler.reduce((a, b) => a + b, 0) - zaehler[G.MEER];
console.log('Gelände-Anteile an Land: ' + GELAENDE_ARTEN.slice(1).map((a, i) =>
  `${a.name} ${((zaehler[i + 1] / landZellen) * 100).toFixed(1)} %`).join(' · ') + ` · hoehenwert max ${hoeheMax.toFixed(2)}`);

pruefe('Gelände-Kennzahlen nur aus data/gelaende.js', artFalsch === 0, `${artFalsch} unbekannt`);
pruefe('Meer ⇔ Gelände „Meer“', meerFalsch === 0, `${meerFalsch} Zellen widersprechen karte.land`);
pruefe('hoehenwert endlich und in 0..1', hoeheFalsch === 0, `${hoeheFalsch} Zellen`);
pruefe('Meer hat hoehenwert 0', meerHoch === 0, `${meerHoch} Zellen`);

// Anteile und Lage-Regeln (erst mit der neuen Karte sinnvoll)
const fehlendeArten = GELAENDE_ARTEN.slice(1).filter((a, i) => zaehler[i + 1] === 0).map((a) => a.name);
pruefe('alle 7 Landarten kommen vor (neue Karte)', fehlendeArten.length === 0, fehlendeArten.join(', '));
const gebirgeAnteil = zaehler[G.GEBIRGE] / landZellen;
pruefe(`Gebirge ${GEBIRGE_ANTEIL_MIN * 100}–${GEBIRGE_ANTEIL_MAX * 100} % der Landzellen (neue Karte)`,
  gebirgeAnteil >= GEBIRGE_ANTEIL_MIN && gebirgeAnteil <= GEBIRGE_ANTEIL_MAX, `${(gebirgeAnteil * 100).toFixed(1)} %`);

const zeileVonLat = (lat) => Math.floor((karte.zuWelt(0, lat).z + karte.weltTiefe / 2) / karte.zellTiefe);
let wuesteNord = 0;
for (let y = 0; y < Math.min(H, zeileVonLat(WUESTE_NORDGRENZE)); y++) {
  for (let x = 0; x < B; x++) if (gelaende[y * B + x] === G.WUESTE) wuesteNord++;
}
pruefe(`keine Wüste nördlich ${WUESTE_NORDGRENZE}° N`, wuesteNord === 0, `${wuesteNord} Zellen`);
let gebirgeHolland = 0;
for (let lon = HOLLAND.lonMin; lon < HOLLAND.lonMax; lon += 0.1) {
  for (let lat = HOLLAND.latMin; lat < HOLLAND.latMax; lat += 0.1) {
    const z = zelleBei(karte, lon, lat);
    if (z >= 0 && gelaende[z] === G.GEBIRGE) gebirgeHolland++;
  }
}
pruefe('kein Gebirge in Holland', gebirgeHolland === 0, `${gebirgeHolland} Zellen`);

const mittel = (g) => (zaehler[g] ? hoeheSumme[g] / zaehler[g] : NaN);
pruefe(`höchster hoehenwert ≥ ${HOEHE_MAX_MIN} (neue Karte)`, hoeheMax >= HOEHE_MAX_MIN, hoeheMax.toFixed(2));
pruefe(`Gebirge im Mittel ≥ ${HOEHE_ABSTAND_GEBIRGE_EBENE} höher als Ebene (neue Karte)`,
  mittel(G.GEBIRGE) >= mittel(G.EBENE) + HOEHE_ABSTAND_GEBIRGE_EBENE,
  `Gebirge ${mittel(G.GEBIRGE).toFixed(2)} · Ebene ${mittel(G.EBENE).toFixed(2)}`);

// region.gelaende = häufigste Zellart der Region, Gleichstand → kleinere Kennzahl (PROJEKT.md §9)
const jeRegion = regionen.map(() => new Array(GELAENDE_ARTEN.length).fill(0));
for (let i = 0; i < land.length; i++) if (land[i] && karte.region[i] >= 0) jeRegion[karte.region[i]][gelaende[i]]++;
const falscheArt = regionen.filter((r) => {
  const n = jeRegion[r.id];
  let beste = 1;
  for (let g = 2; g < n.length; g++) if (n[g] > n[beste]) beste = g;
  return r.gelaende !== beste;
}).map((r) => `${r.name} ${r.gelaende}`);
pruefe('region.gelaende = häufigste Geländeart der Region (neue Karte)', regionen.length > 0 && falscheArt.length === 0,
  falscheArt.slice(0, 4).join(', '));
const regionsArten = new Set(regionen.map((r) => r.gelaende));
pruefe(`mindestens ${REGIONS_ARTEN_MIN} verschiedene Regions-Geländearten (neue Karte)`,
  regionsArten.size >= REGIONS_ARTEN_MIN && !regionsArten.has(undefined), `${[...regionsArten].join(', ')}`);

// Stichproben an bekannten Orten
const feld = (lon, lat) => {
  const z = zelleBei(karte, lon, lat);
  if (z < 0) return [];
  const x0 = z % B;
  const y0 = (z - x0) / B;
  const zellen = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = x0 + dx;
    const y = y0 + dy;
    if (x >= 0 && y >= 0 && x < B && y < H) zellen.push(y * B + x);
  }
  return zellen;
};
for (const s of STICHPROBEN) {
  const zellen = feld(s.lon, s.lat);
  const treffer = zellen.filter((z) => gelaende[z] === s.art).length;
  const mitte = zelleBei(karte, s.lon, s.lat);
  let ok = land[mitte] === 1 && treffer >= STICHPROBE_MIN;
  let info = `${treffer}/9 ${GELAENDE_ARTEN[s.art].name}`;
  if (s.hoeheMin !== undefined) { ok = ok && hoehenwert[mitte] >= s.hoeheMin; info += `, h ${hoehenwert[mitte].toFixed(2)} ≥ ${s.hoeheMin}`; }
  if (s.hoeheMax !== undefined) { ok = ok && hoehenwert[mitte] <= s.hoeheMax; info += `, h ${hoehenwert[mitte].toFixed(2)} ≤ ${s.hoeheMax}`; }
  const neu = s.art === G.EBENE && s.hoeheMin === undefined ? '' : ' (neue Karte)';
  pruefe(`Stichprobe ${s.ort} ist ${GELAENDE_ARTEN[s.art].name}${neu}`, ok, info);
}
const tz = zelleBei(karte, TIEFLAND.lon, TIEFLAND.lat);
pruefe(`Stichprobe ${TIEFLAND.ort}: Land und hoehenwert ≤ ${TIEFLAND.hoeheMax}`,
  alleNichtLeer([tz], (z) => z >= 0 && land[z] === 1 && hoehenwert[z] <= TIEFLAND.hoeheMax), `h ${hoehenwert[tz]?.toFixed(2)}`);

bericht('karte-gelaende');
