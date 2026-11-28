/**
 * zeit.js — Spieluhr: Startjahr, Kalender, Tempo.
 *
 * ZWECK:  Alle Zahlen der Spielzeit an einer Stelle (Kalender, Tempostufen, Schutz nach Rucklern).
 * REGEL:  PROJEKT.md „Zeit“. 1 Simulationsschritt = 1 Spieltag. Echtzeit mit Pause (wie im Genre üblich).
 * WARUM 2 Tage/s bei 1×: Ein Jahr dauert 3 Minuten. Ein Heer braucht für ganz Europa (~4000 km bei
 *        ~25 km/Tag) gut eine Minute — lang genug zum Reagieren, kurz genug gegen Leerlauf.
 */
export const START_JAHR = 1200;
export const TAGE_PRO_MONAT = 30;
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const TAGE_PRO_SEKUNDE = 2;      // bei Tempo 1×
export const TEMPI = [1, 2, 4];         // wählbare Tempostufen
export const MAX_TAGE_PRO_BILD = 8;     // Schutz: nach einem Ruckler nicht hundert Tage auf einmal rechnen
