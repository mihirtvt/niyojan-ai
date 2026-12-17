// The city round the hotel: a street grid, every block kerbed and filled. The hotel stands on the corner of its block with
// neighbours beside and behind it; across the junction is a park, across the side road a car park, and beyond them full blocks.
import * as THREE from 'three';
import { kit, hash } from './kit.js';
import { H } from './hotel.js';

const SW = 2, LANE = 6, STEP = 40;                    // pavement, road, and road-to-road
const RX = H + 5 + LANE / 2, RZ = H + 6 + LANE / 2;   // the side road (along z) and the front road (along x)
const LOT_X = RX - LANE / 2 - SW, LOT_Z = RZ - LANE / 2 - SW;
const KS = [-3, -2, -1, 0, 1];                        // block k sits between road k and road k + 1
const FLOOR = 1.1, BAY = 1.2;

const lcg = (x) => ((x * 2654435761) >>> 0) / 4294967296; // the noise the original layout was drawn with: keeps every building where it was

/** Paved area: one top face; the sides are kerb. */
function paving(k, mat, x0, x1, z0, z1, y, fine = 2, kerb = 'kerb') {
  k.span(x0, x1, y - 0.002, y, z0, z1, mat, { fine, skip: [0, 1, 3, 4, 5] });
  if (kerb) k.span(x0, x1, 0, y - 0.001, z0, z1, kerb, { fine: 1.5, skip: [2, 3] });
}

let seed = 0;
function building(k, cx, cz, w, d, floors, glass) {
  w = Math.max(3, Math.round(w / BAY)) * BAY; d = Math.max(3, Math.round(d / BAY)) * BAY;
  const h = floors * FLOOR, mat = glass ? 'tower' : 'block', x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, id = ++seed;
  const near = Math.hypot(cx, cz) < 26, fine = near ? 2.2 : 0.8, far = Math.hypot(cx, cz) > 60;
  [[0, 0, d / 2, w], [Math.PI / 2, w / 2, 0, d], [Math.PI, 0, -d / 2, w], [-Math.PI / 2, -w / 2, 0, d]].forEach(([ry, dx, dz, len], i) => {
    k.put(mat, new THREE.PlaneGeometry(len, h), cx + dx, h / 2, cz + dz, ry, 0, 0, { fine, uv: [len / BAY, floors, id * 64 + i * 16, 0] });
  });
  const wall = glass ? 'fin' : 'render', rim = (y0, y1, out, m) => {
    for (const [a, b, c, e] of [[x0 - out, x1 + out, z1 - 0.18, z1 + out], [x0 - out, x1 + out, z0 - out, z0 + 0.18], [x1 - 0.18, x1 + out, z0, z1], [x0 - out, x0 + 0.18, z0, z1]]) k.span(a, b, y0, y1, c, e, m, { fine: near ? 3 : 1 });
  };
  k.span(x0, x1, h - 0.02, h, z0, z1, 'gravel', { fine: near ? 3 : 0.8, skip: [0, 1, 3, 4, 5] });
  rim(h, h + 0.38, 0.03, wall); if (!far) rim(h + 0.38, h + 0.42, 0.07, glass ? 'fin' : 'trim');
  if (!glass && !far) { rim(FLOOR * 0.98, FLOOR * 1.06, 0.09, 'trim'); rim(h - 0.12, h - 0.02, 0.08, 'trim'); }
  // Plant room with louvres, air handlers and a duct
  const pw = w * 0.38, pd = d * 0.4, px = cx + w * 0.12, pz = cz - d * 0.1;
  k.slab(pw, 0.9, pd, wall, px, h, pz, 0, { fine: 2, skip: [3] }); k.slab(pw + 0.1, 0.05, pd + 0.1, glass ? 'fin' : 'trim', px, h + 0.9, pz, 0, { fine: 2 });
  if (far) return;
  for (let i = 0; i < 9; i++) k.slab(pw * 0.5, 0.02, 0.04, 'steel', px, h + 0.28 + i * 0.05, pz + pd / 2 + 0.02, 0, { fine: 1 });
  for (let i = 0; i < 3; i++) {
    const x = cx - w * 0.3 + (i % 2) * 1.3, z = cz + d * (0.28 - i * 0.2);
    k.box(0.9, 0.5, 0.75, 'steel', x, h + 0.08, z, 0, 0, { fine: 3 }); k.cyl(0.24, 0.24, 0.05, 'bronze', x, h + 0.58, z, 16, { fine: 2 });
  }
  k.slab(0.22, 0.2, d * 0.45, 'steel', cx - w * 0.1, h + 0.1, cz + d * 0.1, 0, { fine: 2 });
}

const block = (i, j) => {
  const x0 = RX + STEP * i + LANE / 2, x1 = RX + STEP * (i + 1) - LANE / 2, z0 = RZ + STEP * j + LANE / 2, z1 = RZ + STEP * (j + 1) - LANE / 2;
  return { x0, x1, z0, z1, ix0: x0 + SW, ix1: x1 - SW, iz0: z0 + SW, iz1: z1 - SW };
};

/** Four lots, buildings pushed to the street edge like a real perimeter block. */
function fill(k, b, id, downtown) {
  const lw = (b.ix1 - b.ix0) / 2, ld = (b.iz1 - b.iz0) / 2;
  for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) {
    const n = id * 4 + a * 2 + c;
    if (lcg(n * 13 + 1) < 0.08) continue; // the odd open lot
    const w = lw - 1 - lcg(n * 17) * 3, d = ld - 1 - lcg(n * 19) * 3, floors = Math.round(4 + lcg(n * 23) * 7 + (downtown ? lcg(n * 29) * 14 : 0));
    building(k, a === 0 ? b.ix0 + 0.4 + w / 2 : b.ix1 - 0.4 - w / 2, c === 0 ? b.iz0 + 0.4 + d / 2 : b.iz1 - 0.4 - d / 2, w, d, floors, floors > 12 || lcg(n * 31) < 0.3);
  }
}

function markings(k) {
  const mark = (x, z, w, d, y = 0.003, mat = 'paint') => k.put(mat, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), x, y, z, 0, 0, 0, { fine: 0.6 });
  const near = (v, roads) => roads.some((r) => Math.abs(v - r) < LANE / 2 + SW + 1.5), xs = [...KS, 2].map((i) => RX + STEP * i), zs = [...KS, 2].map((i) => RZ + STEP * i);
  for (const x of xs) for (let z = -90; z < 60; z += 4) if (!near(z, zs)) mark(x, z, 0.1, 1.8);
  for (const z of zs) for (let x = -90; x < 60; x += 4) if (!near(x, xs)) mark(x, z, 1.8, 0.1);
  const off = LANE / 2 + SW + 1;
  for (const x of xs) for (const z of zs) {
    if (Math.hypot(x, z) > 75) continue;
    for (let s = -5; s <= 5; s++) { mark(x + s * 0.5, z - off, 0.28, 1.8); mark(x + s * 0.5, z + off, 0.28, 1.8); mark(x - off, z + s * 0.5, 1.8, 0.28); mark(x + off, z + s * 0.5, 1.8, 0.28); }
    for (const s of [-1, 1]) { mark(x + s * 1.5, z + s * (off + 1.3), 2.7, 0.14); mark(x + s * (off + 1.3), z - s * 1.5, 0.14, 2.7); }   // stop lines
    k.cyl(0.24, 0.24, 0.004, 'iron', x + 0.9, 0, z - 1.1, 28);
  }
  const lot = block(0, -1);
  for (let x = lot.ix0 + 1; x < lot.ix1; x += 2.6) { mark(x, 4.9, 0.08, 4.6, 0.155); mark(x, -1.2, 0.08, 4.6, 0.155); }
}

function lampPost(world, k, x, z, dx, dz) {
  k.cyl(0.07, 0.085, 0.32, 'bronze', x, 0.12, z, 12); k.cyl(0.028, 0.045, 3.4, 'bronze', x, 0.4, z, 12);
  const ry = Math.atan2(dx, dz);
  k.at(x, z, ry, (a) => { a.slab(0.035, 0.035, 0.75, 'bronze', 0, 3.76, 0.34); a.box(0.17, 0.05, 0.46, 'bronze', 0, 3.72, 0.62); a.slab(0.12, 0.008, 0.38, 'lamphead', 0, 3.712, 0.62); });
  world.lamps.push({ at: [x + dx * 0.62, 3.7, z + dz * 0.62], size: [0.2, 0.2], col: [1, 0.8, 0.55], power: 9, street: true });
}

/** @returns {{ trees: number[][] }} where the street trees stand */
export function buildStreets(world, keepClear) {
  const k = kit(world, undefined, { fine: 2 }), trees = [];
  for (let x = -100; x < 100; x += 20) for (let z = -100; z < 100; z += 20) { // the road surface, finer near the hotel
    const r = Math.hypot(x + 10, z + 10), fine = r < 32 ? 5 : r < 60 ? 2 : 0.5;
    k.put('asphalt', new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), x + 10, 0, z + 10, 0, 0, 0, { fine });
  }
  for (const i of KS) for (const j of KS) {
    const b = block(i, j), fine = Math.hypot((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) < 45 ? 3 : 0.6;
    if (i === -1 && j === -1) continue;
    paving(k, 'pavement', b.x0, b.x1, b.z0, b.z1, 0.12, fine);
    if (j === 0 && (i === -1 || i === 0)) {           // the park in front, where the camera stands
      paving(k, 'grass', b.ix0, b.ix1, b.iz0, b.iz1, 0.15, fine);
      k.span(b.ix0, b.ix1, 0.12, 0.156, b.iz0 + 6, b.iz0 + 7.6, 'path', { fine: 2, skip: [3] });
      for (let x = b.ix0 + 4; x < b.ix1 - 2; x += 7) k.at(x, b.iz0 + 5.5, 0, (s) => { // benches
        for (const q of [-0.09, 0, 0.09]) s.slab(0.62, 0.02, 0.07, 'wood', 0, 0.28, q); for (const q of [0.11, 0.2]) s.slab(0.62, 0.07, 0.02, 'wood', 0, 0.22 + q, -0.15);
        for (const q of [-0.24, 0.24]) s.slab(0.03, 0.14, 0.24, 'iron', q, 0.15, 0);
      });
      for (let x = b.ix0 + 2; x < b.ix1; x += 3.6) for (let z = b.iz0 + 9; z < b.iz1; z += 4.5) if (lcg(x * 3 + z * 7) < 0.55) trees.push([x + lcg(x + z) * 1.5, z]);
      continue;
    }
    paving(k, 'yard', b.ix0, b.ix1, b.iz0, b.iz1, 0.14, fine, null);
    if (i === 0 && j === -1) {                        // car park at the front, offices behind
      paving(k, 'asphalt', b.ix0, b.ix1, -4, b.iz1, 0.15, 3, null);
      building(k, b.ix0 + 7.5, b.iz0 + 7, 14, 12, 6, false); building(k, b.ix1 - 7.5, b.iz0 + 7.5, 13, 13, 10, true);
    } else fill(k, b, (i + 5) * 11 + (j + 5), j <= -2);
  }
  // The hotel's own block
  const b = block(-1, -1);
  for (const [x0, x1, z0, z1] of [[b.x0, b.x1, b.z0, b.iz0], [b.x0, b.x1, b.iz1, b.z1], [b.x0, b.ix0, b.iz0, b.iz1], [b.ix1, b.x1, b.iz0, b.iz1]]) paving(k, 'pavement', x0, x1, z0, z1, 0.12, 5);
  paving(k, 'forecourt', b.ix0, b.ix1, b.iz0, b.iz1, 0.06, 4, null);
  for (const [x0, x1, z0, z1] of [[3.2, LOT_X - 1, H + 1.4, LOT_Z - 1], [H + 1.2, LOT_X - 1, -8, H - 1]]) { // lawns in a low stone edge
    k.span(x0 - 0.06, x1 + 0.06, 0.06, 0.15, z0 - 0.06, z1 + 0.06, 'trim', { fine: 4, skip: [2, 3] });
    k.span(x0, x1, 0.06, 0.19, z0, z1, 'grass', { fine: 5, skip: [3] });
  }
  building(k, -16.2, 1.5, 12, 11, 5, false); building(k, -16.2, -14.5, 12, 13, 8, false); building(k, -0.5, -15.5, 14, 11, 7, true);
  markings(k);

  const street = [];
  for (let z = -20; z <= LOT_Z - 2; z += 4.4) street.push([LOT_X + SW / 2, z], [RX + LANE / 2 + SW / 2, z + 2.2]);
  for (let x = -21; x <= -11; x += 4.4) street.push([x, LOT_Z + SW / 2]);
  for (const [x, z] of street) if (!keepClear(x, z, 2.2)) {
    trees.push([x, z]); k.span(x - 0.36, x + 0.36, 0.12, 0.126, z - 0.36, z + 0.36, 'iron', { fine: 6 }); k.span(x - 0.3, x + 0.3, 0.12, 0.13, z - 0.3, z + 0.3, 'soil', { fine: 6 });
  }
  const posts = [[-20, LOT_Z + SW - 0.35, 0, 1], [-20, RZ + LANE / 2 + 0.35, 0, -1], [30, RZ + LANE / 2 + 0.35, 0, -1]];
  for (let z = -18; z <= 2; z += 10) posts.push([LOT_X + SW - 0.35, z, 1, 0], [RX + LANE / 2 + 0.35, z + 5, -1, 0]);
  for (const [x, z, dx, dz] of posts) if (!keepClear(x, z, 1.2)) lampPost(world, k, x, z, dx, dz);
  return { trees };
}
