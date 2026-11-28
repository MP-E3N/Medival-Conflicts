/**
 * grafik-werteskala.mjs — Tests der Farbtabelle für die Kartenfilter (src/grafik/werteskala.js) und der
 *                         Namensanker (innersteZellen in src/grafik/abstandsfelder.js). Läuft ohne three.
 *
 * ZWECK:  Quintile verteilen die Regionen gleichmäßig auf 5 Stufen; Grenzen bleiben fest, bis ein Wert über das
 *         Maximum steigt; null → Grau; fremde Regionen gedämpft; Alpha = Reichs-ID in jedem Modus;
 *         Namensanker halten Abstand von Burgen und liegen in der eigenen Region.
 * REGEL:  Soll-Befund des Lead zum Grafiker, Runde 2 (Vorlage farbtabelle.mjs). Farben über Eigenschaften
 *         (Grau = kaum Buntheit, gedämpft = weniger bunt), nicht über feste RGB-Werte.
 * DEBUG:  `node tests/grafik-werteskala.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { stufenGrenzen, brauchtNeueGrenzen, stufeVon, stufenFarben, schreibeFarbtabelle, WERTE_MODI } from '../src/grafik/werteskala.js';
import { innersteZellen } from '../src/grafik/abstandsfelder.js';
import { hexZuRgb } from '../src/kern/farbe.js';
import { pruefe, bericht } from './hilfen.mjs';

const STUFEN = 5;
const TEXEL = 256;
/** Höchste Buntheit (max − min der Kanäle), die noch als Grau gilt. */
const GRAU_MAX = 12;
/** Erlaubte Abweichung der Regionsfarbe von der Reichsfarbe im Filter Reiche (Streuung ±8 % + Rundung). */
const STREUUNG_MAX = 0.09;

const karte = erstelleKarte();
const besitz = karte.regionen.map((r) => r.reich);
const reichRgb = karte.reiche.map((r) => hexZuRgb(r.farbe));
const spieler = besitz[0];
const buntheit = (d, id) => Math.max(d[4 * id], d[4 * id + 1], d[4 * id + 2]) - Math.min(d[4 * id], d[4 * id + 1], d[4 * id + 2]);
const tabelle = (modus, werte) => {
  const d = new Uint8Array(TEXEL * 4);
  const g = werte ? stufenGrenzen(werte) : null;
  const wm = Object.fromEntries(WERTE_MODI.map((m) => [m, m === modus ? werte : null]));
  const gm = Object.fromEntries(WERTE_MODI.map((m) => [m, m === modus ? g : null]));
  const fm = Object.fromEntries(WERTE_MODI.map((m) => [m, stufenFarben(m)]));
  schreibeFarbtabelle(d, { modus, besitz, reichRgb, spieler, werte: wm, grenzen: gm, farben: fm });
  return d;
};

// ── Stufen und Grenzen ─────
const hundert = Array.from({ length: 100 }, (_, i) => i + 1);
const g = stufenGrenzen(hundert);
const jeStufe = new Array(STUFEN).fill(0);
for (const w of hundert) jeStufe[stufeVon(w, g)]++;
// WARUM ±1: Die Schwelle ist der Wert AM Quintil-Platz und zählt zur unteren Stufe (heute 21/20/20/20/19).
// Optisch belanglos; grobe Fehler (alles in einer Stufe, Stufe leer) fängt der Test trotzdem.
pruefe('Quintile: 100 verschiedene Werte → 20 ± 1 je Stufe', jeStufe.every((n) => Math.abs(n - 20) <= 1), jeStufe.join('/'));
pruefe('Stufe steigt nie, wenn der Wert steigt', hundert.every((w, i) => i === 0 || stufeVon(w, g) >= stufeVon(hundert[i - 1], g)));
pruefe('kleinster Wert Stufe 0, größter Stufe 4', stufeVon(1, g) === 0 && stufeVon(100, g) === STUFEN - 1);
pruefe('ohne Spreizung oder nur null → keine Grenzen', stufenGrenzen([5, 5, null]) === null && stufenGrenzen([null, null]) === null && stufenGrenzen([]) === null);
pruefe('null wird bei den Quintilen übergangen', JSON.stringify(stufenGrenzen([...hundert, null, null])) === JSON.stringify(g));
pruefe('ohne Grenzen → neue Grenzen nötig', brauchtNeueGrenzen(hundert, null) === true);
pruefe('gleiche Werte → Grenzen bleiben', brauchtNeueGrenzen(hundert, g) === false);
pruefe('Werte ändern sich unterhalb des Maximums → Grenzen bleiben', brauchtNeueGrenzen(hundert.map((w) => (w < 50 ? w + 30 : w)), g) === false);
pruefe('Wert = Maximum → Grenzen bleiben', brauchtNeueGrenzen([...hundert, 100], g) === false);
pruefe('ein Wert über dem Maximum → neue Grenzen', brauchtNeueGrenzen(hundert.map((w) => (w === 100 ? 101 : w)), g) === true);

// ── Farbtabelle ─────
const werte = karte.regionen.map((_, i) => (i === 1 ? null : (i % 7) + 1));
for (const modus of ['politisch', 'gelaende', ...WERTE_MODI]) {
  const d = tabelle(modus, WERTE_MODI.includes(modus) ? werte : null);
  pruefe(`Modus ${modus}: Alpha jeder Region = Reichs-ID`, besitz.every((b, id) => d[4 * id + 3] === Math.min(255, b)));
}
const pol = tabelle('politisch', null);
pruefe('Filter Reiche: Regionsfarbe = Reichsfarbe ± 9 %', besitz.every((b, id) => [0, 1, 2].every((k) =>
  Math.abs(pol[4 * id + k] - reichRgb[b][k]) <= Math.max(2, reichRgb[b][k] * STREUUNG_MAX))));
for (const modus of WERTE_MODI) {
  const d = tabelle(modus, werte);
  pruefe(`${modus}: Region ohne Wert (null) ist grau`, buntheit(d, 1) <= GRAU_MAX, `Buntheit ${buntheit(d, 1)}`);
  // Gleicher Wert, einmal eigene, einmal fremde Region → fremde weniger bunt (gedämpft), aber nicht gleich.
  const paar = karte.regionen.map((r) => r.id).filter((id) => id !== 1);
  const eigene = paar.find((id) => besitz[id] === spieler);
  const fremde = paar.find((id) => besitz[id] !== spieler && werte[id] === werte[eigene]);
  const farbe = (id) => [...d.slice(4 * id, 4 * id + 3)].join(',');
  pruefe(`${modus}: fremde Region mit gleichem Wert ist gedämpft`, eigene !== undefined && fremde !== undefined &&
    buntheit(d, fremde) < buntheit(d, eigene) && farbe(fremde) !== farbe(eigene), `${farbe(eigene)} / ${farbe(fremde)}`);
  const f = stufenFarben(modus);
  pruefe(`${modus}: 5 verschiedene Stufenfarben`, f.length === STUFEN && new Set(f.map((c) => c.join(','))).size === STUFEN);
}

// ── Namensanker (Kann-Befund): Abstand von Hindernissen, Anker in der eigenen Region ─────
const N = 9;
const feld = new Int32Array(N * N).fill(0);
const mitte = 4 * N + 4;
const frei = innersteZellen(N, N, feld, 1, 1, 1);
pruefe('innersteZellen: Quadrat ohne Hindernis → Mitte', frei.zelle[0] === mitte, `Zelle ${frei.zelle[0]}`);
const mitHindernis = innersteZellen(N, N, feld, 1, 1, 1, [mitte]);
pruefe('innersteZellen: Hindernis in der Mitte → Anker weicht aus', mitHindernis.zelle[0] !== mitte && mitHindernis.abstand[0] > 0,
  `Zelle ${mitHindernis.zelle[0]}, Abstand ${mitHindernis.abstand[0].toFixed(2)}`);
const kennung = Int32Array.from(karte.region);
const burgen = karte.regionen.map((r) => r.zelle);
const anker = innersteZellen(karte.breite, karte.hoehe, kennung, karte.regionen.length, karte.zellBreite, karte.zellTiefe, burgen);
const aufBurg = karte.regionen.filter((r) => anker.zelle[r.id] === r.zelle).map((r) => r.name);
pruefe('kein Namensanker auf der Burgzelle seiner Region', aufBurg.length === 0, aufBurg.slice(0, 4).join(', '));
const draussen = karte.regionen.filter((r) => kennung[anker.zelle[r.id]] !== r.id).map((r) => r.name);
pruefe('jeder Namensanker liegt in der eigenen Region', draussen.length === 0, draussen.slice(0, 4).join(', '));

bericht('grafik-werteskala');
