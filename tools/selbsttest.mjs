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
  ['Feld-Besitz: besitz[karte.region[c]] = außerhalb besitz.js', 'src/sim/belagerung.js',
    `${KOPF}export function f(zustand, karte, c, r) { zustand.besitz[karte.region[c]] = r; }\n`, ['feldBesitzer']],
  ["Feld-Besitz: ['besitz'][r] = und besitz.fill außerhalb besitz.js", 'src/sim/fa.js',
    `${KOPF}export function f(z, r) { z['besitz'][r] = r; z.besitz.fill(0); }\n`, ['feldBesitzer']],
  ['Feld-Besitz: meldungen.push außerhalb meldungen.js', 'src/sim/schlacht.js',
    `${KOPF}export function f(zustand, m) { zustand.meldungen.push(m); }\n`, ['feldBesitzer']],
  ['Feld-Besitz: ++naechsteMeldungNr außerhalb meldungen.js', 'src/sim/fb.js', `${KOPF}export const f = (z) => ++z.naechsteMeldungNr;\n`, ['feldBesitzer']],
  ['Feld-Besitz: kriege[0].seitTag = und waffenruhe.splice außerhalb krieg.js', 'src/sim/befehle-krieg.js',
    `${KOPF}export function f(zustand, t) { zustand.kriege[0].seitTag = t; zustand.waffenruhe.splice(0, 1); }\n`, ['feldBesitzer']],
  ['Feld-Besitz: zufall ersetzt außerhalb zustand.js', 'src/sim/tick.js', `${KOPF}export function f(zustand) { zustand.zufall = { stand: 1 }; }\n`, ['feldBesitzer']],
  ['Zufall in einer Abfrage', 'src/sim/abfragen-krieg.js',
    `${KOPF}import { zufallZahl } from '../kern/zufall.js';\nexport const f = (zustand) => zufallZahl(zustand.zufall);\n`, ['zufallNurTick']],
  ['Zufall in einer Befehlsprüfung', 'src/sim/befehle-krieg.js', `${KOPF}export const f = (z, a, b, zufallGanz) => zufallGanz(z.zufall, a, b);\n`, ['zufallNurTick']],
  ['erstelleZufall in einem Sim-System', 'src/sim/schlacht.js', `${KOPF}export const f = (w, erstelleZufall) => erstelleZufall(w);\n`, ['zufallNurTick']],
  ['Oberfläche zieht aus dem Spielstand', 'src/ui/ar.js', `${KOPF}export const f = (z, zufallZahl) => zufallZahl(z.zufall);\n`, ['zufallNurTick']],
  ['Grafik zieht aus spiel.zustand.zufall', 'src/grafik/as.js', `${KOPF}export const f = (spiel, zufallZahl) => zufallZahl(spiel.zustand.zufall);\n`, ['zufallNurTick']],
  ['Importkreis: Datei importiert sich selbst', 'src/sim/at.js', `${KOPF}import { a } from './at.js';\nexport const b = a;\n`, ['keinKreis']],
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
  ['Feld-Besitz: Besitzer-Dateien dürfen schreiben', 'src/sim/besitz.js', `${KOPF}export function f(zustand, r) { zustand.besitz[r] = r; }\n`, []],
  ['Feld-Besitz: meldungen.js schreibt Meldungen und Zähler', 'src/sim/meldungen.js',
    `${KOPF}export function melde(zustand, m) { zustand.meldungen.push(m); zustand.naechsteMeldungNr += 1; zustand.meldungen.splice(0, 1); }\n`, []],
  ['Feld-Besitz: krieg.js schreibt Kriege und Waffenruhe', 'src/sim/krieg.js',
    `${KOPF}export function f(zustand, k) { zustand.kriege.push(k); zustand.waffenruhe = []; }\n`, []],
  ['Feld-Besitz: zustand.js legt den Zufall an, Literale überall', 'src/sim/zustand.js',
    `${KOPF}export function f(zustand, s, erstelleZufall) { zustand.zufall = erstelleZufall(s); return { besitz: [], kriege: [] }; }\n`, []],
  ['Feld-Besitz: lesen, vergleichen, eigene Variable', 'src/sim/au.js',
    `${KOPF}export function f(zustand, r, neu) {\n  let besitz = neu.besitz;\n  besitz = [];\n`
    + '  return zustand.besitz[r] === r && zustand.kriege.length >= 1 && zustand.meldungen.slice(-1)[0] !== besitz;\n}\n', []],
  ['Feld-Besitz gilt nur in sim/: Grafik merkt sich lage.besitz', 'src/grafik/av.js', `${KOPF}export function f(lage, besitz) { lage.besitz = besitz; }\n`, []],
  ['Zufall: Tick-System zieht aus dem Spielstand', 'src/sim/schlacht.js', `${KOPF}export const f = (zustand, zufallZahl) => zufallZahl(zustand.zufall);\n`, []],
  ['Zufall: Grafik mit eigenem Zufall (nicht aus dem Spielstand)', 'src/grafik/aw.js',
    `${KOPF}export function f(erstelleZufall, zufallZahl, s) { const eigen = erstelleZufall(s); return zufallZahl(eigen); }\n`, []],
  ['Zufall: kern/zufall.js rückt seinen Stand weiter', 'src/kern/zufall.js',
    `${KOPF}export function zufallZahl(zufall) { zufall.stand = (zufall.stand + 1) >>> 0; return zufall.stand; }\n`, []],
  ['Zufall: Abfrage nennt Ziehen nur in Kommentar und Text', 'src/sim/abfragen-ax.js',
    `${KOPF}// zufallZahl(zustand.zufall) nur im Tick\nexport const t = 'zufallGanz(z.zufall)';\n`, []],
  ['Vorlage beim Aufbau, Wiederverwendung je Bild, throw new Error', 'src/grafik/af.js',
    `${KOPF}export function erstelleZ(THREE) {\n  const v = new THREE.Vector3();\n  return { update(x) { if (x < 0) throw new Error('x'); v.set(x, 0, 0); } };\n}\n`, []],
];

/**
 * Regeln über alle Dateien zugleich (pruefeProjekt, z. B. keinKreis):
 * [Beschreibung, [[Pfad, Inhalt], …], erwartete Anzahl Befunde je Regel-ID] — fehlende ID = 0 Befunde.
 */
const imp = (...ziele) => `${KOPF}${ziele.map((z, i) => `import { a${i} } from '${z}';\n`).join('')}export const a = 1;\n`;
const PROJEKT_FAELLE = [
  ['Importkreis über drei Dateien (krieg → wege → heere → krieg)', [['src/sim/krieg.js', imp('./wege.js')],
    ['src/sim/wege.js', imp('./heere.js', '../../data/heere.js')], ['src/sim/heere.js', imp('./krieg.js')]], { keinKreis: 1 }],
  ['Zwei getrennte Importkreise → zwei Befunde', [['src/sim/a.js', imp('./b.js')], ['src/sim/b.js', imp('./a.js')],
    ['data/c.js', imp('./d.js')], ['data/d.js', imp('./c.js')]], { keinKreis: 2 }],
  ['Kreis über export … from', [['src/ui/e.js', `${KOPF}export { x } from './f.js';\n`], ['src/ui/f.js', imp('./e.js')]], { keinKreis: 1 }],
  ['Kette ohne Kreis, Importe von außen und aus three', [['src/sim/tick.js', imp('./heere.js', './wirtschaft.js')],
    ['src/sim/heere.js', imp('./wege.js', '../../data/heere.js')], ['src/sim/wirtschaft.js', imp('./wege.js')],
    ['src/sim/wege.js', imp('../kern/haufen.js')], ['src/grafik/g.js', imp('three', '../sim/tick.js')]], {}],
  ['Kreis nur im Kommentar', [['src/sim/h.js', `${KOPF}// import { a } from './i.js';\nexport const a = 1;\n`],
    ['src/sim/i.js', imp('./h.js')]], {}],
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
  const projekt = PROJEKT_FAELLE.map(([name, liste, erwartet]) => {
    const dateien = liste.map(([pfad, inhalt]) => bereiteVor(pfad, inhalt));
    const gefunden = Object.fromEntries(REGELN.filter((r) => r.pruefeProjekt)
      .map((r) => [r.id, r.pruefeProjekt(dateien.filter((d) => r.gilt(d.pfad))).length]));
    const ok = Object.keys(gefunden).length > 0 && Object.entries(gefunden).every(([id, n]) => n === (erwartet[id] ?? 0));
    return { name, ok, info: ok ? '' : `erwartet ${JSON.stringify(erwartet)}, gefunden ${JSON.stringify(gefunden)}` };
  });
  const laufzeit = LAUFZEIT_FAELLE.map(([name, zeiten, warnungen, fehler]) => {
    const b = laufzeitBefunde(zeiten);
    const ok = b.warnungen.length === warnungen && b.fehler.length === fehler;
    return { name, ok, info: ok ? '' : `erwartet ${warnungen} Warnung(en) / ${fehler} Fehler, gefunden ${b.warnungen.length} / ${b.fehler.length}` };
  });
  return [...regeln, ...projekt, ...laufzeit];
}
