/**
 * holding.js — Abschnitt „Holding“ im Regionsfenster: Ertrag, Unterhalt, Gebäude mit Bauen-Knopf, Reichswahl.
 *
 * ZWECK:   Alles, was man in M1 in einer Region entscheidet, in wenigen Zeilen:
 *            „Ertrag +24 · Unterhalt −3 /Monat“ (Ertrag mit Aufschlüsselung beim Darüberfahren)
 *            je Gebäude eine Zeile: Name · Wirkung · [Bauen 300] | Balken | ✓ — Grund in derselben Zeile
 *            fremde Region: nur der Ertrag, an Tag 0 der Knopf „Als … spielen“
 * LIEST:   src/sim/abfragen.js (gebaeudeDerRegion, ertragPosten, einnahmenRegion, ausgabenRegion),
 *          src/sim/befehle.js (befehlPruefen für REICH_WAEHLEN), src/sim/kalender.js, data/gebaeude.js,
 *          data/wirtschaft.js (ERTRAGSPOSTEN), src/kern/format.js
 * LIEFERT: erstelleHolding(eltern, karte, aktionen) → { aktualisiere(zustand, id, neu) }
 * REGEL:   Gebäudezeilen werden EINMAL für alle Typen aus data/gebaeude.js gebaut; danach ändern sich nur
 *          Klassen und Texte (sonst gehen Klicks bei laufendem Spiel verloren). Kein `disabled`: gesperrte
 *          Knöpfe bleiben klickbar, der Befehl lehnt ab und der Grund steht in der Zeile.
 *          Ob gebaut oder gewählt werden darf, entscheidet nur befehlPruefen — das HUD hat keine eigene Regel.
 * DEBUG:   `gebaeudeDerRegion(spiel.zustand, spiel.karte, spiel.lauf.auswahl)`
 */
import { gebaeudeDerRegion, ertragPosten, einnahmenRegion, ausgabenRegion } from '../sim/abfragen.js';
import { befehlPruefen } from '../sim/befehle.js';
import { datumText } from '../sim/kalender.js';
import { GEBAEUDE } from '../../data/gebaeude.js';
import { ERTRAGSPOSTEN } from '../../data/wirtschaft.js';
import { goldText, saldoText, zahlText } from '../kern/format.js';
import { baue, setzeText, setzeKlasse, setzeVerborgen, setzeStil } from './dom.js';

/** Gründe, bei denen der Bauen-Knopf gedämpft stehen bleibt (später geht es); sonst steht nur der Grund da. */
const SPAETER_MOEGLICH = new Set(['GOLD', 'BAUPLATZ']);

/** Fortschritt 0..1 → Breite des Balkens in CSS-Prozent */
const PROZENT = 100;

/** Zeile der Ertrags-Aufschlüsselung je Posten-Art (Grundertrag + Gebäude), einmal gebaut. */
const ERTRAGS_ARTEN = [...Object.entries(ERTRAGSPOSTEN), ...GEBAEUDE.map((g) => [g.schluessel, g.name])];

/**
 * Gebäudezeile (Vorlage, einmal je Typ). Die `title`-Texte setzt das Programm per DOM, nicht hier.
 * WARUM: Ein Text aus data/ mit „"“ oder „<“ würde in der Vorlage das HTML zerbrechen; per DOM bleibt er Text.
 */
const gebaeudeZeile = (g) => `
  <li data-g="${g.schluessel}">
    <span class="name">${g.name}</span><span class="wirkung"></span>
    <span class="tat">
      <button class="bauen">Bauen ${goldText(g.kosten)}</button>
      <span class="balken"><i></i></span><span class="haken" title="Steht">✓</span>
    </span>
    <span class="grund"></span>
  </li>`;

/**
 * @param {HTMLElement} eltern das Regionsfenster
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ bauen: (region: number, gebaeude: string) => any, reichWaehlen: (reich: number) => any }} aktionen
 *   WARUM kein Rückruf „Befehl lief“ mehr: main.js zählt erfolgreiche Befehle (`anzeige.befehle`), hud.js macht
 *   daraus einen neuen `stand` — auch für Befehle, die nicht von einem Knopf kommen (Rechtsklick = Marsch).
 */
export function erstelleHolding(eltern, karte, aktionen) {
  const el = baue(`
    <section class="holding">
      <div class="ertrag">
        <span class="tipp-anker">Ertrag <b class="ein"></b>
          <div class="tipp"><div class="kopf">Ertrag je Monat</div><table>${ERTRAGS_ARTEN.map(([art, name]) => `<tr data-art="${art}"><td>${name}</td><td class="zahl"></td></tr>`).join('')}</table></div>
        </span><span class="unterhalt"> · Unterhalt <b class="aus"></b></span> <span class="leise">/Monat</span>
      </div>
      <ul class="gebaeude">${GEBAEUDE.map(gebaeudeZeile).join('')}</ul>
      <button class="waehlen"></button>
    </section>`);
  eltern.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const ein = $('.ein'), aus = $('.aus'), unterhalt = $('.unterhalt'), liste = $('.gebaeude'), waehlen = $('.waehlen');
  const posten = new Map([...el.querySelectorAll('.tipp tr')].map((tr) => [/** @type {HTMLElement} */ (tr).dataset.art,
    { tr: /** @type {HTMLElement} */ (tr), zahl: /** @type {HTMLElement} */ (tr.querySelector('.zahl')) }]));
  const zeilen = GEBAEUDE.map((g) => {
    const li = /** @type {HTMLElement} */ (el.querySelector(`li[data-g="${g.schluessel}"]`));
    const teil = (sel) => /** @type {HTMLElement} */ (li.querySelector(sel));
    teil('.name').title = g.erklaerung;
    return { li, wirkung: teil('.wirkung'), knopf: teil('.bauen'), balken: teil('.balken'), fuellung: teil('.balken i'), haken: teil('.haken'), grund: teil('.grund') };
  });

  let region = -1;   // Region, für die gerade Knöpfe und Texte stehen
  let waehlbar = -1; // Reich hinter „Als … spielen“
  zeilen.forEach((zl, i) => {
    zl.knopf.onclick = () => aktionen.bauen(region, GEBAEUDE[i].schluessel);
  });
  waehlen.onclick = () => aktionen.reichWaehlen(waehlbar);

  /** Ertragszeile und ihre Aufschlüsselung. @param {import('../sim/zustand.js').Zustand} z @param {boolean} eigen */
  function schreibeErtrag(z, id, eigen) {
    setzeText(ein, saldoText(einnahmenRegion(z, karte, id)));
    const kosten = ausgabenRegion(z, karte, id);
    // Unterhalt fremder Reiche ist geheim (wie im Kartenfilter Ausgaben); 0 wird weggelassen.
    setzeVerborgen(unterhalt, !eigen || kosten === 0);
    setzeText(aus, saldoText(-kosten));
    const eintraege = ertragPosten(z, karte, id);
    for (const [art, p] of posten) {
      const treffer = eintraege.find((x) => x.art === art);
      setzeVerborgen(p.tr, !treffer);
      if (treffer) setzeText(p.zahl, saldoText(treffer.betrag));
    }
  }

  /** Gebäudezeilen: Stand, Wirkung, Knopf oder Balken oder ✓, Grund. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeGebaeude(z, id) {
    const bau = z.holdings[id].bau;
    gebaeudeDerRegion(z, karte, id).forEach((g, i) => {
      const zl = zeilen[i];
      const code = g.grund ? g.grund.code : '';
      // Hier nie baubar (Küste, Bergland): Zeile gedämpft, ohne Wirkung — sonst stünde „+12 Gold“ neben „Nur an der Küste“.
      const unmoeglich = g.stand === 'frei' && code !== '' && !SPAETER_MOEGLICH.has(code);
      setzeKlasse(zl.li, 'unmoeglich', unmoeglich);
      setzeText(zl.wirkung, unmoeglich ? '' : g.wirkung);
      setzeVerborgen(zl.knopf, g.stand !== 'frei' || unmoeglich);
      setzeKlasse(zl.knopf, 'gesperrt', code !== '');
      // Bauzeit aus der Abfrage (bauMonate), nicht selbst gerechnet — eine Rechnung, eine Stelle (CODESTIL §5).
      // WARUM „Anderer Bau läuft“ (BAUPLATZ) nur im Tooltip: Die Zeile stand bei laufendem Bau unter JEDEM freien
      // Gebäude (3 × 18 px) und sagte nur, was der Balken darunter schon zeigt (Runde 6: Platz für Krieg-Zeilen).
      const nurTitel = code === 'BAUPLATZ';
      const titel = `Kosten ${goldText(g.kosten)} Gold · Unterhalt ${saldoText(-g.unterhalt)} Gold/Monat · Bauzeit ${zahlText(g.bauMonate)} Monate${nurTitel ? ` — ${g.grund.text}` : ''}`;
      if (zl.knopf.title !== titel) zl.knopf.title = titel;
      setzeVerborgen(zl.balken, g.stand !== 'imBau');
      setzeVerborgen(zl.haken, g.stand !== 'fertig');
      if (g.stand === 'imBau') setzeStil(zl.fuellung, 'width', `${Math.round(g.fortschritt * PROZENT)}%`);
      const text = g.stand === 'imBau' && bau ? `fertig am ${datumText(bau.fertigTag)}` : g.stand === 'frei' && g.grund && !nurTitel ? g.grund.text : '';
      setzeText(zl.grund, text);
      setzeVerborgen(zl.grund, text === '');
    });
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {number} id gewählte Region
     * @param {boolean} neu Region gewechselt oder Spielstand geändert → Abfragen neu holen
     */
    aktualisiere(z, id, neu) {
      if (!neu) return;
      region = id;
      const besitzer = z.besitz[id];
      const eigen = besitzer === z.spieler;
      schreibeErtrag(z, id, eigen);
      setzeVerborgen(liste, !eigen);
      if (eigen) schreibeGebaeude(z, id);
      // „Als … spielen“ nur, wenn der Befehl jetzt erlaubt wäre (Tag 0, fremdes Reich mit Land).
      const darf = !eigen && befehlPruefen(z, karte, { art: 'REICH_WAEHLEN', reich: besitzer }) === null;
      setzeVerborgen(waehlen, !darf);
      if (darf) { waehlbar = besitzer; setzeText(waehlen, `Als ${karte.reiche[besitzer].name} spielen`); }
    },
  };
}
