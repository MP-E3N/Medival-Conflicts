/**
 * testhilfen.js — `window.spiel`: Zugang für Tests im Browser und zum Selbst-Debuggen.
 *
 * ZWECK:  Schnell prüfen ohne Maus: Zeit vorspulen, Kamera auf Region setzen, Bildzeit messen.
 * REGEL:  PROJEKT.md §9 „Testhilfen“. Nur lesen oder über die gleichen Wege wie das Spiel ändern.
 * WARUM:  Im verdeckten App-Fenster läuft requestAnimationFrame kaum — `spiel.takt()` zeichnet trotzdem.
 */

/** @param {Record<string, any>} teile */
export function installiereTesthilfen(teile) {
  const { karte, zustand, grafik, ansicht, kamera, lauf, tick, anzeigeAktualisieren, spielerBefehl } = teile;
  /** Region per Name, Hauptort oder ID. */
  const regionVon = (r) => (typeof r === 'number' ? karte.regionen[r] : karte.regionen.find((x) => x.name === r || x.ort === r));
  const spiel = {
    ...teile,
    /** Befehl wie ein Knopf ausführen (PROJEKT.md §9 „Befehle“) und zeichnen; gibt { ok, grund } zurück. */
    befehl(b) { const e = spielerBefehl(b); anzeigeAktualisieren(); return e; },
    /** Heere des Spielers: [{ id, staerke, region, ziel }] (zum Nachsehen in der Konsole). */
    heere() {
      return zustand.heere.filter((h) => h.reich === zustand.spieler)
        .map((h) => ({ id: h.id, staerke: h.staerke, region: h.region, ziel: h.marsch ? h.marsch.ziel : -1 }));
    },
    /** Heer wählen und zur Region (Name/Hauptort/ID) marschieren lassen: spiel.marsch(0, 'Rouen'). */
    marsch(heer, region) {
      const r = regionVon(region);
      if (!r) return 'unbekannte Region';
      teile.waehleHeer(heer);
      return spiel.befehl({ art: 'MARSCHIEREN', reich: zustand.spieler, heer, ziel: r.id });
    },
    /** Kurzform: spiel.bauen('Paris', 'gutshof') baut für den Spieler. */
    bauen(region, gebaeude) {
      const r = regionVon(region);
      if (!r) return 'unbekannte Region';
      return spiel.befehl({ art: 'BAUEN', reich: zustand.spieler, region: r.id, gebaeude });
    },
    /** n Spieltage rechnen und ein Bild zeichnen */
    takt(n = 1) {
      for (let i = 0; i < n; i++) tick(zustand, karte);
      anzeigeAktualisieren();
      return zustand.tag;
    },
    /** Kamera auf eine Region (Name, Hauptort oder ID) setzen und Region wählen */
    zeige(region, abstand = 700) {
      const r = regionVon(region);
      if (!r) return 'unbekannte Region';
      kamera.blickAuf(r.x, r.z, abstand);
      lauf.auswahl = r.id;
      anzeigeAktualisieren();
      return { id: r.id, name: r.name, ort: r.ort };
    },
    /** ganz Europa im Bild */
    europa() { kamera.blickAuf(0, 0, 5200); anzeigeAktualisieren(); },
    /** Kartenmodus setzen und zeichnen ('politisch' | 'gelaende' | 'einnahmen' | 'ausgaben') */
    modus(name) { ansicht.setzeModus(name); anzeigeAktualisieren(); return ansicht.modus(); },
    /**
     * Bildzeit messen: n Bilder zeichnen, Median/Max in ms und Draw-Calls.
     * `{ gpu: true }` liest nach jedem Bild 1 Pixel zurück (Ergebnis trägt dann `gpu: true`).
     * WARUM: `render()` kehrt zurück, sobald die Befehle an die GPU übergeben sind. Erst das Zurücklesen wartet,
     *        bis die GPU fertig gezeichnet hat — so misst man die ganze Bildzeit statt nur den CPU-Anteil.
     * @param {number} [n=30] @param {{ gpu?: boolean }} [optionen]
     */
    bildzeit(n = 30, { gpu = false } = {}) {
      const gl = gpu ? grafik.renderer.getContext() : null;
      const zeiten = [];
      for (let i = 0; i < n; i++) {
        const t = performance.now();
        grafik.zeichnen();
        if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PIXEL);
        zeiten.push(performance.now() - t);
      }
      zeiten.sort((a, b) => a - b);
      const info = grafik.renderer.info.render;
      const ergebnis = { median: +zeiten[n >> 1].toFixed(2), max: +zeiten[n - 1].toFixed(2), drawCalls: info.calls, dreiecke: info.triangles };
      return gpu ? { ...ergebnis, gpu: true } : ergebnis;
    },
  };
  /** @type {any} */ (window).spiel = spiel;
}

/** Ziel für das Zurücklesen eines Pixels in bildzeit({ gpu: true }) — einmal angelegt. */
const PIXEL = new Uint8Array(4);
