/**
 * truppen.js — Abschnitt „Truppen“ im Regionsfenster eigener Regionen: Heer in der Garnison und Ausbilden.
 *
 * ZWECK:   Was man in M2 in einer eigenen Holding mit Truppen entscheidet, in ein bis drei Zeilen:
 *            „Truppen   [Heer · 800 Mann ›]“        Klick wählt das Heer → das Heer-Fenster ersetzt dieses Fenster
 *            „Ausbilden          [100] [200] [300]“ erst mit fertiger Kaserne; Preis und Dauer im Tooltip
 *            darunter nur bei Bedarf: der Grund (keine Anzahl geht) oder Balken + „300 Mann fertig am …“
 * LIEST:   src/sim/abfragen-heere.js (heereInRegion, heerInfo, ausbildungDerRegion), src/sim/kalender.js,
 *          data/heere.js (welche Anzahlen es gibt), src/kern/format.js
 * LIEFERT: erstelleTruppen(eltern, karte, aktionen) → { aktualisiere(zustand, id, neu) }
 * REGEL:   Aufbauen + Aktualisieren: HEER_ZEILEN Heer-Knöpfe und je Anzahl ein Ausbilden-Knopf entstehen EINMAL;
 *          Heere, die kommen und gehen, ändern nur Text und `hidden`. Ein Klick liest die Heer-ID erst beim Klicken
 *          aus `heerIds` (das Heer kann seit dem letzten Bild fort sein). Kein `disabled`: gesperrte Knöpfe bleiben
 *          klickbar, der Befehl lehnt ab; der Grund steht im Tooltip und — wenn alle gesperrt sind — in der Zeile.
 *          Ob ausgebildet werden darf, entscheidet nur die Sim (ausbildungDerRegion → befehlPruefen).
 * DEBUG:   `ausbildungDerRegion(spiel.zustand, spiel.karte, spiel.lauf.auswahl)`
 */
import { heereInRegion, heerInfo, ausbildungDerRegion } from '../sim/abfragen-heere.js';
import { datumText } from '../sim/kalender.js';
import { SCHAR_MANN, AUSBILDUNG } from '../../data/heere.js';
import { goldText, saldoText, zahlText, tageText } from '../kern/format.js';
import { baue, setzeText, setzeKlasse, setzeVerborgen, setzeStil } from './dom.js';

/** Sichtbare Heer-Zeilen (Darstellung, kein Spielwert). In M2 steht je Holding höchstens ein Heer je Reich. */
const HEER_ZEILEN = 3;

/** Fortschritt 0..1 → Breite des Balkens in CSS-Prozent */
const PROZENT = 100;

/** Anzahlen, die man ausbilden kann (100, 200, 300): einmal aus data/heere.js, Reihenfolge wie ausbildungDerRegion. */
const ANZAHLEN = Array.from({ length: AUSBILDUNG.hoechstMann / SCHAR_MANN }, (_, i) => (i + 1) * SCHAR_MANN);

/**
 * @param {HTMLElement} eltern das Regionsfenster
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ ausbilden: (region: number, anzahl: number) => any, waehleHeer: (id: number) => void }} aktionen
 */
export function erstelleTruppen(eltern, karte, aktionen) {
  const el = baue(`
    <section class="truppen">
      <div class="garnison"><span class="leise">Truppen</span>
        ${'<button class="heer"></button>'.repeat(HEER_ZEILEN)}<span class="keine leise">keine</span><span class="mehr leise"></span>
      </div>
      <div class="ausbilden">
        <span class="name">Ausbilden</span>
        <span class="tat">${ANZAHLEN.map((a) => `<button class="anzahl">${zahlText(a)}</button>`).join('')}<span class="balken"><i></i></span></span>
        <span class="grund"></span>
      </div>
    </section>`);
  eltern.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const keine = $('.keine'), mehr = $('.mehr'), zeile = $('.ausbilden'), balken = $('.balken'), fuellung = $('.balken i');
  const name = $('.ausbilden .name'), grund = $('.grund');
  const heerKnoepfe = /** @type {HTMLElement[]} */ ([...el.querySelectorAll('button.heer')]);
  const anzahlKnoepfe = /** @type {HTMLElement[]} */ ([...el.querySelectorAll('button.anzahl')]);

  let region = -1;                                   // Region, für die gerade Knöpfe und Texte stehen
  const heerIds = new Array(HEER_ZEILEN).fill(-1);   // Heer hinter jedem Heer-Knopf (−1 = Knopf verborgen)
  heerKnoepfe.forEach((k, i) => { k.onclick = () => { if (heerIds[i] >= 0) aktionen.waehleHeer(heerIds[i]); }; });
  anzahlKnoepfe.forEach((k, i) => { k.onclick = () => aktionen.ausbilden(region, ANZAHLEN[i]); });

  /** Heer-Zeilen der Garnison. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeGarnison(z, id) {
    const heere = heereInRegion(z, id).map((h) => heerInfo(z, karte, h)).filter((h) => h && h.reich === z.spieler);
    heerKnoepfe.forEach((k, i) => {
      const h = heere[i];
      heerIds[i] = h ? h.id : -1;
      setzeVerborgen(k, !h);
      if (h) setzeText(k, `Heer · ${zahlText(h.staerke)} Mann ›`);
    });
    setzeVerborgen(keine, heere.length > 0);
    setzeVerborgen(mehr, heere.length <= HEER_ZEILEN);
    setzeText(mehr, `+${zahlText(heere.length - HEER_ZEILEN)} weitere`);
  }

  /** Ausbilden: Knöpfe oder Balken, darunter nur bei Bedarf eine Zeile. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeAusbildung(z, id) {
    const a = ausbildungDerRegion(z, karte, id);
    // WARUM erst mit fertiger Kaserne: Vorher sagt die Kaserne-Zeile unter „Holding“ schon „Truppen ausbilden“ und
    // ihren Bau-Stand — eine zweite Zeile „Keine Kaserne“ kostete 30 px (Messung Runde 3: Fenster sonst 440 px).
    setzeVerborgen(zeile, !a.kaserne);
    if (!a.kaserne) return;
    const laufend = a.laufend;
    const erste = a.optionen[0];
    const preis = `Je ${zahlText(erste.anzahl)} Mann ${goldText(erste.kosten)} Gold sofort, Sold ${saldoText(-erste.sold)} Gold/Monat, ${tageText(a.tage)} Ausbildung.`;
    const erklaerung = `${preis} Die neuen Truppen kommen zum Heer in dieser Holding. Eine Ausbildung zur Zeit.`;
    if (name.title !== erklaerung) name.title = erklaerung;
    a.optionen.forEach((o, i) => {
      const k = anzahlKnoepfe[i];
      setzeVerborgen(k, laufend !== null);
      setzeKlasse(k, 'gesperrt', o.grund !== null);
      const titel = `${zahlText(o.anzahl)} Mann · ${goldText(o.kosten)} Gold · Sold ${saldoText(-o.sold)} Gold/Monat · ${tageText(a.tage)}${o.grund ? ` — ${o.grund.text}` : ''}`;
      if (k.title !== titel) k.title = titel;
    });
    setzeVerborgen(balken, laufend === null);
    if (laufend) setzeStil(fuellung, 'width', `${Math.round(laufend.fortschritt * PROZENT)}%`);
    const text = grundText(a, laufend);
    setzeText(grund, text);
    setzeVerborgen(grund, text === '');
  }

  /**
   * Zeile unter „Ausbilden“: laufende Ausbildung oder der Grund, wenn KEINE Anzahl geht. Sonst leer — Preis und
   * Dauer stehen im Tooltip (PROJEKT.md §11), ein gesperrter Knopf trägt seinen Grund im Tooltip.
   */
  function grundText(a, laufend) {
    if (laufend) return `${zahlText(laufend.anzahl)} Mann fertig am ${datumText(laufend.fertigTag)}`;
    if (a.optionen.every((o) => o.grund !== null)) return a.optionen[0].grund.text;
    return '';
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
      const eigen = z.besitz[id] === z.spieler;
      setzeVerborgen(el, !eigen);
      if (!eigen) return;
      schreibeGarnison(z, id);
      schreibeAusbildung(z, id);
    },
  };
}
