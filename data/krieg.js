/**
 * krieg.js — Spielwerte von Krieg, Schlacht, Belagerung, Eingliederung und Meldungen.
 *
 * ZWECK:  Alle Zahlen, nach denen Kriege beginnen und enden, Heere kämpfen, Burgen fallen und eroberte Regionen
 *         eingegliedert werden, an einer Stelle.
 * REGEL:  Protokoll Runde 6, Entscheidungen 2–9. Alle Prozentwerte beziehen sich auf 100, alles ganzzahlig (die
 *         Schlacht rechnet nur mit ganzen Zahlen, damit jeder Browser gleich würfelt und rechnet).
 * QUELLE: Eigene Werte (Frühwarnung Runde 6, Monte Carlo mit 20.000 Läufen), keine Werte aus einem anderen Spiel (E-002).
 */

/**
 * Krieg und Frieden. WARUM 60 Tage Mindestdauer: Ein Krieg soll nicht gleich nach dem ersten Fehlschlag folgenlos
 * enden; 60 Tage reichen für einen Marsch in ein Nachbarreich. WARUM 360 Tage Waffenruhe (ein Spieljahr): Kein
 * Krieg–Frieden–Krieg im Monatstakt, um Belagerungen zu „löschen“.
 * zufallStart: Startwert des Zufalls im Spielstand, wenn neuerZustand keinen bekommt (gleicher Wert = gleiche Schlachten).
 */
export const KRIEG = Object.freeze({ friedenAbTage: 60, waffenruheTage: 360, zufallStart: 1200 });

/**
 * Schlacht. Effektive Stärke = Mann × (100 + Bonus) × Zufall (zufallMin … zufallMax Prozent), die größere siegt.
 * Verlierer verliert verlustGrund + verlustJeVerhaeltnis × (r − 1) Prozent (r = Verhältnis der effektiven Stärken,
 * höchstens 100 %), der Sieger siegerAnteil Prozent davon geteilt durch r. Verluste auf Scharen gerundet.
 * WARUM diese Zahlen (gemessen): 2.000 gegen 1.500 im Marsch siegen 90 %, gegen ein Lager in der Ebene 69 %, auf
 * Hügeln 48 %, im Gebirge 30 % — die Zahl entscheidet, das Gelände dreht knappe Fälle. Ein Sieg kostet im Mittel
 * 250 Mann, der Verlierer verliert 640–720: Siege kosten merklich, machen aber nie leer.
 * WARUM Treffradius 25 km: ein Tagesmarsch — geprüft wird die kürzeste Annäherung über den Tag, sonst zögen zwei
 * Heere, die sich entgegenkommen, aneinander vorbei (20 km Abstand → am Tagesende 30 km).
 * WARUM schutzTage 5: Der Verlierer zieht sich zurück; ohne Schutz träfe ihn der Sieger am nächsten Tag noch einmal.
 * WARUM aufloesenUnter 300: Ein Rest von 100–200 Mann ist kein Heer mehr, das sich lohnt zu verfolgen oder zu bezahlen.
 */
export const SCHLACHT = Object.freeze({
  trefferRadiusMeter: 25000,
  zufallMin: 75,
  zufallMax: 125,
  verteidigerProzent: 20,   // wer im Lager steht, während der Gegner marschiert
  // Bonus des Verteidigers nach dem Gelände seiner Zelle (Schlüssel aus data/gelaende.js; fehlt = 0)
  gelaendeProzent: Object.freeze({ huegel: 15, wald: 15, gebirge: 30, sumpf: 30 }),
  verlustGrundProzent: 30,
  verlustJeVerhaeltnisProzent: 40,
  siegerAnteilProzent: 50,
  aufloesenUnterMann: 300,
  schutzTage: 5,
});

/**
 * Belagerung. Dauer = grundTage + tageJeSchar × Scharen der Garnison bei Beginn, höchstens hoechstTage. Am Ende
 * stürmen die Belagerer gegen die Garnison mit Mauer (+mauerProzent); ohne Garnison fällt die Burg.
 * WARUM 30 Grundtage: Außerhalb der Hauptstädte steht beim Start keine Garnison — mit 20 fiele jede Burg nach drei
 * Wochen (Entscheidung 4). Paris (700 Mann) hält 30 + 28 = 58 Tage.
 * WARUM Mauer +100 %: 1.400 gegen 700 hinter Mauern ist ein Münzwurf (49 %), 2.000 gegen 700 gewinnt 95 % — eine
 * Hauptstadt nimmt nur, wer vorher ausbildet.
 * Verluste während der Belagerung (Seuche, Ausfälle, Hunger; Runde 7, Entscheidung 1): Verlustkonto je Seite, jeden
 * Tag + Scharen × Promille; je volle 1.000 fällt eine Schar (ohne Zufall). belagererPromilleJeTag 5 ≈ 5 % je 10 Tage,
 * garnisonPromilleJeTag 3 ≈ 3 % je 10 Tage.
 * WARUM ein Konto statt „alle 10 Tage 3 %, mindestens eine Schar“ (Frühwarnung Runde 7, gemessen): Die Mindest-Schar
 * hätte jedes Heer unter 1.700 Mann pauschal 100 Mann je 10 Tage gekostet — 300 Mann wären vor einer leeren Burg am
 * Sturmtag verschwunden, und die Garnison von Paris (700) wäre auf 200 geschrumpft (Sturm mit 1.500 Mann 100 % statt
 * 63 %): Belagern wäre leichter geworden, nicht teurer.
 * WARUM 5 / 3 (Belagerer / Garnison am Sturmtag, Sturmchance; vorher ohne Verluste):
 *   1.000 gegen leere Burg (30 Tage) → 900 · 1.500 gegen Paris 700 (58 Tage) → 1.200 / 600, 49 % (vorher 63 %)
 *   2.000 gegen 700 → 1.500 / 600, 84 % (95 %) · 300 gegen 0 oder 100 → keine Verluste · 5.000 gegen 1.500 (90 Tage)
 *   → 3.200 / 1.200, 90 % (100 %). Belagern kostet 10–35 % des Heers, eine Hauptstadt bleibt mit Übermacht nehmbar.
 *   Bei 4 / 2 verlöre die 700er-Garnison nichts (1.500 Mann nur noch 25 %), bei 6 / 4 fiele die Chance zu stark.
 */
export const BELAGERUNG = Object.freeze({
  grundTage: 30,
  tageJeSchar: 4,
  hoechstTage: 120,
  mauerProzent: 100,
  belagererPromilleJeTag: 5,
  garnisonPromilleJeTag: 3,
});

/**
 * Eingliederung einer eroberten Region (W7): Ertrag beginnt bei startProzent und steigt in `tage` gleichmäßig auf 100 %.
 * WARUM 30 % über 180 Tage: Eine Eroberung lohnt sich erst über Monate (die Normandie bringt erst 4 statt 12 Gold),
 * der Sold des Heers läuft sofort — Krieg ist eine Investition, kein schneller Gewinn.
 */
export const EINGLIEDERUNG = Object.freeze({ startProzent: 30, tage: 180 });

/** Meldungen im Spielstand: höchstens so viele (die ältesten fallen heraus; die Nummer zählt weiter). */
export const MELDUNGEN = Object.freeze({ hoechstens: 30 });
