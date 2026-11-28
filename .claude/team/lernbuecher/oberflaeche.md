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
