/**
 * heere.js — Spielwerte der Heere: Truppengröße, Sold, Ausbildung, Startheere, Desertion, Marsch und Seefahrt.
 *
 * ZWECK:  Alle Zahlen, nach denen Heere entstehen, Gold kosten und über die Karte ziehen, an einer Stelle.
 * REGEL:  Protokoll Runde 3, Entscheidungen 1–3; Runde 5, Entscheidung 1 (langsamGelaende).
 *         Eine Truppenart („Mann“), Stärke immer ein Vielfaches von SCHAR_MANN → Sold und Kosten sind immer ganze Zahlen. Marschkosten in Metern × Gelände-Prozent (ganzzahlig,
 *         damit die Wegfindung in jedem Browser gleich rechnet).
 * QUELLE: Eigene Werte (Frühwarnung Runde 3, gemessen), keine Werte aus einem anderen Spiel (E-002).
 * WARUM diese Zahlen: Startheer kostet jedes Reich ≈ 20 % seiner Einnahmen; ein Medianreich (38 Gold/Monat) trägt am
 *        Start 1.900 Mann, ausgebaut (130 Gold) 6.500. Langlauf 20 Jahre: letzter Baubeginn im Median Monat 44 → 49.
 *        Die Grenze je Kaserne bremst ab M4 den Goldhort der KI (sonst über Nacht ein Riesenheer).
 */

/** Kleinste Truppe: 100 Mann. Stärken, Ausbildung, Teilen und Desertion gehen immer in diesen Schritten. */
export const SCHAR_MANN = 100;

/** Sold in Gold je Schar (100 Mann) und Monat, bei der Monatsbuchung (Buchungsart „sold“). */
export const SOLD_JE_SCHAR = 2;

/** Ausbilden in einer Holding mit Kaserne: Gold je Schar sofort, Dauer in Spieltagen, höchstens Mann je Ausbildung. */
export const AUSBILDUNG = Object.freeze({
  kostenJeSchar: 25,  // ≈ ein Jahr Sold
  tage: 30,           // eine Ausbildung je Holding zur Zeit → höchstens `hoechstMann` je Monat und Kaserne
  hoechstMann: 300,
});

/** Startheer in der Hauptstadt: Mann je Gold Monatseinnahmen an Tag 0, auf Scharen gerundet, mindestens eine Schar. */
export const STARTHEER = Object.freeze({ mannJeGold: 10, mindestMann: SCHAR_MANN });

/** Schulden: Ist das Gold nach der Monatsbuchung negativ, verliert jedes Heer diesen Anteil (mindestens eine Schar). */
export const DESERTION_PROZENT = 10;

/**
 * Marsch. tempoMeter = Marschpunkte je Tag (Ebene: 25 km). Ein Schritt kostet Strecke in Metern × Prozent der
 * Zielzelle / 100. Meer: `seeProzent`; der Schritt Land → Meer kostet zusätzlich `einschiffenTage` × Tempo.
 * Meerengen (karte.meerengen) verbinden ihre Ufer direkt, ohne Einschiffen. Landen an eigener oder feindlicher Küste (M3).
 * WARUM Seefahrt: Ohne sie wären 11 von 67 Regionen unerreichbar (England ↛ Normandie, Byzanz ↛ Griechenland …).
 * hoechstWegpunkte: so viele offene Halte darf ein Marsch haben, das Ziel eingeschlossen (= Rechtsklicks des Spielers,
 * Runde 4, Entscheidung 3). WARUM 8: Ein Marsch mit 8 Halten quer durchs Reich ist schon 350–1.600 Zellen lang
 * (Frühwarnung Runde 4: Frankreich ≈ 326 Tage) — mehr plant niemand, und der Spielstand bleibt klein (≤ 11 KB je Heer).
 */
export const MARSCH = Object.freeze({
  tempoMeter: 25000,
  seeProzent: 100,
  einschiffenTage: 3,
  hoechstWegpunkte: 8,
  // Prozent je Geländeart (Schlüssel aus data/gelaende.js); „meer“ steht hier nicht, dafür gilt seeProzent.
  gelaendeProzent: Object.freeze({ ebene: 100, wald: 150, huegel: 150, gebirge: 300, wueste: 200, steppe: 100, sumpf: 250 }),
  // Langsames Gelände: Dort zeichnet die Grafik die Route rot (gefärbt nach der Zielzelle eines Schritts). Nur Anzeige,
  // das Tempo kommt allein aus gelaendeProzent. WARUM diese fünf: Nutzerwunsch Runde 5 (Berge, Hügel, Wüste), dazu
  // Sumpf (250 %, noch langsamer) und Wald (150 % wie Hügel; Nutzer 2026-11-29: „Ja, Wald auch rot“) — also alles,
  // was langsamer ist als Ebene und Steppe.
  langsamGelaende: Object.freeze(['wald', 'huegel', 'gebirge', 'wueste', 'sumpf']),
});
