// What everything is made of, and how light falls on it. One small shader family draws the whole city in a single pass:
// light from the sky and from lamps comes from the light map (baked once by tools/bake.mjs), the sun is live and throws no shadows,
// and reflections come from a picture the scene takes of its own surroundings.
import * as THREE from 'three';

// c colour, t texture, k how much of its colour pattern shows, s metres per repeat, n bump, r roughness, m metal, e glow, j joints [width, height, offset per row, gap, tone] in metres
export const LOOK = {
  stone: { c: '#c6c3bd', t: 'plaster', s: 2.4, k: 0.85, n: 0.6, r: 0.74, j: [1.32, 0.46, 0.5, 0.012, 0.075], old: true }, trim: { c: '#dddbd6', t: 'plaster', s: 1.8, k: 0.5, n: 0.35, r: 0.62 }, render: { c: '#cfcdc8', t: 'plaster', s: 3, k: 0.7, n: 0.6, r: 0.85 },
  bronze: { c: '#26272a', r: 0.36, m: 0.6 }, brass: { c: '#c79a5b', r: 0.28, m: 1 }, copper: { c: '#c07a50', r: 0.24, m: 1 }, steel: { c: '#b9bec3', r: 0.34, m: 0.95 }, steelTop: { c: '#ced2d6', r: 0.2, m: 1 }, iron: { c: '#1d1f22', r: 0.5, m: 0.3 }, fin: { c: '#3d434b', r: 0.38, m: 0.7 },
  gravel: { c: '#a3a19c', t: 'asphalt', s: 2, n: 0.9, r: 0.95 }, solar: { c: '#1b2636', r: 0.12 },
  plinth: { c: '#c5c3be', t: 'paving', s: 2, n: 0.5, r: 0.6, j: [1.2, 0.6, 0.5, 0.008, 0.07] }, forecourt: { c: '#bcb7ae', t: 'paving', s: 2.2, n: 0.6, r: 0.72, j: [1.2, 0.6, 0.5, 0.01, 0.12] },
  pavement: { c: '#aeaaa3', t: 'paving', s: 2.6, n: 0.8, r: 0.85, j: [1, 1, 0, 0.012, 0.1] }, yard: { c: '#a19e98', t: 'paving', s: 3.4, n: 0.8, r: 0.88, j: [3, 3, 0, 0.018, 0.06] }, path: { c: '#c0b6a3', t: 'paving', s: 2, n: 0.7, r: 0.92 }, kerb: { c: '#b9b6b0', t: 'paving', s: 2, n: 0.6, r: 0.8 },
  asphalt: { c: '#5d5f62', t: 'asphalt', s: 3.6, n: 1, r: 0.9, wide: 0.5 }, paint: { c: '#dcdcd6', t: 'asphalt', s: 3.6, n: 0.7, r: 0.6 }, yellow: { c: '#d7a62c', t: 'asphalt', s: 3.6, n: 0.3, r: 0.6 },
  grass: { c: '#5c7637', t: 'grass', s: 2.4, n: 1, r: 0.95, wide: 0.75 }, soil: { c: '#3b3128', t: 'asphalt', s: 1.2, n: 1, r: 1 },
  deck: { c: '#a3764f', t: 'deck', s: 2.6, n: 1, r: 0.62 }, oakdeck: { c: '#b68a60', t: 'deck', s: 2.4, n: 1, r: 0.62 }, teak: { c: '#946640', t: 'oak', s: 1.4, n: 0.5, r: 0.55 }, wood: { c: '#a37a4e', t: 'oak', s: 1.2, n: 0.8, r: 0.7 }, walnut: { c: '#6d4730', t: 'oak', s: 1.6, n: 0.35, r: 0.4 },
  linen: { c: '#eae7e0', t: 'plaster', s: 0.7, k: 0.12, n: 0.6, r: 0.95 }, canvas: { c: '#f1eee7', t: 'plaster', s: 1.2, k: 0.25, n: 0.3, r: 0.9 }, canvasIn: { c: '#d8d0c2', r: 0.95, e: 0.1 }, towel: { c: '#2fb5a6', t: 'plaster', s: 0.6, k: 0.3, n: 0.8, r: 0.95 }, white: { c: '#efeeea', r: 0.42 },
  planter: { c: '#c9c6bf', t: 'plaster', s: 1.6, k: 0.6, n: 0.8, r: 0.8 }, rubber: { c: '#1a1b1d', r: 0.75 }, screen: { c: '#0d1014', r: 0.08 }, card: { c: '#b58c5e', t: 'plaster', s: 1, k: 0.5, n: 0.3, r: 0.9 }, tape: { c: '#cbb488', r: 0.4 }, bin: { c: '#4d6152', r: 0.5 }, bottle: { c: '#2f5a43', r: 0.1 },
  carblack: { c: '#0e1013', r: 0.12 }, carwhite: { c: '#e4e5e5', r: 0.14 }, cargrey: { c: '#6d7278', r: 0.16, m: 0.4 }, carblue: { c: '#1d3350', r: 0.13 }, carred: { c: '#7c1f1c', r: 0.13 }, taxi: { c: '#e0a01c', r: 0.16 }, carglass: { c: '#0b0f12', r: 0.04 }, tail: { c: '#8f1712', r: 0.2, e: 0.5 },
  carpet: { c: '#17564f', t: 'plaster', s: 0.5, k: 0.4, n: 1.2, r: 1 }, sign: { c: '#fff1dc', r: 0.4, e: 2.4, night: true }, lantern: { c: '#ffe7c4', r: 0.3, e: 1.3 },
  slatback: { c: '#2a221d', t: 'oak', s: 1.6, n: 0.3, r: 0.5 }, greenstone: { c: '#1c4840', t: 'plaster', s: 1.6, k: 0.2, n: 0.04, r: 0.14 },
  lamphead: { c: '#e9e7e2', r: 0.3, e: 5, night: true }, lamp: { c: '#fff3e0', r: 0.4, e: 5 }, strip: { c: '#ffe2b8', r: 0.4, e: 2.2 }, globe: { c: '#fff4e2', r: 0.25, e: 1.15 }, shade: { c: '#f6e6cd', r: 0.9, e: 0.95 }, signal: { c: '#35d8c4', r: 0.3, e: 0.95 }, daylight: { c: '#eef4f8', r: 1, e: 1.5, day: true }, sheer: { c: '#f3f3ef', r: 0.95, e: 0.42, day: true },
  marble: { c: '#d9d8d5', t: 'plaster', s: 3, k: 0.2, n: 0.02, r: 0.1, j: [1.2, 1.2, 0, 0.004, 0.03], v: ['#85888b', 0.42, 0.8] }, marbledesk: { c: '#e6e5e2', t: 'plaster', s: 1.6, k: 0.1, n: 0.05, r: 0.16, v: ['#8b8d90', 0.5, 1.5] }, quarry: { c: '#97999a', t: 'plaster', s: 1.6, k: 0.5, n: 0.3, r: 0.32, j: [0.4, 0.4, 0, 0.006, 0.08] }, bathtile: { c: '#c9cac8', t: 'plaster', s: 2, k: 0.25, n: 0.1, r: 0.2, j: [0.6, 0.6, 0, 0.004, 0.05] }, metro: { c: '#eeede8', r: 0.14, j: [0.2, 0.1, 0.5, 0.004, 0.05] },
  wall: { c: '#e2dfd9', t: 'plaster', s: 2.6, k: 0.16, n: 0.25, r: 0.92 }, ceiling: { c: '#eceae6', t: 'plaster', s: 3, k: 0.08, n: 0.15, r: 0.95 }, rug: { c: '#a9afb4', t: 'plaster', s: 0.5, k: 0.45, n: 1.6, r: 1 }, oakfloor: { c: '#a97c52', t: 'oak', s: 1.9, n: 0.6, r: 0.36 },
  sage: { c: '#7f9274', t: 'plaster', s: 0.5, k: 0.3, n: 0.7, r: 0.95 }, bluegrey: { c: '#7f8c9a', t: 'plaster', s: 0.5, k: 0.3, n: 0.7, r: 0.95 }, duvet: { c: '#f0eee9', t: 'plaster', s: 0.9, k: 0.1, n: 0.7, r: 0.95 }, shell: { c: '#22262c', r: 0.32 }, canvasbag: { c: '#b9b09d', t: 'plaster', s: 0.5, k: 0.5, n: 1, r: 1 },
  mirror: { c: '#dfe3e5', r: 0.02, m: 1 }, basin: { c: '#8fa5ab', r: 0.05 }, puddle: { c: '#8a8f8e', r: 0.02 }, crust: { c: '#b0713a', t: 'plaster', s: 0.3, n: 2, r: 0.8 }, egg: { c: '#d9b592', t: 'plaster', s: 0.25, k: 0.5, n: 0.25, r: 0.5 }, yolk: { c: '#eda92c', r: 0.3 }, tomato: { c: '#b8321f', r: 0.25 }, herb: { c: '#4d7034', r: 0.6 }, sauce: { c: '#c9742f', r: 0.2 }, jar: { c: '#8c6a45', r: 0.12 },
  art: { c: '#ffffff', r: 0.7, kind: 'ART' }, block: { c: '#d6d4cf', t: 'plaster', s: 3, k: 0.6, r: 0.85, kind: 'BLOCK' }, tower: { c: '#343a42', r: 0.35, kind: 'TOWER' }, water: { c: '#2a9fb0', r: 0.03, kind: 'WATER' },
};
export const PAINTED = ['plaster', 'asphalt', 'paving', 'grass', 'deck', 'oak'];
export const SKY_SCALE = 1.25, LAMP_SCALE = 2.5;    // what a full-bright light map pixel stands for (both stored as square roots)

const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D;
uniform vec3 uSun, uSunCol, uSkyCol, uHaze, uEye; uniform float uNight, uExposure, uMirror, uRaw;
uniform samplerCube uDay, uDark; uniform sampler2D uNoise; uniform sampler3D uFilm;
uniform vec3 uBoxLo, uBoxHi, uBoxAt; uniform float uInside, uLampGain;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 around(vec3 p, vec3 r, float rough) { // what a surface at p sees in direction r
  if (uInside > .5) { vec3 k = max((uBoxHi - p) / r, (uBoxLo - p) / r); r = p + r * min(min(k.x, k.y), k.z) - uBoxAt; }
  float lod = rough * 5.5;
  vec3 c = uNight < .99 ? textureLod(uDay, r, lod).rgb : vec3(0.); if (uNight > .01) c = mix(c, textureLod(uDark, r, lod).rgb, uNight);
  return c * uMirror;
}
vec2 split(float rough, float nv) { vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return vec2(-1.04, 1.04) * a + r.zw; }
float glint(vec3 n, vec3 v, float rough) { vec3 h = normalize(uSun + v); float a = max(rough * rough, .004), d = dot(n, h) * dot(n, h) * (a * a - 1.) + 1., l = max(dot(uSun, h), .1); return a * a / (4. * 3.1416 * d * d * l * l * (rough + .5)); }
vec3 film(vec3 c) { return textureLod(uFilm, (log2(max(c * uExposure, 1e-10)) + 12.47393) / 16.5 * (47. / 48.) + .5 / 48., 0.).rgb; } // filmCube, looked up
out vec4 outCol;
void finish(vec3 c, vec3 p, float alpha) {
  if (uRaw > .5) { outCol = vec4(min(c, 60.), 1.); return; } // the scene photographing itself for its reflections
  c = film(c); if (uInside < 1.5) { float d = max(0., distance(p, uEye) - 24.); float h = 1. - exp(-d * d * mix(.00011, .00006, uNight)); c = mix(c, uHaze, h * .88); } // distance dissolves into the backdrop
  outCol = vec4(c * alpha, alpha);
}`;

const VERT = /* glsl */`
in vec2 tuv, luv; in float lift; uniform float uOpen; out vec3 vP, vN; out vec2 vT, vL; invariant gl_Position;
void main() { vec3 p = position; p.y += lift * uOpen * .85; vP = p; vN = normal; vT = tuv; vL = luv; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;

const SURFACE = /* glsl */`
in vec3 vP, vN; in vec2 vT, vL;
uniform sampler2D uTex, uBump, uSkyMap, uLampMap; uniform vec3 uCol; uniform vec4 uMat; uniform vec4 uJoint; uniform vec3 uMore; uniform vec4 uVein; uniform float uGrain; // uMat: repeats per metre, bump, roughness, metal; uMore: tone, glow, pattern strength or wide variation
void main() {
  vec3 n = normalize(vN), g = n, v = normalize(uEye - vP), col = uCol, glow = vec3(0.); float rough = uMat.z, metal = uMat.w, sunny = 1., shine = 1.;
  vec3 sky = texture(uSkyMap, vL).rgb, lamp = texture(uLampMap, vL).rgb; sky *= sky * ${SKY_SCALE}; lamp *= lamp * ${LAMP_SCALE} * uLampGain; if (uInside < .5) sky = sky * .78 + .22; // no corner outside goes black
#ifdef TEXTURED
  vec2 t = vT * uMat.x; vec3 tex = texture(uTex, t).rgb * 2.; float wide = 1.;
  #ifndef WIDE
    tex = mix(vec3(1.), tex, uMore.z);
  #endif
  #ifdef WIDE
    vec3 far = texture(uTex, t * .13 + .37).rgb * 2.; tex = mix(tex, tex * far, uMore.z); wide = .78 + .44 * vnoise(vT * .09) + .12 * (vnoise(vT * .7) - .5);
  #endif
  col *= tex * wide; rough = clamp(rough * mix(1.25, .75, clamp(lum(tex) * .5, 0., 1.)), .03, 1.);
  vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 d1 = dFdx(vT), d2 = dFdy(vT); float det = d1.x * d2.y - d1.y * d2.x;
  vec3 b = texture(uBump, t).xyz * 2. - 1.; vec3 T = (dp1 * d2.y - dp2 * d1.y) * sign(det), B = (dp2 * d1.x - dp1 * d2.x) * sign(det); float q = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  n = normalize(n * b.z + (T * b.x + B * b.y) * q * uMat.y);
#endif
#ifdef VEINS
  { vec2 q = vT * uGrain; float a = vnoise(q * .9) * 2.2 + vnoise(q * 2.3) * .8, w = fwidth(q.x) + fwidth(q.y); float one = abs(vnoise(q * vec2(.8, 1.3) + a) - .5), two = abs(vnoise(q * vec2(2.1, 1.6) - a * 1.4) - .5);
    col = mix(col, uVein.rgb, uVein.a * (smoothstep(.055 + w, 0., one) * .85 + smoothstep(.03 + w, 0., two) * .45)); col *= .94 + .12 * vnoise(q * .6 + 5.); }
#endif
#ifdef OLD
  { float run = vnoise(vec2(vT.x * 2.6, vT.y * .22)) * .6 + vnoise(vec2(vT.x * 8., vT.y * .35)) * .4; col *= mix(vec3(1.05, 1.045, 1.03), vec3(.80, .795, .78), smoothstep(.35, .85, run) * .75); } // rain has run down it for years
#endif
#ifdef JOINTS
  { vec2 q = vT / uJoint.xy; q.x += mod(floor(q.y), 2.) * uJoint.z; vec2 f = fract(q), w = fwidth(vT) + 1e-5, d = min(f, 1. - f) * uJoint.xy; vec2 e = (1. - smoothstep(vec2(uJoint.w * .5), uJoint.w * .5 + w, d)) * min(vec2(1.), uJoint.w / w * 1.6);
    float gap = max(e.x, e.y), tone = hash(floor(q) + 7.); col *= 1. + (tone - .5) * 2. * uMore.x; col = mix(col, col * .42, gap * .85); rough = mix(rough * (.9 + .2 * tone), .95, gap); shine = 1. - gap * .7; }
#endif
#ifdef ART
  { vec2 a = fract(vT); float s = floor(vT.x) * 3.7; col = mix(vec3(.80, .77, .71), vec3(.62, .60, .56), step(.5 + .2 * sin(a.x * 4. + s), a.y));
    float d = length((a - vec2(.5 + .16 * sin(s), .56)) * vec2(1., 1.35)); col = mix(col, vec3(.13, .30, .28), smoothstep(.232, .228, d)); col = mix(col, vec3(.70, .47, .30), smoothstep(.006, .0, abs(a.y - .3 - .12 * sin(a.x * 5. + s)) - .035)); col = mix(vec3(.86), col, step(.07, min(min(a.x, 1. - a.x), min(a.y, 1. - a.y)))); }
#endif
#if defined(BLOCK) || defined(TOWER)
  { // Windows cut into the wall: the ray is followed into the recess, so jambs, sills and panes shift as the camera moves
  #ifdef BLOCK
    { float b = hash(vec2(floor(vT.x / 64.), 11.)); vec3 made = b < .34 ? vec3(.36, .205, .155) : b < .5 ? vec3(.50, .42, .33) : b < .62 ? vec3(.34, .33, .32) : vec3(.70, .69, .665); // brick, buff brick, dark render, pale stone
      vec2 q = vT * vec2(1.2, 1.1) * 3.333 / vec2(.44, .15), w = fwidth(q); q.x += mod(floor(q.y), 2.) * .5; float seen = 1. - smoothstep(.25, .9, max(w.x, w.y)); vec2 f = abs(fract(q) - .5); float gap = max(smoothstep(.5 - .03 - w.x, .5, f.x), smoothstep(.5 - .07 - w.y, .5, f.y));
      if (b < .5) made *= mix(1., (.82 + .36 * hash(floor(q))) * mix(1., .72, gap), seen); col = made * (.88 + .24 * vnoise(vT * vec2(.9, .25))); }
  #endif
    vec3 T = normalize(vec3(g.z, 0., -g.x)); vec2 unit = vec2(1.2, 1.1), w = fwidth(vT) + 1e-5, cell = floor(vT), f = fract(vT); float shop = step(cell.y, .5), near = 1. - smoothstep(.12, .45, max(w.x, w.y));
  #ifdef BLOCK
    #define REACH .06
    vec4 win = mix(vec4(.2, .2, .8, .8), vec4(.06, .05, .94, .86), shop); float deep = .13;
  #else
    #define REACH .3
    vec4 win = vec4(.028, .03, .972, .97); float deep = .035;
  #endif
    vec3 d = vec3(dot(-v, T), -v.y, dot(v, g)); vec2 h = f + d.xy / max(d.z, .08) * deep / unit * near; vec4 e = vec4(w, w);
    vec4 a = clamp(vec4(f - win.xy, win.zw - f) / e + .5, 0., 1.), b = clamp(vec4(h - win.xy, win.zw - h) / e + .5, 0., 1.); float hole = a.x * a.y * a.z * a.w, pane = hole * b.x * b.y * b.z * b.w;
    vec3 jamb = col * (h.y < win.y ? 1.05 : h.y > win.w ? .34 : .58); float bar = 0.; vec2 k = (h - win.xy) / (win.zw - win.xy), bw = w / (win.zw - win.xy);
  #ifdef BLOCK
    bar = max(clamp((.022 - abs(k.x - .5)) / bw.x + .5, 0., 1.), clamp((.016 - abs(k.y - .7)) / bw.y + .5, 0., 1.)); bar = max(bar, 1. - clamp(min(min(k.x, 1. - k.x) / bw.x, min(k.y, 1. - k.y) / bw.y) - .03 / max(bw.x, bw.y) + .5, 0., 1.)) * mix(.35, 1., near);
  #endif
    float id = hash(cell), id2 = hash(cell + 31.), lit = step(.68, id) * (1. - shop * .0), blind = step(1. - .42 * step(.45, id2) * fract(id2 * 7.), k.y);
    vec3 room = mix(vec3(.014, .016, .018), vec3(.30, .29, .27) * sky * uSkyCol, blind * .55 * (1. - uNight)); if (shop > .5) room += vec3(.10, .085, .065) * (1. - uNight) * (.5 + id);
    vec3 nightly = mix(vec3(1., .66, .36), vec3(.85, .9, 1.), step(.86, id2)) * (.35 + .5 * id2) * (.75 + .5 * k.y) * mix(1., .55, blind) * (.8 + .2 * sin(k.x * 40.) * step(k.x, .24)); room += nightly * max(lit, shop * .7) * uNight * 1.15;
    vec3 pn = normalize(g + vec3(id - .5, (id2 - .5) * .6, id2 - .5) * .012 + vec3(0., sin(k.x * 5. + id * 6.) * .003, 0.)), r = reflect(-v, pn); r.y = abs(r.y) * .8 + .03; float fr = .045 + .955 * pow(1. - clamp(dot(v, pn), 0., 1.), 5.);
  #ifdef TOWER
    fr = max(fr, .11); vec3 tint = vec3(.66, .80, .95);
  #else
    vec3 tint = vec3(1.);
  #endif
    float seen = clamp(lum(sky) * 1.4, .15, 1.); vec3 glassCol = room + around(vP, r, REACH) * fr * tint * seen; glassCol += uSunCol * glint(pn, v, .12) * fr * step(.5, pane) * .25;
    glow = glassCol * pane * (1. - bar); col = mix(col, jamb, hole - pane); col = mix(col, vec3(.02, .021, .024), bar * pane); col *= 1. - pane * (1. - bar); shine = 1. - hole; sunny = 1. - (hole - pane) * .55;
  }
#endif
#ifdef WATER
  { // a tiled basin seen through ripples
    vec2 p = vT; float a = vnoise(p * 1.1) + .5 * vnoise(p * 2.7 + 9.), ax = vnoise((p + vec2(.06, 0.)) * 1.1) + .5 * vnoise((p + vec2(.06, 0.)) * 2.7 + 9.), ay = vnoise((p + vec2(0., .06)) * 1.1) + .5 * vnoise((p + vec2(0., .06)) * 2.7 + 9.);
    vec2 s = vec2(ax - a, ay - a) / .06; n = normalize(vec3(-s.x * .05, 1., s.y * .05)); vec3 in_ = refract(-v, n, .75); vec2 fl = p + vec2(in_.x, -in_.z) / max(-in_.y, .2) * 1.35; vec2 q = abs(fract(fl / .3) - .5), w = fwidth(fl / .3); float line = 1. - smoothstep(0., 1., (.5 - max(q.x, q.y)) / (max(w.x, w.y) + .05));
    float c1 = abs(vnoise(fl * 1.6 + a) - .5), c2 = abs(vnoise(fl * 2.3 - a + 4.) - .5); float ca = pow(1. - min(1., min(c1, c2) * 5.), 3.); col = vec3(.10, .47, .53) * (1. - line * .22) * mix(1., .8, smoothstep(2., 10., abs(fl.y))); sunny = .55 + ca * 1.3; }
#endif
  float nl = max(dot(n, uSun), 0.) * smoothstep(-.02, .12, dot(g, uSun)), sh = uInside < .5 ? 1. : 0.; vec3 sun = uSunCol * nl * sh * sunny;
  vec3 soft = sky * (uSkyCol * (.92 + .08 * n.y) + uSunCol * .085), all = soft + lamp + sun;
  float nv = clamp(dot(n, v), .02, 1.); vec3 f0 = mix(vec3(.04), col, metal); vec2 ab = split(rough, nv); vec3 spec = f0 * ab.x + ab.y;
  float open = clamp(lum(sky * mix(1., .0, uNight) + lamp) * 1.5 + .12, 0., 1.); vec3 mir = around(vP, reflect(-v, n), rough) * open;
#ifdef WATER
  spec = vec3(.02 + .98 * pow(1. - nv, 5.));
#endif
  vec3 c = col * (1. - metal) * all + (mir * spec + uSunCol * nl * sh * glint(n, v, max(rough, .08)) * spec) * shine + glow;
#ifdef GLOWS
  c += uCol * uMore.y;
#endif
#ifdef NIGHTLAMP
  c += uCol * uMore.y * (uNight - 1.);
#endif
#ifdef DAYLAMP
  c += uCol * uMore.y * uNight * -.97;
#endif
  if (uMirror < .5) c += col * metal * .7 * all; // in the scene's picture of itself metal has nothing to mirror yet
  finish(c, vP, 1.);
}`;

const ROOM_VERT = /* glsl */`
in vec2 tuv; in float room, lift; uniform float uOpen; uniform vec3 uRooms[108]; out vec3 vP, vN; out vec2 vT; flat out vec3 vGlow; flat out float vId; invariant gl_Position;
void main() { vec3 p = position; p.y += lift * uOpen * .85; vP = p; vN = normal; vT = tuv; vGlow = uRooms[int(room + .5)]; vId = room; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const ROOM = /* glsl */`
in vec3 vP, vN; in vec2 vT; flat in vec3 vGlow; flat in float vId; uniform float uFade;
void main() { // a furnished room behind every pane, worked out per pixel: walls, floor, bed, lamp, curtains
  vec3 v = normalize(uEye - vP), T = normalize(vec3(vN.z, 0., -vN.x)), d = vec3(dot(-v, T), -v.y, max(dot(v, vN), .02)); vec3 size = vec3(1.06, .66, 1.15); vec2 w = fwidth(vT) + 1e-5;
  float id = hash(vec2(vId, 3.)), id2 = hash(vec2(vId, 9.)), flip = step(.5, id2); vec3 o = vec3(vT, 0.), k = (mix(vec3(0.), size, step(0., d)) - o) / d; float t = min(min(k.x, k.y), k.z); vec3 p = o + d * t, al;
  if (t == k.z) { al = vec3(.60, .57, .52); float bx = mix(p.x, size.x - p.x, flip); if (p.y < .27 && bx > .34 && bx < .98) al = vec3(.20, .24, .28) * (.8 + .4 * step(.5, fract(bx * 14.))); else if (p.y > .34 && p.y < .52 && bx > .5 && bx < .82) al = mix(vec3(.75, .72, .66), vec3(.15, .3, .3), step(.43, p.y)); if (bx < .24 && p.y < .58) al = vec3(.24, .15, .10); }
  else if (t == k.y) al = d.y < 0. ? vec3(.36, .25, .17) : vec3(.72); else al = vec3(.62, .59, .54);
  float tb = (.15 - o.y) / d.y; if (d.y < 0. && tb < t) { vec3 q = o + d * tb; float bx = mix(q.x, size.x - q.x, flip); if (bx > .38 && bx < .94 && q.z > .42) { p = q; t = tb; al = q.z > .95 ? vec3(.92) : q.z > .55 ? vec3(.80, .78, .75) : vec3(.42, .50, .42); } }
  vec3 lampAt = vec3(size.x * .5, size.y * .93, .55); float ld = length((p - lampAt) * vec3(1., 1.2, 1.)), day = exp(-p.z * 2.4) * .34; vec2 bl = vec2(mix(.28, size.x - .28, flip), .24); vec3 bq = vec3(bl, size.z - .1) - p;
  vec3 c = al * (vGlow * (.5 + .34 / (.22 + ld * ld * 2.)) + vGlow * .05 / (.02 + dot(bq, bq)) + day * uSkyCol * .6);
  // curtains just behind the pane: one side drawn part-way, its folds lit from the room
  vec2 cp = vT + d.xy / d.z * .05; float wide = size.x * (.2 + .34 * id), side = step(.5, hash(vec2(vId, 17.))), cx = mix(cp.x, size.x - cp.x, side), thin = size.x - cx, cover = max(clamp((wide - cx) / w.x + .5, 0., 1.), clamp((.09 - thin) / w.x + .5, 0., 1.));
  float fold = .74 + .26 * sin(cx * 95. + sin(cx * 21.) * 1.6); float sh = max(dot(vN, uSun), 0.); vec3 cloth = vec3(.82, .79, .73) * fold * (vGlow * (.95 + .3 * cp.y) + uSkyCol * .20 + uSunCol * sh * .22); c = mix(c, cloth, cover);
  c *= .55 + .45 * smoothstep(0., .07, size.y - vT.y) * smoothstep(0., .04, min(vT.x, size.x - vT.x));  // the reveal shades the edge of the pane
  vec3 pn = normalize(vN + vec3(id - .5, id2 - .5, id2 - .5) * .02), r = reflect(-v, pn); float fr = .05 + .95 * pow(1. - clamp(dot(v, pn), 0., 1.), 5.); c += around(vP, r, .02) * fr + uSunCol * glint(pn, v, .1) * fr * sh * .2;
  finish(c, vP, uFade);
}`;

const GLASS = /* glsl */`
in vec3 vP, vN; uniform float uTint;
void main() { vec3 v = normalize(uEye - vP), n = normalize(vN) * (gl_FrontFacing ? 1. : -1.); float fr = min(1., .055 + .945 * pow(1. - clamp(dot(v, n), 0., 1.), 5.)); vec3 c = film(around(vP, reflect(-v, n), .02) * fr * (uInside > .5 ? .8 : 1.)); float a = clamp(fr * .9 + uTint, 0., 1.); outCol = vec4(c * .9, a); }`;
const GLASS_VERT = 'out vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';

const LEAF_VERT = /* glsl */`
in float ao; out vec3 vP, vN; out vec2 vT; out float vAo; flat out float vTone;
void main() { vec4 p = instanceMatrix * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(instanceMatrix) * normal); vT = uv; vAo = ao; vTone = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .71); gl_Position = projectionMatrix * viewMatrix * p; }`;
const LEAF = /* glsl */`
in vec3 vP, vN; in vec2 vT; in float vAo; flat in float vTone; uniform sampler2D uTex; uniform float uGloom;
void main() { vec4 tx = texture(uTex, vT); vec2 s = fwidth(vT) * 1024.; float mip = max(0., log2(max(s.x, s.y))), a = tx.a * (1. + mip * .22); a = clamp((a - .5) / max(fwidth(a), 1e-4) + .5, 0., 1.); if (a < .5) discard;
  vec3 n = normalize(vN), v = normalize(uEye - vP), col = tx.rgb / max(tx.a, .3) * mix(vec3(1.02, 1.04, .88), vec3(.86, .98, .92), vTone); float nl = dot(n, uSun), sh = uInside < .5 ? step(.5, uGloom) : 0.;
  float through = pow(clamp(dot(-v, uSun), 0., 1.), 3.) * .5 + .18; vec3 sun = uSunCol * sh * (max(nl * .8 + .2, 0.) + through * vec3(.75, 1., .25)) * mix(.45, 1., vAo);
  vec3 c = col * (sun + (uSkyCol * (.62 + .38 * n.y) + uSunCol * .07) * (.15 + vAo) * uGloom + (uInside > .5 ? vec3(.62, .58, .52) * vAo : vec3(0.))) + uSunCol * sh * glint(n, v, .5) * .03 * vAo;
  finish(c, vP, 1.); }`;

const SKY = /* glsl */`
in vec3 vDir; uniform float uPlain;
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
void main() { vec3 d = normalize(vDir); float up = max(d.y, 0.); vec2 q = d.xz / (up + .16); float c = fbm(q * 1.1 + 3.), c2 = fbm(q * 2.6 + c * 1.5); float cloud = smoothstep(.36, .72, c * .65 + c2 * .35);
  if (uRaw > .5) { vec3 day = mix(vec3(.62, .70, .82), vec3(1.15), cloud) * mix(1.05, .85, up); day += uSunCol * pow(max(dot(d, uSun), 0.), 24.) * .5; vec3 dark = vec3(.012, .016, .030) * (1.4 - up); outCol = vec4(mix(day, dark, uNight) * (d.y < 0. ? .35 : 1.), 1.); return; }
  float fade = smoothstep(.0, .22, up); vec3 day = uHaze * mix(vec3(1.), mix(vec3(.70, .83, .97), vec3(1.03), cloud), fade), dark = uHaze * mix(vec3(1.), mix(vec3(.62, .68, .86), vec3(.80, .84, .95), cloud), fade); outCol = vec4(mix(day, dark, uNight), 1.); }`;
const SKY_VERT = 'out vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }';

const THREAD_VERT = /* glsl */`
in vec4 to; in vec2 side; uniform vec2 uPixel; uniform float uWide, uOpen; out float vA; out vec2 vS;
void main() { vec4 a = projectionMatrix * viewMatrix * vec4(0., 14.6 + uOpen * 7.65, 0., 1.), b = projectionMatrix * viewMatrix * vec4(to.x, to.y + to.w * uOpen * .85, to.z, 1.); vec4 p = mix(a, b, side.x); vec2 dir = normalize((b.xy / b.w - a.xy / a.w) / uPixel + 1e-6), n = vec2(-dir.y, dir.x);
  float want = uWide * projectionMatrix[1][1] / p.w / uPixel.y, px = max(want, 1.5); vA = min(1., want / 1.5); vS = side; p.xy += n * uPixel * px * side.y * p.w; gl_Position = p; }`;
const THREAD = 'in float vA; in vec2 vS; uniform float uThreads; void main() { float a = vA * uThreads * (1. - vS.y * vS.y * .6); vec3 c = mix(vec3(.10, .86, .77), vec3(.75, 1., .96), (1. - abs(vS.y)) * .45); outCol = vec4(c * a, a); }';
const GLOW_VERT = /* glsl */`in vec3 at; in vec4 tone; in vec2 corner; out vec2 vC; out vec4 vTone; uniform float uOpen; void main() { vC = corner; vTone = tone; vec3 p = at; if (tone.a < 0.) p.y += uOpen * 7.65; vec4 q = viewMatrix * vec4(p, 1.); q.xyz += vec3(corner * abs(tone.a), 0.) - normalize(q.xyz) * .7; gl_Position = projectionMatrix * q; }`;
const GLOW = 'in vec2 vC; in vec4 vTone; uniform float uThreads; void main() { float r = length(vC), f = pow(max(0., 1. - r), 2.6); float k = vTone.a < 0. ? mix(.22, .62, uNight) : uNight * .55; outCol = vec4(vTone.rgb * f * k, 0.); }';
const CORE_VERT = 'out vec3 vP, vN; uniform float uOpen; void main() { vP = position + vec3(0., uOpen * 7.65, 0.); vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }';
const CORE = 'in vec3 vP, vN; uniform vec3 uCol; void main() { vec3 n = normalize(vN), v = normalize(uEye - vP); float nv = clamp(dot(n, v), 0., 1.); vec3 c = uCol * (.52 + .5 * nv) * mix(1., .9, uNight) + around(vP, reflect(-v, n), .12) * (.05 + .95 * pow(1. - nv, 5.)) * .7 + uSunCol * max(dot(n, uSun), 0.) * .10 * uCol; finish(c, vP, 1.); }';

/** AgX, with a little more contrast: how light becomes a screen colour, worked out once for a cube of 48 steps a side */
function filmCube() {
  const N = 48, out = new Uint8Array(N ** 3 * 4), c = new THREE.Vector3(), by = (...m) => new THREE.Matrix3().fromArray(m), each = (f) => c.set(f(c.x), f(c.y), f(c.z));
  const wide = by(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956), into = by(.856627153, .137318973, .111898212, .0951212405, .761241991, .0767994186, .0482516061, .101439036, .811302368);
  const back = by(1.1271005818, -.1413297634, -.1413297634, -.1106066431, 1.1578237022, -.1106066431, -.0164939387, -.0164939387, 1.2519364065), narrow = by(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187);
  const light = (i) => 2 ** (i / (N - 1) * 16.5 - 12.47393), clamp = (x) => Math.max(0, Math.min(1, x));
  for (let b = 0, o = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    c.set(light(r), light(g), light(b)).applyMatrix3(wide).applyMatrix3(into);
    each((x) => { x = clamp((Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5); const x2 = x * x, x4 = x2 * x2; return Math.max(0, 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232) ** 1.22; });
    const grey = c.x * .2126 + c.y * .7152 + c.z * .0722; each((x) => (grey + (x - grey) * 1.2) * 1.06);
    c.applyMatrix3(back); each((x) => Math.max(x, 0) ** 2.2); c.applyMatrix3(narrow); each((x) => { x = clamp(x); return x < .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055; });
    out.set([c.x * 255 + .5, c.y * 255 + .5, c.z * 255 + .5, 255], o); o += 4;
  }
  return Object.assign(new THREE.Data3DTexture(out, N, N, N), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
}
/** Random greys, one per step of vnoise */
function noiseSheet() {
  let x = 7; const dots = Uint8Array.from({ length: 256 * 256 }, () => ((x = Math.imul(x, 1664525) + 1013904223 | 0) >>> 24));
  return Object.assign(new THREE.DataTexture(dots, 256, 256, THREE.RedFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
}

/** Everything the shaders share; live.js writes these every frame. */
export const shared = Object.fromEntries(Object.entries({
  uSun: new THREE.Vector3(0.6, 0.5, 0.5), uSunCol: new THREE.Vector3(3, 3, 3), uSkyCol: new THREE.Vector3(1, 1, 1), uHaze: new THREE.Vector3(0.9, 0.9, 0.9), uEye: new THREE.Vector3(), uNight: 0, uExposure: 1, uMirror: 1, uRaw: 0, uOpen: 0, uThreads: 0, uPixel: new THREE.Vector2(0.001, 0.001),
  uNoise: noiseSheet(), uFilm: filmCube(), uRooms: new Float32Array(324), uSkyMap: null, uLampMap: null, uDay: null, uDark: null,
}).map(([k, value]) => [k, { value }]));

/** Places with their own reflections: 'out' is the street, the rest are the rooms. */
export const ZONES = {
  '': { uInside: { value: 0 } }, '@lobby': { uInside: { value: 1 } }, '@kitchen': { uInside: { value: 1 } }, '@316': { uInside: { value: 2 } },
};
for (const z of Object.values(ZONES)) Object.assign(z, { uDay: { value: null }, uDark: { value: null }, uBoxLo: { value: new THREE.Vector3(-1, -1, -1) }, uBoxHi: { value: new THREE.Vector3(1, 1, 1) }, uBoxAt: { value: new THREE.Vector3() }, uLampGain: { value: 1 } });

const make = (vertexShader, body, uniforms, zone, defines = {}, more = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader: COMMON + body, uniforms: { ...shared, ...ZONES[zone], ...uniforms }, defines, ...more });

/** @param {string} name 'material' or 'material@zone' */
export function surface(name, textures) {
  const [key, z] = name.split('@'), L = LOOK[key], zone = z ? '@' + z : ''; if (!L) throw new Error(`No look for ${key}`);
  const defines = {}, j = L.j ?? [1, 1, 0, 0, 0];
  if (L.t && !L.kind) defines.TEXTURED = ''; if (L.wide) defines.WIDE = ''; if (L.j) defines.JOINTS = ''; if (L.v) defines.VEINS = ''; if (L.old) defines.OLD = ''; if (L.kind) defines[L.kind] = ''; if (L.e) defines.GLOWS = ''; if (L.night) defines.NIGHTLAMP = ''; if (L.day) defines.DAYLAMP = '';
  return make(VERT, SURFACE, { uTex: { value: textures[L.t]?.map ?? null }, uBump: { value: textures[L.t]?.bump ?? null }, uCol: { value: new THREE.Color(L.c) }, uMat: { value: new THREE.Vector4(1 / (L.s ?? 1), L.n ?? 0, L.r ?? 0.8, L.m ?? 0) }, uJoint: { value: new THREE.Vector4(j[0], j[1], j[2], j[3]) }, uMore: { value: new THREE.Vector3(j[4], L.e ?? 0, L.wide ?? L.k ?? 1) }, uVein: { value: L.v ? new THREE.Vector4(...new THREE.Color(L.v[0]).toArray(), L.v[1]) : new THREE.Vector4() }, uGrain: { value: L.v?.[2] ?? 1 } }, zone, defines);
}
export const windowsLook = () => make(ROOM_VERT, ROOM, { uFade: { value: 1 } }, '');
export const glassLook = (zone, tint = 0.04) => make(GLASS_VERT, GLASS, { uTint: { value: tint } }, zone, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
export const leafLook = (sheet, indoor, zone = '') => make(LEAF_VERT, LEAF, { uTex: { value: sheet }, uGloom: { value: indoor ? 0.25 : 0.95 } }, zone, {}, { side: THREE.DoubleSide });
export const skyLook = () => make(SKY_VERT, SKY, { uPlain: { value: 0 } }, '', {}, { side: THREE.BackSide, depthWrite: false });
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export const threadLook = () => make(THREAD_VERT, THREAD, { uWide: { value: 0.016 } }, '', {}, { ...ADD, side: THREE.DoubleSide });
export const glowLook = () => make(GLOW_VERT, GLOW, {}, '', {}, ADD);
export const coreLook = () => make(CORE_VERT, CORE, { uCol: { value: new THREE.Color('#46dccb') } }, '');
// The robot moves, so it has no light map: it is lit by the room around it (the room's own picture), a window on its left and a warm lamp
const ROBOT_VERT = /* glsl */`
in vec4 paint; in vec2 more; out vec3 vP, vN; out vec4 vPaint; out vec2 vMore;
void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; vPaint = paint; vMore = more; gl_Position = projectionMatrix * viewMatrix * p; }`;
const ROBOT = /* glsl */`
in vec3 vP, vN; in vec4 vPaint; in vec2 vMore; uniform float uFocus; uniform vec3 uHeart;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP), col = vPaint.rgb, r = reflect(-v, n); float rough = vPaint.a, metal = vMore.x, nv = clamp(dot(n, v), .02, 1.);
  vec3 d = uHeart - vP; float near = max(dot(n, normalize(d)), 0.) * min(1., .012 / dot(d, d)), open = 1. - .6 * near; // the chest keeps light off the insides of the arms
  float key = max(dot(n, normalize(vec3(-.62, .52, .6))) * .8 + .2, 0.), warm = max(dot(n, normalize(vec3(.7, .65, .1))), 0.), day = 1. - uNight;
  vec3 all = around(vP, n, 1.25) * 1.05 * mix(.62, 1.1, n.y * .5 + .5) + vec3(.92, .97, 1.) * key * mix(.16, .5, day) + vec3(1., .82, .62) * warm * .2; all *= open;
  vec2 ab = split(rough, nv); vec3 spec = mix(vec3(.04), col, metal) * ab.x + ab.y;
  vec3 h = normalize(normalize(vec3(-.62, .52, .6)) + v); float shine = pow(max(dot(n, h), 0.), mix(220., 8., rough)) * mix(1.4, .05, rough);
  vec3 c = col * (1. - metal) * all + around(vP, r, rough) * spec * open + spec * shine * day + col * vMore.y + vec3(.10, .80, .70) * uFocus * pow(1. - nv, 2.5) * .55;
  finish(c, vP, 1.);
}`;
export const robotLook = (heart) => make(ROBOT_VERT, ROBOT, { uFocus: { value: 0 }, uHeart: { value: heart } }, '@lobby');
/** Depth alone */
export const depthLook = () => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, colorWrite: false, uniforms: shared,
  vertexShader: 'in float lift; uniform float uOpen; invariant gl_Position; void main() { vec3 p = position; p.y += lift * uOpen * .85; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'void main() {}' });
