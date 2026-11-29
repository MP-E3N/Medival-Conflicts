/**
 * laufzeit.mjs — Laufzeitgrenze der Tests: WARNUNG über 1 s je Testdatei, FEHLER über 10 s für `npm test` gesamt.
 *
 * ZWECK:   tests/alle.mjs misst jede Testdatei und fragt hier, was davon zu melden ist. Reine Funktion ohne Uhr —
 *          so prüft der Selbsttest des Regel-Prüfers (tools/selbsttest.mjs) sie mit erfundenen Zeiten.
 * LIEFERT: LAUFZEIT_GRENZEN · laufzeitBefunde([{ datei, ms }], grenzen?) → { warnungen: string[], fehler: string[],
 *          gesamtMs } · sekundenText(ms)
 * REGEL:   docs/CODESTIL.md §10 „Laufzeit“ (2026-11-28, Entscheidung 6 Runde 3; Runde 7, Entscheidung 9). Gemessen
 *          wird die Zeit je Prozess (Start von Node eingeschlossen). Die Funktion summiert, was sie bekommt: Seit
 *          Runde 7 übergibt tests/alle.mjs für die 10-s-Grenze nur EINEN Eintrag, die Wanduhr des ganzen Laufs
 *          (Pool + zeitkritische Dateien allein), und für die 1-s-Warnungen die Dateien mit gesamtFehlerMs = Infinity.
 * WARUM Wanduhr: Parallel ist die Summe der Dateien größer als die Wartezeit und sagt nichts darüber, ob man die
 *          Tests überspringt. Zeiten aus dem Pool sind durch Nachbarprozesse aufgebläht → genau misst `--seriell`.
 * WARUM:   Schnelle Tests laufen vor jedem Merge wirklich; ab ~10 s fängt man an, sie zu überspringen. Eine einzelne
 *          Datei über 1 s ist ein Hinweis (Karte mehrfach gebaut, Langlauf zu lang), kein Merge-Stopp.
 * DEBUG:   `npm test` zeigt am Ende die Zeile „Laufzeit: …“.
 */
import { zahlText } from '../src/kern/format.js';

export const LAUFZEIT_GRENZEN = Object.freeze({ dateiWarnungMs: 1000, gesamtFehlerMs: 10000 });

/** Millisekunden als „0,83 s“ */
export const sekundenText = (ms) => `${zahlText(ms / 1000, 2)} s`;

/**
 * @param {{ datei: string, ms: number }[]} zeiten je Testdatei
 * @param {{ dateiWarnungMs: number, gesamtFehlerMs: number }} [grenzen]
 * @returns {{ warnungen: string[], fehler: string[], gesamtMs: number }} genau an der Grenze ist noch erlaubt
 */
export function laufzeitBefunde(zeiten, grenzen = LAUFZEIT_GRENZEN) {
  const gesamtMs = zeiten.reduce((summe, z) => summe + z.ms, 0);
  const warnungen = zeiten.filter((z) => z.ms > grenzen.dateiWarnungMs)
    .map((z) => `${z.datei} braucht ${sekundenText(z.ms)} (Grenze ${sekundenText(grenzen.dateiWarnungMs)} je Datei)`);
  const fehler = gesamtMs > grenzen.gesamtFehlerMs
    ? [`alle Tests zusammen ${sekundenText(gesamtMs)} (Grenze ${sekundenText(grenzen.gesamtFehlerMs)})`] : [];
  return { warnungen, fehler, gesamtMs };
}
