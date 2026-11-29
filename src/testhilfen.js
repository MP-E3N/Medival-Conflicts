/**
 * testhilfen.js — `window.spiel`: Zugang für Tests im Browser und zum Selbst-Debuggen.
 *
 * ZWECK:  Schnell prüfen ohne Maus: Zeit vorspulen, Kamera auf Region setzen, Bildzeit messen.
 * REGEL:  PROJEKT.md §9 „Testhilfen“. Nur lesen oder über die gleichen Wege wie das Spiel ändern.
 * WARUM:  Im verdeckten App-Fenster läuft requestAnimationFrame kaum — `spiel.takt()` zeichnet trotzdem.
 */
import { heerInfo } from './sim/abfragen-heere.js';

/** @param {Record<string, any>} teile */
export function installiereTesthilfen(teile) {
  const { karte, zustand, grafik, ansicht, kamera, lauf, tick, anzeigeAktualisieren, spielerBefehl } = teile;
  /** Region per Name, Hauptort oder ID. */
  const regionVon = (r) => (typeof r === 'number' ? karte.regionen[r] : karte.regionen.find((x) => x.name === r || x.ort === r));
  /** Zielzelle: Zahl = Zelle, Text = Hauptort-Zelle der Region (Burg → stationieren). */
  const zelleVon = (ziel) => (typeof ziel === 'number' ? ziel : regionVon(ziel)?.zelle ?? -1);
  /** Reich per Name, Schlüssel oder ID → ID oder −1. */
  const reichVon = (r) => (typeof r === 'number' ? r : karte.reiche.findIndex((x) => x.name === r || x.schluessel === r));
  /** KRIEG_ERKLAEREN / FRIEDEN des Spielers gegen ein Reich (Befehl wie der Knopf). */
  const diplomatieBefehl = (art, r) => {
    const gegner = reichVon(r);
    return gegner < 0 ? 'unbekanntes Reich' : spiel.befehl({ art, reich: zustand.spieler, gegner });
  };
  const spiel = {
    ...teile,
    /** Befehl wie ein Knopf ausführen (PROJEKT.md §9 „Befehle“) und zeichnen; gibt { ok, grund } zurück. */
    befehl(b) { const e = spielerBefehl(b); anzeigeAktualisieren(); return e; },
    /** Heere des Spielers: [{ id, staerke, lage, region, lager, zielZelle, wegpunkte }] (zum Nachsehen in der Konsole). */
    heere() {
      return zustand.heere.filter((h) => h.reich === zustand.spieler).map((h) => {
        const i = heerInfo(zustand, karte, h.id);
        return { id: h.id, staerke: h.staerke, lage: i.lage, region: i.region, lager: i.lager, zielZelle: i.zielZelle, wegpunkte: i.wegpunkte.length };
      });
    },
    /**
     * Heer wählen und marschieren lassen: spiel.marsch(0, 'Rouen') (Burg → stationiert), spiel.marsch(0,
     * spiel.feld('Champagne')) (Feld → Lager), spiel.marsch(0, 'Reims', { strg: true }) hängt einen Wegpunkt an.
     */
    marsch(heer, ziel, { strg = false } = {}) {
      const zelle = zelleVon(ziel);
      if (zelle < 0) return 'unbekanntes Ziel';
      teile.waehleHeer(heer);
      return spiel.befehl({ art: 'MARSCHIEREN', reich: zustand.spieler, heer, zelle, ...(strg ? { anhaengen: true } : {}) });
    },
    /**
     * Eine Landzelle der Region, die NICHT der Hauptort ist (für Lager-Tests): die nächste mit mindestens
     * `abstand` Zellen Luftlinie zum Hauptort. @returns {number} Zelle oder −1
     */
    feld(region, abstand = 3) {
      const r = regionVon(region);
      if (!r) return -1;
      const hx = r.zelle % karte.breite, hy = Math.floor(r.zelle / karte.breite);
      let beste = -1, besterAbstand = Infinity;
      for (let c = 0; c < karte.region.length; c++) {
        if (karte.region[c] !== r.id || c === r.zelle) continue;
        const d = Math.hypot((c % karte.breite) - hx, Math.floor(c / karte.breite) - hy);
        if (d >= abstand && d < besterAbstand) { beste = c; besterAbstand = d; }
      }
      return beste;
    },
    /**
     * Krieg/Frieden mit einem Reich (Name oder Schlüssel, z. B. 'England' / 'england'), wie der Knopf im Regionsfenster.
     * spiel.krieg('England') → { ok, grund } · spiel.frieden('England') (frühestens 60 Tage nach Kriegsbeginn).
     */
    krieg(reich) { return diplomatieBefehl('KRIEG_ERKLAEREN', reich); },
    frieden(reich) { return diplomatieBefehl('FRIEDEN', reich); },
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
