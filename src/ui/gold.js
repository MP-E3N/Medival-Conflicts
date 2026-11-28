/**
 * gold.js — „Gold 1.240 (+35)“ in der Leiste, mit Aufschlüsselung beim Darüberfahren.
 *
 * ZWECK:   Die eine Wirtschaftszahl, die immer sichtbar ist: Kasse und Saldo je Monat. Woher der Saldo kommt
 *          (je Buchungsart) und was letzten Monat wirklich gebucht wurde, steht in einem Kästchen beim
 *          Darüberfahren — kein Fenster (PROJEKT.md §11 „Erklärungen stehen im Tooltip“).
 * LIEST:   zustand.reiche[spieler].gold, src/sim/abfragen.js (bilanzReich, kassenbuch), data/wirtschaft.js
 *          (BUCHUNGSARTEN), src/kern/format.js
 * LIEFERT: erstelleGold(nach, karte) → { aktualisiere(zustand, neu) }   (steht in der Leiste direkt hinter `nach`)
 *          neu = true, wenn sich Tag, Spieler oder Kasse geändert haben oder ein Befehl lief (hud.js)
 * REGEL:   Zahlen nur aus abfragen.js, Texte nur über goldText/saldoText. Abfragen nur bei `neu`, nie je Bild
 *          (sie legen Listen an). Mit Vorzeichen statt rot/grün.
 * DEBUG:   `bilanzReich(spiel.zustand, spiel.karte, spiel.zustand.spieler)`
 */
import { bilanzReich, kassenbuch } from '../sim/abfragen.js';
import { BUCHUNGSARTEN } from '../../data/wirtschaft.js';
import { goldText, saldoText } from '../kern/format.js';
import { baue, setzeText, setzeVerborgen } from './dom.js';

/** Eine Tabellenzeile je Buchungsart; `data-art` verbindet sie mit dem Schlüssel aus BUCHUNGSARTEN. */
const zeile = (a) => `<tr data-art="${a.schluessel}"><td>${a.name}</td><td class="zahl"></td></tr>`;

/**
 * @param {HTMLElement} nach Element der Leiste, hinter dem das Gold steht (das Reich)
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 */
export function erstelleGold(nach, karte) {
  const el = baue(`
    <span id="hud-gold">
      Gold <b class="kasse"></b> <span class="saldo"></span>
      <div class="tipp">
        <div class="kopf">Je Monat</div>
        <table class="monatlich">${BUCHUNGSARTEN.filter((a) => a.regelmaessig).map(zeile).join('')}
          <tr class="summe"><td>Saldo</td><td class="zahl"></td></tr></table>
        <div class="kopf">Letzter Monat</div>
        <table class="vormonat">${BUCHUNGSARTEN.map(zeile).join('')}</table>
        <p class="leer">Noch keine Monatsbuchung.</p>
        <p class="hinweis">Gebucht wird am Ersten jedes Monats.</p>
      </div>
    </span>`);
  nach.after(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const kasse = $('.kasse'), saldo = $('.saldo'), summe = $('.summe .zahl'), leer = $('.leer');
  /** Zahlenzellen je Buchungsart, einmal gemerkt */
  const zellen = (tabelle) => new Map([...el.querySelectorAll(`.${tabelle} tr[data-art]`)].map((tr) => [
    /** @type {HTMLElement} */ (tr).dataset.art, { tr: /** @type {HTMLElement} */ (tr), zahl: /** @type {HTMLElement} */ (tr.querySelector('.zahl')) }]));
  const monatlich = zellen('monatlich'), vormonat = zellen('vormonat');

  /** Aufschlüsselung neu schreiben (nur bei `neu`). @param {import('../sim/zustand.js').Zustand} z */
  function schreibeAufschluesselung(z) {
    const bilanz = bilanzReich(z, karte, z.spieler);
    setzeText(saldo, `(${saldoText(bilanz.saldo)})`);
    setzeText(summe, saldoText(bilanz.saldo));
    for (const p of bilanz.posten) {
      const m = monatlich.get(p.schluessel);
      if (m) setzeText(m.zahl, saldoText(p.betrag));
    }
    let gebucht = false;
    for (const p of kassenbuch(z, z.spieler, 'vormonat')) {
      const v = vormonat.get(p.schluessel);
      if (!v) continue;
      setzeVerborgen(v.tr, p.betrag === 0);
      setzeText(v.zahl, saldoText(p.betrag));
      gebucht = gebucht || p.betrag !== 0;
    }
    setzeVerborgen(leer, gebucht);
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {boolean} neu Abfragen neu holen? (hud.js setzt es auch, wenn sich die Kasse geändert hat)
     */
    aktualisiere(z, neu) {
      if (!neu) return;
      setzeText(kasse, goldText(z.reiche[z.spieler].gold));
      schreibeAufschluesselung(z);
    },
  };
}
