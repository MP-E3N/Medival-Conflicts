/**
 * tasten.mjs — Tests der zentralen Tastentabelle src/ui/tasten.js (läuft in Node, ohne Browser).
 *
 * ZWECK: Kein Code doppelt, jede Taste wird irgendwo ausgewertet, Tasten-Codes stehen nirgends sonst im Code,
 *        die Abteilen-Schritte (src/ui/abteilen.js, naechsteTeilung) bleiben in gültigen Grenzen,
 *        und die Hilfe zeigt genau die erwarteten Zeilen.
 * REGEL: Neue Taste → Eintrag in tasten.js, Auswertung in main.js oder hud.js, Zeile unten in HILFE_SOLL.
 * DEBUG: `node tests/tasten.mjs`
 */
import { readFileSync, readdirSync } from 'node:fs';
import { TASTEN, TEMPO_TASTEN, TASTEN_LISTE, hilfeZeilen } from '../src/ui/tasten.js';
import { naechsteTeilung } from '../src/ui/abteilen.js';
import { pruefe, bericht } from './hilfen.mjs';

const lies = (pfad) => readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8');
const MAIN = lies('src/main.js');
const HUD = lies('src/ui/hud.js');
const EINGABE = lies('src/eingabe.js');
const CODE_FORM = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Escape|Enter)$/;

const alle = [...Object.values(TASTEN), ...TEMPO_TASTEN];
pruefe('Tabelle hat Einträge', alle.length >= 10, `${alle.length}`);
pruefe('jeder Eintrag steht in der Hilfe-Reihenfolge', alle.every((t) => TASTEN_LISTE.includes(t)) && TASTEN_LISTE.length === alle.length);
pruefe('jeder Eintrag hat Anzeige, Wirkung und Gruppe', alle.every((t) => t.anzeige && t.wirkung && t.gruppe));

const codes = alle.flatMap((t) => t.codes);
const doppelt = codes.filter((c, i) => codes.indexOf(c) !== i);
pruefe('kein KeyboardEvent.code doppelt', codes.length > 0 && doppelt.length === 0, doppelt.join(', '));
pruefe('alle Codes in KeyboardEvent.code-Form', codes.every((c) => CODE_FORM.test(c)), codes.filter((c) => !CODE_FORM.test(c)).join(', '));

// Jede Taste mit Code hat eine Wirkung: main.js oder hud.js wertet sie aus, die Kamera-Tasten eingabe.js.
const ohneWirkung = Object.entries(TASTEN)
  .filter(([name, t]) => t.codes.length > 0 && name !== 'VERSCHIEBEN')
  .filter(([name]) => !new RegExp(`trifft\\(TASTEN\\.${name}\\b`).test(MAIN + HUD))
  .map(([name]) => name);
pruefe('jede Taste wird in main.js oder hud.js ausgewertet', ohneWirkung.length === 0, ohneWirkung.join(', '));
pruefe('Tempotasten werden in main.js ausgewertet', /TEMPO_TASTEN\.findIndex\(/.test(MAIN));
const fehltInEingabe = TASTEN.VERSCHIEBEN.codes.filter((c) => !EINGABE.includes(`'${c}'`));
pruefe('Kamera-Tasten der Tabelle wertet eingabe.js aus', fehltInEingabe.length === 0, fehltInEingabe.join(', '));
// Strg + Rechtsklick (WEGPUNKT) hat keine Codes: Strg kommt aus ctrlKey der Ereignisse — beim Rechtsklick mitgeliefert
// und als gehaltener Zustand (Zeiger „+ Wegpunkt“ schon vor dem Klick). Ohne das stünde die Hilfezeile ohne Wirkung da.
pruefe('Strg beim Rechtsklick: eingabe.js liefert ctrlKey mit', /rechtsklicks\.push\(\{[^}]*\bstrg:\s*e\.ctrlKey/.test(EINGABE));
pruefe('Strg gehalten: eingabe.js liest ctrlKey bei Tasten und liefert strg in lese()',
  /keydown[\s\S]*?\bstrg\s*=\s*e\.ctrlKey/.test(EINGABE) && /keyup[^\n]*\bstrg\s*=\s*e\.ctrlKey/.test(EINGABE)
  && /lese\(\)\s*\{[\s\S]{0,400}?\bstrg\b/.test(EINGABE));

// Codes stehen nur in tasten.js (und eingabe.js für gehaltene Tasten) — nicht wieder verstreut.
const verstreut = [];
const besuche = (ordner) => {
  for (const e of readdirSync(new URL(`../${ordner}`, import.meta.url), { withFileTypes: true })) {
    const pfad = `${ordner}/${e.name}`;
    if (e.isDirectory()) besuche(pfad);
    else if (pfad.endsWith('.js') && pfad !== 'src/ui/tasten.js' && pfad !== 'src/eingabe.js' && /'(Key[A-Z]|Digit\d|Escape)'/.test(lies(pfad))) verstreut.push(pfad);
  }
};
besuche('src');
pruefe('Tasten-Codes stehen nur in tasten.js und eingabe.js', verstreut.length === 0, verstreut.join(', '));

const HILFE_SOLL = [
  'W A S D / Pfeile | Karte verschieben',
  'Rechte / mittlere Maus ziehen | Karte verschieben',
  'Mausrad | Zoomen',
  'Linksklick | Region oder Heer wählen',
  'Linksklick ziehen | Heere im Rahmen wählen (Umschalt: hinzufügen)',
  'Rechtsklick | Heer marschieren lassen',
  'Strg + Rechtsklick | Wegpunkt anhängen',
  'Rechtsklick auf Feindburg | Burg belagern (im Krieg)',
  'Rechtsklick auf Feindheer | Heer angreifen (im Krieg)',
  'Esc | Hilfe zu, sonst Auswahl weg',
  'Leertaste | Pause an/aus',
  '1 / 2 / 3 | Tempo 1× / 2× / 4×',
  'P / G / E / U | Kartenfilter Reiche / Gelände / Einnahmen / Ausgaben',
  'H | Diese Hilfe an/aus',
];
const hilfe = hilfeZeilen().map((z) => `${z.anzeige} | ${z.wirkung}`);
const abweichend = hilfe.filter((z, i) => z !== HILFE_SOLL[i]);
pruefe(`Hilfe zeigt genau ${HILFE_SOLL.length} erwartete Zeilen`, hilfe.length === HILFE_SOLL.length && abweichend.length === 0, abweichend.join(' · '));

// Abteilen-Zeile im Heer-Fenster (Runde 5): −/+ in 100ern zwischen 0 und Stärke − 100, „Hälfte“ auf ganze Scharen.
const T = (staerke, teil, knopf) => naechsteTeilung(staerke, teil, knopf);
pruefe('Abteilen: + aus 0 ergibt 100, − aus 100 ergibt 0', T(800, 0, 'mehr') === 100 && T(800, 100, 'weniger') === 0);
pruefe('Abteilen: + hält bei Stärke − 100, − hält bei 0', T(800, 700, 'mehr') === 700 && T(800, 0, 'weniger') === 0);
pruefe('Abteilen: Hälfte rundet auf Scharen ab (700 → 300, 200 → 100)', T(700, 0, 'haelfte') === 300 && T(200, 0, 'haelfte') === 100);
pruefe('Abteilen: unter 200 Mann gibt es nichts abzuteilen', T(100, 0, 'mehr') === 0 && T(100, 0, 'haelfte') === 0);
pruefe('Abteilen: zu großer alter Wert (Heer geschrumpft) wird gekappt', T(500, 900, 'weniger') === 400 && T(500, 900, 'mehr') === 400);

bericht('tasten');
