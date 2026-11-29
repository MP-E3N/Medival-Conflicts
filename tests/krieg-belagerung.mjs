/**
 * krieg-belagerung.mjs — Tests M3 (Runde 6): Belagerung (Umlenkung, Dauer, Abzug, Entsatz, ohne Garnison, BELAGERT),
 *                        Einnahme und Eingliederung (jeden Tag), neue Hauptstadt, Vernichtung, Heimkehr nach Frieden.
 *
 * ZWECK:  Protokoll Runde 6, Aufgabe 6 (Prüfer), Entscheidungen 1, 4–7 mit der ECHTEN Sim (neuerZustand → befehl → tick).
 * REGEL:  Den Spielstand ändern nur befehl() und tick(); Ausnahmen sind als MESSAUFBAU markiert (Heer-Stärke für einen
 *         sicheren Sturm, Kaserne, laufende Ausbildung). Eigenschaften statt fester Zahlen (Entscheidung 8).
 * DEBUG:  `node tests/krieg-belagerung.mjs`
 */
import { erstelleKarte } from '../src/sim/karte/erzeugen.js';
import { neuerZustand } from '../src/sim/zustand.js';
import { tick } from '../src/sim/tick.js';
import { befehl, befehlPruefen } from '../src/sim/befehle.js';
import { marschVorschau, heerInfo } from '../src/sim/abfragen-heere.js';
import { belagerungInfo } from '../src/sim/abfragen-krieg.js';
import { einnahmenRegion, ertragPosten, eingliederungProzent, eingliederungAbzug } from '../src/sim/abfragen.js';
import { belagerungsZelle, belagerungsDauer, begehbareRegionen, FEIND } from '../src/sim/krieg.js';
import { zielVon } from '../src/sim/befehle-heere.js';
import { BELAGERUNG, EINGLIEDERUNG, KRIEG } from '../data/krieg.js';
import { SCHAR_MANN } from '../data/heere.js';
import { TAGE_PRO_MONAT } from '../data/zeit.js';
import { pruefe, bericht, feld } from './hilfen.mjs';
import { pruefeOrte } from './invarianten.mjs';

const t0 = performance.now();
const karte = erstelleKarte();
const reich = (s) => karte.reiche.find((r) => r.schluessel === s).id;
const regionNamens = (n) => karte.regionen.find((r) => r.name === n);
const FR = reich('frankreich');
const EN = reich('england');
const NORMANDIE = regionNamens('Normandie');
const LONDON = regionNamens('Middlesex');
const MAX_TAGE = 400;
const mar = (r, heer, zelle, mehr = {}) => ({ art: 'MARSCHIEREN', reich: r, heer, zelle, ...mehr });
const krieg = (z, a, b) => befehl(z, karte, { art: 'KRIEG_ERKLAEREN', reich: a, gegner: b });
const meldung = (z, art, f = () => true) => z.meldungen.filter((m) => m.art === art && f(m));
/** Tickt, bis fertig(z) gilt (höchstens MAX_TAGE). @returns {boolean} erreicht */
function tickeBis(z, fertig) {
  for (let t = 0; t < MAX_TAGE && !fertig(z); t++) tick(z, karte);
  return fertig(z);
}
const garnisonVon = (z, r) => z.heere.find((h) => h.region === r);

/** Frankreich im Krieg mit England; ein Teil des Pariser Heers zieht zur Burg der Normandie (Klick auf die Burg). */
function zurNormandie(startwert = 1, anzahl = 5 * SCHAR_MANN) {
  const z = neuerZustand(karte, FR, startwert);
  krieg(z, FR, EN);
  const paris = garnisonVon(z, z.reiche[FR].hauptstadt);
  const b = mar(FR, paris.id, NORMANDIE.zelle, { anzahl });
  const v = marschVorschau(z, karte, b);
  const r = befehl(z, karte, b);
  return { z, v, r, heer: r.heer };
}

// ── 1. Klick auf eine feindliche Burg → Belagerungszelle; Vorschau = Befehl ─────
{
  const { z, v, r, heer } = zurNormandie();
  const bz = belagerungsZelle(karte, NORMANDIE.id);
  const info = heerInfo(z, karte, heer);
  pruefe('Vorschau auf die Burg: Pfad endet auf der Belagerungszelle, belagern = Region, Dauer = belagerungsDauer',
    v.grund === null && v.pfad.at(-1) === bz && v.belagern === NORMANDIE.id && v.belagerungTage === belagerungsDauer(z, NORMANDIE.id),
    JSON.stringify({ grund: v.grund, belagern: v.belagern, tage: v.belagerungTage }));
  pruefe('Befehl = Vorschau: Ziel Belagerungszelle, gleicher ankunftTag, zielBelagerung = Region', r.ok && info.zielZelle === bz
    && info.ankunftTag === v.ankunftTag && info.zielBelagerung === NORMANDIE.id && !info.pfad.includes(NORMANDIE.zelle));
  // Wegpunkt auf der Burg (Strg): auch der Halt wird umgelenkt
  const anh = befehl(z, karte, mar(FR, heer, karte.regionen[z.reiche[EN].hauptstadt].zelle, { anhaengen: true }));
  const i2 = heerInfo(z, karte, heer);
  pruefe('Strg auf eine zweite Feindburg: Ziel deren Belagerungszelle, erster Halt bleibt die Belagerungszelle der Normandie',
    anh.ok && i2.zielZelle === belagerungsZelle(karte, LONDON.id) && i2.wegpunkte.join() === String(bz), JSON.stringify(i2.wegpunkte));
  // Alle Regionen: Feind → Belagerungszelle (Land, gleiche Region, gerader Nachbar), eigen/fremd → unverändert
  const alle = neuerZustand(karte, FR);
  for (const k of karte.reiche) if (k.id !== FR) krieg(alle, FR, k.id);
  const maske = begehbareRegionen(alle, FR);
  const f = [];
  for (const reg of karte.regionen) {
    const c = belagerungsZelle(karte, reg.id);
    const d = Math.abs(c - reg.zelle);
    if (!karte.land[c] || karte.region[c] !== reg.id || !(d === 1 || d === karte.breite)) f.push(`${reg.name}: Zelle ${c}`);
    const ziel = zielVon(karte, maske, reg.zelle);
    if (ziel !== (maske[reg.id] === FEIND ? c : reg.zelle)) f.push(`${reg.name}: zielVon ${ziel}`);
  }
  const neutral = zielVon(karte, begehbareRegionen(neuerZustand(karte, FR), FR), LONDON.zelle);
  pruefe('alle 100 Regionen: Belagerungszelle = gerader Land-Nachbar derselben Region; zielVon lenkt nur Feindburgen um',
    f.length === 0 && neutral === LONDON.zelle, f.slice(0, 3).join(' | '));
}

// ── 2. Dauer, ohne Garnison fällt die Burg kampflos ─────
{
  const { z, v, heer } = zurNormandie();
  const stand = z.zufall.stand;
  tickeBis(z, (x) => !!x.holdings[NORMANDIE.id].belagerung);
  const bel = z.holdings[NORMANDIE.id].belagerung;
  const dauer = bel.fertigTag - bel.startTag;
  pruefe('Belagerung beginnt am Ankunftstag, Dauer = belagerungsDauer = Grundtage (keine Garnison)', bel.startTag === v.ankunftTag
    && dauer === v.belagerungTage && dauer === BELAGERUNG.grundTage && heerInfo(z, karte, heer).belagert === NORMANDIE.id,
    `Tag ${bel.startTag}, ${dauer} Tage`);
  tickeBis(z, (x) => x.besitz[NORMANDIE.id] === FR);
  pruefe('ohne Garnison fällt sie genau am fertigTag, ohne Sturm und ohne Zufallszug', z.tag === bel.fertigTag
    && meldung(z, 'STURM').length === 0 && meldung(z, 'EINNAHME', (m) => m.region === NORMANDIE.id).length === 1 && z.zufall.stand === stand,
    `Tag ${z.tag}, fertig ${bel.fertigTag}`);
  // London mit Garnison: Dauer mit Tagen je Schar, Sturm am fertigTag
  const zl = neuerZustand(karte, FR, 3);
  krieg(zl, FR, EN);
  const paris = garnisonVon(zl, zl.reiche[FR].hauptstadt);
  paris.staerke = 6000; // MESSAUFBAU: sicherer Sturm
  const g = garnisonVon(zl, LONDON.id).staerke;
  befehl(zl, karte, mar(FR, paris.id, LONDON.zelle, { anzahl: 5000 }));
  tickeBis(zl, (x) => !!x.holdings[LONDON.id].belagerung);
  const bl = zl.holdings[LONDON.id].belagerung;
  const erwartet = Math.min(BELAGERUNG.hoechstTage, BELAGERUNG.grundTage + (g / SCHAR_MANN) * BELAGERUNG.tageJeSchar);
  pruefe('mit Garnison: Dauer = Grundtage + Tage je Schar (gedeckelt)', bl.fertigTag - bl.startTag === erwartet && erwartet > BELAGERUNG.grundTage,
    `${g} Mann → ${bl.fertigTag - bl.startTag} Tage`);
  tickeBis(zl, (x) => x.meldungen.some((m) => m.art === 'STURM'));
  pruefe('Sturm genau am fertigTag', meldung(zl, 'STURM')[0]?.tag === bl.fertigTag);
}

// ── 3. Abzug, Entsatz, BELAGERT ─────
{
  const { z, heer } = zurNormandie();
  z.holdings[NORMANDIE.id].gebaeude.push('kaserne'); // MESSAUFBAU: Kaserne für den AUSBILDEN-Fall
  const ausbilden = { art: 'AUSBILDEN', reich: EN, region: NORMANDIE.id, anzahl: SCHAR_MANN };
  const vorher = befehlPruefen(z, karte, ausbilden);
  tickeBis(z, (x) => !!x.holdings[NORMANDIE.id].belagerung);
  const g = befehlPruefen(z, karte, ausbilden);
  const bauen = befehlPruefen(z, karte, { art: 'BAUEN', reich: EN, region: NORMANDIE.id, gebaeude: 'gutshof' });
  pruefe('AUSBILDEN in der belagerten Holding → BELAGERT (vorher erlaubt), BAUEN bleibt erlaubt', vorher === null && g?.code === 'BELAGERT'
    && bauen === null, `${g?.code} · bauen ${bauen?.code ?? 'ok'}`);
  for (let t = 0; t < 5; t++) tick(z, karte);
  const r = befehl(z, karte, mar(FR, heer, feld(karte, regionNamens('Île-de-France'), 3)));
  tick(z, karte);
  pruefe('Abzug: der Belagerer zieht ab → Belagerung aufgehoben (BELAGERUNG_AUF), Burg bleibt englisch', r.ok
    && z.holdings[NORMANDIE.id].belagerung === null && meldung(z, 'BELAGERUNG_AUF', (m) => m.region === NORMANDIE.id).length === 1
    && z.besitz[NORMANDIE.id] === EN && belagerungInfo(z, karte, NORMANDIE.id) === null);
}
{
  const { z, heer } = zurNormandie(5, 3 * SCHAR_MANN);
  tickeBis(z, (x) => !!x.holdings[NORMANDIE.id].belagerung);
  const london = garnisonVon(z, LONDON.id);
  london.staerke = 4000; // MESSAUFBAU: Entsatz sicher stärker
  const r = befehl(z, karte, mar(EN, london.id, belagerungsZelle(karte, NORMANDIE.id), { anzahl: 3000 }));
  tickeBis(z, (x) => x.meldungen.some((m) => m.art === 'SCHLACHT') || x.besitz[NORMANDIE.id] === FR);
  const s = meldung(z, 'SCHLACHT')[0];
  pruefe('Entsatz: das englische Heer kämpft gegen die Belagerer, bevor die Burg fällt', r.ok && !!s && z.besitz[NORMANDIE.id] === EN
    && (s.siegerHeer === heer || s.verliererHeer === heer), s ? `Tag ${s.tag}, Sieger ${s.sieger}` : 'keine Schlacht');
  pruefe('Entsatz siegt → Belagerung am selben Tag aufgehoben', s?.sieger === EN && z.holdings[NORMANDIE.id].belagerung === null
    && meldung(z, 'BELAGERUNG_AUF', (m) => m.tag === s.tag).length === 1);
}

// ── 4. Einnahme, Eingliederung jeden Tag, Bau/Ausbildung verfallen ─────
{
  const { z, heer } = zurNormandie();
  tickeBis(z, (x) => !!x.holdings[NORMANDIE.id].belagerung);
  const bauOk = befehl(z, karte, { art: 'BAUEN', reich: EN, region: NORMANDIE.id, gebaeude: 'gutshof' }).ok;
  const fertig = z.holdings[NORMANDIE.id].belagerung.fertigTag;
  tickeBis(z, (x) => x.tag === fertig - 1);
  z.holdings[NORMANDIE.id].ausbildung = { anzahl: SCHAR_MANN, startTag: z.tag, fertigTag: z.tag + 30 }; // MESSAUFBAU
  tick(z, karte);
  const h = z.holdings[NORMANDIE.id];
  pruefe('Einnahme: Besitz sofort französisch, laufender Bau und Ausbildung verfallen, Eroberer ist Garnison', z.besitz[NORMANDIE.id] === FR
    && bauOk && h.bau === null && h.ausbildung === null && heerInfo(z, karte, heer)?.region === NORMANDIE.id
    && h.eingliederung?.abTag === z.tag && h.eingliederung.vollTag === z.tag + EINGLIEDERUNG.tage);
  const f = []; let tage = 0; let abzugTage = 0; let buchungen = 0; const prozente = [];
  while (z.holdings[NORMANDIE.id].eingliederung) {
    const p = eingliederungProzent(z, NORMANDIE.id);
    prozente.push(p);
    const posten = ertragPosten(z, karte, NORMANDIE.id);
    const abzug = eingliederungAbzug(z, karte, NORMANDIE.id);
    tage++;
    if (abzug > 0) abzugTage++;
    if (einnahmenRegion(z, karte, NORMANDIE.id) !== posten.reduce((s, x) => s + x.betrag, 0)) f.push(`Tag ${z.tag}: Σ Posten`);
    if (abzug !== -(posten.find((x) => x.art === 'eingliederung')?.betrag ?? 0)) f.push(`Tag ${z.tag}: Abzug ${abzug}`);
    tick(z, karte);
    if (z.tag % TAGE_PRO_MONAT === 0) {
      buchungen++;
      let soll = 0;
      for (let r = 0; r < z.besitz.length; r++) if (z.besitz[r] === FR) soll += eingliederungAbzug(z, karte, r);
      if (z.reiche[FR].buch.vormonat.eingliederung !== -soll) f.push(`Tag ${z.tag}: gebucht ${z.reiche[FR].buch.vormonat.eingliederung}, HUD −${soll}`);
    }
    if (tage > EINGLIEDERUNG.tage + 1) break;
  }
  pruefe('einnahmenRegion = Σ ertragPosten und Abzug = Posten an JEDEM Tag der Eingliederung; Buchung = HUD', f.length === 0
    && tage === EINGLIEDERUNG.tage && abzugTage > tage / 2 && buchungen >= 5, `${tage} Tage, ${abzugTage} mit Abzug, ${buchungen} Buchungen ${f.slice(0, 3).join(' | ')}`);
  pruefe('Eingliederung: 30 % am ersten Tag, nie fallend, < 100 % bis zuletzt, danach 100 % und Feld null',
    prozente[0] === EINGLIEDERUNG.startProzent && prozente.every((p, i) => i === 0 || p >= prozente[i - 1]) && prozente.at(-1) < 100
    && eingliederungProzent(z, NORMANDIE.id) === 100, `${prozente[0]} → ${prozente.at(-1)} %`);
}

// ── 5. Neue Hauptstadt, Vernichtung ─────
{
  const z = neuerZustand(karte, FR, 3);
  krieg(z, FR, EN);
  const paris = garnisonVon(z, z.reiche[FR].hauptstadt);
  paris.staerke = 6000; // MESSAUFBAU: sicherer Sturm
  // MESSAUFBAU: Die englische Region mit der GRÖSSTEN ID (außer London) bekommt Gebäude, damit „ertragreichste“ und
  // „kleinste ID“ verschiedene Regionen sind (sonst bliebe ein Fehler „erste statt beste“ grün)
  const enRegionen = karte.regionen.filter((r) => r.reich === EN && r.id !== LONDON.id).map((r) => r.id);
  const reichste = enRegionen.at(-1);
  z.holdings[reichste].gebaeude.push('gutshof', 'markt', 'hafen');
  befehl(z, karte, mar(FR, paris.id, LONDON.zelle, { anzahl: 5000 }));
  tickeBis(z, (x) => x.besitz[LONDON.id] === FR);
  let beste = -1; let wert = -1;
  for (let r = 0; r < z.besitz.length; r++) if (z.besitz[r] === EN && einnahmenRegion(z, karte, r) > wert) { wert = einnahmenRegion(z, karte, r); beste = r; }
  pruefe('Hauptstadt fällt → neue Hauptstadt = ertragreichste übrige Region (Meldung HAUPTSTADT), nicht die erste', z.reiche[EN].hauptstadt === beste
    && beste !== enRegionen[0] && meldung(z, 'HAUPTSTADT', (m) => m.reich === EN && m.region === beste).length === 1, `${karte.regionen[beste]?.name}`);
}
{
  const SCHOTTLAND = reich('schottland');
  const IRLAND = reich('irland');
  const alba = regionNamens('Alba');
  const z = neuerZustand(karte, EN, 11);
  krieg(z, EN, SCHOTTLAND);
  krieg(z, IRLAND, SCHOTTLAND);
  const sc = garnisonVon(z, alba.id);
  sc.staerke = Math.max(sc.staerke, 3 * SCHAR_MANN); // MESSAUFBAU: genug Mann, um ein Feldheer abzuteilen
  const feldheer = befehl(z, karte, mar(SCHOTTLAND, sc.id, feld(karte, alba, 8), { anzahl: SCHAR_MANN })).heer;
  const london = garnisonVon(z, LONDON.id);
  london.staerke = 6000; // MESSAUFBAU: sicherer Sturm
  befehl(z, karte, mar(EN, london.id, alba.zelle, { anzahl: 5000 }));
  const fiel = tickeBis(z, (x) => x.besitz[alba.id] === EN);
  pruefe('Vernichtung: Schottland ohne Land → Heere weg (auch das Feldheer), Kriege beendet ohne Waffenruhe, Hauptstadt −1',
    fiel && !z.heere.some((h) => h.reich === SCHOTTLAND) && !z.kriege.some((k) => k.a === SCHOTTLAND || k.b === SCHOTTLAND)
    && !z.waffenruhe.some((w) => w.a === SCHOTTLAND || w.b === SCHOTTLAND) && z.reiche[SCHOTTLAND].hauptstadt === -1
    && meldung(z, 'VERNICHTET', (m) => m.reich === SCHOTTLAND).length === 1 && feldheer >= 0, `Tag ${z.tag}`);
  pruefe('Partner: vorher lagen zwei Kriege gegen Schottland vor, danach KRIEG_ERKLAEREN gegen Schottland → OHNE_LAND',
    meldung(z, 'KRIEG', (m) => m.gegner === SCHOTTLAND).length === 2
    && befehlPruefen(z, karte, { art: 'KRIEG_ERKLAEREN', reich: IRLAND, gegner: SCHOTTLAND })?.code === 'OHNE_LAND');
}

// ── 6. Heimkehr nach Frieden: kein Heer steht danach auf nicht begehbarem Land ─────
{
  const z = neuerZustand(karte, FR, 2);
  krieg(z, FR, EN);
  const paris = garnisonVon(z, z.reiche[FR].hauptstadt);
  paris.staerke = 3000; // MESSAUFBAU: genug Mann für drei Feldheere
  const london = garnisonVon(z, LONDON.id);
  // WARUM nacheinander: Zögen beide Lager gleichzeitig über den Kanal, träfen sie sich unterwegs (Schlacht, EN aufgelöst).
  const enLager = befehl(z, karte, mar(EN, london.id, feld(karte, regionNamens('Champagne'), 3), { anzahl: 3 * SCHAR_MANN })).heer;
  tickeBis(z, (x) => x.tag === 30);
  const imLager = befehl(z, karte, mar(FR, paris.id, feld(karte, regionNamens('Wessex'), 3), { anzahl: 5 * SCHAR_MANN })).heer;
  const belagerer = befehl(z, karte, mar(FR, paris.id, NORMANDIE.zelle, { anzahl: 5 * SCHAR_MANN })).heer;
  tickeBis(z, (x) => x.tag === KRIEG.friedenAbTage - 1);
  const wanderer = befehl(z, karte, mar(FR, paris.id, regionNamens('Aquitanien').zelle, { anzahl: 5 * SCHAR_MANN })).heer;
  tick(z, karte);
  const vorher = { belagert: !!z.holdings[NORMANDIE.id].belagerung, lager: heerInfo(z, karte, imLager)?.lage,
    marsch: heerInfo(z, karte, wanderer)?.lage, en: heerInfo(z, karte, enLager)?.lage };
  const heimVorher = meldung(z, 'HEIMKEHR').length;
  const r = befehl(z, karte, { art: 'FRIEDEN', reich: FR, gegner: EN });
  const fehler = [];
  pruefeOrte(z, karte, (t) => fehler.push(t));
  const heim = meldung(z, 'HEIMKEHR').length - heimVorher;
  pruefe('Messaufbau: vor dem Frieden ein FR-Lager in Wessex, eine Belagerung, ein Marsch durch England, ein EN-Lager in der Champagne',
    vorher.belagert && vorher.lager === 'lager' && vorher.marsch === 'marsch' && vorher.en === 'lager' && belagerer >= 0, JSON.stringify(vorher));
  pruefe('Heimkehr: nach dem Frieden steht kein Heer auf nicht begehbarem Land (alle Heere geprüft)', r.ok && z.heere.length >= 4
    && fehler.length === 0 && heim >= 4 && z.holdings[NORMANDIE.id].belagerung === null, `${z.heere.length} Heere, ${heim} heimgekehrt ${fehler.join(' | ')}`);
  for (let t = 0; t < 3; t++) tick(z, karte);
  pruefe('Status quo: die Normandie bleibt englisch, Waffenruhe läuft', z.besitz[NORMANDIE.id] === EN && z.waffenruhe.length === 1
    && befehlPruefen(z, karte, { art: 'KRIEG_ERKLAEREN', reich: EN, gegner: FR })?.code === 'WAFFENRUHE');
}

console.log(`  krieg-belagerung: ${(performance.now() - t0).toFixed(0)} ms (Karte eingeschlossen)`);
bericht('krieg-belagerung');
