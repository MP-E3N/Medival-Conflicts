/**
 * heerauswahl.mjs — Tests für src/heerauswahl.js (Projektleitung, ohne three): Mehrfachauswahl, Teilanzahl, ein Befehl
 *                   je Heer, Auswahl nach dem Abteilen, Drossel und Nachlauf der Vorschau, Strg, Meer, eigener
 *                   Standort, aufgegangene Heere aus der Auswahl nehmen.
 *
 * ZWECK:  heerauswahl.js mit der ECHTEN Simulation und einer Attrappe der Kartenansicht bedienen (waehleHeere,
 *         zeigeRoute, zeigeVorschau zählen nur mit und merken das letzte Argument) und eine falsche Uhr `jetzt` (ms)
 *         übergeben. Eine Vorschau-Suche = ein Aufruf von zeigeVorschau (vorschauRechnen ruft es genau einmal).
 * REGEL:  Runde 4, Entscheidungen 6 und 9 (Drossel, Nachlauf, neuer Tag/Befehl sofort; `anhaengen` = Strg UND Heer
 *         marschiert); Runde 5, Entscheidung 3 (heere sortiert ohne Doppelte, gewaehlt = erstes, ein Befehl je Heer,
 *         Teilanzahl nur bei genau einem eigenen stehenden Heer, nach dem Abteilen ist der Teil gewählt, pruefe()
 *         filtert). Neue Ansicht-Schnittstelle: zeigeRoute(heerId | −1), zeigeVorschau(zellen | null),
 *         waehleHeere(ids). Frankreich hat zu Beginn genau ein Heer (Paris, 700 Mann); das zweite entsteht durch
 *         Abteilen. Französische Burg: Brügge (Rouen gehört 1200 zu England).
 * DEBUG:  `node tests/heerauswahl.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl } from '../src/sim/befehle.js';
import { erstelleHeerauswahl, VORSCHAU_ABSTAND_MS } from '../src/heerauswahl.js';
import { SCHAR_MANN } from '../data/heere.js';
import { pruefe, bericht } from './hilfen.mjs';

const ABSTAND_MS = VORSCHAU_ABSTAND_MS;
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

/** Attrappe der Kartenansicht (neue Schnittstelle Runde 5): zählt Aufrufe und merkt das letzte Argument. */
function attrappe() {
  return {
    n: { waehle: 0, route: 0, vorschau: 0 }, gewaehlt: null, route: null, vorschau: null,
    waehleHeere(ids) { this.n.waehle++; this.gewaehlt = [...ids]; },
    zeigeRoute(id) { this.n.route++; this.route = id; },
    zeigeVorschau(zellen) { this.n.vorschau++; this.vorschau = zellen; },
  };
}

const z = neuerZustand(karte, FR);
const ansicht = attrappe();
const ha = erstelleHeerauswahl({ karte, zustand: z, ansicht });
const eigene = z.heere.filter((h) => h.reich === FR);
const heer = eigene[0];
const fremd = z.heere.find((h) => h.reich !== FR);
const S = heer.staerke;
const f1 = feld(PARIS, 4);
const f2 = feld(PARIS, 8);
const f3 = feld(region('Champagne'), 3);
const gleich = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
pruefe('Vorbereitung: ein französisches Heer in Paris (≥ 4 Scharen), Brügge französisch, drei Feldzellen',
  eigene.length === 1 && heer.region === PARIS.id && S >= 4 * SCHAR_MANN && fremd && z.besitz[BRUEGGE.id] === FR &&
  f1 >= 0 && f2 >= 0 && f3 >= 0, `${eigene.length} Heere, ${S} Mann`);

// ── Auswahl: sortiert, ohne Doppelte, gewaehlt = erstes ─────
pruefe('ohne Auswahl: befehlFuer null, befehleFuer [], gewaehlt −1', ha.befehlFuer(f1, false) === null &&
  ha.befehleFuer(f1, false).length === 0 && ha.gewaehlt === -1 && ha.heere.length === 0);
ha.waehle(heer.id);
pruefe('waehle: heere = [id], Karte bekommt [id]', gleich(ha.heere, [heer.id]) && ha.gewaehlt === heer.id &&
  gleich(ansicht.gewaehlt, [heer.id]));
ha.waehleListe([fremd.id, heer.id, fremd.id], false);
const ab = [Math.min(heer.id, fremd.id), Math.max(heer.id, fremd.id)];
pruefe('waehleListe: sortiert, ohne Doppelte, gewaehlt = kleinste ID, Karte bekommt dieselbe Liste',
  gleich(ha.heere, ab) && ha.gewaehlt === ab[0] && gleich(ansicht.gewaehlt, ab), JSON.stringify(ha.heere));
ha.waehle(fremd.id);
ha.waehleListe([heer.id], true);
pruefe('waehleListe mit hinzu: alte Auswahl bleibt', gleich(ha.heere, ab), JSON.stringify(ha.heere));
ha.waehleListe([heer.id], false);
pruefe('waehleListe ohne hinzu: ersetzt', gleich(ha.heere, [heer.id]));
ha.waehle(-1);
pruefe('waehle(−1): leer, Karte bekommt []', ha.heere.length === 0 && ha.gewaehlt === -1 && ansicht.gewaehlt.length === 0);

// ── Teilanzahl: nur bei genau einem eigenen stehenden Heer, ganze Scharen, 1 Schar … Stärke − 1 Schar ─────
ha.waehle(heer.id);
const teile = (n) => { ha.setzeTeilung(n); return ha.teilung; };
pruefe('setzeTeilung: auf ganze Scharen abgerundet (250 → 200)', teile(2.5 * SCHAR_MANN) === 2 * SCHAR_MANN, `${ha.teilung}`);
pruefe('setzeTeilung: höchstens Stärke − 1 Schar (Stärke → Stärke − 100, mehr → ebenso)', teile(S) === S - SCHAR_MANN &&
  teile(10 * S) === S - SCHAR_MANN, `${ha.teilung}`);
pruefe('setzeTeilung: unter einer Schar, 0 und negativ → 0', teile(SCHAR_MANN / 2) === 0 && teile(0) === 0 && teile(-SCHAR_MANN) === 0);
teile(2 * SCHAR_MANN);
const b1 = ha.befehleFuer(f1, false);
pruefe('befehleFuer bei einem Heer mit Teilung: ein Befehl mit anzahl', b1.length === 1 && b1[0].anzahl === 2 * SCHAR_MANN &&
  b1[0].heer === heer.id && b1[0].zelle === f1 && ha.befehlFuer(f1, false).anzahl === 2 * SCHAR_MANN, JSON.stringify(b1));
ha.waehle(heer.id);
pruefe('neue Auswahl setzt die Teilung zurück (auch dasselbe Heer)', ha.teilung === 0 && !('anzahl' in ha.befehlFuer(f1, false)));
ha.waehleListe([heer.id, fremd.id], false);
pruefe('setzeTeilung bei zwei Heeren → 0, Befehle ohne anzahl', teile(2 * SCHAR_MANN) === 0 &&
  ha.befehleFuer(f1, false).every((b) => !('anzahl' in b)));
ha.waehle(fremd.id);
pruefe('setzeTeilung bei fremdem Heer → 0', teile(2 * SCHAR_MANN) === 0);

// ── Ein Befehl je Heer ─────
ha.waehleListe([fremd.id, heer.id], false);
const bs = ha.befehleFuer(f1, true);
pruefe('befehleFuer: ein Befehl je Heer in ID-Reihenfolge, Strg → anhaengen, reich = Spieler', bs.length === 2 &&
  gleich(bs.map((b) => b.heer), ab) && bs.every((b) => b.art === 'MARSCHIEREN' && b.zelle === f1 && b.anhaengen === true &&
  b.reich === FR), JSON.stringify(bs));
pruefe('befehleFuer ohne Strg: ohne Schlüssel anhaengen; Zelle −1 → []', ha.befehleFuer(f1, false).every((b) => !('anhaengen' in b)) &&
  ha.befehleFuer(-1, true).length === 0);

// ── Drossel und Nachlauf (Hauptheer steht) ─────
ha.waehle(heer.id);
let t = 1000;
const m0 = ha.aktualisiere(-1, false, true, t);
pruefe('erstes Bild: Route für das Hauptheer (ID), ohne Zielzelle kein Hinweis', m0 === null && ansicht.route === heer.id);
const s0 = ansicht.n.vorschau;
const m1 = ha.aktualisiere(f1, false, false, t += ABSTAND_MS);
pruefe('Feld unter der Maus: Hinweis mit Lager-Ziel, Vorschau als Zellen bis zum Feld', m1 && m1.grund === null && m1.zelle === f1 &&
  m1.zielHolding === -1 && m1.tage > 0 && !m1.anhaengen && m1.anzahl === 0 && Array.isArray(ansicht.vorschau) &&
  ansicht.vorschau.length >= 2 && ansicht.vorschau.at(-1) === f1 && ansicht.vorschau.every(Number.isInteger) &&
  ansicht.n.vorschau === s0 + 1, JSON.stringify(m1));
pruefe('gleicher Schlüssel im nächsten Bild: gleiches Objekt, keine Suche', ha.aktualisiere(f1, false, false, t + 1) === m1 && ansicht.n.vorschau === s0 + 1);
const m2 = ha.aktualisiere(f2, false, false, t + 10);
const m3 = ha.aktualisiere(BRUEGGE.zelle, false, false, t + ABSTAND_MS - 1);
pruefe(`Drossel: zwei Zellwechsel innerhalb von ${ABSTAND_MS} ms → keine weitere Suche`, m2 === m1 && m3 === m1 &&
  ansicht.n.vorschau === s0 + 1, `${ansicht.n.vorschau - s0} Suchen`);
const m4 = ha.aktualisiere(BRUEGGE.zelle, false, false, t += ABSTAND_MS);
pruefe(`Nachlauf: nach ${ABSTAND_MS} ms kommt die ausstehende Suche (Burg Brügge)`, m4 !== m1 && m4.zelle === BRUEGGE.zelle &&
  m4.zielHolding === BRUEGGE.id && ansicht.n.vorschau === s0 + 2, JSON.stringify(m4));
ha.setzeTeilung(2 * SCHAR_MANN);
const m4b = ha.aktualisiere(BRUEGGE.zelle, false, false, t += ABSTAND_MS);
pruefe('neue Teilanzahl: neue Suche, Hinweis trägt anzahl', m4b !== m4 && m4b.anzahl === 2 * SCHAR_MANN && ansicht.n.vorschau === s0 + 3);
ha.setzeTeilung(0);
const r0 = ansicht.n.route;
const m5 = ha.aktualisiere(f2, false, true, t + 1);
pruefe('veraltet (nach einem Befehl): Suche sofort an der Drossel vorbei, Route neu', m5 !== m4b && m5.zelle === f2 &&
  m5.anzahl === 0 && ansicht.n.vorschau === s0 + 4 && ansicht.n.route === r0 + 1);
tick(z, karte);
const m6 = ha.aktualisiere(f2, false, false, t + 2);
pruefe('neuer Spieltag: Suche sofort, Route neu', m6 !== m5 && ansicht.n.vorschau === s0 + 5 && ansicht.n.route === r0 + 2);
t += ABSTAND_MS;

// ── Strg, Meer, eigener Standort ─────
const ms = ha.aktualisiere(f2, true, false, t += ABSTAND_MS);
pruefe('Strg bei stehendem Heer: anhaengen false (gewöhnlicher Marsch)', ms && ms.grund === null && ms.anhaengen === false);
const mm = ha.aktualisiere(MEER, false, false, t += ABSTAND_MS);
pruefe('Meer: region −1, grund MEER, keine Vorschau-Linie', mm && mm.region === -1 && mm.grund?.code === 'MEER' && ansicht.vorschau === null,
  JSON.stringify(mm));
const mh = ha.aktualisiere(PARIS.zelle, false, false, t += ABSTAND_MS);
pruefe('eigener Standort: kein Hinweis (SCHON_DA), keine Vorschau-Linie', mh === null && ansicht.vorschau === null);

// ── Abteilen über nachBefehl: der neue Teil ist gewählt ─────
ha.setzeTeilung(2 * SCHAR_MANN);
const bt = ha.befehleFuer(f1, false)[0];
const et = befehl(z, karte, bt);
ha.nachBefehl(bt, et);
const teil = et.heer;
pruefe('nach dem Abteilen: nur der neue Teil gewählt (Karte bekommt ihn), Teilung 0', et.ok && teil !== heer.id &&
  gleich(ha.heere, [teil]) && gleich(ansicht.gewaehlt, [teil]) && ha.teilung === 0 &&
  z.heere.find((h) => h.id === teil)?.staerke === 2 * SCHAR_MANN, JSON.stringify(et));
ha.waehle(heer.id);
ha.setzeTeilung(2 * SCHAR_MANN);
ha.nachBefehl({ art: 'MARSCHIEREN', reich: FR, heer: heer.id, zelle: f2, anzahl: 2 * SCHAR_MANN }, { ok: false, grund: { code: 'X', text: '' } });
pruefe('nachBefehl bei Ablehnung: Auswahl und Teilung bleiben', gleich(ha.heere, [heer.id]) && ha.teilung === 2 * SCHAR_MANN);
ha.nachBefehl({ art: 'MARSCHIEREN', reich: FR, heer: heer.id, zelle: f2 }, { ok: true, heer: heer.id });
pruefe('nachBefehl ganzes Heer: Auswahl bleibt, Teilung 0', gleich(ha.heere, [heer.id]) && ha.teilung === 0);
tick(z, karte);
pruefe('Teilung bei marschierendem Heer → 0', z.heere.find((h) => h.id === teil)?.marsch && (ha.waehle(teil), teile(SCHAR_MANN)) === 0);

// ── Strg im Marsch, dann pruefe(): aufgegangenes Heer fällt aus der Auswahl, das andere bleibt ─────
ha.waehle(teil);
const mS = ha.aktualisiere(f3, true, true, t += 1);
pruefe('Strg bei marschierendem Heer: anhaengen true', mS && mS.grund === null && mS.anhaengen === true, JSON.stringify(mS));
const zwei = ha.befehleFuer(f2, false);
ha.waehleListe([teil, heer.id], false);
const beide = ha.befehleFuer(f2, false);
const ergebnisse = beide.map((b) => befehl(z, karte, b));
pruefe('zwei Heere zum selben Feld: zwei Befehle, beide ok, eigene IDs zurück', zwei.length === 1 && beide.length === 2 &&
  ergebnisse.every((e, i) => e.ok && e.heer === beide[i].heer), JSON.stringify(ergebnisse));
for (let k = 0; k < MAX_TICKS && z.heere.some((h) => h.marsch); k++) tick(z, karte);
const uebrig = [heer.id, teil].filter((id) => z.heere.some((h) => h.id === id));
ha.pruefe();
pruefe('pruefe(): aufgegangenes Heer fällt heraus, das übrige bleibt gewählt (Karte bekommt es)', uebrig.length === 1 &&
  gleich(ha.heere, uebrig) && gleich(ansicht.gewaehlt, uebrig), `übrig ${uebrig}, Auswahl ${ha.heere}`);
const nWaehle = ansicht.n.waehle;
ha.pruefe();
pruefe('pruefe() ohne Änderung: keine neue Meldung an die Karte', ansicht.n.waehle === nWaehle && gleich(ha.heere, uebrig));

bericht('heerauswahl');
