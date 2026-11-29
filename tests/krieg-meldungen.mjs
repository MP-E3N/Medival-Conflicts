/**
 * krieg-meldungen.mjs — Tests Runde 7 (Sim): wen eine Meldung betrifft, Rückzug als Sim-Feld, monatText im Kalender.
 *
 * ZWECK:  Entscheidungen 4, 5 und 10: meldungBetrifft liest nur die Reichsfelder der Meldung (nie den Besitz von
 *         heute); jedes Feld, das ein melde()-Aufruf in src/sim schreibt, ist als Reichsfeld oder als anderes Feld
 *         eingeordnet; BELAGERUNG_AUF nennt den Besitzer; heerInfo.rueckzug = aufRueckzug; monatText „Mai 1201“.
 * REGEL:  Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert.
 * DEBUG:  `node tests/krieg-meldungen.mjs`
 */
import { readdirSync, readFileSync } from 'node:fs';
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { heerInfo } from '../src/sim/abfragen-heere.js';
import { neuesHeer } from '../src/sim/heere.js';
import { aufRueckzug } from '../src/sim/schlacht.js';
import { REICHS_FELDER, meldungBetrifft } from '../src/sim/meldungen.js';
import { monatText } from '../src/sim/kalender.js';
import { TAGE_PRO_MONAT, MONATE } from '../data/zeit.js';
import { SCHAR_MANN } from '../data/heere.js';
import { pruefe, bericht } from './hilfen.mjs';
import { messGold } from './wirtschaftslauf.mjs';

const t0 = performance.now();

// ── 1. Jedes Feld aus melde()-Aufrufen ist eingeordnet; jedes Reichsfeld kommt vor ─────

/** Felder, die KEIN Reich nennen (IDs anderer Dinge, Zahlen, Wahrheitswerte). Neues Feld → hier oder in REICHS_FELDER. */
const ANDERE_FELDER = ['region', 'heer', 'siegerHeer', 'verliererHeer', 'zelle', 'fertigTag', 'erfolg', 'angreiferVerlust',
  'verteidigerVerlust', 'aufgeloest', 'siegerVerlust', 'verliererVerlust'];

/** Text zwischen der Klammer an `auf` und ihrem Gegenstück (ohne die Klammern). */
function inKlammern(text, auf) {
  let tiefe = 0;
  for (let i = auf; i < text.length; i++) {
    if (text[i] === '{') tiefe++;
    else if (text[i] === '}' && --tiefe === 0) return text.slice(auf + 1, i);
  }
  throw new Error('Klammer ohne Gegenstück');
}

/** Schlüssel eines Objekt-Literals (oberste Ebene); `...name` → Schlüssel von `const name = { … }` derselben Datei. */
function schluessel(text, inhalt) {
  const teile = [];
  let tiefe = 0, start = 0;
  for (let i = 0; i <= inhalt.length; i++) {
    const c = inhalt[i];
    if (c === '{' || c === '(' || c === '[') tiefe++;
    else if (c === '}' || c === ')' || c === ']') tiefe--;
    else if ((c === ',' || i === inhalt.length) && tiefe === 0) { teile.push(inhalt.slice(start, i).trim()); start = i + 1; }
  }
  return teile.filter(Boolean).flatMap((t) => {
    if (!t.startsWith('...')) return [t.split(':')[0].trim()];
    const name = t.slice(3).trim();
    const at = text.indexOf(`const ${name} = {`);
    return schluessel(text, inKlammern(text, text.indexOf('{', at)));
  });
}

const SIM = new URL('../src/sim/', import.meta.url);
const gefunden = new Map(); // Feld → Dateien
let aufrufe = 0;
for (const datei of readdirSync(SIM).filter((d) => d.endsWith('.js') && d !== 'meldungen.js')) {
  const text = readFileSync(new URL(datei, SIM), 'utf8');
  for (let at = text.indexOf("melde(zustand, '"); at >= 0; at = text.indexOf("melde(zustand, '", at + 1)) {
    aufrufe++;
    for (const k of schluessel(text, inKlammern(text, text.indexOf('{', at)))) {
      gefunden.set(k, [...(gefunden.get(k) ?? []), datei]);
    }
  }
}
const unbekannt = [...gefunden.keys()].filter((k) => !REICHS_FELDER.includes(k) && !ANDERE_FELDER.includes(k));
const ungenutzt = REICHS_FELDER.filter((k) => !gefunden.has(k));
pruefe(`alle ${aufrufe} melde()-Aufrufe: jedes Feld ist Reichsfeld oder eingeordnet, jedes Reichsfeld kommt vor`,
  aufrufe >= 12 && unbekannt.length === 0 && ungenutzt.length === 0,
  `unbekannt: ${unbekannt.map((k) => `${k} (${gefunden.get(k)})`).join(', ')} · ungenutzt: ${ungenutzt.join(', ')}`);

// ── 2. meldungBetrifft: nur die genannten Reiche, nie der Besitz von heute ─────
const karte = erstelleKarte();
const reich = (s) => karte.reiche.find((r) => r.schluessel === s).id;
const FR = reich('frankreich');
const EN = reich('england');
const NORMANDIE = karte.regionen.find((r) => r.name === 'Normandie');
/** So viele Startwerte probiert der Rückzugs-Test, bis ein Sturm scheitert (bei etwa 50 % reichen wenige). */
const STARTWERTE = 20;
{
  const z = neuerZustand(karte, FR);
  const fremd = { nr: 1, tag: 0, art: 'HEIMKEHR', heer: 0, reich: EN, region: z.reiche[FR].hauptstadt };
  pruefe('Region gehört Frankreich, Meldung nennt nur England → betrifft Frankreich nicht (kein Besitz von heute)',
    meldungBetrifft(z, fremd, EN) && !meldungBetrifft(z, fremd, FR));
}

/** Frankreich im Krieg mit England belagert die Normandie (Garnison `g` Mann) mit `anzahl` Mann. */
function belagere(anzahl, g, startwert = 1) {
  const z = neuerZustand(karte, FR, startwert);
  messGold(z, FR, 100000); // MESSAUFBAU: keine Desertion
  messGold(z, EN, 100000);
  if (g > 0) neuesHeer(z, EN, g, NORMANDIE.id, -1, null); // MESSAUFBAU: Garnison der Normandie
  befehl(z, karte, { art: 'KRIEG_ERKLAEREN', reich: FR, gegner: EN });
  const paris = z.heere.find((h) => h.region === z.reiche[FR].hauptstadt);
  const r = befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: paris.id, zelle: NORMANDIE.zelle, anzahl: SCHAR_MANN });
  for (let t = 0; t < 100 && !z.holdings[NORMANDIE.id].belagerung; t++) tick(z, karte);
  z.heere.find((h) => h.id === r.heer).staerke = anzahl; // MESSAUFBAU: Stärke des Belagerers am ersten Tag
  return { z, heer: r.heer };
}
{
  const { z, heer } = belagere(SCHAR_MANN, 0);
  befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer, zelle: karte.regionen[z.reiche[FR].hauptstadt].zelle });
  tick(z, karte);
  const auf = z.meldungen.filter((m) => m.art === 'BELAGERUNG_AUF' && m.region === NORMANDIE.id);
  pruefe('Abzug: BELAGERUNG_AUF nennt den Besitzer als verteidiger und betrifft beide Reiche, kein drittes',
    auf.length === 1 && auf[0].verteidiger === EN && meldungBetrifft(z, auf[0], FR) && meldungBetrifft(z, auf[0], EN)
    && !meldungBetrifft(z, auf[0], reich('kastilien')), JSON.stringify(auf));
}

/**
 * Verlorener Sturm mit Rückzug: 1.500 Mann gegen 700 hinter Mauern (etwa ein Münzwurf) — erster Startwert, bei dem der
 * Sturm scheitert und das Heer sich zurückzieht (nicht aufgelöst). @returns {{ z: object|null, heer: number, tage: number }}
 */
function verlorenerSturm() {
  for (let startwert = 1; startwert <= STARTWERTE; startwert++) {
    const b = belagere(15 * SCHAR_MANN, 7 * SCHAR_MANN, startwert);
    let tage = 0;
    while (!b.z.meldungen.some((m) => m.art === 'STURM') && tage < 200) { tick(b.z, karte); tage++; }
    const sturm = b.z.meldungen.find((m) => m.art === 'STURM');
    if (sturm && !sturm.erfolg && !sturm.aufgeloest) return { ...b, tage };
  }
  return { z: null, heer: -1, tage: 0 };
}

// ── 3. Rückzug: aufRueckzug ist die Regel, heerInfo.rueckzug liefert sie ─────
{
  const marsch = { pfad: [1, 2], schritt: 0, punkte: 0, wegpunkte: [] };
  pruefe('aufRueckzug: im Marsch bis einschließlich schutzBis, danach nicht; stehend nie',
    aufRueckzug({ marsch, schutzBis: 10 }, 10) && !aufRueckzug({ marsch, schutzBis: 10 }, 11)
    && !aufRueckzug({ marsch: null, schutzBis: 10 }, 5) && !aufRueckzug({ marsch, schutzBis: -1 }, 0));
  const { z, heer, tage } = verlorenerSturm();
  const info = z ? heerInfo(z, karte, heer) : null;
  const vorbei = info ? info.schutzBis + 1 - z.tag : 0;
  for (let t = 0; t < vorbei; t++) tick(z, karte);
  const spaeter = z ? heerInfo(z, karte, heer) : null;
  pruefe('verlorener Sturm: heerInfo.rueckzug = true im Rückzug, false nach schutzBis (gleich aufRueckzug)',
    info?.rueckzug === true && info.lage === 'marsch' && (spaeter === null || spaeter.rueckzug === false),
    JSON.stringify({ tage, rueckzug: info?.rueckzug, schutzBis: info?.schutzBis, spaeter: spaeter?.rueckzug }));
}

// ── 3b. Umgelenkter Rückzug: Ankunft im Feldlager → nicht mehr auf dem Rückzug → kämpft (EINE Regel aufRueckzug) ─────
{
  const { z, heer } = verlorenerSturm();
  const h = z?.heere.find((x) => x.id === heer);
  const schutzBis = h ? h.schutzBis : -1;
  const von = h ? h.marsch.pfad[h.marsch.schritt] : -1;
  // Umlenken auf eine Nachbarzelle (Feldlager, ein Schritt); dort lagert ein englisches Heer
  const ziel = h ? [1, -1, karte.breite, -karte.breite].map((d) => von + d)
    .find((c) => befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer, zelle: c }).ok) : undefined;
  if (ziel !== undefined) neuesHeer(z, EN, 5 * SCHAR_MANN, -1, ziel, null); // MESSAUFBAU: Gegner im Lager am Ziel
  let tage = 0;
  while (h && z.heere.includes(h) && h.marsch && tage < 10) { tick(z, karte); tage++; }
  const angekommen = z ? z.tag : -1;
  const schlacht = z ? z.meldungen.filter((m) => m.art === 'SCHLACHT' && (m.siegerHeer === heer || m.verliererHeer === heer)) : [];
  pruefe('umgelenkter Rückzug: am Ankunftstag im Lager (vor schutzBis) kämpft das Heer, heerInfo.rueckzug = false',
    ziel !== undefined && angekommen <= schutzBis && schlacht.length === 1 && schlacht[0].tag === angekommen
    && heerInfo(z, karte, heer)?.rueckzug !== true,
    JSON.stringify({ ziel, angekommen, schutzBis, schlachten: schlacht.length }));
}

// ── 4. monatText im Kalender ─────
{
  const jahr = TAGE_PRO_MONAT * MONATE.length;
  pruefe('monatText (sim/kalender.js): Monat und Jahr', monatText(0) === 'Januar 1200'
    && monatText(jahr + 4 * TAGE_PRO_MONAT) === 'Mai 1201' && monatText(jahr - 1) === 'Dezember 1200');
}

console.log(`  krieg-meldungen: ${(performance.now() - t0).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('krieg-meldungen');
