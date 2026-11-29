/**
 * heerliste.js — Zeilen des Heer-Fensters, wenn MEHRERE Heere gewählt sind (Rahmenauswahl, Runde 5).
 *
 * ZWECK:   Je gewähltes Heer eine Zeile „800 Mann   Paris“ — Stärke und Ort kurz, Klick = nur dieses Heer wählen.
 *            stationiert „Paris“ (Ort der Burg) · lager „Lager · Champagne“ · marsch „nach Rouen · 9 Tage“
 *          Die erste Zeile ist das Hauptheer (anzeige.heere[0]): nach ihm richtet sich der Hinweis am Zeiger.
 *          Den Kopf „3 Heere · 2.100 Mann“ schreibt heerfenster.js mit der Summe, die `aktualisiere` liefert.
 * LIEST:   src/sim/abfragen-heere.js (heerInfo), karte.regionen/region, src/kern/format.js
 * LIEFERT: erstelleHeerliste(eltern, karte, aktionen) → { aktualisiere(zustand, ids | null) → { anzahl, mann } }
 *          ids = gewählte Heere (≥ 2) oder null (Liste aus)
 * REGEL:   Aufbauen + Aktualisieren: Zeilen sind ein Vorrat, der nur WÄCHST, wenn erstmals mehr Heere gewählt sind,
 *          und sonst nur Text und `hidden` ändert. Ein Klick liest die ID erst beim Klicken aus `zeilenIds`.
 *          heerfenster.js ruft `aktualisiere` nur bei neuer Liste oder neuem `stand` (heerInfo legt Listen an).
 *          Verschwundene Heere (aufgegangen, desertiert) fallen still heraus; main.js räumt die Auswahl auf.
 * WARUM Ort in einer Zeile mit Ellipse: 5 Heere sollen in ≤ 260 px Fensterhöhe passen (Vertrag Runde 5); der volle
 *          Ort steht im Tooltip der Zeile.
 * DEBUG:   document.querySelectorAll('#heerfenster .liste button')
 */
import { heerInfo } from '../sim/abfragen-heere.js';
import { zahlText, tageText } from '../kern/format.js';
import { baue, setzeText, setzeTitel, setzeKlasse, setzeVerborgen } from './dom.js';

/**
 * @param {HTMLElement} eltern das Heer-Fenster
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ waehleHeer: (id: number) => void }} aktionen
 */
export function erstelleHeerliste(eltern, karte, aktionen) {
  const el = baue(`<div class="liste" hidden></div>`);
  eltern.append(el);
  /** @type {{ knopf: HTMLElement, mann: HTMLElement, ort: HTMLElement }[]} */
  const zeilen = [];
  /** @type {number[]} Heer hinter jeder Zeile (−1 = verborgen) */
  const zeilenIds = [];

  /** Neue Zeile ans Ende des Vorrats (nur wenn erstmals so viele Heere gewählt sind). */
  function neueZeile() {
    const knopf = baue(`<button class="zeile"><b class="mann"></b><span class="ort"></span></button>`);
    const i = zeilen.length;
    knopf.onclick = () => { if (zeilenIds[i] >= 0) aktionen.waehleHeer(zeilenIds[i]); };
    el.append(knopf);
    zeilen.push({ knopf, mann: /** @type {HTMLElement} */ (knopf.querySelector('.mann')),
      ort: /** @type {HTMLElement} */ (knopf.querySelector('.ort')) });
    zeilenIds.push(-1);
  }

  /** Ort kurz (Zeile) und lang (Tooltip). @param {NonNullable<ReturnType<typeof heerInfo>>} info */
  function ortTexte(info) {
    if (info.lage === 'stationiert') {
      const ort = karte.regionen[info.region].ort;
      return { kurz: ort, lang: `In ${ort} stationiert` };
    }
    if (info.lage === 'lager') {
      const feld = karte.regionen[karte.region[info.lager]].name;
      return { kurz: `Lager · ${feld}`, lang: `Feldlager · ${feld}` };
    }
    const ziel = info.zielHolding >= 0 ? karte.regionen[info.zielHolding].ort : karte.regionen[karte.region[info.zielZelle]].name;
    return { kurz: `nach ${ziel} · ${tageText(info.tage)}`, lang: `${info.zielHolding >= 0 ? 'Nach' : 'Zum Feldlager ·'} ${ziel} · noch ${tageText(info.tage)}` };
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {readonly number[] | null} ids
     * @returns {{ anzahl: number, mann: number }} gezeigte Heere und ihre Summe
     */
    aktualisiere(z, ids) {
      setzeVerborgen(el, !ids);
      let anzahl = 0, mann = 0;
      for (const id of ids ?? []) {
        const info = heerInfo(z, karte, id);
        if (!info) continue;
        if (anzahl === zeilen.length) neueZeile();
        const zeile = zeilen[anzahl];
        zeilenIds[anzahl] = id;
        const ort = ortTexte(info);
        setzeText(zeile.mann, `${zahlText(info.staerke)} Mann`);
        setzeText(zeile.ort, ort.kurz);
        setzeTitel(zeile.knopf, `${anzahl === 0 ? 'Hauptheer · ' : ''}${ort.lang} · Klick: nur dieses Heer wählen`);
        setzeKlasse(zeile.knopf, 'haupt', anzahl === 0);
        setzeVerborgen(zeile.knopf, false);
        anzahl++; mann += info.staerke;
      }
      for (let i = anzahl; i < zeilen.length; i++) { zeilenIds[i] = -1; setzeVerborgen(zeilen[i].knopf, true); }
      return { anzahl, mann };
    },
  };
}
