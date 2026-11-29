/**
 * ui-krieg.mjs — reine Regeln der Kriegs-Oberfläche ohne Browser (Heer-Fenster, Abschnitt Krieg).
 *
 * ZWECK: „Auf dem Rückzug“ gilt genau so lange, wie die Sim das Heer schützt (bis EINSCHLIESSLICH schutzBis,
 *        schlacht.js), und monatText liefert „Mai 1201“ (Monat UND Jahr, Abnahme Runde 6).
 * DEBUG: `node tests/ui-krieg.mjs`
 */
import { aufRueckzug } from '../src/ui/heerfenster.js';
import { monatText } from '../src/ui/krieg.js';
import { TAGE_PRO_MONAT, MONATE } from '../data/zeit.js';
import { pruefe, bericht } from './hilfen.mjs';

const marsch = (schutzBis) => ({ lage: 'marsch', schutzBis });
pruefe('Rückzug am letzten Schutztag (schutzBis === tag)', aufRueckzug(marsch(58), 58));
pruefe('Rückzug davor', aufRueckzug(marsch(58), 53));
pruefe('kein Rückzug am Tag danach', !aufRueckzug(marsch(58), 59));
pruefe('kein Rückzug ohne Schutz (schutzBis −1), auch an Tag 0', !aufRueckzug(marsch(-1), 0));
pruefe('kein Rückzug, wenn das Heer schon steht', !aufRueckzug({ lage: 'stationiert', schutzBis: 58 }, 55));

const jahr = TAGE_PRO_MONAT * MONATE.length;
pruefe('monatText: Monat und Jahr', monatText(0) === 'Januar 1200' && monatText(jahr + 4 * TAGE_PRO_MONAT) === 'Mai 1201', monatText(jahr + 4 * TAGE_PRO_MONAT));

bericht('ui-krieg');
