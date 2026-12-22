// The modelling kit: shapes are placed by code, sorted by material and merged, so the whole city costs a few dozen draw calls.
// Every face also gets its own small patch ("chart") in one light map, filled by tools/bake.mjs.
import * as THREE from 'three';

export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const LIGHTMAP = 2048;
const DENSITY = 1.6;                       // light map texels for every one asked for: raise it to fill the map

const v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

/** A box whose edges are softly rounded: the highlight along the edge is what makes a box look made of something. */
export function softBox(w, h, d, r, round = 1) { // round: how many steps the curve of an edge takes
  const edge = Array.from({ length: round + 1 }, (_, i) => Math.tan(((round - i) / round) * Math.PI / 4)), steps = [...edge.map((x) => -x), ...edge.toReversed()], N = steps.length;
  const pos = [], nor = [], uv = [], idx = [], groups = [], half = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...half.map((x) => x * 0.95));
  // axis pointing out, its sign, then the two axes across the face (right-handed, so faces wind outwards)
  for (const [o, s, i, j] of [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]]) {
    const base = pos.length / 3, start = idx.length;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const p = [0, 0, 0], m = [0, 0, 0], ex = steps[x], ey = steps[y];
      m[o] = s; m[i] = ex; m[j] = ey;
      const l = Math.hypot(...m); m[0] /= l; m[1] /= l; m[2] /= l;
      p[o] = s * (half[o] - r); p[i] = (x < N / 2 ? -1 : 1) * (half[i] - r); p[j] = (y < N / 2 ? -1 : 1) * (half[j] - r);
      pos.push(p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r); nor.push(...m);
      uv.push((p[i] + m[i] * r + half[i]) / (2 * half[i]), (p[j] + m[j] * r + half[j]) / (2 * half[j]));
    }
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const q = base + y * N + x; idx.push(q, q + 1, q + N + 1, q, q + N + 1, q + N); }
    groups.push([start, idx.length - start]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  groups.forEach(([s, k]) => g.addGroup(s, k));
  return g;
}

/**
 * A smooth skin over a row of rings along z. Ring: [z, half width, half height, centre x, centre y, squareness (2 is an ellipse)]
 */
export function loft(rings, { seg = 32, sub = 5 } = {}) {
  const pos = [], uv = [], idx = [], at = (i) => rings[Math.max(0, Math.min(rings.length - 1, i))], rows = (rings.length - 1) * sub + 1;
  for (let r = 0; r < rows; r++) {
    const i = Math.min(rings.length - 2, Math.floor(r / sub)), t = r / sub - i, [p, q, s, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [z, w, h, x, y, k] = [0, 0, 0, 0, 0, 2].map((none, a) => { // Hermite with limited slopes, so a curve never overshoots its rings
      const [A, B, C, D] = [p, q, s, e].map((g) => g[a] ?? none), slope = (l, m) => (l * m <= 0 ? 0 : 2 * l * m / (l + m)), m0 = i ? slope(B - A, C - B) : C - B, m1 = i + 2 < rings.length ? slope(C - B, D - C) : C - B, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * B + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * C + (t3 - t2) * m1; });
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a); pos.push(x + Math.sign(c) * Math.abs(c) ** (2 / k) * w, y + Math.sign(n) * Math.abs(n) ** (2 / k) * h, z); uv.push(j / seg, r / (rows - 1));
      if (j < seg && r < rows - 1) { const o = r * (seg + 1) + j, up = o + seg + 1; idx.push(o, o + 1, up + 1, o, up + 1, up); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let r = 0; r < rows; r++) { const o = r * (seg + 1), l = o + seg, m = new THREE.Vector3().fromBufferAttribute(N, o).add(n.fromBufferAttribute(N, l)).normalize(); N.setXYZ(o, m.x, m.y, m.z); N.setXYZ(l, m.x, m.y, m.z); } // close the seam
  return g;
}

/** Collects faces. `mats` maps a material name to its growing buffers. */
export class World {
  constructor() { this.mats = new Map(); this.charts = []; this.lamps = []; this.green = []; }

  /**
   * @param {string} mat material name (see LOOK in look.js)
   * @param {THREE.BufferGeometry} geo
   * @param {THREE.Matrix4} at
   * @param {{ metres?: number, lift?: number, fine?: number, uv?: number[], skip?: number[] }} o
   *   metres per unit (texture scale), lift: which storey it rides on when the floors open, fine: light map texels per unit,
   *   uv: [scale u, scale v, offset u, offset v] makes the geometry's own uv the texture coordinate, skip: faces nobody ever sees
   */
  add(mat, geo, at, { metres = 10 / 3, lift = 0, fine = 5, uv = null, skip = [] } = {}) {
    fine *= DENSITY;
    if (!this.mats.has(mat)) this.mats.set(mat, { pos: [], nor: [], tuv: [], luv: [], lift: [], idx: [] });
    const out = this.mats.get(mat), P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(at), index = geo.index ? geo.index.array : [...Array(P.count).keys()];
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: index.length }];
    const turned = Math.abs(at.elements[1]) + Math.abs(at.elements[2]) + Math.abs(at.elements[4]) > 1e-4;
    const scale = new THREE.Vector3().setFromMatrixScale(at), shift = turned ? hash(at.elements[12] * 3.1 + at.elements[14] * 7.7) * 9 : 0;
    groups.forEach(({ start, count }, side) => {
      if (skip.includes(side) || !count) return;
      const ids = new Map(), base = out.pos.length / 3, mean = new THREE.Vector3(); let lu = 0, lv = 0;
      for (let t = start; t < start + count; t++) if (!ids.has(index[t])) ids.set(index[t], base + ids.size);
      for (let t = start; t < start + count; t += 3) { // how big one unit of uv is, to size the chart
        const [i, j, k] = [index[t], index[t + 1], index[t + 2]];
        a.fromBufferAttribute(P, i).applyMatrix4(at); b.fromBufferAttribute(P, j).applyMatrix4(at).sub(a); c.fromBufferAttribute(P, k).applyMatrix4(at).sub(a);
        const du1 = U.getX(j) - U.getX(i), dv1 = U.getY(j) - U.getY(i), du2 = U.getX(k) - U.getX(i), dv2 = U.getY(k) - U.getY(i), det = du1 * dv2 - du2 * dv1;
        if (Math.abs(det) < 1e-9) continue;
        lu = Math.max(lu, v.copy(b).multiplyScalar(dv2).addScaledVector(c, -dv1).length() / Math.abs(det));
        lv = Math.max(lv, v.copy(c).multiplyScalar(du1).addScaledVector(b, -du2).length() / Math.abs(det));
      }
      const chart = { w: Math.min(512, Math.max(2, Math.ceil(lu * fine - 1e-4) + 1)), h: Math.min(512, Math.max(2, Math.ceil(lv * fine - 1e-4) + 1)), mat, first: out.idx.length, count, from: base, verts: ids.size, uv: [] };
      for (const i of ids.keys()) mean.add(n.fromBufferAttribute(N, i));
      const flat = mean.length() / ids.size > 0.6, m = [Math.abs(mean.x), Math.abs(mean.y), Math.abs(mean.z)], big = m.indexOf(Math.max(...m));
      for (const i of ids.keys()) {
        v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        const local = turned ? a.copy(v).multiply(scale).addScalar(shift) : a.copy(v).applyMatrix4(at);
        if (uv) out.tuv.push(U.getX(i) * uv[0] + uv[2], U.getY(i) * uv[1] + uv[3]);
        else if (!flat) out.tuv.push(U.getX(i) * lu * metres, U.getY(i) * lv * metres);
        else if (big === 1) out.tuv.push(local.x * metres, -local.z * metres);
        else if (big === 0) out.tuv.push(-local.z * metres, local.y * metres);
        else out.tuv.push(local.x * metres, local.y * metres);
        v.applyMatrix4(at); out.pos.push(v.x, v.y, v.z); out.nor.push(n.x, n.y, n.z); out.lift.push(lift);
        chart.uv.push(U.getX(i), U.getY(i));
      }
      for (let t = start; t < start + count; t++) out.idx.push(ids.get(index[t]));
      this.charts.push(chart);
    });
  }

  /** Packs the charts (tallest first, in rows) and hands every material its finished geometry. */
  finish() {
    const order = this.charts.map((ch, i) => [ch, i]).sort(([p, i], [q, j]) => q.h - p.h || q.w - p.w || i - j);
    let x = 0, y = 0, row = 0;
    for (const [ch] of order) {
      if (x + ch.w > LIGHTMAP) { x = 0; y += row; row = 0; }
      ch.x = x; ch.y = y; x += ch.w; row = Math.max(row, ch.h);
    }
    this.used = (y + row) / LIGHTMAP;
    if (this.used > 1) throw new Error(`The light map is too small: ${this.used.toFixed(2)}`);
    for (const m of this.mats.values()) m.luv = new Float32Array((m.pos.length / 3) * 2);
    for (const ch of this.charts) {
      const { luv } = this.mats.get(ch.mat); // texel centre to texel centre, so neighbouring charts never bleed into each other
      for (let i = 0; i < ch.verts; i++) {
        luv[(ch.from + i) * 2] = (ch.x + 0.5 + ch.uv[i * 2] * (ch.w - 1)) / LIGHTMAP;
        luv[(ch.from + i) * 2 + 1] = (ch.y + 0.5 + ch.uv[i * 2 + 1] * (ch.h - 1)) / LIGHTMAP;
      }
    }
    const made = new Map();
    for (const [name, m] of this.mats) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(m.nor.map((q) => Math.round(q * 127))), 3, true));
      g.setAttribute('tuv', new THREE.BufferAttribute(new Float32Array(m.tuv), 2));
      g.setAttribute('luv', new THREE.BufferAttribute(m.luv, 2));
      g.setAttribute('lift', new THREE.BufferAttribute(new Uint8Array(m.lift), 1));
      g.setIndex(m.idx);
      made.set(name, g);
    }
    return made;
  }
}

/** Shapes placed by their base (y is the bottom) in the frame `at`. `zone` is appended to every material name. */
export function kit(world, at = new THREE.Matrix4(), opts = {}, zone = '') {
  const put = (mat, geo, x, y, z, ry = 0, rx = 0, rz = 0, more) => {
    const m = new THREE.Matrix4().compose(v.set(x, y, z).clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    world.add(mat + zone, geo, m.premultiply(at), { ...opts, ...more });
  };
  const k = {
    world, put,
    box: (w, h, d, mat, x, y, z, ry = 0, rx = 0, more = {}) => put(mat, softBox(w, h, d, more.r ?? Math.min(0.05 / (opts.unit ?? 1), Math.min(w, h, d) * 0.22), more.r >= 0.03 ? 2 : 1), x, y + h / 2, z, ry, rx, 0, more),
    slab: (w, h, d, mat, x, y, z, ry = 0, more) => put(mat, new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, ry, 0, 0, more),
    /** A box given by its two corners */
    span: (x0, x1, y0, y1, z0, z1, mat, more) => put(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, more),
    cyl: (rt, rb, h, mat, x, y, z, seg = 20, more) => put(mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y + h / 2, z, 0, 0, 0, more),
    ball: (r, mat, x, y, z, sy = 1, more) => put(mat, new THREE.SphereGeometry(r, 24, 16).scale(1, sy, 1), x, y, z, 0, 0, 0, more),
    /** Greenery is drawn by trees.js: kind is 'shrub' | 'palm' | 'plant', r its radius or height */
    grow: (kind, x, y, z, r) => { v.set(x, y, z).applyMatrix4(at); world.green.push({ kind, at: [v.x, v.y, v.z], r: r * new THREE.Vector3().setFromMatrixScale(at).x, zone }); },
    /** A part at (x, z) turned by ry, drawn in its own frame */
    at: (x, z, ry, build, y = 0) => build(kit(world, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).premultiply(at), opts, zone)),
  };
  return k;
}
