/**
 * alle.mjs — startet alle Testdateien (`npm test`): erst parallel, dann die zeitkritischen allein nacheinander.
 *
 * ZWECK: Ein Befehl für alle Tests ohne Browser; rot, sobald eine Testdatei einen FEHLER meldet, eine Testdatei
 *        nicht in DATEIEN steht oder der ganze Lauf (Wanduhr) länger als 10 s braucht (eine Datei über 1 s ist nur
 *        eine WARNUNG, tools/laufzeit.mjs).
 * ABLAUF: Die Dateien außerhalb von ZEITKRITISCH laufen in einem Pool von min(4, Kerne − 1) Prozessen; ihre Ausgabe
 *        wird je Datei gepuffert und in Listenreihenfolge gedruckt. Danach laufen die ZEITKRITISCH-Dateien allein,
 *        eine nach der anderen — ihre ms-Grenzen gelten nur ohne fremde Last (Runde 7, Entscheidung 9).
 *        `npm test -- --seriell`: alter Ablauf, alles nacheinander (genaue Zeiten je Datei; 10 s dort nur WARNUNG).
 * REGEL: Neue Testdatei → in DATEIEN eintragen (eine Datei je Zeile, alphabetisch, Komma am Ende). Prüft sie eine
 *        Zeit in ms mit knappem Abstand (Regel bei ZEITKRITISCH), zusätzlich dort. Jede Datei läuft in einem eigenen Prozess,
 *        damit sich die Zähler von hilfen.mjs nicht vermischen.
 * DEBUG: einzelne Datei direkt starten, z. B. `node tests/grafik-hoehe.mjs`
 */
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { LAUFZEIT_GRENZEN, laufzeitBefunde, sekundenText } from '../tools/laufzeit.mjs';

const DATEIEN = [
  'tests/belagerung-verluste.mjs',
  'tests/grafik-belagerungszeichen.mjs',
  'tests/grafik-glaettung.mjs',
  'tests/grafik-heerkurven.mjs',
  'tests/grafik-heerweg.mjs',
  'tests/grafik-hoehe.mjs',
  'tests/grafik-krieg.mjs',
  'tests/grafik-uebergang.mjs',
  'tests/grafik-werteskala.mjs',
  'tests/heerauswahl.mjs',
  'tests/heere-bausteine.mjs',
  'tests/heere-feld.mjs',
  'tests/heere.mjs',
  'tests/karte-form.mjs',
  'tests/karte-gelaende.mjs',
  'tests/karte.mjs',
  'tests/kern.mjs',
  'tests/krieg-belagerung.mjs',
  'tests/krieg-erreichbar.mjs',
  'tests/krieg-meldungen.mjs',
  'tests/krieg.mjs',
  'tests/krieglanglauf.mjs',
  'tests/kriegslauf.mjs',
  'tests/tasten.mjs',
  'tests/ui-krieg.mjs',
  'tests/ui-meldungen.mjs',
  'tests/wirtschaft.mjs',
];

/**
 * Dateien mit knappen Zeitgrenzen: laufen nach dem Pool allein. Muss eine Teilmenge von DATEIEN sein.
 * REGEL: hierher gehört jede Datei, deren gemessene Zeit seriell über einem Drittel ihrer Grenze liegt.
 * WARUM nicht alle mit ms-Grenze: die übrigen haben ≥ 5-fachen Abstand und blieben im Pool mit 8 Prozessen grün
 * (Messung 2026-11-29, seriell): grafik-heerkurven 1,4 / 50 µs · heere Vorschau-Median 0,54 / 5 ms · karte 176 /
 * 1.500 ms · krieg-erreichbar 0,005 / 2 ms · kriegslauf 0,005 / 2 ms · wirtschaft ganze Datei 545 / 3.000 ms.
 * Alle sieben seriell kosteten 4 s Wanduhr (npm test 6,1–6,6 s statt < 6 s).
 */
const ZEITKRITISCH = [
  'tests/grafik-glaettung.mjs', // Kriegsrouten ≤ 3 ms: seriell 2,8 ms, parallel 3,1–4,9 ms (rot)
];

const SERIELL = process.argv.includes('--seriell');
const POOL = Math.max(1, Math.min(4, availableParallelism() - 1));

/**
 * Eine Testdatei als eigener Prozess. `puffern` sammelt stdout + stderr, sonst geht die Ausgabe direkt durch.
 * @param {string} datei @param {boolean} puffern
 * @returns {Promise<{ datei: string, ms: number, status: number | null, ausgabe: string }>}
 */
function starte(datei, puffern) {
  return new Promise((fertig) => {
    const start = performance.now();
    const kind = spawn(process.execPath, [datei], { stdio: puffern ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
    let ausgabe = '';
    if (puffern) {
      kind.stdout.setEncoding('utf8').on('data', (t) => { ausgabe += t; });
      kind.stderr.setEncoding('utf8').on('data', (t) => { ausgabe += t; });
    }
    kind.on('error', (e) => { ausgabe += `\nFEHLER  ${datei} startet nicht: ${e.message}\n`; });
    kind.on('close', (status) => fertig({ datei, ms: performance.now() - start, status, ausgabe }));
  });
}

/**
 * Pool: höchstens `breite` Prozesse zugleich; fertige Ausgaben werden in Listenreihenfolge gedruckt, sobald alle
 * Dateien davor fertig sind. @param {string[]} liste @param {number} breite
 */
async function pool(liste, breite) {
  const erg = new Array(liste.length);
  let naechste = 0;
  let gedruckt = 0;
  const drucke = () => {
    while (gedruckt < liste.length && erg[gedruckt]) process.stdout.write(erg[gedruckt++].ausgabe);
  };
  const arbeiter = async () => {
    while (naechste < liste.length) {
      const i = naechste++;
      erg[i] = await starte(liste[i], true);
      drucke();
    }
  };
  await Promise.all(Array.from({ length: Math.min(breite, liste.length) }, arbeiter));
  return erg;
}

const wandStart = performance.now();
const registrierung = pruefeListe();
/** @type {{ datei: string, ms: number, status: number | null }[]} */
const zeiten = [];
const parallel = SERIELL ? [] : DATEIEN.filter((d) => !ZEITKRITISCH.includes(d));
const nacheinander = SERIELL ? DATEIEN : DATEIEN.filter((d) => ZEITKRITISCH.includes(d));
zeiten.push(...(await pool(parallel, POOL)));
/** zeitkritische Dateien, die erst im zweiten Versuch grün wurden (Zeitgrenze wackelt) */
const wackler = [];
for (const datei of nacheinander) {
  let r = await starte(datei, false);
  // WARUM ein zweiter Versuch: Fremdlast auf dem Rechner (andere Agenten, Browser) trifft knappe ms-Grenzen. Ein
  // echter Fehler (Logik oder dauerhaft zu langsam) ist auch im zweiten Versuch rot.
  if (r.status !== 0 && ZEITKRITISCH.includes(datei)) {
    console.log(`\n  … ${datei} rot, zweiter Versuch (zeitkritisch)`);
    r = await starte(datei, false);
    if (r.status === 0) wackler.push(datei);
  }
  zeiten.push(r);
}
const wandMs = performance.now() - wandStart;

let rot = zeiten.filter((z) => z.status !== 0).length;
// Laufzeitgrenze (CODESTIL §10): WARNUNG je Datei über 1 s, FEHLER über 10 s gesamt (Wanduhr des ganzen Laufs) —
// WARUM Wanduhr: parallel ist die Summe der Dateien größer als die Wartezeit und sagt nichts über sie aus.
const jeDatei = laufzeitBefunde(zeiten, { ...LAUFZEIT_GRENZEN, gesamtFehlerMs: Infinity });
const gesamt = laufzeitBefunde([{ datei: 'npm test', ms: wandMs }], { ...LAUFZEIT_GRENZEN, dateiWarnungMs: Infinity });
const langsamste = zeiten.reduce((a, b) => (b.ms > a.ms ? b : a));
const art = SERIELL ? 'seriell' : `Pool ${POOL}, ${nacheinander.length} zeitkritisch allein`;
console.log(`\nLaufzeit: ${sekundenText(wandMs)} gesamt (${art}) · Summe der Dateien ${sekundenText(jeDatei.gesamtMs)}` +
  ` · langsamste ${langsamste.datei} ${sekundenText(langsamste.ms)}`);
// Zeiten aus dem Pool sind durch die Nachbarprozesse aufgebläht → dort nur ein Hinweis, genau misst `--seriell`.
const imPool = (w) => parallel.includes(w.split(' ')[0]);
for (const w of jeDatei.warnungen.filter((x) => !imPool(x))) console.log(`  WARNUNG ${w}`);
const poolLangsam = jeDatei.warnungen.filter(imPool).map((w) => w.split(' ')[0]);
if (poolLangsam.length) console.log(`  Hinweis: im Pool über 1 s: ${poolLangsam.join(', ')} (genau: npm test -- --seriell)`);
for (const d of wackler) console.log(`  WARNUNG ${d}: Zeitgrenze erst im zweiten Versuch grün (wackelt)`);
// WARUM --seriell nur WARNUNG: Der Modus misst genaue Dateizeiten und ist absichtlich langsam (≈ Summe der Dateien);
// die 10-s-Grenze gilt für den gewöhnlichen Lauf (Abnahme Runde 7, Lead).
for (const f of gesamt.fehler) console.log(SERIELL ? `  WARNUNG ${f} (seriell, kein Fehler)` : `  FEHLER  ${f}`);
for (const f of registrierung) console.log(`  FEHLER  ${f}`);
if (gesamt.fehler.length && !SERIELL) rot++;
rot += registrierung.length;
for (const z of zeiten) if (z.status !== 0) console.log(`  ROT     ${z.datei}`);
console.log(rot ? `\nROT: ${rot} Fehler (Testdateien, Liste oder Laufzeit)` : '\nALLES GRÜN');
process.exitCode = rot ? 1 : 0;

/**
 * Partner-Prüfung der expliziten Liste (Lernbuch Runde 3): Jede Datei in tests/, die `bericht('…')` aufruft, steht in
 * DATEIEN; DATEIEN ist alphabetisch ohne Doppelte; ZEITKRITISCH ist eine Teilmenge. @returns {string[]} Befunde
 */
function pruefeListe() {
  const befunde = [];
  const ordner = new URL('./', import.meta.url);
  const ohne = ['alle.mjs', 'hilfen.mjs']; // Starter und Zählerhilfe selbst
  for (const name of readdirSync(ordner).filter((n) => n.endsWith('.mjs') && !ohne.includes(n)).sort()) {
    const datei = `tests/${name}`;
    if (/\bbericht\(\s*['`"]/.test(readFileSync(new URL(name, ordner), 'utf8')) && !DATEIEN.includes(datei)) {
      befunde.push(`${datei} ruft bericht() auf, steht aber nicht in DATEIEN (tests/alle.mjs)`);
    }
  }
  DATEIEN.forEach((d, i) => {
    if (i > 0 && !(DATEIEN[i - 1] < d)) befunde.push(`DATEIEN nicht alphabetisch oder doppelt bei ${d}`);
  });
  for (const d of ZEITKRITISCH) if (!DATEIEN.includes(d)) befunde.push(`ZEITKRITISCH: ${d} fehlt in DATEIEN`);
  return befunde;
}
