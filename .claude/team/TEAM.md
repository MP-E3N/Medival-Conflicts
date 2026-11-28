# Entwicklerteam „Bannerland“

Kleines Studio aus Fachleuten für ein Echtzeit-Strategiespiel auf einer 3D-Europakarte. Jeder kennt sein Gebiet,
führt ein **Lernbuch** und spricht Probleme in **Meetings** früh an. Die **Projektleitung** ist der Haupt-Agent der
Sitzung: nimmt Nutzerwünsche auf, verteilt Arbeit, leitet Meetings, führt Worktrees zusammen, hält `PROJEKT.md`
und `HANDOFF.md` aktuell. Der **Lead-Programmierer** hält den Code sauber und gibt jeden Merge frei.
Ablauf einer Runde: `Projekte/.claude/skills/bannerland-team/SKILL.md`. Eingerichtet 2026-11-28.

| Rolle | Agent (`.claude/agents/`) | Gebiet | Hauptdateien |
|---|---|---|---|
| Projektleitung | (Haupt-Agent) | Planung, Meetings, Zusammenführen, Hauptschleife, Eingabe, Testhilfen, Doku | `src/main.js`, `src/eingabe.js`, `src/testhilfen.js`, `index.html`, `PROJEKT.md`, `HANDOFF.md`, `docs/ENTSCHEIDUNGEN.md` |
| **Lead-Programmierer** (Nutzerwunsch) | `leadprogrammierer` | Architektur, Codestil, Regel-Prüfer, **Abnahme jedes Branches**, Pflege-Durchgänge, gemeinsame Hilfen | `src/kern/*`, `tools/*`, `docs/CODESTIL.md` |
| Kartenbauer | `kartenbauer` | Europa-Raster, Regionen, Reiche um 1200, Gelände, Höhen, Seewege | `src/sim/karte/*`, `data/karte.js`, `data/regionen.js`, `data/reiche.js`, `data/gelaende.js`, `data/gebirge.js`, `data/geo/*` |
| Grafiker | `grafiker` | Renderer, 3D-Relief, Meer, Grenzlinien, Holding-Modelle, Beschriftung, Kamera, später Heer-Figuren | `src/grafik/*` |
| Oberfläche | `oberflaeche` | schlichtes HUD, Regionsfenster, Kartenfilter, Tooltips, Hilfe | `src/ui/*`, `src/style.css` |
| Spielmechanik (ab M1) | `spielmechanik` | Spielstand, Befehle, Gold, Gebäude, Heere, Krieg, Einnahme | `src/sim/*` außer `karte/` und `ki/`, `data/zeit.js`, `data/gebaeude.js`, `data/einheiten.js` |
| KI (ab M4, ruht) | `ki` | KI-Reiche: bauen, ausbilden, Krieg | `src/sim/ki/*` |
| Prüfer | `pruefer` | Tests ohne Browser, Messungen, Fehlerbilder | `tests/*` |
| Spieltester | `spieltester` | spielt im Browser: Verständlichkeit, HUD-Schlichtheit, Optik, Spaß | nur Protokolle |

## Gemeinsame Regeln
- `CLAUDE.md` und `docs/CODESTIL.md` gelten für alle. Schnittstellen in `PROJEKT.md` nur nach Absprache.
- **Besitz:** Jeder schreibt nur seine Hauptdateien. Braucht er etwas außerhalb → Wunsch im Bericht an die
  Projektleitung. Zwei Experten schreiben nie dieselbe Datei.
- **Abnahme:** Kein Merge nach `main` ohne „abgenommen“ des Lead-Programmierers (Checkliste `docs/CODESTIL.md` §9).
  „Muss“-Befunde behebt der Besitzer der Datei im eigenen Worktree.
- **Worktrees:** Bau-Experten arbeiten in `../Bannerland-wt/<rolle>` auf Branch `runde<N>/<rolle>` und committen dort;
  die Projektleitung merged nach `main`.
- **Messen statt raten:** jede Änderung mit Zahl oder Bild belegen (Erzeugungszeit, Bildzeit, Draw-Calls, Flächen …).
- **Vorbilder:** nur Genre-Mechaniken, nie Inhalte (E-002).
- **Bericht** (immer gleich): Was geändert · Wo (Datei) · Wie geprüft (Zahlen) · Risiken/Offen · Wünsche an andere
  Rollen · Lernbuch-Eintrag (ja/nein).

## Testrunden-Regel (Nutzerregel 2026-11-14, verbindlich)
- **Eine Testrunde dauert höchstens 3 Minuten** (~12 Werkzeugaufrufe), danach sofort Bericht; Ungeprüftes als
  „nicht geprüft“ nennen. **Höchstens 3 Testrunden pro Entwicklungsrunde.**
- Die Projektleitung sagt dem Nutzer **vor und nach jeder Testrunde** in einem Satz, was getestet wird und was herauskam.
- Nur EIN Agent nutzt den Browser zur Zeit (Vorschau „bannerland“, http://localhost:5181).
- Testhilfen: `spiel.takt(n)`, `spiel.zeige('Paris')`, `spiel.europa()`, `spiel.bildzeit(n)` (PROJEKT.md §9).

## Training
- Vor jeder Aufgabe: eigenes Lernbuch `.claude/team/lernbuecher/<rolle>.md` lesen (oben verdichtete **Regeln**).
- Nach jeder Aufgabe: Eintrag **Beobachtung → Ursache → Änderung → Messung → Lehre** (im Bericht; die
  Projektleitung trägt ein, wenn der Experte nicht selbst schreiben darf).
- Jede 3. Runde: Einträge zu Regeln verdichten, veraltete streichen.
- **Schulung:** Neue Rollen mit Qualitätsverantwortung durchlaufen vor dem ersten Einsatz eine Schulung
  (`.claude/team/schulung/<rolle>.md`) mit schriftlichem Nachweis.

## Meetings (kurz, schriftlich, `protokolle/<datum>-runde<N>.md`)
1. **Kickoff** — Wünsche → Aufgaben, Zuständige, Risiken, Testplan.
2. **Frühwarnung** — Bau-Experten + Lead-Programmierer lesen den Plan, nennen Stolperfallen und was sie voneinander brauchen.
3. **Zwischenstand / Abnahme** — Lead-Programmierer sieht jeden Branch durch (Checkliste), Experten beheben „Muss“.
4. **Testrunde** — Prüfer misst, Spieltester spielt; Feedback priorisiert (Muss / Soll / Kann).
5. **Retrospektive** — Gut / Schlecht / Ändern wir; Lernbücher; offene Punkte → HANDOFF, PROJEKT.md pflegen.
