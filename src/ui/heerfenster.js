/**
 * heerfenster.js — das Fenster eines gewählten Heers (unten links, Pergament). Es ERSETZT das Regionsfenster.
 *
 * ZWECK:   Was man über ein Heer wissen muss, um es zu bewegen, in vier Zeilen:
 *            Kopf „Heer“, darunter das Reich (Farbfeld, „· dein Heer“)
 *            „800 Mann · Sold −16 /Monat“
 *            „In Paris stationiert“ bzw. „Nach Rouen · Ankunft 14. März 1200 (noch 3 Tage)“
 *            leise Bedienzeile „Rechtsklick auf eigenes Land: marschieren“
 *          Fremde Heere zeigen nur Reich und Stärke (Sold und Ziel anderer Reiche sind geheim, wie ihre Ausgaben).
 * LIEST:   src/sim/abfragen-heere.js (heerInfo), karte.regionen/reiche, zustand.spieler, src/sim/kalender.js,
 *          data/heere.js (Sold-Satz im Tooltip), src/kern/format.js, src/ui/tasten.js
 * LIEFERT: erstelleHeerfenster(wurzel, karte, aktionen) → { aktualisiere(zustand, heer, stand) }
 *          heer = gewähltes Heer oder −1 · stand = Zähler aus hud.js
 * REGEL:   Es gibt nie zwei Fenster: hud.js gibt dem Regionsfenster −1, solange hier ein Heer steht.
 *          Aufbauen + Aktualisieren: Texte nur bei anderem Heer oder neuem Stand. Ist das Heer weg (in einer
 *          Garnison aufgegangen, desertiert), verbirgt sich das Fenster selbst — main.js hebt die Wahl dann auf.
 * DEBUG:   `heerInfo(spiel.zustand, spiel.karte, spiel.heerauswahl.gewaehlt)`
 */
import { heerInfo } from '../sim/abfragen-heere.js';
import { datumText } from '../sim/kalender.js';
import { SCHAR_MANN, SOLD_JE_SCHAR } from '../../data/heere.js';
import { zahlText, saldoText, tageText } from '../kern/format.js';
import { baue, setzeText, setzeVerborgen, setzeStil } from './dom.js';
import { TASTEN } from './tasten.js';

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ schliessen: () => void }} aktionen
 */
export function erstelleHeerfenster(wurzel, karte, aktionen) {
  const el = baue(`
    <aside id="heerfenster" hidden>
      <button class="zu" title="Schließen (${TASTEN.ESC.anzeige})">×</button>
      <h2>Heer</h2>
      <div class="herrscher"><span class="herr"><i class="farbfeld"></i><span class="reich"></span></span> <span class="eigen">· dein Heer</span></div>
      <div class="staerke"><b class="mann"></b> Mann<span class="soldzeile"> · Sold <b class="sold"></b> <span class="leise">/Monat</span></span></div>
      <div class="ort"><span class="wo"></span> <span class="rest leise"></span></div>
      <p class="bedienung">${TASTEN.MARSCHIEREN.anzeige} auf eigenes Land: marschieren</p>
    </aside>`);
  wurzel.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const reich = $('.reich'), farbfeld = $('.farbfeld'), eigen = $('.eigen'), mann = $('.mann');
  const soldzeile = $('.soldzeile'), sold = $('.sold'), ort = $('.ort'), wo = $('.wo'), rest = $('.rest');
  const bedienung = $('.bedienung');
  $('.zu').onclick = aktionen.schliessen;
  soldzeile.title = `${zahlText(SOLD_JE_SCHAR)} Gold je ${zahlText(SCHAR_MANN)} Mann und Monat, gebucht am Ersten`;
  bedienung.title = `${TASTEN.MARSCHIEREN.wirkung}: ${TASTEN.MARSCHIEREN.anzeige} auf eine eigene Region (ohne Ziehen)`;

  let gezeigt = -2;      // Heer-ID, deren Texte gerade dastehen (−2 = noch nie geschrieben)
  let letzterStand = -1;

  /** Ort-Zeile: stationiert oder unterwegs. @param {NonNullable<ReturnType<typeof heerInfo>>} info */
  function schreibeOrt(info) {
    if (info.region >= 0) {
      setzeText(wo, `In ${karte.regionen[info.region].ort} stationiert`);
      setzeText(rest, '');
      return;
    }
    const ankunft = info.ankunftTag === null ? '' : ` · Ankunft ${datumText(info.ankunftTag)}`;
    setzeText(wo, `Nach ${karte.regionen[info.ziel].ort}${ankunft}`);
    setzeText(rest, `(noch ${tageText(info.tage)})`);
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {number} heer gewähltes Heer oder −1
     * @param {number} stand Zähler aus hud.js
     */
    aktualisiere(z, heer, stand) {
      if (heer === gezeigt && stand === letzterStand) return;
      gezeigt = heer; letzterStand = stand;
      const info = heer >= 0 ? heerInfo(z, karte, heer) : null;
      setzeVerborgen(el, !info);
      if (!info) return;
      const istEigen = info.reich === z.spieler;
      setzeText(reich, karte.reiche[info.reich].name);
      setzeStil(farbfeld, 'background-color', karte.reiche[info.reich].farbe);
      setzeVerborgen(eigen, !istEigen);
      setzeText(mann, zahlText(info.staerke));
      setzeVerborgen(soldzeile, !istEigen);
      setzeVerborgen(ort, !istEigen);
      setzeVerborgen(bedienung, !istEigen);
      if (!istEigen) return;
      setzeText(sold, saldoText(-info.sold));
      schreibeOrt(info);
    },
  };
}
