/**
 * werteskala.js — die Farbtabelle der Regionen: Reichsfarben (Filter Reiche/Gelände) oder Wertestufen
 *                 (Filter Einnahmen/Ausgaben).
 *
 * ZWECK:   EINE Stelle, die aus Modus, Besitz, Werten und Spieler die Farbe jeder Region bestimmt. faerbung.js
 *          schreibt das Ergebnis nur noch in die 256-Texel-Textur.
 * LIEFERT: WERTE_MODI · TABELLE_GROESSE · TABELLE_LEER · stufenGrenzen(werte) · brauchtNeueGrenzen(werte, grenzen) · stufeVon(wert, grenzen) ·
 *          stufenFarben(skala) · schreibeFarbtabelle(daten, lage)
 * REGEL:   Kein three, kein DOM → in Node testbar. Farben nie Rot/Grün (Bedeutungsfarben) und nie Gold
 *          (HUD-Akzent, Kirchenstaat). Alpha jeder Region = Reichs-ID (der Shader erkennt daran Reichsgrenzen).
 * WARUM Stufen statt stufenlos: Fünf Stufen kann das Auge über die ganze Karte vergleichen; die genaue Zahl
 *          steht im Mauszeiger-Kästchen. Grenzen beim ersten Setzen aus den Quintilen, danach fest — sonst
 *          wechselt eine Region die Farbe, obwohl sich ihr Wert nicht geändert hat.
 */
import { hexZuRgb } from '../kern/farbe.js';
import { klemme, mische } from '../kern/mathe.js';

/**
 * Farbreihen je Wertefilter: hell (wenig) → kräftig (viel).
 * WARUM diese Töne (Testrunde 2): Petrol floss an Küsten ins Meer (ΔE 10), Weinbraun las sich wie „Gefahr“.
 * Moosgrün und Umbra liegen jede Stufe, auch gedämpft und geschummert, ≥ 31 ΔE vom Meer entfernt.
 */
const SKALEN = {
  einnahmen: { von: '#efe6d2', bis: '#46602a' }, // Pergament → Moosgrün
  ausgaben: { von: '#efe6d2', bis: '#654529' },  // Pergament → Umbra (ohne Rotstich, Farbton ≈ 65°)
};
export const WERTE_MODI = Object.keys(SKALEN);
const STUFEN = 5;
/** Fremde Regionen werden so stark zu diesem Grau gemischt, damit das eigene Reich hervortritt. */
const DAEMPFUNG = 0.5;
const DAEMPF_GRAU = hexZuRgb('#9c978d');
/**
 * Region ohne Wert (null): flaches, kühles Hellgrau.
 * WARUM kühl und etwas dunkler als Pergament: Im Ausgaben-Filter sind alle fremden Regionen null; die hellste
 * eigene Stufe (Pergament) muss sich davon klar abheben (ΔE ≈ 14 statt 8).
 */
const OHNE_WERT = hexZuRgb('#c4c2bd');
/** Farbe für Land ohne Reich (sollte nicht vorkommen; fällt dann als Grau auf). */
const OHNE_REICH = hexZuRgb('#8e8c80');
/** Helligkeitsstreuung der Regionen eines Reichs (±) im Filter Reiche, damit Nachbarregionen unterscheidbar sind. */
const REGION_STREUUNG = 0.08;
/**
 * Größe der Farbtabelle: ein Texel je Regions-ID (8 Bit im Rot-Kanal der Zell-Textur) → 256 Einträge. Der letzte
 * Eintrag (TABELLE_LEER) steht für „keine Region“ in der Zell-Textur und für „kein Reich“ im Alpha der Tabelle.
 * WARUM hier und exportiert: faerbung.js legt die Textur an, diese Datei füllt sie — beide meinen dieselbe Größe.
 */
export const TABELLE_GROESSE = 256;
export const TABELLE_LEER = TABELLE_GROESSE - 1;

/**
 * Stufengrenzen aus den Werten: vier Schwellen (Quintile) und das Maximum.
 * @param {(number|null)[]} werte @returns {{ schwellen: number[], max: number } | null} null = noch keine Spreizung
 */
export function stufenGrenzen(werte) {
  const w = werte.filter((v) => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
  if (w.length === 0 || w[w.length - 1] <= w[0]) return null;
  // Schwelle = letzter Wert des unteren Fünftels (zählt zur unteren Stufe) → 100 Werte verteilen sich 20/20/20/20/20.
  const quantil = (p) => w[Math.max(0, Math.ceil(p * w.length) - 1)];
  return { schwellen: [quantil(0.2), quantil(0.4), quantil(0.6), quantil(0.8)], max: w[w.length - 1] };
}

/** Neue Grenzen nötig? Ja, wenn es noch keine gibt oder ein Wert über dem bisherigen Maximum liegt. */
export function brauchtNeueGrenzen(werte, grenzen) {
  if (!grenzen) return true;
  for (const v of werte) if (v !== null && v > grenzen.max) return true;
  return false;
}

/** @returns {number} Stufe 0 … STUFEN−1 (ohne Grenzen: 0) */
export function stufeVon(wert, grenzen) {
  if (!grenzen) return 0;
  let s = 0;
  for (const g of grenzen.schwellen) if (wert > g) s++;
  return s;
}

/**
 * Die fünf Farben einer Skala, gleichmäßig in sRGB gemischt (wirkt gleichmäßiger als linear gemischt).
 * @param {'einnahmen'|'ausgaben'} modus @returns {number[][]} [[r, g, b], …] 0..255
 */
export function stufenFarben(modus) {
  const a = hexZuRgb(SKALEN[modus].von);
  const b = hexZuRgb(SKALEN[modus].bis);
  return Array.from({ length: STUFEN }, (_, i) => a.map((x, k) => Math.round(mische(x, b[k], i / (STUFEN - 1)))));
}

/**
 * Schreibt die Farbe jeder Region (RGBA, Index = Regions-ID) in `daten`.
 * @param {Uint8Array} daten TABELLE_GROESSE × 4 Byte
 * @param {{ modus: string, besitz: number[], reichRgb: number[][], spieler: number,
 *   werte: Record<string, (number|null)[]|null>, grenzen: Record<string, any>, farben: Record<string, number[][]> }} lage
 */
export function schreibeFarbtabelle(daten, lage) {
  const { modus, besitz, reichRgb, spieler } = lage;
  const wertModus = WERTE_MODI.includes(modus);
  const werte = wertModus ? lage.werte[modus] : null;
  for (let id = 0; id < besitz.length && id < TABELLE_LEER; id++) {
    const o = 4 * id;
    if (!wertModus) {
      const f = 1 + REGION_STREUUNG * ((((id * 37) % 17) / 8) - 1); // fest je Region, 1 ± Streuung
      setze(daten, o, reichRgb[besitz[id]] ?? OHNE_REICH, f, null, 0);
    } else {
      const w = werte ? werte[id] : null;
      if (w === null || w === undefined) setze(daten, o, OHNE_WERT, 1, null, 0);
      else {
        const farbe = lage.farben[modus][stufeVon(w, lage.grenzen[modus])];
        setze(daten, o, farbe, 1, DAEMPF_GRAU, besitz[id] === spieler ? 0 : DAEMPFUNG);
      }
    }
    daten[o + 3] = Math.min(TABELLE_LEER, besitz[id]);
  }
}

function setze(daten, o, rgb, faktor, grau, anteil) {
  for (let k = 0; k < 3; k++) {
    const v = grau ? mische(rgb[k], grau[k], anteil) : rgb[k] * faktor;
    daten[o + k] = klemme(Math.round(v), 0, 255);
  }
}
