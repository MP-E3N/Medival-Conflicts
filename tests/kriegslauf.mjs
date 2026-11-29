/**
 * kriegslauf.mjs — ein Node-Lauf durch M3: Krieg erklären → Marsch nach London → Schlacht → Belagerung → Sturm →
 *                  Einnahme → Eingliederung steigt → Frieden → Heimkehr; dazu Determinismus und KEIN_WEG-Zeit.
 *
 * ZWECK:  Beweist mit der ECHTEN Simulation (neuerZustand → befehl → tick), dass die Systeme aus Protokoll Runde 6
 *         zusammen laufen (Nutzerziel: „Krieg erklären, Regionen erobern; eine eroberte Region gehört sofort mir,
 *         bringt erst weniger Gold und wird über Monate eingegliedert; Frieden schließen“).
 * REGEL:  Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert. Geprüft werden
 *         Eigenschaften, keine festen Schlachtzahlen (Entscheidung 8). Angelegt von der Spielmechanik (Runde 6), die
 *         ausführlichen Tests baut der Prüfer.
 * DEBUG:  `node tests/kriegslauf.mjs` — gibt Tage und Meldungen aus
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { marschVorschau, heerInfo } from '../src/sim/abfragen-heere.js';
import { eingliederungInfo, belagerungInfo, meldungText, diplomatie } from '../src/sim/abfragen-krieg.js';
import { ertragPosten, einnahmenRegion } from '../src/sim/abfragen.js';
import { belagerungsZelle, begehbareRegionen } from '../src/sim/krieg.js';
import { pruefsumme } from '../src/kern/pruefsumme.js';
import { BELAGERUNG, KRIEG } from '../data/krieg.js';
import { SCHAR_MANN } from '../data/heere.js';
import { pruefe, bericht } from './hilfen.mjs';
import { klon } from './wirtschaftslauf.mjs';

const MAX_TAGE = 400;
const NACH_EINNAHME_TAGE = 90;
const STARTWERT = 4711;
/** MESSAUFBAU: so stark ist das französische Heer (sicherer Sturm auf London, 700 Mann hinter Mauern). */
const ANGREIFER_MANN = 5000;
const SPAEHER_MANN = 200;
const KEIN_WEG_GRENZE_MS = 2;
const KEIN_WEG_WIEDERHOLUNGEN = 20;
const summe = (z) => pruefsumme(JSON.stringify(z));

const karte = erstelleKarte();
const reich = (s) => karte.reiche.find((r) => r.schluessel === s).id;
const FR = reich('frankreich');
const EN = reich('england');
const region = (name) => karte.regionen.find((r) => r.name === name || r.ort === name).id;
const mar = (r, heer, zelle, mehr = {}) => ({ art: 'MARSCHIEREN', reich: r, heer, zelle, ...mehr });

/** Eine Feldzelle der Region (kein Hauptort, keine Belagerungszelle), die erste nach Zellnummer. */
function feldZelle(z, r) {
  for (let c = 0; c < karte.land.length; c++) {
    if (karte.land[c] && karte.region[c] === r && c !== karte.regionen[r].zelle && c !== belagerungsZelle(karte, r)) return c;
  }
  return -1;
}

/**
 * Der ganze Lauf. Gibt Spielstand und Beobachtungen zurück.
 * @param {number|null} rundlaufTag an diesem Tag JSON hin und zurück (−1 = nie)
 */
function lauf(rundlaufTag) {
  let z = neuerZustand(karte, FR, STARTWERT);
  const m = { tagEinnahme: -1, prozente: [], abzugGebucht: 0, vorschau: null, schlacht: null, belagerungTage: -1,
    postenTage: 0, abzugTage: 0, postenFalsch: [] };
  const london = z.reiche[EN].hauptstadt;
  const paris = z.reiche[FR].hauptstadt;
  const fr = z.heere.find((h) => h.region === paris);
  fr.staerke = ANGREIFER_MANN; // MESSAUFBAU: stark genug für einen sicheren Sturm
  befehl(z, karte, { art: 'KRIEG_ERKLAEREN', reich: FR, gegner: EN });
  // England stellt einen Späher vor seine Burg (Befehl für England, wie es ab M4 die KI täte) → Schlacht
  const en = z.heere.find((h) => h.region === london);
  befehl(z, karte, mar(EN, en.id, belagerungsZelle(karte, london), { anzahl: SPAEHER_MANN }));
  const b = mar(FR, fr.id, karte.regionen[london].zelle, { anzahl: ANGREIFER_MANN - SCHAR_MANN * 10 });
  m.garnison = z.heere.find((h) => h.region === london).staerke;
  m.vorschau = marschVorschau(z, karte, b);
  const angreifer = befehl(z, karte, b).heer;
  // Ein zweites Heer lagert im Feindesland (Wessex) — nach dem Frieden muss es heimkehren
  const wessex = region('Wessex');
  m.lagerHeer = befehl(z, karte, mar(FR, fr.id, feldZelle(z, wessex), { anzahl: SCHAR_MANN * 5 })).heer;
  for (let t = 0; t < MAX_TAGE && m.tagEinnahme < 0; t++) {
    if (z.tag === rundlaufTag) z = JSON.parse(JSON.stringify(z));
    tick(z, karte);
    if (!m.schlacht) m.schlacht = z.meldungen.find((x) => x.art === 'SCHLACHT') ?? null;
    const bel = belagerungInfo(z, karte, london);
    if (bel && m.belagerungTage < 0) {
      m.belagerungTage = bel.fertigTag - bel.startTag;
      m.belagerungStart = bel.startTag;
    }
    if (z.besitz[london] === FR) m.tagEinnahme = z.tag;
  }
  m.angreifer = angreifer;
  for (let t = 0; t < NACH_EINNAHME_TAGE; t++) {
    tick(z, karte);
    const e = eingliederungInfo(z, karte, london);
    if (e) m.prozente.push(e.prozent);
    m.abzugGebucht = Math.min(m.abzugGebucht, z.reiche[FR].buch.gesamt.eingliederung);
    // Lead-Abnahme Runde 6: einnahmenRegion = Σ ertragPosten an JEDEM Tag der Eingliederung, nicht nur am Ende
    const posten = ertragPosten(z, karte, london);
    m.postenTage++;
    if (posten.some((p) => p.art === 'eingliederung' && p.betrag < 0)) m.abzugTage++;
    if (einnahmenRegion(z, karte, london) !== posten.reduce((s, p) => s + p.betrag, 0) && m.postenFalsch.length < 5) m.postenFalsch.push(z.tag);
  }
  m.postenOk = m.postenTage === NACH_EINNAHME_TAGE && m.abzugTage > 0 && m.postenFalsch.length === 0;
  m.friedenGrund = diplomatie(z, karte, FR, EN).grundFrieden;
  m.frieden = befehl(z, karte, { art: 'FRIEDEN', reich: FR, gegner: EN });
  return { z, m, london, paris, wessex };
}

const A = lauf(-1);
const { z, m, london } = A;
console.log(`  Einnahme Tag ${m.tagEinnahme} · Meldungen: ${z.meldungen.map((x) => meldungText(z, karte, x)).slice(-8).join(' | ')}`);

pruefe('Vorschau auf Londons Burg: belagern = London, Tage bis zur Belagerungszelle, Belagerungsdauer',
  m.vorschau.grund === null && m.vorschau.belagern === london && m.vorschau.tage > 0
  && m.vorschau.belagerungTage === BELAGERUNG.grundTage + (m.garnison / SCHAR_MANN) * BELAGERUNG.tageJeSchar,
  JSON.stringify({ garnison: m.garnison, grund: m.vorschau.grund, belagern: m.vorschau.belagern, tage: m.vorschau.tage, bt: m.vorschau.belagerungTage }));
pruefe('Vorschau-Pfad endet auf der Belagerungszelle, nie auf der Hauptort-Zelle', m.vorschau.pfad?.at(-1) === belagerungsZelle(karte, london));
pruefe('Schlacht vor London: Frankreich siegt, der Späher löst sich auf', m.schlacht !== null && m.schlacht.sieger === FR
  && m.schlacht.verlierer === EN && m.schlacht.aufgeloest === true, JSON.stringify(m.schlacht));
pruefe('Belagerung beginnt am Ankunftstag der Vorschau und dauert wie vorhergesagt', m.belagerungTage === m.vorschau.belagerungTage
  && m.belagerungStart === m.vorschau.ankunftTag, `Tag ${m.belagerungStart}, ${m.belagerungTage} Tage`);
pruefe('London fällt an Frankreich', m.tagEinnahme > 0, `Tag ${m.tagEinnahme}`);
pruefe('Meldungen BELAGERUNG, STURM (erfolgreich), EINNAHME, HAUPTSTADT', ['BELAGERUNG', 'EINNAHME', 'HAUPTSTADT'].every((a) => z.meldungen.some((x) => x.art === a))
  && z.meldungen.some((x) => x.art === 'STURM' && x.erfolg));
pruefe('Englands Hauptstadt ist umgezogen', z.reiche[EN].hauptstadt >= 0 && z.reiche[EN].hauptstadt !== london && z.besitz[z.reiche[EN].hauptstadt] === EN);
pruefe('Das erobernde Heer steht als Garnison in London', heerInfo(z, karte, m.angreifer)?.region === london);
pruefe('Eingliederung steigt (Anteil nie fallend, von 30 % an, am Ende höher)', m.prozente.length > 0 && m.prozente[0] <= 31
  && m.prozente.every((p, i) => i === 0 || p >= m.prozente[i - 1]) && m.prozente.at(-1) > m.prozente[0], `${m.prozente[0]} → ${m.prozente.at(-1)} %`);
pruefe('Eingliederung wird gebucht (Minus im Kassenbuch) und einnahmenRegion = Σ ertragPosten', m.abzugGebucht < 0 && m.postenOk,
  `${m.abzugGebucht} Gold · ${m.postenTage} Tage geprüft, ${m.abzugTage} mit Abzug, falsch an Tag [${m.postenFalsch}]`);
pruefe(`Frieden frühestens nach ${KRIEG.friedenAbTage} Tagen, jetzt erlaubt und geschlossen`, m.friedenGrund === null && m.frieden.ok && z.kriege.length === 0);
const lagerHeer = heerInfo(z, karte, m.lagerHeer);
pruefe('Heimkehr: das Lager in Wessex steht danach in einer eigenen Holding', lagerHeer === null || (lagerHeer.lage === 'stationiert' && z.besitz[lagerHeer.region] === FR)
  && z.meldungen.some((x) => x.art === 'HEIMKEHR'), lagerHeer ? `Region ${lagerHeer.region}` : 'zusammengelegt');
const maskeFr = begehbareRegionen(z, FR);
// Lead-Abnahme Runde 6: .every erst nach der Anzahl (eine leere Liste wäre falsch grün); ein Marsch zählt nicht als ok
const heereFr = z.heere.filter((h) => h.reich === FR);
pruefe('Nach dem Frieden steht kein französisches Heer auf nicht begehbarem Land', heereFr.length >= 1 && heereFr.every((h) =>
  (h.region >= 0 ? z.besitz[h.region] === FR : h.lager >= 0 ? maskeFr[karte.region[h.lager]] === 1
    : h.marsch.pfad.slice(h.marsch.schritt).every((c) => !karte.land[c] || maskeFr[karte.region[c]] === 1))), `${heereFr.length} Heere`);
pruefe('London bleibt französisch (Status quo), mit Waffenruhe', z.besitz[london] === FR && z.waffenruhe.length === 1);

// ── Determinismus ─────
const B = lauf(-1);
const C = lauf(Math.max(1, Math.floor(m.tagEinnahme / 2)));
pruefe('gleicher Startwert → gleiche Prüfsumme (zwei Läufe)', summe(A.z) === summe(B.z));
pruefe('JSON-Rundlauf mitten in der Belagerung → gleiche Prüfsumme', summe(A.z) === summe(C.z));
pruefe('anderer Startwert → anderer Zufallsstand', neuerZustand(karte, FR, STARTWERT + 1).zufall.stand !== neuerZustand(karte, FR, STARTWERT).zufall.stand);

// ── KEIN_WEG nach der Vormerkung ─────
{
  const zk = neuerZustand(karte, FR);
  const bayern = reich('bayern');
  befehl(zk, karte, { art: 'KRIEG_ERKLAEREN', reich: FR, gegner: bayern });
  const heer = zk.heere.find((h) => h.reich === FR).id;
  const b = mar(FR, heer, karte.regionen[zk.reiche[bayern].hauptstadt].zelle);
  const kalt = performance.now();
  const erste = marschVorschau(klon(zk), karte, b);
  const kaltMs = performance.now() - kalt;
  const zeiten = [];
  for (let i = 0; i < KEIN_WEG_WIEDERHOLUNGEN; i++) {
    const t0 = performance.now();
    marschVorschau(zk, karte, b);
    zeiten.push(performance.now() - t0);
  }
  zeiten.sort((x, y) => x - y);
  const median = zeiten[zeiten.length >> 1];
  pruefe(`KEIN_WEG nach Bayern (unerreichbar) nach der Vormerkung < ${KEIN_WEG_GRENZE_MS} ms`, erste.grund?.code === 'KEIN_WEG' && median < KEIN_WEG_GRENZE_MS,
    `erste ${kaltMs.toFixed(1)} ms (mit Vormerkung), danach Median ${median.toFixed(3)} ms, max ${zeiten.at(-1).toFixed(3)} ms`);
}

bericht('kriegslauf');
