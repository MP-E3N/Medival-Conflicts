/**
 * abdeckung.mjs — welche Grund-Codes kann jede Befehlsart liefern? Aus den Quellen in src/sim gelesen, nicht gelistet.
 *
 * ZWECK:   Der Abdeckungstest (wirtschaft-befehle.mjs) verlangt je Paar „Befehlsart × Code“ einen verbotenen Fall.
 *          Die Paare stehen nirgends als Liste, sondern werden aus dem Code abgeleitet — kommt ein Code dazu, wird der
 *          Test rot, bis es einen Fall dafür gibt.
 * LIEFERT: codesJeArt(quellen) → { jeArt: Map<Art, Set<Code>>, allgemein: Set<Code>, ohneArt: string[], fehler: string[] }
 *          fehlendePaare(ableitung, gesehen) → ['MARSCHIEREN:FREMD', …] · paar(befehl, code) → 'ART:CODE'
 *          pruefeAbleitung() — Selbsttest mit erfundenen Quellen (Lernbuch Lead: jede Hilfe braucht einen eigenen Test)
 * REGEL:   Verteiler = Funktion `befehlPruefen`, ihre Zweige `b.art === 'X') return f(`. Codes einer Art = grund('…')
 *          in f und in allen Funktionen, die f aufruft (transitiv, über alle Quellen). Codes direkt im Verteiler
 *          (BEFEHL) gelten für jede Art: ein Fall irgendeiner Art reicht. Nur `function`-Rümpfe zählen als Funktion.
 * WARUM je Art statt je Code (Pflege nach M2): Ein FREMD-Fall von BAUEN zählte bis Runde 4 auch für MARSCHIEREN —
 *          ein neuer FREMD-Zweig im Marsch wäre ohne eigenen Fall grün geblieben.
 * WARUM rot statt raten: Ein Code, den keine Art erreicht (Pfeilfunktion oben in der Datei, toter Code), steht in
 *          `ohneArt` mit Datei → der Test wird rot. Gleichnamige Funktionen in zwei Dateien werden vereinigt (eher
 *          zu viele Paare als zu wenige).
 * DEBUG:   `node tests/wirtschaft.mjs` → Zeile „jede Befehlsart hat …“ nennt die Paare je Art
 */
import { zerlege } from '../tools/zerleger.mjs';
import { pruefe } from './hilfen.mjs';

/** Art für Befehle ohne gültige Art (null, Text, Objekt ohne `art`). */
const OHNE_ART = '–';
/** Name des Verteilers in src/sim/befehle.js. */
const VERTEILER = 'befehlPruefen';
const KOPF = /function\s+([\w$]+)\s*\([^)]*\)\s*\{/g;
const GRUND = /grund\('([A-Z_0-9]+)'/g;
const AUFRUF = /\b([\w$]+)\s*\(/g;
const ZWEIG = /b\.art\s*===\s*'([A-Z_0-9]+)'\s*\)\s*return\s+([\w$]+)\s*\(/g;

/** @returns {string} Schlüssel „ART:CODE“ eines verbotenen Falls */
export function paar(b, code) {
  const art = b && typeof b === 'object' && typeof b.art === 'string' ? b.art : OHNE_ART;
  return `${art}:${code}`;
}

/** Index der schließenden Klammer zur öffnenden bei `auf` (Texte sind in nurCode schon geleert). */
function schliessendeKlammer(code, auf) {
  let tiefe = 0;
  for (let i = auf; i < code.length; i++) {
    if (code[i] === '{') tiefe++;
    else if (code[i] === '}' && --tiefe === 0) return i;
  }
  return code.length;
}

/**
 * Alle `function`-Rümpfe aller Quellen: Name → { codes (eigene, mit inneren Funktionen), aufrufe }.
 * @returns {{ funktionen: Map<string, { codes: Set<string>, aufrufe: Set<string> }>, alle: Map<string, string> }}
 *   alle = jeder Code → erste Datei, in der er vorkommt
 */
function leseFunktionen(quellen) {
  const funktionen = new Map();
  const alle = new Map();
  for (const q of quellen) {
    const { ohneKommentare, nurCode } = zerlege(q.text.replace(/\r\n/g, '\n'));
    for (const m of ohneKommentare.matchAll(GRUND)) if (!alle.has(m[1])) alle.set(m[1], q.datei);
    for (const m of nurCode.matchAll(KOPF)) {
      const von = m.index + m[0].length - 1;
      const bis = schliessendeKlammer(nurCode, von);
      const f = funktionen.get(m[1]) ?? { codes: new Set(), aufrufe: new Set() };
      for (const g of ohneKommentare.slice(von, bis).matchAll(GRUND)) f.codes.add(g[1]);
      for (const a of nurCode.slice(von, bis).matchAll(AUFRUF)) if (a[1] !== m[1]) f.aufrufe.add(a[1]);
      funktionen.set(m[1], f);
    }
  }
  return { funktionen, alle };
}

/** Codes von `name` und allem, was es aufruft (ohne den Verteiler selbst). */
function codesVon(funktionen, name, besucht = new Set()) {
  const f = funktionen.get(name);
  const codes = new Set();
  if (!f || besucht.has(name) || name === VERTEILER) return codes;
  besucht.add(name);
  for (const c of f.codes) codes.add(c);
  for (const a of f.aufrufe) for (const c of codesVon(funktionen, a, besucht)) codes.add(c);
  return codes;
}

/**
 * @param {{ datei: string, text: string }[]} quellen Dateien aus src/sim mit grund('…')
 * @returns {{ jeArt: Map<string, Set<string>>, allgemein: Set<string>, ohneArt: string[], fehler: string[] }}
 */
export function codesJeArt(quellen) {
  const { funktionen, alle } = leseFunktionen(quellen);
  const jeArt = new Map();
  const fehler = [];
  const verteiler = quellen.map((q) => verteilerText(q.text)).find((t) => t !== null);
  if (verteiler === undefined) fehler.push(`Verteiler ${VERTEILER} nicht gefunden`);
  const allgemein = new Set([...(verteiler ?? '').matchAll(GRUND)].map((m) => m[1]));
  for (const [, art, f] of (verteiler ?? '').matchAll(ZWEIG)) {
    if (!funktionen.has(f)) fehler.push(`${art}: Prüffunktion ${f} nicht gefunden`);
    jeArt.set(art, codesVon(funktionen, f));
  }
  if (verteiler !== undefined && jeArt.size === 0) fehler.push(`${VERTEILER} ohne Zweig „b.art === '…') return f(“`);
  const erreicht = new Set(allgemein);
  for (const codes of jeArt.values()) for (const c of codes) erreicht.add(c);
  const ohneArt = [...alle].filter(([c]) => !erreicht.has(c)).map(([c, datei]) => `${c} (${datei})`);
  return { jeArt, allgemein, ohneArt, fehler };
}

/** @returns {string|null} Rumpf des Verteilers (ohne Kommentare) oder null */
function verteilerText(text) {
  const { ohneKommentare, nurCode } = zerlege(text.replace(/\r\n/g, '\n'));
  for (const m of nurCode.matchAll(KOPF)) {
    if (m[1] !== VERTEILER) continue;
    const von = m.index + m[0].length - 1;
    return ohneKommentare.slice(von, schliessendeKlammer(nurCode, von));
  }
  return null;
}

/**
 * Paare ohne verbotenen Fall. Allgemeine Codes: ein Fall irgendeiner Art reicht (Schlüssel „*:CODE“ im Ergebnis).
 * @param {ReturnType<typeof codesJeArt>} a @param {Set<string>} gesehen Schlüssel „ART:CODE“
 * @returns {string[]}
 */
export function fehlendePaare(a, gesehen) {
  const fehlt = [];
  for (const [art, codes] of a.jeArt) for (const c of codes) if (!a.allgemein.has(c) && !gesehen.has(`${art}:${c}`)) fehlt.push(`${art}:${c}`);
  for (const c of a.allgemein) if (![...gesehen].some((p) => p.endsWith(`:${c}`))) fehlt.push(`*:${c}`);
  return fehlt;
}

// ── Selbsttest mit erfundenen Quellen ─────
const ERFUNDEN = [
  { datei: 'a.js', text: [
    'export function befehlPruefen(z, k, b) {',
    "  if (!b) return grund('BEFEHL', 'x');",
    "  if (b.art === 'EINS') return pruefeEins(z, b);",
    "  if (b.art === 'ZWEI') return planeZwei(z, k, b).grund;",
    "  return grund('BEFEHL', 'x');",
    '}',
    'function pruefeEins(z, b) {',
    "  // grund('KOMMENTAR', 'nie')",
    "  if (b.w) return grund('KLAMMER', 'Klammer } im Text');", // endete der Rumpf hier, fehlten die Codes danach
    "  if (b.x) return grund('GEMEINSAM', 'x');",
    "  return hilfe(b) ? grund('NUR_EINS', 'x') : null;",
    '}',
  ].join('\r\n') },
  { datei: 'b.js', text: [
    "function hilfe(b) { return b.y ? grund('TIEF', 'x') : null; }",
    'export function planeZwei(z, k, b) { return { grund: ohneWeg(b) }; }',
    "function ohneWeg(b) { return b.z ? grund('GEMEINSAM', 'x') : null; }",
    "const tot = () => grund('TOT', 'x');",
  ].join('\n') },
];

/** Prüft die Ableitung selbst — der Aufrufer (echte Quellen, alle Paare belegt) könnte ihre Fehler verdecken. */
export function pruefeAbleitung() {
  const a = codesJeArt(ERFUNDEN);
  const text = (art) => [...(a.jeArt.get(art) ?? [])].sort().join(',');
  pruefe('Ableitung (erfunden): Codes je Art transitiv, über Dateien, ohne Kommentar, Klammer im Text stört nicht',
    text('EINS') === 'GEMEINSAM,KLAMMER,NUR_EINS,TIEF' && text('ZWEI') === 'GEMEINSAM' && a.jeArt.size === 2, `EINS ${text('EINS')} · ZWEI ${text('ZWEI')}`);
  pruefe('Ableitung (erfunden): BEFEHL allgemein, Pfeilfunktion oben → ohne Art, keine Fehler',
    [...a.allgemein].join() === 'BEFEHL' && a.ohneArt.join() === 'TOT (b.js)' && a.fehler.length === 0, `${a.ohneArt.join()} ${a.fehler.join()}`);
  const voll = new Set(['EINS:GEMEINSAM', 'EINS:KLAMMER', 'EINS:NUR_EINS', 'EINS:TIEF', 'ZWEI:GEMEINSAM', `${OHNE_ART}:BEFEHL`]);
  const ohneZwei = new Set([...voll].filter((p) => p !== 'ZWEI:GEMEINSAM'));
  const befehlBeiEins = new Set([...voll].filter((p) => !p.endsWith(':BEFEHL')).concat('EINS:BEFEHL'));
  pruefe('fehlendePaare (erfunden): alles belegt → leer; GEMEINSAM nur bei EINS → ZWEI fehlt; BEFEHL bei beliebiger Art reicht',
    fehlendePaare(a, voll).length === 0 && fehlendePaare(a, ohneZwei).join() === 'ZWEI:GEMEINSAM' && fehlendePaare(a, befehlBeiEins).length === 0,
    fehlendePaare(a, ohneZwei).join());
  const ohneVerteiler = codesJeArt([ERFUNDEN[1]]);
  pruefe('Ableitung (erfunden): ohne Verteiler → Fehler statt grün', ohneVerteiler.fehler.length === 1 && ohneVerteiler.jeArt.size === 0,
    ohneVerteiler.fehler.join());
  pruefe('paar(): Art aus dem Befehl, sonst „–“', paar({ art: 'BAUEN' }, 'GOLD') === 'BAUEN:GOLD' && paar(null, 'BEFEHL') === `${OHNE_ART}:BEFEHL` &&
    paar('BAUEN', 'BEFEHL') === `${OHNE_ART}:BEFEHL`);
}
