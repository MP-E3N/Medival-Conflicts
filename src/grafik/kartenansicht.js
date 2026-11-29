/**
 * kartenansicht.js — setzt die Europakarte zusammen: Relief (mit Färbung und Grenzen), Meer, Holdings, Namen,
 *                    Heer-Figuren, Marschroute, Vorschau und Wegmarken.
 *
 * ZWECK:   Einziger Einstieg der Grafik für main.js. Die Teile stehen in eigenen Dateien; hier werden sie
 *          gebaut, in die Szene gehängt und hinter der Schnittstelle aus PROJEKT.md §9 „Grafik“ verbunden.
 * LIEFERT: erstelleKartenansicht(scene, karte, leinwand?) → { setzeModus, modus, setzeWerte, aktualisiere, markiere,
 *          waehle, setzeHeere, setzeBelagerungen, waehleHeere, waehleHeer, heerUnter, heereImRechteck, holdingUnter,
 *          zeigeRoute, zeigeVorschau, hoeheBei, punktUnter, zelleUnter, vorBild } (+ Debug: teile, info(), heerLage(id),
 *          entsorge())
 * LIEST:   karte (unveränderlich), besitz[], Heer-Liste, Begehbar-Maske und Belagerungen aus dem Spielstand bzw. den
 *          Abfragen (nur lesen)
 * REGEL:   Schreibt nie in Karte oder Spielstand. Hover/Auswahl ändern nur Uniforms, ein Besitzwechsel nur
 *          die Farbtabelle (256 Texel), Bannerfarben und Reichsschilder — nie das Relief.
 *          Draw-Calls: Meer, Relief, Burgen, Banner = 4 (Grenzen zeichnet der Relief-Shader mit); mit Heeren
 *          + Figuren, Heer-Banner, Ringe, Route, Vorschau, Wegmarken = höchstens 10 (Rot je Stück über Vertexfarben,
 *          Feind-, Belagerungs- und Burg-Auswahlringe über Instanzfarben im Ring-Mesh — kein eigener Draw-Call).
 *          Runde 7, Entscheidung 7: Belagerungszeichen als CSS2D in der Schilder-Ebene (0 Draw-Calls).
 *          Runde 6, Entscheidung 10: Welches Land eine Linie betreten darf, sagt die Maske der Sim (setzeHeere).
 *          Runde 5, Entscheidung 2: Route und Figur benutzen dieselbe geglättete Kurve je Heer (heerkurven.js);
 *          die Vorschau bekommt Zellen und wird hier geglättet (glaettung.js).
 * WARUM Bildmaße hier: km je Bildpunkt (Picking-Mindestradien), Linienauflösung und Rahmenauswahl brauchen dieselbe
 *          Bildgröße — EINE Messung je Bild statt dreimal `window.*` (Pflege Runde 4).
 * DEBUG:   spiel.ansicht.info() → sichtbare Schilder, Höhe, Heere, Übergänge, Kurven, Marker; spiel.ansicht.entsorge().
 */
import { erstelleHoehenfeld, hoeheBei, strahlTreffer, zelleAmPunkt } from './hoehe.js';
import { erstelleFaerbung } from './faerbung.js';
import { erstelleRelief } from './relief.js';
import { erstelleMeer } from './meer.js';
import { erstelleHoldings } from './holdings.js';
import { erstelleSchilder } from './schilder.js';
import { erstelleHeere } from './heere.js';
import { erstelleBelagerungszeichen } from './belagerungszeichen.js';
import { erstelleRoute } from './route.js';
import { erstelleWegmarken } from './wegmarken.js';
import { erstelleHeerkurven, kurveAb } from './heerkurven.js';
import { glaetteZellpfad } from './glaettung.js';

/**
 * @param {import('three').Scene} scene
 * @param {import('../sim/karte/erzeugen.js').Karte} karte
 * @param {HTMLElement | null} [leinwand] Zeichenfläche; ohne: das Fenster (#leinwand füllt es, style.css)
 */
export function erstelleKartenansicht(scene, karte, leinwand = null) {
  /** Bildgröße in CSS-Pixeln und km je Bildpunkt je km Abstand — je Bild in vorBild() gemessen. */
  const bild = { breite: 1, hoehe: 1, kmJePx: 0 };
  const feld = erstelleHoehenfeld(karte);
  const faerbung = erstelleFaerbung(karte, feld);
  const relief = erstelleRelief(feld, faerbung.material);
  const meer = erstelleMeer(karte);
  const holdings = erstelleHoldings(karte, feld);
  const schilder = erstelleSchilder(karte, feld, holdings.orte);
  const heere = erstelleHeere(karte, feld, holdings.orte, bild);
  const route = erstelleRoute(feld, 'marsch');
  const vorschau = erstelleRoute(feld, 'vorschau');
  const marken = erstelleWegmarken(feld);
  const zeichen = erstelleBelagerungszeichen(holdings.orte);
  const objekte = [
    meer.mesh, relief, holdings.gruppe, schilder.gruppe, heere.gruppe, route.linie, vorschau.linie, marken.mesh, zeichen.gruppe,
  ];
  scene.add(...objekte);

  /** @type {number[]} zuletzt gezeichneter Besitz (Reichs-ID je Region) */
  let besitz = [];
  function besitzSetzen(neu) {
    besitz = neu.slice();
    faerbung.setzeBesitz(besitz);
    holdings.setzeBesitz(besitz);
    schilder.setzeBesitz(besitz);
  }
  besitzSetzen(karte.regionen.map((r) => r.reich));
  const regionen = karte.regionen.length;
  /** @type {Uint8Array | null} Begehbar-Maske der Sim (reiche × regionen, Zeile = Reich), zuletzt mit setzeHeere gesetzt */
  let begehbar = null;
  /** Maske je Region für ein Reich (0 gesperrt, 1 eigen, 2 Feind). */
  function maskeVon(reich) {
    // WARUM ohne eigene Ersatzregel: Welches Land begehbar ist, sagt nur die Sim (Lead-Muss Runde 6). main.js setzt
    // die Maske mit dem ersten setzeHeere, also vor jeder Route oder Vorschau.
    if (!(reich >= 0) || !begehbar) return new Uint8Array(regionen); // kein Land erlaubt
    return begehbar.subarray(reich * regionen, (reich + 1) * regionen);
  }
  const kurven = erstelleHeerkurven(karte, maskeVon);
  /** Heer, dessen Route gezeigt wird (−1 = keine) */
  let routeHeer = -1;

  /** Route von routeHeer neu schreiben — nach zeigeRoute und nach jedem setzeHeere (die Linie beginnt bei s0). */
  function routeSchreiben() {
    const r = routeHeer >= 0 ? kurven.routenPunkte(routeHeer) : null;
    const da = !!r && r.punkte.length >= 4;
    route.zeige(da ? r.punkte : null, da ? r.rot : null);
    marken.setzeRoute(da ? r.punkte : null, da ? r.halte : null);
  }

  /** Treffer-Vorlage für zelleUnter (kein neues Objekt je Aufruf) */
  const treffer = { x: 0, y: 0, z: 0 };

  function bildMessen(camera) {
    bild.breite = Math.max(1, leinwand ? leinwand.clientWidth : window.innerWidth);
    bild.hoehe = Math.max(1, leinwand ? leinwand.clientHeight : window.innerHeight);
    bild.kmJePx = (2 * Math.tan((camera.fov * Math.PI) / 360)) / bild.hoehe;
  }

  return {
    // orte = Burg-Standort je Region (= holdingPunkt der Sim, mit Höhe y) — Debug und Testheere
    teile: {
      relief, meer: meer.mesh, holdings: holdings.gruppe, schilder: schilder.gruppe, heere: heere.gruppe,
      route: route.linie, vorschau: vorschau.linie, wegmarken: marken.mesh, orte: holdings.orte,
    },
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
    /**
     * Gewählte Region: weißer Rand um das Gebiet (Relief-Shader) und weißer Ring um ihre Burg (Runde 7, Entscheidung 8).
     * main.js ruft das jedes Bild — beides schreibt nur bei neuer ID (Uniform bzw. heerringe.waehleBurg).
     * @param {number} id gewählte Region, −1 = keine
     */
    waehle(id) {
      faerbung.waehle(id);
      heere.waehleBurg(id);
    },
    /**
     * Heere zeichnen — täglich und nach Befehlen, nie je Bild (Liste aus heereAnsicht der Sim, mit pfad/s0/s1/s2/halte).
     * Die gezeigte Route (zeigeRoute) wird dabei mit erneuert.
     * @param {{ id: number, reich: number, staerke: number, region: number, weg: number[], pfad: number[]|null,
     *   s0: number, s1: number, s2: number, halte: number[] }[]} liste
     * @param {number} [tag] zustand.tag — damit gleitet ein umgelenktes Heer bis Tagesende auf den neuen Weg
     * @param {Uint8Array} [maske] begehbarAnsicht der Sim (reiche × regionen) — Land, über das Linien laufen dürfen
     */
    setzeHeere(liste, tag, maske) {
      if (maske) begehbar = maske;
      kurven.setze(liste);
      heere.setze(liste, tag, kurven);
      if (routeHeer >= 0) routeSchreiben();
    },
    /**
     * Belagerte Burgen (Ring in Warnfarbe + gekreuzte Schwerter darüber) — täglich und nach Befehlen
     * (belagerungenAnsicht der Sim).
     * @param {ArrayLike<number> | null} liste Reich des Belagerers je Region, −1 = keine
     */
    setzeBelagerungen(liste) {
      heere.setzeBelagerungen(liste);
      zeichen.setze(liste);
    },
    /** @param {ArrayLike<number>} ids gewählte Heere (je ein weißer Ring), leer = keins */
    waehleHeere: (ids) => heere.waehle(ids),
    /** Kurzform für ein Heer. @param {number} id gewähltes Heer, −1 = keins */
    waehleHeer: (id) => heere.waehle(id >= 0 ? [id] : []),
    /** @param {import('three').Ray} strahl @returns {number} Heer-ID unter dem Strahl oder −1 */
    heerUnter: (strahl) => heere.unter(strahl),
    /**
     * Heere im Rahmen (CSS-Bildpunkte wie die Maus, Ursprung oben links) — eigene filtert der Aufrufer.
     * @param {import('three').PerspectiveCamera} camera
     * @param {{ x0: number, y0: number, x1: number, y1: number }} rechteck @returns {number[]} Heer-IDs
     */
    heereImRechteck: (camera, rechteck) => heere.imRechteck(camera, rechteck),
    /** @param {import('three').Ray} strahl @returns {number} Region, deren Burg unter dem Strahl liegt, oder −1 */
    holdingUnter: (strahl) => holdings.unter(strahl, bild.kmJePx),
    /**
     * Marschroute eines Heers zeigen (die gemerkte Kurve ab seinem Stand bei Tagesbeginn, Marken an den offenen
     * Halten und am Ziel) oder mit −1 ausblenden — nur bei Wechsel aufrufen; setzeHeere erneuert sie täglich.
     * @param {number} heerId
     */
    zeigeRoute(heerId) {
      routeHeer = heerId >= 0 ? heerId : -1;
      routeSchreiben();
    },
    /**
     * Vorschau am Mauszeiger (blass, gleichzeitig mit der Route) oder null — nur bei Wechsel aufrufen (gedrosselt).
     * Die Grafik glättet und färbt selbst (Runde 5, Entscheidung 2).
     * @param {ArrayLike<number> | null} zellen Zellpfad der neuen Etappe (marschVorschau().pfad)
     * @param {number} reich Reich des Heers (seine Zeile der Begehbar-Maske) — Pflicht, sobald zellen gesetzt sind
     */
    zeigeVorschau(zellen, reich) {
      let punkte = null;
      let rot = null;
      if (zellen && zellen.length >= 2) {
        if (!Number.isInteger(reich)) throw new Error('zeigeVorschau: braucht das Reich des Heers (Runde 6)');
        const k = glaetteZellpfad(karte, maskeVon(reich), zellen);
        ({ punkte, rot } = kurveAb(karte, k, 0, []));
      }
      vorschau.zeige(punkte, rot);
      marken.setzeVorschau(punkte);
    },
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
     * Einmal je Bild vor dem Zeichnen: Bildmaße, Linienbreite, Burg-, Figur- und Markergröße, Schilder, Gleiten;
     * fehlende Kurven im Budget nachrechnen (nur am Anfang, heerkurven.nachholen).
     * @param {import('three').PerspectiveCamera} camera @param {number} abstand km
     * @param {number} [tagesAnteil] 0..1 seit dem letzten Spieltag (main.js: lauf.rest)
     */
    vorBild(camera, abstand, tagesAnteil = 0) {
      bildMessen(camera);
      kurven.nachholen();
      faerbung.setzeZoom(abstand);
      holdings.vorBild(abstand);
      schilder.vorBild(camera, abstand, bild);
      heere.vorBild(abstand, tagesAnteil);
      route.vorBild(bild);
      vorschau.vorBild(bild);
      marken.vorBild(abstand);
      zeichen.vorBild(abstand, bild);
    },
    /** Debug: gezeichneter Fuß eines Heers ({x, y, z}) oder null */
    heerLage: (id) => heere.lage(id, { x: 0, y: 0, z: 0 }),
    /** Debug: Kennzahlen der Darstellung */
    info: () => ({
      schilder: schilder.sichtbar(), holdings: holdings.orte.length, reliefMax: +feld.max.toFixed(2),
      ...heere.info(), kurven: kurven.info(), routenStuecke: route.stuecke(), routeRot: route.roteStuecke(),
      vorschauStuecke: vorschau.stuecke(), vorschauRot: vorschau.roteStuecke(), marker: marken.anzahl(),
      zeichen: zeichen.regionen(), zeichenUeberlauf: zeichen.ueberlauf(), zeichenPx: zeichen.groessePx(),
    }),
    /** Debug/Ersetzen: alles aus der Szene nehmen und GPU-Speicher freigeben. */
    entsorge() {
      scene.remove(...objekte);
      relief.geometry.dispose();
      faerbung.entsorge(); meer.entsorge(); holdings.entsorge(); schilder.entsorge(); heere.entsorge();
      route.entsorge(); vorschau.entsorge(); marken.entsorge(); zeichen.entsorge();
    },
  };
}
