/**
 * gebaeude.js — die Gebäude einer Holding: Kosten, Bauzeit, Wirkung, Unterhalt, Bedingung.
 *
 * ZWECK:  Wenige, klar lesbare Gebäude (PROJEKT.md §3). Vier bringen Gold (M1), die Kaserne (M2) schaltet das
 *         Ausbilden frei, Mauern kommen mit M3. Jedes Gebäude steht je Holding höchstens einmal, und je Holding läuft
 *         ein Bau zur Zeit.
 * REGEL:  Protokoll Runde 2, Entscheidung 5: Median-Amortisation je Gold-Gebäude 30–60 Monate, höchstens 30 % nicht
 *         lohnende Bauplätze (> 120 Monate) je Typ, Ausbau nicht vor Monat 36. Reihenfolge = Anzeige im
 *         Regionsfenster; nur hinten anhängen (Schlüssel stehen im Spielstand).
 * FELDER: kosten (Gold, sofort beim Baubeginn) · bauTage (Spieltage, 30 = 1 Monat) · unterhalt (Gold je Monat,
 *         erst ab Fertigstellung) · wirkung (Gold je Monat, Art siehe unten) · bedingung (wo man bauen darf).
 *         wirkung.art: 'land'        → faktor × Landertrag der Region
 *                      'grundertrag' → prozent vom Grundertrag (ohne Gebäude, also keine Zinseszinsen)
 *                      'fest'        → betrag
 *                      'bergland'    → faktor × Anteil Hügel + Gebirge an der Region (0..1)
 *                      'keine'       → kein Gold (Kaserne: schaltet AUSBILDEN frei, data/heere.js)
 *         wirkungText (optional): Text der Wirkung im Regionsfenster statt „+12 Gold“.
 *         bedingung.art: 'kueste' (Region grenzt ans Meer) · 'bergland' (Anteil Hügel + Gebirge ≥ ab)
 * WARUM diese Zahlen: Langlauf Runde 2 über 20 Jahre (Bericht der Spielmechanik). Median-Amortisation Gutshof 33,
 *        Markt 56, Hafen 45, Bergwerk 56 Monate; nicht lohnend 11 % / 11 % / 0 % / 0 %; Ausbau mit gierigem Bauer
 *        Median Monat 49. Billigere Gebäude (120–200 Gold) waren ein Selbstläufer: alles war nach 2 Jahren gebaut.
 *        Gutshof kostet genau das Startgold (300): Am ersten Tag ist genau ein Bau möglich.
 */

/**
 * @typedef {{ art: 'land'|'grundertrag'|'fest'|'bergland'|'keine', faktor?: number, prozent?: number, betrag?: number }} Wirkung
 * @typedef {{ art: 'kueste'|'bergland', ab?: number }} Bedingung
 * @typedef {{ schluessel: string, name: string, kosten: number, bauTage: number, unterhalt: number,
 *   wirkung: Wirkung, wirkungText?: string, bedingung: Bedingung|null, erklaerung: string }} GebaeudeDef
 */

/** @type {GebaeudeDef[]} */
export const GEBAEUDE = [
  {
    schluessel: 'gutshof', name: 'Gutshof', kosten: 300, bauTage: 120, unterhalt: 3,
    wirkung: { art: 'land', faktor: 2 }, bedingung: null,
    erklaerung: 'Bringt das Doppelte des Landertrags dazu. Lohnt sich auf gutem, weitem Land.',
  },
  {
    schluessel: 'markt', name: 'Markt', kosten: 500, bauTage: 180, unterhalt: 4,
    wirkung: { art: 'grundertrag', prozent: 100 }, bedingung: null,
    erklaerung: 'Verdoppelt den Grundertrag der Holding. Lohnt sich in Städten und Hauptstädten.',
  },
  {
    schluessel: 'hafen', name: 'Hafen', kosten: 450, bauTage: 150, unterhalt: 2,
    wirkung: { art: 'fest', betrag: 12 }, bedingung: { art: 'kueste' },
    erklaerung: 'Fester Ertrag, nur wenn die Region ans Meer grenzt.',
  },
  {
    schluessel: 'bergwerk', name: 'Bergwerk', kosten: 450, bauTage: 180, unterhalt: 3,
    wirkung: { art: 'bergland', faktor: 30 }, bedingung: { art: 'bergland', ab: 0.25 },
    erklaerung: 'Ertrag nach dem Anteil an Hügeln und Gebirge, erst ab einem Viertel Bergland.',
  },
  {
    // M2 (Runde 3): kostet genau das Startgold → an Tag 0 entweder Gutshof oder Kaserne.
    // WARUM wirkungText ein Wort: „Truppen ausbilden“ brach die Gebäudezeile im Regionsfenster um (Testrunde 3).
    schluessel: 'kaserne', name: 'Kaserne', kosten: 300, bauTage: 90, unterhalt: 2,
    wirkung: { art: 'keine' }, wirkungText: 'Ausbildung', bedingung: null,
    erklaerung: 'Hier kannst du Truppen ausbilden, eine Ausbildung zur Zeit. Bringt selbst kein Gold.',
  },
];
