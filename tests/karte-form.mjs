/**
 * karte-form.mjs — Form der Regionen: Anzahl, Zusammenhang, Nachbarschaft, Meerengen, Flächenverteilung.
 *
 * ZWECK:  Fängt Mini- und Riesenregionen, Exklaven auf dem Festland, Nachbarn über das Meer und
 *         falsch angehängte Inseln — ohne feste IDs, nur über Eigenschaften und Koordinaten.
 * REGEL:  Flächen in ZELLEN (Schnittstelle `region.flaeche`); km² werden nur ausgegeben (nominal ≈ 86 km² je
 *         Zelle, echt je nach Breite ×0,72 bei 62° N bis ×1,26 bei 30° N). „(neue Karte)“ = erst mit der
 *         Karte des Kartenbauers grün, gegen die Roh-Karte absichtlich rot.
 * DEBUG:  `node tests/karte-form.mjs` gibt Flächenverteilung, Inseln und Ausreißer aus.
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { G } from '../data/gelaende.js';
import { pruefe, bericht } from './hilfen.mjs';
import { zelleBei, alleNichtLeer, nachbarzellen, landmassen, teilstuecke, randRegionen, median } from './kartenmass.mjs';

// Grenzwerte (Frühwarnung Prüfer, Protokoll Runde 1 Nr. 7)
const REGIONEN_MIN = 80;
const REGIONEN_MAX = 100;
const REICHE_MIN = 28;
const REICHE_MAX = 34;
/** Festland-Region: in der Gesamtansicht noch anklickbar (≈ 13 000 km², etwa Flandern). */
const FESTLAND_MIN_ZELLEN = 150;
/** Insel-Region (allein auf ihrer Landmasse): Kreta ≈ 83, Zypern ≈ 91 Zellen sollen eigene Regionen sein dürfen. */
const INSEL_MIN_ZELLEN = 60;
/** Obergrenze auch für Rand- und Wüstenregionen (≈ 520 000 km² nominal). */
const MAX_ZELLEN = 6000;
/** „Groß“ = über dem 3-fachen Median; solche Regionen dürfen nur am Rand oder in Wüste/Steppe liegen. */
const GROSS_FAKTOR = 3;
const GROSS_MAX_ANZAHL = 8;

const karte = erstelleKarte();
const { regionen, reiche } = karte;
const km2 = karte.zellBreite * karte.zellTiefe;
const lm = landmassen(karte);
const ts = teilstuecke(karte);

// Landmasse des Hauptorts und wie viele Hauptorte auf jeder Landmasse liegen
const ortsLm = regionen.map((r) => (r.zelle >= 0 ? lm.id[r.zelle] : -1));
const orteJeLm = new Map();
for (const l of ortsLm) orteJeLm.set(l, (orteJeLm.get(l) ?? 0) + 1);
const istInsel = (r) => orteJeLm.get(ortsLm[r.id]) === 1;

pruefe(`${REGIONEN_MIN}–${REGIONEN_MAX} Regionen (neue Karte)`,
  regionen.length >= REGIONEN_MIN && regionen.length <= REGIONEN_MAX, `${regionen.length}`);
pruefe(`${REICHE_MIN}–${REICHE_MAX} Reiche (neue Karte)`, reiche.length >= REICHE_MIN && reiche.length <= REICHE_MAX, `${reiche.length}`);

// Zusammenhang: Festland ab Hauptort hängt zusammen, jedes weitere Teilstück ist eine ganze Insel ohne Hauptort.
const orteJeTeil = new Map();
for (const r of regionen) if (r.zelle >= 0) orteJeTeil.set(ts.id[r.zelle], r.id);
const ortLmSet = new Set(ortsLm);
const exklaven = [];
const gesehen = new Set();
for (let z = 0; z < ts.id.length; z++) {
  const t = ts.id[z];
  if (t < 0 || gesehen.has(t)) continue;
  gesehen.add(t);
  if (orteJeTeil.has(t)) continue;
  const ganzeInsel = ts.groesse[t] === lm.groesse[lm.id[z]];
  if (!ganzeInsel || ortLmSet.has(lm.id[z])) {
    exklaven.push(`${regionen[karte.region[z]].name} ${ts.groesse[t]} von ${lm.groesse[lm.id[z]]} Zellen`);
  }
}
// WARUM „(neue Karte)“: Die Roh-Karte wächst 8er-verbunden ohne Diagonal-Regel und springt über Øresund,
// Bosporus/Dardanellen und Messina (gemessen Runde 1: Seeland, Thrakien, Sizilien).
pruefe('Region hängt ab Hauptort zusammen, Rest nur ganze Inseln ohne Hauptort (Diagonal-Regel, neue Karte)',
  regionen.length > 0 && exklaven.length === 0, exklaven.length ? `${exklaven.length}: ${exklaven.slice(0, 4).join('; ')}` : '');

// Nachbarschaft: gelistet ⇒ Landgrenze nach Diagonal-Regel; gerade Landgrenze ⇒ gelistet.
const ueberMeer = [];
const fehlend = [];
const grenze = new Set();
const gerade = new Set();
const B = karte.breite;
for (let z = 0; z < karte.region.length; z++) {
  const a = karte.region[z];
  if (!karte.land[z] || a < 0) continue;
  nachbarzellen(karte, z, (nz) => {
    const b = karte.region[nz];
    if (!karte.land[nz] || b < 0 || b === a) return;
    grenze.add(a * 1000 + b);
    const dx = Math.abs((nz % B) - (z % B));
    if (dx + Math.abs(Math.floor(nz / B) - Math.floor(z / B)) === 1) gerade.add(a * 1000 + b);
  });
}
for (const r of regionen) {
  for (const n of r.nachbarn) if (!grenze.has(r.id * 1000 + n)) ueberMeer.push(`${r.name}–${regionen[n].name}`);
}
for (const p of gerade) {
  const a = Math.floor(p / 1000);
  const b = p % 1000;
  if (!regionen[a].nachbarn.includes(b)) fehlend.push(`${regionen[a].name}–${regionen[b].name}`);
}
pruefe('Nachbarschaft ist symmetrisch', alleNichtLeer(regionen, (r) => r.nachbarn.every((n) => regionen[n].nachbarn.includes(r.id))));
pruefe('kein Nachbar ohne Landgrenze (Diagonal-Regel)', ueberMeer.length === 0, ueberMeer.slice(0, 4).join(', '));
pruefe('jede gerade Landgrenze ist als Nachbarschaft eingetragen', fehlend.length === 0, fehlend.slice(0, 4).join(', '));
const einsam = regionen.filter((r) => r.nachbarn.length === 0 && !istInsel(r)).map((r) => r.name);
pruefe('Regionen ohne Landnachbarn liegen allein auf einer Insel', regionen.length > 0 && einsam.length === 0, einsam.join(', '));

// Meerengen über Koordinaten (Protokoll Runde 1 Nr. 7)
const rBei = (lon, lat) => { const z = zelleBei(karte, lon, lat); return z >= 0 && karte.land[z] ? karte.region[z] : -1; };
const sevilla = rBei(-5.9, 37.4);
const tanger = rBei(-5.8, 35.8);
pruefe('Sevilla und Tanger liegen an Land in verschiedenen Regionen', sevilla >= 0 && tanger >= 0 && sevilla !== tanger);
pruefe('Straße von Gibraltar: Region bei Sevilla ist nicht Nachbar der Region bei Tanger',
  sevilla >= 0 && tanger >= 0 && !regionen[sevilla].nachbarn.includes(tanger));
pruefe('karte.meerengen ist eine Liste (neue Karte)', Array.isArray(karte.meerengen));

// Flächenverteilung
const flaechen = regionen.map((r) => r.flaeche);
const med = median(flaechen);
const inseln = regionen.filter(istInsel);
const festland = regionen.filter((r) => !istInsel(r));
const kleinste = (liste) => liste.reduce((m, r) => (m && m.flaeche <= r.flaeche ? m : r), null);
const kF = kleinste(festland);
const kI = kleinste(inseln);
const gr = regionen.reduce((m, r) => (m && m.flaeche >= r.flaeche ? m : r), null);
console.log(`Flächen (Zellen): Median ${med} (≈ ${Math.round(med * km2)} km²), Festland min ${kF?.name} ${kF?.flaeche}, ` +
  `Insel min ${kI?.name ?? '-'} ${kI?.flaeche ?? ''}, größte ${gr?.name} ${gr?.flaeche} (≈ ${Math.round((gr?.flaeche ?? 0) * km2)} km²)`);
console.log(`Insel-Regionen: ${inseln.map((r) => r.name).join(', ') || '-'}`);

pruefe(`kleinste Festland-Region ≥ ${FESTLAND_MIN_ZELLEN} Zellen`, kF !== null && kF.flaeche >= FESTLAND_MIN_ZELLEN, `${kF?.name} ${kF?.flaeche}`);
pruefe(`kleinste Insel-Region ≥ ${INSEL_MIN_ZELLEN} Zellen`, !kI || kI.flaeche >= INSEL_MIN_ZELLEN, kI ? `${kI.name} ${kI.flaeche}` : 'keine');
pruefe(`größte Region ≤ ${MAX_ZELLEN} Zellen (neue Karte)`, gr !== null && gr.flaeche <= MAX_ZELLEN, `${gr?.name} ${gr?.flaeche}`);
const rand = randRegionen(karte);
const gross = regionen.filter((r) => r.flaeche > GROSS_FAKTOR * med);
pruefe(`höchstens ${GROSS_MAX_ANZAHL} Regionen über dem ${GROSS_FAKTOR}-fachen Median`, gross.length <= GROSS_MAX_ANZAHL,
  `${gross.length}: ${gross.map((r) => `${r.name} ${r.flaeche}`).join(', ')}`);
const grossMitte = gross.filter((r) => !rand.has(r.id) && r.gelaende !== G.WUESTE && r.gelaende !== G.STEPPE);
pruefe(`Regionen über dem ${GROSS_FAKTOR}-fachen Median nur am Kartenrand oder in Wüste/Steppe (neue Karte)`,
  grossMitte.length === 0, grossMitte.map((r) => `${r.name} ${r.flaeche}`).join(', '));

bericht('karte-form');
