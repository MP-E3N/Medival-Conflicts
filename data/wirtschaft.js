/**
 * wirtschaft.js — Spielwerte der Wirtschaft: Startgold, Grundertrag je Holding, reiche Städte, Hauptstädte,
 *                 Buchungsarten des Kassenbuchs.
 *
 * ZWECK:  Alle Zahlen, aus denen das monatliche Gold einer Holding entsteht, an einer Stelle.
 * REGEL:  PROJEKT.md §3 „Spielidee“ und Protokoll Runde 2, Entscheidungen 3–5. Gold ist immer eine ganze Zahl.
 *         Städte und Hauptstädte stehen als **Ortsname** (Hauptort aus data/regionen.js), nicht als ID: lesbar,
 *         und `datenFehlerWirtschaft(karte)` in src/sim/lage.js meldet jeden Tippfehler.
 * QUELLE: Eigene Auswahl (Allgemeinwissen um 1200), keine Werte aus einem anderen Spiel (E-002).
 * WARUM Grundertrag aus mehreren Posten: Das vorherrschende Gelände allein taugt nicht (70 von 100 Regionen sind
 *        „Ebene“), und ungedeckelte Fläche machte Wüste und Rus reich (Messung Frühwarnung Runde 2).
 */

/** Gold, mit dem jedes Reich beginnt (gleich für alle: genau ein Bau, hilft kleinen Reichen). */
export const START_GOLD = 300;

/**
 * Grundertrag einer Holding in Gold je Monat (ohne Gebäude).
 * Land = Bodengüte (Mittel aus BODENWERT über alle Zellen der Region, 0..1) × Fläche bis `landDeckelZellen`,
 *        je `landZellenJePunkt` Zellen 1 Gold, mindestens `landMindestens`. Ergebnis heute 1–10.
 */
export const GRUNDERTRAG = Object.freeze({
  abgaben: 4,             // jede Holding, gleich viel — flacher Sockel dämpft den Vorteil großer Reiche
  kueste: 2,              // Region grenzt ans Meer
  hof: 5,                 // Hauptstadt des Besitzers
  landDeckelZellen: 1000, // darüber zählt Fläche nicht mehr (sonst wären Sahara und Rus die reichsten Länder)
  landZellenJePunkt: 100, // 100 gute Zellen = 1 Gold Landertrag
  landMindestens: 1,
});

/** Bodenwert je Geländeart (Schlüssel aus data/gelaende.js): wie viel eine Zelle zum Landertrag beiträgt. */
export const BODENWERT = Object.freeze({
  meer: 0, ebene: 1, wald: 0.5, huegel: 0.7, gebirge: 0.2, wueste: 0.1, steppe: 0.4, sumpf: 0.2,
});

/**
 * Reiche Städte (Ortsname → Gold je Monat). WARUM: Ohne sie wäre Paris (9 Gold) ärmer als Irland (15).
 * Große Städte +8, Handelsstädte +4. Sie sind die lohnenden Ziele für Kriege ab M3.
 */
export const STAEDTE = Object.freeze({
  Konstantinopel: 8, Kairo: 8, Paris: 8, Venedig: 8, Sevilla: 8, Palermo: 8,
  'Brügge': 4, Mailand: 4, 'Köln': 4, London: 4, Pisa: 4, Rom: 4, Damaskus: 4, Tunis: 4,
  Kiew: 4, Nowgorod: 4, Thessaloniki: 4, Barcelona: 4, Neapel: 4, Marrakesch: 4,
});

/**
 * Hauptstadt jedes Reichs beim Spielstart (Reichs-Schlüssel → Ortsname), historisch um 1200.
 * Im Spielstand steht danach die Regions-ID (`zustand.reiche[r].hauptstadt`, kann sich ab M3 ändern).
 * WARUM eigene Liste: „erste Region des Reichs“ ergab England = Normandie, Byzanz = Bithynien, Kiew = Smolensk.
 */
export const HAUPTSTAEDTE = Object.freeze({
  frankreich: 'Paris', england: 'London', schottland: 'Scone', irland: 'Cashel', kastilien: 'Burgos',
  portugal: 'Coimbra', aragon: 'Saragossa', almohaden: 'Marrakesch', staufer: 'Ulm', welfen: 'Braunschweig',
  bayern: 'Regensburg', oesterreich: 'Wien', boehmen: 'Prag', lombardei: 'Mailand', venedig: 'Venedig',
  kirchenstaat: 'Rom', sizilien: 'Palermo', ungarn: 'Gran', bulgarien: 'Tarnowo', byzanz: 'Konstantinopel',
  polen: 'Krakau', balten: 'Kernave', daenemark: 'Roskilde', schweden: 'Uppsala', norwegen: 'Bergen',
  nowgorod: 'Nowgorod', wladimir: 'Wladimir', kiew: 'Kiew', kumanen: 'Scharukan', georgien: 'Tiflis',
  rum: 'Konya', kreuzfahrer: 'Antiochia', ayyubiden: 'Kairo',
});

/** Namen der Ertragsposten einer Holding (Tooltip im Regionsfenster). Gebäude bringen ihren Namen selbst mit. */
export const ERTRAGSPOSTEN = Object.freeze({
  abgaben: 'Abgaben', land: 'Land', stadt: 'Stadt', kueste: 'Küste', hof: 'Hof',
  eingliederung: 'Eingliederung', // M3: Minus-Posten einer eroberten Region (Buchungsart „eingliederung“)
});

/**
 * Buchungsarten des Kassenbuchs. richtung +1 = Einnahme (Betrag ≥ 0), −1 = Ausgabe (Betrag ≤ 0).
 * `regelmaessig` = gehört zum monatlichen Saldo („Gold 1.240 (+35)“); Startgold und Bauten sind einmalig.
 * REGEL: Nur hinten anhängen (M2: sold, M3: beute …). Gebucht wird nur über `buche()` in src/sim/kasse.js.
 */
export const BUCHUNGSARTEN = [
  { schluessel: 'start', name: 'Startgold', richtung: 1, regelmaessig: false },
  { schluessel: 'ertrag', name: 'Holdings', richtung: 1, regelmaessig: true },
  { schluessel: 'gebaeude', name: 'Gebäude', richtung: 1, regelmaessig: true },
  { schluessel: 'unterhalt', name: 'Unterhalt', richtung: -1, regelmaessig: true },
  { schluessel: 'bau', name: 'Bauten', richtung: -1, regelmaessig: false },
  { schluessel: 'sold', name: 'Sold', richtung: -1, regelmaessig: true },          // M2: Heere je Monat
  { schluessel: 'ausbildung', name: 'Ausbildung', richtung: -1, regelmaessig: false }, // M2: Befehl AUSBILDEN
  // M3: Abzug eroberter Regionen, solange sie eingegliedert werden (Ertrag erst 30 %, Runde 6 Entscheidung 5)
  { schluessel: 'eingliederung', name: 'Eingliederung', richtung: -1, regelmaessig: true },
];
