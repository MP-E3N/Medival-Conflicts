/**
 * karte.mjs — Grundtests der Kartenerzeugung (läuft in Node, ohne Browser).
 *
 * ZWECK: Prüft, dass das Raster Europa trifft, jede Landzelle eine Region hat und jede Region erreichbar ist.
 * DEBUG: `node tests/karte.mjs` gibt Zahlen und Laufzeit aus.
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { pruefe, bericht } from './hilfen.mjs';

const t0 = performance.now();
const karte = erstelleKarte();
const ms = performance.now() - t0;

let landZellen = 0;
let ohneRegion = 0;
for (let i = 0; i < karte.land.length; i++) {
  if (karte.land[i]) { landZellen++; if (karte.region[i] < 0) ohneRegion++; }
}
const landAnteil = landZellen / karte.land.length;

console.log(`Karte ${karte.breite}×${karte.hoehe} Zellen, ${karte.weltBreite.toFixed(0)}×${karte.weltTiefe.toFixed(0)} km, ` +
  `${karte.regionen.length} Regionen, Land ${(landAnteil * 100).toFixed(1)} %, erzeugt in ${ms.toFixed(0)} ms`);

// Bekannte Orte müssen Land bzw. Meer sein (Stichproben quer durch Europa).
const zelleBei = (lon, lat) => { const p = karte.zuWelt(lon, lat); return karte.weltZuZelle(p.x, p.z); };
pruefe('Paris ist Land', karte.land[zelleBei(2.35, 48.86)] === 1);
pruefe('Madrid ist Land', karte.land[zelleBei(-3.7, 40.42)] === 1);
pruefe('Kiew ist Land', karte.land[zelleBei(30.52, 50.45)] === 1);
pruefe('Mitte Ärmelkanal ist Meer', karte.land[zelleBei(-1.5, 50.2)] === 0);
pruefe('Tyrrhenisches Meer ist Meer', karte.land[zelleBei(12.0, 40.0)] === 0);
pruefe('Schwarzes Meer ist Meer', karte.land[zelleBei(34.0, 43.0)] === 0);
pruefe('Landanteil plausibel (35–70 %)', landAnteil > 0.35 && landAnteil < 0.7, `${(landAnteil * 100).toFixed(1)} %`);
pruefe('jede Landzelle hat eine Region', ohneRegion === 0, `${ohneRegion} ohne Region`);
pruefe('jeder Hauptort liegt auf Land', karte.regionen.every((r) => r.zelle >= 0 && karte.land[r.zelle] === 1),
  karte.regionen.filter((r) => r.zelle < 0).map((r) => r.name).join(', '));
pruefe('Hauptort-Zelle gehört zur eigenen Region', karte.regionen.every((r) => karte.region[r.zelle] === r.id));
pruefe('jede Region hat Fläche', karte.regionen.every((r) => r.flaeche > 0));
pruefe('Nachbarschaft ist symmetrisch', karte.regionen.every((r) => r.nachbarn.every((n) => karte.regionen[n].nachbarn.includes(r.id))));
pruefe('Erzeugung unter 1,5 s', ms < 1500, `${ms.toFixed(0)} ms`);

// Gleiche Eingabe → gleiche Karte (Grundlage für Spielstände und spätere KI-Tests).
const zweite = erstelleKarte();
pruefe('Karte ist bei jedem Start gleich', zweite.region.every((v, i) => v === karte.region[i]));

bericht('karte');
