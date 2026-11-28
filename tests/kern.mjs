/**
 * kern.mjs — Tests der gemeinsamen Hilfen in src/kern/ (läuft in Node, ohne Browser).
 *
 * ZWECK: Zufall mit Startwert ist wiederholbar und speicherbar, Rauschen ist stetig und in 0..1, Texte haben das
 *        deutsche Zahlenbild, Farben in data/ sind gültig, Prüfsummen erkennen jede Änderung, der Haufen gibt in
 *        fester Ordnung heraus (Kosten, Rang, Wert).
 * REGEL: Grenzwerte als Maximum über viele Punkte messen, nicht an einer Stichprobe (Probefahrt R1).
 * DEBUG: `node tests/kern.mjs`
 */
import { erstelleZufall, zufallZahl, zufallGanz, rauschen2 } from '../src/kern/zufall.js';
import { klemme, mische, glatt, abstandZuStrecke } from '../src/kern/mathe.js';
import { zahlText, flaecheText, prozentText, goldText, saldoText, tageText } from '../src/kern/format.js';
import { hexZuRgb } from '../src/kern/farbe.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { Haufen } from '../src/kern/haufen.js';
import { REICHE } from '../data/reiche.js';
import { GELAENDE_ARTEN } from '../data/gelaende.js';
import { pruefe, bericht } from './hilfen.mjs';

const wirft = (f) => { try { f(); return false; } catch { return true; } };
const folge = (zufall, n) => Array.from({ length: n }, () => zufallZahl(zufall));

// ── Zufall mit Zustand ─────
{
  const a = folge(erstelleZufall(1200), 1000);
  const b = folge(erstelleZufall(1200), 1000);
  const c = folge(erstelleZufall(1201), 1000);
  pruefe('Zufall: gleicher Startwert → gleiche Folge', a.length === 1000 && a.every((v, i) => v === b[i]));
  pruefe('Zufall: anderer Startwert → andere Folge', c.filter((v, i) => v === a[i]).length === 0);
  pruefe('Zufall: alle Werte in 0 ≤ x < 1', a.every((v) => v >= 0 && v < 1));

  const viele = folge(erstelleZufall(7), 20000);
  const mittel = viele.reduce((s, v) => s + v, 0) / viele.length;
  pruefe('Zufall: Mittelwert über 20 000 Werte ≈ 0,5', Math.abs(mittel - 0.5) < 0.01, mittel.toFixed(4));

  // Speichern/Laden: Zustand als JSON hin und zurück, danach geht die Folge genau gleich weiter.
  const z = erstelleZufall(42);
  folge(z, 37);
  const geladen = JSON.parse(JSON.stringify(z));
  const weiter = folge(z, 50);
  const weiterGeladen = folge(geladen, 50);
  pruefe('Zufall: Zustand übersteht JSON, Folge läuft gleich weiter', weiter.every((v, i) => v === weiterGeladen[i])
    && z.stand === geladen.stand, `stand ${z.stand}`);

  const wuerfel = erstelleZufall(3);
  const zaehler = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 6000; i++) zaehler[zufallGanz(wuerfel, 1, 6)]++;
  pruefe('zufallGanz(1, 6): nur 1..6, jede Zahl 850–1150 mal von 6000', zaehler[0] === 0
    && zaehler.slice(1).every((n) => n > 850 && n < 1150), zaehler.slice(1).join(' '));
  pruefe('erstelleZufall ohne Zahl → Fehler', wirft(() => erstelleZufall(/** @type {any} */ ('abc'))) && wirft(() => erstelleZufall(NaN)));
  pruefe('zufallGanz mit max < min → Fehler', wirft(() => zufallGanz(erstelleZufall(1), 5, 4)));
}

// ── Rauschen ohne Zustand ─────
{
  let min = Infinity;
  let max = -Infinity;
  let sprungX = 0;
  let sprungY = 0;
  let gleich = true;
  const schritt = 0.001;
  for (let i = 0; i < 300; i++) {
    for (let j = 0; j < 300; j++) {
      const x = -40 + i * 0.27;
      const y = -40 + j * 0.31;
      const w = rauschen2(x, y, 5);
      if (w !== rauschen2(x, y, 5)) gleich = false;
      min = Math.min(min, w);
      max = Math.max(max, w);
      sprungX = Math.max(sprungX, Math.abs(rauschen2(x + schritt, y, 5) - w));
      sprungY = Math.max(sprungY, Math.abs(rauschen2(x, y + schritt, 5) - w));
    }
  }
  pruefe('rauschen2: gleiche Eingabe → gleicher Wert (90 000 Punkte)', gleich);
  pruefe('rauschen2: alle Werte in 0..1', min >= 0 && max <= 1, `${min.toFixed(3)}..${max.toFixed(3)}`);
  pruefe('rauschen2: nicht flach (Spanne > 0,6)', max - min > 0.6, (max - min).toFixed(3));
  // Steigung des smoothstep höchstens 1,5 je Gittereinheit → bei 0,001 Schritt höchstens 0,0015 Unterschied.
  pruefe('rauschen2: stetig, Nachbarpunkte (Abstand 0,001) unterscheiden sich höchstens um 0,002', sprungX <= 0.002 && sprungY <= 0.002,
    `max ${sprungX.toFixed(5)} / ${sprungY.toFixed(5)}`);
  pruefe('rauschen2: stetig über die Gitterlinie bei 0', Math.abs(rauschen2(-1e-6, 0.5, 5) - rauschen2(1e-6, 0.5, 5)) < 1e-4);

  // Reihenfolge-unabhängig: rückwärts gerechnet ergibt dieselben Werte.
  const vor = [];
  const rueck = [];
  for (let i = 0; i < 500; i++) vor.push(rauschen2(i * 0.13, i * 0.07, 9));
  for (let i = 499; i >= 0; i--) rueck[i] = rauschen2(i * 0.13, i * 0.07, 9);
  pruefe('rauschen2: unabhängig von der Rechenreihenfolge', vor.every((v, i) => v === rueck[i]));

  let verschieden = 0;
  for (let i = 0; i < 100; i++) if (rauschen2(i + 0.5, 3.5, 1) !== rauschen2(i + 0.5, 3.5, 2)) verschieden++;
  pruefe('rauschen2: anderer Startwert → anderes Muster', verschieden >= 99, `${verschieden}/100 verschieden`);

  let summe = 0;
  for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) summe += rauschen2(i, j, 11);
  pruefe('rauschen2: Gitterwerte im Mittel ≈ 0,5', Math.abs(summe / 10000 - 0.5) < 0.02, (summe / 10000).toFixed(4));
}

// ── Mathe ─────
pruefe('klemme', klemme(5, 0, 3) === 3 && klemme(-1, 0, 3) === 0 && klemme(2, 0, 3) === 2);
pruefe('mische', mische(10, 20, 0) === 10 && mische(10, 20, 1) === 20 && mische(10, 20, 0.25) === 12.5);
pruefe('glatt: Ränder, Mitte, außerhalb', glatt(0, 1, 0) === 0 && glatt(0, 1, 1) === 1 && glatt(0, 1, 0.5) === 0.5
  && glatt(0, 1, -3) === 0 && glatt(0, 1, 7) === 1 && glatt(2, 4, 3) === 0.5);
pruefe('glatt: gleiche Kanten → Stufe statt NaN', glatt(1, 1, 0.5) === 0 && glatt(1, 1, 1) === 1);
pruefe('abstandZuStrecke: über der Mitte', abstandZuStrecke(0, 1, -1, 0, 1, 0) === 1);
pruefe('abstandZuStrecke: hinter dem Ende zählt der Endpunkt', abstandZuStrecke(3, 0, -1, 0, 1, 0) === 2);
pruefe('abstandZuStrecke: Strecke ist ein Punkt', abstandZuStrecke(3, 4, 0, 0, 0, 0) === 5);
pruefe('abstandZuStrecke: schräge Strecke', Math.abs(abstandZuStrecke(0, 2, 0, 0, 2, 2) - Math.SQRT2) < 1e-12);

// ── Format ─────
const textFaelle = [
  [zahlText(1234567), '1.234.567'],
  [zahlText(999), '999'],
  [zahlText(1000), '1.000'],
  [zahlText(0), '0'],
  [zahlText(12.5), '13'],
  [zahlText(12.5, 1), '12,5'],
  [zahlText(1234.5678, 2), '1.234,57'],
  [zahlText(3, 2), '3,00'],
  [zahlText(-1234), '−1.234'],
  [zahlText(-0.4), '0'],
  [zahlText(NaN), '?'],
  [zahlText(Infinity), '?'],
  [flaecheText(12345.6), '12.346 km²'],
  [prozentText(0.663), '66 %'],
  [prozentText(0.6634, 1), '66,3 %'],
  [prozentText(1), '100 %'],
];
const falsch = textFaelle.filter(([ist, soll]) => ist !== soll);
pruefe(`Format: ${textFaelle.length} Textfälle (Tausenderpunkt, Komma, Minus, Rundung, NaN)`, falsch.length === 0,
  falsch.map(([ist, soll]) => `„${ist}“ statt „${soll}“`).join(', '));

// Gold und Saldo (Runde 2, Entscheidung 7): ganzzahlig, Saldo immer mit Vorzeichen, „±0“ für null.
const goldFaelle = [
  [goldText(1240), '1.240'],
  [goldText(0), '0'],
  [goldText(999.6), '1.000'],
  [goldText(-35), '−35'],
  [goldText(1234567), '1.234.567'],
  [goldText(NaN), '?'],
  [saldoText(35), '+35'],
  [saldoText(-12), '−12'],
  [saldoText(0), '±0'],
  [saldoText(-0.4), '±0'],
  [saldoText(0.4), '±0'],
  [saldoText(0.5), '+1'],
  [saldoText(-0.5), '−1'],
  [saldoText(1240), '+1.240'],
  [saldoText(-1240.4), '−1.240'],
  [saldoText(Infinity), '?'],
];
const goldFalsch = goldFaelle.filter(([ist, soll]) => ist !== soll);
pruefe(`goldText/saldoText: ${goldFaelle.length} Textfälle (Tausenderpunkt, Vorzeichen, ±0, Rundung)`, goldFalsch.length === 0,
  goldFalsch.map(([ist, soll]) => `„${ist}“ statt „${soll}“`).join(', '));
pruefe('saldoText nutzt das echte Minus (U+2212), nie den Bindestrich', !saldoText(-7).includes('-') && saldoText(-7).startsWith('−'));
const tageFaelle = [
  [tageText(1), '1 Tag'],
  [tageText(3), '3 Tage'],
  [tageText(0), '0 Tage'],
  [tageText(21), '21 Tage'],
  [tageText(1500), '1.500 Tage'],
  [tageText(0.6), '1 Tag'],
  [tageText(1.4), '1 Tag'],
  [tageText(1.5), '2 Tage'],
  [tageText(-1), '−1 Tag'],
  [tageText(NaN), '? Tage'],
];
const tageFalsch = tageFaelle.filter(([ist, soll]) => ist !== soll);
pruefe(`tageText: ${tageFaelle.length} Textfälle (Einzahl nur bei angezeigter 1, Tausenderpunkt, Rundung)`, tageFalsch.length === 0,
  tageFalsch.map(([ist, soll]) => `„${ist}“ statt „${soll}“`).join(', '));

// ── Farbe ─────
const rgb = hexZuRgb('#3b5ba5');
pruefe('hexZuRgb #3b5ba5 → 59, 91, 165', rgb[0] === 59 && rgb[1] === 91 && rgb[2] === 165);
pruefe('hexZuRgb: Großbuchstaben', hexZuRgb('#FFFFFF').every((v) => v === 255));
pruefe('hexZuRgb: Tippfehler → Fehler', wirft(() => hexZuRgb('#12345')) && wirft(() => hexZuRgb('3b5ba5')) && wirft(() => hexZuRgb('#gg0000')));
const farbenAusData = [...REICHE, ...GELAENDE_ARTEN].map((d) => d.farbe);
pruefe('alle Farben in data/reiche.js und data/gelaende.js sind gültig', farbenAusData.length > 0 && !farbenAusData.some((f) => wirft(() => hexZuRgb(f))),
  `${farbenAusData.length} Farben`);

// ── Prüfsumme ─────
{
  const feld = new Float32Array([0.1, 0.2, 0.3]);
  const anders = new Float32Array([0.1, 0.2, 0.3000001]);
  const summe = pruefsumme(feld, [1, 2, 3], 'Paris');
  pruefe('Prüfsumme: ganze Zahl 0 .. 2³²−1', Number.isInteger(summe) && summe >= 0 && summe < 2 ** 32, summe.toString(16));
  pruefe('Prüfsumme: gleiche Daten → gleiche Summe', summe === pruefsumme(new Float32Array([0.1, 0.2, 0.3]), [1, 2, 3], 'Paris'));
  pruefe('Prüfsumme: kleinste Änderung im Float32Array erkannt', pruefsumme(feld) !== pruefsumme(anders));
  pruefe('Prüfsumme: Reihenfolge zählt', pruefsumme([1, 2]) !== pruefsumme([2, 1]));
  pruefe('Prüfsumme: Verschachtelung zählt', pruefsumme([[1, 2], [3]]) !== pruefsumme([[1], [2, 3]]));
  pruefe('Prüfsumme: Teilansicht eines Typed Array zählt nur ihren Ausschnitt',
    pruefsumme(new Int16Array([7, 8, 9]).subarray(1)) === pruefsumme(new Int16Array([8, 9])));
  const summen = new Set();
  for (let i = 0; i < 10000; i++) summen.add(pruefsumme([i]));
  pruefe('Prüfsumme: 10 000 verschiedene Listen → 10 000 verschiedene Summen', summen.size === 10000, `${summen.size}`);
  pruefe('Prüfsumme: unbekannte Art → Fehler', wirft(() => pruefsumme(/** @type {any} */ ({ a: 1 }))));
}

// ── Haufen ─────
{
  // Ordnung zum Vergleichen: Kosten, dann Rang, dann Wert (wie src/kern/haufen.js).
  const ordnung = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  const gleich = (a, b) => a.length === b.length && a.every((e, i) => e[0] === b[i][0] && e[1] === b[i][1] && e[2] === b[i][2]);
  const nimm = (h) => { const w = h.raus(); return [h.letzteKosten, h.letzterRang, w]; };
  // WARUM so viele Gleichstände: Kosten aus 10 Stufen, Rang aus 0..4 — nur dann zählen die Gleichstandsregeln.
  const zufall = erstelleZufall(5);
  const eintraege = Array.from({ length: 3000 }, (_, i) => [zufallGanz(zufall, 0, 9) / 4, zufallGanz(zufall, 0, 4), (i * 7919) % 3001]);
  const h = new Haufen(2); // klein → muss mehrmals wachsen
  for (const [k, r, w] of eintraege) h.rein(k, r, w);
  const groesseVoll = h.groesse;
  const ist = [];
  while (h.groesse) ist.push(nimm(h));
  pruefe('Haufen: 3000 Einträge kommen nach Kosten, Rang, Wert sortiert heraus (wächst ab Kapazität 2)',
    groesseVoll === 3000 && gleich(ist, eintraege.slice().sort(ordnung)), `${ist.length}`);

  // Gemischt rein/raus wie in Dijkstra: Vergleich mit einer einfachen Liste (Minimum suchen).
  const g = new Haufen(4);
  const liste = [];
  const istG = [];
  const sollG = [];
  for (let i = 0; i < 4000; i++) {
    if (liste.length && zufallZahl(zufall) < 0.45) {
      istG.push(nimm(g));
      let m = 0;
      for (let j = 1; j < liste.length; j++) if (ordnung(liste[j], liste[m]) < 0) m = j;
      sollG.push(liste.splice(m, 1)[0]);
    } else {
      const e = [zufallGanz(zufall, 0, 20), zufallGanz(zufall, 0, 3), i];
      g.rein(e[0], e[1], e[2]);
      liste.push(e);
    }
  }
  pruefe('Haufen: gemischt rein/raus = Ergebnis einer einfachen Minimumsuche', istG.length > 1000 && gleich(istG, sollG) && g.groesse === liste.length,
    `${istG.length} raus, ${g.groesse} übrig`);

  const t = new Haufen();
  t.rein(1, 5, 40); t.rein(1, 2, 30); t.rein(1, 2, 20); t.rein(0.5, 9, 10);
  const reihe = [t.raus(), t.raus(), t.raus(), t.raus()].join(',');
  pruefe('Haufen: Gleichstand → kleinerer Rang, dann kleinerer Wert', reihe === '10,20,30,40', reihe);
  t.rein(3, 0, 1);
  t.leeren();
  pruefe('Haufen: leeren() → groesse 0, raus() wirft', t.groesse === 0 && wirft(() => t.raus()));
  pruefe('Haufen: Kommazahl als Rang oder Wert und NaN-Kosten → Fehler',
    wirft(() => t.rein(1, 0, 2.5)) && wirft(() => t.rein(1, 0.5, 2)) && wirft(() => t.rein(NaN, 0, 2)) && t.groesse === 0);
}

bericht('kern');
