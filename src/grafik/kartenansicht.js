/**
 * kartenansicht.js — setzt die Europakarte zusammen: Relief (mit Färbung und Grenzen), Meer, Holdings, Namen,
 *                    Heer-Figuren und Marschroute.
 *
 * ZWECK:   Einziger Einstieg der Grafik für main.js. Die Teile stehen in eigenen Dateien; hier werden sie
 *          gebaut, in die Szene gehängt und hinter der Schnittstelle aus PROJEKT.md §9 „Grafik“ verbunden.
 * LIEFERT: erstelleKartenansicht(scene, karte) → { setzeModus, modus, setzeWerte, aktualisiere, markiere, waehle,
 *          setzeHeere, waehleHeer, heerUnter, zeigeRoute, hoeheBei, punktUnter, zelleUnter, vorBild }
 *          (+ Debug: teile, info(), heerLage(id), entsorge())
 * LIEST:   karte (unveränderlich), besitz[] und Heer-Liste aus dem Spielstand bzw. den Abfragen (nur lesen)
 * REGEL:   Schreibt nie in Karte oder Spielstand. Hover/Auswahl ändern nur Uniforms, ein Besitzwechsel nur
 *          die Farbtabelle (256 Texel), Bannerfarben und Reichsschilder — nie das Relief.
 *          Draw-Calls: Meer, Relief, Burgen, Banner = 4 (Grenzen zeichnet der Relief-Shader mit); mit Heeren
 *          + Figuren, Heer-Banner, Auswahl-Ring, Route = höchstens 8.
 * DEBUG:   spiel.ansicht.info() → sichtbare Schilder, Höhe, Heere; spiel.ansicht.entsorge() gibt alles frei.
 */
import { erstelleHoehenfeld, hoeheBei, strahlTreffer, zelleAmPunkt } from './hoehe.js';
import { erstelleFaerbung } from './faerbung.js';
import { erstelleRelief } from './relief.js';
import { erstelleMeer } from './meer.js';
import { erstelleHoldings } from './holdings.js';
import { erstelleSchilder } from './schilder.js';
import { erstelleHeere } from './heere.js';
import { erstelleRoute } from './route.js';

/**
 * @param {import('three').Scene} scene
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 */
export function erstelleKartenansicht(scene, karte) {
  const feld = erstelleHoehenfeld(karte);
  const faerbung = erstelleFaerbung(karte, feld);
  const relief = erstelleRelief(feld, faerbung.material);
  const meer = erstelleMeer(karte);
  const holdings = erstelleHoldings(karte, feld);
  const schilder = erstelleSchilder(karte, feld, holdings.orte);
  const heere = erstelleHeere(karte, feld, holdings.orte);
  const route = erstelleRoute(feld);
  scene.add(meer.mesh, relief, holdings.gruppe, schilder.gruppe, heere.gruppe, route.linie);

  /** @type {number[]} zuletzt gezeichneter Besitz (Reichs-ID je Region) */
  let besitz = [];
  function besitzSetzen(neu) {
    besitz = neu.slice();
    faerbung.setzeBesitz(besitz);
    holdings.setzeBesitz(besitz);
    schilder.setzeBesitz(besitz);
  }
  besitzSetzen(karte.regionen.map((r) => r.reich));

  /** Treffer-Vorlage für zelleUnter (kein neues Objekt je Aufruf) */
  const treffer = { x: 0, y: 0, z: 0 };

  return {
    // orte = Burg-Standort je Region (bis holdingPunkt der Sim da ist; Testheere bauen damit ihre Wege)
    teile: { relief, meer: meer.mesh, holdings: holdings.gruppe, schilder: schilder.gruppe, heere: heere.gruppe, route: route.linie, orte: holdings.orte },
    /** @param {'politisch'|'gelaende'|'einnahmen'|'ausgaben'} name */
    setzeModus: (name) => faerbung.setzeModus(name),
    modus: () => faerbung.modus(),
    /**
     * Werte für einen Wertefilter (Gold/Monat je Region oder null) — monatlich und nach Befehlen setzen, nicht je Bild.
     * @param {'einnahmen'|'ausgaben'} modus @param {(number|null)[]} werte @param {number} spielerReich
     */
    setzeWerte: (modus, werte, spielerReich) => faerbung.setzeWerte(modus, werte, spielerReich),
    /** @param {number[]} neuerBesitz Reichs-ID je Region aus dem Spielstand — wird jedes Bild aufgerufen */
    aktualisiere(neuerBesitz) {
      let anders = neuerBesitz.length !== besitz.length;
      for (let i = 0; !anders && i < besitz.length; i++) anders = neuerBesitz[i] !== besitz[i];
      if (anders) besitzSetzen(neuerBesitz);
    },
    /** @param {number} id Region unter der Maus, −1 = keine */
    markiere: (id) => faerbung.markiere(id),
    /** @param {number} id gewählte Region, −1 = keine */
    waehle: (id) => faerbung.waehle(id),
    /**
     * Heere zeichnen — täglich und nach Befehlen, nie je Bild (Liste aus heereAnsicht der Sim).
     * @param {{ id: number, reich: number, staerke: number, region: number, ziel: number, weg: number[] }[]} liste
     */
    setzeHeere: (liste) => heere.setze(liste),
    /** @param {number} id gewähltes Heer (weißer Ring), −1 = keins */
    waehleHeer: (id) => heere.waehle(id),
    /** @param {import('three').Ray} strahl @returns {number} Heer-ID unter dem Strahl oder −1 */
    heerUnter: (strahl) => heere.unter(strahl),
    /**
     * Marschroute zeigen (Weltpunkte x, z, … in km) oder mit null ausblenden — nur bei Routenwechsel aufrufen.
     * @param {ArrayLike<number> | null} punkte @param {boolean} [vorschau] dünner/blasser für die Mauszeiger-Vorschau
     */
    zeigeRoute: (punkte, vorschau) => route.zeige(punkte, vorschau),
    /** Sichtbare Oberfläche (Land: Relief, sonst Meeresspiegel) in km — exakt wie das Bild. */
    hoeheBei: (x, z) => hoeheBei(feld, x, z),
    /**
     * Schnittpunkt eines Strahls mit Relief oder Meer (Meer zählt auf Meereshöhe, auch außerhalb der Karte).
     * @param {import('three').Ray} strahl @param {import('three').Vector3} ziel
     * @returns {import('three').Vector3|null} ziel, oder null, wenn der Strahl nicht nach unten zeigt
     */
    punktUnter: (strahl, ziel) => (strahlTreffer(feld, strahl.origin, strahl.direction, ziel) ? ziel : null),
    /**
     * Rasterzelle unter einem Strahl — die, die das Bild dort zeigt (geglättete Küste und Regionsgrenzen).
     * @param {import('three').Ray} strahl @returns {number} Zelle oder −1 außerhalb der Karte
     */
    zelleUnter(strahl) {
      if (!strahlTreffer(feld, strahl.origin, strahl.direction, treffer)) return -1;
      return zelleAmPunkt(feld, karte, treffer.x, treffer.z);
    },
    /**
     * Einmal je Bild vor dem Zeichnen: Linienbreite, Burg- und Figurgröße, Schilder, Gleiten der Heere.
     * @param {import('three').PerspectiveCamera} camera @param {number} abstand km
     * @param {number} [tagesAnteil] 0..1 seit dem letzten Spieltag (main.js: lauf.rest)
     */
    vorBild(camera, abstand, tagesAnteil = 0) {
      faerbung.setzeZoom(abstand);
      holdings.vorBild(abstand);
      schilder.vorBild(camera, abstand);
      heere.vorBild(camera, abstand, tagesAnteil);
      route.vorBild();
    },
    /** Debug: gezeichneter Fuß eines Heers ({x, y, z}) oder null */
    heerLage: (id) => heere.lage(id, { x: 0, y: 0, z: 0 }),
    /** Debug: Kennzahlen der Darstellung */
    info: () => ({
      schilder: schilder.sichtbar(), holdings: holdings.orte.length, reliefMax: +feld.max.toFixed(2),
      ...heere.info(), routenStuecke: route.stuecke(),
    }),
    /** Debug/Ersetzen: alles aus der Szene nehmen und GPU-Speicher freigeben. */
    entsorge() {
      scene.remove(meer.mesh, relief, holdings.gruppe, schilder.gruppe, heere.gruppe, route.linie);
      relief.geometry.dispose();
      faerbung.entsorge(); meer.entsorge(); holdings.entsorge(); schilder.entsorge(); heere.entsorge(); route.entsorge();
    },
  };
}
