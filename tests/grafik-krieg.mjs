/**
 * grafik-krieg.mjs — Runde 6 (M3 Krieg) in der Grafik, mit three aber ohne WebGL: Belagerer-Stellplatz neben der Burg,
 *                    Gleiten beim Eintreffen, Feind- und Belagerungsringe im EINEN Ring-Mesh, Vorgabewerte.
 *
 * ZWECK:  Messgrößen „fertig“ des Bauauftrags Grafiker Runde 6:
 *         - Belagerer (`belagert` = r) steht auf einem Belagerer-Platz der Burg r: bei 150/700/5000 km ≥ 2 Burgbreiten
 *           von der Burgachse (nie von der Burg verdeckt) und ≥ 1,1 Burgbreiten von der Garnison, für ALLE Regionen.
 *         - Eintreffen: Naht 0 (Ende des Marschtags = Anfang des ersten Belagerungstags), am Tagesende auf dem Platz.
 *         - Ringe: Feind → Warnring, gewählt + Feind → zwei Ringe, belagerte Burg → ein Ring; Instanzfarbe stimmt.
 *         - Ohne `feind`/`belagert` (Sim noch alt) → wie Runde 5.
 * REGEL:  Protokoll Runde 6, Entscheidungen 1 + 10. Die Heer-Liste baut der Test in der Form von heereAnsicht; die
 *         Belagerungszelle kommt aus der Sim (belagerungsZelle in src/sim/krieg.js).
 * DEBUG:  `node tests/grafik-krieg.mjs`
 */
import * as THREE from 'three';
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { erstelleHoehenfeld } from '../src/grafik/hoehe.js';
import { erstelleHoldings, massstabBei } from '../src/grafik/holdings.js';
import { erstelleHeere } from '../src/grafik/heere.js';
import { RING_FARBEN, RING_GROESSE, ringKapazitaet } from '../src/grafik/heerringe.js';
import { belagerungsZelle as simBelagerungsZelle } from '../src/sim/krieg.js';
import { pruefe, bericht } from './hilfen.mjs';

const karte = erstelleKarte();
const feld = erstelleHoehenfeld(karte);
const orte = erstelleHoldings(karte, feld).orte;
const bild = { breite: 1280, hoehe: 760, kmJePx: 0.001 };
const ABSTAENDE = [150, 700, 5000];
const q = { x: 0, y: 0, z: 0 };

/**
 * Belagerungszelle der Sim (Entscheidung 1). WARUM nicht selbst gerechnet: Die eigene Kopie bis Runde 6 prüfte die
 * Nachbarn in anderer Reihenfolge (N, O, S, W statt O, W, S, N) und traf bei 97 von 100 Regionen eine andere Zelle
 * (Lead-Abnahme Runde 6).
 */
const belagerungsZelle = (r) => simBelagerungsZelle(karte, r);
const punkt = (c) => { const p = karte.zelleZuWelt(c); return [p.x, p.z]; };
/** Ein Eintrag wie heereAnsicht (stehend). */
const steht = (id, reich, ort, extra = {}) => ({ id, reich, staerke: 800, region: -1, lager: -1, zielZelle: -1,
  weg: ort, pfad: null, s0: 0, s1: 0, s2: 0, halte: [], ...extra });
const ringMesh = (heere) => heere.gruppe.children[2];

// ── Belagerer-Platz bei allen Regionen und Zoomstufen ─────
const heere = erstelleHeere(karte, feld, orte, bild);
let minBurg = Infinity; let minGarnison = Infinity; let regionen = 0;
for (const reg of karte.regionen) {
  const bz = belagerungsZelle(reg.id);
  if (bz < 0) continue;
  regionen++;
  heere.setze([
    steht(0, 1, punkt(bz), { lager: bz, belagert: reg.id, feind: true }),
    steht(1, 0, [orte[reg.id].x, orte[reg.id].z], { region: reg.id }),
  ]);
  for (const abstand of ABSTAENDE) {
    const s = massstabBei(abstand);
    heere.vorBild(abstand, 0);
    const b = { ...heere.lage(0, q) };
    const g = heere.lage(1, q);
    minBurg = Math.min(minBurg, Math.hypot(b.x - orte[reg.id].x, b.z - orte[reg.id].z) / s);
    minGarnison = Math.min(minGarnison, Math.hypot(b.x - g.x, b.z - g.z) / s);
  }
}
pruefe('alle Regionen haben eine Belagerungszelle (Testdaten)', regionen === karte.regionen.length, `${regionen}`);
pruefe('Belagerer ≥ 2 Burgbreiten von der Burgachse (nie verdeckt)', minBurg >= 2, `${minBurg.toFixed(2)} Burgbreiten`);
pruefe('Belagerer ≥ 1,1 Burgbreiten von der Garnison', minGarnison >= 1.1, `${minGarnison.toFixed(2)} Burgbreiten`);

// Zwei Belagerer derselben Burg stehen nicht aufeinander
const paris = karte.regionen.find((r) => r.ort === 'Paris') ?? karte.regionen[0];
const bzp = belagerungsZelle(paris.id);
heere.setze([steht(3, 1, punkt(bzp), { belagert: paris.id }), steht(4, 2, punkt(bzp), { belagert: paris.id })]);
heere.vorBild(700, 0);
const b3 = { ...heere.lage(3, q) }; const b4 = heere.lage(4, q);
pruefe('zwei Belagerer: getrennte Plätze', Math.hypot(b3.x - b4.x, b3.z - b4.z) / massstabBei(700) >= 1.1);

// ── Eintreffen: Marschtag endet auf der Belagerungszelle, am Folgetag gleitet die Figur zum Platz ─────
const ankunft = erstelleHeere(karte, feld, orte, bild);
const vor = bzp + (bzp - paris.zelle); // eine Zelle weiter weg in derselben Richtung (Weg des letzten Marschtags)
ankunft.setze([steht(7, 1, [...punkt(vor), ...punkt(bzp)], { pfad: [vor, bzp], s0: 0, s1: 1, s2: 1, feind: true })], 10);
ankunft.vorBild(700, 0); ankunft.vorBild(700, 1);
const endeMarsch = { ...ankunft.lage(7, q) };
ankunft.setze([steht(7, 1, punkt(bzp), { lager: bzp, belagert: paris.id, feind: true })], 11);
ankunft.vorBild(700, 0);
const anfang = { ...ankunft.lage(7, q) };
ankunft.vorBild(700, 0.5);
const mitte = { ...ankunft.lage(7, q) };
ankunft.vorBild(700, 1);
const endeTag = { ...ankunft.lage(7, q) };
heere.setze([steht(8, 1, punkt(bzp), { belagert: paris.id })]); heere.vorBild(700, 0);
const platz = heere.lage(8, q);
const naht = Math.hypot(anfang.x - endeMarsch.x, anfang.z - endeMarsch.z);
pruefe('Eintreffen: Naht 0 (Marschende = Anfang des Belagerungstags)', naht < 1e-3, `${naht.toFixed(4)} km`);
pruefe('Eintreffen: gleitet (Tagesmitte zwischen Zelle und Platz)',
  Math.hypot(mitte.x - anfang.x, mitte.z - anfang.z) > 0.1 && Math.hypot(mitte.x - platz.x, mitte.z - platz.z) > 0.1);
pruefe('Eintreffen: am Tagesende auf dem Belagerer-Platz', Math.hypot(endeTag.x - platz.x, endeTag.z - platz.z) < 1e-3);

// ── Ringe im EINEN Mesh ─────
const ringe = erstelleHeere(karte, feld, orte, bild);
const m = ringMesh(ringe);
pruefe('Ring-Kapazität: je Heer 2 + je Region 1 + 1 Burg-Auswahl (Runde 7)',
  ringKapazitaet(256, orte.length) === 2 * 256 + orte.length + 1 && m.instanceMatrix.count === ringKapazitaet(256, orte.length),
  `${m.instanceMatrix.count}`);
pruefe('Instanzfarbe schon vor dem ersten Bild (kein Shader-Neubau)', !!m.instanceColor);
const warn = new THREE.Color(RING_FARBEN.feind);
const farbeVon = (i) => ({ equals: (c) => Math.abs(m.instanceColor.array[3 * i] - c.r) + Math.abs(m.instanceColor.array[3 * i + 1] - c.g) + Math.abs(m.instanceColor.array[3 * i + 2] - c.b) < 1e-5 });
ringe.setze([
  steht(1, 0, [orte[0].x, orte[0].z], { region: 0 }),
  steht(2, 1, punkt(bzp), { feind: true }),
  steht(3, 1, [orte[2].x, orte[2].z], { region: 2, feind: true }),
]);
ringe.waehle([1, 3]);
ringe.vorBild(700, 0);
pruefe('gewählt 2 + Feind 2 → 4 Ringe (Feind gewählt: beide)', ringe.info().ringe === 4 && m.count === 4, `${ringe.info().ringe}`);
const warnZahl = [0, 1, 2, 3].filter((i) => farbeVon(i).equals(warn)).length;
pruefe('zwei Ringe in Warnfarbe, zwei weiß', warnZahl === 2, `${warnZahl}`);
const belagerungen = new Int16Array(orte.length).fill(-1);
belagerungen[paris.id] = 1; belagerungen[5] = 2;
ringe.setzeBelagerungen(belagerungen);
ringe.vorBild(700, 0);
pruefe('zwei belagerte Burgen → +2 Ringe in Warnfarbe', m.count === 6 && farbeVon(4).equals(warn) && farbeVon(5).equals(warn));
pruefe('info().belagert nennt die Regionen', ringe.info().belagert.join() === [paris.id, 5].sort((a, b) => a - b).join());
ringe.setzeBelagerungen(null);
ringe.waehle([]);
ringe.vorBild(700, 0);
pruefe('keine Belagerung, keine Auswahl → nur die 2 Feindringe', m.count === 2 && farbeVon(0).equals(warn));

// ── Burg-Auswahl (Runde 7, Entscheidung 8): weißer Ring 1,9; belagert → Warnring außen; gleiche ID schreibt nichts ─────
const burg = erstelleHeere(karte, feld, orte, bild);
const bm = ringMesh(burg);
const weiss = new THREE.Color(RING_FARBEN.auswahl);
const farbeIn = (i) => new THREE.Color().fromArray(bm.instanceColor.array, 3 * i);
const skalaIn = (i) => new THREE.Matrix4().fromArray(bm.instanceMatrix.array, 16 * i).getMaxScaleOnAxis() / massstabBei(700);
const nah = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 1e-5;
burg.setze([]);
burg.waehleBurg(paris.id);
burg.vorBild(700, 0);
pruefe('gewählte Burg → 1 weißer Ring, 1,9 Burgbreiten', bm.count === 1 && nah(farbeIn(0), weiss) && Math.abs(skalaIn(0) - RING_GROESSE.burg) < 1e-3,
  `${bm.count} Ringe, ${skalaIn(0).toFixed(3)}`);
pruefe('Ring liegt auf der Burg', Math.hypot(bm.instanceMatrix.array[12] - orte[paris.id].x, bm.instanceMatrix.array[14] - orte[paris.id].z) < 1e-3);
const nurParis = new Int16Array(orte.length).fill(-1);
nurParis[paris.id] = 1;
burg.setzeBelagerungen(nurParis);
burg.vorBild(700, 0);
pruefe('gewählt + belagert → Warnring außen (2,5) + weißer Ring (1,9)',
  bm.count === 2 && nah(farbeIn(0), warn) && Math.abs(skalaIn(0) - RING_GROESSE.burgAussen) < 1e-3
  && nah(farbeIn(1), weiss) && Math.abs(skalaIn(1) - RING_GROESSE.burg) < 1e-3, `${skalaIn(0).toFixed(3)} / ${skalaIn(1).toFixed(3)}`);
pruefe('Bänder überlappen nicht (Warnband innen > weißes Band außen)', 0.5 * RING_GROESSE.burgAussen > 0.64 * RING_GROESSE.burg);
// Gleiche ID wie jedes Bild aus main.js → keine neuen Matrizen (needsUpdate-Version bleibt gleich)
const version = bm.instanceMatrix.version;
for (let k = 0; k < 5; k++) { burg.waehleBurg(paris.id); burg.vorBild(700, 0); }
pruefe('waehleBurg mit gleicher ID schreibt nichts neu', bm.instanceMatrix.version === version, `${bm.instanceMatrix.version - version}×`);
burg.waehleBurg(5);
burg.vorBild(700, 0);
pruefe('neue ID schreibt neu: Paris nur noch Warnring 1,9, Region 5 weiß',
  bm.instanceMatrix.version > version && bm.count === 2 && Math.abs(skalaIn(0) - RING_GROESSE.burg) < 1e-3 && nah(farbeIn(1), weiss));
burg.waehleBurg(-1);
burg.vorBild(700, 0);
pruefe('keine Auswahl → nur der Belagerungsring', bm.count === 1 && burg.info().burgRing === -1);

// ── Vorgabewerte: alte Liste ohne feind/belagert → wie Runde 5 ─────
const alt = erstelleHeere(karte, feld, orte, bild);
alt.setze([steht(1, 0, punkt(bzp), { lager: bzp })]);
alt.vorBild(700, 0);
const l = alt.lage(1, q);
const zelle = karte.zelleZuWelt(bzp);
pruefe('ohne belagert: Lager genau auf seiner Zellmitte', Math.hypot(l.x - zelle.x, l.z - zelle.z) < 1e-3);
pruefe('ohne feind: kein Ring', alt.info().ringe === 0 && alt.info().feinde === 0);

bericht('grafik-krieg');
