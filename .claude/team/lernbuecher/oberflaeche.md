# Lernbuch Oberfläche

## Regeln (verdichtet)
- Nutzer: „simples HUD, nicht so zugestopft wie bei KoH2“ → Leiste oben, Filter unten rechts, höchstens ein Fenster (PROJEKT.md §11).
- Info-Fenster mit „Aufbauen + Aktualisieren“ bauen, sonst gehen bei laufendem Spiel Klicks verloren (Kronwege M2).
- Bedienhilfen nie selbst ausblenden — der Nutzer musste in Schwarmfront Tasten raten (Schwarmfront R8).
- Spielerfarbe darf nicht mit Bedeutungsfarbe (rot = Gefahr) kollidieren (Kronwege M6).

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)

### 2026-11-28 · Runde 1 · HUD schlicht (M0)
- **Beobachtung:** Rohfassung schrieb jedes Bild Texte neu und rief `querySelectorAll` auf; ein geklickter Knopf behielt den Fokus (Leertaste hätte Pause doppelt geschaltet). Im 558 px schmalen Vorschaufenster brach das Farbfeld über den Reichsnamen, der „?“-Knopf ragte aus der Leiste, „· dein Reich“ brach mitten im Wort.
- **Ursache:** kein Vergleich vor dem Schreiben; Knöpfe nehmen beim mousedown Fokus; Flex-Kinder schrumpfen auf min-content, Inline-Block + Text bietet einen Umbruchpunkt.
- **Änderung:** `src/ui/dom.js` (setzeText/setzeKlasse/setzeVerborgen nur bei Änderung, `knopfOhneFokus` per mousedown-preventDefault); Knoten einmal merken; HUD in hud/regionsfenster/zeiger/hilfe aufgeteilt; `nowrap` für Farbfeld+Name; Media-Query < 680 px rückt enger statt etwas auszublenden.
- **Messung:** 9 dauerhaft sichtbare Teile; 0 DOM-Änderungen bei 60–120 Bildern Stillstand; je 10 Klicks bei 4× = 10 Wirkungen; Knoten nach 100 Takten identisch; echter Klick auf ⏸ + Leertaste = genau 2 Umschaltungen, Fokus bleibt auf BODY; Kontrast ≥ 8,1 : 1 über jeder Karten-/Reichsfarbe.
- **Lehre:** Ein HUD prüft man auch im schmalen Fenster (Vorschau 558 px). Das Werkzeug-„computer“ erzeugte auf der Leinwand keine pointer-Ereignisse → Karten-Klicks/Hover mit `dispatchEvent(new PointerEvent(...))` auf `#leinwand` prüfen, Tasten gehen echt.

### 2026-11-28 · Runde 2 · HUD Wirtschaft (M1)
- **Beobachtung:** Die Abfragen (`bilanzReich`, `gebaeudeDerRegion`, `kartenWerte`) legen Listen an und dürfen nicht je Bild laufen. Im 520 px schmalen Vorschaufenster deckte das Regionsfenster die Filterleiste zu, und meine erste Abhilfe in der Media-Query wirkte nicht. Der Hafen zeigte „+12 Gold“ direkt neben „Nur an der Küste“. Am 1. Mai wich der Saldo in der Leiste (+72) von der Buchung (+79) ab.
- **Ursache:** Die Media-Query stand vor der Grundregel und hatte dieselbe Spezifität, also gewann die spätere Regel. Wer nie bauen kann, braucht keine Wirkungszahl. Der Gutshof wurde am Buchungstag fertig; laut Tick-Reihenfolge (Entscheidung 8) wird er dann schon mitgebucht.
- **Änderung:** Ein Zähler `stand` in hud.js steigt bei neuem Tag, anderem Spieler, geänderter Kasse oder nach einem eigenen Befehl. Gold, Fenster und Zeiger holen ihre Zahlen nur dann neu. Gebäudezeilen werden einmal je Typ gebaut. Ein dauerhaft unmöglicher Bau zeigt eine gedämpfte Zeile mit dem Grund in derselben Zeile. `#hud #regionsfenster` in der Media-Query hebt die Spezifität. `setzeStil` vergleicht mit einem eigenen Speicher, weil der Browser Farben als rgb() zurückgibt.
- **Messung:**
  - 12 dauerhafte Teile; Deckfläche bei 1920×1080 4,15 % ohne und 8,27 % mit Fenster.
  - Fensterhöhe 284 px bei eigener, 180 px bei fremder Region.
  - 10 Klicks bei 4× ergaben genau einen Bau (−300). Die übrigen wurden mit Grund abgelehnt, die Knoten blieben dieselben.
  - 0 DOM-Änderungen im Stillstand, beim Laufen 1 pro Spieltag.
  - Saldo gleich Goldänderung: im 2. und 3. Monat 79 = 79. Im 1. Monat 72 angezeigt gegenüber 79 gebucht, weil der Bau am Buchungstag fertig wurde.
  - Reichswahl hin und zurück an Tag 0 funktioniert, an Tag 1 ist der Knopf weg.
- **Lehre:** Media-Querys ans Dateiende stellen oder ihre Spezifität heben. Den Hover-Tooltip (:hover) kann das Browser-Werkzeug nicht auslösen, also nur seine Inhalte per DOM prüfen.

### 2026-11-28 · Runde 3 · HUD Heere (M2)
- **Beobachtung:** Mit der Kaserne als 5. Gebäude und dem neuen Abschnitt „Truppen“ wurde das Regionsfenster in Paris 436–440 px hoch (Ziel ≤ 420). Die Zeile „Ausbilden · Keine Kaserne“ wiederholte nur, was die Kaserne-Zeile schon sagte. Ein Marschbefehl per Rechtsklick läuft an den HUD-Knöpfen vorbei, mein alter Rückruf `nachBefehl` hätte ihn nicht bemerkt. Der Wirkungstext der Kaserne „Truppen ausbilden“ bricht in der Gebäudezeile um (+11 px).
- **Ursache:** Jede neue Zeile kostet 18–30 px, und doppelte Auskünfte fallen erst beim Messen auf. Ein Rückruf aus den Knöpfen erfasst nur Befehle, die von Knöpfen kommen. Die Gebäudezeile hat eine feste Knopfspalte (96 px), lange Wirkungstexte haben dort keinen Platz.
- **Änderung:**
  - `heerfenster.js` steht am Platz des Regionsfensters, `hud.js` gibt dem Regionsfenster −1, solange ein Heer gewählt ist (erst verbergen, dann zeigen).
  - `truppen.js` baut 3 Heer-Knöpfe und 3 Ausbilden-Knöpfe einmal und liest die Heer-ID erst beim Klick. Die Zeile „Ausbilden“ gibt es erst mit fertiger Kaserne, Preis und Dauer stehen im Tooltip.
  - `stand` zählt jetzt `anzeige.befehle` aus main.js, `nachBefehl` ist weg.
  - Der Zeiger zeigt Heer, Marsch oder Filter und schreibt den Marsch-Hinweis nur bei einem neuen Objekt.
- **Messung:**
  - 12 dauerhafte Teile.
  - Regionsfenster in Paris: 368 px ohne Kaserne, 410 px bei Kaserne im Bau, 418 px arm (zwei Zeilen „Es fehlen … Gold“), 378 px reich, 390 px während einer Ausbildung. Fremde Region 144 px, Heer-Fenster 178 px (stationiert) bzw. 200 px (im Marsch).
  - 200 zufällige Auswahlwechsel (auch `spiel.zeige` bei gewähltem Heer): 0-mal zwei Fenster.
  - 10 Klicks auf „300“ bei 4×: 1 Wirkung (−75 Gold), dieselben Knoten.
  - Stillstand mit gewähltem Heer und ruhiger Maus, 120 Bilder: 0 DOM-Änderungen, 0 neue Routen. 4 Zielwechsel ergaben 4 Routen.
  - Saldo (+50) gleich Goldänderung (+50), mit Sold −20.
  - Teilheer zurück nach Paris: nach 7 Tagen aufgegangen, Fenster zu, Auswahl −1, Konsole leer.
- **Lehre:** Vor jedem neuen Abschnitt die Fensterhöhe im ungünstigsten Fall messen (arm, im Bau, laufende Ausbildung). Erst Doppeltes streichen, dann über einen Reiter nachdenken. Einen Neu-holen-Zähler an die EINE Stelle hängen, an der Befehle ausgeführt werden (main.js), nicht an einzelne Knöpfe.

### 2026-11-28 · Runde 4 · HUD freie Bewegung (M2b)
- **Beobachtung:** Nach dem Sim-Umbau stürzte das HUD in jedem Bild ab (`heerfenster.js` und `zeiger.js` lasen das entfernte `ziel`), und das hielt die ganze Bildschleife an. Die Bedienzeile im Heer-Fenster war 270 px breit bei 266 px Platz und brach schon in M2 um (+20 px, unbemerkt in der Messung „178 px“). Bei 260 px Breite schnitt der Zeiger 93 von 1.800 Hinweisen ab (längster: „Niederlothringen · Höchstens 8 Wegpunkte“, 313 px). Bei verborgenem Vorschaufenster ist der Viewport 0 × 0 und `requestAnimationFrame` steht.
- **Ursache:** `region −1` als „unterwegs“ war ein Zustand, der in einer Zahl versteckt war; mit dem Lager kam ein dritter Zustand. Die Höhe nur zu messen verrät nicht, WARUM ein Fenster so hoch ist. Hinweise wurden nur mit kurzen Namen ausprobiert.
- **Änderung:**
  - Ort nur nach `heerInfo.lage`: „In Paris stationiert“, „Feldlager · Champagne“, „Nach Rouen“ / „Zum Feldlager · Champagne“, darunter leise „noch 9 Tage · 2 Wegpunkte“. Das Datum steht im Tooltip.
  - Zeiger nach `anzeige.marsch`: „Troyes · 7 Tage Marsch“, „Champagne · 5 Tage, Lager“, „Champagne · + Wegpunkt · 22 Tage“, „Meer · Nicht auf dem Meer“ (über dem Meer nur bei gewähltem Heer). Breite höchstens 320 px, `RAND_RECHTS` 340.
  - `TASTEN.WEGPUNKT` ohne Codes und `STRG` in `tasten.js`. `tests/tasten.mjs` liest `ctrlKey` in `eingabe.js`.
  - Ausbilden-Knöpfe entstehen einmal aus `ausbildungDerRegion().optionen`, `data/heere.js` wird nicht mehr importiert.
  - Bedienzeile −6 px seitlich, also einzeilig.
  - Neue Hilfe `setzeTitel`.
- **Messung:**
  - 12 dauerhafte Teile.
  - Heer-Fenster 158 px (stationiert oder Lager), 178 px (unterwegs), auch im ungünstigsten Fall: „Zum Feldlager · Niederlothringen“, „noch 113 Tage · 7 Wegpunkte“, 8 Halte. Auch bei 520 px Breite, ohne den Filter zu überdecken.
  - 400 Ort-Texte (100 Regionen × 4): breitester 223 px von 266.
  - Zeiger: 1.800 Fälle, 0 abgeschnitten.
  - 120 Bilder Stillstand mit gehaltener Strg: 0 DOM-Änderungen. Strg drücken oder loslassen: je genau 1 Änderung.
  - 200 zufällige Auswahlwechsel: 0-mal zwei Fenster, 0 Fehler. Konsole leer.
  - Klick auf „300“: −75 Gold, dieselben Knoten.
  - Mutationsproben: Ohne `ctrlKey` beim Klick, beim keyup oder in `lese()` werden die neuen Prüfungen rot.
- **Lehre:**
  - Einen Zustand nie in einer Sonderzahl verstecken (−1 = unterwegs). Er bricht, sobald ein dritter Zustand kommt; besser ist ein eigenes Feld (`lage`).
  - Bei jeder Höhenmessung die Zeilen je Element zählen (Höhe ÷ Zeilenhöhe), dann fällt ein Umbruch um 4 px auf.
  - Texte über ALLE Namen messen (unsichtbares `nowrap`-Stück) statt mit Beispielen.
  - Bei verborgener Vorschau: `resize_window` auf eine feste Größe und `spiel.anzeigeAktualisieren({ maus, mausPx, zieht, strg })` direkt aufrufen. Ein echtes `PointerEvent` mit `ctrlKey` auf `#leinwand` plus Screenshot zeichnet ein Bild über die echte Eingabe.

### 2026-11-29 · Runde 5 · Rahmen, mehrere Heere, Abteilen
- **Beobachtung:** Die Bedienzeile „Rechtsklick: alle marschieren · Strg: Wegpunkt“ brach um (47 px statt 27). Die Abteilen-Zeile lief bei „12.300 Mann“ 7 px über (273/266). Mit der Anzahl davor waren 5 von 400 Zeiger-Hinweisen breiter als 320 px. In der Heer-Liste werden 53 von 400 Ort-Texten mit „…“ gekürzt (längster „nach Niederlothringen · 113 Tage“, 204 px bei 160 px Platz). Die Verdrahtung entstand parallel, `aktionen.teilung` fehlte im Test.
- **Ursache:** Jede Zusatzsilbe in einer Zeile mit fester Breite kostet eine ganze Zeile. Feste Spalten in der Liste halten die Zeilen bündig, lassen langen Namen aber wenig Platz.
- **Änderung:**
  - `abteilen.js` (Zeile, reine `naechsteTeilung` mit Node-Test), `heerliste.js` (Zeilen-Vorrat, wächst nur), `rahmen.js` (ein Kasten, nur left/top/width/height).
  - `heerfenster.js` vergleicht die Heer-Liste mit einer eigenen Kopie. `hud.js` fällt ohne `anzeige.heere` auf `[anzeige.heer]` zurück.
  - Bedienzeile „Rechtsklick: alle los · Strg: Wegpunkt“, Abstände der Abteilen-Zeile −7 px, Zeiger 340 px breit (`RAND_RECHTS` 360), Anzahl davor nur ohne Grund.
  - Neue Hilfezeile „Linksklick ziehen · Heere im Rahmen wählen (Umschalt: hinzufügen)“.
- **Messung:** 12 dauerhafte Teile. Heer-Fenster mit 5 Heeren 231 px, 1 Heer mit Abteilen 192 px. Abteilen-Zeile 30 px, einzeilig bis „12.300 Mann“. 0 DOM-Änderungen in 120 Bildern Stillstand, 0 in 60 Bildern mit stehendem Rahmen, 1 Änderung beim Verschieben. Zeiger: 400 Fälle mit Anzahl, keiner über 340 px. Bei 520 × 700 deckt das Fenster den Filter nicht zu. Klick auf eine Zeile wählt genau dieses Heer. Konsole leer.
- **Lehre:** Wenn die Verdrahtung parallel entsteht, die Anzeige über eine Hülle um `spiel.hud.aktualisiere` testen (`Object.assign({}, a, test)`). Main ruft die Methode am selben Objekt auf, also wirkt die Hülle auch im laufenden Bild. Vite lädt nach jeder Änderung an einer JS-Datei die Seite neu, deshalb die Hülle in jedem Prüfschritt neu anlegen.

### 2026-11-29 · Runde 6 (M3 Krieg)
- **Beobachtung:** Die Meldungszeile zeigte vor einer einzelnen neuen Meldung „(+1)“, wenn lange kein Bild lief; die
  Kriegszeile brach bei „September“ um; „Anderer Bau läuft“ kostete bei laufendem Bau dreimal 18 px.
- **Änderung:** Erst Abgelaufenes aufräumen, dann Neues zählen; Monatstexte über alle Monate gemessen; doppelte
  Auskunft gestrichen (BAUPLATZ nur im Tooltip — Rückfrage an den Nutzer offen).
- **Messung:** 12 Teile dauerhaft, 13 im Krieg; 0 DOM-Änderungen im Stillstand; Meldungen im Test eingefroren.
- **Lehre:** Eine Zeile, die in Echtzeit verblasst, bekommt ihre Uhr (`jetzt`) von außen, damit der Test sie stellen
  kann. Grenzwerte der Sim (`schutzBis >= tag`) nie in der UI nachbauen — Feld der Sim lesen.

### 2026-11-29 · Runde 7 · Belagerungsverluste anzeigen, doppelte Regeln weg
- **Beobachtung:** Rouen hat keine Garnison; die erste Fassung „Verluste: 100 Mann · Garnison 0“ sah wie ein Fehler
  aus. Die Garnison verliert erst spät etwas (3 ‰ je Schar und Tag: 3 Scharen → ~111 Tage für 100 Mann), in kurzen
  Belagerungen also nie. „Verluste: Belagerer 12.300 · Garnison 1.200“ ist 270 px breit bei 266 px Platz.
- **Ursache:** Ein Verlustkonto mit ganzen Scharen springt spät und in 100er-Stufen; eine leere Seite ist kein Wert.
- **Änderung:** Eine Hilfe `verlusteText(b, imHeer)` in `ui/krieg.js` für beide Fenster, nennt nur Seiten > 0, leer
  bei 0 : 0 (Zeile dann verborgen — vorher zwei Wochen leere Zeile). Regionsfenster „Verluste: Belagerer 100“, Heer-
  Fenster „Verluste: 100 Mann“, Tooltip `VERLUSTE_TITEL`; −8 px rechts wie die Eingliederung. `aufRueckzug` →
  `heerInfo.rueckzug`, `REICHS_FELDER`/`betrifft` → `meldungBetrifft` (sammle(z, meldungen, reich), kein Besitz),
  `monatText` aus `sim/kalender.js`. `tests/ui-krieg.mjs` prüft die Texte und per Quelltext (ohne Kommentare), dass
  src/ui keine Regel nachbaut.
- **Messung:** Regionsfenster Normandie im Krieg mit Verlustzeile 237 px, Verlustzeile 20 px einzeilig; Heer-Fenster
  belagernd 233 px (mit Abteilen-Zeile). Breitester Fall 270 px in 274 px. Konsole leer, Meldungszeile zeigt weiter.
  `grep -E "aufRueckzug|REICHS_FELDER|schutzBis >=" src/ui` leer. 12 dauerhafte Teile (13 im Krieg) unverändert.
- **Lehre:** Eine neue Zahl immer mit dem Randfall „Seite gibt es nicht“ ansehen (leere Burg), nicht nur 0 vs. viel.
  Nach `location.reload()` im selben Skript bricht die Antwort ab → Neuladen und Prüfen in zwei Aufrufe trennen.
