/**
 * heerfenster.js — das Fenster der gewählten Heere (unten links, Pergament). Es ERSETZT das Regionsfenster.
 *
 * ZWECK:   Was man über ein Heer wissen muss, um es zu bewegen, in vier bis sechs Zeilen:
 *            Kopf „Heer“, darunter das Reich (Farbfeld, „· dein Heer“)
 *            „800 Mann · Sold −16 /Monat“
 *            Ort je nach Lage (heerInfo.lage):
 *              stationiert „In Paris stationiert“
 *              lager       „Feldlager · Champagne“
 *              marsch      „Nach Rouen“ bzw. „Zum Feldlager · Champagne“, darunter leise „noch 9 Tage · 2 Wegpunkte“
 *            Krieg (Runde 6, nach heerInfo.belagert / zielBelagerung / rueckzug — `lage` bleibt bei 3 Werten):
 *              belagert    „Belagert Rouen“, darunter leise „noch 12 Tage · Garnison 300 Mann“ (Sturm im Tooltip)
 *                          und ab dem ersten Verlust „Verluste: 300 Mann · Garnison 100“ (Runde 7, belagerungInfo)
 *              dorthin     „Zur Belagerung · Rouen“
 *              Rückzug     „Auf dem Rückzug“, darunter leise „nach Paris · noch 3 Tage“ (Schutz bis … im Tooltip)
 *                          — ob ein Heer flieht, sagt nur die Sim (heerInfo.rueckzug, Regel in sim/schlacht.js)
 *            „Abteilen  [−] 300 Mann [+]  [Hälfte]“ (abteilen.js) nur bei einem eigenen, stehenden Heer ab 200 Mann
 *            leise Bedienzeile „Rechtsklick: marschieren · Strg: Wegpunkt“, beim Abteilen
 *                              „Rechtsklick schickt 300 Mann los“
 *          Mehrere Heere (Rahmenauswahl, Runde 5): Kopf „3 Heere · 2.100 Mann“, darunter je Heer eine Zeile
 *          (heerliste.js, Klick = nur dieses Heer), Bedienzeile „Rechtsklick: alle los · Strg: Wegpunkt“.
 *          Fremde Heere zeigen nur Reich und Stärke (Sold und Ziel anderer Reiche sind geheim, wie ihre Ausgaben).
 * LIEST:   src/sim/abfragen-heere.js (heerInfo), src/sim/abfragen-krieg.js (belagerungInfo), karte.regionen/reiche/region, zustand.spieler, src/sim/kalender.js,
 *          data/heere.js (Sold-Satz im Tooltip), src/kern/format.js, src/ui/tasten.js
 * LIEFERT: erstelleHeerfenster(wurzel, karte, aktionen) → { aktualisiere(zustand, heere, teilung, stand) }
 *          heere = gewählte Heere (erstes = Hauptheer, leer = Fenster zu) · teilung = anzeige.teilung (Mann, 0 = aus)
 *          · stand = Zähler aus hud.js
 * REGEL:   Es gibt nie zwei Fenster: hud.js gibt dem Regionsfenster −1, solange hier ein Heer steht.
 *          Aufbauen + Aktualisieren: Texte nur bei anderer Heer-Liste, anderer Teilung oder neuem Stand. Die Liste
 *          wird mit einer eigenen Kopie verglichen (main.js darf dasselbe Feld jedes Bild wiederverwenden).
 *          Ist das Heer weg (in einer Garnison aufgegangen, desertiert), verbirgt sich das Fenster selbst — main.js
 *          hebt die Wahl dann auf.
 *          Der Ort richtet sich NUR nach `lage` — `region −1` heißt seit M2b nicht mehr „unterwegs“ (auch Lager).
 *          Feld und Lager tragen den Regionsnamen (wie die Schilder auf der Karte), eine Burg ihren Ort.
 * WARUM Ankunftsdatum im Tooltip: „Ankunft 30. September 1200 (noch 310 Tage)“ bräche mit den Wegpunkten in eine
 *          dritte Zeile (Fenster > 200 px); die Tage reichen zum Entscheiden, das Datum steht oben in der Leiste.
 * DEBUG:   `heerInfo(spiel.zustand, spiel.karte, spiel.heerauswahl.gewaehlt)`
 */
import { heerInfo } from '../sim/abfragen-heere.js';
import { belagerungInfo } from '../sim/abfragen-krieg.js';
import { datumText } from '../sim/kalender.js';
import { verlusteText, VERLUSTE_TITEL } from './krieg.js';
import { SCHAR_MANN, SOLD_JE_SCHAR } from '../../data/heere.js';
import { zahlText, saldoText, tageText } from '../kern/format.js';
import { baue, setzeText, setzeTitel, setzeVerborgen, setzeStil } from './dom.js';
import { TASTEN, STRG } from './tasten.js';
import { erstelleAbteilen } from './abteilen.js';
import { erstelleHeerliste } from './heerliste.js';

/** Tooltip der Ort-Zeile eines Feldlagers (warum dort keine Truppen dazukommen). */
const LAGER_TITEL = 'Auf freiem Feld, keine Garnison: Ausbildung kommt nicht hierher, Sold wie in der Holding';


/** @param {number} n @returns {string} „1 Wegpunkt“, „3 Wegpunkte“ */
function wegpunkteText(n) {
  return n === 1 ? '1 Wegpunkt' : `${zahlText(n)} Wegpunkte`;
}

/**
 * @param {HTMLElement} wurzel
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {{ schliessen: () => void, waehleHeer: (id: number) => void, teilung: (anzahl: number) => void }} aktionen
 */
export function erstelleHeerfenster(wurzel, karte, aktionen) {
  const el = baue(`
    <aside id="heerfenster" hidden>
      <button class="zu" title="Schließen (${TASTEN.ESC.anzeige})">×</button>
      <h2>Heer</h2>
      <div class="einzeln">
        <div class="herrscher"><span class="herr"><i class="farbfeld"></i><span class="reich"></span></span> <span class="eigen">· dein Heer</span></div>
        <div class="staerke"><b class="mann"></b> Mann<span class="soldzeile"> · Sold <b class="sold"></b> <span class="leise">/Monat</span></span></div>
        <div class="ort"><div class="wo"></div><div class="rest leise"></div><div class="verluste leise" hidden></div></div>
      </div>
    </aside>`);
  wurzel.append(el);
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const kopf = $('h2'), einzeln = $('.einzeln');
  const reich = $('.reich'), farbfeld = $('.farbfeld'), eigen = $('.eigen'), mann = $('.mann');
  const soldzeile = $('.soldzeile'), sold = $('.sold'), ort = $('.ort'), wo = $('.wo'), rest = $('.rest');
  const verluste = $('.verluste');
  verluste.title = VERLUSTE_TITEL;
  // Reihenfolge im Fenster: Kopf · ein Heer · Abteilen · Liste (mehrere) · Bedienzeile
  const abteilen = erstelleAbteilen(el, aktionen);
  const liste = erstelleHeerliste(el, karte, aktionen);
  const bedienung = baue(`<p class="bedienung"></p>`);
  el.append(bedienung);
  $('.zu').onclick = aktionen.schliessen;
  soldzeile.title = `${zahlText(SOLD_JE_SCHAR)} Gold je ${zahlText(SCHAR_MANN)} Mann und Monat, gebucht am Ersten`;
  bedienung.title = `${TASTEN.MARSCHIEREN.anzeige} (ohne Ziehen) auf eine eigene Burg: dort stationieren · aufs freie `
    + `Feld: dort lagern · ${TASTEN.WEGPUNKT.anzeige}: ${TASTEN.WEGPUNKT.wirkung} (das Heer zieht ohne Halt hindurch)`;

  /** @type {number[]} Heer-IDs, deren Texte gerade dastehen (eigene Kopie, siehe REGEL) */
  const gezeigt = [];
  let geschrieben = false;   // schon einmal geschrieben?
  let letzterStand = -1, letzteTeilung = -1;

  /** @param {readonly number[]} heere @returns {boolean} andere Liste als die gezeigte? (merkt sie sich dann) */
  function neueListe(heere) {
    if (geschrieben && heere.length === gezeigt.length && heere.every((id, i) => id === gezeigt[i])) return false;
    gezeigt.length = 0;
    for (const id of heere) gezeigt.push(id);
    geschrieben = true;
    return true;
  }

  /** Bedienzeile: mehrere Heere, Abteilen (teilung > 0) oder ein Heer. */
  function schreibeBedienung(mehrere, teilung) {
    const rk = TASTEN.MARSCHIEREN.anzeige;
    if (mehrere) setzeText(bedienung, `${rk}: alle los · ${STRG}: Wegpunkt`);
    else if (teilung > 0) setzeText(bedienung, `${rk} schickt ${zahlText(teilung)} Mann los`);
    else setzeText(bedienung, `${rk}: marschieren · ${STRG}: Wegpunkt`);
  }

  /** Name eines Felds (Lager oder Ziel): die Region der Zelle, wie auf den Schildern der Karte. @param {number} zelle */
  function feldName(zelle) {
    return karte.regionen[karte.region[zelle]].name;
  }

  /**
   * Ort-Zeile(n) nach der Lage des Heers; Krieg (Runde 6) nach `belagert`, `zielBelagerung`, `rueckzug`; Verluste (Runde 7) nach belagerungInfo.
   * @param {import('../sim/zustand.js').Zustand} z @param {NonNullable<ReturnType<typeof heerInfo>>} info
   */
  function schreibeOrt(z, info) {
    const marsch = info.lage === 'marsch';
    const b = info.belagert >= 0 ? belagerungInfo(z, karte, info.belagert) : null;
    setzeVerborgen(rest, !marsch && !b);
    // Eigene Zeile: „noch 12 Tage · Garnison 300 Mann“ füllt die Zeile darüber schon.
    const verlust = b ? verlusteText(b, true) : '';
    setzeText(verluste, verlust);
    setzeVerborgen(verluste, verlust === '');
    if (b) {
      setzeText(wo, `Belagert ${karte.regionen[info.belagert].ort}`);
      setzeText(rest, `noch ${tageText(b.tage)} · ${b.garnison > 0 ? `Garnison ${zahlText(b.garnison)} Mann` : 'ohne Garnison'}`);
      setzeTitel(ort, `Sturm am ${datumText(b.fertigTag)} · zieht das Heer ab, endet die Belagerung`);
    } else if (info.lage === 'stationiert') {
      setzeText(wo, `In ${karte.regionen[info.region].ort} stationiert`);
      setzeTitel(ort, '');
    } else if (info.lage === 'lager') {
      setzeText(wo, `Feldlager · ${feldName(info.lager)}`);
      setzeTitel(ort, LAGER_TITEL);
    } else {
      const rueckzug = info.rueckzug;
      setzeText(wo, rueckzug ? 'Auf dem Rückzug'
        : info.zielBelagerung >= 0 ? `Zur Belagerung · ${karte.regionen[info.zielBelagerung].ort}`
          : info.zielHolding >= 0 ? `Nach ${karte.regionen[info.zielHolding].ort}` : `Zum Feldlager · ${feldName(info.zielZelle)}`);
      const halte = info.wegpunkte.length;
      // „nach …“ nur ohne Wegpunkte: mit ihnen wären es bis 318 px in 266 (Messung Runde 6) — dann steht es im Tooltip.
      const nach = rueckzug && info.zielHolding >= 0 && halte === 0 ? `nach ${karte.regionen[info.zielHolding].ort} · ` : '';
      setzeText(rest, `${nach}noch ${tageText(info.tage)}${halte > 0 ? ` · ${wegpunkteText(halte)}` : ''}`);
      const ankunft = info.ankunftTag === null ? '' : `Ankunft am ${datumText(info.ankunftTag)}`;
      const schutz = rueckzug ? ` · kämpft bis ${datumText(info.schutzBis)} nicht` : '';
      setzeTitel(ort, `${ankunft}${schutz}${halte > 0 ? ' · Wegpunkte sind Durchgangspunkte, dort hält das Heer nicht' : ''}`);
    }
  }

  /** Ein Heer (eigen oder fremd). @param {import('../sim/zustand.js').Zustand} z @param {number} id @param {number} teilung */
  function schreibeEines(z, id, teilung) {
    liste.aktualisiere(z, null);
    const info = id >= 0 ? heerInfo(z, karte, id) : null;
    setzeVerborgen(el, !info);
    if (!info) { abteilen.aktualisiere(null, 0); return; }
    setzeText(kopf, 'Heer');
    setzeVerborgen(einzeln, false);
    const istEigen = info.reich === z.spieler;
    setzeText(reich, karte.reiche[info.reich].name);
    setzeStil(farbfeld, 'background-color', karte.reiche[info.reich].farbe);
    setzeVerborgen(eigen, !istEigen);
    setzeText(mann, zahlText(info.staerke));
    setzeVerborgen(soldzeile, !istEigen);
    setzeVerborgen(ort, !istEigen);
    setzeVerborgen(bedienung, !istEigen);
    abteilen.aktualisiere(istEigen ? info : null, teilung);
    if (!istEigen) return;
    setzeText(sold, saldoText(-info.sold));
    schreibeOrt(z, info);
    schreibeBedienung(false, info.lage === 'marsch' ? 0 : teilung);
  }

  /** Mehrere Heere: Kopf mit Summe, je Heer eine Zeile. @param {import('../sim/zustand.js').Zustand} z */
  function schreibeMehrere(z, heere) {
    setzeVerborgen(einzeln, true);
    abteilen.aktualisiere(null, 0);
    const { anzahl, mann: summe } = liste.aktualisiere(z, heere);
    setzeVerborgen(el, anzahl === 0);
    if (anzahl === 0) return;
    // WARUM auch „1 Heer“ hier: Sind von dreien zwei aufgegangen, bleibt die Liste, bis main.js die Wahl bereinigt.
    setzeText(kopf, `${zahlText(anzahl)} ${anzahl === 1 ? 'Heer' : 'Heere'} · ${zahlText(summe)} Mann`);
    setzeVerborgen(bedienung, false);
    schreibeBedienung(true, 0);
  }

  return {
    /**
     * @param {import('../sim/zustand.js').Zustand} z
     * @param {readonly number[]} heere gewählte Heere (erstes = Hauptheer), leer = Fenster zu
     * @param {number} teilung anzeige.teilung (Mann, 0 = ganzes Heer)
     * @param {number} stand Zähler aus hud.js
     */
    aktualisiere(z, heere, teilung, stand) {
      const listeNeu = neueListe(heere);
      if (!listeNeu && stand === letzterStand && teilung === letzteTeilung) return;
      letzterStand = stand; letzteTeilung = teilung;
      if (heere.length > 1) schreibeMehrere(z, heere);
      else schreibeEines(z, heere.length === 1 ? heere[0] : -1, teilung);
    },
  };
}
