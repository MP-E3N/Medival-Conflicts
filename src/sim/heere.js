/**
 * heere.js — die Systeme der Heere im Tageslauf: Ausbildung fertig, Marsch, Ankunft, Desertion; dazu Grundbausteine.
 *
 * ZWECK:    tick.js ruft die Systeme in fester Reihenfolge auf. Befehle (befehle-heere.js) und Abfragen
 *           (abfragen-heere.js) nutzen dieselben Bausteine — so bewegt der Tick ein Heer genau so, wie die Anzeige es
 *           vorhersagt (gehe).
 * LIEST:    zustand.heere, zustand.holdings[].ausbildung, zustand.besitz, zustand.reiche[].gold, data/heere.js
 * SCHREIBT: zustand.heere, zustand.naechsteHeerId, zustand.holdings[].ausbildung (Gold nie — Sold bucht wirtschaft.js)
 * LIEFERT:  heerNachId · garnison · lagerHeer · holdingAnZelle · heerZelle · setzeOrt · neuesHeer · entferne
 *           · stationiere · soldHeer · soldReich · startheerStaerke · gehe · beendeAusbildungen(zustand)
 *           · bewegeHeere(zustand, karte) · desertiere(zustand) · heimkehr(zustand, karte)
 * REGEL:    Protokoll Runde 4, Entscheidungen 2–4. Heer = { id, reich, staerke, region, lager, marsch }: genau eins
 *           ist gesetzt — region ≥ 0 (Garnison dieser Holding), lager ≥ 0 (Zelle auf freiem Feld) oder marsch.
 *           Nur setzeOrt() schreibt diese drei Felder. Die Zelle eines Heers steht nicht doppelt im Heer: heerZelle()
 *           ist die EINE Ortsregel. Eine Holding als Ort = ihre Hauptort-Zelle (holdingAnZelle, die EINE Regel dafür).
 *           Ankunft (nur am Ende des Pfads; Zwischenhalte sind kein Halt): Hauptort-Zelle → Garnison, sonst Lager;
 *           steht dort schon ein eigenes Heer → zusammengelegt (das stehende behält seine ID). Ausbildung landet nur
 *           in der Garnison. Ein Lager liegt deshalb nie auf einer Hauptort-Zelle; Meer und nicht begehbares Land
 *           verbietet der Befehl. IDs fest und fortlaufend (naechsteHeerId), nie wiederverwendet.
 *           Runde 6, Entscheidung 6: heimkehr() ist die EINE Regel nach jedem Kriegs- oder Besitzwechsel.
 * DEBUG:    `spiel.zustand.heere` · `spiel.zustand.holdings.filter((h) => h.ausbildung)`
 */
import { SCHAR_MANN, SOLD_JE_SCHAR, STARTHEER, DESERTION_PROZENT, MARSCH } from '../../data/heere.js';
import { schrittKosten, gehtFuer } from './wege.js';
import { begehbareRegionen } from './krieg.js';
import { melde } from './meldungen.js';

/** Prozentangaben in data/heere.js beziehen sich auf 100. */
const PROZENT = 100;

/**
 * @typedef {Object} Marsch
 * @property {number[]} pfad       Zellen vom Start bis zum Ziel (Ziel = letzte Zelle)
 * @property {number} schritt      Index der Zelle in `pfad`, auf der das Heer gerade steht
 * @property {number} punkte       Marschpunkte (Meter), die es seit pfad[schritt] schon gegangen ist
 * @property {number[]} wegpunkte  Indizes der Zwischenhalte in `pfad`, aufsteigend, alle < pfad.length − 1
 */

/**
 * @typedef {Object} Heer
 * @property {number} id @property {number} reich
 * @property {number} staerke  Mann, Vielfaches von SCHAR_MANN
 * @property {number} region   Regions-ID der Garnison oder −1
 * @property {number} lager    Zelle des Feldlagers oder −1
 * @property {Marsch|null} marsch
 * @property {number} schutzBis  bis zu diesem Tag (eingeschlossen) kämpft das Heer nicht (nach einem Rückzug), sonst −1
 */

// ── Grundbausteine ─────

/** @returns {Heer|undefined} */
export function heerNachId(zustand, id) {
  return zustand.heere.find((h) => h.id === id);
}

/** Die stationierte Garnison eines Reichs in einer Holding. @returns {Heer|undefined} */
export function garnison(zustand, reich, region) {
  return zustand.heere.find((h) => h.reich === reich && h.region === region);
}

/**
 * Die EINE Regel „steht hier eine Holding?“: Region, deren Hauptort auf dieser Zelle liegt, sonst −1.
 * HUD und Grafik rechnen das nie selbst (Runde 4, Entscheidung 1).
 * @param {import('./karte/erzeugen.js').Karte} karte @param {number} zelle
 * @returns {number} Regions-ID oder −1
 */
export function holdingAnZelle(karte, zelle) {
  if (!Number.isInteger(zelle) || zelle < 0 || zelle >= karte.land.length || !karte.land[zelle]) return -1;
  const region = karte.region[zelle];
  return region >= 0 && karte.regionen[region].zelle === zelle ? region : -1;
}

/** Zelle, auf der das Heer steht — die EINE Ortsregel. @param {Heer} heer @returns {number} */
export function heerZelle(karte, heer) {
  if (heer.marsch) return heer.marsch.pfad[heer.marsch.schritt];
  return heer.lager >= 0 ? heer.lager : karte.regionen[heer.region].zelle;
}

/**
 * Der EINE Setter für den Ort eines Heers: genau eins von region ≥ 0, lager ≥ 0, marsch ist gesetzt.
 * WARUM ein Setter: Drei Felder für einen Zustand vertragen kein „vergessen zurückzusetzen“ — hier wirft es sofort.
 * @param {Heer} heer @param {number} region @param {number} lager @param {Marsch|null} marsch
 */
export function setzeOrt(heer, region, lager, marsch) {
  const gesetzt = (region >= 0 ? 1 : 0) + (lager >= 0 ? 1 : 0) + (marsch ? 1 : 0);
  if (gesetzt !== 1) throw new Error(`setzeOrt: Heer ${heer.id} braucht genau einen Ort (region ${region}, lager ${lager}, marsch ${!!marsch})`);
  heer.region = region;
  heer.lager = lager;
  heer.marsch = marsch;
}

/**
 * Legt ein Heer an (nächste freie ID) und hängt es hinten an — die Liste bleibt nach ID sortiert.
 * @returns {Heer}
 */
export function neuesHeer(zustand, reich, staerke, region, lager, marsch) {
  const heer = { id: zustand.naechsteHeerId, reich, staerke, region: -1, lager: -1, marsch: null, schutzBis: -1 };
  setzeOrt(heer, region, lager, marsch);
  zustand.naechsteHeerId += 1;
  zustand.heere.push(heer);
  return heer;
}

/** @param {number} staerke Mann @returns {number} Sold in Gold je Monat */
export function soldHeer(staerke) {
  return (staerke / SCHAR_MANN) * SOLD_JE_SCHAR;
}

/** @returns {number} Sold aller Heere eines Reichs in Gold je Monat */
export function soldReich(zustand, reich) {
  let summe = 0;
  for (const h of zustand.heere) if (h.reich === reich) summe += soldHeer(h.staerke);
  return summe;
}

/** Startheer: Mann je Gold Monatseinnahmen, auf Scharen gerundet, mindestens eine Schar. @returns {number} */
export function startheerStaerke(einnahmen) {
  return Math.max(STARTHEER.mindestMann, Math.round((einnahmen * STARTHEER.mannJeGold) / SCHAR_MANN) * SCHAR_MANN);
}

/**
 * Geht vom Stand (schritt, punkte) so weit den Pfad entlang, wie die Punkte reichen — DAS Marschgesetz.
 * Tick, Ankunftstag, Tagesweg und heerPosition rechnen alle hiermit.
 * @param {number[]} pfad @param {number} schritt @param {number} punkte
 * @param {{ schritt: number, punkte: number }} ziel bekommt den neuen Stand (keine neuen Objekte)
 * @returns {{ schritt: number, punkte: number }} ziel
 */
export function gehe(karte, pfad, schritt, punkte, ziel) {
  let s = schritt;
  let p = punkte;
  while (s < pfad.length - 1) {
    const kosten = schrittKosten(karte, pfad[s], pfad[s + 1]);
    if (p < kosten) break;
    p -= kosten;
    s++;
  }
  ziel.schritt = s;
  ziel.punkte = p;
  return ziel;
}

// ── Systeme im Tick ─────

/** Truppen zur Garnison des Besitzers; gibt es keine, entsteht ein neues Heer in der Holding. */
function verstaerke(zustand, reich, region, anzahl) {
  const da = garnison(zustand, reich, region);
  if (da) da.staerke += anzahl;
  else neuesHeer(zustand, reich, anzahl, region, -1, null);
}

/**
 * Stellt jede Ausbildung fertig, deren fertigTag erreicht ist (Holdings in ID-Reihenfolge → feste Heer-IDs).
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 */
export function beendeAusbildungen(zustand) {
  zustand.holdings.forEach((holding, id) => {
    if (holding.ausbildung && zustand.tag >= holding.ausbildung.fertigTag) {
      verstaerke(zustand, zustand.besitz[id], id, holding.ausbildung.anzahl);
      holding.ausbildung = null;
    }
  });
}

/** Entfernt ein Heer aus der Liste (Reihenfolge der übrigen bleibt). */
export function entferne(zustand, heer) {
  zustand.heere.splice(zustand.heere.indexOf(heer), 1);
}

/**
 * Stationiert ein Heer in einer eigenen Holding: zur Garnison dazu (die Garnison behält ihre ID) oder als Garnison.
 * WARUM werfen bei fremder Holding: Eine Garnison steht nur in eigenen Burgen (Belagerer lagern davor, Runde 6,
 * Entscheidung 1) — sonst wäre ein Heer still in eine Feindburg gezogen.
 * @param {Heer} heer @param {number} region
 * @returns {Heer} das Heer, das danach dort steht
 */
export function stationiere(zustand, heer, region) {
  if (zustand.besitz[region] !== heer.reich) throw new Error(`stationiere: Region ${region} gehört nicht Reich ${heer.reich}`);
  const da = garnison(zustand, heer.reich, region);
  if (da && da !== heer) {
    da.staerke += heer.staerke;
    entferne(zustand, heer);
    return da;
  }
  setzeOrt(heer, region, -1, null);
  heer.schutzBis = -1;
  return heer;
}

/** Das Heer eines Reichs, das auf dieser Zelle im Feldlager steht. @returns {Heer|undefined} */
export function lagerHeer(zustand, reich, zelle) {
  return zustand.heere.find((h) => h.reich === reich && h.lager === zelle);
}

/**
 * Ankunft am Ende des Pfads: Hauptort-Zelle → Garnison der Holding, sonst Feldlager. Steht dort schon ein eigenes
 * Heer (Garnison bzw. Lager), wird zusammengelegt und das stehende Heer behält seine ID (Runde 4, Entscheidung 4).
 * @param {Heer} heer im Marsch, steht auf der letzten Zelle
 */
function komme(zustand, karte, heer) {
  const ende = heer.marsch.pfad[heer.marsch.pfad.length - 1];
  const region = holdingAnZelle(karte, ende);
  if (region >= 0) {
    stationiere(zustand, heer, region);
    return;
  }
  const da = lagerHeer(zustand, heer.reich, ende);
  if (da) {
    da.staerke += heer.staerke;
    entferne(zustand, heer);
  } else setzeOrt(heer, -1, ende, null);
}

/**
 * Jedes Heer im Marsch geht einen Tag weiter (Tempo aus data/heere.js); am Ziel kommt es an (komme).
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function bewegeHeere(zustand, karte) {
  const stand = { schritt: 0, punkte: 0 };
  for (const heer of [...zustand.heere]) { // Kopie: eine Ankunft kann ein Heer entfernen
    const m = heer.marsch;
    if (!m) continue;
    gehe(karte, m.pfad, m.schritt, m.punkte + MARSCH.tempoMeter, stand);
    m.schritt = stand.schritt;
    m.punkte = stand.punkte;
    if (m.schritt >= m.pfad.length - 1) komme(zustand, karte, heer);
  }
}

/**
 * Schulden: Jedes Heer eines Reichs mit Gold < 0 verliert DESERTION_PROZENT (abgerundet auf Scharen, mindestens
 * eine Schar). Ein Heer ohne Mann löst sich auf. Ohne Zufall.
 * REGEL: nach der Monatsbuchung (tick.js). Laufende Ausbildungen sind bezahlt und bleiben.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 */
export function desertiere(zustand) {
  for (const heer of [...zustand.heere]) {
    if (zustand.reiche[heer.reich].gold >= 0) continue;
    const scharen = Math.floor((heer.staerke * DESERTION_PROZENT) / PROZENT / SCHAR_MANN);
    heer.staerke -= Math.max(1, scharen) * SCHAR_MANN;
    if (heer.staerke <= 0) entferne(zustand, heer);
  }
}

// ── Heimkehr ─────

/** @returns {boolean} steht das Heer auf begehbarem Boden und ist jede Zelle seines Restwegs begehbar? */
function stehtErlaubt(zustand, karte, heer, geht) {
  if (heer.region >= 0) return zustand.besitz[heer.region] === heer.reich;
  if (heer.lager >= 0) return geht(heer.lager);
  const m = /** @type {Marsch} */ (heer.marsch);
  for (let i = m.schritt; i < m.pfad.length; i++) if (!geht(m.pfad[i])) return false;
  return true;
}

/**
 * Nächste eigene Holding nach Luftlinie (Gleichstand: kleinere Region). @returns {number} Region oder −1
 * WARUM Luftlinie: Heimkehr versetzt (kein Rückmarsch, Entscheidung 6) — eine Suche brächte nichts.
 */
export function naechsteHolding(zustand, karte, reich, zelle, erlaubt = () => true) {
  const p = karte.zelleZuWelt(zelle);
  let beste = -1;
  let besterAbstand = Infinity;
  for (let r = 0; r < zustand.besitz.length; r++) {
    if (zustand.besitz[r] !== reich || !erlaubt(r)) continue;
    const q = karte.zelleZuWelt(karte.regionen[r].zelle);
    const abstand = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    if (abstand < besterAbstand) {
      besterAbstand = abstand;
      beste = r;
    }
  }
  return beste;
}

/**
 * Die EINE Regel nach jedem Kriegs- oder Besitzwechsel (Entscheidung 6): Jedes Heer, dessen Ort oder Restweg nicht
 * mehr begehbar ist, wird in die nächste eigene Holding versetzt (zusammengelegt, Meldung HEIMKEHR). Hat sein Reich
 * kein Land mehr, löst es sich auf.
 * WARUM eine Regel für Frieden und Eroberung: Ein Lager im Land eines früheren Gegners und ein Marsch durch Land, das
 * gerade ein Dritter genommen hat, sind derselbe Fall — „steht, wo es nicht stehen darf“.
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function heimkehr(zustand, karte) {
  const geht = new Map();
  for (const heer of [...zustand.heere]) {
    if (!geht.has(heer.reich)) geht.set(heer.reich, gehtFuer(karte, begehbareRegionen(zustand, heer.reich)));
    if (stehtErlaubt(zustand, karte, heer, geht.get(heer.reich))) continue;
    const region = naechsteHolding(zustand, karte, heer.reich, heerZelle(karte, heer));
    const id = heer.id;
    if (region < 0) entferne(zustand, heer);
    else stationiere(zustand, heer, region);
    melde(zustand, 'HEIMKEHR', { heer: id, reich: heer.reich, region });
  }
}
