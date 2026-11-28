/**
 * grafik-hoehe.mjs — Tests der EINEN Höhenregel (src/grafik/hoehe.js) und der Grenzketten (src/grafik/grenzketten.js).
 *
 * ZWECK: hoeheBei liefert genau die Oberfläche des Meshes (Ecken, Dreiecke mit Diagonale wie relief.js), Strahlen
 *        treffen diese Oberfläche, jede Zellmitte liefert ihre eigene Zelle, Grenzketten und Abstandsfeld stimmen.
 * REGEL: Beide Dateien sind three-frei und laufen deshalb in Node. Grenzwerte als Maximum über alle Punkte
 *        (Probefahrt R1). Stichproben über erstelleZufall aus src/kern/ — gleiche Punkte bei jedem Lauf.
 * WARUM Küste als Stufe: Der Relief-Shader verwirft Relief unter der Küstenschwelle (reliefshader.js), dort ist
 *        das Meer zu sehen. Die sichtbare Oberfläche springt an der Küste also senkrecht; ein Strahl, der genau
 *        diese Stufe trifft, liegt zwischen Meereshöhe und Relief — das prüft der Strahltest so.
 * DEBUG: `node tests/grafik-hoehe.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { erstelleHoehenfeld, rohHoehe, hoeheBei, strahlTreffer, zelleAmPunkt, MEERESSPIEGEL, SOCKEL } from '../src/grafik/hoehe.js';
import { findeKetten, mittele, glaette, grenzAbstaende } from '../src/grafik/grenzketten.js';
import { erstelleZufall, zufallZahl } from '../src/kern/zufall.js';
import { pruefe, bericht } from './hilfen.mjs';

/** km: so genau muss die Rechnung mit dem Mesh übereinstimmen (Gleitkomma, kein Spielwert) */
const GENAU_KM = 1e-9;
/** km: so weit darf ein Strahltreffer neben der Oberfläche liegen (10 Halbierungen von ⅛ Zelle ≈ 2 m) */
const STRAHL_KM = 0.01;
/** km entlang des Strahls: davor muss der Strahl über, danach auf/unter der Oberfläche sein */
const VOR_NACH_KM = 0.05;
const STRAHLEN = 5000;
/** so viele der Strahlen werden zusätzlich fein (1/32 Zelle) auf einen übersprungenen früheren Schnitt abgesucht */
const FEIN_GEPRUEFT = 500;
const FEIN_TEILE = 32;
const DREIECKS_PROBEN = 20000;

const karte = erstelleKarte();
const t0 = performance.now();
const feld = erstelleHoehenfeld(karte);
const ms = performance.now() - t0;
const { breite, hoehe, werte, x0, z0, dx, dz } = feld;
const mitte = (i, j) => ({ x: x0 + i * dx, z: z0 + j * dz });
console.log(`Höhenfeld ${breite}×${hoehe} in ${ms.toFixed(0)} ms, höchster Punkt ${feld.max.toFixed(2)} km`);

// ── Ecken: hoeheBei/rohHoehe an jeder Zellmitte = Eckwert des Meshes ─────
let eckeMax = 0;
let landFalsch = 0;
let meerFalsch = 0;
let eigeneZelleFalsch = 0;
let zellen = 0;
for (let j = 0; j < hoehe; j++) {
  for (let i = 0; i < breite; i++) {
    const k = j * breite + i;
    const p = mitte(i, j);
    eckeMax = Math.max(eckeMax, Math.abs(rohHoehe(feld, p.x, p.z) - werte[k]));
    if (karte.land[k] && !(Math.abs(hoeheBei(feld, p.x, p.z) - werte[k]) < GENAU_KM && werte[k] >= SOCKEL)) landFalsch++;
    if (!karte.land[k] && hoeheBei(feld, p.x, p.z) !== MEERESSPIEGEL) meerFalsch++;
    if (zelleAmPunkt(feld, karte, p.x, p.z) !== k) eigeneZelleFalsch++;
    zellen++;
  }
}
pruefe('Ecken: rohHoehe an jeder Zellmitte = Eckwert des Meshes', zellen === breite * hoehe && eckeMax < GENAU_KM, `max ${eckeMax.toExponential(1)} km`);
pruefe('jede Landzellmitte: hoeheBei = Relief, mindestens Sockelhöhe', landFalsch === 0, `${landFalsch} falsch`);
pruefe('jede Meerzellmitte: hoeheBei = Meeresspiegel', meerFalsch === 0, `${meerFalsch} falsch`);
pruefe('jede Zellmitte (Land und Meer) liefert ihre eigene Zelle', eigeneZelleFalsch === 0, `${eigeneZelleFalsch} von ${zellen} falsch`);

// ── Dreiecke: zwischen den Ecken linear, Diagonale wie relief.js (rechts oben – links unten) ─────
const zufall = erstelleZufall(1200);
let dreieckMax = 0;
for (let n = 0; n < DREIECKS_PROBEN; n++) {
  const i = Math.floor(zufallZahl(zufall) * (breite - 1));
  const j = Math.floor(zufallZahl(zufall) * (hoehe - 1));
  const u = zufallZahl(zufall);
  const v = zufallZahl(zufall);
  const a = werte[j * breite + i];          // links oben
  const d = werte[j * breite + i + 1];      // rechts oben
  const b = werte[(j + 1) * breite + i];    // links unten
  const c = werte[(j + 1) * breite + i + 1];
  const soll = u + v <= 1 ? a + u * (d - a) + v * (b - a) : c + (1 - u) * (b - c) + (1 - v) * (d - c);
  const p = mitte(i + u, j + v);
  dreieckMax = Math.max(dreieckMax, Math.abs(rohHoehe(feld, p.x, p.z) - soll));
}
pruefe(`Dreiecke: ${DREIECKS_PROBEN} Punkte liegen auf den Mesh-Dreiecken`, dreieckMax < GENAU_KM, `max ${dreieckMax.toExponential(1)} km`);

// ── Strahlen schräg von oben wie die Kamera ─────
const ziel = { x: 0, y: 0, z: 0 };
let treffer = 0;
let strahlMax = 0;     // größter Abstand zur Oberfläche zwischen „kurz davor“ und „kurz danach“
let vorUnter = 0;      // Strahlen, die schon kurz vor dem Treffer unter der Oberfläche liegen
let uebersprungen = 0; // Strahlen mit einem früheren Schnitt, den das Verfahren übersehen hat
for (let n = 0; n < STRAHLEN; n++) {
  const px = (zufallZahl(zufall) - 0.5) * karte.weltBreite * 0.9;
  const pz = (zufallZahl(zufall) - 0.5) * karte.weltTiefe * 0.9;
  const neigung = ((40 + 25 * zufallZahl(zufall)) * Math.PI) / 180; // 40–65° wie die Kamera (Geometrie)
  const abstand = 150 + 3000 * zufallZahl(zufall);
  const o = { x: px, y: abstand * Math.sin(neigung), z: pz + abstand * Math.cos(neigung) };
  const l = Math.hypot(px - o.x, o.y, pz - o.z);
  const d = { x: (px - o.x) / l, y: -o.y / l, z: (pz - o.z) / l };
  if (!strahlTreffer(feld, o, d, ziel)) continue;
  treffer++;
  const t = (o.y - ziel.y) / -d.y;
  const hoeheEntlang = (tt) => hoeheBei(feld, o.x + d.x * tt, o.z + d.z * tt);
  const hVor = hoeheEntlang(t - VOR_NACH_KM);
  const hNach = hoeheEntlang(t + VOR_NACH_KM);
  if (o.y + d.y * (t - VOR_NACH_KM) < hVor) vorUnter++;
  // Glatt: beide Höhen fast gleich. An der Küstenstufe: Treffer liegt zwischen Meereshöhe und Relief.
  const abseits = Math.max(Math.min(hVor, hNach) - ziel.y, ziel.y - Math.max(hVor, hNach), 0);
  strahlMax = Math.max(strahlMax, abseits);
  if (n < FEIN_GEPRUEFT) {
    const schritt = feld.dx / FEIN_TEILE / Math.hypot(d.x, d.z);
    for (let tt = o.y > feld.max ? (o.y - feld.max) / -d.y : 0; tt < t - VOR_NACH_KM; tt += schritt) {
      if (o.y + d.y * tt < hoeheEntlang(tt)) { uebersprungen++; break; }
    }
  }
}
pruefe(`Strahlen: alle ${STRAHLEN} schrägen Strahlen treffen`, treffer === STRAHLEN, `${treffer}`);
pruefe('Strahlen: Treffer liegt auf der Oberfläche (an der Küstenstufe zwischen Meer und Relief)',
  treffer > 0 && strahlMax <= STRAHL_KM, `max ${(strahlMax * 1000).toFixed(1)} m`);
pruefe('Strahlen: 50 m vor dem Treffer ist der Strahl noch über der Oberfläche', treffer > 0 && vorUnter === 0, `${vorUnter}`);
pruefe(`Strahlen: kein früherer Schnitt übersprungen (${FEIN_GEPRUEFT} Strahlen, fein abgetastet)`, uebersprungen === 0, `${uebersprungen}`);
pruefe('Strahl nach oben trifft nicht', !strahlTreffer(feld, { x: 0, y: 100, z: 0 }, { x: 0, y: 1, z: 0 }, ziel));

// ── Grenzketten an einer kleinen Testkarte: 4 × 3 Zellen, links Region 0, rechts Region 1 ─────
const B = 4;
const H = 3;
const land = new Uint8Array(B * H).fill(1);
const region = Int16Array.from({ length: B * H }, (_, i) => (i % B < 2 ? 0 : 1));
const ketten = findeKetten(B, H, land, region);
const kette = ketten[0];
pruefe('Testkarte: genau eine Kette zwischen Region 0 und 1', ketten.length === 1 && kette.a === 0 && kette.b === 1 && !kette.geschlossen);
pruefe('Testkarte: Kette läuft senkrecht bei x = 2 vom Nord- zum Südrand', kette.punkte.join(',') === '2,0,2,1,2,2,2,3', kette.punkte.join(','));
const schief = [0, 0, 1, 0, 1, 1, 2, 1, 2, 2];
const gemittelt = mittele(schief, 6, false);
const geglaettet = glaette(schief, 2, false);
const gleicheEnden = (p) => p[0] === 0 && p[1] === 0 && p[p.length - 2] === 2 && p[p.length - 1] === 2;
pruefe('mittele und glaette behalten die Endpunkte offener Ketten', gleicheEnden(gemittelt) && gleicheEnden(geglaettet));
const ring = glaette([0, 0, 2, 0, 2, 2, 0, 2, 0, 0], 2, true);
pruefe('glaette hält einen Ring geschlossen', ring[0] === ring[ring.length - 2] && ring[1] === ring[ring.length - 1]);
const abstand = grenzAbstaende(B, H, region, ketten, 2);
// Zellmitte x = 1,5 liegt 0,5 Zellen von der Grenze → 0,5 / 2 · 255 ≈ 64; x = 0,5 → 1,5 / 2 · 255 ≈ 191
pruefe('Abstandsfeld: ½ und 1½ Zellen von der Grenze', abstand[1] === 64 && abstand[2] === 64 && abstand[0] === 191 && abstand[3] === 191,
  [...abstand.slice(0, B)].join(' '));

// ── Abstandsfeld der echten Karte ─────
let nullAbstand = 0;
let landZellen = 0;
for (let k = 0; k < feld.grenze.length; k++) if (karte.land[k]) { landZellen++; if (feld.grenze[k] === 0) nullAbstand++; }
pruefe('jede Landzellmitte liegt innerhalb ihrer geglätteten Region (Abstand > 0)', landZellen > 0 && nullAbstand === 0, `${nullAbstand} auf der Grenze`);

bericht('grafik-hoehe');
