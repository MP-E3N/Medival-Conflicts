/**
 * abfragen-krieg.js — Lese-Funktionen von M3 für HUD und Grafik: Kriegsstand, Belagerung, Eingliederung, Meldungen.
 *
 * ZWECK:    Die EINE Stelle für Kriegs-Zahlen und -Texte, die Oberfläche und Grafik brauchen (Entscheidung 10).
 * LIEST:    zustand (kriege, waffenruhe, besitz, holdings, heere, meldungen, tag), karte, src/sim/krieg.js,
 *           src/sim/abfragen.js, data/krieg.js
 * SCHREIBT: nichts (zieht nie Zufall — Regel-Prüfer zufallNurTick)
 * LIEFERT:  begehbarAnsicht(z) → Uint8Array(reiche × regionen), Zeile = Reich, Werte wie begehbareRegionen
 *           belagerungenAnsicht(z) → Int16Array je Region (Reich des Belagerers | −1)
 *           diplomatie(z, k, reich, gegner) → { stand, seitTag, bisTag, friedenAbTag, grundKrieg, grundFrieden }
 *           kriegsLage(z, reich) → [{ gegner, seitTag, friedenAbTag }]
 *           belagerungInfo(z, k, region) → null | { reich, startTag, fertigTag, tage, belagerer, staerke, garnison,
 *             verlustBelagerer, verlustGarnison }   (Verluste seit Beginn in Mann, ohne Sturm; Runde 7)
 *           eingliederungInfo(z, k, region) → null | { prozent, vollTag, abzug }
 *           meldungenSeit(z, nr) → Meldungen mit Nummer > nr · meldungText(z, k, m) → Text
 * REGEL:    Protokoll Runde 6, Entscheidungen 9 und 10. Nur bei Tag-/Auswahl-/Befehlswechsel holen, nicht je Bild.
 * DEBUG:    `diplomatie(spiel.zustand, spiel.karte, 0, 1)` · `spiel.zustand.meldungen.map((m) => meldungText(spiel.zustand, spiel.karte, m))`
 */
import { KRIEG } from '../../data/krieg.js';
import { begehbareRegionen, kriegEintrag, waffenruheEintrag, gegnerVon, belagerungsZelle } from './krieg.js';
import { eingliederungProzent, eingliederungAbzug } from './abfragen.js';
import { befehlPruefen } from './befehle.js';
import { datumText } from './kalender.js';
import { zahlText } from '../kern/format.js';

// ── Ansichten für die Grafik (täglich und nach Befehlen, mit heereAnsicht) ─────

/** @returns {Uint8Array} Zeile r × regionen = begehbareRegionen(z, r) — für Glättung und Routen aller Heere */
export function begehbarAnsicht(zustand) {
  const anzahl = zustand.besitz.length;
  const ansicht = new Uint8Array(zustand.reiche.length * anzahl);
  for (let r = 0; r < zustand.reiche.length; r++) ansicht.set(begehbareRegionen(zustand, r), r * anzahl);
  return ansicht;
}

/** @returns {Int16Array} je Region das Reich, das sie belagert, sonst −1 */
export function belagerungenAnsicht(zustand) {
  return Int16Array.from(zustand.holdings, (h) => (h.belagerung ? h.belagerung.reich : -1));
}

// ── Kriegsstand ─────

/**
 * Stand zwischen zwei Reichen für das Regionsfenster (Knöpfe „Krieg erklären“ / „Frieden schließen“).
 * @returns {{ stand: 'krieg'|'waffenruhe'|'frieden', seitTag: number, bisTag: number, friedenAbTag: number,
 *   grundKrieg: import('./grund.js').Grund|null, grundFrieden: import('./grund.js').Grund|null }}
 *   seitTag/friedenAbTag nur im Krieg (sonst −1) · bisTag nur in Waffenruhe (sonst −1) · grund* = befehlPruefen
 */
export function diplomatie(zustand, karte, reich, gegner) {
  const krieg = kriegEintrag(zustand, reich, gegner);
  const ruhe = krieg ? undefined : waffenruheEintrag(zustand, reich, gegner);
  return {
    stand: krieg ? 'krieg' : ruhe ? 'waffenruhe' : 'frieden',
    seitTag: krieg ? krieg.seitTag : -1,
    bisTag: ruhe ? ruhe.bisTag : -1,
    friedenAbTag: krieg ? krieg.seitTag + KRIEG.friedenAbTage : -1,
    grundKrieg: befehlPruefen(zustand, karte, { art: 'KRIEG_ERKLAEREN', reich, gegner }),
    grundFrieden: befehlPruefen(zustand, karte, { art: 'FRIEDEN', reich, gegner }),
  };
}

/** @returns {{ gegner: number, seitTag: number, friedenAbTag: number }[]} alle Kriege von `reich`, Gegner aufsteigend */
export function kriegsLage(zustand, reich) {
  return gegnerVon(zustand, reich).map((gegner) => {
    const seitTag = /** @type {{ seitTag: number }} */ (kriegEintrag(zustand, reich, gegner)).seitTag;
    return { gegner, seitTag, friedenAbTag: seitTag + KRIEG.friedenAbTage };
  });
}

// ── Region ─────

/**
 * Laufende Belagerung einer Burg. @returns {null | { reich: number, startTag: number, fertigTag: number, tage: number,
 *   belagerer: number[], staerke: number, garnison: number, verlustBelagerer: number, verlustGarnison: number }}
 *   tage = noch bis zum Sturm · belagerer = Heer-IDs auf der Belagerungszelle (dieses Reichs) · staerke = ihre Mann ·
 *   garnison = Mann der Garnison des Besitzers · verlustBelagerer/verlustGarnison = seit Beginn durch die Belagerung
 *   verloren (Mann, ohne Sturm; Runde 7, Entscheidung 1)
 */
export function belagerungInfo(zustand, karte, region) {
  const b = zustand.holdings[region].belagerung;
  if (!b) return null;
  const zelle = belagerungsZelle(karte, region);
  const belagerer = zustand.heere.filter((h) => h.reich === b.reich && h.lager === zelle);
  const garnison = zustand.heere.find((h) => h.reich === zustand.besitz[region] && h.region === region);
  return {
    reich: b.reich, startTag: b.startTag, fertigTag: b.fertigTag, tage: Math.max(0, b.fertigTag - zustand.tag),
    belagerer: belagerer.map((h) => h.id), staerke: belagerer.reduce((s, h) => s + h.staerke, 0),
    garnison: garnison ? garnison.staerke : 0, verlustBelagerer: b.verlustBelagerer, verlustGarnison: b.verlustGarnison,
  };
}

/**
 * Eingliederung einer eroberten Region. @returns {null | { prozent: number, vollTag: number, abzug: number }}
 *   prozent = Ertrags-Anteil jetzt · abzug = Gold je Monat, das noch fehlt (wie gebucht)
 */
export function eingliederungInfo(zustand, karte, region) {
  const e = zustand.holdings[region].eingliederung;
  if (!e) return null;
  return { prozent: eingliederungProzent(zustand, region), vollTag: e.vollTag, abzug: eingliederungAbzug(zustand, karte, region) };
}

// ── Meldungen ─────

/** @returns {object[]} Meldungen mit nr > `nr` (nr = letzte gesehene; −1 = alle), älteste zuerst */
export function meldungenSeit(zustand, nr) {
  return zustand.meldungen.filter((m) => m.nr > nr);
}

/**
 * Text einer Meldung für die Meldungszeile (Namen aus der Karte).
 * @param {{ art: string } & Record<string, any>} m
 * @returns {string}
 */
export function meldungText(zustand, karte, m) {
  const reich = (id) => karte.reiche[id].name;
  const region = (id) => karte.regionen[id].name;
  switch (m.art) {
    case 'KRIEG': return `${reich(m.reich)} erklärt ${reich(m.gegner)} den Krieg`;
    case 'FRIEDEN': return `Frieden zwischen ${reich(m.reich)} und ${reich(m.gegner)}`;
    case 'SCHLACHT': return `Schlacht bei ${region(karte.region[m.zelle])}: ${reich(m.sieger)} siegt über ${reich(m.verlierer)}`
      + ` (−${zahlText(m.siegerVerlust)} / −${zahlText(m.verliererVerlust)})${m.aufgeloest ? ', das Heer löst sich auf' : ''}`;
    case 'BELAGERUNG': return `${reich(m.reich)} belagert ${region(m.region)} (Sturm am ${datumText(m.fertigTag)})`;
    case 'BELAGERUNG_AUF': return `Belagerung von ${region(m.region)} aufgehoben`;
    case 'STURM': return m.erfolg ? `${reich(m.reich)} stürmt ${region(m.region)}` : `Sturm auf ${region(m.region)} abgeschlagen`;
    case 'EINNAHME': return `${reich(m.reich)} nimmt ${region(m.region)} ein`;
    case 'HAUPTSTADT': return `Neue Hauptstadt von ${reich(m.reich)}: ${region(m.region)}`;
    case 'VERNICHTET': return m.reich === zustand.spieler ? 'Dein Reich ist untergegangen' : `${reich(m.reich)} ist untergegangen`;
    case 'HEIMKEHR': return m.region >= 0 ? `Heer von ${reich(m.reich)} kehrt nach ${region(m.region)} heim`
      : `Heer von ${reich(m.reich)} löst sich auf`;
    default: throw new Error(`meldungText: unbekannte Art „${String(m.art)}“`);
  }
}
