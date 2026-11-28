/**
 * kartenansicht.js — setzt die Europakarte zusammen: Relief (mit Färbung und Grenzen), Meer, Holdings, Namen.
 *
 * ZWECK:   Einziger Einstieg der Grafik für main.js. Die Teile stehen in eigenen Dateien; hier werden sie
 *          gebaut, in die Szene gehängt und hinter der Schnittstelle aus PROJEKT.md §9 „Grafik“ verbunden.
 * LIEFERT: erstelleKartenansicht(scene, karte) → { setzeModus, modus, setzeWerte, aktualisiere, markiere, waehle,
 *          hoeheBei, punktUnter, zelleUnter, vorBild } (+ Debug: teile, info(), entsorge())
 * LIEST:   karte (unveränderlich), besitz[] aus dem Spielstand (nur lesen)
 * REGEL:   Schreibt nie in Karte oder Spielstand. Hover/Auswahl ändern nur Uniforms, ein Besitzwechsel nur
 *          die Farbtabelle (256 Texel), Bannerfarben und Reichsschilder — nie das Relief.
 *          Draw-Calls der Karte: Meer, Relief, Burgen, Banner = 4 (Grenzen zeichnet der Relief-Shader mit).
 * DEBUG:   spiel.ansicht.info() → sichtbare Schilder, Höhe; spiel.ansicht.entsorge() gibt alles frei.
 */
import { erstelleHoehenfeld, hoeheBei, strahlTreffer, zelleAmPunkt } from './hoehe.js';
import { erstelleFaerbung } from './faerbung.js';
import { erstelleRelief } from './relief.js';
import { erstelleMeer } from './meer.js';
import { erstelleHoldings } from './holdings.js';
import { erstelleSchilder } from './schilder.js';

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
  scene.add(meer.mesh, relief, holdings.gruppe, schilder.gruppe);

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
    teile: { relief, meer: meer.mesh, holdings: holdings.gruppe, schilder: schilder.gruppe },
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
    /** Einmal je Bild vor dem Zeichnen: Linienbreite, Burggröße und Schilder an den Zoom anpassen. */
    vorBild(camera, abstand) {
      faerbung.setzeZoom(abstand);
      holdings.vorBild(abstand);
      schilder.vorBild(camera, abstand);
    },
    /** Debug: Kennzahlen der Darstellung */
    info: () => ({ schilder: schilder.sichtbar(), holdings: holdings.orte.length, reliefMax: +feld.max.toFixed(2) }),
    /** Debug/Ersetzen: alles aus der Szene nehmen und GPU-Speicher freigeben. */
    entsorge() {
      scene.remove(meer.mesh, relief, holdings.gruppe, schilder.gruppe);
      relief.geometry.dispose();
      faerbung.entsorge(); meer.entsorge(); holdings.entsorge(); schilder.entsorge();
    },
  };
}
