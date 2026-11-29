/**
 * regeln-ordnung.mjs — Ordnungsregeln des Regel-Prüfers: wer ein Spielstand-Feld schreiben darf, wer Zufall zieht,
 * und dass sich keine Module im Kreis importieren.
 *
 * ZWECK:   Drei Regeln aus der Frühwarnung Runde 6 (M3 Krieg), eingebunden in REGELN (tools/regeln.mjs):
 *          feldBesitzer · zufallNurTick · keinKreis.
 * LIEFERT: REGELN_ORDNUNG = [{ id, name, stufe, gilt(pfad), pruefe(datei), pruefeProjekt?(dateien) }]
 *          `pruefeProjekt` sieht alle Dateien zugleich (Importkreise) und liefert Befunde mit `pfad`.
 * REGEL:   docs/CODESTIL.md §5, §6, §10; Protokoll Runde 6, Entscheidungen 5, 8, 9, 12.
 * WARUM schon jetzt, obwohl besitz.js, meldungen.js und krieg.js noch fehlen: Die Regeln prüfen Schreibzugriffe und
 *          Importe, nicht ob die Besitzer-Datei existiert. Auf dem heutigen main schlagen sie nicht an; sobald die
 *          Spielmechanik ein Feld an ihrer Besitzer-Datei vorbei schreibt, werden sie rot.
 * DEBUG:   `node tools/regelpruefer.mjs --selbsttest` (Fälle „Feld-Besitz …“, „Zufall …“, „Importkreis …“)
 */
import { treffer, importe, zeileVon } from './fundstelle.mjs';

const istJs = (p) => /\.m?js$/.test(p);
const inSim = (p) => istJs(p) && p.startsWith('src/sim/');

// ── feldBesitzer ─────

/**
 * Spielstand-Felder mit genau einer Datei, die sie schreiben darf. Alle anderen in src/sim/ lesen nur.
 * WARUM: Jede Änderung an diesen Feldern hat Folgen, die nur an einer Stelle sicher alle passieren (Besitzwechsel:
 * Eingliederung, Bau verfällt, Hauptstadt, Vernichtung, Heimkehr). Gold hat seine eigene, ältere Regel goldNurKasse.
 * In ui/ und grafik/ verbietet nurLesen jedes Schreiben in den Spielstand.
 */
export const FELD_BESITZER = Object.freeze([
  { feld: 'besitz', datei: 'src/sim/besitz.js', anlass: 'Entscheidung 5: wechsleBesitz()' },
  { feld: 'meldungen', datei: 'src/sim/meldungen.js', anlass: 'Entscheidung 9: melde()' },
  { feld: 'naechsteMeldungNr', datei: 'src/sim/meldungen.js', anlass: 'Entscheidung 9: melde()' },
  { feld: 'kriege', datei: 'src/sim/krieg.js', anlass: 'Entscheidung 12: Kriegsstand' },
  { feld: 'waffenruhe', datei: 'src/sim/krieg.js', anlass: 'Entscheidung 12: Kriegsstand' },
  { feld: 'zufall', datei: 'src/sim/zustand.js', anlass: 'Entscheidung 8: nur neuerZustand legt ihn an' },
]);

/** Eckige Klammer mit höchstens einer inneren Klammer: `[r]`, `[karte.region[c]]` */
const KLAMMER = String.raw`\[(?:[^\[\]\n]|\[[^\[\]\n]*\])*\]`;
/** Weitere Glieder nach dem Feld: `[i]`, `.seitTag` */
const KETTE = String.raw`(?:\s*${KLAMMER}|\s*\.\s*[\w$]+)*`;
/** Zuweisung (=, +=, …), ++/-- dahinter oder eine verändernde Listen-Methode */
const AENDERT = String.raw`(?:\s*(?:[-+*/%]?=(?![=>])|\+\+|--)|\s*\.\s*(?:push|pop|shift|unshift|splice|fill|sort|reverse|copyWithin|set)\s*\()`;

/** @returns {RegExp[]} [Punkt-Schreibweise (nurCode), ++/-- davor (nurCode), ['feld'] (ohneKommentare)] */
function feldMuster(feld) {
  const f = `${feld}(?![\\w$])`;
  return [
    new RegExp(String.raw`\.\s*${f}${KETTE}${AENDERT}`, 'g'),
    new RegExp(String.raw`(?:\+\+|--)\s*[\w$]+(?:\s*${KLAMMER}|\s*\.\s*[\w$]+)*?\s*\.\s*${f}`, 'g'),
    new RegExp(String.raw`\[\s*(['"])${f}\1\s*\]${KETTE}${AENDERT}`, 'g'),
  ];
}
const MUSTER = FELD_BESITZER.map((b) => ({ ...b, muster: feldMuster(b.feld) }));

/** @returns {{ zeile: number, text: string }[]} */
function befundeFelder(datei) {
  return MUSTER.filter((b) => b.datei !== datei.pfad).flatMap((b) => {
    const [punkt, davor, klammer] = b.muster;
    return [...treffer(datei, datei.nurCode, punkt, (m) => m[0]), ...treffer(datei, datei.nurCode, davor, (m) => m[0]),
      ...treffer(datei, datei.ohneKommentare, klammer, (m) => m[0])]
      .map((t) => ({ zeile: t.zeile, text: `„${t.text.replace(/\s+/g, ' ').trim()}“ — ${b.feld} schreibt nur ${b.datei} (${b.anlass})` }));
  });
}

// ── zufallNurTick ─────

/** Ein Zug aus einem Zufallszustand: zufallZahl(…), zufallGanz(…) und jede spätere zufallX(…)-Hilfe aus kern/zufall.js */
const ZIEHEN = /(?<![\w$.])zufall[A-Z][\w$]*\s*\(/g;
/** Ein Zug, dessen Zustand im Spielstand liegt: zufallZahl(zustand.zufall), zufallGanz(z.zufall, …) */
const ZIEHEN_AUS_STAND = /(?<![\w$.])zufall[A-Z][\w$]*\s*\(\s*[\w$]+(?:\s*\[[^\]\n]*\]|\s*\.\s*[\w$]+)*?\s*\.\s*zufall(?![\w$])/g;
const ERSTELLEN = /(?<![\w$.])erstelleZufall\s*\(/g;
/** Lese- und Prüf-Dateien der Sim: Vorschau, HUD-Zahlen und befehlPruefen laufen bei jedem Mausüber */
const LESER = /^src\/sim\/(?:abfragen|befehle)[\w-]*\.js$/;
const ZUSTAND = 'src/sim/zustand.js';

/**
 * WARUM (Entscheidung 8): Zieht eine Abfrage oder eine Prüfung, dreht ein Mausüber den Zufall weiter und ändert den
 * Ausgang der nächsten Schlacht. Ziehen dürfen nur die Tick-Systeme; den Zustand legt nur neuerZustand an.
 * @returns {{ zeile: number, text: string }[]}
 */
function befundeZufall(datei) {
  const p = datei.pfad;
  if (LESER.test(p)) return treffer(datei, datei.nurCode, ZIEHEN, (m) => `„${m[0].trim()}…)“ — Abfragen und Befehle ziehen nie Zufall, nur Tick-Systeme`);
  if (p.startsWith('src/sim/')) {
    return p === ZUSTAND ? [] : treffer(datei, datei.nurCode, ERSTELLEN, () => `erstelleZufall außerhalb von ${ZUSTAND} — der Zufall des Spiels entsteht nur in neuerZustand`);
  }
  if (p.startsWith('src/kern/')) return [];
  return treffer(datei, datei.nurCode, ZIEHEN_AUS_STAND, (m) => `„${m[0].replace(/\s+/g, '')}“ — zieht aus dem Spielstand außerhalb der Sim`);
}

// ── keinKreis ─────

/** @returns {Map<string, { ziel: string, index: number }[]>} Kanten nur zu Dateien, die in der Liste stehen */
function importGraph(dateien) {
  const bekannt = new Set(dateien.map((d) => d.pfad));
  return new Map(dateien.map((d) => [d.pfad, importe(d).filter((i) => bekannt.has(i.aufgeloest))
    .map((i) => ({ ziel: i.aufgeloest, index: i.index }))]));
}

/** Starke Zusammenhangskomponenten (Tarjan), Knoten in sortierter Reihenfolge besucht → feste Ausgabe. @returns {string[][]} */
function komponenten(graph) {
  const nr = new Map();
  const tief = new Map();
  const stapel = [];
  const auf = new Set();
  const ergebnis = [];
  let zaehler = 0;
  const besuche = (v) => {
    nr.set(v, zaehler); tief.set(v, zaehler); zaehler++;
    stapel.push(v); auf.add(v);
    for (const { ziel } of graph.get(v)) {
      if (!nr.has(ziel)) { besuche(ziel); tief.set(v, Math.min(tief.get(v), tief.get(ziel))); }
      else if (auf.has(ziel)) tief.set(v, Math.min(tief.get(v), nr.get(ziel)));
    }
    if (tief.get(v) !== nr.get(v)) return;
    const k = [];
    let w;
    do { w = stapel.pop(); auf.delete(w); k.push(w); } while (w !== v);
    ergebnis.push(k.sort());
  };
  for (const v of [...graph.keys()].sort()) if (!nr.has(v)) besuche(v);
  return ergebnis;
}

/** Ein Kreis von `start` zurück zu `start` innerhalb der Komponente (Breitensuche). @returns {string[]} */
function kreisAb(graph, start, menge) {
  const vor = new Map([[start, null]]);
  const offen = [start];
  while (offen.length) {
    const v = offen.shift();
    for (const { ziel } of graph.get(v)) {
      if (ziel === start) { const weg = [start]; for (let w = v; w !== start; w = vor.get(w)) weg.splice(1, 0, w); return [...weg, start]; }
      if (menge.has(ziel) && !vor.has(ziel)) { vor.set(ziel, v); offen.push(ziel); }
    }
  }
  return [start, start];
}

/**
 * WARUM (Entscheidung 12): Mit krieg.js, schlacht.js, belagerung.js, besitz.js kommen vier Dateien in die Mitte der
 * Importordnung. ES-Module laufen auch im Kreis, aber dann hängt die Reihenfolge der Initialisierung vom Einstieg ab,
 * und der Leser findet keine Schicht mehr. Ein Befund je Kreis, an der Importzeile der ersten Datei.
 * @returns {{ pfad: string, zeile: number, text: string }[]}
 */
export function befundeKreise(dateien) {
  const graph = importGraph(dateien);
  const nachPfad = new Map(dateien.map((d) => [d.pfad, d]));
  return komponenten(graph).filter((k) => k.length > 1 || graph.get(k[0]).some((e) => e.ziel === k[0])).map((k) => {
    const kreis = kreisAb(graph, k[0], new Set(k));
    const kante = graph.get(k[0]).find((e) => e.ziel === kreis[1]);
    const kurz = kreis.map((p) => p.replace(/^src\//, ''));
    return { pfad: k[0], zeile: zeileVon(nachPfad.get(k[0]), kante.index), text: `Importkreis ${kurz.join(' → ')}` };
  });
}

export const REGELN_ORDNUNG = [
  { id: 'feldBesitzer', name: 'besitz, meldungen, kriege, waffenruhe, zufall nur in ihrer Besitzer-Datei schreiben', stufe: 'FEHLER',
    gilt: inSim, pruefe: befundeFelder },
  { id: 'zufallNurTick', name: 'Zufall ziehen nur Tick-Systeme (nie Abfragen, Befehle, ui/, grafik/)', stufe: 'FEHLER',
    gilt: (p) => istJs(p) && p.startsWith('src/'), pruefe: befundeZufall },
  { id: 'keinKreis', name: 'keine Importkreise in src/ und data/', stufe: 'FEHLER',
    gilt: (p) => istJs(p) && (p.startsWith('src/') || p.startsWith('data/')),
    pruefe: (d) => befundeKreise([d]).map(({ zeile, text }) => ({ zeile, text })), pruefeProjekt: befundeKreise },
];
