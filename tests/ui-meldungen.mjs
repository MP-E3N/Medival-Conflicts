/**
 * ui-meldungen.mjs — Meldungszeile (src/ui/meldungen.js) und Kriegs-Texte der Oberfläche, ohne Browser.
 *
 * ZWECK: Prüft, was man im Browser schlecht prüfen kann:
 *        - jede Meldungsart der Sim hat einen Text (meldungText), und die Oberfläche filtert mit der Regel der Sim
 *          (sammle → meldungBetrifft, kein Besitz von heute; Runde 7, Entscheidung 5)
 *        - zehn Meldungen an einem Tag → EINE Zeile „… (+9)“; nach der Reichswahl und beim Aufbau keine alten
 *        - die Zeile verblasst nach 5 s und ist danach verborgen; eine Meldung eines Dritten erscheint nicht
 *        - die Objekte aus meldungenSeit werden nie verändert (eingefroren — jeder Schreibversuch würfe)
 * REGEL: Ein Mini-DOM (nur das, was dom.js braucht) ersetzt den Browser. Meldungen entstehen über melde() der Sim.
 * DEBUG: `node tests/ui-meldungen.mjs`
 */
import { readFileSync } from 'node:fs';
import { melde as simMelde } from '../src/sim/meldungen.js';

/** Wie melde(), friert die neue Meldung aber ein: Schreibt die Oberfläche hinein, wirft das (ES-Module = strict). */
const melde = (z, art, felder) => Object.freeze(simMelde(z, art, felder));
import { meldungText } from '../src/sim/abfragen-krieg.js';
import { pruefe, bericht } from './hilfen.mjs';

// ── Mini-DOM: template → ein Element mit textContent, hidden, classList, append/after ─────
class El {
  constructor() { this.textContent = ''; this.hidden = false; this.title = ''; this.kinder = []; this.klassen = new Set(); this.schreibe = 0; }
  get classList() {
    const k = this.klassen, el = this;
    return { contains: (c) => k.has(c), toggle: (c, an) => { el.schreibe++; if (an) k.add(c); else k.delete(c); } };
  }
  append(...e) { this.kinder.push(...e); }
}
/** Zählt Schreibzugriffe auf textContent/hidden (wie ein MutationObserver im Browser). */
function beobachtet(el) {
  let text = '', aus = false;
  Object.defineProperty(el, 'textContent', { get: () => text, set: (v) => { text = v; el.schreibe++; } });
  Object.defineProperty(el, 'hidden', { get: () => aus, set: (v) => { aus = v; el.schreibe++; } });
  return el;
}
globalThis.document = /** @type {any} */ ({
  createElement: () => {
    const t = { content: { firstElementChild: null } };
    Object.defineProperty(t, 'innerHTML', { set: (html) => { const e = beobachtet(new El()); e.hidden = /\bhidden\b/.test(html); e.schreibe = 0; t.content.firstElementChild = e; } });
    return t;
  },
});
const { erstelleMeldungen, sammle, zeilenText } = await import('../src/ui/meldungen.js');
const { meldungBetrifft } = await import('../src/sim/meldungen.js');

// ── Kleine Welt: 3 Reiche, 3 Regionen (eine je Reich), Zellen → Region ─────
const karte = /** @type {any} */ ({
  reiche: [{ name: 'Frankreich' }, { name: 'England' }, { name: 'Kastilien' }],
  regionen: [{ name: 'Île-de-France' }, { name: 'Normandie' }, { name: 'León' }],
  region: Int16Array.from([0, 1, 2]),
});
const neueWelt = () => /** @type {any} */ ({ tag: 0, spieler: 0, besitz: [0, 1, 2], meldungen: [], naechsteMeldungNr: 0 });

// Jede Art aus src/sim/meldungen.js (ARTEN) hat einen Text — mit typischen Feldern je Art.
const ARTEN = [...readFileSync(new URL('../src/sim/meldungen.js', import.meta.url), 'utf8').match(/const ARTEN = new Set\(\[([^\]]+)\]/)[1].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
const FELDER = { reich: 0, gegner: 1, sieger: 0, verlierer: 1, verteidiger: 1, von: 1, region: 1, zelle: 1, fertigTag: 40,
  siegerVerlust: 200, verliererVerlust: 600, erfolg: true, aufgeloest: false, heer: 1 };
const ohneText = ARTEN.filter((art) => { try { return !meldungText(neueWelt(), karte, { nr: 0, tag: 0, art, ...FELDER }); } catch { return true; } });
pruefe('jede Meldungsart der Sim hat einen Text', ARTEN.length === 10 && ohneText.length === 0, `${ARTEN.length} Arten${ohneText.length ? ` · ohne: ${ohneText.join(', ')}` : ''}`);

// sammle: nur über die Regel der Sim (Reichs-Felder), nie über den Besitz der Region
{
  const w = neueWelt();
  const probe = [
    { art: 'SCHLACHT', sieger: 1, verlierer: 0 },                    // Spieler beteiligt
    { art: 'SCHLACHT', sieger: 1, verlierer: 2 },                    // zwischen Dritten
    { art: 'BELAGERUNG_AUF', region: 0, reich: 1, verteidiger: 0 },  // Abzug vor der eigenen Burg
    { art: 'EINNAHME', region: 0, reich: 1, von: 2 },                // Region 0 gehört dem Spieler, nennt ihn aber nicht
  ];
  const s0 = sammle(w, probe, 0);
  pruefe('sammle: Schlacht des Spielers und Abzug vor eigener Burg ja, Dritte nein',
    s0.anzahl === 2 && s0.neueste === probe[2], `${s0.anzahl}`);
  pruefe('sammle: Region des Spielers allein macht nicht betroffen (kein Besitz von heute)',
    w.besitz[0] === 0 && !probe.slice(3).some((m) => sammle(w, [m], 0).anzahl > 0));
  pruefe('sammle zählt genau, was meldungBetrifft sagt (für jedes Reich)',
    [0, 1, 2].every((r) => sammle(w, probe, r).anzahl === probe.filter((m) => meldungBetrifft(w, m, r)).length));
}
pruefe('zeilenText: eine Meldung ohne Zusatz, zehn mit „(+9)“', zeilenText('A', 1) === 'A' && zeilenText('A', 10) === 'A (+9)');

// ── Zeile im Ablauf ─────
const z = neueWelt();
melde(z, 'KRIEG', { reich: 1, gegner: 0 });          // Vorgeschichte: darf nie erscheinen
const leiste = new El();
const zeile = erstelleMeldungen(/** @type {any} */ (leiste), karte);
const el = leiste.kinder[0];
zeile.aktualisiere(z, 0);
pruefe('beim Aufbau: alte Meldung erscheint nicht', el.hidden === true);

for (let i = 0; i < 10; i++) melde(z, 'SCHLACHT', { zelle: 1, sieger: i % 2, verlierer: 1 - (i % 2), siegerVerlust: 100, verliererVerlust: 300, aufgeloest: false, siegerHeer: 1, verliererHeer: 2 });
let fehler = '';
try { zeile.aktualisiere(z, 1000); } catch (e) { fehler = String(e); }
pruefe('die Oberfläche verändert keine Meldung (alle eingefroren)', fehler === '' && z.meldungen.every(Object.isFrozen), fehler);
pruefe('zehn an einem Tag → eine Zeile mit „(+9)“', !el.hidden && el.textContent.endsWith('(+9)'), el.textContent);
pruefe('die Zeile zeigt die NEUESTE', el.textContent.startsWith(meldungText(z, karte, z.meldungen[z.meldungen.length - 1])));

const vorher = el.schreibe;
for (let t = 1001; t < 1100; t++) zeile.aktualisiere(z, t);
pruefe('Stillstand: 0 Schreibzugriffe in 99 Bildern', el.schreibe === vorher, `${el.schreibe - vorher}`);
zeile.aktualisiere(z, 1000 + 5001);
pruefe('nach 5 s blass, noch da', el.classList.contains('blass') && !el.hidden);
zeile.aktualisiere(z, 1000 + 5700);
pruefe('nach dem Verblassen verborgen', el.hidden === true);
const ruhig = el.schreibe;
for (let t = 7000; t < 7100; t++) zeile.aktualisiere(z, t);
pruefe('danach 0 Schreibzugriffe', el.schreibe === ruhig, `${el.schreibe - ruhig}`);

melde(z, 'SCHLACHT', { zelle: 2, sieger: 1, verlierer: 2, siegerVerlust: 100, verliererVerlust: 300, aufgeloest: false, siegerHeer: 3, verliererHeer: 4 });
zeile.aktualisiere(z, 8000);
pruefe('Schlacht zwischen Dritten erscheint nicht', el.hidden === true);

melde(z, 'FRIEDEN', { reich: 0, gegner: 1 });
zeile.aktualisiere(z, 9000);
pruefe('neue Reihe nach dem Verblassen: ohne „(+n)“', !el.hidden && el.textContent === 'Frieden zwischen Frankreich und England', el.textContent);

z.spieler = 1;                                        // Reichswahl: alles Bisherige gilt als gesehen
zeile.aktualisiere(z, 9100);
pruefe('nach der Reichswahl: keine alten Meldungen', el.hidden === true);
melde(z, 'EINNAHME', { region: 2, reich: 1, von: 2 });
zeile.aktualisiere(z, 9200);
pruefe('danach erscheint die nächste Meldung des neuen Reichs', !el.hidden && el.textContent === 'England nimmt León ein', el.textContent);

for (let i = 0; i < 40; i++) melde(z, 'KRIEG', { reich: 2, gegner: 0 });   // Liste läuft über (höchstens 30)
melde(z, 'KRIEG', { reich: 1, gegner: 2 });
zeile.aktualisiere(z, 20000);
pruefe('Kappung der Liste: die neue Meldung wird an der Nummer erkannt', !el.hidden && el.textContent === 'England erklärt Kastilien den Krieg', `${z.meldungen.length} in der Liste · ${el.textContent}`);

const neu = sammle(z, z.meldungen, 1);
pruefe('sammle zählt nur, was das Reich betrifft', neu.anzahl === 1 && neu.neueste === z.meldungen[z.meldungen.length - 1], `${neu.anzahl}`);

bericht('ui-meldungen');
