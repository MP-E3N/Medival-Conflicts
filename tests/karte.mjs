/**
 * karte.mjs — Grundtests der Kartenerzeugung (läuft in Node, ohne Browser).
 *
 * ZWECK:  Raster trifft Europa, jede Landzelle hat eine Region, Hauptorte stimmen, IDs/Namen sind sauber,
 *         gleiche Karte bei jedem Start (Prüfsumme), Laufzeit.
 * REGEL:  Tests nie gegen feste IDs oder Anzahlen der heutigen Karte, sondern gegen Eigenschaften,
 *         Namen und Koordinaten. „(neue Karte)“ = wird erst mit der Karte des Kartenbauers grün.
 * DEBUG:  `node tests/karte.mjs` gibt Zahlen und Laufzeit aus.
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { REICHE } from '../data/reiche.js';
import { pruefe, bericht } from './hilfen.mjs';
import { zelleBei, alleNichtLeer, kartenPruefsumme } from './kartenmass.mjs';

/** Höchste erlaubte Regions-ID (PROJEKT.md §9: ≤ 254, passt in ein Byte neben „Meer“). */
const MAX_REGIONS_ID = 254;
/** Wie weit die Hauptort-Zelle von der Koordinate in data/regionen.js abrücken darf (km). */
const MAX_ORT_VERSCHIEBUNG_KM = 25;
/** Laufzeitgrenze je Erzeugung (ms) und Schwelle für einen Hinweis. */
const MAX_MS = 1500;
const HINWEIS_MS = 500;

const t0 = performance.now();
const karte = erstelleKarte();
const ms = performance.now() - t0;
const t1 = performance.now();
const zweite = erstelleKarte();
const ms2 = performance.now() - t1;

let landZellen = 0;
let ohneRegion = 0;
let meerMitRegion = 0;
for (let i = 0; i < karte.land.length; i++) {
  if (karte.land[i]) { landZellen++; if (karte.region[i] < 0) ohneRegion++; }
  else if (karte.region[i] !== -1) meerMitRegion++;
}
const landAnteil = landZellen / karte.land.length;
const { regionen, reiche } = karte;

console.log(`Karte ${karte.breite}×${karte.hoehe} Zellen, ${karte.weltBreite.toFixed(0)}×${karte.weltTiefe.toFixed(0)} km, ` +
  `${regionen.length} Regionen, ${reiche.length} Reiche, Land ${(landAnteil * 100).toFixed(1)} %, ` +
  `erzeugt in ${ms.toFixed(0)} ms (2. Aufruf ${ms2.toFixed(0)} ms)`);
if (Math.max(ms, ms2) > HINWEIS_MS) console.log(`  HINWEIS Erzeugung über ${HINWEIS_MS} ms`);

// Bekannte Orte müssen Land bzw. Meer sein (Stichproben quer durch Europa).
pruefe('Paris ist Land', karte.land[zelleBei(karte, 2.35, 48.86)] === 1);
pruefe('Madrid ist Land', karte.land[zelleBei(karte, -3.7, 40.42)] === 1);
pruefe('Kiew ist Land', karte.land[zelleBei(karte, 30.52, 50.45)] === 1);
pruefe('Mitte Ärmelkanal ist Meer', karte.land[zelleBei(karte, -1.5, 50.2)] === 0);
pruefe('Tyrrhenisches Meer ist Meer', karte.land[zelleBei(karte, 12.0, 40.0)] === 0);
pruefe('Schwarzes Meer ist Meer', karte.land[zelleBei(karte, 34.0, 43.0)] === 0);
pruefe('Landanteil plausibel (35–70 %)', landAnteil > 0.35 && landAnteil < 0.7, `${(landAnteil * 100).toFixed(1)} %`);

// Zellen ↔ Regionen
pruefe('Karte hat Regionen und Reiche', regionen.length > 0 && reiche.length > 0, `${regionen.length} / ${reiche.length}`);
pruefe('jede Landzelle hat eine Region', ohneRegion === 0, `${ohneRegion} ohne Region`);
pruefe('keine Meerzelle hat eine Region', meerMitRegion === 0, `${meerMitRegion} Meerzellen mit Region`);
let ungueltig = 0;
for (let i = 0; i < karte.region.length; i++) {
  const r = karte.region[i];
  if (r !== -1 && (r < 0 || r >= regionen.length)) ungueltig++;
}
pruefe('Zellen verweisen nur auf vorhandene Regionen', ungueltig === 0, `${ungueltig} ungültig`);
pruefe(`Regions-IDs ≤ ${MAX_REGIONS_ID}`, regionen.length - 1 <= MAX_REGIONS_ID, `höchste ${regionen.length - 1}`);
pruefe('Regions-ID = Listenplatz', alleNichtLeer(regionen, (r, i) => r.id === i));
pruefe('Reichs-ID = Listenplatz', alleNichtLeer(reiche, (r, i) => r.id === i));
pruefe('Regionsnamen eindeutig', new Set(regionen.map((r) => r.name)).size === regionen.length);
pruefe('Reichsschlüssel eindeutig', new Set(reiche.map((r) => r.schluessel)).size === reiche.length);
pruefe('jede Region gehört zu einem vorhandenen Reich', alleNichtLeer(regionen, (r) => reiche[r.reich] !== undefined));
const leereReiche = reiche.filter((re) => !regionen.some((r) => r.reich === re.id)).map((r) => r.schluessel);
pruefe('jedes Reich hat mindestens eine Region', leereReiche.length === 0, leereReiche.join(', '));

// Hauptorte
const imMeer = regionen.filter((r) => !(r.zelle >= 0 && karte.land[r.zelle] === 1)).map((r) => r.name);
pruefe('jeder Hauptort liegt auf Land', regionen.length > 0 && imMeer.length === 0, imMeer.join(', '));
pruefe('Hauptort-Zelle gehört zur eigenen Region', alleNichtLeer(regionen, (r) => karte.region[r.zelle] === r.id));
const verschoben = regionen.map((r) => {
  const p = r.zelle >= 0 ? karte.zelleZuWelt(r.zelle) : { x: Infinity, z: Infinity };
  return { name: r.name, km: Math.hypot(p.x - r.x, p.z - r.z) };
}).sort((a, b) => b.km - a.km);
pruefe(`Hauptort-Zelle höchstens ${MAX_ORT_VERSCHIEBUNG_KM} km von der Ortskoordinate`,
  verschoben.length > 0 && verschoben[0].km <= MAX_ORT_VERSCHIEBUNG_KM,
  verschoben.length ? `größte: ${verschoben[0].name} ${verschoben[0].km.toFixed(0)} km` : '');
pruefe('jede Region hat Fläche', alleNichtLeer(regionen, (r) => r.flaeche > 0));
pruefe('Fläche = Zahl der Zellen der Region', alleNichtLeer(regionen, (r) => {
  let n = 0;
  for (let i = 0; i < karte.region.length; i++) if (karte.region[i] === r.id) n++;
  return n === r.flaeche;
}));

// Hauptort im Meer muss laut Frühwarnung einen Fehler werfen statt still −1 (Protokoll Runde 1, Nr. 2).
// WARUM Kontrollfall: Wirft die kleine Testkarte schon ohne Meer-Hauptort (z. B. weil eine andere Regel
// verletzt ist), wäre „wirft einen Fehler“ falsch grün.
const s = REICHE[0].schluessel;
const paris = { name: 'Testland', ort: 'Paris', reich: s, lon: 2.35, lat: 48.86 };
const wirft = (defs) => { try { erstelleKarte({ regionen: defs }); return ''; } catch (e) { return String(e.message || e); } };
const kontrolle = wirft([paris, { name: 'Testland 2', ort: 'Madrid', reich: s, lon: -3.7, lat: 40.42 }]);
const imMeerFehler = wirft([paris, { name: 'Biskaya', ort: 'Mitten im Meer', reich: s, lon: -9.0, lat: 45.0 }]);
pruefe('kleine Testkarte mit zwei Hauptorten an Land lässt sich bauen', kontrolle === '', kontrolle);
pruefe('Hauptort weit im Meer → Fehler statt still −1 (neue Karte)', kontrolle === '' && imMeerFehler !== '', imMeerFehler);

// Laufzeit und Gleichheit
pruefe(`Erzeugung unter ${MAX_MS / 1000} s je Aufruf`, Math.max(ms, ms2) < MAX_MS, `${ms.toFixed(0)} / ${ms2.toFixed(0)} ms`);
const summe = kartenPruefsumme(karte);
pruefe('Karte ist bei jedem Start gleich (Prüfsumme region+gelaende+hoehenwert+nachbarn)',
  summe === kartenPruefsumme(zweite), summe.toString(16));
pruefe('Regionsliste ist bei jedem Start gleich', JSON.stringify(regionen) === JSON.stringify(zweite.regionen));
// WARUM: Eine Prüfsumme, die nie auf Änderungen reagiert, macht den Gleichheitstest falsch grün.
const gestoert = { ...zweite, region: Int16Array.from(zweite.region) };
const i0 = gestoert.region.findIndex((r) => r >= 0);
gestoert.region[i0] = gestoert.region[i0] === 0 ? 1 : 0;
pruefe('Prüfsumme bemerkt eine einzige geänderte Zelle', kartenPruefsumme(gestoert) !== summe);

bericht('karte');
