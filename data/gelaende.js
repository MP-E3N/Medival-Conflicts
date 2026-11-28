/**
 * gelaende.js — Geländearten: Kennzahl je Rasterzelle, Name, Kartenfarbe, Wegkosten beim Regionswachstum.
 *
 * ZWECK:  Gemeinsame Tabelle für Kartenbauer (setzt die Kennzahl je Zelle), Grafiker (Farbe im Filter
 *         „Gelände“) und Oberfläche (Name im Regionsfenster). Wirkung auf Bewegung/Ertrag folgt ab M1/M2.
 * REGEL:  PROJEKT.md „Schnittstellen → Karte“. Index = Kennzahl in `karte.gelaende`. Nur hinten anhängen.
 * FELDER: wachstum = Kosten je Schritt, wenn Regionen beim Kartenbau über diese Zelle wachsen (nur Kartenbau,
 *         NICHT die Marschkosten der Heere — die legt die Spielmechanik ab M2 selbst fest).
 *         WARUM teure Wüste: Sonst greifen Küstenregionen tief in die Sahara; so bekommen sie die Oasen-Hauptorte.
 */

/** @typedef {{ schluessel: string, name: string, farbe: string, wachstum: number }} GelaendeDef */

/** @type {GelaendeDef[]} */
export const GELAENDE_ARTEN = [
  { schluessel: 'meer', name: 'Meer', farbe: '#264a62', wachstum: 0 },
  { schluessel: 'ebene', name: 'Ebene', farbe: '#a7b66e', wachstum: 1 },
  { schluessel: 'wald', name: 'Wald', farbe: '#4f7a3c', wachstum: 1.2 },
  { schluessel: 'huegel', name: 'Hügelland', farbe: '#a08a5a', wachstum: 1.5 },
  { schluessel: 'gebirge', name: 'Gebirge', farbe: '#8a8378', wachstum: 3 },
  { schluessel: 'wueste', name: 'Wüste', farbe: '#d8c38a', wachstum: 2.5 },
  { schluessel: 'steppe', name: 'Steppe', farbe: '#c2b878', wachstum: 1 },
  { schluessel: 'sumpf', name: 'Sumpf', farbe: '#5f7a5f', wachstum: 2 },
];

/** Kennzahlen als Namen, damit im Code nie `gelaende === 4` steht. */
export const G = Object.freeze({ MEER: 0, EBENE: 1, WALD: 2, HUEGEL: 3, GEBIRGE: 4, WUESTE: 5, STEPPE: 6, SUMPF: 7 });

/**
 * Schwellen, nach denen aus Höhe und Kämmen eine Geländeart wird.
 * WARUM Gebirge allein über `hoehenwert`: Geländeart und Relief sollen deckungsgleich sein (Grafiker, Runde 1).
 * Hügel kommen nur aus dem Kammanteil: Eine Hochfläche (Meseta, Anatolien) ist hoch, aber nicht hügelig.
 */
export const GELAENDE_REGELN = Object.freeze({
  gebirgeAb: 0.5,         // hoehenwert ≥ 0,5 → Gebirge
  huegelAb: 0.17,         // Kammanteil ≥ 0,17 (und kein Gebirge) → Hügelland
  wachstumJeHoehe: 3,     // zusätzliche Wachstumskosten je Höheneinheit → Grenzen folgen den Kämmen
});
