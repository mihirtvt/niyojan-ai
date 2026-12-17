// Trees, palms, hedges and house plants, grown by code: tapered branches carrying cards of painted leaves.
// One painted sheet serves them all, so each kind is a single instanced draw call.
import * as THREE from 'three';
import { hash } from './kit.js';

const noise = (seed) => { let i = seed * 100; return () => hash(++i); };
const UP = new THREE.Vector3(0, 1, 0);
const CLUSTER = [0, 0.5, 0.5, 1], FROND = [0.5, 0.5, 1, 1], BARK = [0.02, 0.02, 0.48, 0.48], CORE = [0.6, 0.1, 0.9, 0.4], BLADE = [0.5, 0, 0.56, 0.06]; // u0 v0 u1 v1 on the sheet

/** The painted sheet: a leaf cluster, a palm frond, bark, and plain deep green. */
export function leafSheet() {
  const S = 1024, h = S / 2, cv = Object.assign(document.createElement('canvas'), { width: S, height: S }), x = cv.getContext('2d'), r = noise(3);
  const leaf = (px, py, len, wide, turn, light) => {
    x.save(); x.translate(px, py); x.rotate(turn);
    const g = x.createLinearGradient(0, -wide, 0, wide), hue = 84 + r() * 22, sat = 30 + r() * 16;
    g.addColorStop(0, `hsl(${hue} ${sat}% ${light + 7}%)`); g.addColorStop(0.48, `hsl(${hue} ${sat}% ${light}%)`); g.addColorStop(0.52, `hsl(${hue} ${sat}% ${light - 6}%)`); g.addColorStop(1, `hsl(${hue} ${sat}% ${light - 2}%)`);
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(len * 0.3, -wide, len * 0.75, -wide * 0.8, len, 0); x.bezierCurveTo(len * 0.75, wide * 0.8, len * 0.3, wide, 0, 0); x.fill(); x.restore();
  };
  x.strokeStyle = '#4d4331'; x.lineWidth = 5;
  for (let t = 0; t < 7; t++) { // twigs fanning out of the middle, each feathered with leaves
    const a = (t / 7) * Math.PI * 2 + r() * 0.5, L = h * (0.3 + r() * 0.13), cx = h / 2, cy = h / 2;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); x.stroke();
    for (let i = 0; i < 17; i++) { const f = 0.12 + (i / 17) * 0.9, s = i % 2 ? 1 : -1, px = cx + Math.cos(a) * L * f, py = cy + Math.sin(a) * L * f; leaf(px, py, 40 + r() * 24, 11 + r() * 5, a + s * (0.6 + r() * 0.6), 13 + r() * 13); }
  }
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 46; i++) { const px = h + 8 + i * 10.6, L = 225 * Math.sin(Math.min(1, (i + 5) / 22) * 1.57) * (1 - (i / 46) ** 3 * 0.75); leaf(px, h / 2, L, 5.5, s * (1.05 - i * 0.012), 18 + r() * 11); }
  x.fillStyle = '#7d7a4a'; x.fillRect(h, h / 2 - 4, h - 12, 8);
  x.fillStyle = '#5b4f42'; x.fillRect(0, h, h, h); // bark
  for (let i = 0; i < 2600; i++) { x.fillStyle = `hsl(${26 + r() * 12} ${10 + r() * 12}% ${16 + r() * 28}% / .5)`; x.fillRect(r() * h, h + r() * h, 1.5 + r() * 4, 12 + r() * 46); }
  x.clearRect(h, h, h, h); x.fillStyle = '#27331c'; x.fillRect(h, h, h, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

class Plant {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.ao = []; this.idx = []; }
  vert(p, n, u, v, ao) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.ao.push(ao); return this.pos.length / 3 - 1; }
  limb(a, b, ra, rb, sides = 6) {
    const dir = b.clone().sub(a).normalize(), s = new THREE.Vector3(1, 0.1, 0.2).cross(dir).normalize(), t = dir.clone().cross(s), base = this.pos.length / 3, L = b.distanceTo(a);
    for (let q = 0; q < 2; q++) for (let i = 0; i <= sides; i++) {
      const w = (i / sides) * Math.PI * 2, n = s.clone().multiplyScalar(Math.cos(w)).addScaledVector(t, Math.sin(w));
      this.vert((q ? b : a).clone().addScaledVector(n, q ? rb : ra), n, BARK[0] + (i / sides) * 0.2, BARK[1] + Math.min(0.46, q * L * 0.6), 0.75);
    }
    for (let i = 0; i < sides; i++) { const p = base + i, q = p + sides + 1; this.idx.push(p, p + 1, q + 1, p, q + 1, q); }
  }
  /** A card of leaves; its shading follows the crown it belongs to rather than the flat card. */
  card(at, size, dir, roll, centre, reach, sheet = CLUSTER) {
    const s = new THREE.Vector3(Math.cos(roll), 0.3, Math.sin(roll)).cross(dir).normalize().multiplyScalar(size / 2), t = dir.clone().normalize().cross(s).normalize().multiplyScalar(size / 2), base = this.pos.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = at.clone().addScaledVector(s, i).addScaledVector(t, j), n = p.clone().sub(centre), depth = Math.min(1, n.length() / reach);
      n.normalize().addScaledVector(dir, 0.35).normalize();
      this.vert(p, n, i < 0 ? sheet[0] : sheet[2], j < 0 ? sheet[1] : sheet[3], Math.min(1, (0.28 + 0.72 * depth * depth) * (0.62 + 0.38 * (n.y * 0.5 + 0.5))));
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  done() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['ao', this.ao, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(this.idx); return g;
  }
}

/** A street tree one unit high: a short trunk opening into a wide, layered crown. */
function tree(seed) {
  const r = noise(seed), p = new Plant(), centre = new THREE.Vector3(0, 0.66, 0), tips = [];
  const grow = (from, dir, len, rad, level) => {
    const to = from.clone().addScaledVector(dir, len); p.limb(from, to, rad, rad * 0.66, level ? 5 : 9);
    if (level === 3) { tips.push(to); return; }
    const n = level === 0 ? 5 : 3, spin = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.7, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), lean = level === 0 ? (i ? 0.45 + r() * 0.4 : 0.08) : 0.4 + r() * 0.42;
      grow(to, dir.clone().multiplyScalar(1 - lean * 0.55).addScaledVector(out, lean).addScaledVector(UP, 0.16).normalize(), len * (level === 0 ? 0.74 : 0.7) * (0.85 + r() * 0.35), rad * 0.6, level + 1);
    }
  };
  grow(new THREE.Vector3(0, -0.01, 0), new THREE.Vector3((r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12).normalize(), 0.25, 0.03, 0);
  for (const t of tips) for (let i = 0; i < 9; i++) {
    const at = t.clone().add(new THREE.Vector3(r() - 0.5, (r() - 0.55) * 1.1, r() - 0.5).multiplyScalar(0.2));
    p.card(at, 0.12 + r() * 0.07, new THREE.Vector3(r() - 0.5, r() * 0.9 + 0.25, r() - 0.5).normalize(), r() * 6.28, centre, 0.46);
  }
  return p.done();
}

function shrub() {
  const r = noise(9), p = new Plant(), zero = new THREE.Vector3(), ball = new THREE.SphereGeometry(0.86, 16, 10), b = p.pos.length / 3;
  for (let i = 0; i < ball.attributes.position.count; i++) { const n = new THREE.Vector3().fromBufferAttribute(ball.attributes.normal, i); p.vert(n.clone().multiplyScalar(0.84), n, CORE[0], CORE[1], 0.5); }
  p.idx.push(...[...ball.index.array].map((i) => i + b));
  for (let i = 0; i < 130; i++) { const y = 1 - (i / 129) * 1.7, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q); p.card(d.clone().multiplyScalar(0.88 + r() * 0.1), 0.5 + r() * 0.16, d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.8)).normalize(), r() * 6.28, zero, 1); }
  return p.done();
}

function ribbon(p, pts, width, sheet, fold, centre) { // a folded strip along a curve: a palm frond, or a broad leaf
  const base = p.pos.length / 3;
  pts.forEach((q, i) => {
    const t = (pts[i + 1] ?? q).clone().sub(pts[i - 1] ?? q).normalize(), s = t.clone().cross(UP).normalize(), n = s.clone().cross(t).normalize(), f = i / (pts.length - 1), w = typeof width === 'function' ? width(f) : width;
    for (const j of [-1, 0, 1]) p.vert(q.clone().addScaledVector(s, j * w).addScaledVector(n, j ? -fold * w : 0), n.clone().addScaledVector(s, j * 0.35).normalize(), sheet[0] + (sheet[2] - sheet[0]) * Math.min(0.985, f), sheet[1] + (sheet[3] - sheet[1]) * (j * 0.49 + 0.5), 0.55 + 0.45 * f);
  });
  for (let i = 0; i < pts.length - 1; i++) for (const j of [0, 1]) { const a = base + i * 3 + j, b = a + 3; p.idx.push(a, a + 1, b + 1, a, b + 1, b); }
}
function palm() {
  const r = noise(21), p = new Plant(); let at = new THREE.Vector3(), x = 0;
  for (let i = 0; i < 12; i++) { x += 0.004 + i * 0.0006; const to = new THREE.Vector3(x, (i + 1) / 12, 0); p.limb(at, to, 0.024 - i * 0.0007, 0.0265 - i * 0.0008, 10); at = to; }
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996, lift = 0.95 - (i / 17) * 1.15, L = 0.42 + r() * 0.08, pts = [], d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    for (let s = 0; s <= 8; s++) { const f = s / 8; pts.push(at.clone().addScaledVector(d, L * f * (1 - 0.12 * f)).addScaledVector(UP, L * (lift * f - 0.95 * f * f))); }
    ribbon(p, pts, 0.1, FROND, 0.45, at);
  }
  return p.done();
}
/** A house plant one unit high: broad arching leaves from one pot. */
function plant() {
  const r = noise(33), p = new Plant(), at = new THREE.Vector3();
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, up = 0.95 - (i / 26) * 0.62, out = 0.16 + (i / 26) * 0.34, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), pts = [];
    for (let s = 0; s <= 7; s++) { const f = s / 7; pts.push(at.clone().addScaledVector(d, out * f * (0.5 + 0.8 * f)).addScaledVector(UP, up * (1.25 * f - 0.42 * f * f * f) * (0.82 + r() * 0.02))); }
    ribbon(p, pts, (f) => (f < 0.4 ? 0.007 : 0.075 * Math.sin(((f - 0.4) / 0.6) * Math.PI * 0.94 + 0.12)), BLADE, 0.3, at);
  }
  return p.done();
}

/** @returns {{ out: THREE.InstancedMesh[], room: THREE.InstancedMesh[] }} the greenery of the city and of room 316 */
export function plantGreenery(trees, green, material) {
  const make = (geo, list, mat) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    list.forEach(({ at, r }, i) => { const j = 0.9 + hash(at[0] * 5 + at[2]) * 0.2; mesh.setMatrixAt(i, m.compose(p.set(...at), q.setFromAxisAngle(UP, hash(at[0] + at[2] * 3) * 6.28), s.set(r * j, r, r * j))); });
    mesh.computeBoundingSphere(); return mesh;
  };
  const of = (kind, test = () => true) => green.filter((g) => g.kind === kind && test(g)), street = trees.map(([x, z], i) => ({ at: [x, 0.12, z], r: 2.7 + hash(i * 3.3) * 0.8, v: i % 3 }));
  const sky = material(false), indoor = material(true), out = [0, 1, 2].map((v) => make(tree(40 + v), street.filter((t) => t.v === v), sky));
  out.push(make(shrub(), of('shrub'), sky), make(palm(), of('palm'), sky), make(plant(), of('plant', (g) => g.zone !== '@316'), indoor));
  return { out, room: [make(plant(), of('plant', (g) => g.zone === '@316'), indoor)] };
}
