/**
 * grafik-heerkurven.mjs — Lauf über 150 Tage mit echten Märschen: Figur auf der geglätteten Kurve (heere.js +
 *                         heerkurven.js mit three, aber ohne WebGL), Naht, Tempo, Anhängen, Budget, Rahmenauswahl.
 *
 * ZWECK:  Prüft die Messgrößen „fertig“ des Bauauftrags Runde 5: Naht am Tageswechsel 0 km (Lage bei Anteil 1 =
 *         Lage am Folgetag bei 0), Figur–Linie < 0,01 km (gezeichneter Fuß auf der gemerkten Kurve), kein Sprung beim
 *         Strg-Anhängen (Erbe + Übergang), glattes Tempo über die Tagesgrenze (Bildschritt-Verhältnis), Budget beim
 *         Start (Zellweg der Sim, später Kurve), heereImRechteck (Bildpunkte der Kamera).
 * REGEL:  Protokoll Runde 5, Entscheidungen 1 + 2. Spielstand nur über befehl() und tick().
 * DEBUG:  `node tests/grafik-heerkurven.mjs`
 */
import * as THREE from 'three';
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { heereAnsicht, heereDesReichs } from '../src/sim/abfragen-heere.js';
import { erstelleHoehenfeld } from '../src/grafik/hoehe.js';
import { erstelleHoldings } from '../src/grafik/holdings.js';
import { erstelleHeere } from '../src/grafik/heere.js';
import { erstelleHeerkurven } from '../src/grafik/heerkurven.js';
import { abstandZuStrecke } from '../src/kern/mathe.js';
import { pruefe, bericht } from './hilfen.mjs';

const TAGE = 150;
/** Bilder je Tag in der Messung (Tagesanteile k / BILDER). */
const BILDER = 8;
const ABSTAND = 700; // km Kameraabstand (Maßstab der Figuren)
const NAHT_KM = 0.01;
const LINIE_KM = 0.01;
/** Begehbar-Maske ohne Krieg (wie die Sim: 1 = eigenes Land) — Zeile eines Reichs für heerkurven (Runde 6). */
const maskeEigen = (zz, r) => Uint8Array.from(zz.besitz, (b) => (b === r ? 1 : 0));

const karte = erstelleKarte();
const feld = erstelleHoehenfeld(karte);
const orte = erstelleHoldings(karte, feld).orte;
const bild = { breite: 1280, hoehe: 760, kmJePx: 0.001 };

/** Märsche: je Reich das Startheer zur fernsten eigenen Region (lange Wege über Land und See). */
function starte(z) {
  let n = 0;
  for (let r = 0; r < z.reiche.length; r++) {
    const heer = heereDesReichs(z, r)[0];
    if (heer === undefined) continue;
    const h = z.reiche[r].hauptstadt;
    const hz = karte.zelleZuWelt(karte.regionen[h].zelle);
    let ziel = -1; let weit = 0;
    for (const reg of karte.regionen) {
      if (z.besitz[reg.id] !== r) continue;
      const p = karte.zelleZuWelt(reg.zelle);
      const d = Math.hypot(p.x - hz.x, p.z - hz.z);
      if (d > weit) { weit = d; ziel = reg.zelle; }
    }
    if (ziel >= 0 && befehl(z, karte, { art: 'MARSCHIEREN', reich: r, heer, zelle: ziel }).ok) n++;
  }
  return n;
}

/** Abstand eines Punkts zur Kurve (Polylinie der Stützstellen). */
function abstandZurKurve(k, x, zz) {
  let d = Infinity;
  for (let j = 1; j < k.n; j++) d = Math.min(d, abstandZuStrecke(x, zz, k.x[j - 1], k.z[j - 1], k.x[j], k.z[j]));
  return d;
}

const z = neuerZustand(karte, 0);
const maersche = starte(z);
pruefe('genug Märsche gestartet', maersche >= 15, `${maersche}`);
const kurven = erstelleHeerkurven(karte, (r) => maskeEigen(z, r), Infinity);
const heere = erstelleHeere(karte, feld, orte, bild);
const q = { x: 0, y: 0, z: 0 };
let naht = 0; let linie = 0; let linieN = 0; let angehaengt = 0; let anhangSprung = 0;
/** Bildschritt-Verhältnis an Tagesgrenzen: glatt (gemessen) und fest (Tagesstrecken-Verhältnis) */
const grenzGlatt = []; const grenzFest = [];
/** je Heer: Lage am Tagesende (Anteil 1), letzter Bildschritt (km) */
const ende = new Map(); const schrittVor = new Map();
for (let tag = 0; tag < TAGE; tag++) {
  const liste = heereAnsicht(z, karte);
  kurven.setze(liste);
  heere.setze(liste, z.tag, kurven);
  heere.vorBild(ABSTAND, 0);
  for (const h of liste) {
    const l = heere.lage(h.id, q);
    if (!l) continue;
    const e = ende.get(h.id);
    if (e) naht = Math.max(naht, Math.hypot(e.x - l.x, e.z - l.z));
  }
  const vor = new Map(liste.map((h) => [h.id, heere.lage(h.id, { x: 0, y: 0, z: 0 })]));
  for (let b = 1; b <= BILDER; b++) {
    heere.vorBild(ABSTAND, b / BILDER);
    for (const h of liste) {
      const l = heere.lage(h.id, q); const v = vor.get(h.id);
      if (!l || !v) continue;
      const schritt = Math.hypot(l.x - v.x, l.z - v.z);
      // Tempo über die Tagesgrenze: erster Bildschritt heute gegen letzten gestern (nur mitten im Marsch)
      const s = schrittVor.get(h.id);
      if (b === 1 && s && s.schritt > 0.2 && schritt > 0.2 && h.s0 > 1 && h.s2 < h.pfad.length - 2 && s.tag === tag - 1) {
        const glatt = Math.max(schritt / s.schritt, s.schritt / schritt);
        const heute = kurven.laengen(h, { tag: 0, morgen: 0 }).tag;
        // Partnerprobe: mit festem Tempo je Tag wäre der Sprung = Verhältnis der Tagesstrecken
        if (heute > 0 && s.laenge > 0) { grenzGlatt.push(glatt); grenzFest.push(Math.max(heute / s.laenge, s.laenge / heute)); }
      }
      if (b === BILDER && h.pfad) schrittVor.set(h.id, { schritt, tag, laenge: kurven.laengen(h, { tag: 0, morgen: 0 }).tag });
      v.x = l.x; v.z = l.z;
      const k = h.pfad ? kurven.kurve(h.id) : null;
      if (k && h.s0 > 1 && h.s1 < h.pfad.length - 2) { linie = Math.max(linie, abstandZurKurve(k, l.x, l.z)); linieN++; }
    }
  }
  for (const h of liste) { const l = heere.lage(h.id, q); if (l) ende.set(h.id, { x: l.x, z: l.z }); else ende.delete(h.id); }
  // Strg-Anhängen mitten am Tag (Anteil 0,5): ein Heer im Marsch bekommt einen Halt dazu → kein Sprung
  if (tag % 15 === 10) {
    const h = liste.find((x) => x.pfad && x.s1 < x.pfad.length - 10 && x.region < 0);
    if (h) {
      heere.vorBild(ABSTAND, 0.5);
      const a = { ...heere.lage(h.id, q) };
      const r = z.heere.find((x) => x.id === h.id).reich;
      const ziel = karte.regionen[z.reiche[r].hauptstadt].zelle;
      if (befehl(z, karte, { art: 'MARSCHIEREN', reich: r, heer: h.id, zelle: ziel, anhaengen: true }).ok) {
        const neu = heereAnsicht(z, karte);
        kurven.setze(neu);
        heere.setze(neu, z.tag, kurven);
        heere.vorBild(ABSTAND, 0.5);
        const b = heere.lage(h.id, q);
        anhangSprung = Math.max(anhangSprung, Math.hypot(a.x - b.x, a.z - b.z));
        angehaengt++;
        heere.vorBild(ABSTAND, 1);
        const l = heere.lage(h.id, q); ende.set(h.id, { x: l.x, z: l.z });
      }
    }
  }
  tick(z, karte);
}
pruefe(`Naht am Tageswechsel < ${NAHT_KM} km (${TAGE} Tage)`, naht < NAHT_KM, `${naht.toExponential(2)} km`);
pruefe(`Figur–Linie < ${LINIE_KM} km`, linie < LINIE_KM && linieN > 1000, `${linie.toExponential(2)} km · ${linieN} Lagen`);
pruefe('Strg-Anhängen: kein Sprung', anhangSprung < NAHT_KM && angehaengt >= 2, `${anhangSprung.toExponential(2)} km · ${angehaengt}×`);
const quantil = (a, f) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(f * a.length))];
const [g90, gMax, f90, fMax] = [quantil(grenzGlatt, 0.9), quantil(grenzGlatt, 1), quantil(grenzFest, 0.9), quantil(grenzFest, 1)];
console.log(`  Tempo an Tagesgrenzen: glatt p90 × ${g90.toFixed(3)} max × ${gMax.toFixed(2)} · fest p90 × ${f90.toFixed(3)} max × ${fMax.toFixed(2)} (${grenzGlatt.length})`);
pruefe('Tempo über die Tagesgrenze glatt: p90 ≤ × 1,1 (8 Bilder je Tag)', g90 <= 1.1 && grenzGlatt.length > 100, `× ${g90.toFixed(3)}`);
pruefe('Partnerprobe: glatt besser als festes Tempo je Tag', gMax < fMax && g90 < f90);

// ── Budget beim Start: erst Zellweg, nach nachholen() die Kurve ─────
const z2 = neuerZustand(karte, 0);
starte(z2);
const knapp = erstelleHeerkurven(karte, (r) => maskeEigen(z2, r), 50);
const liste2 = heereAnsicht(z2, karte);
knapp.setze(liste2);
const offen = knapp.info().offen;
pruefe('Budget: nicht alle Kurven sofort', offen > 0, `${offen} offen`);
let bilder = 0;
while (knapp.nachholen() > 0 && bilder < 1000) bilder++;
pruefe('Budget: nach einigen Bildern alle fertig', knapp.info().offen === 0 && bilder > 0, `${bilder} Bilder`);
const ohne = liste2.find((h) => h.pfad);
pruefe('Kurve sofort für die gewählte Route', knapp.kurve(ohne.id, true) !== null);

// ── heereImRechteck ─────
const kamera = new THREE.PerspectiveCamera(40, bild.breite / bild.hoehe, 1, 20000);
const liste3 = heereAnsicht(z2, karte);
heere.setze(liste3, z2.tag, knapp);
heere.vorBild(ABSTAND, 0);
const ziel = heere.lage(liste3[0].id, { x: 0, y: 0, z: 0 });
kamera.position.set(ziel.x, ziel.y + 500, ziel.z + 400);
kamera.lookAt(ziel.x, ziel.y, ziel.z);
kamera.updateMatrixWorld();
const mitte = { x0: bild.breite / 2 - 10, y0: bild.hoehe / 2 - 10, x1: bild.breite / 2 + 10, y1: bild.hoehe / 2 + 10 };
pruefe('Rahmen um die Bildmitte trifft das Heer dort', heere.imRechteck(kamera, mitte).includes(liste3[0].id));
pruefe('Rahmen in der Ecke trifft es nicht', !heere.imRechteck(kamera, { x0: 0, y0: 0, x1: 20, y1: 20 }).includes(liste3[0].id));
pruefe('Rahmen verkehrt herum gezogen = gleich', heere.imRechteck(kamera, { x0: mitte.x1, y0: mitte.y1, x1: mitte.x0, y1: mitte.y0 }).includes(liste3[0].id));
const t0 = performance.now();
for (let i = 0; i < 1000; i++) heere.imRechteck(kamera, mitte);
const us = (performance.now() - t0);
pruefe('heereImRechteck schnell (< 50 µs)', us < 50, `${us.toFixed(1)} µs je Aufruf`);

// ── Mehrere Ringe ─────
heere.waehle(liste3.slice(0, 3).map((h) => h.id));
heere.vorBild(ABSTAND, 0.1);
pruefe('drei gewählte Heere → drei Ringe', heere.info().ringe === 3, `${heere.info().ringe}`);
heere.waehle([]);
heere.vorBild(ABSTAND, 0.2);
pruefe('keine Auswahl → keine Ringe', heere.info().ringe === 0);

bericht('grafik-heerkurven');
