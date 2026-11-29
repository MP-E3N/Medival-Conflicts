/**
 * ui-krieg.mjs — Kriegs-Oberfläche ohne Browser (Heer-Fenster, Abschnitt Krieg im Regionsfenster).
 *
 * ZWECK: - Die Verlust-Zeilen der Belagerung (Runde 7): leer bei 0 : 0, sonst beide Seiten mit Tausenderpunkt.
 *        - Die Oberfläche baut keine Regel der Sim nach (Runde 7, Entscheidungen 4, 5, 10): kein eigenes
 *          `aufRueckzug`/`schutzBis >=`, kein eigenes `REICHS_FELDER`, `monatText` kommt aus sim/kalender.js.
 *          Die Regeln selbst prüft tests/krieg-meldungen.mjs (Sim); hier nur, dass die UI sie liest.
 * REGEL: Quelltext-Prüfungen lesen Code ohne Kommentare (ein Hinweis im Kommentar ist erlaubt).
 * DEBUG: `node tests/ui-krieg.mjs`
 */
import { readFileSync, readdirSync } from 'node:fs';
import { verlusteText } from '../src/ui/krieg.js';
import { pruefe, bericht } from './hilfen.mjs';

// ── 1. Verlust-Zeilen ─────
const b = (verlustBelagerer, verlustGarnison) => ({ verlustBelagerer, verlustGarnison });
/** [Verluste, im Heer-Fenster?, erwarteter Text] */
const FAELLE = [
  [b(0, 0), false, ''],
  [b(300, 100), false, 'Verluste: Belagerer 300 · Garnison 100'],
  [b(100, 0), false, 'Verluste: Belagerer 100'],              // leere Burg: keine „Garnison 0“
  [b(0, 100), false, 'Verluste: Garnison 100'],
  [b(12300, 1200), false, 'Verluste: Belagerer 12.300 · Garnison 1.200'],
  [b(0, 0), true, ''],
  [b(300, 100), true, 'Verluste: 300 Mann · Garnison 100'],
  [b(100, 0), true, 'Verluste: 100 Mann'],
  [b(0, 200), true, 'Verluste: Garnison 200'],
];
const falsch = FAELLE.filter(([v, heer, soll]) => verlusteText(v, heer) !== soll).map(([v, heer]) => verlusteText(v, heer));
pruefe('Verlust-Zeilen: nur Seiten mit Verlusten, leer ohne (Regionsfenster und Heer-Fenster)',
  FAELLE.length === 9 && falsch.length === 0, falsch.join(' | '));

// ── 2. Keine doppelten Regeln in src/ui ─────
/** Quelltext ohne Block- und Zeilenkommentare (grob, reicht für die Suche nach Bezeichnern). */
const ohneKommentare = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const UI = new URL('../src/ui/', import.meta.url);
const dateien = readdirSync(UI).filter((d) => d.endsWith('.js'));
const code = Object.fromEntries(dateien.map((d) => [d, ohneKommentare(readFileSync(new URL(d, UI), 'utf8'))]));
const treffer = (muster) => dateien.filter((d) => muster.test(code[d]));

pruefe('src/ui gelesen (Liste nicht leer)', dateien.length >= 10 && 'heerfenster.js' in code && 'meldungen.js' in code, `${dateien.length} Dateien`);
const rueckzugNachgebaut = treffer(/aufRueckzug|schutzBis\s*>=/);
pruefe('keine eigene Rückzugsregel in src/ui (aufRueckzug / schutzBis >=)', rueckzugNachgebaut.length === 0, rueckzugNachgebaut.join(', '));
pruefe('Heer-Fenster liest heerInfo.rueckzug', /info\.rueckzug/.test(code['heerfenster.js']));
const felderNachgebaut = treffer(/REICHS_FELDER/);
pruefe('keine eigenen REICHS_FELDER in src/ui', felderNachgebaut.length === 0, felderNachgebaut.join(', '));
pruefe('Meldungszeile filtert mit meldungBetrifft der Sim, ohne Besitz',
  /import\s*\{[^}]*meldungBetrifft[^}]*\}\s*from\s*'\.\.\/sim\/meldungen\.js'/.test(code['meldungen.js'])
  && !/besitz/.test(code['meldungen.js']));
const monatKopie = treffer(/function\s+monatText/);
pruefe('monatText nur in sim/kalender.js, nicht in src/ui', monatKopie.length === 0
  && /import\s*\{[^}]*monatText[^}]*\}\s*from\s*'\.\.\/sim\/kalender\.js'/.test(code['krieg.js']), monatKopie.join(', '));

bericht('ui-krieg');
