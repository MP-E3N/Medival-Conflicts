/**
 * heerweg.js — Rechnungen für die Heer-Figuren ohne three: Lage auf der Tagesstrecke, Stellplätze neben der Burg,
 *              Stärke-Stufe, Strahl gegen eine Figur (oder Burg), Übergang beim Umlenken.
 *
 * ZWECK:   heere.js zeichnet, hier wird gerechnet. Alles schreibt in ein übergebenes `ziel` (keine neuen Objekte),
 *          weil es jedes Bild für bis zu 256 Heere läuft.
 * LIEFERT: STAERKE_SCHWELLEN, STELLPLAETZE, BELAGERER_PLAETZE, BELAGERER_RANG, staerkeStufe(staerke),
 *          stellplatz(rang, ziel) (rang ≥ BELAGERER_RANG = Belagerer-Platz), wegLaenge(puffer, anfang, anzahl),
 *          punktAufWeg(puffer, anfang, anzahl, laenge, anteil, ziel), strahlZuSaeule(o, d, x, y, z, hoehe, ziel),
 *          VERDECKT_RADIEN, verdeckt(feld, o, d, t, radius, boden),
 *          UEBERGANG, uebergangsArt(tagAlt, tag, gleicherWeg, stetig), uebergangsFaktor(a, a0),
 *          tagesAnteilGlatt(a, gestern, heute, morgen),
 *          holdingAm(orte, x, z), stellplatzBei(feld, orte, region, rang, s, ziel),
 *          fuesseImRechteck(e, bild, rechteck, lagen, wegAnzahl, ids, anzahl) → Heer-IDs (Rahmenauswahl)
 * REGEL:   Kein three, kein DOM → in Node testbar. Wege sind flache Listen [x0, z0, x1, z1, …] in km
 *          (PROJEKT.md §9 „Grafik“, Runde 3 Entscheidung 4: `weg` aus heereAnsicht, Tagesbeginn → Tagesende).
 * WARUM Lage nach Streckenlänge: Die Sim liefert je Tag die erreichten Zellmitten; gleichmäßig entlang dieser
 *          Kette gleiten heißt, die Figur bleibt genau auf der gezeichneten Route und springt am Tageswechsel nicht
 *          (Ende Tag t = Anfang Tag t+1, sichert die Sim).
 */
import { klemme } from '../kern/mathe.js';
import { landAnteil, strahlTreffer, KUESTEN_SCHWELLE } from './hoehe.js';

/** km: so nah am Holding-Punkt gilt ein Weg-Ende als „in der Holding“. */
export const HOLDING_TOLERANZ = 0.5;

/** Stärke-Schwellen (Mann) für die Bannerhöhe: darunter Stufe 0, ab der ersten Stufe 1, ab der zweiten Stufe 2. */
export const STAERKE_SCHWELLEN = [500, 1000];

/**
 * Stellplätze neben der Burg in Burgbreiten (Burg reicht ±0,55). +z = Süden = zur Kamera hin.
 * WARUM vorn rechts zuerst: Die Kamera blickt immer nach Norden; vorn verdeckt die Burg die Figur nicht, rechts
 * bleibt der Burgwimpel (links am Bergfried) frei.
 */
export const STELLPLAETZE = [[1.25, 0.65], [-1.25, 0.65], [1.4, -0.5], [-1.4, -0.5]];
/**
 * Belagerer-Stellplätze (Runde 6, Entscheidung 1): eigene Liste links außen, weiter weg als jeder Garnisonsplatz.
 * WARUM eigene Liste: Die Garnison wählt ihren Platz nach Land (stellplatzBei) — aus derselben Liste könnten beide
 * auf demselben Platz landen. Ab dem 4. Belagerer eine Reihe nach links.
 */
export const BELAGERER_PLAETZE = [[-2.4, 0.65], [-2.55, -0.5], [2.55, -0.5]];
/** Rang ab diesem Wert = Belagerer-Platz (rang − BELAGERER_RANG). Passt in Int16 (heere.js `platz`). */
export const BELAGERER_RANG = 1000;
/** Ab dem 5. Heer derselben Holding: weitere Plätze in einer Reihe nach rechts, so weit auseinander (Burgbreiten). */
const REIHE_ABSTAND = 1.1;

/** @param {number} staerke Mann @returns {0|1|2} */
export function staerkeStufe(staerke) {
  if (staerke < STAERKE_SCHWELLEN[0]) return 0;
  return staerke < STAERKE_SCHWELLEN[1] ? 1 : 2;
}

/**
 * Stellplatz Nummer `rang` (0 = erster) neben der Burg, in Burgbreiten.
 * @param {number} rang @param {{ x: number, z: number }} ziel @returns {{ x: number, z: number }} ziel
 */
export function stellplatz(rang, ziel) {
  const belagerer = rang >= BELAGERER_RANG;
  const liste = belagerer ? BELAGERER_PLAETZE : STELLPLAETZE;
  const r = belagerer ? rang - BELAGERER_RANG : rang;
  if (r < liste.length) {
    ziel.x = liste[r][0];
    ziel.z = liste[r][1];
  } else {
    ziel.x = liste[0][0] + (r - liste.length + 1) * (belagerer ? -REIHE_ABSTAND : REIHE_ABSTAND);
    ziel.z = liste[0][1];
  }
  return ziel;
}

/**
 * Länge eines Wegs in km.
 * @param {ArrayLike<number>} puffer flache Liste x, z, … @param {number} anfang Index des ersten x
 * @param {number} anzahl Punkte @returns {number}
 */
export function wegLaenge(puffer, anfang, anzahl) {
  let laenge = 0;
  for (let i = 1; i < anzahl; i++) {
    const a = anfang + 2 * (i - 1);
    const dx = puffer[a + 2] - puffer[a];
    const dz = puffer[a + 3] - puffer[a + 1];
    laenge += Math.sqrt(dx * dx + dz * dz);
  }
  return laenge;
}

/**
 * Punkt bei `anteil` (0 = Tagesbeginn, 1 = Tagesende) der Weglänge. Ein Punkt oder Länge 0 → dieser Punkt.
 * @param {ArrayLike<number>} puffer @param {number} anfang @param {number} anzahl Punkte (≥ 1)
 * @param {number} laenge aus wegLaenge @param {number} anteil 0..1 (wird geklemmt)
 * @param {{ x: number, z: number }} ziel @returns {{ x: number, z: number }} ziel
 */
export function punktAufWeg(puffer, anfang, anzahl, laenge, anteil, ziel) {
  ziel.x = puffer[anfang];
  ziel.z = puffer[anfang + 1];
  if (anzahl < 2 || !(laenge > 0)) return ziel;
  let rest = klemme(anteil, 0, 1) * laenge;
  for (let i = 1; i < anzahl; i++) {
    const a = anfang + 2 * (i - 1);
    const dx = puffer[a + 2] - puffer[a];
    const dz = puffer[a + 3] - puffer[a + 1];
    const l = Math.sqrt(dx * dx + dz * dz);
    if (rest <= l || i === anzahl - 1) {
      const t = l > 0 ? Math.min(1, rest / l) : 1;
      ziel.x = puffer[a] + dx * t;
      ziel.z = puffer[a + 1] + dz * t;
      return ziel;
    }
    rest -= l;
  }
  return ziel;
}

/**
 * Kleinster Abstand zwischen einem Strahl und einer senkrechten Säule (Figur: Fuß bei y, Höhe `hoehe`).
 * Verfahren: nächste Punkte zweier Geraden, Säulenstück auf [0, hoehe] geklemmt, dann der Strahlpunkt dazu.
 * @param {{ x: number, y: number, z: number }} o Strahlursprung
 * @param {{ x: number, y: number, z: number }} d Richtung (normiert)
 * @param {number} x @param {number} y @param {number} z Fuß der Säule
 * @param {number} hoehe km
 * @param {{ t: number, abstand: number }} ziel t = Strecke entlang des Strahls, abstand = km zur Säule
 * @returns {{ t: number, abstand: number }} ziel (t < 0: Säule liegt hinter der Kamera)
 */
export function strahlZuSaeule(o, d, x, y, z, hoehe, ziel) {
  const wx = o.x - x;
  const wy = o.y - y;
  const wz = o.z - z;
  const dw = d.x * wx + d.y * wy + d.z * wz;
  const nenner = 1 - d.y * d.y; // 0, wenn der Strahl senkrecht fällt
  // WARUM o.y − y im Sonderfall: Das ist der Grenzwert der allgemeinen Formel (Säulenpunkt auf Höhe des Ursprungs) →
  // t bleibt stetig, wenn der Strahl senkrecht wird (Befund Prüfer Runde 3: mit y − o.y sprang t vom Fuß zur Spitze).
  let s = nenner > 1e-9 ? (wy - d.y * dw) / nenner : o.y - y;
  s = klemme(s, 0, hoehe);
  // Strahlpunkt, der dem Säulenpunkt (x, y + s, z) am nächsten liegt
  const t = d.x * (x - o.x) + d.y * (y + s - o.y) + d.z * (z - o.z);
  const px = o.x + d.x * t - x;
  const py = o.y + d.y * t - (y + s);
  const pz = o.z + d.z * t - z;
  ziel.t = t;
  ziel.abstand = Math.sqrt(px * px + py * py + pz * pz);
  return ziel;
}

/**
 * Ein Ziel gilt als verdeckt, wenn das Relief um mehr als so viele Pick-Radien vor ihm auf dem Strahl liegt.
 * WARUM nicht 0: Die Figur oder Burg steht selbst auf dem Relief; der Strahl trifft den Boden knapp vor ihrem
 * Fuß, ohne dass etwas davor steht. Erst ein Berg deutlich davor verdeckt (Runde 3, Picking).
 */
export const VERDECKT_RADIEN = 3;

/**
 * Steht ein Berg zwischen Kamera und getroffenem Ziel? — die EINE Regel für heerUnter und holdingUnter.
 * @param {import('./hoehe.js').Hoehenfeld} feld
 * @param {{ x: number, y: number, z: number }} o Strahlursprung @param {{ x: number, y: number, z: number }} d Richtung (normiert)
 * @param {number} t Strecke entlang des Strahls bis zum Ziel (km) @param {number} radius Pick-Radius des Ziels (km)
 * @param {{ x: number, y: number, z: number }} boden Vorlage für den Bodentreffer (kein neues Objekt je Aufruf)
 * @returns {boolean} true = verdeckt
 */
export function verdeckt(feld, o, d, t, radius, boden) {
  if (!strahlTreffer(feld, o, d, boden)) return false;
  const tBoden = (boden.x - o.x) * d.x + (boden.y - o.y) * d.y + (boden.z - o.z) * d.z;
  return tBoden < t - VERDECKT_RADIEN * radius;
}

/** Was setze() mit dem Übergang eines Heers tut (uebergangsArt). */
export const UEBERGANG = Object.freeze({ KEINER: 0, BEHALTEN: 1, NEU: 2 });

/**
 * Übergang beim Umlenken: Bekommt ein Heer mitten am Tag einen neuen Tagesweg (Befehl), gleitet die Figur von der
 * zuletzt gezeichneten Lage bis Tagesende auf den neuen Weg, statt zu springen.
 * WARUM der Spieltag entscheidet: Am Tageswechsel ist der Weg stetig (Ende Tag t = Anfang Tag t+1, sichert die Sim)
 * → kein Übergang. Nach mehreren Tagen auf einmal (spiel.takt(n), Ruckler) soll die Figur sofort am neuen Ort stehen.
 * @param {number} tagAlt Spieltag der vorigen Liste (−1 = unbekannt) @param {number} tag Spieltag der neuen Liste
 * @param {boolean} gleicherWeg Tagesweg unverändert (Anzahl, Anfang, Ende, Länge gleich)
 * @param {boolean} stetig neuer Anfang = altes Ende (bitgenau)
 * @returns {number} UEBERGANG.KEINER | BEHALTEN (laufenden Übergang weiterführen) | NEU
 */
export function uebergangsArt(tagAlt, tag, gleicherWeg, stetig) {
  if (!(tag >= 0) || !(tagAlt >= 0)) return UEBERGANG.KEINER;
  if (tag === tagAlt) return gleicherWeg ? UEBERGANG.BEHALTEN : UEBERGANG.NEU;
  if (tag === tagAlt + 1) return stetig ? UEBERGANG.KEINER : UEBERGANG.NEU; // Befehl im Bild des Tageswechsels
  return UEBERGANG.KEINER;
}

/**
 * Anteil des Übergangs-Versatzes, der beim Tagesanteil a noch wirkt: 1 beim Start a0, linear 0 bei Tagesende.
 * @param {number} a Tagesanteil jetzt @param {number} a0 Tagesanteil beim Start des Übergangs @returns {number} 0..1
 */
export function uebergangsFaktor(a, a0) {
  if (!(a0 < 1)) return 0;
  return klemme((1 - a) / (1 - a0), 0, 1);
}

/**
 * Glattes Tempo über Tagesgrenzen: Anteil der heutigen Strecke beim Tagesanteil a (0 → 0, 1 → 1), als kubische
 * Hermite-Kurve mit dem Tempo an den Tagesgrenzen = harmonisches Mittel der Nachbartage (Fritsch-Carlson).
 * Gestern 0 (Abmarsch) → die Figur läuft an; morgen 0 (Ankunft) → sie bremst bis zum Halt.
 * WARUM harmonisch: Es ist höchstens 2 × der kleinere Tag → die Kurve läuft nie rückwärts (monoton, Bedingung ≤ 3).
 * WARUM überhaupt: Die Tagesstrecke wechselt je Gelände (p90 × 1,22, Einschiffen × 7, Frühwarnung Runde 5) —
 * mit festem Tempo je Tag ruckte die Figur an jeder Tagesgrenze.
 * @param {number} a 0..1 @param {number} gestern @param {number} heute @param {number} morgen km (< 0 = unbekannt
 *   → wie heute) @returns {number} 0..1
 */
export function tagesAnteilGlatt(a, gestern, heute, morgen) {
  if (!(heute > 0)) return klemme(a, 0, 1);
  const t = klemme(a, 0, 1);
  const m0 = harmonisch(gestern < 0 ? heute : gestern, heute) / heute;
  const m1 = harmonisch(heute, morgen < 0 ? heute : morgen) / heute;
  const t2 = t * t;
  const t3 = t2 * t;
  return (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) + (t3 - t2) * m1;
}

/** Harmonisches Mittel zweier Tagesstrecken (0, wenn eine 0 ist). */
function harmonisch(a, b) {
  return a > 0 && b > 0 ? (2 * a * b) / (a + b) : 0;
}

/**
 * Region, deren Holding-Punkt höchstens HOLDING_TOLERANZ entfernt ist, sonst −1 (täglich, ≤ 100 Vergleiche).
 * @param {{ x: number, z: number }[]} orte Holding-Punkt je Region @param {number} x @param {number} z
 * @returns {number}
 */
export function holdingAm(orte, x, z) {
  for (let r = 0; r < orte.length; r++) {
    const dx = orte[r].x - x;
    const dz = orte[r].z - z;
    if (dx * dx + dz * dz <= HOLDING_TOLERANZ * HOLDING_TOLERANZ) return r;
  }
  return -1;
}

/**
 * Stellplatz `rang` der Holding `region` bei Maßstab s (Burgbreite in km) → ziel in Burgbreiten; bevorzugt Plätze
 * an Land (Landanteil am Platz ≥ Küstenschwelle). Region −1 → Versatz 0.
 * @param {import('./hoehe.js').Hoehenfeld} feld @param {{ x: number, z: number }[]} orte
 * @param {number} region @param {number} rang @param {number} s @param {{ x: number, z: number }} ziel
 * @returns {{ x: number, z: number }} ziel
 */
export function stellplatzBei(feld, orte, region, rang, s, ziel) {
  if (region < 0) { ziel.x = 0; ziel.z = 0; return ziel; }
  const o = orte[region];
  const basis = rang >= BELAGERER_RANG ? BELAGERER_RANG : 0;
  const plaetze = basis ? BELAGERER_PLAETZE.length : STELLPLAETZE.length;
  let anLand = basis;
  for (let k = basis; k < basis + plaetze; k++) {
    stellplatz(k, ziel);
    if (landAnteil(feld, o.x + ziel.x * s, o.z + ziel.z * s) >= KUESTEN_SCHWELLE && anLand++ === rang) return ziel;
  }
  // WARUM Rückfall: An Küsten und kleinen Inseln liegen nicht genug Plätze an Land → Reihenfolge wie gewohnt.
  return stellplatz(rang, ziel);
}

/**
 * Heere, deren gezeichneter Fuß im Rechteck (CSS-Bildpunkte, Ursprung oben links) liegt — für die Rahmenauswahl.
 * Hinter der Kamera zählt nicht; verdeckte Heere zählen mit (man zieht den Rahmen über die Karte, nicht über Sicht).
 * @param {ArrayLike<number>} e View-Projection-Matrix (elements, spaltenweise) @param {{ breite: number, hoehe: number }} bild
 * @param {{ x0: number, y0: number, x1: number, y1: number }} r @param {ArrayLike<number>} lagen Fuß x, y, z je Heer
 * @param {ArrayLike<number>} wegAnzahl 0 = nicht gezeichnet @param {ArrayLike<number>} ids @param {number} anzahl
 * @returns {number[]} Heer-IDs
 */
export function fuesseImRechteck(e, bild, r, lagen, wegAnzahl, ids, anzahl) {
  const x0 = Math.min(r.x0, r.x1); const x1 = Math.max(r.x0, r.x1);
  const y0 = Math.min(r.y0, r.y1); const y1 = Math.max(r.y0, r.y1);
  const treffer = [];
  for (let i = 0; i < anzahl; i++) {
    if (wegAnzahl[i] === 0) continue;
    const x = lagen[3 * i]; const y = lagen[3 * i + 1]; const z = lagen[3 * i + 2];
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (!(w > 0)) continue;
    const px = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) * 0.5 * bild.breite;
    const py = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) * 0.5 * bild.hoehe;
    if (px >= x0 && px <= x1 && py >= y0 && py <= y1) treffer.push(ids[i]);
  }
  return treffer;
}
