/**
 * heerfenster.js — das Fenster eines gewählten Heers (unten links, Pergament). Es ERSETZT das Regionsfenster.
 *
 * ZWECK:   Was man über ein Heer wissen muss, um es zu bewegen, in vier bis fünf Zeilen:
 *            Kopf „Heer“, darunter das Reich (Farbfeld, „· dein Heer“)
 *            „800 Mann · Sold −16 /Monat“
 *            Ort je nach Lage (heerInfo.lage):
 *              stationiert „In Paris stationiert“
 *              lager       „Feldlager · Champagne“
 *              marsch      „Nach Rouen“ bzw. „Zum Feldlager · Champagne“, darunter leise „noch 9 Tage · 2 Wegpunkte“
 *            leise Bedienzeile „Rechtsklick: marschieren · Strg: Wegpunkt“
 *          Fremde Heere zeigen nur Reich und Stärke (Sold und Ziel anderer Reiche sind geheim, wie ihre Ausgaben).
 * LIEST:   src/sim/abfragen-heere.js (heerInfo), karte.regionen/reiche/region, zustand.spieler, src/sim/kalender.js,
 *          data/heere.js (Sold-Satz im Tooltip), src/kern/format.js, src/ui/tasten.js
 * LIEFERT: erstelleHeerfenster(wurzel, karte, aktionen) → { aktualisiere(zustand, heer, stand) }
 *          heer = gewähltes Heer oder −1 · stand = Zähler aus hud.js
 * REGEL:   Es gibt nie zwei Fenster: hud.js gibt dem Regionsfenster −1, solange hier ein Heer steht.
 *          Aufbauen + Aktualisieren: Texte nur bei anderem Heer oder neuem Stand. Ist das Heer weg (in einer
 *          Garnison aufgegangen, desertiert), verbirgt sich das Fenster selbst — main.js hebt die Wahl dann auf.
 *          Der Ort richtet sich NUR nach `lage` — `region −1` heißt seit M2b nicht mehr „unterwegs“ (auch Lager).
 *          Feld und Lager tragen den Regionsnamen (wie die Schilder auf der Karte), eine Burg ihren Ort.
 * WARUM Ankunftsdatum im Tooltip: „Ankunft 30. September 1200 (noch 310 Tage)“ bräche mit den Wegpunkten in eine
 *          dritte Zeile (Fenster > 200 px); die Tage reichen zum Entscheiden, das Datum steht oben in der Leiste.
 * DEBUG:   `heerInfo(spiel.zustand, spiel.karte, spiel.heerauswahl.gewaehlt)`
 */
import { heerInfo } from '../sim/abfragen-heere.js';
import { datumText } from '../sim/kalender.js';
import { SCHAR_MANN, SOLD_JE_SCHAR } from '../../data/heere.js';
import { zahlText, saldoText, tageText } from '../kern/format.js';
import { baue, setzeText, setzeTitel, setzeVerborgen, setzeStil } from './dom.js';
import { TASTEN, STRG } from './tasten.js';

/** Tooltip der Ort-Zeile eines Feldlagers (warum dort keine Truppen dazukommen). */
const LAGER_TITEL = 'Auf freiem Feld, keine Garnison: Ausbildung kommt nicht hierher, Sold wie in der Holding';

/** @param {number} n @returns {string} „1 Wegpunkt“, „3 Wegpunkte“ */
function wegpunkteText(n) {
  return n === 1 ? '1 Wegpunkt' : `${zahlText(n)} Wegpunkte`;
}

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
      <div class="ort"><div class="wo"></div><div class="rest leise"></div></div>
      <p class="bedienung">${TASTEN.MARSCHIEREN.anzeige}: marschieren · ${STRG}: Wegpunkt</p>
    </aside>`);
  wurzel.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const reich = $('.reich'), farbfeld = $('.farbfeld'), eigen = $('.eigen'), mann = $('.mann');
  const soldzeile = $('.soldzeile'), sold = $('.sold'), ort = $('.ort'), wo = $('.wo'), rest = $('.rest');
  const bedienung = $('.bedienung');
  $('.zu').onclick = aktionen.schliessen;
  soldzeile.title = `${zahlText(SOLD_JE_SCHAR)} Gold je ${zahlText(SCHAR_MANN)} Mann und Monat, gebucht am Ersten`;
  bedienung.title = `${TASTEN.MARSCHIEREN.anzeige} (ohne Ziehen) auf eine eigene Burg: dort stationieren · aufs freie `
    + `Feld: dort lagern · ${TASTEN.WEGPUNKT.anzeige}: ${TASTEN.WEGPUNKT.wirkung} (das Heer zieht ohne Halt hindurch)`;

  let gezeigt = -2;      // Heer-ID, deren Texte gerade dastehen (−2 = noch nie geschrieben)
  let letzterStand = -1;

  /** Name eines Felds (Lager oder Ziel): die Region der Zelle, wie auf den Schildern der Karte. @param {number} zelle */
  function feldName(zelle) {
    return karte.regionen[karte.region[zelle]].name;
  }

  /** Ort-Zeile(n) nach der Lage des Heers. @param {NonNullable<ReturnType<typeof heerInfo>>} info */
  function schreibeOrt(info) {
    const marsch = info.lage === 'marsch';
    setzeVerborgen(rest, !marsch);
    if (info.lage === 'stationiert') {
      setzeText(wo, `In ${karte.regionen[info.region].ort} stationiert`);
      setzeTitel(ort, '');
    } else if (info.lage === 'lager') {
      setzeText(wo, `Feldlager · ${feldName(info.lager)}`);
      setzeTitel(ort, LAGER_TITEL);
    } else {
      setzeText(wo, info.zielHolding >= 0 ? `Nach ${karte.regionen[info.zielHolding].ort}` : `Zum Feldlager · ${feldName(info.zielZelle)}`);
      const halte = info.wegpunkte.length;
      setzeText(rest, `noch ${tageText(info.tage)}${halte > 0 ? ` · ${wegpunkteText(halte)}` : ''}`);
      const ankunft = info.ankunftTag === null ? '' : `Ankunft am ${datumText(info.ankunftTag)}`;
      setzeTitel(ort, halte > 0 ? `${ankunft} · Wegpunkte sind Durchgangspunkte, dort hält das Heer nicht` : ankunft);
    }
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
