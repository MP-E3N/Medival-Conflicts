/**
 * heere-bausteine.mjs — Grundbausteine der Heere (M2b) und Form der Abfragen: setzeOrt, neuesHeer, holdingAnZelle,
 *                       heerZelle, lagerHeer, schrittKosten(c, c), Reihenfolge der Gründe von MARSCHIEREN, Schlüssel.
 *
 * ZWECK:  Prüft die Bausteine, auf die sich Tick, Befehl und Abfragen verlassen (Protokoll Runde 4, Entscheidungen 1,
 *         2, 5, 6): genau ein Ort je Heer (der Setter wirft sonst und ändert nichts), EINE Regel „Holding an Zelle“,
 *         keine doppelte Zelle an einer Naht, die billigen Gründe in fester Reihenfolge vor der Suche, und kein
 *         Schlüssel `ziel` mehr (alte Leser sollen laut scheitern).
 * REGEL:  Reihenfolge je Paar: ein Befehl mit zwei Fehlern nennt den früheren. Den Spielstand ändern nur befehl() und
 *         tick(); Ausnahmen sind als MESSAUFBAU markiert.
 * DEBUG:  `node tests/heere-bausteine.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand, SPIELSTAND_VERSION } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { setzeOrt, neuesHeer, heerZelle, lagerHeer, holdingAnZelle } from '../src/sim/heere.js';
import { schrittKosten } from '../src/sim/wege.js';
import { marschVorschau, heerInfo, heereAnsicht, holdingAnZelle as holdingAnZelleAbfrage } from '../src/sim/abfragen-heere.js';
import { MARSCH, SCHAR_MANN } from '../data/heere.js';
import { pruefe, bericht } from './hilfen.mjs';
import { klon } from './wirtschaftslauf.mjs';

const MAX_TICKS = 100;
// Runde 6 (Entscheidung 10): Heer + schutzBis · heerInfo + belagert, zielBelagerung, schutzBis · heereAnsicht + feind,
// belagert · marschVorschau + belagern, belagerungTage, angreifen
const HEER_SCHLUESSEL = 'id,reich,staerke,region,lager,marsch,schutzBis';
const MARSCH_SCHLUESSEL = 'pfad,schritt,punkte,wegpunkte';
const INFO_SCHLUESSEL = 'id,reich,staerke,sold,lage,region,lager,zielZelle,zielHolding,wegpunkte,ankunftTag,tage,pfad,belagert,zielBelagerung,schutzBis';
const ANSICHT_SCHLUESSEL = 'id,reich,staerke,region,lager,zielZelle,weg,pfad,s0,s1,s2,halte,feind,belagert';
const VORSCHAU_SCHLUESSEL = 'grund,tage,ankunftTag,pfad,belagern,belagerungTage,angreifen';

const tStart = performance.now();
const karte = erstelleKarte();
const region = (n) => karte.regionen.find((r) => r.ort === n || r.name === n);
const PARIS = region('Paris');
const FR = PARIS.reich;
const MEER = karte.land.indexOf(0);
const mar = (reich, h, zelle, extra = {}) => ({ art: 'MARSCHIEREN', reich, heer: h, zelle, ...extra });
const schluessel = (o) => Object.keys(o).sort().join();
const sortiert = (liste) => liste.split(',').sort().join();
const wirft = (f) => { try { f(); return false; } catch { return true; } };

/** Eine eigene Feldzelle (Land, kein Hauptort) mit Gitterabstand `ab` zum Hauptort von r. @returns {number} */
function feld(r, ab) {
  const hx = r.zelle % karte.breite;
  const hy = Math.floor(r.zelle / karte.breite);
  for (let c = 0; c < karte.land.length; c++) {
    const d = Math.max(Math.abs((c % karte.breite) - hx), Math.abs(Math.floor(c / karte.breite) - hy));
    if (d === ab && karte.land[c] && karte.region[c] === r.id) return c;
  }
  return -1;
}

// ── setzeOrt, neuesHeer, heerZelle, lagerHeer ─────
function bausteine() {
  const z = neuerZustand(karte, FR);
  const h = z.heere.find((x) => x.region === PARIS.id);
  const f = feld(PARIS, 4);
  const marsch = { pfad: [PARIS.zelle, f], schritt: 0, punkte: 0, wegpunkte: [] };
  const vorher = JSON.stringify(h);
  const falsch = [[-1, -1, null], [PARIS.id, f, null], [PARIS.id, -1, marsch], [-1, f, marsch], [PARIS.id, f, marsch]];
  const geworfen = falsch.filter(([r, l, m]) => wirft(() => setzeOrt(h, r, l, m)));
  pruefe('setzeOrt wirft bei 0 und bei 2–3 Orten (5 Fälle) und ändert dabei nichts', geworfen.length === falsch.length &&
    JSON.stringify(h) === vorher, `${geworfen.length} von ${falsch.length} geworfen`);
  const richtig = [[PARIS.id, -1, null], [-1, f, null], [-1, -1, marsch]];
  pruefe('setzeOrt nimmt genau einen Ort (Garnison, Lager, Marsch)', richtig.every(([r, l, m]) => !wirft(() => setzeOrt(h, r, l, m)) &&
    h.region === r && h.lager === l && h.marsch === m));
  const k = klon(z);
  const n = k.heere.length;
  const id = k.naechsteHeerId;
  pruefe('neuesHeer ohne Ort wirft und legt nichts an (Liste und nächste ID unverändert)',
    wirft(() => neuesHeer(k, FR, SCHAR_MANN, -1, -1, null)) && k.heere.length === n && k.naechsteHeerId === id);
  const g = { id: 99, reich: FR, staerke: SCHAR_MANN, region: PARIS.id, lager: -1, marsch: null };
  const l = { ...g, region: -1, lager: f };
  const m = { ...g, region: -1, marsch: { pfad: [PARIS.zelle, f], schritt: 1, punkte: 0, wegpunkte: [] } };
  pruefe('heerZelle: Garnison = Hauptort-Zelle, Lager = Lagerzelle, Marsch = pfad[schritt]', heerZelle(karte, g) === PARIS.zelle &&
    heerZelle(karte, l) === f && heerZelle(karte, m) === f);
  setzeOrt(h, -1, f, null); // MESSAUFBAU: Heer ins Lager setzen, ohne zu marschieren
  pruefe('lagerHeer findet das Lager, nicht aber die Garnison auf der Hauptort-Zelle', lagerHeer(z, FR, f) === h &&
    lagerHeer(z, FR, PARIS.zelle) === undefined && lagerHeer(z, FR + 1, f) === undefined);
}

// ── holdingAnZelle, schrittKosten ─────
function regeln() {
  const alle = karte.regionen.filter((r) => holdingAnZelle(karte, r.zelle) === r.id);
  pruefe('holdingAnZelle: jeder Hauptort ergibt seine Region', karte.regionen.length > 0 && alle.length === karte.regionen.length,
    `${alle.length} von ${karte.regionen.length}`);
  let treffer = 0;
  let meer = 0;
  for (let c = 0; c < karte.land.length; c++) {
    if (holdingAnZelle(karte, c) < 0) continue;
    treffer++;
    if (!karte.land[c]) meer++;
  }
  pruefe('… und sonst keine Zelle (Feld und Meer −1)', treffer === karte.regionen.length && meer === 0, `${treffer} Treffer, ${meer} auf dem Meer`);
  const ungueltig = [-1, karte.land.length, 1.5, NaN, '5', null, undefined];
  pruefe('holdingAnZelle bei ungültiger Zelle: −1 (7 Fälle)', ungueltig.every((c) => holdingAnZelle(karte, c) === -1));
  pruefe('abfragen-heere.js gibt dieselbe Regel weiter (keine zweite Rechnung)', holdingAnZelleAbfrage === holdingAnZelle);
  const nachbar = PARIS.zelle + 1;
  pruefe('schrittKosten(c, c) wirft (Hauptort, Feld, Meer)', [PARIS.zelle, feld(PARIS, 4), MEER].every((c) => wirft(() => schrittKosten(karte, c, c))));
  const k = schrittKosten(karte, PARIS.zelle, nachbar);
  pruefe('Gegenfall: ein echter Nachbarschritt kostet ganze Meter > 0', Number.isInteger(k) && k > 0, `${k} m`);
  pruefe('schrittKosten wirft auch bei einer Zelle, die weder Nachbar noch Meerenge ist', wirft(() => schrittKosten(karte, PARIS.zelle, PARIS.zelle + 3)));
}

// ── Reihenfolge der Gründe (jeweils zwei Fehler auf einmal → der frühere gewinnt) ─────
function reihenfolge() {
  const z = neuerZustand(karte, FR);
  const h = z.heere.find((x) => x.region === PARIS.id);
  const fremdesHeer = z.heere.find((x) => x.reich !== FR);
  const fremdesLand = region('London').zelle;
  const f = feld(PARIS, 4);
  const B = feld(PARIS, 8);
  const unterwegs = klon(z);
  befehl(unterwegs, karte, mar(FR, h.id, B));
  const voll = klon(unterwegs);
  const kreis = [f, B, f, B, f, B, f];
  const gesetzt = kreis.filter((c) => befehl(voll, karte, mar(FR, h.id, c, { anhaengen: true })).ok).length;
  // MESSAUFBAU: Neukastilien (Binnenland in Spanien) gehört Frankreich → dorthin gibt es keinen Weg
  const insel = region('Neukastilien');
  const mitInsel = (zz) => { const k = klon(zz); k.besitz[insel.id] = FR; return k; };
  pruefe('Vorbereitung: voller Marsch (8 offene Halte), Neukastilien unerreichbar', gesetzt === MARSCH.hoechstWegpunkte - 1 &&
    befehlPruefen(mitInsel(z), karte, mar(FR, h.id, insel.zelle))?.code === 'KEIN_WEG');
  const faelle = [
    ['REICH vor HEER', z, mar(99, 999, f), 'REICH'],
    ['HEER vor ZELLE', z, mar(FR, 999, -1), 'HEER'],
    ['FREMD (Heer) vor ZELLE', z, mar(FR, fremdesHeer.id, -1), 'FREMD', 'Heer'],
    ['ZELLE vor ANZAHL', z, mar(FR, h.id, -1, { anzahl: 50 }), 'ZELLE'],
    ['ANZAHL (ungültig) vor MEER', z, mar(FR, h.id, MEER, { anzahl: 50 }), 'ANZAHL', 'Ungültig'],
    ['MEER vor FREMD (Land)', z, mar(FR, h.id, MEER), 'MEER'],
    ['FREMD (Land) vor ANZAHL im Marsch', unterwegs, mar(FR, h.id, fremdesLand, { anzahl: SCHAR_MANN }), 'FREMD', 'Land'],
    ['ANZAHL im Marsch vor SCHON_DA', unterwegs, mar(FR, h.id, B, { anzahl: SCHAR_MANN }), 'ANZAHL', 'Im Marsch'],
    ['SCHON_DA vor WEGPUNKTE (Strg aufs Endziel bei vollen Halten)', voll, mar(FR, h.id, f, { anhaengen: true }), 'SCHON_DA'],
    ['WEGPUNKTE vor KEIN_WEG (voll + unerreichbar)', mitInsel(voll), mar(FR, h.id, insel.zelle, { anhaengen: true }), 'WEGPUNKTE'],
  ];
  for (const [name, zz, b, code, wort = ''] of faelle) {
    const p = befehlPruefen(zz, karte, b);
    const v = marschVorschau(zz, karte, b);
    pruefe(`Reihenfolge ${name}`, p?.code === code && p.text.includes(wort) && v.grund?.code === code, p ? `${p.code} „${p.text}“` : 'erlaubt!');
  }
}

// ── Schlüssel: kein `ziel` mehr, Form v4 ─────
function formen() {
  const z = neuerZustand(karte, FR);
  const h = z.heere.find((x) => x.region === PARIS.id);
  const f = feld(PARIS, 4);
  const infos = [heerInfo(z, karte, h.id)];
  const v = marschVorschau(z, karte, mar(FR, h.id, f));
  befehl(z, karte, mar(FR, h.id, feld(PARIS, 8)));
  befehl(z, karte, mar(FR, h.id, f, { anhaengen: true }));
  infos.push(heerInfo(z, karte, h.id));
  const ansichtMarsch = heereAnsicht(z, karte);
  const json = JSON.stringify(z);
  for (let t = 0; t < MAX_TICKS && h.marsch; t++) tick(z, karte);
  infos.push(heerInfo(z, karte, h.id));
  pruefe('Vorbereitung: heerInfo stationiert, im Marsch und im Lager gesehen', infos.map((i) => i.lage).join() === 'stationiert,marsch,lager');
  pruefe('heerInfo hat genau die Schlüssel aus Entscheidung 6 (kein `ziel`)', infos.every((i) => schluessel(i) === sortiert(INFO_SCHLUESSEL) && !('ziel' in i)),
    infos.map(schluessel).join(' | '));
  const ansicht = [...ansichtMarsch, ...heereAnsicht(z, karte)];
  pruefe(`heereAnsicht hat genau { ${ANSICHT_SCHLUESSEL} } (kein ziel)`, ansicht.length > 0 &&
    ansicht.every((e) => schluessel(e) === sortiert(ANSICHT_SCHLUESSEL)), schluessel(ansicht[0]));
  pruefe(`marschVorschau hat genau { ${VORSCHAU_SCHLUESSEL} }`, schluessel(v) === sortiert(VORSCHAU_SCHLUESSEL), schluessel(v));
  const imMarsch = JSON.parse(json);
  const marsch = imMarsch.heere.find((x) => x.marsch).marsch;
  pruefe(`Spielstand v${SPIELSTAND_VERSION}: Heer { ${HEER_SCHLUESSEL} }, Marsch { ${MARSCH_SCHLUESSEL} }`, SPIELSTAND_VERSION === 5 &&
    imMarsch.version === 5 && imMarsch.heere.every((x) => schluessel(x) === sortiert(HEER_SCHLUESSEL)) && schluessel(marsch) === sortiert(MARSCH_SCHLUESSEL));
  pruefe('kein Schlüssel "ziel" irgendwo im Spielstand (mitten im Marsch mit Halt)', !json.includes('"ziel"') && marsch.wegpunkte.length === 1);
}

bausteine();
regeln();
reihenfolge();
formen();
console.log(`heere-bausteine: ${(performance.now() - tStart).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('heere-bausteine');
