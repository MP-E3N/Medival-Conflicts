/**
 * heere-feld.mjs — Tests der freien Bewegung (M2b): Feldlager, Ankunft Lager vs. Burg, Teilen und Zusammenlegen im
 *                  Lager, Wegpunkte anhängen (ohne Sprung), Ersetzen, Grenze der Halte, kurzer Lauf mit Invariante.
 *
 * ZWECK:  Prüft mit der ECHTEN Simulation (neuerZustand → befehl → tick) die Regeln aus Protokoll Runde 4,
 *         Entscheidungen 2–4: Ziel auf freiem Feld → Lager, Hauptort-Zelle → Garnison; Zwischenhalte sind kein Halt;
 *         Anhängen behält schritt-Stand und `punkte` (Figur springt nicht); Ankunftstag = Vorschau-Tag.
 *         Grundbausteine, Reihenfolge der Gründe und Schlüssel der Abfragen stehen in heere-bausteine.mjs.
 * REGEL:  Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert. Zellen werden über
 *         Eigenschaften gesucht (Feldzelle mit Abstand zum Hauptort), Regionen über ihren Namen.
 * DEBUG:  `node tests/heere-feld.mjs` gibt die Zähler des Laufs aus.
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand, SPIELSTAND_VERSION } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { marschVorschau, heerInfo, heereInRegion, heereAnsicht, heerPosition } from '../src/sim/abfragen-heere.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { MARSCH, SCHAR_MANN } from '../data/heere.js';
import { pruefe, bericht } from './hilfen.mjs';
import { klon } from './wirtschaftslauf.mjs';
import { feldLauf } from './feldlauf.mjs';

const MAX_TICKS = 400;
const LAUF_TAGE = 360;
const RUNDLAUF_TAG = 180;
const MIN_NAHT_TAGE = 100;
/** Mindestzahl Vergleiche für Fortschritts-Naht und pfad-Verweis (Runde 5; gemessen 360 Tage, siehe Lernbuch Prüfer). */
const MIN_S_NAEHTE = 1000;
const VORLAUF_TAGE = 3;

const tStart = performance.now();
const karte = erstelleKarte();
const region = (n) => karte.regionen.find((r) => r.ort === n || r.name === n);
const PARIS = region('Paris');
const FR = PARIS.reich;
const summe = (z) => pruefsumme(JSON.stringify(z));
const heer = (z, i) => z.heere.find((h) => h.id === i);
const mar = (h, zelle, extra = {}) => ({ art: 'MARSCHIEREN', reich: FR, heer: h, zelle, ...extra });
const strg = (h, zelle) => mar(h, zelle, { anhaengen: true });
const gleich = (a, b) => a.x === b.x && a.z === b.z;
const text = (p) => `(${p.x.toFixed(3)}, ${p.z.toFixed(3)})`;

/** Nächste Landzelle der Region mit mindestens `ab` Zellen Abstand zum Hauptort (freies Feld). @returns {number} */
function feld(r, ab) {
  const hx = r.zelle % karte.breite;
  const hy = Math.floor(r.zelle / karte.breite);
  let beste = -1;
  let bd = Infinity;
  for (let c = 0; c < karte.region.length; c++) {
    if (karte.region[c] !== r.id || c === r.zelle || !karte.land[c]) continue;
    const d = Math.hypot((c % karte.breite) - hx, Math.floor(c / karte.breite) - hy);
    if (d >= ab && d < bd) { beste = c; bd = d; }
  }
  return beste;
}

/** Tickt, bis `fertig(z)` gilt (höchstens MAX_TICKS) — ein Marsch, der nie ankommt, wird rot statt zu hängen. */
function tickeBis(z, fertig) {
  for (let t = 0; t < MAX_TICKS && !fertig(z); t++) tick(z, karte);
  return fertig(z);
}

/** Verbotener Fall: Code (und Text) in befehlPruefen, marschVorschau und befehl gleich, Spielstand unverändert. */
function gesperrt(name, z, b, code, wort = '') {
  const vorher = summe(z);
  const p = befehlPruefen(z, karte, b);
  const v = marschVorschau(z, karte, b);
  const r = befehl(z, karte, b);
  pruefe(`verboten ${code}: ${name}`, !r.ok && r.grund.code === code && p?.code === code && v.grund?.code === code &&
    v.pfad === null && r.grund.text.includes(wort) && summe(z) === vorher, r.ok ? 'ausgeführt!' : `${r.grund.code} „${r.grund.text}“`);
}

// ── Ankunft: Lager vs. Burg, Teilen und Zusammenlegen im Lager ─────
function szenarioLager() {
  const z = neuerZustand(karte, FR);
  const h = z.heere.find((x) => x.region === PARIS.id);
  const S = h.staerke;
  const f1 = feld(PARIS, 4);
  const f2 = feld(PARIS, 8);
  const v = marschVorschau(z, karte, mar(h.id, f1));
  pruefe('Vorbereitung: Paris hat ein Heer ab 400 Mann, zwei Feldzellen in der Île-de-France', S >= 4 * SCHAR_MANN && f1 >= 0 && f2 >= 0 && f1 !== f2);
  pruefe('Marsch aufs Feld erlaubt', befehl(z, karte, mar(h.id, f1)).ok && heerInfo(z, karte, h.id).zielHolding === -1);
  const da = tickeBis(z, (k) => !heer(k, h.id).marsch);
  pruefe('Ankunft auf freiem Feld: Feldlager (lager = Zielzelle, region −1) am Vorschau-Tag', da && h.lager === f1 &&
    h.region === -1 && z.tag === v.ankunftTag, `lager ${h.lager}, region ${h.region}, Tag ${z.tag} / Vorschau ${v.ankunftTag}`);
  const info = heerInfo(z, karte, h.id);
  pruefe('heerInfo im Lager: lage „lager“, kein Ziel, keine Halte, 0 Tage, leerer Pfad', info.lage === 'lager' && info.lager === f1 &&
    info.region === -1 && info.zielZelle === -1 && info.zielHolding === -1 && info.wegpunkte.length === 0 && info.tage === 0 &&
    info.ankunftTag === null && info.pfad.length === 0, JSON.stringify({ ...info, pfad: info.pfad.length }));
  const e = heereAnsicht(z, karte).find((x) => x.id === h.id);
  const w = karte.zelleZuWelt(f1);
  pruefe('heereAnsicht im Lager: region −1, lager, weg = ein Punkt auf der Zellmitte', e.region === -1 && e.lager === f1 &&
    e.zielZelle === -1 && e.weg.length === 2 && e.weg[0] === w.x && e.weg[1] === w.z, JSON.stringify(e));
  pruefe('heereInRegion zeigt das Lager nicht (nur Garnisonen)', !heereInRegion(z, PARIS.id).includes(h.id));
  gesperrt('Lager auf derselben Zelle', z, mar(h.id, f1), 'SCHON_DA');
  gesperrt('Strg auf dieselbe Zelle (stehendes Heer)', z, strg(h.id, f1), 'SCHON_DA');
  // Teilen im Lager: der Rest bleibt im Lager, der Teil zieht los (neue ID)
  const n = z.naechsteHeerId;
  pruefe('Teilen im Lager erlaubt', befehl(z, karte, mar(h.id, f2, { anzahl: SCHAR_MANN })).ok);
  pruefe('… der Rest bleibt im Lager (gleiche ID, Stärke − 100), der Teil marschiert mit neuer ID', h.lager === f1 &&
    h.staerke === S - SCHAR_MANN && heer(z, n)?.marsch?.pfad.at(-1) === f2 && heer(z, n).staerke === SCHAR_MANN);
  tickeBis(z, (k) => !heer(k, n).marsch);
  gesperrt('im Lager teilen und gleich wieder zum selben Ort', z, mar(n, f2, { anzahl: SCHAR_MANN }), 'SCHON_DA');
  pruefe('Rückweg ins erste Lager erlaubt', befehl(z, karte, mar(n, f1)).ok);
  const weg = tickeBis(z, (k) => !heer(k, n));
  pruefe('Ankunft bei eigenem Lager: zusammengelegt, das stehende behält ID und Stärke S', weg && h.lager === f1 &&
    h.staerke === S && z.heere.filter((x) => x.reich === FR && x.lager === f1).length === 1, `Stärke ${h.staerke} / ${S}`);
  // Ganzes Heer aus dem Lager zur Burg (Troyes) → Garnison
  const troyes = region('Champagne');
  pruefe('anzahl = ganze Stärke im Lager: kein Teilen, gleiche ID', befehl(z, karte, mar(h.id, troyes.zelle, { anzahl: S })).ok &&
    z.naechsteHeerId === n + 1 && h.marsch !== null);
  pruefe('unterwegs: zielHolding = Champagne', heerInfo(z, karte, h.id).zielHolding === troyes.id);
  gesperrt('im Marsch teilen', z, mar(h.id, f1, { anzahl: SCHAR_MANN }), 'ANZAHL', 'Im Marsch');
  pruefe('im Marsch anzahl = ganze Stärke erlaubt (kein Teilen)', befehlPruefen(z, karte, mar(h.id, f1, { anzahl: S })) === null);
  tickeBis(z, (k) => !heer(k, h.id).marsch);
  const i2 = heerInfo(z, karte, h.id);
  pruefe('Ankunft auf der Hauptort-Zelle: stationiert (region = Champagne, lager −1)', h.region === troyes.id && h.lager === -1 &&
    i2.lage === 'stationiert' && heereInRegion(z, troyes.id).includes(h.id), `region ${h.region}, lager ${h.lager}`);
}

// ── Anhängen: kein Sprung, Naht, Zwischenhalt ist kein Halt, Ankunftstag ─────
function szenarioAnhaengen() {
  const z = neuerZustand(karte, FR);
  const h = z.heere.find((x) => x.region === PARIS.id);
  const fern = feld(region('Languedoc'), 3);
  const ziel2 = feld(region('Burgund'), 3);
  befehl(z, karte, mar(h.id, fern));
  for (let t = 0; t < VORLAUF_TAGE; t++) tick(z, karte);
  const alt = klon(h.marsch);
  pruefe('Vorbereitung: unterwegs mit angebrochenem Schritt (schritt > 0, punkte > 0)', alt.schritt > 0 && alt.punkte > 0,
    `schritt ${alt.schritt}, punkte ${alt.punkte}`);
  const p0 = heerPosition(z, karte, h.id, 0, { x: 0, z: 0, richtung: 0 });
  const pH = heerPosition(z, karte, h.id, 0.5, { x: 0, z: 0, richtung: 0 });
  const v = marschVorschau(z, karte, strg(h.id, ziel2));
  pruefe('Strg im Marsch: Vorschau-Pfad ist nur die neue Etappe (altes Ziel → neues)', v.grund === null && v.pfad[0] === fern &&
    v.pfad.at(-1) === ziel2, v.pfad ? `${v.pfad.length} Zellen` : JSON.stringify(v.grund));
  pruefe('Anhängen erlaubt', befehl(z, karte, strg(h.id, ziel2)).ok);
  const m = h.marsch;
  const rest = alt.pfad.slice(alt.schritt);
  pruefe('Anhängen kürzt ab schritt: schritt 0, punkte gleich, alter Rest unverändert vorn, altes Ziel = Wegpunkt',
    m.schritt === 0 && m.punkte === alt.punkte && rest.every((c, i) => m.pfad[i] === c) && m.wegpunkte.join() === String(rest.length - 1),
    `punkte ${alt.punkte} → ${m.punkte}, wegpunkte ${m.wegpunkte}`);
  pruefe('kein Sprung: heerPosition(…, 0) und (…, 0,5) vor = nach dem Anhängen (bitgenau)',
    gleich(heerPosition(z, karte, h.id, 0), p0) && gleich(heerPosition(z, karte, h.id, 0.5), pH), `${text(p0)} → ${text(heerPosition(z, karte, h.id, 0))}`);
  const info = heerInfo(z, karte, h.id);
  pruefe('heerInfo nach dem Anhängen: Wegpunkt = altes Ziel, Ziel neu, ankunftTag/tage = Vorschau', info.wegpunkte.join() === String(fern) &&
    info.zielZelle === ziel2 && info.ankunftTag === v.ankunftTag && info.tage === v.tage, `${info.ankunftTag} / ${v.ankunftTag}`);
  const ersetzen = klon(z);
  let vorher = heereAnsicht(z, karte).find((e) => e.id === h.id);
  let sprung = 0;
  let durch = false;
  for (let t = 0; t < MAX_TICKS && h.marsch; t++) {
    tick(z, karte);
    const nach = heereAnsicht(z, karte).find((e) => e.id === h.id);
    if (vorher.weg.at(-2) !== nach.weg[0] || vorher.weg.at(-1) !== nach.weg[1]) sprung++;
    if (h.marsch && h.marsch.schritt > m.wegpunkte[0] && heerInfo(z, karte, h.id).wegpunkte.length === 0) durch = true;
    vorher = nach;
  }
  pruefe('Zwischenhalt ist kein Halt: das Heer zieht weiter, der Wegpunkt verschwindet aus heerInfo', durch);
  pruefe('Naht der Tageswege über den Zwischenhalt: Ende(weg) = Anfang(weg) am nächsten Tag, bitgenau', sprung === 0, `${sprung} Sprünge`);
  pruefe('Ankunft am Vorschau-Tag des Anhängens, im Lager am neuen Ziel', h.lager === ziel2 && z.tag === v.ankunftTag,
    `Tag ${z.tag} / Vorschau ${v.ankunftTag}`);
  szenarioErsetzen(ersetzen, h.id, fern, ziel2);
}

// ── Ersetzen und Strg-Sonderfälle ─────
function szenarioErsetzen(z0, id, fern, ziel2) {
  gesperrt('Strg aufs eigene Endziel bei offenen Halten', z0, strg(id, ziel2), 'SCHON_DA');
  const z = klon(z0);
  const h = heer(z, id);
  const hier = h.marsch.pfad[h.marsch.schritt];
  pruefe('ohne Strg aufs eigene Endziel bei offenen Halten: erlaubt („direkt zum Ziel, Halte weg“)', befehl(z, karte, mar(id, ziel2)).ok &&
    h.marsch.wegpunkte.length === 0 && h.marsch.pfad[0] === hier && h.marsch.pfad.at(-1) === ziel2 && !h.marsch.pfad.includes(fern) &&
    h.marsch.punkte === 0 && heerInfo(z, karte, id).wegpunkte.length === 0, `${h.marsch.pfad.length} Zellen`);
  gesperrt('danach ohne Strg noch einmal aufs Endziel', z, mar(id, ziel2), 'SCHON_DA');
  gesperrt('Strg aufs eigene Endziel', z, strg(id, ziel2), 'SCHON_DA');
  const z2 = klon(z0);
  const f = feld(PARIS, 8);
  pruefe('ohne Strg auf einen anderen Ort bei offenen Halten: Route ersetzt, Halte weg', befehl(z2, karte, mar(id, f)).ok &&
    heer(z2, id).marsch.wegpunkte.length === 0 && heer(z2, id).marsch.pfad.at(-1) === f);
  gesperrt('Strg aufs Meer', z0, strg(id, karte.land.indexOf(0)), 'MEER');
  gesperrt('Strg auf fremdes Land (London)', z0, strg(id, region('London').zelle), 'FREMD', 'Land');
  // Strg bei stehendem Heer = gewöhnlicher Marsch (Garnison und Lager)
  const z3 = neuerZustand(karte, FR);
  const g = z3.heere.find((x) => x.region === PARIS.id);
  const a = klon(z3);
  befehl(a, karte, mar(g.id, f));
  befehl(z3, karte, strg(g.id, f));
  pruefe('Strg bei stehendem Heer (Garnison) = gewöhnlicher Marsch (gleicher Spielstand)', summe(a) === summe(z3) &&
    g.marsch?.wegpunkte.length === 0 && g.marsch.schritt === 0 && g.marsch.punkte === 0);
  tickeBis(z3, (k) => !heer(k, g.id).marsch);
  tickeBis(a, (k) => !heer(k, g.id).marsch);
  befehl(a, karte, mar(g.id, ziel2));
  befehl(z3, karte, strg(g.id, ziel2));
  pruefe('Strg bei stehendem Heer (Lager) = gewöhnlicher Marsch', g.lager === -1 && summe(a) === summe(z3) && g.marsch?.wegpunkte.length === 0);
}

// ── Grenze der Halte: 8 offen erlaubt, 9. verboten, nach einem erreichten Halt wieder frei ─────
function szenarioGrenze() {
  const z = neuerZustand(karte, FR);
  const g = z.heere.find((x) => x.region === PARIS.id);
  const S = g.staerke;
  const A = feld(PARIS, 3);
  const B = feld(PARIS, 8);
  const kreis = [A, PARIS.zelle, B, PARIS.zelle, A, PARIS.zelle, B, A];
  const n = z.naechsteHeerId;
  befehl(z, karte, mar(g.id, kreis[0], { anzahl: SCHAR_MANN }));
  let v = null;
  let ok = 1;
  for (let k = 1; k < kreis.length; k++) {
    v = marschVorschau(z, karte, strg(n, kreis[k]));
    if (befehl(z, karte, strg(n, kreis[k])).ok) ok++;
  }
  const info = heerInfo(z, karte, n);
  pruefe(`${MARSCH.hoechstWegpunkte} offene Halte erlaubt (1 Marsch + ${MARSCH.hoechstWegpunkte - 1} Strg, Burg als Zwischenhalt)`,
    ok === MARSCH.hoechstWegpunkte && info.wegpunkte.length === MARSCH.hoechstWegpunkte - 1 && info.ankunftTag === v.ankunftTag, `${ok} gesetzt`);
  gesperrt(`${MARSCH.hoechstWegpunkte + 1}. Halt`, z, strg(n, B), 'WEGPUNKTE', String(MARSCH.hoechstWegpunkte));
  pruefe('ohne Strg ersetzen geht auch bei vollen Halten', befehlPruefen(z, karte, mar(n, B)) === null);
  tickeBis(z, (k) => heerInfo(k, karte, n).wegpunkte.length < MARSCH.hoechstWegpunkte - 1);
  pruefe('nach dem ersten erreichten Halt ist wieder ein Strg-Halt frei', befehlPruefen(z, karte, strg(n, B)) === null,
    JSON.stringify(befehlPruefen(z, karte, strg(n, B))));
  v = marschVorschau(z, karte, strg(n, B));
  befehl(z, karte, strg(n, B));
  const offen = heerInfo(z, karte, n);
  pruefe('… danach: Zwischenhalte = Rest der Runde + altes Ziel, Ziel = neuer Halt (Indizes nach dem Kürzen verschoben)',
    offen.wegpunkte.join() === kreis.slice(1).join() && offen.zielZelle === B, `${offen.wegpunkte} → ${offen.zielZelle}`);
  tickeBis(z, (k) => heerInfo(k, karte, n).wegpunkte.length < MARSCH.hoechstWegpunkte - 2);
  pruefe('Burg als Zwischenhalt: kein Zusammenlegen mit der Garnison in Paris (Heer zieht weiter)', heer(z, n)?.marsch !== null &&
    heer(z, g.id).staerke === S - SCHAR_MANN, `Paris ${heer(z, g.id).staerke}, Teil ${heer(z, n)?.staerke}`);
  tickeBis(z, (k) => !heer(k, n)?.marsch);
  pruefe('volle Route: Ankunft im Lager am Vorschau-Tag des letzten Strg-Halts', heer(z, n)?.lager === B && z.tag === v.ankunftTag,
    `Tag ${z.tag} / Vorschau ${v.ankunftTag}`);
}

// ── Kurzer Lauf: Invariante je Tick, Vorschau = Befehl = Tick, Naht, Rundlauf v4 mitten im Marsch mit Halten ─────
function lauf() {
  const A = feldLauf(karte, { tage: LAUF_TAGE });
  const B = feldLauf(karte, { tage: LAUF_TAGE, rundlaufTag: RUNDLAUF_TAG, messen: false });
  const m = A.m;
  console.log(`Feldlauf ${LAUF_TAGE} Tage, ${m.reiche} Reiche: ${A.ms.toFixed(0)} ms gemessen, ${B.ms.toFixed(0)} ms ohne · ${m.befehle} Befehle ` +
    `(${m.ok} ok: Burg ${m.burgZiele}, Feld ${m.feldZiele}, Strg ${m.angehaengt}, Teilen im Lager ${m.teilenImLager}), verboten ${JSON.stringify(m.codes)}`);
  console.log(`  Ankünfte Lager ${m.lagerAnkuenfte}, Burg ${m.burgAnkuenfte}, zusammengelegt Lager ${m.zusammenLager} / Burg ${m.zusammenBurg}, ` +
    `mit vollen Halten ${m.volleHalte} · längster Pfad ${m.maxPfad} Zellen`);
  pruefe('Partner: Lager- und Burg-Ankünfte, Zusammenlegen und Teilen im Lager, Strg, WEGPUNKTE, volle Märsche angekommen',
    m.reiche >= 4 && m.lagerAnkuenfte > 0 && m.burgAnkuenfte > 0 && m.zusammenLager > 0 && m.teilenImLager > 0 && m.angehaengt > 0 &&
    m.codes.WEGPUNKTE > 0 && m.volleHalte > 0);
  pruefe('Invariante vor und nach jedem Tick (ein Ort, Lager nur auf eigenem Feld, je Ort ein Heer, Wegpunkte gültig)',
    m.invariante.length === 0, m.invariante.join(' | '));
  pruefe('Vorschau = Befehl: gleicher Grund, ankunftTag = heerInfo nach dem Befehl', m.vorschau.length === 0 && m.vorschauGleich === m.ok, m.vorschau.join(' | '));
  pruefe('Vorschau = Tick: jede Ankunft am ankunftTag des letzten Befehls', m.ankunftGenau > 0 && m.ankunftDaneben.length === 0, m.ankunftDaneben.join(' | '));
  pruefe(`Naht bitgenau (≥ ${MIN_NAHT_TAGE} Tage mit Marsch) und heerPosition(0/1) = weg`, m.nahtTage >= MIN_NAHT_TAGE &&
    m.nahtSprung.length === 0 && m.positionDaneben.length === 0, [...m.nahtSprung, ...m.positionDaneben].join(', '));
  console.log(`  Runde 5: ${m.sNaht} Fortschritts-Nähte, ${m.pfadVerweis} pfad-Verweise, befehl().heer ${m.heerIdTeil} Teile / ${m.heerIdGanz} ganze`);
  pruefe(`Fortschritts-Naht bitgenau: s1(t) = s0(t + 1) und s2(t) = s1(t + 1) (≥ ${MIN_S_NAEHTE} Vergleiche)`,
    m.sNaht >= MIN_S_NAEHTE && m.sSprung.length === 0, `${m.sNaht} · ${m.sSprung.join(' | ')}`);
  pruefe('heereAnsicht: pfad === marsch.pfad, halte = Kopie der wegpunkte, 0 ≤ s0 ≤ s1 ≤ s2 ≤ Ende; stehend null/0',
    m.pfadVerweis >= MIN_S_NAEHTE && m.ansichtFalsch.length === 0, m.ansichtFalsch.join(' | '));
  pruefe('befehl().heer: beim Teilen die neue ID, beim ganzen Heer die eigene (je mindestens einmal)',
    m.heerIdTeil > 0 && m.heerIdGanz > 0 && m.heerIdFalsch.length === 0, m.heerIdFalsch.join(' | '));
  pruefe('kein Sprung beim Anhängen im Lauf', m.anhaengSprung.length === 0, m.anhaengSprung.join(', '));
  pruefe(`JSON-Rundlauf v${SPIELSTAND_VERSION} mitten im Marsch mit offenen Halten: gleiche Prüfsumme`, B.m.imMarschMitHalten > 0 &&
    summe(A.z) === summe(B.z) && B.z.version === SPIELSTAND_VERSION, `${B.m.imMarschMitHalten} Heere mit offenen Halten an Tag ${RUNDLAUF_TAG}`);
}

szenarioLager();
szenarioAnhaengen();
szenarioGrenze();
lauf();
console.log(`heere-feld: ${(performance.now() - tStart).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('heere-feld');
