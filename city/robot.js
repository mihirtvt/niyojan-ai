// Manas at the front desk: a robot with six arms, each holding the tool of one department. It is not part of the baked city:
// its arms are placed anew for every place on the route (`pose`), so scrolling is what moves it. Modelled in metres, facing +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft, softBox } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const PAINT = { // colour, roughness, metal, glow
  shell: ['#eceded', 0.2, 0, 0], joint: ['#24272b', 0.34, 0.5, 0], glass: ['#06090b', 0.05, 0, 0], brass: ['#c79a5b', 0.24, 1, 0], light: ['#3fe0cd', 0.3, 0, 1.5], steel: ['#c4c9cd', 0.22, 1, 0],
  towel: ['#f3f2ee', 0.95, 0, 0], teal: ['#2a9d90', 0.9, 0, 0], card: ['#b98f61', 0.9, 0, 0], tape: ['#dcc79a', 0.45, 0, 0], ink: ['#16181b', 0.4, 0, 0], key: ['#0f5f57', 0.3, 0, 0], bar: ['#2fb9a9', 0.4, 0, 0.7], paper: ['#dfe9e8', 0.4, 0, 0.35],
};

/** Collects painted shapes and merges them into one geometry. */
class Clay {
  constructor() { this.parts = []; }
  add(paint, geo, at) {
    const g = geo.index ? geo : mergeVerticesless(geo), [hex, rough, metal, glow] = PAINT[paint], c = new THREE.Color(hex), n = g.attributes.position.count, out = new THREE.BufferGeometry();
    out.setAttribute('position', g.attributes.position.clone()); out.setAttribute('normal', g.attributes.normal.clone()); out.setIndex(g.index.clone());
    out.setAttribute('paint', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b, rough]).flat(), 4)); out.setAttribute('more', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [metal, glow]).flat(), 2));
    this.parts.push(at ? out.applyMatrix4(at) : out); return this;
  }
  put(paint, geo, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(paint, geo, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); }
  done() { return mergeGeometries(this.parts); }
}
const mergeVerticesless = (g) => { g.setIndex([...Array(g.attributes.position.count).keys()]); return g; };
const upright = (rings, o) => loft(rings, { sub: 3, ...o }).rotateX(-Math.PI / 2);   // a loft that rises along y; its ring depth faces -z
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 10).translate(0, l / 2, 0);

function body() {
  const c = new Clay();
  // Pedestal, waist and chest. Each ring: height, half width, half depth, sideways, back, how square
  c.add('shell', upright([[0, 0.02, 0.02], [0.005, 0.27, 0.25], [0.06, 0.28, 0.26], [0.3, 0.2, 0.18], [0.8, 0.145, 0.125], [1.0, 0.155, 0.13], [1.03, 0.13, 0.11], [1.035, 0.02, 0.02]], { seg: 40 }));
  c.add('light', new THREE.TorusGeometry(0.283, 0.006, 8, 64).rotateX(Math.PI / 2).scale(1, 1, 0.93).translate(0, 0.075, 0));
  for (let i = 0; i < 6; i++) c.add('joint', new THREE.TorusGeometry(0.104 - Math.abs(i - 2.5) * -0.003, 0.016, 8, 36).rotateX(Math.PI / 2).scale(1, 1.1, 0.84).translate(0, 1.035 + i * 0.024, 0));
  c.add('shell', upright([[1.16, 0.03, 0.03], [1.165, 0.125, 0.1], [1.2, 0.15, 0.115], [1.32, 0.188, 0.135], [1.46, 0.218, 0.148, 0, 0, 2.3], [1.57, 0.212, 0.135, 0, 0, 2.4], [1.635, 0.15, 0.1], [1.665, 0.075, 0.07], [1.67, 0.02, 0.02]], { seg: 44 }));
  // The Manas mark on the chest: a dark lens with a ring of light
  c.put('joint', new THREE.CylinderGeometry(0.076, 0.082, 0.03, 56), 0, 1.475, 0.143, Math.PI / 2 - 0.06); c.put('glass', new THREE.SphereGeometry(0.07, 40, 20).scale(1, 1, 0.24), 0, 1.475, 0.155, -0.06);
  c.put('light', new THREE.TorusGeometry(0.05, 0.0065, 12, 56), 0, 1.475, 0.168, -0.06); c.put('light', new THREE.SphereGeometry(0.017, 24, 16), 0, 1.475, 0.164);
  c.add('brass', new THREE.TorusGeometry(0.083, 0.0035, 8, 64).rotateX(-0.06).translate(0, 1.475, 0.151));
  for (const s of [-1, 1]) c.put('joint', new THREE.CapsuleGeometry(0.0025, 0.1, 4, 8), s * 0.075, 1.27, 0.121, -0.12, 0, s * -0.42); // panel lines
  for (let i = 0; i < 4; i++) c.add('joint', new THREE.TorusGeometry(0.05 - i * 0.002, 0.011, 10, 36).rotateX(Math.PI / 2).translate(0, 1.672 + i * 0.018, -0.005));
  for (const [x, y, z] of SHOULDERS) c.put('joint', new THREE.CylinderGeometry(0.05, 0.062, 0.1, 32), x * 0.86, y, z, 0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2);
  return c.done();
}

function head() { // turns on the neck: its own origin is the top of the neck
  const c = new Clay(), round = [[0, 0.02, 0.02], [0.006, 0.062, 0.066], [0.04, 0.092, 0.104], [0.11, 0.112, 0.122], [0.18, 0.11, 0.12], [0.235, 0.08, 0.09], [0.26, 0.035, 0.04], [0.263, 0.004, 0.004]];
  c.add('shell', upright(round, { seg: 40 }));
  // Face: a patch of dark glass laid over the shell, its rim following a rounded rectangle
  const g = new THREE.PlaneGeometry(2, 2, 28, 22), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), w = p.getY(i), k = Math.max(Math.abs(u), Math.abs(w)), l = (Math.abs(u) ** 3.4 + Math.abs(w) ** 3.4) ** (1 / 3.4) || 1, a = u * k / l * 1.02, y = 0.128 + w * k / l * 0.066;
    const t = (y - 0.128) / 0.137, r = Math.sqrt(Math.max(0, 1 - t * t * 0.86)), out = 1.02 - 0.03 * k ** 8; p.setXYZ(i, Math.sin(a) * 0.112 * r * out, y, Math.cos(a) * 0.123 * r * out + 0.001);
  }
  g.computeVertexNormals(); c.add('glass', g);
  for (const s of [-1, 1]) {
    c.put('light', new THREE.CapsuleGeometry(0.0105, 0.016, 8, 20).scale(1, 1, 0.45), s * 0.036, 0.135, 0.1195, 0, s * 0.3);
    c.put('joint', new THREE.CylinderGeometry(0.036, 0.04, 0.022, 36), s * 0.112, 0.125, -0.008, 0, 0, Math.PI / 2); c.put('brass', new THREE.TorusGeometry(0.03, 0.003, 8, 40), s * 0.1235, 0.125, -0.008, 0, Math.PI / 2); c.put('light', new THREE.CylinderGeometry(0.011, 0.011, 0.024, 24), s * 0.113, 0.125, -0.008, 0, 0, Math.PI / 2);
  }
  return c.done();
}

const L1 = 0.32, L2 = 0.31;
const upper = () => new Clay().add('joint', new THREE.SphereGeometry(0.058, 22, 14)).add('shell', upright([[0.03, 0.02, 0.02], [0.034, 0.048, 0.048], [0.08, 0.056, 0.056], [0.18, 0.048, 0.048], [0.262, 0.038, 0.038], [0.266, 0.02, 0.02]], { seg: 26 }))
  .add('joint', capsule(0.026, 0.26)).put('brass', new THREE.TorusGeometry(0.049, 0.003, 5, 28), 0, 0.045, 0, Math.PI / 2).done();
const fore = () => new Clay().put('joint', new THREE.CylinderGeometry(0.04, 0.04, 0.066, 32), 0, 0, 0, 0, 0, Math.PI / 2).put('shell', new THREE.CylinderGeometry(0.029, 0.033, 0.082, 32), 0, 0, 0, 0, 0, Math.PI / 2).put('brass', new THREE.CylinderGeometry(0.012, 0.012, 0.086, 24), 0, 0, 0, 0, 0, Math.PI / 2)
  .add('shell', upright([[0.034, 0.018, 0.018], [0.038, 0.034, 0.034], [0.09, 0.046, 0.044], [0.19, 0.038, 0.036], [0.27, 0.029, 0.027], [0.274, 0.015, 0.015]], { seg: 26 })).add('joint', capsule(0.021, 0.27)).put('light', new THREE.TorusGeometry(0.0315, 0.0028, 5, 28), 0, 0.255, 0, Math.PI / 2).done();

/** A hand: wrist at the origin, fingers along +y, palm facing +z, thumb on the +x side (side = 1) or the other. */
function hand(side, curl, thumb, tool) {
  const c = new Clay(), chain = (m, lens, r, bend) => lens.forEach((l, i) => { m = m.clone().multiply(new THREE.Matrix4().makeRotationX(bend[i])); c.add(i === lens.length - 1 ? 'joint' : 'shell', capsule(r * (1 - i * 0.1), l), m); m = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, l, 0)); c.add('joint', new THREE.SphereGeometry(r * (0.98 - i * 0.1), 8, 6), m); });
  c.add('joint', new THREE.SphereGeometry(0.026, 14, 10)); c.add('shell', upright([[0.012, 0.012, 0.01], [0.016, 0.027, 0.018], [0.05, 0.04, 0.019, 0, 0, 2.8], [0.09, 0.042, 0.017, 0, 0, 3], [0.1, 0.036, 0.012], [0.102, 0.01, 0.005]], { seg: 20 }));
  [[-0.031, 0.026], [-0.0105, 0.031], [0.0105, 0.033], [0.031, 0.03]].forEach(([x, l]) => chain(new THREE.Matrix4().makeRotationZ(-x * 2.4).setPosition(x * side, 0.096, 0), [l * 1.15, l * 0.85, l * 0.6], 0.0088, curl));
  chain(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.5, 0, -0.95 * side)).setPosition(0.032 * side, 0.036, 0.008), [0.034, 0.03, 0.022], 0.0105, thumb);
  tool(c); return c.done();
}
const FLAT = [0.12, 0.1, 0.08], HOLD = [0.16, 0.1, 0.08], FIST = [1.25, 1.35, 0.9], PINCH = [0.3, 0.14, 0.1];

// ---------- What the hands hold (in the frame of the hand) ----------
const slab = (w, h, d, r) => softBox(w, h, d, r, 3);
function keyCard(c) { c.put('key', slab(0.092, 0.146, 0.003, 0.0012), 0, 0.165, 0.054).put('brass', slab(0.092, 0.012, 0.0036, 0.0012), 0, 0.135, 0.054).put('light', new THREE.TorusGeometry(0.018, 0.003, 8, 36), 0, 0.19, 0.0565); }
function towels(c) { for (let i = 0; i < 4; i++) c.put(i === 2 ? 'teal' : 'towel', slab(0.23, 0.17, 0.042, 0.02), 0, 0.085, 0.045 + i * 0.041); }
function wrench(c) { // a double ended spanner
  c.put('steel', slab(0.2, 0.021, 0.008, 0.003), 0.03, 0.084, 0.034);
  for (const [x, r] of [[0.155, 0.031], [-0.09, 0.024]]) { const s = new THREE.Shape(), gap = 0.62; for (let i = 0; i <= 40; i++) { const a = gap + (i / 40) * (Math.PI * 2 - gap * 2); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.lineTo(-r * 0.15, -r * 0.5); s.lineTo(-r * 0.15, r * 0.5); c.put('steel', new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 2 }), x, 0.084, 0.029, 0, 0, x > 0 ? 0.26 : Math.PI + 0.26); }
}
function phone(c) { // a desk telephone's handset
  c.add('ink', loft([[-0.112, 0.004, 0.004, 0, 0.042], [-0.108, 0.013, 0.012, 0, 0.04], [-0.06, 0.016, 0.012, 0, 0.032], [0, 0.0165, 0.012, 0, 0.028], [0.06, 0.016, 0.012, 0, 0.032], [0.108, 0.013, 0.012, 0, 0.04], [0.112, 0.004, 0.004, 0, 0.042]], { seg: 28 }).applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)).setPosition(0, 0.084, 0.004)));
  for (const s of [-1, 1]) { c.put('ink', new THREE.CylinderGeometry(0.033, 0.026, 0.034, 36), s * 0.1, 0.084, 0.062, Math.PI / 2); c.put('brass', new THREE.TorusGeometry(0.032, 0.002, 8, 40), s * 0.1, 0.084, 0.079); }
}
function carton(c) { c.put('card', slab(0.2, 0.17, 0.15, 0.004), 0, 0.085, 0.1).put('tape', slab(0.2015, 0.034, 0.1515, 0.003), 0, 0.085, 0.1); }
function tablet(c) { // a rising chart of the week's rates
  c.put('ink', slab(0.31, 0.22, 0.009, 0.004), 0, 0.17, 0.048).put('paper', new THREE.PlaneGeometry(0.29, 0.2), 0, 0.17, 0.0528);
  [0.3, 0.42, 0.36, 0.55, 0.68, 0.9].forEach((h, i) => c.put('bar', new THREE.PlaneGeometry(0.026, h * 0.12), -0.1 + i * 0.04, 0.092 + h * 0.06, 0.0532)); c.put('ink', new THREE.PlaneGeometry(0.1, 0.008), -0.065, 0.248, 0.0532);
}

// ---------- The six arms, in the order of the jobs: clockwise from the lower left as the guest sees it ----------
const SHOULDERS = [[-0.2, 1.27, 0], [-0.235, 1.42, -0.02], [-0.225, 1.565, 0], [0.225, 1.565, 0], [0.235, 1.42, -0.02], [0.2, 1.27, 0]];
// wrist, direction of the fingers, direction of the palm; at rest and when it is this hand's turn
const ARMS = [
  { rest: [[-0.56, 1.21, 0.36], [-0.25, 0.95, 0.1], [0.25, 0, 1]], act: [[-0.37, 1.31, 0.55], [-0.08, 1, 0.05], [0.12, 0.05, 1]], elbow: [-0.7, -1, -0.5], curl: PINCH, thumb: [0.2, 0.5, 0.4], tool: keyCard },
  { rest: [[-0.76, 1.45, 0.2], [-0.75, 0, 0.65], [0, 1, 0]], act: [[-0.6, 1.47, 0.46], [-0.5, 0, 0.85], [0, 1, 0.1]], elbow: [-0.5, -1, -0.4], curl: FLAT, thumb: [0, 0.1, 0.1], tool: towels },
  { rest: [[-0.6, 1.93, 0.06], [0.7, 0.05, 0.7], [0.7, 0.05, -0.7]], act: [[-0.52, 1.88, 0.4], [0.95, 0, 0.35], [0.35, 0.05, -0.95]], elbow: [-1, -0.7, -0.3], curl: FIST, thumb: [0.7, 0.8, 0.5], tool: wrench },
  { rest: [[0.6, 1.93, 0.06], [-0.35, 0.05, 1], [-1, 0.05, -0.35]], act: [[0.52, 1.88, 0.4], [-0.75, 0.1, 0.65], [-0.65, 0.1, -0.75]], elbow: [1, -0.7, -0.3], curl: FIST, thumb: [0.7, 0.8, 0.5], tool: phone },
  { rest: [[0.76, 1.45, 0.2], [0.75, 0, 0.65], [0, 1, 0]], act: [[0.6, 1.47, 0.46], [0.5, 0, 0.85], [0, 1, 0.1]], elbow: [0.5, -1, -0.4], curl: FLAT, thumb: [0, 0.1, 0.1], tool: carton },
  { rest: [[0.56, 1.21, 0.36], [0.25, 0.95, 0.1], [-0.25, 0, 1]], act: [[0.4, 1.29, 0.55], [0.08, 1, 0.05], [-0.12, 0.05, 1]], elbow: [0.7, -1, -0.5], curl: HOLD, thumb: [0.2, 0.5, 0.4], tool: tablet },
].map((a, i) => {
  const turn = ([, y, z]) => { const Y = V(...y).normalize(), X = Y.clone().cross(V(...z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))); };
  return { ...a, from: V(...SHOULDERS[i]), at: [a.rest, a.act].map((q) => V(...q[0])), turn: [a.rest, a.act].map(turn), elbow: V(...a.elbow).normalize() };
});
const TAG_RISE = [0.33, 0.28, 0.22, 0.22, 0.26, 0.36];   // from each wrist to just above what the hand holds
const NECK = V(0, 1.735, 0.005);

/** Two bones from the shoulder to the wrist: where the elbow goes */
export function elbowOf(from, to, pole) {
  const line = to.clone().sub(from), d = Math.min(line.length(), (L1 + L2) * 0.999); line.normalize();
  const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), out = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
  return { elbow: from.clone().addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, L1 * L1 - along * along))), wrist: from.clone().addScaledVector(line, d), bend: line.cross(out).normalize() };
}

/**
 * @param {THREE.Matrix4} frame where it stands
 * @param {() => THREE.Material} look makes a material; each arm has its own, so it can light up alone (uFocus)
 */
export function buildRobot(frame, look) {
  const group = new THREE.Group(), mesh = (geo, material) => { const m = new THREE.Mesh(geo, material); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 2; group.add(m); return m; };
  const set = (m, matrix) => { m.matrix.multiplyMatrices(frame, matrix); m.matrixWorldNeedsUpdate = true; };
  const own = look(), torso = mesh(body(), own), face = mesh(head(), own), U = upper(), F = fore();
  const arms = ARMS.map((a, i) => { const material = look(); return { ...a, material, parts: [mesh(U, material), mesh(F, material), mesh(hand(i < 3 ? 1 : -1, a.curl, a.thumb, a.tool), material)], tip: V(0, 0, 0) }; });
  set(torso, new THREE.Matrix4());
  const bone = (from, to, side) => { const y = to.clone().sub(from).normalize(), z = side.clone().cross(y).normalize(); return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(from); };
  let drawn = '';
  /** @param {number[]} turns for each hand, 0 at rest to 1 when it is its turn */
  function pose(turns) {
    const key = turns.map((t) => t.toFixed(5)).join(); if (key === drawn) return; drawn = key;
    const gaze = V(0, 1.72, 3); let sum = 0;
    arms.forEach((a, i) => {
      const t = turns[i] * turns[i] * (3 - 2 * turns[i]), to = a.at[0].clone().lerp(a.at[1], t), q = a.turn[0].clone().slerp(a.turn[1], t), { elbow, wrist, bend } = elbowOf(a.from, to, a.elbow);
      set(a.parts[0], bone(a.from, elbow, bend)); set(a.parts[1], bone(elbow, wrist, bend)); set(a.parts[2], new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition(wrist));
      a.tip.copy(wrist).setY(wrist.y + TAG_RISE[i]).applyMatrix4(frame); a.material.uniforms.uFocus.value = t; sum += t; gaze.addScaledVector(wrist, t * 1.6);
    });
    gaze.divideScalar(1 + sum * 1.6).sub(NECK); const yaw = Math.atan2(gaze.x, Math.max(0.6, gaze.z)) * 0.75, tilt = -Math.atan2(gaze.y, Math.hypot(gaze.x, gaze.z)) * 0.6;
    set(face, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt + 0.03, yaw, 0, 'YXZ')).setPosition(NECK));
  }
  pose(ARMS.map(() => 0));
  return { group, pose, tips: arms.map((a) => a.tip) };
}
