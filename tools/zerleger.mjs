/**
 * zerleger.mjs — blendet in JavaScript Kommentare, Texte, Vorlagentexte und reguläre Ausdrücke aus.
 *
 * ZWECK:   Die Regeln des Regel-Prüfers (tools/regeln.mjs) sollen nur Code sehen: „kein document“ in einem
 *          Kommentar oder 'window' in einem Text ist kein Verstoß.
 * LIEFERT: zerlege(quelltext) → { ohneKommentare, nurCode }
 *          ohneKommentare: Texte bleiben (für Importe) · nurCode: auch Texte und reguläre Ausdrücke geleert.
 * REGEL:   Zeilenumbrüche bleiben stehen, damit Zeilennummern stimmen. Ausdrücke `${…}` in Vorlagentexten gelten
 *          als Code. Der Quelltext kommt mit \n als Zeilenende (bereiteVor in regeln.mjs wandelt CRLF vorher um).
 * DEBUG:   `node tools/regelpruefer.mjs --selbsttest` (Fälle „Verbotenes nur in Kommentar, Text, Vorlage, Regex“)
 */

/** Nach diesen Zeichen beginnt ein `/` einen regulären Ausdruck statt einer Division. */
const VOR_REGEX = new Set([...'(,=:[!&|?{};+-*%<>~^']);

/**
 * Blendet Kommentare (beide Fassungen) und Texte, Vorlagentexte, reguläre Ausdrücke (nur `nurCode`) aus.
 * @param {string} q Quelltext mit \n als Zeilenende
 * @returns {{ ohneKommentare: string, nurCode: string }}
 */
export function zerlege(q) {
  const ohne = q.split('');
  const code = q.split('');
  const leeren = (feld, von, bis) => { for (let k = von; k < bis; k++) if (feld[k] !== '\n') feld[k] = ' '; };
  const vorlagen = []; // Klammertiefe, bei der ein ${…} in einem Vorlagentext begann
  let tiefe = 0;
  let letztes = '';
  let i = 0;
  while (i < q.length) {
    const c = q[i];
    const d = q[i + 1];
    let ende = -1;
    if (c === '/' && (d === '/' || d === '*')) {
      const schluss = d === '/' ? q.indexOf('\n', i) : q.indexOf('*/', i + 2);
      ende = schluss < 0 ? q.length : d === '/' ? schluss : schluss + 2;
      leeren(ohne, i, ende);
      leeren(code, i, ende);
    } else if (c === '"' || c === "'") {
      ende = textEnde(q, i, c);
      leeren(code, i + 1, ende - 1);
      letztes = 'a';
    } else if (c === '`' || (c === '}' && vorlagen.length && vorlagen[vorlagen.length - 1] === tiefe)) {
      if (c === '}') vorlagen.pop();
      ende = vorlageLesen(q, i + 1, code, vorlagen, tiefe, leeren);
      letztes = q[ende - 1] === '{' ? '{' : 'a';
    } else if (c === '/' && (letztes === '' || VOR_REGEX.has(letztes))) {
      ende = regexEnde(q, i);
      if (ende > 0) { leeren(code, i + 1, ende); letztes = 'a'; }
    }
    if (ende > 0) { i = ende; continue; }
    if (c === '{') tiefe++;
    else if (c === '}') tiefe--;
    if (c.trim()) letztes = c;
    i++;
  }
  return { ohneKommentare: ohne.join(''), nurCode: code.join('') };
}

/** @returns {number} Index hinter dem schließenden Anführungszeichen (oder am Zeilenende) */
function textEnde(q, i, zeichen) {
  for (let k = i + 1; k < q.length; k++) {
    if (q[k] === '\\') k++;
    else if (q[k] === zeichen) return k + 1;
    else if (q[k] === '\n') return k;
  }
  return q.length;
}

/** Liest Vorlagentext bis zum schließenden ` oder bis ${; leert den Text in `code`. @returns {number} Index danach */
function vorlageLesen(q, start, code, vorlagen, tiefe, leeren) {
  for (let k = start; k < q.length; k++) {
    if (q[k] === '\\') { k++; continue; }
    if (q[k] === '`') { leeren(code, start, k); return k + 1; }
    if (q[k] === '$' && q[k + 1] === '{') { leeren(code, start, k); vorlagen.push(tiefe); return k + 2; }
  }
  leeren(code, start, q.length);
  return q.length;
}

/** @returns {number} Index hinter dem regulären Ausdruck samt Flags, −1 = doch kein regulärer Ausdruck */
function regexEnde(q, i) {
  let klasse = false;
  for (let k = i + 1; k < q.length; k++) {
    const c = q[k];
    if (c === '\n') return -1;
    if (c === '\\') { k++; continue; }
    if (c === '[') klasse = true;
    else if (c === ']') klasse = false;
    else if (c === '/' && !klasse) {
      k++;
      while (k < q.length && /[a-z]/i.test(q[k])) k++;
      return k;
    }
  }
  return -1;
}
