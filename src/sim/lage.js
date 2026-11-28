/**
 * lage.js — feste Lage jeder Region: Gelände-Mix, Küste, Bergland, Landertrag, Stadt, Start-Hauptstädte.
 *
 * ZWECK:    Alles, was nur aus Karte und festen Daten folgt und sich im Spiel nie ändert, EINMAL je Karte
 *           rechnen. Die Abfragen laufen jedes Bild und dürfen nie über alle 185 000 Zellen gehen.
 * LIEST:    karte.region, karte.gelaende, karte.land, karte.regionen, karte.reiche, data/wirtschaft.js,
 *           data/gelaende.js
 * SCHREIBT: nichts (Zwischenspeicher je Karte, kein Spielstand)
 * LIEFERT:  lageDerKarte(karte) → { regionen: RegionsLage[], starthauptstadt: number[] }
 *           datenFehlerWirtschaft(karte) → string[] (leer = Städte und Hauptstädte passen zur Karte)
 * REGEL:    Protokoll Runde 2, Entscheidung 6. Ob die Felder später in die Karte wandern, entscheidet der Lead.
 * WARUM WeakMap: Die Karte ist nach dem Erzeugen unveränderlich; der Zwischenspeicher hängt am Kartenobjekt und
 *           verschwindet mit ihm. Kleine Testkarten bekommen ihren eigenen Eintrag.
 * DEBUG:    `lageDerKarte(spiel.karte).regionen[0]` · `datenFehlerWirtschaft(spiel.karte)`
 */
import { GELAENDE_ARTEN, G } from '../../data/gelaende.js';
import { BODENWERT, GRUNDERTRAG, STAEDTE, HAUPTSTAEDTE } from '../../data/wirtschaft.js';

/**
 * @typedef {Object} RegionsLage
 * @property {number[]} anteile Zellen je Geländeart (Index = Kennzahl aus data/gelaende.js)
 * @property {boolean} kueste   mindestens eine Landzelle der Region hat eine Meerzelle als gerade Nachbarin
 * @property {number} bergland  Anteil Hügel + Gebirge an der Fläche, 0..1
 * @property {number} land      Landertrag in Gold je Monat (ganze Zahl ≥ GRUNDERTRAG.landMindestens)
 * @property {number} stadt     Stadtertrag in Gold je Monat (0, wenn der Hauptort keine reiche Stadt ist)
 */

/** @type {WeakMap<object, { regionen: RegionsLage[], starthauptstadt: number[] }>} */
const SPEICHER = new WeakMap();

/**
 * Lage aller Regionen und die Start-Hauptstädte, einmal je Karte gerechnet.
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @returns {{ regionen: RegionsLage[], starthauptstadt: number[] }} starthauptstadt[reichId] = Regions-ID oder −1
 */
export function lageDerKarte(karte) {
  let lage = SPEICHER.get(karte);
  if (!lage) {
    lage = { regionen: berechneRegionen(karte), starthauptstadt: berechneStarthauptstaedte(karte) };
    SPEICHER.set(karte, lage);
  }
  return lage;
}

// ── Regionen ─────

/** @returns {RegionsLage[]} */
function berechneRegionen(karte) {
  const { breite, land, region, gelaende, regionen } = karte;
  const anteile = regionen.map(() => new Array(GELAENDE_ARTEN.length).fill(0));
  const kueste = regionen.map(() => false);
  for (let i = 0; i < region.length; i++) {
    const r = region[i];
    if (r < 0) continue;
    anteile[r][gelaende[i]]++;
    if (!kueste[r] && grenztAnsMeer(land, breite, i)) kueste[r] = true;
  }
  return regionen.map((r) => {
    const flaeche = Math.max(1, r.flaeche);
    const bergland = (anteile[r.id][G.HUEGEL] + anteile[r.id][G.GEBIRGE]) / flaeche;
    return { anteile: anteile[r.id], kueste: kueste[r.id], bergland, land: landertrag(anteile[r.id], flaeche), stadt: eintrag(STAEDTE, r.ort) ?? 0 };
  });
}

/**
 * Eintrag einer Datenliste nach Name. WARUM Object.hasOwn: Ein Ort namens „constructor“ fände sonst eine
 * Funktion des Objekts statt „kein Eintrag“.
 * @param {Readonly<Record<string, any>>} liste
 * @param {string} name
 */
function eintrag(liste, name) {
  return Object.hasOwn(liste, name) ? liste[name] : undefined;
}

/**
 * Hat die Landzelle eine Meerzelle als gerade Nachbarin? Der Kartenrand zählt nicht als Meer.
 * WARUM auch kleine Binnengewässer: Gemessen (Runde 2) machen die 52 Wasserflecken ≤ 20 Zellen keine einzige
 * Region zusätzlich zur Küstenregion — 67 von 100 Regionen grenzen ans Meer, mit und ohne sie.
 */
function grenztAnsMeer(land, breite, i) {
  const x = i % breite;
  if (x > 0 && !land[i - 1]) return true;
  if (x < breite - 1 && !land[i + 1]) return true;
  if (i >= breite && !land[i - breite]) return true;
  return i + breite < land.length && !land[i + breite];
}

/**
 * Landertrag = Bodengüte (0..1) × Fläche bis zum Deckel, je `landZellenJePunkt` Zellen 1 Gold.
 * @param {number[]} anteile Zellen je Geländeart
 * @param {number} flaeche Zellen der Region (≥ 1)
 * @returns {number} ganze Zahl
 */
function landertrag(anteile, flaeche) {
  let wert = 0;
  for (let g = 0; g < anteile.length; g++) wert += anteile[g] * BODENWERT[GELAENDE_ARTEN[g].schluessel];
  const guete = wert / flaeche;
  const zellen = Math.min(flaeche, GRUNDERTRAG.landDeckelZellen);
  return Math.max(GRUNDERTRAG.landMindestens, Math.round(guete * zellen / GRUNDERTRAG.landZellenJePunkt));
}

// ── Hauptstädte ─────

/**
 * Start-Hauptstadt je Reich: die Region mit dem Ortsnamen aus HAUPTSTAEDTE, wenn sie dem Reich gehört; sonst die
 * erste Region des Reichs; ohne Land −1.
 * WARUM Ersatzwert statt Fehler: Kleine Testkarten haben nicht alle Orte. Auf der echten Karte meldet
 * `datenFehlerWirtschaft` jeden Ersatzfall — der Prüfer verlangt dort eine leere Liste.
 * @returns {number[]}
 */
function berechneStarthauptstaedte(karte) {
  return karte.reiche.map((reich) => {
    const ort = eintrag(HAUPTSTAEDTE, reich.schluessel);
    const treffer = karte.regionen.find((r) => r.ort === ort && r.reich === reich.id);
    if (treffer) return treffer.id;
    const erste = karte.regionen.find((r) => r.reich === reich.id);
    return erste ? erste.id : -1;
  });
}

/**
 * Prüft Städte- und Hauptstadtliste gegen die Karte (für Tests und zum Debuggen).
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @returns {string[]} je Befund ein Satz; leer = alles passt
 */
export function datenFehlerWirtschaft(karte) {
  const fehler = [];
  const orte = new Map(karte.regionen.map((r) => [r.ort, r]));
  for (const ort of Object.keys(STAEDTE)) if (!orte.has(ort)) fehler.push(`Stadt „${ort}“ ist kein Hauptort der Karte`);
  const schluessel = new Set(karte.reiche.map((r) => r.schluessel));
  for (const s of Object.keys(HAUPTSTAEDTE)) if (!schluessel.has(s)) fehler.push(`Hauptstadt für unbekanntes Reich „${s}“`);
  for (const reich of karte.reiche) {
    const ort = eintrag(HAUPTSTAEDTE, reich.schluessel);
    const r = orte.get(ort);
    if (!ort) fehler.push(`${reich.name} hat keine Hauptstadt in data/wirtschaft.js`);
    else if (!r) fehler.push(`Hauptstadt „${ort}“ von ${reich.name} ist kein Hauptort der Karte`);
    else if (r.reich !== reich.id) fehler.push(`Hauptstadt „${ort}“ gehört nicht ${reich.name}`);
  }
  return fehler;
}
