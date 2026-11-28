/**
 * heeruebergang.js — Übergang beim Umlenken: Bekommt ein Heer mitten am Tag einen neuen Tagesweg, gleitet seine
 *                    Figur von der zuletzt gezeichneten Lage bis Tagesende auf den neuen Weg, statt zu springen.
 *
 * ZWECK:   Buchführung für heere.js: vorige Liste merken, je Heer entscheiden (heerweg.js uebergangsArt), je Bild den
 *          restlichen Versatz addieren (uebergangsFaktor). Typed Arrays einmal angelegt, keine Objekte je Bild.
 * LIEST:   Puffer von heere.js (ids, Lagen, Tageswege) — nur lesen
 * LIEFERT: erstelleUebergaenge(kapazitaet, wegStride) → { merke(…), entscheide(…), wende(i, x, z, a, ziel), aktiv() }
 * REGEL:   Runde 4, Entscheidung 7 (Soll, nur Grafik). Am Tageswechsel ist der Weg stetig (Ende Tag t = Anfang
 *          Tag t+1) → kein Übergang, die Naht bleibt 0. Ohne Spieltag (Aufrufer alt) nie ein Übergang.
 * WARUM:   Ein neuer Marschbefehl ersetzt den Tagesweg; die Figur sprang bis 31,5 km = 219 px bei 150 km Abstand
 *          (Frühwarnung Runde 4).
 * DEBUG:   spiel.ansicht.info().uebergaenge
 */
import { UEBERGANG, uebergangsArt, uebergangsFaktor } from './heerweg.js';

/** km: kleinerer Versatz startet keinen Übergang (unsichtbar). */
const MIN_KM = 1e-3;
/** Phase je Heer: keiner, Startlage gemerkt (Versatz erst im nächsten Bild bekannt), läuft. */
const U = { KEINER: 0, PRUEFEN: 1, AKTIV: 2 };
/** Gemerkt je Heer der vorigen Liste: gezeichnete Lage x, z · Weg-Anfang x, z · Weg-Ende x, z · Punkte · Länge */
const ALT = 8;

/**
 * @param {number} kapazitaet Heere höchstens
 * @param {number} wegStride Zahlen je Heer im Tagesweg-Puffer von heere.js (2 × MAX_WEG_PUNKTE)
 */
export function erstelleUebergaenge(kapazitaet, wegStride) {
  const phase = new Uint8Array(kapazitaet);
  const versatz = new Float32Array(kapazitaet * 2); // km; bei PRUEFEN: die Startlage
  const start = new Float32Array(kapazitaet);       // Tagesanteil beim Start
  const altIds = new Int32Array(kapazitaet);
  const alt = new Float32Array(kapazitaet * ALT);
  const altPhase = new Uint8Array(kapazitaet);
  const altVersatz = new Float32Array(kapazitaet * 2);
  const altStart = new Float32Array(kapazitaet);
  let altAnzahl = 0;
  let letzterTag = -1;

  /** Index von `id` in der vorigen Liste, Suche ab `ab` (beide nach ID sortiert → meist der Nachfolger). */
  function altIndex(id, ab) {
    for (let k = 0; k < altAnzahl; k++) {
      const j = (ab + k) % altAnzahl;
      if (altIds[j] === id) return j;
    }
    return -1;
  }

  return {
    /**
     * Vor dem Überschreiben der Liste: gezeichnete Lage, Weg und laufenden Übergang je Heer merken.
     * @param {number} anzahl Heere der vorigen Liste (0 = noch nie gezeichnet → keine Startlage)
     */
    merke(anzahl, ids, lagen, wege, wegAnzahl, wegLaengen) {
      altAnzahl = anzahl;
      for (let j = 0; j < anzahl; j++) {
        const n = Math.max(1, wegAnzahl[j]);
        const o = j * wegStride;
        const q = ALT * j;
        altIds[j] = ids[j];
        alt[q] = lagen[3 * j]; alt[q + 1] = lagen[3 * j + 2];
        alt[q + 2] = wege[o]; alt[q + 3] = wege[o + 1];
        alt[q + 4] = wege[o + 2 * n - 2]; alt[q + 5] = wege[o + 2 * n - 1];
        alt[q + 6] = wegAnzahl[j]; alt[q + 7] = wegLaengen[j];
        altPhase[j] = phase[j]; altVersatz[2 * j] = versatz[2 * j]; altVersatz[2 * j + 1] = versatz[2 * j + 1];
        altStart[j] = start[j];
      }
    },
    /** Nach dem Übernehmen der neuen Liste: Übergang je Heer entscheiden. @param {number} tag Spieltag (−1 = unbekannt) */
    entscheide(anzahl, ids, wege, wegAnzahl, wegLaengen, tag) {
      const tagAlt = letzterTag;
      letzterTag = tag;
      let ab = 0;
      for (let i = 0; i < anzahl; i++) {
        phase[i] = U.KEINER;
        const j = altAnzahl > 0 ? altIndex(ids[i], ab) : -1;
        const n = wegAnzahl[i];
        if (j < 0 || n === 0) continue;
        ab = j + 1;
        const q = ALT * j;
        const o = i * wegStride;
        const gleicherWeg = alt[q + 6] === n && alt[q + 2] === wege[o] && alt[q + 3] === wege[o + 1] &&
          alt[q + 4] === wege[o + 2 * n - 2] && alt[q + 5] === wege[o + 2 * n - 1] && alt[q + 7] === wegLaengen[i];
        const stetig = alt[q + 4] === wege[o] && alt[q + 5] === wege[o + 1];
        const art = uebergangsArt(tagAlt, tag, gleicherWeg, stetig);
        if (art === UEBERGANG.BEHALTEN) {
          phase[i] = altPhase[j]; versatz[2 * i] = altVersatz[2 * j]; versatz[2 * i + 1] = altVersatz[2 * j + 1];
          start[i] = altStart[j];
        } else if (art === UEBERGANG.NEU) {
          phase[i] = U.PRUEFEN; versatz[2 * i] = alt[q]; versatz[2 * i + 1] = alt[q + 1]; // Startlage = zuletzt gezeichnet
        }
      }
    },
    /**
     * Je Bild: restlichen Versatz von Heer i zur neuen Lage (x, z) beim Tagesanteil a addieren.
     * @param {{ x: number, z: number }} ziel @returns {{ x: number, z: number }} ziel
     */
    wende(i, x, z, a, ziel) {
      ziel.x = x; ziel.z = z;
      if (phase[i] === U.PRUEFEN) {
        // WARUM erst hier: Der Versatz gilt gegen die neue Lage beim Tagesanteil dieses Bilds, nicht des vorigen.
        versatz[2 * i] -= x; versatz[2 * i + 1] -= z; start[i] = a;
        phase[i] = Math.abs(versatz[2 * i]) + Math.abs(versatz[2 * i + 1]) > MIN_KM ? U.AKTIV : U.KEINER;
      }
      if (phase[i] !== U.AKTIV) return ziel;
      const f = uebergangsFaktor(a, start[i]);
      ziel.x += versatz[2 * i] * f; ziel.z += versatz[2 * i + 1] * f;
      if (f === 0) phase[i] = U.KEINER;
      return ziel;
    },
    /** Debug: Zahl der laufenden oder gemerkten Übergänge unter den ersten `anzahl` Heeren */
    aktiv(anzahl) {
      let n = 0;
      for (let i = 0; i < anzahl; i++) if (phase[i] !== U.KEINER) n++;
      return n;
    },
  };
}
