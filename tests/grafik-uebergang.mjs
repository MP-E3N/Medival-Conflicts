/**
 * grafik-uebergang.mjs — Tests für src/grafik/heeruebergang.js (Übergang beim Umlenken, ohne three).
 *
 * ZWECK:  Die Buchführung so bedienen wie src/grafik/heere.js (setze: merke → Liste übernehmen → entscheide; je Bild:
 *         punktAufWeg → wende) und prüfen: Umlenken am selben Tag gleitet von der zuletzt gezeichneten Lage (Versatz
 *         beim Start voll, bei Tagesende 0), ein laufender Übergang übersteht ein zweites setze() am selben Tag, am
 *         stetigen Tageswechsel gibt es keinen Übergang, nach mehreren Tagen auch nicht, ein verschwundenes Heer
 *         verschiebt die Startlagen der anderen nicht, ein neues Heer startet ohne Übergang.
 * REGEL:  Runde 4, Entscheidung 7 (Soll der Lead-Abnahme). Erwartete Lagen von Hand gerechnet (gerade Wege in km).
 * DEBUG:  `node tests/grafik-uebergang.mjs`
 */
import { erstelleUebergaenge } from '../src/grafik/heeruebergang.js';
import { wegLaenge, punktAufWeg } from '../src/grafik/heerweg.js';
import { pruefe, bericht } from './hilfen.mjs';

const KAPAZITAET = 8;
const MAX_WEG_PUNKTE = 4;
const STRIDE = 2 * MAX_WEG_PUNKTE;
/** km: Puffer sind Float32 wie in heere.js. */
const EPS = 1e-4;

/**
 * Nachbau der Puffer von heere.js. setze(liste, tag) wie heere.setze, zeichne(a) wie lagenSchreiben.
 * @returns {{ setze(liste: { id: number, weg: number[] }[], tag: number): void, zeichne(a: number): { x: number, z: number }[], aktiv(): number }}
 */
function erstelleFiguren() {
  const u = erstelleUebergaenge(KAPAZITAET, STRIDE);
  const ids = new Int32Array(KAPAZITAET);
  const wege = new Float32Array(KAPAZITAET * STRIDE);
  const wegAnzahl = new Uint8Array(KAPAZITAET);
  const wegLaengen = new Float32Array(KAPAZITAET);
  const lagen = new Float32Array(KAPAZITAET * 3);
  let anzahl = 0;
  let gezeichnet = false;
  const p = { x: 0, z: 0 };
  return {
    setze(liste, tag) {
      u.merke(gezeichnet ? anzahl : 0, ids, lagen, wege, wegAnzahl, wegLaengen);
      anzahl = liste.length;
      liste.forEach((h, i) => {
        ids[i] = h.id;
        wegAnzahl[i] = h.weg.length >> 1;
        for (let k = 0; k < h.weg.length; k++) wege[i * STRIDE + k] = h.weg[k];
        wegLaengen[i] = wegLaenge(wege, i * STRIDE, wegAnzahl[i]);
      });
      u.entscheide(anzahl, ids, wege, wegAnzahl, wegLaengen, tag);
    },
    zeichne(a) {
      gezeichnet = true;
      const lage = [];
      for (let i = 0; i < anzahl; i++) {
        punktAufWeg(wege, i * STRIDE, Math.max(1, wegAnzahl[i]), wegLaengen[i], a, p);
        const ziel = u.wende(i, p.x, p.z, a, p);
        lagen[3 * i] = ziel.x; lagen[3 * i + 2] = ziel.z;
        lage.push({ x: ziel.x, z: ziel.z });
      }
      return lage;
    },
    aktiv: () => u.aktiv(anzahl),
  };
}

const bei = (p, x, z) => Math.abs(p.x - x) <= EPS && Math.abs(p.z - z) <= EPS;
const text = (p) => `(${p.x.toFixed(3)}, ${p.z.toFixed(3)})`;
const OST = [0, 0, 10, 0];   // Tagesweg 10 km nach Osten
const SUED = [0, 0, 0, 10];  // derselbe Start, 10 km nach Süden

// ── Umlenken am selben Tag ─────
{
  const f = erstelleFiguren();
  f.setze([{ id: 1, weg: OST }], 5);
  pruefe('erste Liste (noch nie gezeichnet): kein Übergang', f.aktiv() === 0);
  const alt = f.zeichne(0.4)[0];
  pruefe('Vorbereitung: bei Tagesanteil 0,4 auf dem Ost-Weg', bei(alt, 4, 0), text(alt));
  f.setze([{ id: 1, weg: SUED }], 5);
  pruefe('Umlenken am selben Tag: Übergang vorgemerkt', f.aktiv() === 1);
  const start = f.zeichne(0.4)[0];
  pruefe('… beim Start voller Versatz: Figur steht noch an der alten Lage (kein Sprung)', bei(start, 4, 0), text(start));
  const mitte = f.zeichne(0.7)[0];
  pruefe('… halb ausgelaufen bei 0,7: neue Lage (0, 7) + ½ · Versatz (4, −4) = (2, 5)', bei(mitte, 2, 5), text(mitte));
  f.setze([{ id: 1, weg: SUED }], 5);
  const wieder = f.zeichne(0.7)[0];
  pruefe('zweites setze() am selben Tag mit gleichem Weg (Befehl an einem anderen Heer): Übergang läuft weiter',
    f.aktiv() === 1 && bei(wieder, 2, 5), text(wieder));
  const ende = f.zeichne(1)[0];
  pruefe('… bei Tagesende Versatz 0: genau das Weg-Ende, Übergang beendet', bei(ende, 0, 10) && f.aktiv() === 0, text(ende));
}

// ── Tageswechsel ─────
{
  const f = erstelleFiguren();
  f.setze([{ id: 1, weg: OST }], 5);
  f.zeichne(0.9);
  f.setze([{ id: 1, weg: [10, 0, 20, 0] }], 6);
  const p = f.zeichne(0)[0];
  pruefe('stetiger Tageswechsel (neuer Anfang = altes Ende): kein Übergang, Figur am Weg-Anfang', f.aktiv() === 0 && bei(p, 10, 0), text(p));
  f.zeichne(0.95);
  f.setze([{ id: 1, weg: [5, 5, 5, 15] }], 7);
  const q = f.zeichne(0)[0];
  pruefe('Befehl im Bild des Tageswechsels (nicht stetig): Übergang ab der gezeichneten Lage', f.aktiv() === 1 && bei(q, 19.5, 0), text(q));
  f.zeichne(0.3);
  f.setze([{ id: 1, weg: [40, 40, 50, 40] }], 10);
  const r = f.zeichne(0.3)[0];
  pruefe('mehrere Tage auf einmal (spiel.takt): kein Übergang, sofort am neuen Ort', f.aktiv() === 0 && bei(r, 43, 40), text(r));
  f.setze([{ id: 1, weg: [0, 0, 0, 10] }], -1);
  const s = f.zeichne(0.3)[0];
  pruefe('ohne Spieltag (−1): nie ein Übergang', f.aktiv() === 0 && bei(s, 0, 3), text(s));
}

// ── Liste ändert sich: Heer verschwindet, Heer kommt neu ─────
{
  const f = erstelleFiguren();
  const a = { id: 1, weg: [0, 0, 10, 0] };
  const b = { id: 2, weg: [100, 0, 110, 0] };
  const c = { id: 3, weg: [200, 0, 210, 0] };
  f.setze([a, b, c], 5);
  f.zeichne(0.5);
  f.setze([a, { id: 3, weg: [200, 50, 210, 50] }], 5); // Heer 2 ist aufgegangen, Heer 3 wird umgelenkt
  const [pa, pc] = f.zeichne(0.5);
  pruefe('Heer verschwindet: das nächste startet an SEINER alten Lage (205, 0), nicht an der des verschwundenen', bei(pc, 205, 0), text(pc));
  pruefe('… das unveränderte Heer davor bleibt ohne Versatz auf seinem Weg', bei(pa, 5, 0) && f.aktiv() === 1, text(pa));
  const g = erstelleFiguren();
  g.setze([a, b, c], 5);
  g.zeichne(0.5);
  g.setze([{ id: 2, weg: [100, 50, 110, 50] }, c], 5); // das ERSTE verschwindet
  const [pb, pc2] = g.zeichne(0.5);
  pruefe('erstes Heer verschwindet: Index 0 übernimmt die Lage von Heer 2 (105, 0), Heer 3 bleibt auf seinem Weg',
    bei(pb, 105, 0) && bei(pc2, 205, 0), `${text(pb)} · ${text(pc2)}`);
  const h = erstelleFiguren();
  h.setze([a], 5);
  h.zeichne(0.5);
  h.setze([a, { id: 9, weg: [300, 0, 310, 0] }], 5);
  const [, neu] = h.zeichne(0.5);
  pruefe('neues Heer in der Liste: kein Übergang, gleich auf seinem Weg', h.aktiv() === 0 && bei(neu, 305, 0), text(neu));
}

// ── Kleiner Versatz startet keinen Übergang ─────
{
  const f = erstelleFiguren();
  f.setze([{ id: 1, weg: OST }], 5);
  f.zeichne(0.4);
  f.setze([{ id: 1, weg: [2, 0, 7, 0] }], 5); // anderer Weg, aber bei 0,4 an derselben Stelle (4, 0)
  const p = f.zeichne(0.4)[0];
  pruefe('neuer Weg durch die gezeichnete Lage: Versatz 0 → kein laufender Übergang', f.aktiv() === 0 && bei(p, 4, 0), text(p));
}

bericht('grafik-uebergang');
