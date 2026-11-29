/**
 * invarianten.mjs — gemeinsame Lauf-Invarianten für heerlauf.mjs, feldlauf.mjs und krieglanglauf.mjs (keine eigenen
 *                   Tests, steht NICHT in alle.mjs).
 *
 * ZWECK:   Ab M3 heißt die Orts-Invariante „Ort begehbar“ statt „eigenes Land“ (Feindesland ist im Krieg erlaubt), dazu
 *          „Garnison nur in eigener Holding“. Dazu die Kriegs-Invarianten (Kriegsstand, Belagerung, Meldungen).
 * LIEFERT: begehbarImTest(z, karte, reich) → (zelle) => boolean · ortFehler(z, karte, heer, geht) → Text | null
 *          kriegsFehler(z, karte) → Text[]
 * REGEL:   Die Begehbarkeit rechnet der Test SELBST aus zustand.kriege und zustand.besitz (Meer immer; eigenes Land;
 *          Land eines Kriegsgegners außer seiner Hauptort-Zelle) — nicht über gehtFuer/begehbareRegionen der Sim.
 *          WARUM: Mit der Regel der Sim wäre die Invariante zirkulär; ein Fehler in begehbareRegionen (z. B. Land
 *          Dritter offen) machte Wegsuche UND Prüfung gleich falsch und bliebe grün.
 */
import { belagerungsZelle } from '../src/sim/krieg.js';
import { MELDUNGEN } from '../data/krieg.js';
import { SCHAR_MANN } from '../data/heere.js';

/**
 * Verlustkonto einer Belagerung (Runde 7, v6): Promille einer Schar, nach jedem Tag 0…999 — ab 1000 fällt eine Schar.
 * WARUM eigene Zahl statt PROMILLE aus belagerung.js: dort nicht exportiert, und die Prüfung soll die Regel selbst kennen.
 */
const KONTO_GRENZE = 1000;

/** @returns {(c: number) => boolean} darf ein Heer von `reich` auf Zelle c stehen bzw. durch sie ziehen? */
export function begehbarImTest(z, karte, reich) {
  const feind = new Set();
  for (const k of z.kriege) {
    if (k.a === reich) feind.add(k.b);
    if (k.b === reich) feind.add(k.a);
  }
  return (c) => {
    if (!karte.land[c]) return true;
    const r = karte.region[c];
    const b = z.besitz[r];
    return b === reich || (feind.has(b) && karte.regionen[r].zelle !== c);
  };
}

/**
 * Ort eines Heers: genau ein Ort; Garnison nur in eigener Holding; Lager auf Land, nie auf einem Hauptort, begehbar;
 * Marsch: jede Zelle ab der aktuellen begehbar, Ziel auf Land.
 * @param {(c: number) => boolean} geht aus begehbarImTest für das Reich des Heers
 * @returns {string|null} Fehlertext oder null
 */
export function ortFehler(z, karte, h, geht) {
  const n = (h.region >= 0 ? 1 : 0) + (h.lager >= 0 ? 1 : 0) + (h.marsch ? 1 : 0);
  if (n !== 1) return `${n} Orte`;
  if (h.region >= 0) return z.besitz[h.region] === h.reich ? null : 'Garnison nicht in eigener Holding';
  if (h.lager >= 0) {
    if (!karte.land[h.lager]) return 'Lager auf dem Meer';
    if (karte.regionen[karte.region[h.lager]].zelle === h.lager) return 'Lager auf einem Hauptort';
    return geht(h.lager) ? null : 'Lager auf nicht begehbarem Land';
  }
  const { pfad, schritt } = h.marsch;
  if (!karte.land[pfad[pfad.length - 1]]) return 'Ziel auf dem Meer';
  for (let i = schritt; i < pfad.length; i++) if (!geht(pfad[i])) return `Marsch über nicht begehbares Land (Zelle ${pfad[i]})`;
  return null;
}

/** Alle Orts-Fehler eines Tages. @param {(t: string) => void} notiere */
export function pruefeOrte(z, karte, notiere) {
  const geht = new Map();
  for (const h of z.heere) {
    if (!geht.has(h.reich)) geht.set(h.reich, begehbarImTest(z, karte, h.reich));
    const f = ortFehler(z, karte, h, geht.get(h.reich));
    if (f) notiere(`Tag ${z.tag} Heer ${h.id}: ${f}`);
  }
}

/**
 * Kriegsstand, Belagerungen (mit Belagerer am Tagesende, Verlustkonten 0…999, Verlustsummen in Scharen),
 * Eingliederungen, Hauptstädte, höchstens ein Lager je Reich und Zelle, Meldungen nach einem Tick.
 * @returns {string[]} Fehlertexte
 */
export function kriegsFehler(z, karte) {
  const f = [];
  const krieg = (a, b) => z.kriege.some((k) => k.a === Math.min(a, b) && k.b === Math.max(a, b));
  z.kriege.forEach((k, i) => {
    const v = z.kriege[i - 1];
    if (!(k.a < k.b) || (v && !(v.a < k.a || (v.a === k.a && v.b < k.b)))) f.push(`kriege unsortiert/doppelt bei ${k.a}-${k.b}`);
    if (z.waffenruhe.some((w) => w.a === k.a && w.b === k.b && w.bisTag > z.tag)) f.push(`Krieg ${k.a}-${k.b} in Waffenruhe`);
  });
  z.holdings.forEach((h, r) => {
    const b = h.belagerung;
    if (b) {
      if (!krieg(b.reich, z.besitz[r])) f.push(`Belagerung ${r} ohne Krieg`);
      if (!(b.startTag <= z.tag && z.tag < b.fertigTag)) f.push(`Belagerung ${r}: Tag ${z.tag} außerhalb ${b.startTag}…${b.fertigTag}`);
      if (!z.heere.some((x) => x.reich === b.reich && x.lager === belagerungsZelle(karte, r))) f.push(`Belagerung ${r} ohne Belagerer`);
      for (const k of ['kontoBelagerer', 'kontoGarnison']) {
        if (!(b[k] >= 0 && b[k] < KONTO_GRENZE)) f.push(`Belagerung ${r}: ${k} ${b[k]} außerhalb 0…${KONTO_GRENZE - 1}`);
      }
      for (const k of ['verlustBelagerer', 'verlustGarnison']) {
        if (!(Number.isInteger(b[k]) && b[k] >= 0 && b[k] % SCHAR_MANN === 0)) f.push(`Belagerung ${r}: ${k} ${b[k]} keine Scharen`);
      }
    }
    const e = h.eingliederung;
    if (e && !(e.abTag <= z.tag && z.tag < e.vollTag)) f.push(`Eingliederung ${r}: Tag ${z.tag} außerhalb ${e.abTag}…${e.vollTag}`);
  });
  z.reiche.forEach((k, reich) => {
    const land = z.besitz.includes(reich);
    if (land ? z.besitz[k.hauptstadt] !== reich : k.hauptstadt !== -1) f.push(`Reich ${reich}: Hauptstadt ${k.hauptstadt}`);
    if (!land && z.heere.some((h) => h.reich === reich)) f.push(`Reich ${reich} ohne Land hat Heere`);
  });
  const lager = new Set();
  for (const h of z.heere) {
    if (h.lager < 0) continue;
    const schluessel = `${h.reich}/${h.lager}`;
    if (lager.has(schluessel)) f.push(`Reich ${h.reich}: zwei Lager auf Zelle ${h.lager}`);
    lager.add(schluessel);
  }
  const nr = z.meldungen.map((m) => m.nr);
  if (nr.length > MELDUNGEN.hoechstens || nr.some((x, i) => i > 0 && x !== nr[i - 1] + 1) || (nr.length && nr.at(-1) !== z.naechsteMeldungNr - 1)) {
    f.push(`Meldungen: ${nr.length} Stück, Nummern ${nr.slice(-3)} / nächste ${z.naechsteMeldungNr}`);
  }
  return f;
}
