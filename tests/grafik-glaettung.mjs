/**
 * grafik-glaettung.mjs — Tests für src/grafik/glaettung.js und kurve.js (Zellpfad → glatte Kurve, ohne three).
 *
 * ZWECK:  Auf echten Marschpfaden (je Reich Hauptstadt → jede eigene Region) prüfen: jede Stützstelle liegt auf einer
 *         erlaubten Zelle (eigenes Land / Meer, Küsten- und Meerengen-Stücke ausgenommen, gerade Sim-Schritte zählen
 *         als erlaubt), Abstand zum Zellpfad ≤ 17 km, 95 % der Routen ≤ 3 ms und jede ≤ 6 ms, Anfang/Ende/Halte genau auf der Zellmitte,
 *         s monoton, Erbe beim Anhängen lässt die Kurve an der Figur unverändert, rote Stücke nach der Zielzelle.
 *         Runde 6: Kriegsrouten (Pfad über eigenes UND feindliches Land, Maske 1/2) sind so glatt wie im eigenen Land;
 *         eine Maske ohne das Land des Pfads ergibt die Treppe (Partnerprobe).
 * REGEL:  Protokoll Runde 5, Entscheidungen 1 + 2, Messgrößen „fertig“ des Bauauftrags; Runde 6, Entscheidung 10
 *         (Maske je Region: 0 gesperrt, 1 eigen, 2 Feind). Die Maske baut hier der Test (wie begehbareRegionen).
 * DEBUG:  `node tests/grafik-glaettung.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { sucheWeg } from '../src/sim/wege.js';
import { MARSCH } from '../data/heere.js';
import { GELAENDE_ARTEN } from '../data/gelaende.js';
import { abstandZuStrecke } from '../src/kern/mathe.js';
import { glaetteZellpfad } from '../src/grafik/glaettung.js';
import { punktBeiS, laengeBeiS, punktBeiLaenge, sBeiLaenge, langsamBeiS, erbeVersatz } from '../src/grafik/kurve.js';
import { pruefe, bericht } from './hilfen.mjs';

const karte = erstelleKarte();
const z = neuerZustand(karte, 0);
const B = karte.breite;
/** Grenzen aus dem Bauauftrag Runde 5. */
const MAX_ABSTAND_KM = 17;
const MAX_MS = 3;
/**
 * Glättet einen Pfad und misst die Zeit. Liegt sie über MAX_MS, wird bis zu zweimal nachgemessen und die kürzeste
 * Zeit zählt. WARUM: Eine einzelne Messung über 121 Routen fing unter Last (parallele Tests, Speicherbereinigung)
 * Ausreißer bis 7 ms (Runde 6), obwohl die Glättung selbst ≤ 2,8 ms braucht. Ein echt langsamer Pfad bleibt langsam.
 */
function geglaettetMitZeit(m, p) {
  let beste = Infinity; let k = null;
  for (let versuch = 0; versuch < 3 && beste > MAX_MS; versuch++) {
    const t0 = performance.now();
    k = glaetteZellpfad(karte, m, p);
    beste = Math.min(beste, performance.now() - t0);
  }
  return { k, ms: beste };
}
/**
 * Zeitgrenze über alle Routen: 95 % der Routen ≤ MAX_MS, jede einzelne ≤ AUSREISSER × MAX_MS.
 * WARUM p95 statt Maximum (Abnahme Runde 7, Lead): Das Maximum über 121 Routen ist eine Messung des Rechners, nicht der
 * Glättung — seriell 2,8 ms gegen 3 ms, unter Fremdlast rot, obwohl die Glättung gleich blieb. Ein langsamer
 * Algorithmus macht viele Routen langsam (p95 rot); eine einzelne entartete Route bleibt über der harten Grenze rot.
 * @param {number[]} zeiten ms je Route @returns {{ ok: boolean, text: string }}
 */
const AUSREISSER = 2;
function zeitGrenze(zeiten) {
  const s = [...zeiten].sort((a, b) => a - b);
  const p95 = s[Math.min(s.length - 1, Math.floor(0.95 * s.length))];
  const max = s[s.length - 1];
  return { ok: s.length > 0 && p95 <= MAX_MS && max <= AUSREISSER * MAX_MS, text: `p95 ${p95.toFixed(2)} ms, max ${max.toFixed(2)} ms` };
}
const EPS = 1e-9;

const nachbarn = (a, b) => Math.abs((a % B) - (b % B)) <= 1 && Math.abs(Math.floor(a / B) - Math.floor(b / B)) <= 1;
const zelleBei = (x, zz) => karte.weltZuZelle(x, zz);
/** Maske eines Reichs wie die Sim ohne Krieg: 1 = eigenes Land. Mit feind: dessen Land = 2. */
const maske = (r, feind = -1, besitz = z.besitz) =>
  Uint8Array.from(besitz, (b) => (b === r ? 1 : b === feind ? 2 : 0));

/** Routen wie in der Frühwarnung. */
const routen = [];
for (let r = 0; r < z.reiche.length; r++) {
  const hz = karte.regionen[z.reiche[r].hauptstadt].zelle;
  for (const reg of karte.regionen) {
    if (z.besitz[reg.id] !== r || reg.zelle === hz) continue;
    const p = sucheWeg(z, karte, r, hz, reg.zelle);
    if (p && p.length > 2) routen.push({ r, p });
  }
}
pruefe('genug Routen zum Messen', routen.length >= 50, `${routen.length}`);

/** Erlaubt für eine Stützstelle mit Fortschritt s: Zelle des Pfads in der Nähe, gleiche Art, Land der Maske. */
function stuetzstelleErlaubt(m, p, x, zz, s) {
  const c = zelleBei(x, zz);
  const i = Math.min(p.length - 2, Math.floor(s));
  const a = p[i]; const b = p[i + 1];
  if (!nachbarn(a, b)) return true;                       // Meerenge: Überfahrt
  if (c === a || c === b) return true;                    // in einer Zelle des Sim-Schritts
  const wa = karte.zelleZuWelt(a); const wb = karte.zelleZuWelt(b);
  // WARUM: Ein gerade gezeichneter Diagonalschritt geht genau durch die Zellecke — wie die Sim selbst.
  if (abstandZuStrecke(x, zz, wa.x, wa.z, wb.x, wb.z) < 1e-6) return true;
  const land = karte.land[c] === 1;
  if (land !== (karte.land[a] === 1) && land !== (karte.land[b] === 1)) return false;
  return !land || m[karte.region[c]] > 0;
}

let falsch = 0; let stuetz = 0; let maxAbstand = 0; const zeiten = []; let monoton = true; let endenGenau = true;
const p0 = { x: 0, z: 0 };
for (const { r, p } of routen) {
  const m = maske(r);
  const { k, ms } = geglaettetMitZeit(m, p);
  zeiten.push(ms);
  const welt = p.map((c) => karte.zelleZuWelt(c));
  for (let j = 0; j < k.n; j++) {
    stuetz++;
    if (!stuetzstelleErlaubt(m, p, k.x[j], k.z[j], k.s[j])) falsch++;
    let d = Infinity;
    for (let i = 0; i + 1 < welt.length; i++) {
      d = Math.min(d, abstandZuStrecke(k.x[j], k.z[j], welt[i].x, welt[i].z, welt[i + 1].x, welt[i + 1].z));
    }
    maxAbstand = Math.max(maxAbstand, d);
    if (j > 0 && !(k.s[j] >= k.s[j - 1] && k.l[j] >= k.l[j - 1])) monoton = false;
  }
  const e = welt[welt.length - 1];
  punktBeiS(k, p.length - 1, p0);
  if (Math.hypot(p0.x - e.x, p0.z - e.z) > EPS || Math.hypot(k.x[0] - welt[0].x, k.z[0] - welt[0].z) > EPS) endenGenau = false;
}
pruefe('100 % der Stützstellen auf erlaubten Zellen', falsch === 0, `${falsch} von ${stuetz}`);
pruefe(`Abstand Kurve–Zellpfad ≤ ${MAX_ABSTAND_KM} km`, maxAbstand <= MAX_ABSTAND_KM, `${maxAbstand.toFixed(1)} km`);
const zeit = zeitGrenze(zeiten);
pruefe(`95 % der Routen ≤ ${MAX_MS} ms, jede ≤ ${AUSREISSER * MAX_MS} ms`, zeit.ok, zeit.text);
pruefe('s und Länge steigen monoton', monoton);
pruefe('Anfang und Ende genau auf der Zellmitte', endenGenau);

// ── Glättet wirklich: weniger Anker als Zellen ─────
const lang = routen.reduce((a, b) => (b.p.length > a.p.length ? b : a));
const kl = glaetteZellpfad(karte, maske(lang.r), lang.p);
pruefe('lange Route: höchstens jede 3. Zelle ein Anker', kl.anker.length * 3 <= lang.p.length, `${kl.anker.length}/${lang.p.length}`);

// ── Halte sind Anker: die Kurve geht genau durch die Zellmitte ─────
const halt = lang.p.length >> 1;
const kh = glaetteZellpfad(karte, maske(lang.r), lang.p, [halt]);
const hw = karte.zelleZuWelt(lang.p[halt]);
punktBeiS(kh, halt, p0);
pruefe('Halt: Kurve genau auf der Zellmitte', Math.hypot(p0.x - hw.x, p0.z - hw.z) < EPS, `${Math.hypot(p0.x - hw.x, p0.z - hw.z)}`);
pruefe('Halt ist Anker', kh.anker.includes(halt));

// ── Länge und Fortschritt passen zusammen ─────
const sMitte = (lang.p.length - 1) * 0.37;
const lm = laengeBeiS(kl, sMitte);
const p1 = { x: 0, z: 0 };
punktBeiS(kl, sMitte, p0); punktBeiLaenge(kl, lm, p1);
pruefe('punktBeiS = punktBeiLaenge(laengeBeiS)', Math.hypot(p0.x - p1.x, p0.z - p1.z) < 1e-6);
pruefe('sBeiLaenge kehrt laengeBeiS um', Math.abs(sBeiLaenge(kl, lm) - sMitte) < 1e-6);

// ── Erbe beim Anhängen (Sim: pfad = alt.slice(k) + neue Etappe) ─────
let erbeOk = true; let erbeGeprueft = 0; let ohneErbeMax = 0;
for (const { r, p } of routen) {
  if (p.length < 30) continue;
  const teil = p.slice(0, p.length - 8);
  const alt = glaetteZellpfad(karte, maske(r), teil);
  for (const k of [3, 9]) {
    const neu = p.slice(k);
    const v = erbeVersatz(alt, neu);
    if (v !== k) { erbeOk = false; continue; }
    const kn = glaetteZellpfad(karte, maske(r), neu, [teil.length - 1 - k], { alt, k });
    const frei = glaetteZellpfad(karte, maske(r), neu, [teil.length - 1 - k]);
    const bis = alt.anker[alt.anker.length - 2] - k;
    for (let s = 0; s <= bis; s += 0.25) {
      punktBeiS(alt, s + k, p0); punktBeiS(kn, s, p1);
      if (Math.hypot(p0.x - p1.x, p0.z - p1.z) > 1e-6) erbeOk = false;
    }
    punktBeiS(frei, 0.5, p1); punktBeiS(alt, k + 0.5, p0);
    ohneErbeMax = Math.max(ohneErbeMax, Math.hypot(p0.x - p1.x, p0.z - p1.z));
    erbeGeprueft++;
  }
}
pruefe('Erbe: Kurve bis zum vorletzten alten Anker unverändert', erbeOk && erbeGeprueft > 10, `${erbeGeprueft} Fälle`);
pruefe('Partnerprobe: ohne Erbe verschiebt sich die Kurve an der Figur', ohneErbeMax > 0.5, `${ohneErbeMax.toFixed(2)} km`);
pruefe('erbeVersatz: fremder Pfad → −1', erbeVersatz(kl, routen[0].p) === -1 || routen[0].p[0] === lang.p[0]);

// ── Rote Stücke nach der Zielzelle ─────
const langsam = new Set(MARSCH.langsamGelaende.map((s) => GELAENDE_ARTEN.findIndex((g) => g.schluessel === s)));
let rotOk = true; let rote = 0;
for (let i = 0; i + 1 < lang.p.length; i++) {
  const c = lang.p[i + 1];
  const soll = karte.land[c] === 1 && langsam.has(karte.gelaende[c]);
  if (soll) rote++;
  if (langsamBeiS(karte, kl, i + 0.5) !== soll) rotOk = false;
}
pruefe('langsamBeiS = Gelände der Zielzelle', rotOk, `${rote} rote Schritte`);

// ── Ein-Zellen-Pfad ─────
const eins = glaetteZellpfad(karte, maske(0), [lang.p[0]]);
pruefe('Pfad aus einer Zelle: ein Punkt', eins.n === 1);
let laut = false;
try { glaetteZellpfad(karte, z.besitz, 0, lang.p); } catch { laut = true; }
pruefe('alte Form (karte, besitz, reich, pfad) scheitert laut', laut);

// ── Runde 6: Kriegsrouten — eigenes + feindliches Land (Maske 1/2) ─────
// WARUM so gebaut: Die Sim sucht Wege über Feindesland erst nach dem Merge. Hier zählt das Land des Nachbarreichs für
// die Suche als eigenes (Besitz-Kopie), die Glättung bekommt die echte Maske 1 (eigen) / 2 (Feind).
const krieg = [];
for (let r = 0; r < z.reiche.length; r++) {
  const hz = karte.regionen[z.reiche[r].hauptstadt].zelle;
  let feind = -1;
  for (const reg of karte.regionen) {
    if (z.besitz[reg.id] !== r) continue;
    for (const n of reg.nachbarn) if (feind < 0 && z.besitz[n] !== r && z.besitz[n] >= 0) feind = z.besitz[n];
  }
  if (feind < 0) continue;
  const zk = { ...z, besitz: z.besitz.map((b) => (b === feind ? r : b)) };
  for (const reg of karte.regionen) {
    if (z.besitz[reg.id] !== feind) continue;
    const p = sucheWeg(zk, karte, r, hz, reg.zelle);
    if (p && p.length > 2) krieg.push({ r, feind, p });
  }
}
let kriegGerade = 0; let kriegZellen = 0; let kriegFalsch = 0; let kriegAbstand = 0; const kriegZeiten = []; let treppe = 0;
for (const { r, feind, p } of krieg) {
  const m = maske(r, feind);
  const { k, ms } = geglaettetMitZeit(m, p);
  kriegZeiten.push(ms);
  kriegGerade += k.gerade; kriegZellen += p.length;
  const welt = p.map((c) => karte.zelleZuWelt(c));
  for (let j = 0; j < k.n; j++) {
    if (!stuetzstelleErlaubt(m, p, k.x[j], k.z[j], k.s[j])) kriegFalsch++;
    let d = Infinity;
    for (let i = 0; i + 1 < welt.length; i++) d = Math.min(d, abstandZuStrecke(k.x[j], k.z[j], welt[i].x, welt[i].z, welt[i + 1].x, welt[i + 1].z));
    kriegAbstand = Math.max(kriegAbstand, d);
  }
  treppe += glaetteZellpfad(karte, maske(r), p).gerade; // Partnerprobe: ohne Feindesland in der Maske
}
pruefe('genug Kriegsrouten (über die Grenze ins Nachbarreich)', krieg.length >= 50, `${krieg.length}`);
pruefe('Kriegsrouten glatt: höchstens 2 % gerade Ein-Zellen-Stücke', kriegGerade <= 0.02 * kriegZellen,
  `${kriegGerade} von ${kriegZellen} Zellen`);
pruefe('Kriegsrouten: Stützstellen auf begehbarem Land', kriegFalsch === 0, `${kriegFalsch}`);
const kriegZeit = zeitGrenze(kriegZeiten);
pruefe(`Kriegsrouten: Abstand Kurve–Zellpfad ≤ ${MAX_ABSTAND_KM} km, 95 % ≤ ${MAX_MS} ms, jede ≤ ${AUSREISSER * MAX_MS} ms`,
  kriegAbstand <= MAX_ABSTAND_KM && kriegZeit.ok, `${kriegAbstand.toFixed(1)} km, ${kriegZeit.text}`);
pruefe('Partnerprobe: Maske nur „eigen“ → Treppe im Feindesland', treppe > 10 * Math.max(1, kriegGerade), `${treppe} gerade Stücke`);

bericht('grafik-glaettung');
