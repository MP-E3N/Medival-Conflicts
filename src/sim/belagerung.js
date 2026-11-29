/**
 * belagerung.js — Belagerung einer Feindburg: beginnen, aufheben, am Ende stürmen.
 *
 * ZWECK:    tick.js ruft belagerungen() nach den Schlachten. Wer als Kriegsgegner auf der Belagerungszelle einer Burg
 *           lagert, belagert sie; nach der festen Dauer folgt der Sturm. Gefallene Burgen gibt das System zurück —
 *           den Besitz wechselt besitz.js (wechsleBesitz, die EINE Stelle).
 * LIEST:    zustand.holdings, zustand.heere, zustand.besitz, zustand.kriege, karte, data/krieg.js (BELAGERUNG)
 * SCHREIBT: zustand.holdings[].belagerung, zustand.heere (Belagerungs- und Sturmverluste, Rückzug),
 *           zustand.zufall (Sturm), Meldungen über melde()
 * LIEFERT:  belagererVon(zustand, karte, region) → Heer | undefined
 *           belagerungen(zustand, karte) → [{ region, reich, heer }] gefallene Burgen (Region aufsteigend)
 *           hebeAuf(zustand, karte) — Belagerungen ohne Belagerer aufheben (auch nach der Desertion)
 * REGEL:    Protokoll Runde 6, Entscheidungen 1 und 4; Runde 7, Entscheidungen 1 und 3.
 *           holdings[r].belagerung = { reich, startTag, fertigTag, kontoBelagerer, kontoGarnison, verlustBelagerer,
 *           verlustGarnison }, eine je Burg; Dauer bei Beginn fest (belagerungsDauer in krieg.js). Ziehen die Belagerer
 *           ab, endet der Krieg oder verlieren sie eine Schlacht, endet die Belagerung (BELAGERUNG_AUF). Jeden Tag nach
 *           Beginn verlieren beide Seiten Leute (Verlustkonto, zehre). Am fertigTag stürmen die Belagerer gegen die
 *           Garnison mit Mauer (+mauerProzent); ohne Garnison fällt die Burg kampflos. Verlorener Sturm → Rückzug.
 *           Reihenfolge je Region: aufheben → Verlust → Sturm → beginnen.
 * WARUM nach den Schlachten: Ein Entsatzheer, das am Sturmtag ankommt, kämpft zuerst gegen die Belagerer.
 * WARUM Verlust vor dem Sturm: Auch der Sturmtag ist ein Belagerungstag; so verliert jede Belagerung genau
 *           (fertigTag − startTag) Tage lang Leute, egal wie der Sturm ausgeht.
 * DEBUG:    `spiel.zustand.holdings.map((h, r) => h.belagerung && [r, h.belagerung]).filter(Boolean)`
 */
import { BELAGERUNG, SCHLACHT } from '../../data/krieg.js';
import { SCHAR_MANN } from '../../data/heere.js';
import { kriegZwischen, belagerungsZelle, belagerungsDauer } from './krieg.js';
import { garnison, lagerHeer, entferne } from './heere.js';
import { kaempfe, zieheZurueck } from './schlacht.js';
import { melde } from './meldungen.js';

/** Das Verlustkonto rechnet in Promille einer Schar: je volle 1.000 fällt eine Schar. */
const PROMILLE = 1000;

/**
 * Wer belagert diese Burg (oder würde sie belagern)? Läuft eine Belagerung: das Lager ihres Reichs auf der
 * Belagerungszelle. Sonst: das Lager mit der kleinsten ID dort, dessen Reich mit dem Besitzer Krieg führt.
 * @returns {import('./heere.js').Heer|undefined}
 */
export function belagererVon(zustand, karte, region) {
  const zelle = belagerungsZelle(karte, region);
  const besitzer = zustand.besitz[region];
  const laufend = zustand.holdings[region].belagerung;
  if (laufend) {
    const heer = lagerHeer(zustand, laufend.reich, zelle);
    return heer && kriegZwischen(zustand, heer.reich, besitzer) ? heer : undefined;
  }
  return zustand.heere.find((h) => h.lager === zelle && kriegZwischen(zustand, h.reich, besitzer));
}

/**
 * Sturm am Ende der Belagerung. @returns {boolean} true = Burg gefallen
 * @param {import('./heere.js').Heer} heer der Belagerer
 */
function stuerme(zustand, karte, region, heer) {
  const besitzer = zustand.besitz[region];
  const verteidiger = garnison(zustand, besitzer, region);
  if (!verteidiger) return true;
  const e = kaempfe(zustand.zufall, heer.staerke, 0, verteidiger.staerke, BELAGERUNG.mauerProzent);
  const felder = { region, reich: heer.reich, verteidiger: besitzer, erfolg: e.aSiegt, heer: heer.id };
  if (e.aSiegt) {
    heer.staerke -= e.verlustSieger;
    entferne(zustand, verteidiger);
    melde(zustand, 'STURM', { ...felder, angreiferVerlust: e.verlustSieger, verteidigerVerlust: verteidiger.staerke, aufgeloest: false });
    return true;
  }
  verteidiger.staerke -= e.verlustSieger;
  heer.staerke -= e.verlustVerlierer;
  zustand.holdings[region].belagerung = null;
  let aufgeloest = true;
  if (heer.staerke < SCHLACHT.aufloesenUnterMann) entferne(zustand, heer);
  else aufgeloest = !zieheZurueck(zustand, karte, heer);
  melde(zustand, 'STURM', { ...felder, angreiferVerlust: e.verlustVerlierer, verteidigerVerlust: e.verlustSieger, aufgeloest });
  return false;
}

/**
 * Verlust eines Tages für ein Heer: Konto + Scharen × Promille; je volle PROMILLE fällt eine Schar (höchstens alle).
 * Ganzzahlig, ohne Zufall. Schreibt Konto und Summe in die Belagerung und zieht die Mann vom Heer ab.
 * @param {Record<string, number>} belagerung @param {import('./heere.js').Heer} heer
 * @param {'kontoBelagerer'|'kontoGarnison'} konto @param {'verlustBelagerer'|'verlustGarnison'} summe
 * @returns {number} verlorene Mann (Vielfaches einer Schar)
 */
function zehre(belagerung, heer, konto, summe, promilleJeTag) {
  const stand = belagerung[konto] + (heer.staerke / SCHAR_MANN) * promilleJeTag;
  const scharen = Math.min(heer.staerke / SCHAR_MANN, Math.floor(stand / PROMILLE));
  const mann = scharen * SCHAR_MANN;
  belagerung[konto] = stand - scharen * PROMILLE;
  belagerung[summe] += mann;
  heer.staerke -= mann;
  return mann;
}

/**
 * Ein Belagerungstag: Belagerer und Garnison verlieren Leute (Runde 7, Entscheidung 1). Garnison auf 0 → entfernt (die
 * Burg fällt am Sturmtag kampflos). Belagerer nach einem Verlust unter SCHLACHT.aufloesenUnterMann → aufgelöst, die
 * Belagerung endet im selben Schritt (BELAGERUNG_AUF).
 * WARUM „nach einem Verlust“: Ein kleines Heer (100–200 Mann) darf eine leere Burg belagern; es löst sich erst auf,
 * wenn es dabei wirklich Leute verliert — dieselbe Schwelle wie nach einer Schlacht.
 * @param {import('./heere.js').Heer} heer der Belagerer
 * @returns {boolean} true = Belagerung läuft weiter
 */
function belagerungsTag(zustand, region, heer) {
  const holding = zustand.holdings[region];
  const b = holding.belagerung;
  const besitzer = zustand.besitz[region];
  const verlust = zehre(b, heer, 'kontoBelagerer', 'verlustBelagerer', BELAGERUNG.belagererPromilleJeTag);
  const verteidiger = garnison(zustand, besitzer, region);
  if (verteidiger) {
    zehre(b, verteidiger, 'kontoGarnison', 'verlustGarnison', BELAGERUNG.garnisonPromilleJeTag);
    if (verteidiger.staerke <= 0) entferne(zustand, verteidiger);
  }
  if (verlust === 0 || heer.staerke >= SCHLACHT.aufloesenUnterMann) return true;
  entferne(zustand, heer);
  holding.belagerung = null;
  melde(zustand, 'BELAGERUNG_AUF', { region, reich: b.reich, verteidiger: besitzer });
  return false;
}

/**
 * Der Belagerer dieser Burg; läuft eine Belagerung ohne ihn (abgezogen, aufgelöst, desertiert), endet sie hier
 * (BELAGERUNG_AUF). @returns {import('./heere.js').Heer|undefined}
 */
function belagererOderAufheben(zustand, karte, region) {
  const holding = zustand.holdings[region];
  const heer = belagererVon(zustand, karte, region);
  if (holding.belagerung && !heer) {
    melde(zustand, 'BELAGERUNG_AUF', { region, reich: holding.belagerung.reich, verteidiger: zustand.besitz[region] });
    holding.belagerung = null;
  }
  return heer;
}

/**
 * Hebt jede Belagerung auf, deren Belagerer fehlt (Regionen in ID-Reihenfolge). Zieht keinen Zufall.
 * WARUM eigene Funktion: tick.js ruft sie auch nach desertiere — löst die Desertion den Belagerer auf, stünde sonst bis
 * zum nächsten Tag „Belagert von … 0 Mann“ (Runde 7, Entscheidung 3).
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 */
export function hebeAuf(zustand, karte) {
  for (let region = 0; region < zustand.holdings.length; region++) {
    if (zustand.holdings[region].belagerung) belagererOderAufheben(zustand, karte, region);
  }
}

/**
 * Tagessystem aller Belagerungen (Regionen in ID-Reihenfolge → feste Zufallsfolge beim Sturm).
 * Reihenfolge je Region: aufheben → Verlust → Sturm → beginnen (am ersten Tag also noch kein Verlust).
 * @param {import('./zustand.js').Zustand} zustand wird verändert
 * @param {import('./karte/erzeugen.js').Karte} karte
 * @returns {{ region: number, reich: number, heer: number }[]} gefallene Burgen; besitz.js nimmt sie ein
 */
export function belagerungen(zustand, karte) {
  const gefallen = [];
  for (let region = 0; region < zustand.holdings.length; region++) {
    const holding = zustand.holdings[region];
    const heer = belagererOderAufheben(zustand, karte, region);
    if (!heer) continue;
    if (holding.belagerung) {
      if (belagerungsTag(zustand, region, heer) && zustand.tag >= holding.belagerung.fertigTag
        && stuerme(zustand, karte, region, heer)) gefallen.push({ region, reich: heer.reich, heer: heer.id });
    } else {
      const fertigTag = zustand.tag + belagerungsDauer(zustand, region);
      holding.belagerung = {
        reich: heer.reich, startTag: zustand.tag, fertigTag,
        kontoBelagerer: 0, kontoGarnison: 0, verlustBelagerer: 0, verlustGarnison: 0,
      };
      melde(zustand, 'BELAGERUNG', { region, reich: heer.reich, verteidiger: zustand.besitz[region], heer: heer.id, fertigTag });
    }
  }
  return gefallen;
}
