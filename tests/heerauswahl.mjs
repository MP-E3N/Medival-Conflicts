/**
 * heerauswahl.mjs — Tests für src/heerauswahl.js (Projektleitung, ohne three): Drossel, Nachlauf, Strg, Meer, eigener
 *                   Standort, Route mit Wegpunkten als Weltpunkte, Abwahl eines aufgegangenen Heers.
 *
 * ZWECK:  heerauswahl.js mit der ECHTEN Simulation und einer Attrappe der Kartenansicht bedienen (waehleHeer,
 *         zeigeRoute, zeigeVorschau zählen nur mit) und eine falsche Uhr `jetzt` (ms) übergeben.
 *         Eine Vorschau-Suche = ein Aufruf von zeigeVorschau (vorschauRechnen ruft es genau einmal je Rechnung).
 * REGEL:  Runde 4, Entscheidungen 6 und 9 (Drossel ≤ 1 Suche je 50 ms, Nachlauf, neuer Tag/Befehl sofort;
 *         `anhaengen` = Strg UND Heer marschiert). Zusatzauftrag der Lead-Abnahme (Soll). Französische Burg: Brügge
 *         (Rouen gehört 1200 zu England).
 * DEBUG:  `node tests/heerauswahl.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { heerInfo } from '../src/sim/abfragen-heere.js';
import { erstelleHeerauswahl } from '../src/heerauswahl.js';
import { SCHAR_MANN } from '../data/heere.js';
import { pruefe, bericht } from './hilfen.mjs';

/** ms: Abstand der Drossel in heerauswahl.js (VORSCHAU_ABSTAND_MS, dort nicht exportiert). */
const ABSTAND_MS = 50;
const MAX_TICKS = 100;

const karte = erstelleKarte();
const region = (n) => karte.regionen.find((r) => r.ort === n || r.name === n);
const PARIS = region('Paris');
const BRUEGGE = region('Brügge');
const FR = PARIS.reich;
const MEER = karte.land.indexOf(0);

/** Nächste Landzelle der Region mit mindestens `ab` Zellen Abstand zum Hauptort (freies Feld). */
function feld(r, ab) {
  const hx = r.zelle % karte.breite;
  const hy = Math.floor(r.zelle / karte.breite);
  let beste = -1;
  let bd = Infinity;
  for (let c = 0; c < karte.region.length; c++) {
    if (karte.region[c] !== r.id || c === r.zelle || !karte.land[c]) continue;
    const d = Math.hypot((c % karte.breite) - hx, Math.floor(c / karte.breite) - hy);
    if (d >= ab && d < bd) { beste = c; bd = d; }
  }
  return beste;
}

/** Attrappe der Kartenansicht: zählt Aufrufe und merkt das letzte Argument. */
function attrappe() {
  return {
    n: { waehle: 0, route: 0, vorschau: 0 }, gewaehlt: null, route: null, routeOpt: null, vorschau: null,
    waehleHeer(id) { this.n.waehle++; this.gewaehlt = id; },
    zeigeRoute(p, o) { this.n.route++; this.route = p; this.routeOpt = o ?? null; },
    zeigeVorschau(p) { this.n.vorschau++; this.vorschau = p; },
  };
}

const z = neuerZustand(karte, FR);
const ansicht = attrappe();
const ha = erstelleHeerauswahl({ karte, zustand: z, ansicht });
const heer = z.heere.find((h) => h.region === PARIS.id);
const f1 = feld(PARIS, 4);
const f2 = feld(PARIS, 8);
const f3 = feld(region('Champagne'), 3);
pruefe('Vorbereitung: Brügge ist französisch, drei Feldzellen', z.besitz[BRUEGGE.id] === FR && f1 >= 0 && f2 >= 0 && f3 >= 0);

// ── Befehl ─────
pruefe('ohne gewähltes Heer: befehlFuer null', ha.befehlFuer(f1, false) === null);
ha.waehle(heer.id);
pruefe('waehle meldet das Heer an die Karte', ansicht.gewaehlt === heer.id && ha.gewaehlt === heer.id);
const b0 = ha.befehlFuer(f1, false);
pruefe('befehlFuer ohne Strg: MARSCHIEREN ohne Schlüssel anhaengen', b0.art === 'MARSCHIEREN' && b0.reich === FR && b0.heer === heer.id &&
  b0.zelle === f1 && !('anhaengen' in b0));
pruefe('befehlFuer mit Strg: anhaengen true; Zelle −1: null', ha.befehlFuer(f1, true).anhaengen === true && ha.befehlFuer(-1, true) === null);

// ── Drossel und Nachlauf ─────
let t = 1000;
const m0 = ha.aktualisiere(-1, false, true, t);
pruefe('erstes Bild: Route gezeigt (steht → null), ohne Zielzelle kein Hinweis', m0 === null && ansicht.n.route === 1 && ansicht.route === null);
const s0 = ansicht.n.vorschau;
const m1 = ha.aktualisiere(f1, false, false, t += ABSTAND_MS);
pruefe('Feld unter der Maus: Hinweis mit Lager-Ziel (zielHolding −1), Vorschau-Linie gezeigt', m1 && m1.grund === null && m1.zelle === f1 &&
  m1.zielHolding === -1 && m1.tage > 0 && !m1.anhaengen && Array.isArray(ansicht.vorschau) && ansicht.vorschau.length >= 4 &&
  ansicht.n.vorschau === s0 + 1, JSON.stringify(m1));
pruefe('gleicher Schlüssel im nächsten Bild: gleiches Objekt, keine Suche', ha.aktualisiere(f1, false, false, t + 1) === m1 && ansicht.n.vorschau === s0 + 1);
const m2 = ha.aktualisiere(f2, false, false, t + 10);
const m3 = ha.aktualisiere(BRUEGGE.zelle, false, false, t + ABSTAND_MS - 1);
pruefe(`Drossel: zwei Zellwechsel innerhalb von ${ABSTAND_MS} ms → keine weitere Suche, dasselbe Objekt`, m2 === m1 && m3 === m1 &&
  ansicht.n.vorschau === s0 + 1, `${ansicht.n.vorschau - s0} Suchen`);
const m4 = ha.aktualisiere(BRUEGGE.zelle, false, false, t + ABSTAND_MS);
pruefe(`Nachlauf: nach ${ABSTAND_MS} ms kommt die ausstehende Suche (Burg Brügge)`, m4 !== m1 && m4.zelle === BRUEGGE.zelle &&
  m4.zielHolding === BRUEGGE.id && ansicht.n.vorschau === s0 + 2, JSON.stringify(m4));
t += ABSTAND_MS;
const r0 = ansicht.n.route;
const m5 = ha.aktualisiere(f2, false, true, t + 1);
pruefe('veraltet (nach einem Befehl): Suche sofort an der Drossel vorbei, Route neu', m5 !== m4 && m5.zelle === f2 &&
  ansicht.n.vorschau === s0 + 3 && ansicht.n.route === r0 + 1);
tick(z, karte);
const m6 = ha.aktualisiere(f2, false, false, t + 2);
pruefe('neuer Spieltag: Suche sofort, Route neu', m6 !== m5 && ansicht.n.vorschau === s0 + 4 && ansicht.n.route === r0 + 2);
t += ABSTAND_MS;

// ── Strg, Meer, eigener Standort ─────
const ms = ha.aktualisiere(f2, true, false, t += ABSTAND_MS);
pruefe('Strg bei stehendem Heer: anhaengen false (gewöhnlicher Marsch)', ms && ms.grund === null && ms.anhaengen === false);
const mm = ha.aktualisiere(MEER, false, false, t += ABSTAND_MS);
pruefe('Meer: region −1, grund MEER, keine Vorschau-Linie', mm && mm.region === -1 && mm.grund?.code === 'MEER' && ansicht.vorschau === null,
  JSON.stringify(mm));
const mh = ha.aktualisiere(PARIS.zelle, false, false, t += ABSTAND_MS);
pruefe('eigener Standort: kein Hinweis (SCHON_DA), keine Vorschau-Linie', mh === null && ansicht.vorschau === null);

// ── Marsch mit Wegpunkt: Strg im Marsch, Route mit Wegpunkten als Weltpunkte ─────
pruefe('Befehl aus befehlFuer: Marsch aufs Feld', befehl(z, karte, ha.befehlFuer(f1, false)).ok);
const mS = ha.aktualisiere(f3, true, true, t += 1);
pruefe('Strg bei marschierendem Heer: anhaengen true', mS && mS.grund === null && mS.anhaengen === true, JSON.stringify(mS));
pruefe('Strg-Befehl angehängt', befehl(z, karte, ha.befehlFuer(f3, true)).ok);
const info = heerInfo(z, karte, heer.id);
ha.aktualisiere(-1, false, true, t += 1);
const w = karte.zelleZuWelt(f1);
const wp = ansicht.routeOpt?.wegpunkte ?? [];
pruefe('Route: Wegpunkt als Weltpunkt (x, z) an zeigeRoute', wp.length === 2 && wp[0] === w.x && wp[1] === w.z, JSON.stringify(wp));
const ende = karte.zelleZuWelt(f3);
pruefe('Route: Punkte ab der zweiten Zelle des Rests bis zum Ziel', ansicht.route?.length === 2 * (info.pfad.length - 1) &&
  ansicht.route.at(-2) === ende.x && ansicht.route.at(-1) === ende.z, `${ansicht.route?.length} Zahlen, Pfad ${info.pfad.length}`);
pruefe('Vorschau-Tage = Marsch-Tage nach dem Strg-Befehl', info.tage === mS.tage, `${info.tage} / ${mS.tage}`);

// ── Abwahl: das gewählte Heer geht in einem anderen auf ─────
const n = z.naechsteHeerId;
befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: heer.id, zelle: PARIS.zelle });
for (let k = 0; k < MAX_TICKS && heer.marsch; k++) tick(z, karte);
befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: heer.id, zelle: f1, anzahl: SCHAR_MANN });
ha.waehle(n);
for (let k = 0; k < MAX_TICKS && z.heere.find((h) => h.id === n).marsch; k++) tick(z, karte);
befehl(z, karte, { art: 'MARSCHIEREN', reich: FR, heer: n, zelle: PARIS.zelle });
for (let k = 0; k < MAX_TICKS && z.heere.some((h) => h.id === n); k++) tick(z, karte);
ha.pruefe();
pruefe('pruefe(): aufgegangenes Heer wird abgewählt (gewaehlt −1, Karte bekommt −1)', !z.heere.some((h) => h.id === n) &&
  ha.gewaehlt === -1 && ansicht.gewaehlt === -1);

bericht('heerauswahl');
