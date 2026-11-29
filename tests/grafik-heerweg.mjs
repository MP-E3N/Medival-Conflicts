/**
 * grafik-heerweg.mjs — Tests für src/grafik/heerweg.js (Rechnungen der Heer-Figuren ohne three).
 *
 * ZWECK:  punktAufWeg/wegLaenge (Ränder, Weglänge 0, Klemmung, Versatz im Puffer), stellplatz ab Rang 4,
 *         staerkeStufe genau an den Schwellen, strahlZuSaeule (Treffer, daneben, Klemmung, hinter der Kamera,
 *         senkrechter Strahl stetig), Übergang beim Umlenken (uebergangsArt je Fall, uebergangsFaktor),
 *         verdeckt (Grenze bei VERDECKT_RADIEN, Grat davor, frei von oben, Strahl ohne Boden),
 *         tagesAnteilGlatt (Ränder, gleiches Tempo = linear, Anlaufen/Bremsen, monoton, Tempo an der Grenze).
 * REGEL:  Erwartete Werte von Hand gerechnet (3-4-5-Dreiecke), nicht mit derselben Formel nachgerechnet.
 * DEBUG:  `node tests/grafik-heerweg.mjs`
 */
import {
  STAERKE_SCHWELLEN, STELLPLAETZE, staerkeStufe, stellplatz, wegLaenge, punktAufWeg, strahlZuSaeule,
  UEBERGANG, uebergangsArt, uebergangsFaktor, VERDECKT_RADIEN, verdeckt, tagesAnteilGlatt,
} from '../src/grafik/heerweg.js';
import { erstelleHoehenfeld, SOCKEL } from '../src/grafik/hoehe.js';
import { pruefe, bericht } from './hilfen.mjs';

const EPS = 1e-9;
const nah = (a, b, eps = EPS) => Math.abs(a - b) <= eps;
const punkt = (p, x, z) => nah(p.x, x) && nah(p.z, z);
const text = (p) => `(${p.x}, ${p.z})`;

// ── wegLaenge / punktAufWeg ─────
const weg = [0, 0, 3, 4, 3, 10]; // Teilstücke 5 und 6 km → 11 km
const L = wegLaenge(weg, 0, 3);
pruefe('wegLaenge: 3-4-5 + 6 = 11 km', nah(L, 11), `${L}`);
const p = { x: NaN, z: NaN };
const auf = (puffer, anfang, anzahl, laenge, anteil) => punktAufWeg(puffer, anfang, anzahl, laenge, anteil, p);
pruefe('punktAufWeg Anteil 0 = erster Punkt', punkt(auf(weg, 0, 3, L, 0), 0, 0), text(p));
pruefe('punktAufWeg Anteil 1 = letzter Punkt', punkt(auf(weg, 0, 3, L, 1), 3, 10), text(p));
pruefe('punktAufWeg Anteil 0,5 = 5,5 km → 0,5 km ins zweite Teilstück', punkt(auf(weg, 0, 3, L, 0.5), 3, 4.5), text(p));
pruefe('punktAufWeg genau am Knick (5/11) = Knickpunkt', punkt(auf(weg, 0, 3, L, 5 / 11), 3, 4), text(p));
pruefe('punktAufWeg Klemmung: Anteil −1 = Anfang', punkt(auf(weg, 0, 3, L, -1), 0, 0), text(p));
pruefe('punktAufWeg Klemmung: Anteil 2 = Ende', punkt(auf(weg, 0, 3, L, 2), 3, 10), text(p));
pruefe('punktAufWeg schreibt ins übergebene Ziel (kein neues Objekt)', auf(weg, 0, 3, L, 0.3) === p);
pruefe('Weglänge 0 (zwei gleiche Punkte): der Punkt, kein NaN', punkt(auf([2, 2, 2, 2], 0, 2, wegLaenge([2, 2, 2, 2], 0, 2), 0.7), 2, 2), text(p));
pruefe('ein einziger Punkt (stationiertes Heer): dieser Punkt', punkt(auf([5, 6], 0, 1, 0, 0.5), 5, 6), text(p));
pruefe('Teilstück der Länge 0 mitten im Weg: kein NaN, Mitte richtig', punkt(auf([0, 0, 0, 0, 4, 0], 0, 3, 4, 0.5), 2, 0), text(p));
const versetzt = [9, 9, 0, 0, 3, 4, 9, 9];
pruefe('Versatz im Puffer: wegLaenge und Ende lesen nur die eigenen Punkte', nah(wegLaenge(versetzt, 2, 2), 5) &&
  punkt(auf(versetzt, 2, 2, 5, 1), 3, 4), text(p));
pruefe('Laenge zu groß übergeben: Ende bleibt der letzte Punkt', punkt(auf(weg, 0, 3, 100, 1), 3, 10), text(p));

// ── stellplatz ─────
const s = { x: NaN, z: NaN };
pruefe('stellplatz Rang 0–3 = STELLPLAETZE', STELLPLAETZE.every(([x, z], rang) => punkt(stellplatz(rang, s), x, z)));
const plaetze = Array.from({ length: 10 }, (_, rang) => ({ ...stellplatz(rang, s) }));
let minAbstand = Infinity;
for (let i = 0; i < plaetze.length; i++) for (let j = i + 1; j < plaetze.length; j++) {
  minAbstand = Math.min(minAbstand, Math.sqrt((plaetze[i].x - plaetze[j].x) ** 2 + (plaetze[i].z - plaetze[j].z) ** 2));
}
pruefe('stellplatz ab Rang 4: Reihe nach rechts, jeder Platz neu (Rang 0–9 mindestens 1 Burgbreite auseinander)',
  plaetze[4].x > plaetze[0].x && plaetze[5].x > plaetze[4].x && minAbstand >= 1, `Rang 4 ${text(plaetze[4])}, min ${minAbstand.toFixed(2)}`);
pruefe('stellplatz: kein Platz auf der Burg (|x| > 0,55)', plaetze.every((q) => Math.abs(q.x) > 0.55));
pruefe('stellplatz schreibt ins übergebene Ziel', stellplatz(7, s) === s);

// ── staerkeStufe ─────
const [S1, S2] = STAERKE_SCHWELLEN;
pruefe('Schwellen sind 500 und 1000 Mann', S1 === 500 && S2 === 1000, STAERKE_SCHWELLEN.join(', '));
pruefe('staerkeStufe: 0 / 499 → 0, 500 / 999 → 1, 1000 / 100.000 → 2',
  staerkeStufe(0) === 0 && staerkeStufe(S1 - 1) === 0 && staerkeStufe(S1) === 1 && staerkeStufe(S2 - 1) === 1 &&
  staerkeStufe(S2) === 2 && staerkeStufe(100000) === 2);

// ── strahlZuSaeule ─────
const norm = (x, y, z) => { const l = Math.sqrt(x * x + y * y + z * z); return { x: x / l, y: y / l, z: z / l }; };
const r = { t: NaN, abstand: NaN };
const kamera = { x: 0, y: 10, z: 10 };
const zurMitte = norm(0, -9.5, -10); // auf (0, 0,5, 0) = Mitte einer Säule der Höhe 1 am Ursprung
strahlZuSaeule(kamera, zurMitte, 0, 0, 0, 1, r);
pruefe('strahlZuSaeule Treffer: Abstand 0, t = Strecke zur Säulenmitte', nah(r.abstand, 0, 1e-9) && nah(r.t, Math.sqrt(9.5 ** 2 + 100), 1e-9), `t ${r.t}, abstand ${r.abstand}`);
strahlZuSaeule(kamera, zurMitte, 2, 0, 0, 1, r);
pruefe('strahlZuSaeule daneben: Säule 2 km seitlich → Abstand 2', nah(r.abstand, 2, 1e-9), `${r.abstand}`);
strahlZuSaeule({ x: -10, y: 5, z: 0 }, { x: 1, y: 0, z: 0 }, 0, 0, 0, 1, r);
pruefe('strahlZuSaeule Klemmung: waagrechter Strahl 5 km hoch über einer 1 km hohen Säule → Abstand 4 zur Spitze, t 10',
  nah(r.abstand, 4) && nah(r.t, 10), `t ${r.t}, abstand ${r.abstand}`);
strahlZuSaeule(kamera, { x: -zurMitte.x, y: -zurMitte.y, z: -zurMitte.z }, 0, 0, 0, 1, r);
pruefe('strahlZuSaeule Säule hinter der Kamera: t < 0', r.t < 0, `t ${r.t}`);
strahlZuSaeule({ x: 0.3, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, 0, 0, 0, 1, r);
const senkrecht = { ...r };
pruefe('strahlZuSaeule senkrechter Strahl: Abstand = waagrechter Versatz 0,3, t endlich und vor der Kamera',
  nah(senkrecht.abstand, 0.3, 1e-9) && Number.isFinite(senkrecht.t) && senkrecht.t > 0, `t ${senkrecht.t}, abstand ${senkrecht.abstand}`);
strahlZuSaeule({ x: 0.3, y: 10, z: 0 }, norm(1e-4, -1, 0), 0, 0, 0, 1, r);
pruefe('… fast senkrechter Strahl (1e-4 geneigt): fast gleicher Abstand (±1 m)', nah(r.abstand, senkrecht.abstand, 1e-3), `${r.abstand}`);
// Befund Prüfer Runde 3, behoben Runde 4: Der Sonderfall nahm s = y − o.y (Fuß, t = 10); der Grenzwert der allgemeinen
// Formel ist o.y − y → senkrecht von oben trifft t die Spitze der 1 km hohen Säule (t = 9), stetig zum fast senkrechten.
pruefe('strahlZuSaeule senkrecht von oben: t = 9 (Spitze), nicht 10 (Fuß)', nah(senkrecht.t, 9, 1e-9), `t ${senkrecht.t}`);
pruefe('… und stetig: fast senkrechter Strahl hat fast dasselbe t (±10 m)', nah(r.t, senkrecht.t, 0.01), `${r.t} gegen ${senkrecht.t}`);

// ── Übergang beim Umlenken (Runde 4, Entscheidung 7) ─────
const { KEINER, BEHALTEN, NEU } = UEBERGANG;
pruefe('uebergangsArt: gleicher Tag, neuer Weg (Befehl) → NEU', uebergangsArt(5, 5, false, false) === NEU);
pruefe('uebergangsArt: gleicher Tag, Weg unverändert (Befehl für ein anderes Heer) → laufenden behalten',
  uebergangsArt(5, 5, true, false) === BEHALTEN);
pruefe('uebergangsArt: nächster Tag, Weg stetig (gewöhnlicher Tageswechsel) → KEINER', uebergangsArt(5, 6, false, true) === KEINER);
pruefe('uebergangsArt: nächster Tag, Weg nicht stetig (Befehl im Bild des Tageswechsels) → NEU', uebergangsArt(5, 6, false, false) === NEU);
pruefe('uebergangsArt: mehrere Tage auf einmal (spiel.takt) → KEINER, Figur steht sofort am neuen Ort',
  uebergangsArt(5, 9, false, false) === KEINER);
pruefe('uebergangsArt: Tag unbekannt (Aufrufer ohne Tag, −1) → KEINER wie in Runde 3',
  uebergangsArt(-1, 5, false, false) === KEINER && uebergangsArt(5, -1, false, false) === KEINER &&
  uebergangsArt(5, undefined, false, false) === KEINER);
pruefe('uebergangsFaktor: 1 beim Start, 0 bei Tagesende, linear dazwischen',
  nah(uebergangsFaktor(0.2, 0.2), 1) && nah(uebergangsFaktor(1, 0.2), 0) && nah(uebergangsFaktor(0.6, 0.2), 0.5));
pruefe('uebergangsFaktor: geklemmt (vor dem Start 1, nach Tagesende 0) und Start bei 1 → 0, kein NaN',
  nah(uebergangsFaktor(0.1, 0.2), 1) && nah(uebergangsFaktor(1.5, 0.2), 0) && uebergangsFaktor(1, 1) === 0);

// ── verdeckt: EINE Regel für heerUnter und holdingUnter (Runde 4, Soll 2 der Abnahme) ─────
// MESSAUFBAU: kleine Karte 21 × 9 Zellen à 10 km, ganz Land, flach auf SOCKEL; Spalte 10 (x = 0) ist ein Grat.
const B = 21;
const T = 9;
const hoehenwert = new Float32Array(B * T);
for (let j = 0; j < T; j++) hoehenwert[j * B + 10] = 1;
const feld = erstelleHoehenfeld({
  breite: B, hoehe: T, land: new Uint8Array(B * T).fill(1), region: new Int16Array(B * T), hoehenwert,
  zellBreite: 10, zellTiefe: 10, weltBreite: B * 10, weltTiefe: T * 10,
});
const boden = { x: 0, y: 0, z: 0 };
const R = 1; // Pick-Radius km
// Senkrecht von 10 km über dem flachen Boden (x = 50): Boden bei t = 10 → verdeckt erst, wenn das Ziel > 10 + 3 R liegt.
const oben = { x: 50, y: SOCKEL + 10, z: 0 };
const runter = { x: 0, y: -1, z: 0 };
pruefe(`verdeckt: Ziel ${VERDECKT_RADIEN - 0.1} Radien hinter dem Boden → nicht verdeckt (eigener Fuß)`,
  !verdeckt(feld, oben, runter, 10 + (VERDECKT_RADIEN - 0.1) * R, R, boden));
pruefe(`verdeckt: Ziel ${VERDECKT_RADIEN + 0.1} Radien hinter dem Boden → verdeckt`,
  verdeckt(feld, oben, runter, 10 + (VERDECKT_RADIEN + 0.1) * R, R, boden));
// Flacher Blick über den 35 km hohen Grat auf eine Figur bei x = 50 → der Grat steht davor.
const vorGrat = { x: -80, y: 20, z: 0 };
const zurFigur = norm(130, SOCKEL + 1 - 20, 0);
const tFigur = Math.sqrt(130 ** 2 + (SOCKEL + 1 - 20) ** 2);
pruefe('verdeckt: Grat (35 km) zwischen Kamera und Figur → verdeckt', verdeckt(feld, vorGrat, zurFigur, tFigur, R, boden),
  `Boden bei x ${boden.x.toFixed(1)}`);
pruefe('verdeckt: dieselbe Figur von oben gesehen → frei',
  !verdeckt(feld, { x: 50, y: 60, z: 30 }, norm(0, SOCKEL + 1 - 60, -30), Math.sqrt((SOCKEL + 1 - 60) ** 2 + 30 ** 2), R, boden));
pruefe('verdeckt: Strahl nach oben trifft keinen Boden → nicht verdeckt', !verdeckt(feld, oben, { x: 0, y: 1, z: 0 }, 5, R, boden));

// ── tagesAnteilGlatt ─────
const tg = tagesAnteilGlatt;
pruefe('glatt: Ränder 0 und 1', tg(0, 5, 20, 40) === 0 && Math.abs(tg(1, 5, 20, 40) - 1) < 1e-12);
pruefe('glatt: gleiche Tage = linear', Math.abs(tg(0.3, 25, 25, 25) - 0.3) < 1e-12);
pruefe('glatt: Abmarsch läuft an (Tempo am Anfang 0)', tg(0.01, 0, 25, 25) < 0.001);
pruefe('glatt: Ankunft bremst (Tempo am Ende 0)', 1 - tg(0.99, 25, 25, 0) < 0.001);
let mono = true;
for (const [g, h, m] of [[0, 25, 0], [25, 1, 25], [1, 25, 1], [8.3, 25, 25], [-1, 10, -1]]) {
  for (let k = 1; k <= 100; k++) if (tg(k / 100, g, h, m) < tg((k - 1) / 100, g, h, m) - 1e-12) mono = false;
}
pruefe('glatt: monoton auch bei Faktor 25 zwischen den Tagen', mono);
// Tempo (km je Tag) am Tagesende heute = am Tagesanfang morgen: harmonisches Mittel 2·25·10/35 = 14,29
const e = 1e-6;
const ende = (1 - tg(1 - e, 25, 25, 10)) * 25 / e;
const anfang = tg(e, 25, 10, 4) * 10 / e;
pruefe('glatt: Tempo an der Tagesgrenze stetig (14,29 km/Tag)', Math.abs(ende - 14.2857) < 0.01 && Math.abs(anfang - 14.2857) < 0.01, `${ende.toFixed(3)} / ${anfang.toFixed(3)}`);
pruefe('glatt: Länge 0 → Anteil unverändert', tg(0.4, 5, 0, 5) === 0.4);

bericht('grafik-heerweg');
