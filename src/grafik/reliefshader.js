/**
 * reliefshader.js — GLSL des Reliefs: Färbung je Kartenmodus, geglättete Region- und Küstengrenzen,
 *                   Hervorhebung, Schummerung, Hochlagen, Kartenrand.
 *
 * ZWECK:   Nur der Shader-Text; Texturen und Uniforms baut faerbung.js. Auch die Grenzlinien entstehen hier:
 *          Sie liegen exakt auf der geglätteten Farbgrenze, folgen dem Relief von selbst und kosten keinen
 *          eigenen Draw-Call. (Erster Versuch mit LineSegments2-Ketten: bis zu einer Zelle neben der Farbgrenze.)
 * LIEFERT: RELIEF_VERTEX, RELIEF_FRAGMENT
 * REGEL:   Küste und Regionswahl rechnen GENAU wie hoehe.js (landAnteil, zelleAmPunkt) — sonst zeigt die Karte
 *          eine andere Region als die Auswahl trifft. Ableitungen (fwidth) nur in gleichförmigem Kontrollfluss
 *          und VOR discard.
 * WARUM so: Je Punkt zählen die vier umgebenden Zellmitten. Jede kennt ihren Abstand zur geglätteten Grenze
 *          ihrer Region (grenzketten.js). Für jede vorkommende Region wird dieser Abstand vorzeichenbehaftet
 *          bilinear gemischt (eigene +, fremde −); die größte gewinnt, null liegt genau auf der geglätteten Grenze.
 *          So sind Füllung und Linie scharf, treppenlos und deckungsgleich (Übergang 1–2 px über die Ableitung).
 *          Zell-Textur: r = Region (255 = keine), g = Grenzabstand, b = Geländeart, a = Küstenwert (Land > ½).
 */

export const RELIEF_VERTEX = /* glsl */ `
  varying vec3 vWelt;
  varying vec3 vNormale;
  void main() {
    vec4 welt = modelMatrix * vec4(position, 1.0);
    vWelt = welt.xyz;
    vNormale = normal; // das Relief wird nie gedreht → Modell- = Weltnormale
    gl_Position = projectionMatrix * viewMatrix * welt;
  }`;

export const RELIEF_FRAGMENT = /* glsl */ `
  uniform sampler2D uZellen, uRegionFarben, uGelaendeFarben;
  uniform float uModus, uMarkiert, uGewaehlt, uHellMarkiert, uHellGewaehlt, uRelief, uRandKm;
  uniform float uKuestenSchwelle, uKuestenLinie, uHochVon, uHochBis, uHochStaerke;
  uniform vec2 uGitter, uZelle, uWelt;
  uniform vec3 uSonne, uRandFarbe, uHochFarbe, uReichFarbe, uRegionFarbe, uAuswahlFarbe;
  uniform float uReichBreite, uReichDeckkraft, uRegionBreite, uRegionDeckkraft, uAuswahlBreite;
  varying vec3 vWelt;
  varying vec3 vNormale;

  vec3 hervorheben(vec3 f, float id) {
    if (id == uGewaehlt) return mix(f, vec3(1.0), uHellGewaehlt);
    if (id == uMarkiert) return mix(f, vec3(1.0), uHellMarkiert);
    return f;
  }
  vec3 regionFarbe(float id) { return hervorheben(texelFetch(uRegionFarben, ivec2(int(id), 0), 0).rgb, id); }
  /** Gewichte der kubischen B-Spline für die Zellen −1, 0, +1, +2 bei Lage t (Summe 1). */
  vec4 bspline(float t) {
    float t2 = t * t;
    float t3 = t2 * t;
    return vec4((1.0 - t) * (1.0 - t) * (1.0 - t), 3.0 * t3 - 6.0 * t2 + 4.0, -3.0 * t3 + 3.0 * t2 + 3.0 * t + 1.0, t3) / 6.0;
  }
  /** Deckung einer Linie der Breite b (px) im Abstand px von ihrer Mitte, mit 1 px weicher Kante. */
  float linie(float px, float b) { return 1.0 - smoothstep(0.5 * b - 0.5, 0.5 * b + 0.5, px); }

  void main() {
    vec2 g = (vWelt.xz + 0.5 * uWelt) / uZelle - 0.5; // Zellmitte (sx, sy) liegt auf ganzen Zahlen
    vec2 g0 = floor(g);
    vec2 t = g - g0;
    ivec2 c0 = ivec2(g0);
    float w[4] = float[4]((1.0 - t.x) * (1.0 - t.y), t.x * (1.0 - t.y), (1.0 - t.x) * t.y, t.x * t.y);
    ivec2 o[4] = ivec2[4](ivec2(0, 0), ivec2(1, 0), ivec2(0, 1), ivec2(1, 1));
    float id[4], grenze[4], land[4];
    float kueste = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 z = texelFetch(uZellen, clamp(c0 + o[i], ivec2(0), ivec2(uGitter) - 1), 0);
      id[i] = floor(z.r * 255.0 + 0.5);
      grenze[i] = z.g;
      land[i] = step(uKuestenSchwelle, z.a);
      kueste += w[i] * z.a;
    }

    // Mitgliedschaft je vorkommender Region (= hoehe.js mitgliedschaft): vorzeichenbehafteter Grenzabstand,
    // bilinear gemischt — null genau auf der geglätteten Grenze. b = stärkste Region, z2 = stärkste andere.
    float m[4];
    for (int i = 0; i < 4; i++) {
      float s = 0.0;
      for (int j = 0; j < 4; j++) s += (id[j] == id[i] ? 1.0 : -1.0) * w[j] * grenze[j] * land[j];
      m[i] = land[i] > 0.5 ? s : -1e9;
    }
    int b = 0;
    for (int i = 1; i < 4; i++) if (m[i] > m[b]) b = i;
    int z2 = b;
    float zweit = -1e9;
    for (int i = 0; i < 4; i++) if (id[i] != id[b] && m[i] > zweit) { zweit = m[i]; z2 = i; }
    // WARUM −m[b] ohne zweite Region: so ist d über Zellkanten hinweg stetig (sonst springt die Ableitung
    // an jeder Kante und zeichnet dort falsche Linienstücke).
    if (z2 == b) zweit = -m[b];
    float d = m[b] - zweit;                                        // 0 genau auf der Grenze
    float dBreite = max(length(vec2(dFdx(d), dFdy(d))), 1e-5);
    float grenzPx = d / dBreite;                                   // Abstand zur Grenze in Bildpunkten

    // Küste (= hoehe.js landAnteil): Abstand in Bildpunkten; Kante weich über Alpha-to-Coverage.
    float px = (kueste - uKuestenSchwelle) / max(fwidth(kueste), 1e-5);
    if (px < -0.5) discard;

    vec3 farbe;
    if (uModus < 0.5) {
      float mischen = z2 == b ? 0.0 : 0.5 * (1.0 - clamp(grenzPx, 0.0, 1.0));
      farbe = mix(regionFarbe(id[b]), regionFarbe(id[z2]), mischen);
    } else {
      // Gelände: kubische B-Spline über 4 × 4 Zellen — Landschaften gehen weich ineinander über, ohne die
      // Klötzchen einer Mischung aus nur 4 Zellen. Meerzellen zählen nicht mit.
      vec4 wx = bspline(t.x);
      vec4 wy = bspline(t.y);
      vec3 s = vec3(0.0);
      float ws = 0.0;
      for (int j = 0; j < 4; j++) {
        for (int i = 0; i < 4; i++) {
          vec4 z = texelFetch(uZellen, clamp(c0 + ivec2(i - 1, j - 1), ivec2(0), ivec2(uGitter) - 1), 0);
          float wi = wx[i] * wy[j] * step(uKuestenSchwelle, z.a);
          vec3 f = texelFetch(uGelaendeFarben, ivec2(int(floor(z.b * 255.0 + 0.5)), 0), 0).rgb;
          s += wi * hervorheben(f, floor(z.r * 255.0 + 0.5));
          ws += wi;
        }
      }
      farbe = s / max(ws, 1e-4);
    }
    farbe *= mix(uKuestenLinie, 1.0, smoothstep(0.5, 2.0, px)); // feine dunkle Küstenlinie

    // Schummerung: flaches Land bleibt genau in seiner Farbe, Hänge zur Sonne heller, abgewandte dunkler.
    // WARUM doppelte Verstärkung auf der Sonnenseite: dort ist der Spielraum (1 − Sonnenhöhe) viel kleiner.
    float licht = dot(normalize(vNormale), uSonne) - uSonne.y;
    farbe *= clamp(1.0 + licht * uRelief * (licht > 0.0 ? 2.0 : 1.0), 0.45, 1.5);
    // Hochlagen aufhellen (Fels/Schnee), damit Gebirge auch von fern als Gebirge lesbar sind.
    farbe = mix(farbe, uHochFarbe, smoothstep(uHochVon, uHochBis, vWelt.y) * uHochStaerke);

    // Grenzlinien genau auf der Farbgrenze: Auswahl hell, Reich kräftig dunkel, Region fein hell.
    // Das Reich steht im Alpha der Farbtabelle (faerbung.js setzeBesitz).
    if (z2 != b) {
      bool auswahl = (id[b] == uGewaehlt) != (id[z2] == uGewaehlt);
      float reichB = texelFetch(uRegionFarben, ivec2(int(id[b]), 0), 0).a;
      float reichZ = texelFetch(uRegionFarben, ivec2(int(id[z2]), 0), 0).a;
      if (auswahl) farbe = mix(farbe, uAuswahlFarbe, linie(grenzPx, uAuswahlBreite));
      else if (reichB != reichZ) farbe = mix(farbe, uReichFarbe, linie(grenzPx, uReichBreite) * uReichDeckkraft);
      else farbe = mix(farbe, uRegionFarbe, linie(grenzPx, uRegionBreite) * uRegionDeckkraft);
    }

    vec2 rand = 0.5 * uWelt - abs(vWelt.xz);
    farbe = mix(uRandFarbe, farbe, smoothstep(0.0, uRandKm, min(rand.x, rand.y)));
    gl_FragColor = vec4(farbe, clamp(px + 0.5, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;
