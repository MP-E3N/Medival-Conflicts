# Lernbuch Projektleitung

## Regeln (verdichtet)
- Testrunden max. 3 Minuten, max. 3 pro Runde; Nutzer vorher und nachher je einen Satz informieren (Nutzerregel 2026-11-14).
- Experten-Aufrufe sparsam (≤ ~6 pro Runde); Frühwarnung und Bauauftrag an denselben Experten per SendMessage fortsetzen.
- Eigene Agenten-Typen sind nur verfügbar, wenn die Sitzung im Projektordner startet → sonst general-purpose mit „Lies .claude/agents/<rolle>.md“.
- Nutzer prüft per Screenshot-Spieltest und schickt nummerierte Befundlisten; Wünsche wörtlich ins Kickoff übernehmen.
- Bei UI: lieber die schlichteste Variante bauen und zeigen als viele Varianten abfragen (Kronwege 2026-11-10).
- Vorbilder nur im Stil/Genre, nie nachbauen (E-002, wie Schwarmfront E-005).

## Einträge
(Beobachtung → Ursache → Änderung → Messung → Lehre)

### 2026-11-28 · Runde 1
- Beobachtung: Kein Experte musste main.js anfassen, null echte Merge-Konflikte. → Ursache: Ich habe die in der Frühwarnung gewünschten Schnittstellen VOR der Bauphase selbst verdrahtet (Platzhalter in Ansicht/Kamera/HUD). → Lehre: Schnittstellen-Gerüst zuerst, dann parallel bauen.
- Beobachtung: Beim Umbau von eingabe.js blieb eine lokale Variable (r) im pointermove zurück → ReferenceError beim Ziehen, nur durch Lesen bemerkt. → Änderung: sofort behoben (b8b7546). → Lehre: Nach jedem Umbau eigener Dateien npm run regeln + Browser-Check vor dem Commit.
- Beobachtung: Spieluhr lief im verdeckten Fenster 6× zu langsam. → Ursache: dt-Kappe 0,1 s galt für Uhr und Kamera; Vorschau hat ~1,5 Bilder/s. → Änderung: getrennte Kappen (Uhr 1 s, Kamera 0,1 s). → Messung: 12/12 Tage in 3 s bei 2×. → Lehre: Zeitmessungen im verdeckten Fenster immer gegen die erwartete Zahl prüfen.
- Lehre: Kern-Hilfen des Leads zuerst mergen und alle per Nachricht informieren → keine doppelten Hilfen.
- Lehre: Bau-Experten mit Browserbedarf bekommen je eine eigene Vorschau (bannerland-grafiker 5191, bannerland-oberflaeche 5192).

### 2026-11-28 · Runde 2 (M1 Wirtschaft)
- Lehre: „Sim-Schnittstelle zuerst“ (Spielmechanik baut befehle/abfragen/kasse vollständig, Lead nimmt ab, sofort mergen, dann HUD/Tests) verhindert Arbeit gegen Platzhalter. Bei jedem Meilenstein mit neuer Sim-Schicht so vorgehen.
- Beobachtung: Spieltest mit echten Zahlen fand zwei Soll-Punkte, die mit Testwerten unsichtbar waren (Petrol ≈ Meer, „Anderer Bau läuft“ statt „Nur an der Küste“). → Lehre: Spieltest immer mit echtem Spielablauf (Reich wählen, bauen, Zeit laufen lassen), nicht nur mit spiel.* vorbereitet.
- Beobachtung: Im verdeckten Fenster läuft gar kein requestAnimationFrame → Zeit steht. → Lehre: Zeit im Spieltest mit spiel.takt(n) vorspulen und das als Umgebung, nicht als Fehler werten.
- Lehre: Agenten mit sehr großem Kontext (> ~500 k) für kleine Aufträge lieber frisch starten.

### 2026-11-28 · Runde 3 (M2 Heere)
- Lehre: Experten mit großem Kontext frisch starten (Brief + Lernbuch + Protokolle) — funktioniert, günstiger, kein Wissensverlust.
- Lehre: Bei neuen Bewegungs-/Erreichbarkeitsregeln die Frühwarnung „über alle Paare messen“ lassen — fand hier 11 unerreichbare Regionen vor dem Bauen (→ Seefahrt).
- Lehre: Regeln, die zwei Schichten brauchen (holdingPunkt, Anzahllisten), im Kickoff einem Besitzer geben und zuerst liefern lassen; sonst baut jeder eine eigene Kopie.
- Lehre: Gleiten = Sim liefert einmal je Tag eine Tagesstrecke, Grafik interpoliert mit lauf.rest. Keine Sim-Abfrage je Bild.

### 2026-11-28 · Runde 4 (M2b Freie Bewegung)
- Beobachtung: Nach dem Sim-Merge war main im Browser eingefroren, bis die Oberfläche kam. → Ursache: Formatwechsel (`ziel` entfernt) bricht Leser in drei Schichten; eine Ausnahme im HUD fliegt vor requestAnimationFrame. → Änderung: Oberfläche und Prüfer auf meinem Branch (Sim + Verdrahtung) gestartet, während der Lead abnahm. → Lehre: Bei Formatwechseln über Schichten alle Leser parallel auf einem gemeinsamen Branch bauen lassen und zusammen mergen.
- Lehre: Die eigene Verdrahtung (heerauswahl.js) vor dem Merge in Node mit einer Attrappe der Ansicht prüfen (17/17) — fand dabei, dass Rouen 1200 englisch ist (Testdaten falsch, nicht der Code).
- Lehre: Strg als Spieltaste braucht Browser-Schutz: Kürzel der Spieltasten abfangen, Strg + W nur per beforeunload (nur mit gehaltener Strg, sonst fragt jedes Vite-Neuladen).
- Lehre: Eigene Skripte nie per PowerShell Get-Content/-replace umschreiben (Umlaute kaputt) → Edit-Werkzeug.

### 2026-11-29 · Runde 6 (M3 Krieg)
- Beobachtung: Grafik konnte parallel zur Sim bauen, weil die Schnittstelle (Entscheidung 10) vor der Bauphase
  festgelegt war; Lead-Regeln zuerst gemergt → Spielmechanik baute von Anfang an regelkonform. → Lehre: Bei großen
  Meilensteinen die Sim→Grafik/UI-Schnittstelle im Protokoll festschreiben, dann Grafik gleichzeitig mit der Sim starten
  (Vorgabewerte für fehlende Felder), UI und Prüfer nach dem Sim-Merge.
- Beobachtung: Ein Zeittest (≤ 3 ms je Route) wurde unter Last rot, während ein Experte parallel maß. → Änderung:
  Ausreißer nachmessen. → Lehre: Zeitgrenzen in Tests immer mit Nachmessung, nie eine Einzelmessung als Maximum.
- Beobachtung: Eine eigene Regel versteckt sich gern als Kopie in einer anderen Schicht (Glättung „eigenes Land“,
  UI „betrifft den Spieler“, UI „schutzBis > tag“). → Lehre: In der Frühwarnung gezielt fragen „wo rechnet eine andere
  Schicht dieselbe Regel nach?“.
- Lehre: Im Browser-Test werden Rechtsklicks erst im nächsten Bild verarbeitet — nach einem echten Klick kurz warten,
  bevor `spiel.takt(n)` vorspult.

### 2026-11-29 · Runde 7 (Belagerungsverluste, Zeichen, Burg-Auswahl, Pflege nach M3)
- Beobachtung: Mein Wertevorschlag „3 %/2 % je 10 Tage, mind. 1 Schar“ hätte Belagern leichter gemacht (Paris-Garnison
  700 → 200). → Ursache: Rundung auf Scharen frisst kleine Prozente bzw. macht sie pauschal. → Änderung: Verlustkonto
  (Promille je Tag). → Lehre: Werte mit Scharen-Rundung nie ohne Monte Carlo über kleine und große Heere in den Kickoff.
- Lehre: Frühwarnung → Bauauftrag → Nacharbeit per SendMessage an denselben Experten hat sich bewährt (6 Agenten, keiner
  neu gestartet außer Oberfläche, die erst nach dem Sim-Merge kam).
- Lehre: Den Lead bei jeder Abnahme einen Probe-Merge gegen das aktuelle main machen lassen → sieben Branches ohne Konflikt.
- Lehre: Wird die Testliste (alle.mjs) umgebaut, tragen Branches, die vorher abzweigten, ihre neuen Testdateien nicht
  ein → beim Merge selbst einsortieren (die Liste prüft sich jetzt selbst und wird sonst rot).
