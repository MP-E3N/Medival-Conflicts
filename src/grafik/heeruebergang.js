/**
 * heeruebergang.js — Übergang beim Umlenken: Bekommt ein Heer mitten am Tag einen neuen Tagesweg, gleitet seine
 *                    Figur von der zuletzt gezeichneten Lage bis Tagesende auf den neuen Weg, statt zu springen.
 *
 * ZWECK:   Buchführung für heere.js: vorige Liste merken, je Heer entscheiden (heerweg.js uebergangsArt), je Bild den
 *          restlichen Versatz addieren (uebergangsFaktor). Typed Arrays einmal angelegt, keine Objekte je Bild.
 * LIEST:   Puffer von heere.js (ids, Lagen, Tageswege) — nur lesen
 * LIEFERT: erstelleUebergaenge(kapazitaet, wegStride) → { merke(…), entscheide(…), wende(i, x, z, a, ziel), aktiv() }
 *          erstelleTempoGedaechtnis(kapazitaet, wegStride) → { merke(…) → tagAlt, gestern(…) } (Tagesstrecke gestern)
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

/**
 * Tempo-Gedächtnis für das glatte Tempo (heerweg.js tagesAnteilGlatt): die Tagesstrecke von gestern je Heer.
 * WARUM hier: Wie der Übergang braucht es die vorige Liste (Länge, Anfang/Ende des Wegs) — Pflege Runde 6, damit
 * heere.js unter 300 Zeilen bleibt.
 * @param {number} kapazitaet @param {number} wegStride Zahlen je Heer im Tagesweg-Puffer von heere.js
 * @returns {{ merke: Function, gestern: Function }}
 */
export function erstelleTempoGedaechtnis(kapazitaet, wegStride) {
  const alt = { ids: new Int32Array(kapazitaet), laenge: new Float32Array(kapazitaet), gestern: new Float32Array(kapazitaet),
    rand: new Float32Array(kapazitaet * 4), punkte: new Uint8Array(kapazitaet), anzahl: 0, tag: -1 };
  return {
    /**
     * Vorige Liste merken (vor dem Überschreiben). @param {number} anzahl gezeichnete Heere (0 = noch nie gezeichnet)
     * @returns {number} Spieltag der vorigen Liste
     */
    merke(anzahl, ids, wege, wegAnzahl, wegLaengen, gestern) {
      alt.anzahl = anzahl;
      for (let j = 0; j < anzahl; j++) {
        const o = j * wegStride;
        const n = Math.max(1, wegAnzahl[j]);
        alt.ids[j] = ids[j]; alt.laenge[j] = wegLaengen[j]; alt.gestern[j] = gestern[j]; alt.punkte[j] = wegAnzahl[j];
        alt.rand[4 * j] = wege[o]; alt.rand[4 * j + 1] = wege[o + 1];
        alt.rand[4 * j + 2] = wege[o + 2 * n - 2]; alt.rand[4 * j + 3] = wege[o + 2 * n - 1];
      }
      return alt.tag;
    },
    /**
     * Tagesstrecke von gestern je Heer → gestern[i]: Folgetag mit stetigem Weg → die alte Länge; gleicher Tag, gleicher
     * Weg → wie bisher; Umlenken → die alte Länge (läuft weiter); stand es vorher (ein Punkt) oder ist es neu → 0.
     */
    gestern(anzahl, ids, wege, wegAnzahl, gestern, tagAlt, tag) {
      for (let i = 0; i < anzahl; i++) {
        let j = -1;
        for (let k = 0; k < alt.anzahl && j < 0; k++) if (alt.ids[k] === ids[i]) j = k;
        const o = i * wegStride;
        const n = Math.max(1, wegAnzahl[i]);
        if (j < 0 || alt.punkte[j] < 2) { gestern[i] = 0; continue; }
        const gleicherAnfang = alt.rand[4 * j] === wege[o] && alt.rand[4 * j + 1] === wege[o + 1];
        const gleich = gleicherAnfang && alt.rand[4 * j + 2] === wege[o + 2 * n - 2] && alt.rand[4 * j + 3] === wege[o + 2 * n - 1];
        gestern[i] = tag >= 0 && tag === tagAlt && gleich ? alt.gestern[j] : alt.laenge[j];
      }
      alt.tag = tag;
    },
  };
}
