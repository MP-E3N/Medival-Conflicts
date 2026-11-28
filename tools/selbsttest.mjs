/**
 * selbsttest.mjs — prüft den Regel-Prüfer selbst: absichtlich falsche Beispiele müssen anschlagen,
 * saubere Beispiele dürfen es nicht.
 *
 * ZWECK:   Schutz gegen „falsch grün“ (Probefahrt R1) und gegen Fehlalarme (Kommentare, Texte, CRLF).
 *          Läuft bei jedem `npm run regeln` mit; `--selbsttest` zeigt jeden Fall einzeln.
 * LIEFERT: selbsttest() → [{ name, ok, info }]
 * REGEL:   Jede neue Regel in tools/regeln.mjs bekommt hier mindestens einen falschen und einen sauberen Fall —
 *          ebenso die Laufzeitgrenze der Tests (tools/laufzeit.mjs, Fälle LAUFZEIT_FAELLE).
 * DEBUG:   `node tools/regelpruefer.mjs --selbsttest`
 */
import { REGELN, bereiteVor } from './regeln.mjs';
import { laufzeitBefunde } from './laufzeit.mjs';

const KOPF = '/**\n * beispiel.js — Fall für den Selbsttest.\n *\n * ZWECK: zeigt eine Regel.\n */\n';
const zeilen = (n, inhalt = (i) => `export const W${i} = ${i};`) => Array.from({ length: n }, (_, i) => inhalt(i)).join('\n');
const funktion = (name, n) => `function ${name}() {\n${zeilen(n, (i) => `  const a${i} = ${i % 2};`)}\n}\n`;

/** [Beschreibung, Pfad, Inhalt, erwartete Regel-IDs] — leere Liste = es darf nichts anschlagen. */
const FAELLE = [
  // ── absichtlich falsch: muss anschlagen ─────
  ['Math.random in sim', 'src/sim/a.js', `${KOPF}export const wurf = () => Math.random();\n`, ['reinApi']],
  ['document in sim', 'src/sim/b.js', `${KOPF}document.title = 'x';\n`, ['reinApi']],
  ['Date.now in sim', 'src/sim/c.js', `${KOPF}export const jetzt = () => Date.now();\n`, ['reinApi']],
  ['performance in kern (kern gilt wie sim)', 'src/kern/d.js', `${KOPF}export const t = () => performance.now();\n`, ['reinApi']],
  ['three in sim', 'src/sim/e.js', `${KOPF}import * as THREE from 'three';\nexport const v = THREE;\n`, ['reinImport']],
  ['Import aus grafik/ in sim', 'src/sim/f.js', `${KOPF}import { x } from '../grafik/kartenansicht.js';\nexport { x };\n`, ['reinImport']],
  ['kern importiert aus sim', 'src/kern/g.js', `${KOPF}import { tick } from '../sim/tick.js';\nexport { tick };\n`, ['reinImport']],
  ['Oberfläche schreibt Spielstand', 'src/ui/h.js', `${KOPF}export function f(zustand) { zustand.tag = 5; }\n`, ['nurLesen']],
  ['Grafik schreibt Karte', 'src/grafik/i.js', `${KOPF}export function f(karte) { karte.region[3] += 1; }\n`, ['nurLesen']],
  ['Oberfläche push in Spielstand', 'src/ui/j.js', `${KOPF}export function f(zustand) { zustand.besitz.push(1); }\n`, ['nurLesen']],
  ['sim-System schreibt Karte', 'src/sim/k.js', `${KOPF}export function f(karte) { karte.land[0] = 0; }\n`, ['nurLesen']],
  ['Oberfläche schreibt Spielstand über Kurznamen z', 'src/ui/ah.js', `${KOPF}export function f(z) { z.tag = 5; }\n`, ['nurLesen']],
  ['Oberfläche push/++ über Kurznamen z', 'src/ui/ai.js', `${KOPF}export function f(z, h) { z.heere.push(h); z.reiche[0].stand++; }\n`, ['nurLesen']],
  ['Karte importiert Spielwerte (data/wirtschaft.js)', 'src/sim/karte/al.js',
    `${KOPF}import { STAEDTE } from '../../../data/wirtschaft.js';\nexport { STAEDTE };\n`, ['karteImport']],
  ['Karte importiert Spielregeln aus sim/', 'src/sim/karte/am.js', `${KOPF}import { lageDerKarte } from '../lage.js';\nexport { lageDerKarte };\n`, ['karteImport']],
  ['kein Dateikopf in src', 'src/sim/l.js', 'export const a = 0;\n', ['kopf']],
  ['Kopf ohne ZWECK', 'src/ui/m.js', '/**\n * m.js — ohne Pflichtfeld.\n */\nexport const a = 0;\n', ['kopf']],
  ['kein Dateikopf in data', 'data/n.js', 'export const A = 0;\n', ['kopfRest']],
  ['BOM', 'src/sim/o.js', `﻿${KOPF}export const a = 0;\n`, ['bom']],
  ['401 Zeilen', 'src/ui/p.js', `${KOPF}${zeilen(396)}\n`, ['groesseHart']],
  ['301 Zeilen', 'src/ui/q.js', `${KOPF}${zeilen(296)}\n`, ['groesseZiel']],
  ['Funktion mit 55 Zeilen', 'src/ui/r.js', `${KOPF}${funktion('zuLang', 53)}`, ['funktion']],
  ['nackte Zahl in sim', 'src/sim/s.js', `${KOPF}export const lang = (tage) => tage > 30;\n`, ['zahlen']],
  ['Geländekennzahl als Zahl', 'src/grafik/t.js', `${KOPF}export const berg = (karte, i) => karte.gelaende[i] === 4;\n`, ['kennzahl']],
  ['console.log in src', 'src/ui/u.js', `${KOPF}export const f = () => console.log('x');\n`, ['konsole']],
  ['neues Objekt in aktualisiere()', 'src/grafik/ad.js',
    `${KOPF}export function erstelleX(THREE) {\n  return {\n    aktualisiere(p) { const v = new THREE.Vector3(); v.copy(p); },\n  };\n}\n`, ['jeBild']],
  ['innerHTML in vorBild()', 'src/ui/ae.js', `${KOPF}export function erstelleY(el) {\n  return { vorBild() { el.innerHTML = '<b>x</b>'; } };\n}\n`, ['jeBild']],
  ['Gold += außerhalb der Kasse', 'src/sim/wirtschaft.js', `${KOPF}export const f = (r, betrag) => { r.gold += betrag; };\n`, ['goldNurKasse']],
  ['Gold = über Liste außerhalb der Kasse', 'src/sim/befehle.js', `${KOPF}export function f(zustand, r) { zustand.reiche[r].gold = 0; }\n`, ['goldNurKasse']],
  ["Gold ['gold'] -= außerhalb der Kasse", 'src/sim/bau.js', `${KOPF}export const f = (r, k) => { r['gold'] -= k; };\n`, ['goldNurKasse']],
  ['Gold ++ / -- außerhalb der Kasse', 'src/sim/fest.js', `${KOPF}export const f = (r) => { ++r.gold; r.gold--; };\n`, ['goldNurKasse']],
  // ── sauber: darf NICHT anschlagen (Fehlalarm-Schutz) ─────
  ['Verbotenes nur in Kommentar, Text, Vorlage, Regex', 'src/sim/v.js',
    `${KOPF}// kein document, kein window, kein Math.random\n/* Date und performance nur im Kommentar */\n`
    + "export const a = 'window';\nexport const b = `document ${a} Date`;\nexport const c = /'\"Date/g;\n", []],
  ['CRLF-Zeilenenden, 300 Zeilen', 'src/ui/w.js', `${KOPF}${zeilen(295)}\n`.replace(/\n/g, '\r\n'), []],
  ['Daten mit vielen Zahlen', 'data/x.js', `${KOPF}export const WERTE = { tage: 30, gold: 125.5 };\nexport const liste = [3, 7, 11];\n`, []],
  ['sim: benannte Konstante, Kommentar, Geometrie', 'src/sim/y.js',
    `${KOPF}const TAGE_PRO_MONAT = 30;\nexport const m = (t) => t / TAGE_PRO_MONAT; // Monate\nexport const h = (a, b) => (a + b) / 2 + 0.5 - 1;\n`, []],
  ['kern: Import aus kern, Hash-Konstanten', 'src/kern/z.js',
    `${KOPF}import { klemme } from './mathe.js';\nexport const h = (x) => klemme(Math.imul(x, 0x85ebca6b) >>> 13, 0, 9);\n`, []],
  ['Oberfläche liest z; Koordinate p.z und eigene Variable dürfen geschrieben werden', 'src/ui/aj.js',
    `${KOPF}export function f(z, p) { let n = z.tag; p.z = z.besitz[0]; n += 1; return z.reiche[n] === p; }\n`, []],
  ['Grafik: z als eigenes Datenfeld (Kurzname gilt nur in ui/)', 'src/grafik/ak.js', `${KOPF}export function f(z, i) { z[4 * i] = 1; }\n`, []],
  ['Karte importiert Kartendaten, Geodaten, kern und sich selbst', 'src/sim/karte/an.js',
    `${KOPF}import { G } from '../../../data/gelaende.js';\nimport { LAND_GEO } from '../../../data/geo/land.js';\n`
    + "import { Haufen } from '../../kern/haufen.js';\nimport { erstelleGitter } from './gitter.js';\nexport { G, LAND_GEO, Haufen, erstelleGitter };\n", []],
  ['sim/ außerhalb der Karte darf Spielwerte importieren', 'src/sim/ao.js',
    `${KOPF}import { STAEDTE } from '../../data/wirtschaft.js';\nimport { lageDerKarte } from './lage.js';\nexport { STAEDTE, lageDerKarte };\n`, []],
  ['Lesen und Vergleichen ist kein Schreiben', 'src/ui/aa.js',
    `${KOPF}export const f = (zustand, karte, i) => zustand.besitz[i] === karte.regionen[0].reich && karte.land[i] <= 0;\n`, []],
  ['Fabrik mit kurzen Methoden ist nicht zu lang', 'src/grafik/ab.js',
    `${KOPF}export function erstelleX() {\n  const a = 1;\n  return {\n${zeilen(60, (i) => `    m${i}() { return a + ${i % 2}; },`)}\n  };\n}\n`, []],
  ['Vorlage mit Objekt im ${…}', 'src/ui/ac.js', `${KOPF}export function f(n) {\n  return \`Wert \${ { a: n }.a } Ende\`;\n}\n`, []],
  ['Kasse darf Gold buchen', 'src/sim/kasse.js', `${KOPF}export function buche(r, betrag) { r.gold += betrag; r.gold -= 0; }\n`, []],
  ['Gold lesen, vergleichen, als Startwert im Literal', 'src/sim/zustand.js',
    `${KOPF}export const neu = (g) => ({ gold: g, goldZiel: 0 });\nexport const genug = (r, k) => r.gold >= k && r.gold !== 0 && r.gold <= k;\n`, []],
  ['Oberfläche zeigt Gold an', 'src/ui/ag.js', `${KOPF}export const t = (r, goldText) => goldText(r.gold) + r['gold'];\n`, []],
  ['neues Objekt im Bild-Helfer lagenSchreiben()', 'src/grafik/ap.js',
    `${KOPF}export function erstelleH(THREE, n) {\n  function lagenSchreiben() { for (let i = 0; i < n; i++) { const m = new THREE.Matrix4(); m.identity(); } }\n  return { vorBild() { lagenSchreiben(); } };\n}\n`, ['jeBild']],
  ['Bild-Helfer punktAufWeg() schreibt ins übergebene ziel', 'src/grafik/aq.js',
    `${KOPF}export function punktAufWeg(puffer, ziel) {\n  ziel.x = puffer[0];\n  ziel.z = puffer[1];\n  return ziel;\n}\n`, []],
  ['Vorlage beim Aufbau, Wiederverwendung je Bild, throw new Error', 'src/grafik/af.js',
    `${KOPF}export function erstelleZ(THREE) {\n  const v = new THREE.Vector3();\n  return { update(x) { if (x < 0) throw new Error('x'); v.set(x, 0, 0); } };\n}\n`, []],
];

/** Laufzeitgrenze (tools/laufzeit.mjs): [Beschreibung, Zeiten je Datei in ms, erwartete Warnungen, erwartete Fehler] */
const dateien = (...ms) => ms.map((wert, i) => ({ datei: `tests/t${i}.mjs`, ms: wert }));
const LAUFZEIT_FAELLE = [
  ['Laufzeit: eine Datei über 1 s → eine WARNUNG', dateien(1001, 200), 1, 0],
  ['Laufzeit: gesamt über 10 s → FEHLER (keine Datei über 1 s)', dateien(...new Array(11).fill(950)), 0, 1],
  ['Laufzeit: alles schnell → nichts', dateien(300, 999, 120), 0, 0],
  ['Laufzeit: genau an den Grenzen (1 s je Datei, 10 s gesamt) → nichts', dateien(...new Array(10).fill(1000)), 0, 0],
];

/** @returns {{ name: string, ok: boolean, info: string }[]} */
export function selbsttest() {
  const regeln = FAELLE.map(([name, pfad, inhalt, erwartet]) => {
    const datei = bereiteVor(pfad, inhalt);
    const gefunden = REGELN.filter((r) => r.gilt(pfad) && r.pruefe(datei).length > 0).map((r) => r.id);
    const ok = gefunden.length === erwartet.length && erwartet.every((id) => gefunden.includes(id));
    return { name, ok, info: ok ? '' : `erwartet [${erwartet.join(', ')}], gefunden [${gefunden.join(', ')}]` };
  });
  const laufzeit = LAUFZEIT_FAELLE.map(([name, zeiten, warnungen, fehler]) => {
    const b = laufzeitBefunde(zeiten);
    const ok = b.warnungen.length === warnungen && b.fehler.length === fehler;
    return { name, ok, info: ok ? '' : `erwartet ${warnungen} Warnung(en) / ${fehler} Fehler, gefunden ${b.warnungen.length} / ${b.fehler.length}` };
  });
  return [...regeln, ...laufzeit];
}
