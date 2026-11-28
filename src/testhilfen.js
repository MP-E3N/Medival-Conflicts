/**
 * testhilfen.js — `window.spiel`: Zugang für Tests im Browser und zum Selbst-Debuggen.
 *
 * ZWECK:  Schnell prüfen ohne Maus: Zeit vorspulen, Kamera auf Region setzen, Kartenmodus wechseln.
 * REGEL:  PROJEKT.md „Testhilfen“. Nur lesen oder über die gleichen Wege wie das Spiel ändern.
 * WARUM:  Im verdeckten App-Fenster läuft requestAnimationFrame kaum — `spiel.takt()` zeichnet trotzdem.
 */

/** @param {Record<string, any>} teile */
export function installiereTesthilfen(teile) {
  const { karte, zustand, grafik, ansicht, kamera, hud, lauf, tick } = teile;
  const spiel = {
    ...teile,
    /** n Spieltage rechnen und ein Bild zeichnen */
    takt(n = 1) {
      for (let i = 0; i < n; i++) tick(zustand, karte);
      ansicht.aktualisiere(zustand.besitz);
      hud.aktualisiere(zustand, lauf.auswahl, lauf.tempo, lauf.pause, ansicht.modus());
      grafik.zeichnen();
      return zustand.tag;
    },
    /** Kamera auf eine Region (Name oder ID) setzen und Region wählen */
    zeige(region, abstand = 700) {
      const r = typeof region === 'number' ? karte.regionen[region] : karte.regionen.find((x) => x.name === region || x.ort === region);
      if (!r) return 'unbekannte Region';
      kamera.blickAuf(r.x, r.z, abstand);
      lauf.auswahl = r.id;
      ansicht.waehle(r.id);
      spiel.takt(0);
      return r;
    },
    /** ganz Europa im Bild */
    europa() { kamera.blickAuf(0, 0, 5200); spiel.takt(0); },
    /** Bildzeit messen: n Bilder zeichnen, Median/Max in ms und Draw-Calls */
    bildzeit(n = 30) {
      const zeiten = [];
      for (let i = 0; i < n; i++) { const t = performance.now(); grafik.zeichnen(); zeiten.push(performance.now() - t); }
      zeiten.sort((a, b) => a - b);
      const info = grafik.renderer.info.render;
      return { median: +zeiten[n >> 1].toFixed(2), max: +zeiten[n - 1].toFixed(2), drawCalls: info.calls, dreiecke: info.triangles };
    },
  };
  /** @type {any} */ (window).spiel = spiel;
}
