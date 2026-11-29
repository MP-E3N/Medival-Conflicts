# Bannerland — Echtzeit-Strategie im mittelalterlichen Europa

Ein eigenes Strategiespiel im Genre von *Knights of Honor II*: Europa um 1200 auf einer 3D-Karte. Man erobert
Regionen, baut in seinen Holdings, verdient Gold, bildet Heere aus und führt Kriege, alles in Echtzeit mit Pause.
Das Spiel ist **kein Nachbau**: Mechaniken des Genres ja, aber eigener Name, eigene Grafik, eigene Regionen und
eigene Zahlen (E-002). Gebaut von einem KI-Entwicklerteam (`.claude/team/TEAM.md`).

> **Pflege dieser Datei:** Die Projektleitung aktualisiert sie am Ende jeder Runde: Meilenstein-Stand,
> Schnittstellen, Aufbau und eine Zeile im Änderungsprotokoll unten. Der aktuelle Arbeitsstand steht in `HANDOFF.md`.

## 1. Was das Spiel können soll (Nutzerwunsch 2026-11-28)
| # | Wunsch | Meilenstein |
|---|---|---|
| W1 | Karte mit Regionen, die eingenommen werden können | M0 (Karte), M3 (Einnahme) |
| W2 | Gebäude bauen | M1 |
| W3 | Geldeinnahmen pro Holding | M1 |
| W4 | Kriege erklären | M3 |
| W5 | Armeen ausbilden | M2 |
| W6 | Armeen auf der Karte verlegen und in Holdings stationieren | M2 |
| W7 | Herrschaftsbereich aneignen (eroberte Regionen werden Teil des eigenen Reichs, Grenzen wandern) | M3 |
| W8 | Filter für Kartenansichten: Gelände, Einnahmen, Ausgaben (dazu: Reiche) | M0 (Reiche, Gelände), M1 (Einnahmen, Ausgaben) |
| W9 | Ein **simples HUD**, nicht so zugestopft wie bei KoH2 | ab M0, in jeder Runde geprüft |
| W10 | Armeen **frei** bewegen, nicht nur von Burg zu Burg; mit **Strg** Wegpunkte setzen, die das Heer der Reihe nach abläuft (Nutzerwunsch 2026-11-28 nach M2) | M2b (Runde 4) |

**W7 genauer (vom Nutzer bestätigt 2026-11-29):** Eine eingenommene Region gehört sofort dem Eroberer und färbt
sich um. Sie bringt zunächst weniger Gold und wird über einige Monate voll eingegliedert.

## 2. Was es bewusst NICHT hat (Nutzerwunsch)
- keine komplizierte Diplomatie (nur Krieg erklären und Frieden schließen)
- vorerst kein Handel
- keine Glaubens- und Kulturmechaniken
- keine aufwendigen Animationen (Heere gleiten als Figur über die Karte, Schlachten werden berechnet, nicht gezeigt)

## 3. Spielidee in einem Absatz
Jede **Region** hat genau eine **Holding** (Burg oder Stadt am Hauptort). Holdings bringen jeden Monat **Gold**.
Mit Gold baut man in der Holding **Gebäude**: mehr Ertrag, Truppen, Mauern. Ihr Unterhalt ist eine Ausgabe. In
Holdings bildet man **Heere** aus, zieht sie per Rechtsklick über die Karte und **stationiert** sie in eigenen
Holdings als Garnison. Wer einem Nachbarn den **Krieg erklärt**, kann dessen Holdings belagern und einnehmen. Die
Region wechselt dann den Besitzer, und der **Herrschaftsbereich** wächst. KI-Reiche tun dasselbe.

## 4. Meilensteine
| | Inhalt | Stand |
|---|---|---|
| **M0 Karte** | Europa um 1200: 100 Regionen, 33 Reiche, Gelände + Relief, Grenzen, Holdings, Namen, Kamera, Auswahl, Filter Reiche/Gelände, schlichtes HUD | **gebaut in Runde 1** (2026-11-28), Abnahme durch den Nutzer offen; danach Pflege-Durchgang |
| **M1 Wirtschaft** | Reich wählen (Tag 0), Gold je Holding (monatlich), 4 Gebäude (Gutshof, Markt, Hafen, Bergwerk), Einnahmen/Ausgaben in Leiste und Regionsfenster, Filter Einnahmen/Ausgaben | **gebaut in Runde 2** (2026-11-28), Abnahme durch den Nutzer offen |
| **M2 Heere** | Kaserne + Ausbilden (100–300 Mann), Startheere, Sold, Desertion bei Schulden, per Rechtsklick verlegen (Wegfindung über Land, Seefahrt, Meerengen), in Holdings stationieren (zusammengelegt), Heer-Fenster | **gebaut in Runde 3** (2026-11-28), vom Nutzer abgenommen („sieht gut aus“) |
| **M2b Freie Bewegung** | Heere auf jeden Punkt eigenen Landes schicken (Burg = stationieren, Feld = Feldlager), Strg + Rechtsklick hängt Wegpunkte an (höchstens 8), Route mit Wegpunkt-Marken + Vorschau, Gleiten beim Umlenken, Zusammenlegen/Teilen im Lager; Runde 5 nach Nutzertest: glatte geschwungene Routen + Figur gleitet darauf, rote Stücke über langsamem Gelände, Rahmenauswahl, Abteilen | **gebaut in Runde 4 + 5** (2026-11-28/29), Nutzertest Runde 4 → Feedback in Runde 5 umgesetzt, Abnahme offen |
| **M3 Krieg** | Krieg erklären (2 Klicks), Heere im Feindesland, Schlacht berechnet (Begegnung im Feld, Rückzug), Belagerung + Sturm, Einnahme → Besitz wechselt + Eingliederung 30 → 100 % in 6 Monaten (W7), neue Hauptstadt, Vernichtung, Frieden (Status quo, Waffenruhe), Heimkehr, Meldungszeile, ⚔ in der Leiste, Feind-/Belagerungsringe | **gebaut in Runde 6** (2026-11-29), vom Nutzer abgenommen („sieht gut aus“); KI-Reiche handeln noch nicht (M4). **Runde 7:** Verluste beim Belagern (Verlustkonto), Schwerter-Zeichen über belagerten Burgen, Auswahlring um die gewählte Burg, Pflege nach M3 |
| M4 KI-Reiche | KI baut, bildet aus, erklärt Kriege, verteidigt | offen |
| M5 Rund machen | Siegbedingung, Speichern/Laden, Balance, Spieltest | offen |

## 5. Starten
```
cd Bannerland
npm install        # nur beim ersten Mal (three, vite)
npm run dev        # → http://localhost:5181
npm test           # Tests ohne Browser (Node)
npm run regeln     # Regel-Prüfer des Lead-Programmierers (ab Runde 1)
```
In der Claude-App: Vorschau „bannerland“ (Port 5181).

## 6. Steuerung
| Eingabe | Wirkung |
|---|---|
| W A S D / Pfeile | Karte verschieben |
| rechte oder mittlere Maustaste ziehen (ab 5 px) | Karte verschieben |
| Mausrad | zoomen (zum Mauszeiger hin) |
| Linksklick | Heer wählen (Heer-Fenster), sonst Region (Regionsfenster) |
| Rechtsklick (ohne Ziehen) | gewähltes eigenes Heer marschieren lassen: auf eine Burg = stationieren, aufs Feld = Feldlager, auf ein eigenes stehendes Heer = zusammenlegen; ersetzt die Route |
| Strg + Rechtsklick | Wegpunkt an die Route anhängen (höchstens 8); Strg gehalten = Vorschau ab dem letzten Wegpunkt |
| Linksklick ziehen | Rahmen: alle eigenen Heere darin wählen (Umschalt = hinzufügen); Rechtsklick schickt dann alle los |
| Regionsfenster einer fremden Region „Krieg erklären“ | zweimal klicken („Wirklich Krieg?“); im Krieg „Frieden“ (frühestens nach 60 Tagen) |
| Rechtsklick auf feindliche Burg / feindliches Heer | belagern (das Heer lagert neben der Burg) / angreifen (dorthin ziehen) |
| Heer-Fenster „Abteilen“ | −/+ in 100ern oder „Hälfte“: der nächste Rechtsklick schickt nur diesen Teil los (danach gewählt) |
| Esc | erst Hilfe schließen, dann Auswahl aufheben |
| Leertaste | Pause an/aus |
| 1 / 2 / 3 | Tempo 1× / 2× / 4× |
| P / G | Kartenfilter Reiche / Gelände |
| H oder „?“ | Hilfe ein/aus |

Die verbindliche Tastentabelle ist `src/ui/tasten.js` (seit Pflege nach M0): `main.js`, HUD, Hilfe und Tooltips
lesen nur von dort, `tests/tasten.mjs` prüft das. Diese Tabelle hier ist die Übersicht für Menschen.

## 7. Technik
| Baustein | Wahl | Warum |
|---|---|---|
| Darstellung | **Three.js r187** (WebGL) | wie Probefahrt/Schwarmfront; meistgenutzte Web-3D-Bibliothek → KI schreibt sie zuverlässig |
| Werkzeug | **Vite 8** | Sekundenstart, Live-Neuladen, später `npm run build` → statische Seite |
| Simulation | eigenes JS in `src/sim/`, ohne DOM | in Node testbar, deterministisch → später KI-Tests, Speichern, evtl. Mehrspieler |
| Geodaten | Natural Earth 1:50 Mio. (Public Domain) | aus RomMapPainter übernommen, kein Download nötig (`data/geo/QUELLEN.md`) |
| Grafik-Assets | im Code erzeugt (Geometrie, Texturen) | keine Lizenzfragen |

Begründungen: `docs/ENTSCHEIDUNGEN.md`. Recherche zum Genre: `docs/RECHERCHE.md`. Codestil: `docs/CODESTIL.md`.

## 8. Aufbau
| Datei/Ordner | Inhalt | Besitzer |
|---|---|---|
| `index.html`, `src/main.js`, `src/eingabe.js`, `src/heerauswahl.js`, `src/testhilfen.js` | Seite, Hauptschleife, Eingabe, Heer-Auswahl und Route, `window.spiel` | Projektleitung |
| `src/kern/`, `tools/`, `docs/CODESTIL.md` | gemeinsame Hilfsfunktionen, Regel-Prüfer, Codestil | Lead-Programmierer |
| `src/sim/karte/`, `data/karte.js`, `data/regionen.js`, `data/reiche.js`, `data/gelaende.js`, `data/gebirge.js`, `data/geo/` | Europa-Raster, Regionen, Reiche, Gelände, Höhen | Kartenbauer |
| `src/grafik/` | Renderer, 3D-Karte, Relief, Meer, Grenzen, Holdings, Beschriftung, Kamera | Grafiker |
| `src/ui/`, `src/style.css` | HUD, Regionsfenster (mit Krieg-Abschnitt `krieg.js`), Heer-Fenster, Meldungszeile (`meldungen.js`), Filterleiste, Hilfe | Oberfläche |
| `src/sim/` (außer `karte/`, `ki/`), `data/zeit.js`, `data/gebaeude.js`, `data/wirtschaft.js`, `data/heere.js`, `data/krieg.js` | Spielstand, Tick, Kalender, Befehle, Wirtschaft, Heere, Wegfindung, Krieg (Schlacht, Belagerung, Einnahme, Erreichbarkeit, Meldungen) | Spielmechanik |
| `src/sim/ki/` | KI-Reiche | KI (ab M4) |
| `tests/` | Tests ohne Browser | Prüfer |

## 9. Schnittstellen (nur nach Absprache im Meeting ändern, Lead-Programmierer zeichnet ab)

### Karte — `erstelleKarte()` in `src/sim/karte/erzeugen.js`
Unveränderlich, entsteht bei jedem Start gleich neu, steht **nicht** im Spielstand (E-003).
```
karte = {
  breite, hoehe,                 // Rasterzellen (570 × 325 bei 0,1°), Zeile 0 = Norden
  zellBreite, zellTiefe,         // km je Zelle
  weltBreite, weltTiefe,         // km gesamt; Welt-Ursprung = Kartenmitte; Norden = −z, Osten = +x
  land:      Uint8Array,         // 1 = Land — Land/Meer IMMER hieraus lesen, nie aus region < 0
  region:    Int16Array,         // Regions-ID je Zelle (≤ 254), −1 = Meer
  gelaende:  Uint8Array,         // Kennzahl je Zelle = Index in data/gelaende.js (0 Meer … 7 Sumpf)
  hoehenwert: Float32Array,      // 0..1 je Zelle, glatt (Kämme laufen weich aus), Küste ≈ 0, Meer = 0
  regionen: [{ id, name, ort, reich, lon, lat, zelle, x, z, flaeche, nachbarn[], gelaende }],
                                 // flaeche in Zellen · gelaende = Kennzahl der häufigsten Geländeart
                                 // (Gleichstand → kleinere Kennzahl) · IDs ab Runde 1 eingefroren
  reiche:   [{ id, schluessel, name, farbe }],
  meerengen: [{ name, zellen: [a, b], regionen: [ra, rb], breiteKm }],
                                 // 10 Engen (Dardanellen, Bosporus, Messina, Øresund, Großer/Kleiner Belt,
                                 // Kertsch, Gibraltar, Bonifacio, Dover); zellen = Landzellen an beiden Ufern;
                                 // Grundlage der Seewege in M2 — NICHT in `nachbarn` enthalten
  zuWelt(lon, lat) → {x, z},  zelleZuWelt(zelle) → {x, z},  weltZuZelle(x, z) → zelle | −1
}
```
Regeln: Regionen wachsen nur über Land; ein Diagonalschritt nur, wenn eine der beiden geraden Nachbarzellen Land
ist (sonst springen Regionen über Meerengen). Namen/Farben der Geländearten nur aus `data/gelaende.js`.
`erstelleKarte({ regionen, reiche })` bleibt für kleine Testkarten erhalten.
Regionseintrag in `data/regionen.js`: `{ name, ort, lon, lat, reich, anker?: [[lon, lat], …] }` — `anker` hängt Inseln
ohne eigenen Hauptort an diese Region (z. B. Korsika → Sardinien). Übrige Inselstücke gehen an die Region mit der
nächsten Küste. Wachstumskosten je Geländeart: `data/gelaende.js` (`wachstum`, `GELAENDE_REGELN`).

### Kern — gemeinsame Hilfen in `src/kern/` (rein wie `src/sim/`, Besitz Lead-Programmierer)
**Erst hier suchen, dann schreiben.**
- `zufall.js`: `erstelleZufall(startwert) → { stand }` (JSON, gehört in den Spielstand) · `zufallZahl(z) → 0..<1` ·
  `zufallGanz(z, min, max)` · `rauschen2(x, y, startwert) → 0..1` (ohne Zustand, für die Karte; Skala Zellen / 20)
- `mathe.js`: `klemme(wert, min, max)` · `mische(a, b, t)` · `glatt(k0, k1, x)` · `abstandZuStrecke(px, py, ax, ay, bx, by)`
- `format.js`: `zahlText(wert, nachkomma?)` („1.234.567“, echtes Minus) · `flaecheText(km2)` · `prozentText(anteil)`
  — Jahreszahlen nicht damit formatieren
- `format.js` außerdem: `goldText(n)` („1.240“), `saldoText(n)` („+35“, „−12“, „±0“), `tageText(n)` („1 Tag“, „3 Tage“)
- `haufen.js`: `new Haufen(kapazitaet?)` · `rein(kosten, rang, wert)` · `raus() → wert` (danach `letzteKosten`,
  `letzterRang`) · `groesse` · `leeren()` — Min-Haufen mit Typed Arrays; Gleichstand → kleinerer Rang, dann kleinerer Wert
- `farbe.js`: `hexZuRgb('#rrggbb') → [r, g, b]`
- `pruefsumme.js`: `pruefsumme(...teile) → 0..2³²−1` (FNV-1a über Typed Arrays, Zahlen, Texte, Listen)

### Spielstand — `neuerZustand(karte, spielerReich, startwert?)` in `src/sim/zustand.js` (v2 seit Runde 2, v3 Heere, v4 Lager/Wegpunkte, v5 Krieg, v6 Belagerungsverluste)
Reines JSON, Verweise nur über IDs. Ändern dürfen ihn nur `tick()` und `befehl()`. Gold nur über `buche()`
in `src/sim/kasse.js` (Regel-Prüfer `goldNurKasse`).
```
zustand = { version: 6, tag, spieler, besitz: Reichs-ID je Region,
  reiche:   [{ gold (ganzzahlig), hauptstadt (Regions-ID, −1 = vernichtet), buch: { monat, vormonat, gesamt } }],
                                 // buch: Betrag je Buchungsart start/ertrag/gebaeude (+), unterhalt/bau/sold/eingliederung (−)
  holdings: [{ gebaeude: ['gutshof', …], bau: null | { gebaeude, startTag, fertigTag }, ausbildung, belagerung,
               eingliederung }],
  heere, naechsteHeerId, kriege, waffenruhe, zufall, meldungen, naechsteMeldungNr }   // Felder: Abschnitte Heere, Krieg
```
Tick: Tag + 1 → fertige Bauten → bei `tag % 30 === 0` Monatsbuchung (erste am 1. Februar).

### Befehle — `src/sim/befehle.js`
`befehlPruefen(z, k, b) → null | { code, text }` (text ≤ 25 Zeichen fürs HUD) · `befehl(z, k, b) → { ok: true } |
{ ok: false, grund }` — ein verbotener Befehl ändert nichts. Befehle: `{ art: 'BAUEN', reich, region, gebaeude }`,
`{ art: 'REICH_WAEHLEN', reich }` (nur Tag 0). Codes: BEFEHL, REICH, REGION, GEBAEUDE, FREMD, FERTIG, IM_BAU,
BAUPLATZ, KUESTE, BERGLAND, GOLD, NUR_TAG_0, EIGEN, OHNE_LAND.

### Heere (M2, M2b) — `src/sim/heere.js` (Bausteine, Sold, Desertion), `marsch.js` (gehe, Ankunft, Ausbildung fertig), `heimkehr.js`, `wegkosten.js` (Netz, Schrittkosten), `wege.js` (A*), `befehle-heere.js`, `abfragen-heere.js`, `data/heere.js`
Spielstand v4: `heere: [{ id, reich, staerke, region, lager, marsch }]` — **genau eins** gesetzt: `region` ≥ 0 =
Garnison dieser Holding, `lager` ≥ 0 = Feldlager auf dieser Zelle (nie Meer, fremdes Land oder Hauptort), `marsch =
{ pfad: [Zellen], schritt, punkte, wegpunkte: [Index in pfad] }` (Zwischenhalte, Ziel = letzte Zelle). Nur `setzeOrt`
(heere.js) schreibt den Ort und wirft bei ≠ 1. Liste nach ID sortiert, IDs nie wiederverwendet, `naechsteHeerId`,
`holdings[].ausbildung`.
Befehle: `{ art: 'AUSBILDEN', reich, region, anzahl: 100|200|300 }` (Kaserne nötig, 25 Gold je 100, 30 Tage),
`{ art: 'MARSCHIEREN', reich, heer, zelle, anhaengen?: true, anzahl? }` — `zelle` = Ziel (eine Burg = ihre
Hauptort-Zelle `karte.regionen[r].zelle`); nur eigenes Land, Seefahrt (Einschiffen 3 Tage, Landen an eigener Küste);
`anhaengen` hängt einen Wegpunkt an (bei stehendem Heer = gewöhnlicher Marsch; kürzt den Pfad ab `schritt`, behält
`punkte` → kein Sprung); ohne `anhaengen` neu ab der aktuellen Zelle (aufs eigene Endziel bei offenen Halten = „direkt
dorthin, Halte weg“); `anzahl` teilt ab (stationiert oder im Lager). Höchstens `MARSCH.hoechstWegpunkte` = 8 offene
Halte inkl. Ziel. Codes in Reihenfolge: REICH, HEER, FREMD, ZELLE, ANZAHL, MEER, FREMD, ANZAHL, SCHON_DA, WEGPUNKTE,
KEIN_WEG (alle außer KEIN_WEG ohne Suche). Dazu KASERNE, AUSBILDUNG, GOLD (AUSBILDEN).
Ankunft: Hauptort-Zelle → Garnison, sonst Feldlager; ein eigenes Heer am selben Ort → zusammengelegt (das stehende
behält seine ID). Zwischenhalte sind kein Halt. Sold 2 Gold je 100 Mann/Monat (in `bilanzReich`, im Lager gleich);
Gold < 0 nach der Monatsbuchung → −10 % je Heer. Marsch 25 km/Tag × Geländefaktor.
Abfragen: `holdingPunkt(k, id)` (EINE Regel für Burg- und Heer-Standort), `holdingAnZelle(k, zelle) → Region | −1`
(EINE Regel „ist das eine Burg?“), `heereDesReichs`, `heereInRegion` (nur Garnisonen), `heerInfo(z, k, id) → { id,
reich, staerke, sold, lage: 'stationiert'|'lager'|'marsch', region, lager, zielZelle, zielHolding (−1 = Feld),
wegpunkte (Zellen der offenen Zwischenhalte, ohne Ziel), tage, ankunftTag, pfad }`, `marschVorschau(z, k, befehl)`
(derselbe Befehl wie der Rechtsklick) `→ { grund, tage (gesamt bis zum neuen Ende), ankunftTag, pfad (nur die neue
Etappe) }` — sucht einen Weg → nur bei Wechsel und gedrosselt, `ausbildungDerRegion(z, k, id, reich?)`,
`heereAnsicht(z, k) → [{ id, reich, staerke, region, lager, zielZelle, weg, pfad, s0, s1, s2, halte }]` (Lager: `weg` =
ein Punkt; `pfad` = Verweis auf `marsch.pfad` (Wechsel-Schlüssel, nie an Ort und Stelle geändert), `s0/s1/s2` =
Fortschritt schritt + punkte/Schrittkosten bei Tagesbeginn/-ende/Ende des Folgetags, `halte` = alle Halte-Indizes
inkl. passierter; täglich und nach Befehlen). `befehl()` bei MARSCHIEREN → `{ ok: true, heer }` (beim Abteilen die
neue ID), `heerPosition(…, tagesAnteil, ziel)` (Tests). `schrittKosten(c, c)` wirft.
Verdrahtung: `src/heerauswahl.js` (Projektleitung) — `befehlFuer(zelle, strg)` baut den EINEN Befehl für Vorschau und
Rechtsklick; Vorschau nur bei Wechsel von Heer/Zielzelle/Strg/Tag/Befehl, höchstens alle 50 ms (Nachlauf).
Steuerung: Linksklick wählt Heer vor Region; **Rechtsklick ohne Ziehen** = marschieren, Ziel in der Reihenfolge
Heer → Burg → Feld (`main.js: zielZelleUnter`); **Strg + Rechtsklick** = Wegpunkt; Ziehen ab 5 px = Kamera.

### Krieg (M3, Runde 6) — `src/sim/krieg.js`, `erreichbar.js`, `schlacht.js`, `belagerung.js`, `besitz.js`, `meldungen.js`, `befehle-krieg.js`, `abfragen-krieg.js`, `data/krieg.js`
Spielstand v5 (zusätzlich): `kriege: [{ a, b, seitTag }]` (a < b, sortiert), `waffenruhe: [{ a, b, bisTag }]` (gilt
solange tag < bisTag), `zufall: { stand }` (Startwert = 3. Parameter von `neuerZustand`, Vorgabe KRIEG.zufallStart;
ziehen nur Schlacht und Sturm im Tick), `meldungen: [{ nr, tag, art, …IDs/Zahlen }]` (≤ 30), `naechsteMeldungNr`,
`holdings[].belagerung: null | { reich, startTag, fertigTag, kontoBelagerer, kontoGarnison, verlustBelagerer,
verlustGarnison }` (v6, Runde 7: Konto in Promille einer Schar 0–999, Verluste in Mann seit Beginn ohne Sturm),
`holdings[].eingliederung: null | { abTag, vollTag }`,
`heere[].schutzBis` (Tag, −1 = keiner; bis dahin keine Schlacht). Schreiber (Regel-Prüfer `feldBesitzer`): besitz nur
`besitz.js` (`wechsleBesitz`), meldungen nur `melde()`, kriege/waffenruhe nur `krieg.js`, zufall nur `zustand.js`;
Zufall ziehen nur Tick-Systeme (`zufallNurTick`); keine Importkreise (`keinKreis`).

**Befehle:** `{ art: 'KRIEG_ERKLAEREN', reich, gegner }` — Codes REICH, GEGNER, EIGEN, OHNE_LAND, SCHON_KRIEG,
WAFFENRUHE (auch gegen unerreichbare Reiche) · `{ art: 'FRIEDEN', reich, gegner }` — REICH, GEGNER, EIGEN, KEIN_KRIEG,
ZU_FRUEH (frühestens 60 Tage nach Kriegsbeginn; der Gegner nimmt in M3 immer an; Status quo; 360 Tage Waffenruhe;
Belagerungen zwischen beiden enden; Heimkehr). AUSBILDEN zusätzlich BELAGERT. MARSCHIEREN: `zelle` = jede begehbare
Landzelle (`begehbareRegionen(z, reich)`: 1 eigen, 2 Feind, 0 gesperrt); die Hauptort-Zelle eines Feindes ist nie
begehbar und wird auf ihre Belagerungszelle umgelenkt (`zielVon`, eine Stelle für Vorschau und Befehl); Landen an
eigener und feindlicher Küste; KEIN_WEG zuerst über die vorgemerkten Komponenten (`erreichbar(karte, maske, start,
ziel)`, Schlüssel = Maske, wird nie ungültig), dann die Suche. `sucheWeg(z, k, reich, start, ziel, maske?)`.

**Regeln:** Belagerungszelle = erster gerader Land-Nachbar des Hauptorts in derselben Region (`belagerungsZelle(k, r)`,
`belagerungsZiel(k, zelle) → r | −1`); wer als Kriegsgegner dort lagert, belagert. Dauer 30 + 4 je Schar der Garnison,
höchstens 120, bei Beginn fest (`belagerungsDauer(z, r)`); Sturm mit Mauer +100 %; ohne Garnison fällt die Burg.
**Verluste (Runde 7):** täglich, ganzzahlig, ohne Zufall: Konto += Scharen × Promille (Belagerer 5, Garnison 3), je
volle 1.000 eine Schar weg. Je Region: aufheben → Verlust → Sturm → beginnen. Belagerer verliert Leute und hat < 300 Mann
→ aufgelöst, Belagerung endet im selben Schritt (BELAGERUNG_AUF); Garnison 0 → entfernt, Burg fällt am Sturmtag kampflos.
Begegnung: nur Feldheere an Land im Krieg, kürzeste Annäherung über den Tag ≤ 25 km, Paare in ID-Reihenfolge, je Heer
eine Schlacht am Tag; Zufall 75–125 %, Verteidiger (Lager gegen Marsch) +20 % + Gelände (Hügel/Wald +15, Gebirge/Sumpf
+30). Verlierer < 300 Mann → aufgelöst, sonst Rückzug zur nächsten eigenen, nicht belagerten Holding derselben
Komponente (5 Tage Schutz). Einnahme (`wechsleBesitz`): fremde Garnison weg, Bau/Ausbildung verfallen, Eingliederung
30 % → 100 % in 180 Tagen (Buchungsart `eingliederung`, EIN Minus-Posten in `ertragPosten`, einnahmenRegion = Σ
Posten), neue Hauptstadt = höchster Ertrag (Gleichstand kleinere ID), Reich ohne Land vernichtet (Heere weg, Kriege
enden). Heimkehr (`heimkehr`, EINE Regel nach jedem Kriegs- oder Besitzwechsel): Heer auf nicht begehbarem Ort/Restweg
→ nächste eigene Holding (Luftlinie), zusammengelegt, Meldung HEIMKEHR.
Tick: Tag + 1 → Bauten → Ausbildung → tagesStart → Marsch → Schlachten → Belagerungen → Einnahme → Eingliederung fertig
→ Monatsbuchung → Desertion → `hebeAuf` (Belagerung ohne Belagerer endet noch am selben Tag, Runde 7).

**Abfragen** (`abfragen-krieg.js`, nie Zufall): `begehbarAnsicht(z) → Uint8Array(reiche × regionen)` (Zeile = Reich),
`belagerungenAnsicht(z) → Int16Array` je Region (Belagerer | −1), `diplomatie(z, k, reich, gegner) → { stand:
'krieg'|'waffenruhe'|'frieden', seitTag, bisTag, friedenAbTag, grundKrieg, grundFrieden }`, `kriegsLage(z, reich) →
[{ gegner, seitTag, friedenAbTag }]`, `belagerungInfo(z, k, r) → null | { reich, startTag, fertigTag, tage, belagerer:
[ids], staerke, garnison, verlustBelagerer, verlustGarnison }`, `eingliederungInfo(z, k, r) → null | { prozent, vollTag, abzug }`, `meldungenSeit(z, nr)`
(nr > letzte gesehene, −1 = alle; die Objekte des Spielstands — nie verändern), `meldungText(z, k, m)`. In
`abfragen.js`: `eingliederungProzent(z, r)`, `eingliederungAbzug(z, k, r)`. Zusätzliche Felder: `heerInfo` + `belagert`
(Region | −1), `zielBelagerung`, `schutzBis`, `rueckzug` (Boolean, Regel `aufRueckzug(heer, tag)` in `schlacht.js`,
Runde 7) (`lage` bleibt 'stationiert'|'lager'|'marsch'); `heereAnsicht` + `feind`
(Krieg mit dem Spieler), `belagert`; `marschVorschau` + `belagern` (Region | −1), `belagerungTage`, `angreifen` (Heer-ID | −1).

**Meldungsarten:** KRIEG {reich, gegner} · FRIEDEN {reich, gegner} · SCHLACHT {zelle, sieger, verlierer, siegerHeer,
verliererHeer, siegerVerlust, verliererVerlust, aufgeloest} · BELAGERUNG {region, reich, verteidiger, heer, fertigTag} ·
BELAGERUNG_AUF {region, reich, verteidiger} · STURM {region, reich, verteidiger, erfolg, heer, angreiferVerlust, verteidigerVerlust,
aufgeloest} · EINNAHME {region, reich, von} · HAUPTSTADT {reich, region} · VERNICHTET {reich, von} · HEIMKEHR {heer,
reich, region (−1 = aufgelöst)}. Wen eine Meldung betrifft, sagt `meldungBetrifft(z, m, reich)` (`sim/meldungen.js`,
`REICHS_FELDER`): genau die Reiche, die sie nennt — kein Besitz von heute (Runde 7). `monatText(tag)` in `sim/kalender.js`.

**Verdrahtung** (`main.js`, Projektleitung): täglich und nach Befehlen `ansicht.setzeHeere(heereAnsicht, tag,
begehbarAnsicht)` + `ansicht.setzeBelagerungen(belagerungenAnsicht)`; Rechtsklick auf ein feindliches Heer (auch im
Marsch) = seine heutige Zelle (→ angreifen), auf eine feindliche Burg = ihre Hauptort-Zelle (→ Sim lenkt um, belagern).

### Abfragen — `src/sim/abfragen.js` (nur lesen; die EINE Stelle für Zahlen, die Sim und HUD brauchen)
Alles ganze Zahlen Gold/Monat: `einnahmenRegion(z, k, id)`, `ausgabenRegion`, `grundertrag`, `gebaeudeErtrag`,
`ertragPosten(z, k, id) → [{ art, name, betrag, buchung }]`, `bilanzReich(z, k, reich) → { einnahmen, ausgaben,
saldo, posten }`, `kassenbuch(z, reich, 'monat'|'vormonat'|'gesamt')`, `gebaeudeDerRegion(z, k, id, reich =
spieler) → [{ schluessel, name, stand: 'frei'|'imBau'|'fertig', fortschritt, kosten, wirkung, ertrag, unterhalt,
bauMonate, erklaerung, grund }]`, `kartenWerte(z, k, 'einnahmen'|'ausgaben', reich = spieler) → werte[]` (Ausgaben
fremder Regionen = null). Nur bei Tag-/Auswahl-/Befehlswechsel holen, nicht je Bild. Lage (Gelände-Mix, Küste,
Bergland, Stadt) einmal je Karte in `src/sim/lage.js`. Spielwerte: `data/gebaeude.js`, `data/wirtschaft.js`.

### Grafik — `erstelleKartenansicht(scene, karte)` in `src/grafik/kartenansicht.js`
```
{ setzeModus('politisch'|'gelaende'|'einnahmen'|'ausgaben'), modus(), aktualisiere(besitz),
  setzeWerte('einnahmen'|'ausgaben', werte[regionId] | null, spielerReich)   // 5 Stufen, fremde gedämpft
  markiere(regionId|−1),
  waehle(regionId|−1),               // Gebietsrand weiß + weißer Ring um ihre Burg (Runde 7; schreibt nur bei neuer ID)
  hoeheBei(x, z) → y (km)            // sichtbare Oberfläche, exakt wie das Mesh — die EINE Höhenregel für
                                     // alles auf der Karte (Holdings, Schilder, Grenzen, Kamera, später Heere)
  punktUnter(strahl, ziel) → ziel | null   // Strahl gegen Relief/Meer, ohne neues Objekt je Aufruf
  zelleUnter(strahl) → zelle | −1    // mit Küstenkorrektur (sichtbare Küste ≠ Rasterkante)
  // Heere (M2, M2b, Runde 5: geglättet, Runde 6: Krieg):
  setzeHeere(liste, tag?, begehbar?) // Liste aus heereAnsicht (pfad/s0/s1/s2/halte, feind, belagert), täglich + nach
                                     // Befehlen; Kurve je Pfad gemerkt (glaettung.js), Figur gleitet darauf; tag →
                                     // Übergang; begehbar = begehbarAnsicht (Uint8Array reiche × regionen, Zeile =
                                     // Reich, 0 gesperrt/1 eigen/2 Feind) — die EINE Regel, über welches Land Linien
                                     // laufen; ohne Maske ist kein Land erlaubt (keine Ersatzregel in der Grafik)
  setzeBelagerungen(liste)           // belagerungenAnsicht: Int16Array je Region (Reich des Belagerers | −1) → Ring
                                     // in Warnfarbe um die Burg + Zeichen (gekreuzte Schwerter, CSS2D,
                                     // belagerungszeichen.js, Vorrat 32, 0 Draw-Calls); täglich + nach Befehlen
  waehleHeer(id|−1), waehleHeere(ids), heerUnter(strahl) → Heer-ID | −1
  heereImRechteck(camera, { x0, y0, x1, y1 }) → IDs   // CSS-Bildpunkte, Rahmenauswahl; eigene filtert der Aufrufer
  holdingUnter(strahl) → Region | −1 // Burg unter der Maus (Radius max(0,55 Burgbreiten, 6 px)) → stationieren
  zeigeRoute(heerId | −1)            // gemerkte Kurve ab der Figur, Marken an offenen Halten + Ziel, rot über
                                     // MARSCH.langsamGelaende (nach der Zielzelle des Sim-Schritts)
  zeigeVorschau(zellen | null, reich) // Zellen + Reich des Heers (Pflicht, sonst Fehler; Zeile der Maske); die Grafik
                                     // glättet und färbt selbst; blass, gleichzeitig mit der Route
  vorBild(camera, abstand, tagesAnteil?)  // je Bild vor dem Zeichnen (Schilder, Burggröße, Gleiten der Heere)
  // nur zum Debuggen: teile (Relief, Meer, Holdings, Schilder), info() → Kennzahlen, entsorge() → alles freigeben
}
```
Aufbau (Grafiker): `hoehe.js` (die Höhenregel, three-frei), `relief.js` + `reliefshader.js` (Gitter 1:1 auf den
Zellmitten, Grenzen und Küste im Shader aus Abstandsfeldern), `faerbung.js` (Zell-Textur fest, Farbtabelle je
Region/Modus, Hover/Auswahl als Uniform), `grenzketten.js` + `abstandsfelder.js` (three-frei), `meer.js`,
`holdings.js` (Burg + Banner, 2 Instanzen, `unter` = Burg-Treffer), `schilder.js` + `schilder.css` (CSS2D, ≤ 40), `belagerungszeichen.js` + `.css` (CSS2D),
`kamera.js`, `stil.js`; Heere: `heere.js` (Figuren, Gleiten, Stellplätze inkl. Belagerer), `heerringe.js` (Auswahl-,
Feind- und Burgringe in EINEM InstancedMesh, Instanzfarbe), `heerfigur.js` (Meshes, Ring mit dunklem Rand), `heerweg.js`
(three-freie Rechnungen inkl. `verdeckt`, `tagesAnteilGlatt`, Stellplätze/`BELAGERER_PLAETZE`, `fuesseImRechteck`),
`heeruebergang.js` (Gleiten beim Umlenken + Tempo-Gedächtnis), `glaettung.js` (Zellpfad + Maske → Kurve: Anker,
String-Pulling im Korridor 1 Zelle, Nachprüfung), `kurve.js` (Punkt/Länge/Rot je s, Catmull-Rom, Erbe beim Anhängen),
`heerkurven.js` (Kurve je Pfad gemerkt, Budget je Bild), `route.js` (Linie mit Vertexfarben, 2×: Marsch + Vorschau),
`wegmarken.js` (Halte/Ziel/Vorschau-Ende, 1 InstancedMesh). Höchstens 10 Draw-Calls mit allem (Feind- und
Belagerungsringe kosten keinen).
Ringe: weiß = gewählt; **#ff1fa8 (Magenta-Rot) = Kriegsgegner des Spielers** (`feind`) und belagerte Burg (nicht
Gold/Gelb, ΔE ≥ 40 zu allen Reichsfarben, 67 zum Routen-Rot); ein gewähltes Feindheer trägt beide (weiß innen). Ein
Belagerer (`belagert` = r) steht auf einem Belagerer-Platz links neben der Burg r (≥ 2 Burgbreiten von der Achse, nie
verdeckt, nie über der Garnison) und gleitet beim Eintreffen dorthin.
`erstelleRenderer(canvas)` → `{ renderer, scene, camera, zeichnen() }` ·
`erstelleKamera(camera, karte, ansicht)` → `{ update(dt, eingabe), blickAuf(x, z, abstand?), ziel(), abstand() }`

### Eingabe — `erstelleEingabe(canvas)` in `src/eingabe.js`
`lese()` → `{ x, z, rad, ziehenX, ziehenZ, zieht, strg (gehalten), maus: {x,y}|null (Gerätekoordinaten), mausPx:
{x,y}|null, rechtsklicks: [{ x, y, strg }] (ohne Ziehen; Ziehen erst ab 5 px), klicks[], tasten[], rahmen: { x0, y0,
x1, y1 } | null (laufend, Linksziehen ab 5 px), rahmenAuswahl: [{ x0, y0, x1, y1, umschalt }] (losgelassen) }`. Strg + Spieltaste
wirkt im Spiel, das Browser-Kürzel wird abgefangen (Liste aus `ui/tasten.js`); Strg + W lässt sich nicht abfangen →
`beforeunload` fragt nach, solange Strg gehalten wird (im fertigen Build immer).

### Oberfläche — `erstelleHud(wurzel, karte, aktionen)` in `src/ui/hud.js`
`aktionen = { pause(), tempo(t), modus(m), schliessen(), bauen(region, gebaeude), reichWaehlen(reich), ausbilden(region,
anzahl), waehleHeer(id) (= nur dieses), teilung(anzahl) (0 = aus), kriegErklaeren(gegner), frieden(gegner) }` (bauen,
reichWaehlen, ausbilden, kriegErklaeren, frieden → `{ ok, grund }`) →
`{ aktualisiere(zustand, anzeige), taste(code) → boolean }` mit
`anzeige = { auswahl, ueber, zelle, tempo, pause, modus, mausPx, zieht, heer, heerUeber, marsch, befehle }`
(`heer` = gewähltes Heer, `heerUeber` = Heer unter der Maus, `marsch` = { zelle, region (−1 = Meer), zielHolding (−1 =
Feld), tage (gesamt), grund, anhaengen (Strg und Heer marschiert) } | null — neues Objekt nur bei echtem Wechsel, null
bei SCHON_DA, `heere` = alle gewählten (erstes = `heer`), `teilung` = Mann für den nächsten Rechtsklick (0 = ganzes
Heer), `rahmen` = laufender Auswahlrahmen | null, `befehle` = Zähler
erfolgreicher Spielerbefehle; `ueber`/`zelle` = Region/Zelle unter der
Maus oder −1). `taste()` gibt true zurück, wenn das HUD die Taste verbraucht (H = Hilfe, Esc schließt zuerst die
Hilfe). Das HUD ändert nie selbst den Spielstand.
**Krieg (Runde 6):**
- `anzeige` hat zusätzlich `jetzt` (ms, performance.now). `marsch` hat zusätzlich `belagern` (Region | −1),
  `angreifen` (Heer-ID | −1) und `belagerungTage`.
- **Leiste:** Dauerhaft sind es 12 Teile. Im Krieg steht „⚔ n“ hinter dem Gold, im Tooltip die Gegner seit … . Ohne
  Land steht dort „Dein Reich ist untergegangen“.
- **Meldungszeile** (`ui/meldungen.js`):
  - steht unter der Leiste und reagiert nie auf Klicks;
  - zeigt die neueste Meldung, die den Spieler betrifft, dazu „(+n)“ für weitere;
  - erkennt Neues an `nr` und gilt beim Aufbau und bei der Reichswahl als „alles gesehen“;
  - steht 5 s und blendet dann 0,6 s aus;
  - verändert die Meldungsobjekte nie (im Test eingefroren).
- **Regionsfenster, Abschnitt `ui/krieg.js`** unter der Herrscherzeile (jede Zeile nur bei Bedarf):
  - „Frieden [Krieg erklären]“: zwei Klicks, verborgen an Tag 0 und ohne Land;
  - „Im Krieg seit … [Frieden]“ mit Grundzeile;
  - „Waffenruhe bis …“;
  - „Belagert von X · noch n Tage“;
  - „Eingegliedert 30 % · voll im August 1200“.
- **Heer-Fenster:** „Belagert Rouen · noch n Tage · Garnison n Mann“, „Zur Belagerung · Rouen“, „Auf dem Rückzug ·
  nach Paris“ (`schutzBis >= tag`).
- **Zeiger:** „Rouen · 7 Tage, belagern“ / „Heer · angreifen · 5 Tage“.
- **Hilfe:** 2 neue Zeilen.

### Testhilfen — `window.spiel`
`spiel.takt(n)` rechnet n Spieltage und zeichnet · `spiel.zeige('Paris')` Kamera auf Region + wählen ·
`spiel.europa()` Gesamtansicht · `spiel.modus('einnahmen')` · `spiel.bauen('Paris', 'gutshof')` / `spiel.befehl(b)` → { ok, grund } · `spiel.heere()`
(Lage, Lager, Zielzelle, Wegpunkte) · `spiel.marsch(heerId, 'Brügge' | zelle, { strg })` (Text = Burg dieser Region,
Zahl = **Zelle**; strg = Wegpunkt anhängen) · `spiel.feld('Flandern')` → eine Feldzelle der Region (kein Hauptort) ·
`spiel.krieg('England')` / `spiel.frieden('England')` (Name, Schlüssel oder ID; wie der Knopf) ·
`spiel.zielZelleUnter(x, y, heer)` · `spiel.bildzeit(n)` → Median/Max ms, Draw-Calls,
Dreiecke (nur CPU); `spiel.bildzeit(n, { gpu: true })` wartet je Bild auf die GPU (ganze Bildzeit) · `spiel.zelleUnter(x, y)` / `spiel.regionUnter(x, y)` (Gerätekoordinaten) · `spiel.karte`,
`spiel.zustand`, `spiel.ansicht`, `spiel.kamera`.

## 10. Zeit
1 Simulationsschritt = 1 Spieltag. Jahr = 12 Monate × 30 Tage. Tempo 1× = 2 Tage/s (Jahr ≈ 3 min), dazu 2× und 4×,
Start pausiert. Werte in `data/zeit.js`.

## 11. Oberfläche — Leitlinie „schlicht“ (W9)
- Immer sichtbar sind nur drei Dinge: die **Leiste oben** (Reich, Gold ab M1, Datum, Tempo), der **Kartenfilter
  unten rechts** und höchstens **ein Fenster** (das zur Auswahl gehörende).
- Kein neues Dauerfenster ohne Absprache mit dem Nutzer. Neues kommt als Teil eines vorhandenen Fensters, als Reiter
  oder hinter „?“.
- Zahlen nur, wenn man mit ihnen etwas entscheiden kann. Erklärungen stehen im Tooltip, nicht im Fenster.
- Die **Hilfe** (H oder „?“) ist eine Klappe auf Abruf, kein Dauerfenster; sie darf neben dem Regionsfenster offen sein.
- Am Mauszeiger steht **ein** Kästchen „Region · Wert des Filters“ — es ersetzt jede Legende.
- Einnahmen/Ausgaben (ab M1) mit Vorzeichen +/−, **nicht** rot/grün (kollidiert mit Reichsfarben).
- Hervorhebungen nicht in Gold/Gelb (kollidiert mit HRR/Aragón-Gelb und der Akzentfarbe).

## 12. Änderungsprotokoll
| Datum | Runde | Was |
|---|---|---|
| 2026-11-28 | Aufbau | Projekt angelegt, Recherche, Grundgerüst (Europa-Raster, 37 Roh-Regionen, flache Karte, Kamera, HUD), Team mit Lead-Programmierer, Kickoff Runde 1 |
| 2026-11-28 | Runde 1 | M0 gebaut: Lead geschult (bestanden) + `src/kern/` + Regel-Prüfer; Kartenbauer 100 Regionen/33 Reiche/Gelände/Höhen/Meerengen; Grafiker Relief, Shader-Grenzen, Burgen, Schilder, Kamera; Oberfläche schlichtes HUD (9 Teile); Prüfer 103 Tests. Schnittstellen §9 erweitert (punktUnter, zelleUnter, vorBild, HUD-Anzeigeobjekt, meerengen, anker, Kern) |
| 2026-11-28 | Pflege + Runde 2 | Pflege nach M0 (zentrale Tastentabelle, Höhenregel-Tests, Regel `jeBild`); M1 gebaut: Spielstand v2, Kasse (`buche`, Regel `goldNurKasse`), Befehle BAUEN/REICH_WAEHLEN, Abfragen, 4 Gebäude, Wertefilter (Moosgrün/Umbra), HUD mit Gold und Holding (12 Teile), 221+ Tests. Gepusht nach github.com/MP-E3N/Medival-Conflicts (Stand Runde 1) |
| 2026-11-28 | Pflege + Runde 3 | Pflege nach M1 (Haufen in kern, tageText, Regeln nurLesen-z/karteImport/Laufzeit); M2 gebaut: Spielstand v3, Wegfindung mit Seefahrt (Entscheidung: sonst 11/67 Regionen unerreichbar), Kaserne/Ausbilden/Sold/Desertion, Heer-Figuren mit Gleiten und Route, Rechtsklick-Marsch, Heer-Fenster und Truppen, 328 Tests. Gepusht: Stand M1 (5b4a6c1) |
| 2026-11-28 | Abnahme M2 | Nutzer: „sieht gut aus“ → gepusht; neuer Wunsch W10 (freie Bewegung, Strg-Wegpunkte) → Meilenstein M2b, Details in HANDOFF.md |
| 2026-11-28 | Pflege + Runde 4 | Pflege nach M2 (Abdeckung je Befehlsart, Kaserne-Text, Anzahlliste aus einer Quelle, Verdeckungsregel einmal, Bildmaße an einer Stelle); M2b gebaut: Spielstand v4 (Garnison/Feldlager/Marsch, `setzeOrt`), Befehl mit `zelle` + `anhaengen` (`ziel` entfernt), Wegpunkte (≤ 8), `holdingAnZelle`, Rechtsklick Heer → Burg → Feld, Strg-Wegpunkte mit Vorschau ab dem letzten Halt (gedrosselt), Wegmarken + zweite Linie + Burg-Treffer + Gleiten beim Umlenken, HUD „Feldlager · …“/„+ Wegpunkt“, Strg-Schutz (Kürzel, `beforeunload`) |
| 2026-11-29 | Runde 5 | Nutzertest M2b → 4 Wünsche: glatte, geschwungene Routen + Figur gleitet gleichmäßig darauf (`glaettung.js`, `heereAnsicht` mit Fortschritt `s0/s1/s2`), rote Stücke über Hügel/Gebirge/Wüste/Sumpf, Rahmenauswahl mit Linksziehen + Gruppenbefehle, Abteilen im Heer-Fenster (`befehl → heer`); Bildschleife überlebt Ausnahmen |
| 2026-11-29 | Runde 6 | W7 vom Nutzer bestätigt. **M3 Krieg gebaut:** Spielstand v5 (kriege, waffenruhe, zufall, meldungen, Belagerung, Eingliederung, schutzBis), KRIEG_ERKLAEREN/FRIEDEN, Begehbar-Maske (eigen + Feind) mit vorgemerkter Erreichbarkeit (KEIN_WEG 0,01 ms), Belagerungszelle neben dem Hauptort, Schlacht bei Begegnung (kürzeste Annäherung), Rückzug, Belagerung + Sturm, `wechsleBesitz` (Eingliederung 30 → 100 %, neue Hauptstadt, Vernichtung), Heimkehr als EINE Regel; Regeln `feldBesitzer`/`zufallNurTick`/`keinKreis`; Feind- und Belagerungsringe (#ff1fa8) ohne neuen Draw-Call, Glättung mit Maske, `heere.js`/`glaettung.js` < 300; Kriegsknopf (2 Klicks), Meldungszeile, ⚔ in der Leiste; 4 neue Testdateien + Langlauf 1.100 Tage (0 Verstöße), `npm test` 7,7 s |
| 2026-11-29 | Abnahme M3 | Nutzer testet selbst: „sieht gut aus“ → gepusht; fünf Fragen zu M3 offen (HANDOFF), danach Pflege nach M3 und M4 KI-Reiche |
| 2026-11-29 | Runde 7 | Nutzerwünsche nach M3: **Verluste beim Belagern** (Verlustkonto 5 ‰/3 ‰ je Tag, Spielstand v6, Auflösung < 300 Mann, Monte Carlo: Paris mit 1.500 Mann 49 %), **Zeichen über belagerten Burgen** (CSS2D, 0 Draw-Calls), **Auswahlring um die gewählte Burg**; Verluste im Regions- und Heerfenster. Pflege nach M3: wege/heere aufgeteilt (wegkosten, marsch, heimkehr; Prüfsummen gleich), hebeAuf nach Desertion, eine Rückzugsregel, meldungBetrifft + monatText in der Sim, Tests parallel (8,7 → 3,5 s), Regel für bekannt(), Zeitgrenzen als p95. 3 neue Testdateien, Mutationsproben 8/8 |
