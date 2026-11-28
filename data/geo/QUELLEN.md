# Geodaten — Quellen und Lizenzen

| Datei | Inhalt | Quelle | Lizenz |
|---|---|---|---|
| `land.js` | Landflächen 1:50 Mio., 156 Polygone, zugeschnitten auf lon −13…64 / lat 18…62 | Natural Earth (naturalearthdata.com) über github.com/martynafford/natural-earth-geojson; übernommen aus `Projekte/RomMapPainter/land.js` (nur `window.LAND_GEO` → `export const`) | Public Domain |

**Bekannte Lücke:** Der Zuschnitt endet bei 62° Nord. Nordskandinavien und Finnland fehlen. Für eine
vollständige Karte bräuchte es die ungeschnittenen Natural-Earth-Daten. Das wäre ein Download und braucht
vorher die Zustimmung des Nutzers.

Regionen, Reiche, Gebirge und Landschaftszonen sind **eigene Festlegungen** (historische Hauptorte um 1200,
grobe Nachzeichnung aus Allgemeinwissen) in `data/regionen.js`, `data/reiche.js`, `data/gebirge.js` und
`data/landschaft.js`, nicht aus einem anderen Spiel übernommen.

**Korrekturen am Raster** (`MEERENGEN` in `data/karte.js`): Die Dardanellen sind bei 0,1° zu schmal und werden
als 1-Zellen-Kanal aufgeschnitten; zwei Zellen stellen die Halbinsel Gallipoli wieder her (Runde 1).
