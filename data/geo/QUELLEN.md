# Geodaten — Quellen und Lizenzen

| Datei | Inhalt | Quelle | Lizenz |
|---|---|---|---|
| `land.js` | Landflächen 1:50 Mio., 156 Polygone, zugeschnitten auf lon −13…64 / lat 18…62 | Natural Earth (naturalearthdata.com) über github.com/martynafford/natural-earth-geojson; übernommen aus `Projekte/RomMapPainter/land.js` (nur `window.LAND_GEO` → `export const`) | Public Domain |

**Bekannte Lücke:** Der Zuschnitt endet bei 62° Nord. Nordskandinavien und Finnland fehlen. Für eine
vollständige Karte bräuchte es die ungeschnittenen Natural-Earth-Daten. Das wäre ein Download und braucht
vorher die Zustimmung des Nutzers.

Regionen, Reiche und Gebirge sind **eigene Festlegungen** (historische Hauptorte um 1200, Allgemeinwissen) in
`data/regionen.js`, `data/reiche.js` und `data/gebirge.js`, nicht aus einem anderen Spiel übernommen.
