/**
 * reiche.js — Reiche zum Spielstart (um 1200).
 *
 * ZWECK:  Name und Kartenfarbe je Reich. Die Zuordnung der Regionen steht in data/regionen.js.
 * REGEL:  PROJEKT.md „Karte“. `schluessel` ist die feste Kennung (Kleinbuchstaben, ohne Umlaute).
 *         Reihenfolge = Reichs-ID, nur hinten anhängen. Benachbarte Reiche brauchen klar verschiedene Farben,
 *         kein Reich in Pergamentfarbe (`#efe6d2`, Hintergrund der Oberfläche).
 * WARUM so zugeschnitten (Spielbarkeit vor Genauigkeit):
 *   - Das Heilige Römische Reich ist in die Lager des Thronstreits zerlegt (Staufer gegen Welfen) plus Bayern,
 *     Österreich, Böhmen und die lombardischen Städte. Als ein Reich würde es die Mitte der Karte erdrücken.
 *   - England ist das angevinische Reich (mit Normandie und Aquitanien) — der große Gegenspieler Frankreichs.
 *   - Eingeklappt (Frühwarnung): León → Kastilien, Serbien → Ungarn (Emmerich nennt sich ab 1202 König von
 *     Serbien), Kilikien → Kreuzfahrer (Bund mit Antiochia). Die Abbasiden entfallen: Bagdad liegt am Ostrand,
 *     Nordmesopotamien gehört zur Ayyubiden-Region Dschasira. Die Balten bleiben: ihre Länder hätten sonst
 *     keinen sinnvollen Herrn.
 */

/** @typedef {{ schluessel: string, name: string, farbe: string }} ReichDef */

/** @type {ReichDef[]} */
export const REICHE = [
  { schluessel: 'frankreich', name: 'Frankreich', farbe: '#3657b0' },
  { schluessel: 'england', name: 'England', farbe: '#c0303a' },
  { schluessel: 'schottland', name: 'Schottland', farbe: '#6fa8dc' },
  { schluessel: 'irland', name: 'Irland', farbe: '#4caf50' },
  { schluessel: 'kastilien', name: 'Kastilien', farbe: '#a0459a' },
  { schluessel: 'portugal', name: 'Portugal', farbe: '#1f7a6d' },
  { schluessel: 'aragon', name: 'Aragón', farbe: '#e8b830' },
  { schluessel: 'almohaden', name: 'Almohaden', farbe: '#5e7d2a' },
  { schluessel: 'staufer', name: 'Staufer', farbe: '#e07b28' },
  { schluessel: 'welfen', name: 'Welfen', farbe: '#7a4a2a' },
  { schluessel: 'bayern', name: 'Bayern', farbe: '#2c8fbf' },
  { schluessel: 'oesterreich', name: 'Österreich', farbe: '#ff7043' },
  { schluessel: 'boehmen', name: 'Böhmen', farbe: '#b39ddb' },
  { schluessel: 'lombardei', name: 'Lombardischer Bund', farbe: '#9ccc65' },
  { schluessel: 'venedig', name: 'Venedig', farbe: '#4dd0e1' },
  { schluessel: 'kirchenstaat', name: 'Kirchenstaat', farbe: '#ffeb3b' },
  { schluessel: 'sizilien', name: 'Sizilien', farbe: '#8e3a6e' },
  { schluessel: 'ungarn', name: 'Ungarn', farbe: '#2e7d32' },
  { schluessel: 'bulgarien', name: 'Bulgarien', farbe: '#a1887f' },
  { schluessel: 'byzanz', name: 'Byzanz', farbe: '#6a1b9a' },
  { schluessel: 'polen', name: 'Polen', farbe: '#b02850' },
  { schluessel: 'balten', name: 'Baltische Stämme', farbe: '#556b2f' },
  { schluessel: 'daenemark', name: 'Dänemark', farbe: '#f48fb1' },
  { schluessel: 'schweden', name: 'Schweden', farbe: '#1e4f91' },
  { schluessel: 'norwegen', name: 'Norwegen', farbe: '#78909c' },
  { schluessel: 'nowgorod', name: 'Nowgorod', farbe: '#c2a26a' },
  { schluessel: 'wladimir', name: 'Wladimir-Susdal', farbe: '#7e57c2' },
  { schluessel: 'kiew', name: 'Kiew', farbe: '#4db6ac' },
  { schluessel: 'kumanen', name: 'Kumanen', farbe: '#ffb74d' },
  { schluessel: 'georgien', name: 'Georgien', farbe: '#c62828' },
  { schluessel: 'rum', name: 'Sultanat Rum', farbe: '#4e9a8a' },
  { schluessel: 'kreuzfahrer', name: 'Kreuzfahrerstaaten', farbe: '#e57373' },
  { schluessel: 'ayyubiden', name: 'Ayyubiden', farbe: '#d8b860' },
];
