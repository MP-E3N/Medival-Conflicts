/**
 * wirtschaft.mjs — Tests der Wirtschaft (M1): Kassenbuch, Befehle, Determinismus, JSON, Balance.
 *
 * ZWECK:  Prüft mit der ECHTEN Simulation (neuerZustand → befehl → tick), dass Gold nie am Kassenbuch
 *         vorbeiläuft, jeder Sperrgrund greift und nichts ändert, gleiche Befehle denselben Spielstand ergeben,
 *         der Spielstand reines JSON bleibt und Gebäude sich in vernünftiger Zeit lohnen.
 * REGEL:  Balance-Ziele aus Protokoll Runde 2, Entscheidung 5. Amortisation wird GEMESSEN (Region mit und ohne
 *         Gebäude durch eine Monatsbuchung), nicht aus data/gebaeude.js gerechnet. Die Balance-Tabelle ist nur
 *         Ausgabe. Den Spielstand ändern nur befehl() und tick(); einzige Ausnahmen sind als MESSAUFBAU markiert.
 * DEBUG:  `node tests/wirtschaft.mjs` gibt Laufzeiten, Amortisation je Typ und Ausbau je Reich aus.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { gebaeudeDerRegion, bilanzReich, kartenWerte } from '../src/sim/abfragen.js';
import { lageDerKarte, datenFehlerWirtschaft } from '../src/sim/lage.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { GEBAEUDE } from '../data/gebaeude.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { pruefe, bericht, abschnitt } from './hilfen.mjs';
import { lauf, klon, summeBuch, messGold, MAX_AMORT_MONATE } from './wirtschaftslauf.mjs';
import { pruefeBefehle, pruefeAbdeckung } from './wirtschaft-befehle.mjs';
import { pruefeHeerBefehle } from './heere-befehle.mjs';
import { pruefeKriegBefehle } from './krieg-befehle.mjs';
import { pruefeAbleitung } from './abdeckung.mjs';

const JAHRE = 10;
const RUNDREISE_JAHR = 5;
const MAX_DATEI_MS = 3000;
const MAX_JSON_BYTES = 1_000_000;
const AMORT_MEDIAN_MIN = 30;
const AMORT_MEDIAN_MAX = 60;
const NICHT_LOHNEND_MAX = 0.3;
const AUSBAU_FRUEHESTENS = 36;
const TAGE_JAHR = 12 * TAGE_PRO_MONAT;

const tStart = performance.now();
const karte = erstelleKarte();
const summe = (z) => pruefsumme(JSON.stringify(z));
const lage = lageDerKarte(karte).regionen;

const fehlerDaten = datenFehlerWirtschaft(karte);
pruefe('datenFehlerWirtschaft(karte) ist leer', Array.isArray(fehlerDaten) && fehlerDaten.length === 0, JSON.stringify(fehlerDaten).slice(0, 120));

// ── Langläufe: alle Reiche bauen gierig (A, B), mit JSON-Rundreise (C), Gegenprobe nur Reich 0 baut (D) ─────
const alle = karte.reiche.map((r) => r.id);
const A = lauf(karte, { jahre: JAHRE, bauer: alle });
const B = lauf(karte, { jahre: JAHRE, bauer: alle });
const C = lauf(karte, { jahre: JAHRE, bauer: alle, rundreiseTag: RUNDREISE_JAHR * TAGE_JAHR });
const D = lauf(karte, { jahre: JAHRE, bauer: [0] });
console.log(`Langläufe ${JAHRE} Jahre: ${[A, B, C, D].map((l) => `${l.ms.toFixed(0)} ms`).join(' · ')} · ${A.fertig} Gebäude fertig (A)`);

pruefe('Kasse jeden Monat je Reich: gold = Σ gesamt, Δgold = Σ vormonat, ganzzahlig, ≥ 0 (alle bauen)',
  A.verstoesse.length === 0, A.verstoesse.slice(0, 2).join(' | ') || `${karte.reiche.length} Reiche × ${JAHRE * 12} Monate`);
pruefe('dasselbe, wenn nur Reich 0 baut', D.verstoesse.length === 0, D.verstoesse.slice(0, 2).join(' | '));
// Partner-Tests: ohne sie wären die Kassentests auch grün, wenn niemand baut oder nichts kostet.
const gesamt = (l, art) => l.z.reiche.reduce((s, k) => s + k.buch.gesamt[art], 0);
pruefe('Partner: mindestens 1 Gebäude fertig geworden', A.fertig >= 1, `${A.fertig}`);
pruefe('Partner: Unterhalt > 0 gebucht', gesamt(A, 'unterhalt') < 0, `${gesamt(A, 'unterhalt')}`);
pruefe('Partner: Baukosten gebucht', gesamt(A, 'bau') < 0, `${gesamt(A, 'bau')}`);
pruefe('Partner: Gebäudeertrag gebucht', gesamt(A, 'gebaeude') > 0, `${gesamt(A, 'gebaeude')}`);

pruefe(`zwei Läufe über ${JAHRE} Jahre → gleiche Prüfsumme`, summe(A.z) === summe(B.z), summe(A.z).toString(16));
pruefe('Gegenprobe: anderes Bauprogramm → andere Prüfsumme', summe(A.z) !== summe(D.z), summe(D.z).toString(16));
pruefe(`JSON-Rundreise nach ${RUNDREISE_JAHR} Jahren → gleiche End-Prüfsumme`, summe(A.z) === summe(C.z), summe(C.z).toString(16));
const groesse = JSON.stringify(A.z).length;
pruefe(`Spielstand nach ${JAHRE} Jahren < 1 MB JSON`, groesse < MAX_JSON_BYTES, `${groesse} Zeichen`);
const nichtBauer = D.z.reiche.filter((_, r) => r !== 0);
pruefe('Reiche ohne Bau sammeln Gold (mehr als zu Beginn)', nichtBauer.length > 0 && nichtBauer.every((k) => k.gold > k.buch.gesamt.start),
  `ärmstes ${Math.min(...nichtBauer.map((k) => k.gold))}`);

// ── Spielstand ist reines JSON: nur Zahlen (endlich), Texte, Wahrheitswerte, null, Listen, schlichte Objekte ─────
function fremdeWerte(wert, pfad, gefunden, gesehen) {
  if (wert === null || typeof wert === 'string' || typeof wert === 'boolean') return;
  if (typeof wert === 'number') { if (!Number.isFinite(wert)) gefunden.push(`${pfad}=${wert}`); return; }
  if (typeof wert !== 'object') { gefunden.push(`${pfad}: ${typeof wert}`); return; }
  if (gesehen.has(wert)) { gefunden.push(`${pfad}: doppelter Verweis`); return; }
  gesehen.add(wert);
  const art = Object.getPrototypeOf(wert);
  if (!Array.isArray(wert) && art !== Object.prototype) { gefunden.push(`${pfad}: ${wert.constructor?.name ?? 'Objekt'}`); return; }
  for (const [k, v] of Object.entries(wert)) fremdeWerte(v, `${pfad}.${k}`, gefunden, gesehen);
}
for (const [name, z] of [['Tag 0', neuerZustand(karte, 0)], [`nach ${JAHRE} Jahren`, A.z]]) {
  const gefunden = [];
  fremdeWerte(z, 'z', gefunden, new Set());
  pruefe(`Spielstand ${name}: nur einfache Werte, Listen, Objekte (kein Map/Set/Typed Array/NaN)`, gefunden.length === 0, gefunden.slice(0, 3).join(', '));
}

// ── HUD-Zahl = gebuchte Zahl: bilanzReich().saldo sagt die nächste Monatsbuchung voraus ─────
const v = klon(A.z);
while (v.tag % TAGE_PRO_MONAT !== TAGE_PRO_MONAT - 1) tick(v, karte);
const vorhergesagt = v.reiche.map((_, r) => bilanzReich(v, karte, r).saldo);
tick(v, karte);
const daneben = v.reiche.filter((k, r) => summeBuch(k.buch.vormonat) !== vorhergesagt[r]).length;
pruefe('bilanzReich().saldo = tatsächliche Monatsbuchung (mit Gebäuden)', daneben === 0, `${daneben} Reiche daneben`);
const z0 = neuerZustand(karte, 0);
const w = kartenWerte(z0, karte, 'ausgaben');
pruefe('kartenWerte Ausgaben: fremde Regionen null, eigene eine Zahl', w.length === karte.regionen.length &&
  w.every((x, id) => (z0.besitz[id] === z0.spieler ? Number.isInteger(x) : x === null)));

// ── Befehle: eigene Dateien (jeder Grund-Code erlaubt + verboten), Abdeckung über alle Quellen in src/sim ─────
const SIM = new URL('../src/sim/', import.meta.url);
const quellen = readdirSync(SIM).filter((d) => d.endsWith('.js'))
  .map((datei) => ({ datei, text: readFileSync(new URL(datei, SIM), 'utf8') })).filter((q) => q.text.includes("grund('"));
abschnitt('Befehle der Wirtschaft (wirtschaft-befehle.mjs)');
const gesehen = pruefeBefehle(karte, lage);
abschnitt('Befehle der Heere (heere-befehle.mjs, läuft hier wegen der gemeinsamen Abdeckung)');
pruefeHeerBefehle(karte, gesehen);
abschnitt('Befehle des Kriegs (krieg-befehle.mjs, Runde 6, gemeinsame Abdeckung)');
pruefeKriegBefehle(karte, gesehen);
abschnitt('Abdeckung je Code und je Befehlsart (abdeckung.mjs)');
pruefeAbleitung();
pruefeAbdeckung(quellen, gesehen);
abschnitt('Balance der Wirtschaft');

// ── Balance: Amortisation GEMESSEN je Bauplatz ─────
// MESSAUFBAU: Kosten = Golddifferenz bei befehl(); Netto = Monatsbuchung des Besitzers mit − ohne das Gebäude.
// Das Gebäude wird dafür in einer Kopie direkt als fertig eingetragen (sonst 120–180 Tage Bauzeit je Platz).
const basis = neuerZustand(karte, 0);
for (let t = 1; t < TAGE_PRO_MONAT; t++) tick(basis, karte);
const ohne = klon(basis);
tick(ohne, karte);
const amortJeTyp = new Map(GEBAEUDE.map((g) => [g.schluessel, []]));
const besteJeRegion = karte.regionen.map(() => Infinity);
let hudAbweichung = [];
for (let id = 0; id < karte.regionen.length; id++) {
  const besitzer = basis.besitz[id];
  for (const g of gebaeudeDerRegion(basis, karte, id, besitzer)) {
    if (g.grund && g.grund.code !== 'GOLD') continue; // Bauplatz nicht erlaubt (Küste, Bergland)
    const k = klon(basis);
    messGold(k, besitzer, g.kosten); // genug Gold für den Bau
    const vorBau = k.reiche[besitzer].gold;
    befehl(k, karte, { art: 'BAUEN', reich: besitzer, region: id, gebaeude: g.schluessel });
    const kosten = vorBau - k.reiche[besitzer].gold;
    const m = klon(basis);
    m.holdings[id].gebaeude.push(g.schluessel); // MESSAUFBAU: als fertig eingetragen
    tick(m, karte);
    const netto = summeBuch(m.reiche[besitzer].buch.vormonat) - summeBuch(ohne.reiche[besitzer].buch.vormonat);
    if (netto !== g.ertrag - g.unterhalt || kosten !== g.kosten) hudAbweichung.push(`${karte.regionen[id].name}/${g.schluessel}`);
    const monate = netto > 0 && kosten > 0 ? kosten / netto : Infinity;
    amortJeTyp.get(g.schluessel).push(monate);
    besteJeRegion[id] = Math.min(besteJeRegion[id], monate);
  }
}
pruefe('Ertrag − Unterhalt und Kosten im HUD = gemessene Buchung, an jedem Bauplatz', hudAbweichung.length === 0,
  hudAbweichung.slice(0, 4).join(', '));
console.log('Amortisation (gemessen, Monate nach Fertigstellung) je Typ:');
// WARUM ohne Kaserne (Runde 3, Entscheidung 7): Sie bringt absichtlich kein Gold (wirkung 'keine'), sondern schaltet
// das Ausbilden frei — eine Amortisation in Gold gibt es für sie nicht. Das Ziel 30–60 Monate gilt für Gold-Gebäude.
for (const def of GEBAEUDE.filter((g) => g.wirkung.art !== 'keine')) {
  const m = amortJeTyp.get(def.schluessel).sort((a, b) => a - b);
  const median = m[Math.floor(m.length / 2)];
  const ueber = m.filter((x) => x > MAX_AMORT_MONATE).length;
  console.log(`  ${def.name.padEnd(9)} ${String(m.length).padStart(3)} Plätze · min ${m[0]?.toFixed(0)} · Median ${median?.toFixed(0)} · > ${MAX_AMORT_MONATE}: ${ueber}`);
  pruefe(`${def.name}: Median-Amortisation ${AMORT_MEDIAN_MIN}–${AMORT_MEDIAN_MAX} Monate`, m.length > 0 && median >= AMORT_MEDIAN_MIN && median <= AMORT_MEDIAN_MAX, median?.toFixed(1));
  pruefe(`${def.name}: höchstens ${NICHT_LOHNEND_MAX * 100} % der Bauplätze nicht lohnend (> ${MAX_AMORT_MONATE} Monate)`,
    m.length > 0 && ueber / m.length <= NICHT_LOHNEND_MAX, `${ueber}/${m.length}`);
}
const ohneLohn = karte.regionen.filter((r) => besteJeRegion[r.id] > MAX_AMORT_MONATE).map((r) => r.name);
// WARUM nur Hinweis: „jede Region hat ein lohnendes Gebäude“ ist kein beschlossenes Balance-Ziel (Entscheidung 5
// zählt je Typ). Arme Wüstenregionen ohne lohnenden Bau können gewollt sein → Rückfrage an die Spielmechanik.
console.log(`HINWEIS Regionen ohne Gebäude mit ≤ ${MAX_AMORT_MONATE} Monaten Amortisation: ${ohneLohn.join(', ') || 'keine'}`);

// Gegenprobe der Messmethode mit einem echten Bau (ohne Messaufbau): Gutshof kostet genau das Startgold.
pruefeEchtenBau();
function pruefeEchtenBau() {
  const z = neuerZustand(karte, 0);
  const plaetze = karte.regionen.filter((r) => z.besitz[r.id] === 0);
  const g0 = plaetze.map((r) => ({ id: r.id, g: gebaeudeDerRegion(z, karte, r.id, 0).find((g) => g.schluessel === 'gutshof') }))
    .filter((p) => p.g && p.g.grund === null && p.g.ertrag > p.g.unterhalt)
    .sort((a, b) => a.g.kosten / (a.g.ertrag - a.g.unterhalt) - b.g.kosten / (b.g.ertrag - b.g.unterhalt))[0];
  if (!g0) { pruefe('echter Gutshof-Bau: Reich 0 hat einen baubaren Platz', false); return; }
  const mit = klon(z);
  befehl(mit, karte, { art: 'BAUEN', reich: 0, region: g0.id, gebaeude: 'gutshof' });
  const ohneBau = klon(z);
  const erwartet = g0.g.bauMonate + Math.ceil(g0.g.kosten / (g0.g.ertrag - g0.g.unterhalt));
  let monat = 0;
  while (monat < erwartet + 3 && !(monat > 0 && mit.reiche[0].gold >= ohneBau.reiche[0].gold)) {
    for (let t = 0; t < TAGE_PRO_MONAT; t++) { tick(mit, karte); tick(ohneBau, karte); }
    monat++;
  }
  pruefe('echter Gutshof-Bau holt das Gold ohne Bau ein, ±1 Monat wie gemessen', Math.abs(monat - erwartet) <= 1,
    `Monat ${monat}, erwartet ${erwartet} (Bau ${g0.g.bauMonate} + Amortisation)`);
}

// ── Ausbau: gieriger Bauer, alle Reiche (Lauf A) ─────
const regionenJeReich = karte.reiche.map((re) => A.z.besitz.filter((b) => b === re.id).length);
const monate = [...A.ausbauMonat].sort((a, b) => a - b);
const medianAusbau = monate[Math.floor(monate.length / 2)];
const mehrere = karte.reiche.filter((re) => regionenJeReich[re.id] >= 2);
const frueh = mehrere.filter((re) => A.ausbauMonat[re.id] < AUSBAU_FRUEHESTENS);
console.log('Ausbau fertig (Monat, ∞ = nach 10 Jahren nicht fertig): ' +
  karte.reiche.map((re) => `${re.name} ${regionenJeReich[re.id]}R ${A.ausbauMonat[re.id]}`).join(' · '));
pruefe(`Ausbau im Median nicht vor Monat ${AUSBAU_FRUEHESTENS}`, medianAusbau >= AUSBAU_FRUEHESTENS, `Median ${medianAusbau}`);
pruefe(`kein Reich mit ≥ 2 Regionen vor Monat ${AUSBAU_FRUEHESTENS} ausgebaut`, mehrere.length > 0 && frueh.length === 0,
  frueh.map((re) => `${re.name} ${A.ausbauMonat[re.id]}`).join(', ') || `${mehrere.length} Reiche geprüft`);

const ms = performance.now() - tStart;
pruefe(`ganze Datei unter ${MAX_DATEI_MS / 1000} s`, ms < MAX_DATEI_MS, `${ms.toFixed(0)} ms`);
bericht('wirtschaft');
