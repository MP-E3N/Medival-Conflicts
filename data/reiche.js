/**
 * reiche.js — Reiche zum Spielstart (um 1200).
 *
 * ZWECK:  Name und Kartenfarbe je Reich. Die Zuordnung der Regionen steht in data/regionen.js.
 * REGEL:  PROJEKT.md „Karte“. `schluessel` ist die feste Kennung (Kleinbuchstaben, ohne Umlaute).
 * STAND:  ROHFASSUNG der Projektleitung für das Grundgerüst. Der Kartenbauer ersetzt sie in Runde 1.
 */

/** @typedef {{ schluessel: string, name: string, farbe: string }} ReichDef */

/** @type {ReichDef[]} */
export const REICHE = [
  { schluessel: 'frankreich', name: 'Frankreich', farbe: '#3b5ba5' },
  { schluessel: 'england', name: 'England', farbe: '#b23a3a' },
  { schluessel: 'schottland', name: 'Schottland', farbe: '#5a7fb8' },
  { schluessel: 'irland', name: 'Irland', farbe: '#4f9a55' },
  { schluessel: 'hrr', name: 'Heiliges Römisches Reich', farbe: '#d2b04a' },
  { schluessel: 'boehmen', name: 'Böhmen', farbe: '#c9853a' },
  { schluessel: 'kirchenstaat', name: 'Kirchenstaat', farbe: '#e8e0c8' },
  { schluessel: 'sizilien', name: 'Sizilien', farbe: '#8fbf4a' },
  { schluessel: 'venedig', name: 'Venedig', farbe: '#3aa39c' },
  { schluessel: 'kastilien', name: 'Kastilien', farbe: '#d9a63a' },
  { schluessel: 'portugal', name: 'Portugal', farbe: '#2f7d5a' },
  { schluessel: 'aragon', name: 'Aragón', farbe: '#e0c040' },
  { schluessel: 'almohaden', name: 'Almohaden', farbe: '#6b8f3a' },
  { schluessel: 'ayyubiden', name: 'Ayyubiden', farbe: '#c9b27a' },
  { schluessel: 'byzanz', name: 'Byzanz', farbe: '#8a3d8f' },
  { schluessel: 'rum', name: 'Sultanat Rum', farbe: '#5f8f7a' },
  { schluessel: 'kiew', name: 'Kiew', farbe: '#7a9c3a' },
  { schluessel: 'nowgorod', name: 'Nowgorod', farbe: '#9a6a4a' },
  { schluessel: 'polen', name: 'Polen', farbe: '#c04a5a' },
  { schluessel: 'ungarn', name: 'Ungarn', farbe: '#4a8a4a' },
  { schluessel: 'daenemark', name: 'Dänemark', farbe: '#a04040' },
  { schluessel: 'schweden', name: 'Schweden', farbe: '#3a6ab0' },
  { schluessel: 'norwegen', name: 'Norwegen', farbe: '#6a4a8a' },
  { schluessel: 'bulgarien', name: 'Bulgarien', farbe: '#5a9a6a' },
  { schluessel: 'georgien', name: 'Georgien', farbe: '#b0603a' },
];
