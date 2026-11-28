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
