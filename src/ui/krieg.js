/**
 * krieg.js — Abschnitt „Krieg“ im Regionsfenster, direkt unter der Herrscher-Zeile (M3, Runde 6).
 *
 * ZWECK:   Was man in M3 an einer Region über Krieg entscheidet, in null bis drei Zeilen (jede nur bei Bedarf):
 *            fremde Region   „Frieden            [Krieg erklären]“ → 1. Klick „Wirklich Krieg?“, 2. Klick erklärt
 *                            „Im Krieg seit Mai 1200   [Frieden]“  darunter leise der Grund („Frieden: noch 42 Tage“)
 *                            „Waffenruhe bis Mai 1201“             (kein Knopf; Rest im Tooltip)
 *            jede Region     „Belagert von England · noch 12 Tage“ (Tooltip: Sturm am …, Mann auf beiden Seiten)
 *                            darunter leise „Verluste: Belagerer 300 · Garnison 100“ (Runde 7; erst ab dem
 *                            ersten Verlust — vorher stünde dort zwei Wochen lang eine leere Zeile)
 *            eigene Region   „Eingegliedert 40 % · voll im Mai 1201“ (Tooltip: Datum, Abzug je Monat bis dahin)
 *          Lange Reichsnamen („Belagert von Kreuzfahrerstaaten · noch 120 Tage“) brechen in eine zweite Zeile um.
 * LIEST:   src/sim/abfragen-krieg.js (diplomatie, belagerungInfo, eingliederungInfo), src/sim/befehle.js
 *          (befehlPruefen für REICH_WAEHLEN), src/sim/kalender.js (datumText, monatText), data/krieg.js (Tage im
 *          Tooltip), src/kern/format.js
 * LIEFERT: erstelleKrieg(eltern, karte, aktionen) → { aktualisiere(zustand, id, neu) }
 *          verlusteText(b, imHeer) → „Verluste: Belagerer 300 · Garnison 100“ oder '' (auch fürs Heer-Fenster;
 *          ohne DOM, tests/ui-krieg.mjs) · VERLUSTE_TITEL (Tooltip der Zeile)
 * REGEL:   Ob Krieg oder Frieden erlaubt ist, entscheidet nur die Sim (diplomatie().grundKrieg/grundFrieden =
 *          befehlPruefen). Kein `disabled`: ein gesperrter Knopf bleibt klickbar, der Befehl lehnt ab, der Grund
 *          steht in der Zeile darunter. Aufbauen + Aktualisieren wie überall (dom.js).
 *          An Tag 0 (solange „Als … spielen“ geht) und ohne eigenes Land gibt es keinen Kriegsknopf.
 * WARUM zwei Klicks und kein Dialog: Ein Dialog wäre ein zweites Fenster (§11). Ein Fehlklick kostet 60 Tage Krieg
 *          und ein Jahr Waffenruhe. Die Scharfstellung fällt nur beim Regionswechsel oder wenn sich der Stand
 *          ändert (Krieg erklärt) zurück — NICHT bei jedem neuen Tag, sonst spränge sie bei 4× sofort zurück.
 * DEBUG:   `diplomatie(spiel.zustand, spiel.karte, spiel.zustand.spieler, spiel.zustand.besitz[spiel.lauf.auswahl])`
 */
import { diplomatie, belagerungInfo, eingliederungInfo } from '../sim/abfragen-krieg.js';
import { befehlPruefen } from '../sim/befehle.js';
import { datumText, monatText } from '../sim/kalender.js';
import { KRIEG } from '../../data/krieg.js';
import { zahlText, saldoText, tageText } from '../kern/format.js';
import { baue, setzeText, setzeTitel, setzeKlasse, setzeVerborgen } from './dom.js';

/** Tooltip der Verlust-Zeile (Regionsfenster und Heer-Fenster): woher die Verluste kommen. */
export const VERLUSTE_TITEL = 'Seit Beginn der Belagerung, ohne Sturm: Seuche, Hunger, Ausfälle — alle Belagerer zusammen';

/**
 * Verlust-Zeile einer Belagerung (Regionsfenster und Heer-Fenster): nur Seiten mit Verlusten, leer ohne Verluste.
 * WARUM nicht „Garnison 0“: Eine leere Burg verliert nie etwas — die Null sähe dann wie ein Fehler aus.
 * @param {{ verlustBelagerer: number, verlustGarnison: number }} b aus belagerungInfo
 * @param {boolean} [imHeer] true = Heer-Fenster des Belagerers: eigene Verluste als „300 Mann“ statt „Belagerer 300“
 * @returns {string} „Verluste: Belagerer 300 · Garnison 100“, „Verluste: Garnison 100“ oder ''
 */
export function verlusteText(b, imHeer = false) {
  const teile = [];
  const mann = zahlText(b.verlustBelagerer);
  if (b.verlustBelagerer > 0) teile.push(imHeer ? `${mann} Mann` : `Belagerer ${mann}`);
  if (b.verlustGarnison > 0) teile.push(`Garnison ${zahlText(b.verlustGarnison)}`);
  return teile.length > 0 ? `Verluste: ${teile.join(' · ')}` : '';
}

/**
 * @param {HTMLElement} eltern das Regionsfenster
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ kriegErklaeren?: (gegner: number) => any, frieden?: (gegner: number) => any }} aktionen
 */
export function erstelleKrieg(eltern, karte, aktionen) {
  const el = baue(`
    <section class="krieg">
      <div class="stand"><span class="text"></span><button class="tat"></button></div>
      <div class="grund"></div>
      <div class="belagerung"></div>
      <div class="verluste leise" hidden></div>
      <div class="eingliederung"></div>
    </section>`);
  eltern.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const standZeile = $('.stand'), text = $('.stand .text'), knopf = $('.tat'), grund = $('.grund');
  const belagerung = $('.belagerung'), verluste = $('.verluste'), eingliederung = $('.eingliederung');
  verluste.title = VERLUSTE_TITEL;

  let gegner = -1;        // Reich hinter dem Knopf
  let art = '';           // 'krieg' = Knopf erklärt Krieg, 'frieden' = Knopf schließt Frieden, '' = kein Knopf
  let scharf = false;     // erster Klick auf „Krieg erklären“ war schon
  let region = -1, stand = '';

  knopf.onclick = () => {
    if (art === 'frieden') { if (aktionen.frieden) aktionen.frieden(gegner); return; }
    if (art !== 'krieg') return;
    if (!scharf) { scharf = true; schreibeKnopf(); return; }
    scharf = false;
    if (aktionen.kriegErklaeren) aktionen.kriegErklaeren(gegner);
    schreibeKnopf();
  };

  function schreibeKnopf() {
    setzeText(knopf, art === 'frieden' ? 'Frieden' : scharf ? 'Wirklich Krieg?' : 'Krieg erklären');
    setzeKlasse(knopf, 'scharf', scharf);
  }

  /** Zeile Krieg/Frieden/Waffenruhe einer fremden Region. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeStand(z, besitzer) {
    const d = diplomatie(z, karte, z.spieler, besitzer);
    if (d.stand !== stand || besitzer !== gegner) scharf = false;
    stand = d.stand; gegner = besitzer;
    const g = d.stand === 'krieg' ? d.grundFrieden : d.grundKrieg;
    art = d.stand === 'krieg' ? 'frieden' : d.stand === 'frieden' ? 'krieg' : '';
    if (d.stand === 'krieg') {
      setzeText(text, `Im Krieg seit ${monatText(d.seitTag)}`);
      setzeTitel(text, `Seit ${datumText(d.seitTag)} · Frieden frühestens am ${datumText(d.friedenAbTag)}`);
    } else if (d.stand === 'waffenruhe') {
      setzeText(text, `Waffenruhe bis ${monatText(d.bisTag)}`);
      setzeTitel(text, `Bis ${datumText(d.bisTag)} kein neuer Krieg mit ${karte.reiche[besitzer].name}`);
    } else {
      setzeText(text, 'Frieden');
      setzeTitel(text, '');
    }
    setzeVerborgen(knopf, art === '');
    setzeKlasse(knopf, 'gesperrt', g !== null);
    const ruhe = `danach ${tageText(KRIEG.waffenruheTage)} Waffenruhe`;
    setzeTitel(knopf, art === 'krieg'
      ? `Zweimal klicken. Frieden geht erst ${tageText(KRIEG.friedenAbTage)} nach Kriegsbeginn, ${ruhe}`
      : art === 'frieden' ? `Der Gegner nimmt an. Jeder behält, was er hat; ${ruhe}` : '');
    schreibeKnopf();
    // Waffenruhe: der Grund („Waffenruhe: noch 300 Tage“) sagte nur dasselbe wie die Zeile → nur im Tooltip.
    const grundText = g && art !== '' ? g.text : '';
    setzeText(grund, grundText);
    setzeVerborgen(grund, grundText === '');
  }

  /** @param {import('../sim/zustand.js').Zustand} z */
  function schreibeBelagerung(z, id) {
    const b = belagerungInfo(z, karte, id);
    setzeVerborgen(belagerung, !b);
    const verlust = b ? verlusteText(b) : '';
    setzeText(verluste, verlust);
    setzeVerborgen(verluste, verlust === '');
    if (!b) return;
    const wer = b.reich === z.spieler ? 'dir' : karte.reiche[b.reich].name;
    setzeText(belagerung, `Belagert von ${wer} · noch ${tageText(b.tage)}`);
    const garnison = b.garnison > 0 ? `Garnison ${zahlText(b.garnison)} Mann` : 'ohne Garnison: die Burg fällt dann';
    setzeTitel(belagerung, `Sturm am ${datumText(b.fertigTag)} · Belagerer ${zahlText(b.staerke)} Mann · ${garnison}`);
  }

  /** @param {import('../sim/zustand.js').Zustand} z */
  function schreibeEingliederung(z, id, eigen) {
    const e = eigen ? eingliederungInfo(z, karte, id) : null;
    setzeVerborgen(eingliederung, !e);
    if (!e) return;
    // Breitester Fall „Eingegliedert 99 % · voll im September 1201“ = 272 px; die Zeile ragt dafür 8 px in den
    // Innenrand (style.css). 100 % zeigt sie nie: am vollTag endet die Eingliederung (besitz.js).
    setzeText(eingliederung, `Eingegliedert ${zahlText(e.prozent)} % · voll im ${monatText(e.vollTag)}`);
    setzeTitel(eingliederung, `Erobert: Der Ertrag steigt bis zum ${datumText(e.vollTag)} auf 100 % · bis dahin weniger Ertrag (jetzt ${saldoText(-e.abzug)} Gold/Monat)`);
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {number} id gewählte Region
     * @param {boolean} neu Region gewechselt oder Spielstand geändert → Abfragen neu holen
     */
    aktualisiere(z, id, neu) {
      if (!neu) return;
      if (id !== region) { region = id; scharf = false; }
      const besitzer = z.besitz[id];
      const eigen = besitzer === z.spieler;
      const ohneLand = z.reiche[z.spieler].hauptstadt < 0;
      const tagNull = !eigen && befehlPruefen(z, karte, { art: 'REICH_WAEHLEN', reich: besitzer }) === null;
      const mitStand = !eigen && !ohneLand && !tagNull;
      setzeVerborgen(standZeile, !mitStand);
      if (mitStand) schreibeStand(z, besitzer);
      else { art = ''; scharf = false; setzeVerborgen(grund, true); }
      schreibeBelagerung(z, id);
      schreibeEingliederung(z, id, eigen);
    },
  };
}
