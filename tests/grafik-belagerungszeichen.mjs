/**
 * grafik-belagerungszeichen.mjs — Zeichen über belagerten Burgen (src/grafik/belagerungszeichen.js) in Node, mit einer
 *                                  kleinen DOM-Attrappe (Runde 7, Lead-Soll aus der Abnahme).
 *
 * ZWECK:  setze() meldet nur echte Änderungen; höchstens KAPAZITAET (32) Zeichen, der Rest zählt als Überlauf;
 *         vorBild() schreibt Lage und Größe nur bei neuer Liste oder anderem Maßstab — nie je Bild (REGEL im Modul).
 * REGEL:  Die Attrappe zählt jede Zuweisung an style.width (auch gleiche Werte). CSS-Importe werden über einen
 *         Lade-Haken (node:module registerHooks) zu leeren Modulen — so lädt das echte Modul ohne Vite.
 * DEBUG:  `node tests/grafik-belagerungszeichen.mjs`
 */
import { registerHooks } from 'node:module';
import { pruefe, bericht } from './hilfen.mjs';

// WARUM Lade-Haken: belagerungszeichen.js importiert seine CSS-Datei (Vite); Node kennt .css nicht.
registerHooks({
  load(url, kontext, weiter) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    return weiter(url, kontext);
  },
});

/** Zähler aller style.width-Zuweisungen über alle Elemente. */
let breiteGeschrieben = 0;
/** Kleinstes Element: style (width zählt), setAttribute, remove, innerHTML, className. */
function element() {
  let breite = '';
  const style = {};
  Object.defineProperty(style, 'width', { get: () => breite, set: (v) => { breite = v; breiteGeschrieben++; } });
  return { style, className: '', innerHTML: '', setAttribute() {}, remove() {}, parentNode: null };
}
globalThis.document = /** @type {any} */ ({ createElement: () => element() });

const { erstelleBelagerungszeichen } = await import('../src/grafik/belagerungszeichen.js');

const REGIONEN = 100;
const KAPAZITAET = 32;
const orte = Array.from({ length: REGIONEN }, (_, r) => ({ x: r * 10, y: 1, z: -r * 5 }));
const z = erstelleBelagerungszeichen(orte);
/** Liste wie belagerungenAnsicht: Reich des Belagerers je Region, −1 = keine. */
const liste = (belagert) => { const l = new Array(REGIONEN).fill(-1); for (const r of belagert) l[r] = 0; return l; };

// ── setze: nur echte Änderungen ─────
pruefe('Vorrat: 32 Objekte in der Gruppe, anfangs 0 Zeichen', z.gruppe.children.length === KAPAZITAET && z.anzahl() === 0);
pruefe('setze: neue Liste → true', z.setze(liste([3, 7])) === true && z.anzahl() === 2);
pruefe('setze: gleiche Regionen in einer neuen Liste → false', z.setze(liste([3, 7])) === false);
pruefe('setze: anderes Reich des Belagerers, gleiche Regionen → false (nur „belagert ja/nein“ zählt)',
  z.setze(liste([3, 7]).map((v) => (v >= 0 ? 5 : v))) === false);
pruefe('setze: andere Region → true', z.setze(liste([3, 8])) === true && z.regionen().join() === '3,8');
pruefe('setze: null → true (keine Belagerung), danach 0 Zeichen', z.setze(null) === true && z.anzahl() === 0 && z.setze(null) === false);

// ── Kapazität ─────
const viele = Array.from({ length: KAPAZITAET + 1 }, (_, i) => i * 3);
z.setze(liste(viele));
pruefe('33 Belagerungen → 32 gezeichnet, ueberlauf() 1, die ersten 32 Regionen',
  z.anzahl() === KAPAZITAET && z.ueberlauf() === 1 && z.regionen().join() === viele.slice(0, KAPAZITAET).join(),
  `${z.anzahl()} / ${z.ueberlauf()}`);
pruefe('vor dem ersten vorBild ist noch kein Zeichen sichtbar (Lage erst je Bild)', z.gruppe.children.filter((o) => o.visible).length === 0);

// ── vorBild: schreibt nur bei Änderung ─────
const bild = { kmJePx: 0.001 };
breiteGeschrieben = 0;
z.vorBild(800, bild);
const erste = breiteGeschrieben;
const px = z.groessePx();
pruefe('erstes vorBild nach neuer Liste: setzt Breite und macht 32 sichtbar',
  erste > 0 && z.gruppe.children.filter((o) => o.visible).length === KAPAZITAET && px > 0, `${erste} Breiten, ${px} px`);
// WARUM auch position.set zählen: schreiben() vergleicht die Breite selbst — ein vorBild, das jedes Bild schreibt, fiele
// an style.width allein nicht auf (Mutationsprobe Runde 7 blieb grün).
let lageGeschrieben = 0;
for (const o of z.gruppe.children) { const set = o.position.set.bind(o.position); o.position.set = (...a) => { lageGeschrieben++; return set(...a); }; }
breiteGeschrieben = 0;
z.vorBild(800, bild);
pruefe('zweites vorBild mit gleichen Werten schreibt keine style.width und keine Lage', breiteGeschrieben === 0 && lageGeschrieben === 0,
  `${breiteGeschrieben} Breiten, ${lageGeschrieben} Lagen`);
z.vorBild(800.001, bild);
pruefe('winzige Kamerabewegung (unter 1 %) schreibt nichts', breiteGeschrieben === 0 && lageGeschrieben === 0, `${breiteGeschrieben} / ${lageGeschrieben}`);
const posVor = z.gruppe.children[0].position.y;
z.vorBild(80, bild);
pruefe('Partner: anderer Maßstab → neue Lage (Zeichen höher/tiefer), Größe in 22…36 px',
  z.gruppe.children[0].position.y !== posVor && z.groessePx() >= 22 && z.groessePx() <= 36,
  `y ${posVor.toFixed(2)} → ${z.gruppe.children[0].position.y.toFixed(2)}, ${z.groessePx()} px`);
z.setze(liste([5]));
breiteGeschrieben = 0;
z.vorBild(80, bild);
pruefe('neue Liste, gleicher Maßstab: nur ein Zeichen sichtbar, Lage über Burg 5', z.gruppe.children.filter((o) => o.visible).length === 1
  && z.gruppe.children[0].position.x === orte[5].x && z.gruppe.children[0].position.y > orte[5].y);

bericht('grafik-belagerungszeichen');
