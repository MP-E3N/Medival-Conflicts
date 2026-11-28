/**
 * gelaende.js — Geländearten: Kennzahl je Rasterzelle, Name, Kartenfarbe.
 *
 * ZWECK:  Gemeinsame Tabelle für Kartenbauer (setzt die Kennzahl je Zelle), Grafiker (Farbe im Filter
 *         „Gelände“) und Oberfläche (Name im Regionsfenster). Wirkung auf Bewegung/Ertrag folgt ab M1/M2.
 * REGEL:  PROJEKT.md „Schnittstellen → Karte“. Index = Kennzahl in `karte.gelaende`. Nur hinten anhängen.
 */

/** @typedef {{ schluessel: string, name: string, farbe: string }} GelaendeDef */

/** @type {GelaendeDef[]} */
export const GELAENDE_ARTEN = [
  { schluessel: 'meer', name: 'Meer', farbe: '#264a62' },
  { schluessel: 'ebene', name: 'Ebene', farbe: '#a7b66e' },
  { schluessel: 'wald', name: 'Wald', farbe: '#4f7a3c' },
  { schluessel: 'huegel', name: 'Hügelland', farbe: '#a08a5a' },
  { schluessel: 'gebirge', name: 'Gebirge', farbe: '#8a8378' },
  { schluessel: 'wueste', name: 'Wüste', farbe: '#d8c38a' },
  { schluessel: 'steppe', name: 'Steppe', farbe: '#c2b878' },
  { schluessel: 'sumpf', name: 'Sumpf', farbe: '#5f7a5f' },
];

/** Kennzahlen als Namen, damit im Code nie `gelaende === 4` steht. */
export const G = Object.freeze({ MEER: 0, EBENE: 1, WALD: 2, HUEGEL: 3, GEBIRGE: 4, WUESTE: 5, STEPPE: 6, SUMPF: 7 });
