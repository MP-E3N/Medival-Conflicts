/**
 * regeln.mjs — die Regeln des Regel-Prüfers (der Zerleger steht in tools/zerleger.mjs).
 *
 * ZWECK:   Jede Regel ist eine reine Funktion: Datei rein → Befunde (Zeile + Text) raus. Hier gibt es keinen
 *          Dateizugriff, damit der Selbsttest dieselben Regeln mit erfundenen Dateien prüfen kann.
 * LIEFERT: bereiteVor(pfad, rohText) → datei · REGELN = [{ id, name, stufe, gilt(pfad), pruefe(datei) → Befunde }]
 * REGEL:   docs/CODESTIL.md §2, §3, §5, §6 und CLAUDE.md, harte Regeln 1–4. Neue Regel nur mit Fall im Selbsttest.
 * WARUM Zerleger: „kein document“ in einem Kommentar oder 'window' in einem Text ist kein Verstoß. Die Regeln sehen
 *          zwei Fassungen jeder Datei: `ohneKommentare` (Texte bleiben, für Importe) und `nurCode` (auch Texte und
 *          reguläre Ausdrücke geleert). Zeilenumbrüche bleiben stehen, damit Zeilennummern stimmen.
 * WARUM eigene Datei für den Zerleger (2026-11-28, Pflege 2): regeln.mjs blieb so unter 300 Zeilen, als die Regeln
 *          `nurLesen` (Kurzname z) und `karteImport` dazukamen.
 * DEBUG:   `node tools/regelpruefer.mjs --selbsttest`
 */
import { posix } from 'node:path';
import { zerlege } from './zerleger.mjs';

// ── Datei vorbereiten ─────

/**
 * @param {string} pfad relativ zur Projektwurzel, mit / (z. B. 'src/sim/tick.js')
 * @param {string} roh Dateiinhalt wie gelesen (BOM und CRLF erlaubt)
 */
export function bereiteVor(pfad, roh) {
  const bom = roh.charCodeAt(0) === 0xfeff;
  // WARUM CRLF → LF: Git setzt unter Windows (autocrlf) CRLF in die Arbeitskopie; Zeilen zählen sonst falsch.
  const text = (bom ? roh.slice(1) : roh).replace(/\r\n?/g, '\n');
  const { ohneKommentare, nurCode } = istJs(pfad) ? zerlege(text) : { ohneKommentare: text, nurCode: text };
  const anfaenge = [0];
  for (let k = 0; k < text.length; k++) if (text[k] === '\n') anfaenge.push(k + 1);
  return {
    pfad, bom, text, ohneKommentare, nurCode, anfaenge,
    zeilen: text.split('\n'), zeilenOhneKommentare: ohneKommentare.split('\n'), zeilenCode: nurCode.split('\n'),
    anzahlZeilen: text.endsWith('\n') ? anfaenge.length - 1 : anfaenge.length,
  };
}

/** Zeilennummer (ab 1) eines Zeichenindex. */
function zeileVon(datei, index) {
  let lo = 0;
  let hi = datei.anfaenge.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (datei.anfaenge[m] <= index) lo = m; else hi = m - 1; }
  return lo + 1;
}

/** Alle Treffer eines /g-Ausdrucks als Befunde. */
function treffer(datei, text, ausdruck, meldung) {
  return [...text.matchAll(ausdruck)].map((m) => ({ zeile: zeileVon(datei, m.index), text: meldung(m) }));
}

// ── Geltungsbereiche ─────
const istJs = (p) => /\.m?js$/.test(p);
const inSrc = (p) => istJs(p) && p.startsWith('src/');
const istRein = (p) => istJs(p) && (p.startsWith('src/sim/') || p.startsWith('src/kern/'));
const ohneGeo = (p) => istJs(p) && !p.startsWith('data/geo/');
const istKarte = (p) => istJs(p) && p.startsWith('src/sim/karte/');
/**
 * Was die Kartenerzeugung importieren darf: sich selbst, kern/ und die Kartendaten (Besitz Kartenbauer, PROJEKT.md §8).
 * WARUM (2026-11-28, Entscheidung 6b Runde 3): Hinge die Karte an Spielwerten (data/wirtschaft.js, data/heere.js)
 * oder Spielregeln aus sim/, änderte jede Balance-Änderung die Karten-Prüfsumme — und die Karte ist die unterste Schicht.
 */
const KARTEN_IMPORTE = ['src/sim/karte/', 'src/kern/', 'data/geo/', 'data/karte.js', 'data/regionen.js', 'data/reiche.js',
  'data/gelaende.js', 'data/gebirge.js', 'data/landschaft.js'];

// ── Muster ─────
const VERBOTENE_API = /(?<![\w$.])(document|window|globalThis|performance|Date|setTimeout|setInterval|requestAnimationFrame|localStorage|crypto)(?![\w$])|(?<![\w$.])Math\s*\.\s*random(?![\w$])/g;
const IMPORT = /\b(?:import|export)\b[^;'"`]*?\bfrom\s*(['"])([^'"\n]+)\1|\bimport\s*\(?\s*(['"])([^'"\n]+)\3/g;
const SCHREIBEN = /(?<![\w$.])(zustand|karte)((?:\s*\.\s*[\w$]+|\s*\[[^\]\n]*\])+)\s*(?:[-+*/%]?=(?!=)|\+\+|--)|(?<![\w$.])(zustand|karte)(?:\s*\.\s*[\w$]+|\s*\[[^\]\n]*\])*\s*\.\s*(?:push|pop|shift|unshift|splice|fill|set|sort|reverse|copyWithin)\s*\(|\bObject\s*\.\s*assign\s*\(\s*(zustand|karte)\b/g;
/**
 * Dasselbe Muster für den Kurznamen `z` des Spielstands — nur in src/ui/ (hud.js: `aktualisiere(z, anzeige)`).
 * WARUM nicht in grafik/: Dort ist `z` auch ein Datenfeld (faerbung.js: `z[4 * i] = …`, 4 Fehltreffer gemessen);
 * in ui/ gab es 0 Fehltreffer (Frühwarnung Runde 3).
 */
const SCHREIBEN_KURZ = new RegExp(SCHREIBEN.source.replaceAll('zustand|karte', 'z'), 'g');
/** Wurzel eines Schreib-Treffers: zustand, karte oder z */
const wurzel = (m) => m[1] ?? m[3] ?? m[4];
const ZAHL = /(?<![\w$.])(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w$])/g;
/** 0, 1, 2 und 0,5 gelten als Geometrie (Nullpunkt, Einheit, Hälfte, Zellmitte) — CODESTIL §3. */
const ERLAUBTE_ZAHLEN = new Set([0, 1, 2, 0.5]);
const BENANNTE_KONSTANTE = /^\s*(?:export\s+)?const\s+[A-Z][A-Z0-9_]*\s*=/;
const KENNZAHL = /\bgelaende\s*(?:\[[^\]\n]*\])?\s*[!=]==?\s*-?\d|\d\s*[!=]==?\s*[\w$.]*\bgelaende\b/g;
const KONSOLE = /(?<![\w$.])console\s*\.\s*(?:log|debug|info)\b/g;
/** Gold schreiben: `.gold =`, `+=`, `-=` …, `.gold++/--`, `++/--….gold` (nurCode) und `['gold'] =` (ohneKommentare) */
const GOLD_SCHREIBEN = /\.\s*gold(?![\w$])\s*(?:[-+*/%]?=(?!=)|\+\+|--)|(?:\+\+|--)\s*[\w$]+(?:\s*\[[^\]\n]*\]|\s*\.\s*[\w$]+)*\s*\.\s*gold(?![\w$])/g;
const GOLD_KLAMMER = /\[\s*(['"])gold\1\s*\]\s*(?:[-+*/%]?=(?!=)|\+\+|--)/g;
/** Die EINE Datei, die Gold buchen darf (Runde 2, Entscheidung 7; Lehre Kronwege M4) */
const KASSE = 'src/sim/kasse.js';
/** Funktionen, die jedes Bild laufen (Namen nach PROJEKT.md §9 und main.js) */
const BILD_FUNKTIONEN = new Set(['bild', 'zeichnen', 'vorBild', 'aktualisiere', 'update', 'anzeigeAktualisieren',
  // Helfer, die aus einer Bild-Funktion heraus jedes Bild laufen (Abnahme Grafiker Runde 3: Heer-Figuren gleiten)
  'lagenSchreiben', 'punktAufWeg']);
/** Neues Objekt (außer `throw new Error`) oder DOM neu bauen/suchen */
const JE_BILD_VERBOTEN = /(?<!throw\s+)\bnew\s+[A-Z][\w$.]*\s*\(|\.querySelector(?:All)?\s*\(|\.innerHTML\s*=(?!=)|\bcreateElement\s*\(/g;

// ── Funktionslänge ─────
const SCHLUESSELWOERTER = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'return', 'function']);
const FN_DEKL = /\bfunction\b\s*\*?\s*([\w$]*)\s*\((?:[^()]|\([^()]*\))*\)\s*$/;
const FN_PFEIL = /(?:([\w$]+)\s*[:=]\s*)?(?:async\s*)?(?:\((?:[^()]|\([^()]*\))*\)|[\w$]+)\s*=>\s*$/;
const FN_METHODE = /(?:^|[\s,{;])(?:(?:async|get|set|static)\s+)*([\w$]+)\s*\((?:[^()]|\([^()]*\))*\)\s*$/;
const FENSTER = 300; // Zeichen vor einer „{“, in denen der Funktionskopf stehen muss

/** @returns {string|null} Name der Funktion, deren Rumpf mit der „{“ hinter `vor` beginnt, sonst null */
function funktionsName(vor) {
  let m = FN_DEKL.exec(vor);
  if (m) return m[1] || 'anonym';
  if (/=>\s*$/.test(vor)) { m = FN_PFEIL.exec(vor); return (m && m[1]) || 'Pfeilfunktion'; }
  m = FN_METHODE.exec(vor);
  return m && !SCHLUESSELWOERTER.has(m[1]) ? m[1] : null;
}

/** @returns {{ name: string, start: number, ende: number }[]} alle Funktionsrümpfe mit Zeilen */
function findeFunktionen(datei) {
  const code = datei.nurCode;
  const stapel = [];
  const gefunden = [];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '{') {
      let k = i - 1;
      while (k >= 0 && !code[k].trim()) k--;
      const name = code[k] === ')' || code[k] === '>' ? funktionsName(code.slice(Math.max(0, i - FENSTER), i)) : null;
      stapel.push(name === null ? null : { name, start: zeileVon(datei, i) });
    } else if (code[i] === '}') {
      const f = stapel.pop();
      if (f) gefunden.push({ ...f, ende: zeileVon(datei, i) });
    }
  }
  return gefunden;
}

/**
 * Eigene Codezeilen je Funktion: ohne Kommentar- und Leerzeilen, ohne Zeilen innerer Funktionen.
 * WARUM: Eine Fabrik `erstelleX` mit fünf kurzen Methoden ist nicht „zu lang“, und Kommentare sollen nicht bestraft werden.
 */
function befundeFunktionslaenge(datei) {
  const funktionen = findeFunktionen(datei);
  const besitzer = new Int32Array(datei.zeilen.length + 2).fill(-1);
  const nachGroesse = funktionen.map((_, i) => i).sort((a, b) => (funktionen[b].ende - funktionen[b].start) - (funktionen[a].ende - funktionen[a].start));
  for (const i of nachGroesse) for (let z = funktionen[i].start; z <= funktionen[i].ende; z++) besitzer[z] = i;
  const eigene = new Array(funktionen.length).fill(0);
  datei.zeilenOhneKommentare.forEach((zeile, i) => { if (besitzer[i + 1] >= 0 && zeile.trim()) eigene[besitzer[i + 1]]++; });
  return funktionen.flatMap((f, i) => (eigene[i] > 50
    ? [{ zeile: f.start, text: `Funktion „${f.name}“ hat ${eigene[i]} eigene Codezeilen (Ziel < 50)` }] : []));
}

/**
 * Neue Objekte oder DOM-Neubau in Funktionen, die jedes Bild laufen (CODESTIL §7/§8).
 * WARUM automatisch (2026-11-28): in den Abnahmen von Oberfläche und Grafiker jedes Mal von Hand gesucht.
 */
function befundeJeBild(datei) {
  return findeFunktionen(datei).filter((f) => BILD_FUNKTIONEN.has(f.name)).flatMap((f) => datei.zeilenCode
    .slice(f.start - 1, f.ende)
    .flatMap((zeile, i) => [...zeile.matchAll(JE_BILD_VERBOTEN)].map((m) => ({
      zeile: f.start + i, text: `„${m[0].replace(/\s+/g, ' ').trim()}“ in ${f.name}() — läuft jedes Bild; Vorlage einmal anlegen`,
    }))));
}

// ── Die Regeln ─────
const kopfFehlt = (datei) => {
  const t = datei.text.trimStart();
  const ende = t.indexOf('*/');
  return !(t.startsWith('/*') && ende > 0 && t.slice(0, ende).includes('ZWECK'));
};

/** @returns {{ zeile: number, text: string }[]} */
function befundeImporte(datei, erlaubt = datei.pfad.startsWith('src/kern/') ? ['src/kern/'] : ['src/sim/', 'src/kern/', 'data/']) {
  const befunde = [];
  for (const m of datei.ohneKommentare.matchAll(IMPORT)) {
    const ziel = m[2] ?? m[4];
    const aufgeloest = ziel.startsWith('.') ? posix.normalize(posix.join(posix.dirname(datei.pfad), ziel)) : ziel;
    if (!ziel.startsWith('.') || !erlaubt.some((o) => aufgeloest.startsWith(o))) {
      befunde.push({ zeile: zeileVon(datei, m.index), text: `Import „${ziel}“ — erlaubt nur aus ${erlaubt.join(', ')}` });
    }
  }
  return befunde;
}

/** @returns {{ zeile: number, text: string }[]} */
function befundeZahlen(datei) {
  const befunde = [];
  datei.zeilenCode.forEach((zeile, i) => {
    // Benannte Konstante oder Zeile mit Kommentar (z. B. „// km je Grad“) ist erlaubt.
    if (BENANNTE_KONSTANTE.test(zeile) || datei.zeilenOhneKommentare[i] !== datei.zeilen[i]) return;
    const nackt = [...zeile.matchAll(ZAHL)].map((m) => m[0]).filter((z) => !ERLAUBTE_ZAHLEN.has(Number(z)));
    if (nackt.length) befunde.push({ zeile: i + 1, text: `nackte Zahl ${nackt.join(', ')} — benannte Konstante, Kommentar oder data/` });
  });
  return befunde;
}

/** @returns {{ zeile: number, text: string }[]} */
function befundeSchreiben(datei) {
  const kurz = datei.pfad.startsWith('src/ui/') ? [...datei.nurCode.matchAll(SCHREIBEN_KURZ)] : [];
  return [...datei.nurCode.matchAll(SCHREIBEN), ...kurz]
    .filter((m) => (wurzel(m) === 'karte' ? !datei.pfad.startsWith('src/sim/karte/') : !datei.pfad.startsWith('src/sim/')))
    .map((m) => ({ zeile: zeileVon(datei, m.index), text: `schreibt in ${wurzel(m)}: „${m[0].trim()}“` }));
}

export const REGELN = [
  { id: 'bom', name: 'kein BOM am Dateianfang', stufe: 'FEHLER', gilt: () => true,
    pruefe: (d) => (d.bom ? [{ zeile: 1, text: 'BOM gefunden (z. B. von PowerShell Set-Content)' }] : []) },
  { id: 'kopf', name: 'Dateikopf mit ZWECK (src/)', stufe: 'FEHLER', gilt: inSrc,
    pruefe: (d) => (kopfFehlt(d) ? [{ zeile: 1, text: 'kein Dateikopf /** … ZWECK … */' }] : []) },
  { id: 'kopfRest', name: 'Dateikopf mit ZWECK (data/, tests/, tools/)', stufe: 'WARNUNG',
    gilt: (p) => ohneGeo(p) && !p.startsWith('src/'),
    pruefe: (d) => (kopfFehlt(d) ? [{ zeile: 1, text: 'kein Dateikopf /** … ZWECK … */' }] : []) },
  { id: 'groesseHart', name: 'Datei ≤ 400 Zeilen (harte Grenze)', stufe: 'FEHLER', gilt: ohneGeo,
    pruefe: (d) => (d.anzahlZeilen > 400 ? [{ zeile: 401, text: `${d.anzahlZeilen} Zeilen` }] : []) },
  { id: 'groesseZiel', name: 'Datei ≤ 300 Zeilen (Ziel)', stufe: 'WARNUNG', gilt: ohneGeo,
    pruefe: (d) => (d.anzahlZeilen > 300 && d.anzahlZeilen <= 400 ? [{ zeile: 301, text: `${d.anzahlZeilen} Zeilen` }] : []) },
  { id: 'funktion', name: 'Funktion < 50 eigene Codezeilen', stufe: 'WARNUNG', gilt: ohneGeo, pruefe: befundeFunktionslaenge },
  { id: 'reinApi', name: 'sim/ und kern/ ohne DOM-, Zeit- und Zufalls-APIs', stufe: 'FEHLER', gilt: istRein,
    pruefe: (d) => treffer(d, d.nurCode, VERBOTENE_API, (m) => `verbotene API „${m[0].replace(/\s+/g, '')}“`) },
  { id: 'reinImport', name: 'sim/ importiert nur sim/, kern/, data/ — kern/ nur kern/', stufe: 'FEHLER', gilt: istRein, pruefe: (d) => befundeImporte(d) },
  { id: 'karteImport', name: 'sim/karte/ importiert nur sim/karte/, kern/ und Kartendaten', stufe: 'FEHLER', gilt: istKarte,
    pruefe: (d) => befundeImporte(d, KARTEN_IMPORTE) },
  { id: 'nurLesen', name: 'Spielstand nur in sim/, Karte nur in sim/karte/ schreiben (ui/: auch Kurzname z)', stufe: 'FEHLER', gilt: inSrc, pruefe: befundeSchreiben },
  { id: 'zahlen', name: 'keine nackten Zahlen in sim/ (data/ und kern/ ausgenommen)', stufe: 'WARNUNG',
    gilt: (p) => istJs(p) && p.startsWith('src/sim/'), pruefe: befundeZahlen },
  { id: 'kennzahl', name: 'Geländekennzahl mit Namen (G.GEBIRGE statt 4)', stufe: 'WARNUNG', gilt: inSrc,
    pruefe: (d) => treffer(d, d.nurCode, KENNZAHL, (m) => `„${m[0].trim()}“ — G.… aus data/gelaende.js verwenden`) },
  { id: 'goldNurKasse', name: `Gold nur in ${KASSE} schreiben`, stufe: 'FEHLER', gilt: (p) => inSrc(p) && p !== KASSE,
    pruefe: (d) => [...treffer(d, d.nurCode, GOLD_SCHREIBEN, (m) => `„${m[0].trim()}“`),
      ...treffer(d, d.ohneKommentare, GOLD_KLAMMER, (m) => `„${m[0].trim()}“`)]
      .map((b) => ({ ...b, text: `${b.text} — Gold bucht nur ${KASSE}` })) },
  { id: 'jeBild', name: 'keine neuen Objekte / kein DOM-Neubau in Bild-Funktionen', stufe: 'WARNUNG',
    gilt: (p) => inSrc(p) && !istRein(p), pruefe: befundeJeBild },
  { id: 'konsole', name: 'kein console.log in src/ (außer Testhilfen)', stufe: 'WARNUNG',
    gilt: (p) => inSrc(p) && p !== 'src/testhilfen.js',
    pruefe: (d) => treffer(d, d.nurCode, KONSOLE, (m) => `„${m[0].replace(/\s+/g, '')}“ im fertigen Code`) },
];
