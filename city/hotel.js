// The hotel: nine storeys of stone piers, stepped cornices and deep bronze windows over a glazed ground floor.
import * as THREE from 'three';
import { kit, hash } from './kit.js';

export const FLOORS = 9, BAYS = 6, BAY = 1.2, FLOOR_H = 1.1, LOBBY_H = 1.9, EDGE = 0.45, SILL = 0.28, HEAD = 0.16;
export const WIN_H = FLOOR_H - SILL - HEAD, W = BAYS * BAY + EDGE * 2, H = W / 2, TOP = LOBBY_H + FLOORS * FLOOR_H;
export const OPEN = 0.85;                 // how far each storey lifts off the one below when the floors open
export const ROOMS = [];                  // { n, at, floor } in the order of the glow colours
const INSET = 0.11;                       // the window plane sits this far behind the facade
const FACES = [0, Math.PI / 2];           // front (+z) and right (+x): the sides the camera sees

/** Window panes: one quad a room. The room behind it is drawn by the shader (look.js, `room`). */
function windows() {
  const pos = [], uvw = [], room = [], nor = [], lift = [], idx = [];
  const p = new THREE.Vector3(), w = BAY - 0.14;
  for (let f = 1; f <= FLOORS; f++) FACES.forEach((ry, face) => {
    for (let i = 0; i < BAYS; i++) {
      const x = -BAYS * BAY / 2 + (i + 0.5) * BAY, y = LOBBY_H + (f - 1) * FLOOR_H + SILL, at = pos.length / 3, axis = new THREE.Vector3(0, 1, 0);
      for (const [u, q] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        p.set(x + (u - 0.5) * w, y + q * WIN_H, H - INSET).applyAxisAngle(axis, ry);
        pos.push(p.x, p.y, p.z); uvw.push(u * w, q * WIN_H); room.push(ROOMS.length); lift.push(f);
        p.set(0, 0, 1).applyAxisAngle(axis, ry); nor.push(p.x, p.y, p.z);
      }
      idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
      ROOMS.push({ n: f * 100 + 12 + face * BAYS + i, at: new THREE.Vector3(x, y + WIN_H / 2, H - 0.36).applyAxisAngle(axis, ry), floor: f });
    }
  });
  const g = new THREE.BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['normal', nor, 3], ['tuv', uvw, 2], ['room', room, 1], ['lift', lift, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  g.setIndex(idx);
  return g;
}

const BAR = 0.026;                        // the thinnest bar outside: at least one screen pixel from where the camera stands, or it breaks into dashes
function storey(world, f) {
  const k = kit(world, undefined, { lift: f, fine: 9 }), y = LOBBY_H + (f - 1) * FLOOR_H;
  const ring = (out, y0, y1, mat = 'stone') => k.span(-H - out, H + out, y0, y1, -H - out, H + out, mat, { fine: 6 });
  ring(0, y, y + SILL - 0.03);
  ring(0.07, y + SILL - 0.03, y + SILL, 'trim');                        // window sill
  ring(0.02, y + FLOOR_H - HEAD, y + FLOOR_H - 0.1);                    // head, then the cornice in three steps
  const grand = f === 1 || f === FLOORS ? 1 : f === FLOORS - 1 ? 0.5 : 0;   // a real cornice at the foot and the head of the tower, slim courses between
  ring(0.03 + grand * 0.09, y + FLOOR_H - 0.1, y + FLOOR_H - 0.06);
  ring(0.05 + grand * 0.16, y + FLOOR_H - 0.06, y + FLOOR_H - 0.025, 'trim');
  ring(0.04 + grand * 0.11, y + FLOOR_H - 0.025, y + FLOOR_H);
  const y0 = y + SILL, y1 = y + FLOOR_H - HEAD;
  k.span(-H, H - 0.5, y0, y1, -H, H - 0.5, 'stone', { fine: 3, skip: [2, 3] });   // the body behind the rooms, and the plain back walls
  FACES.forEach((ry) => k.at(0, 0, ry, (s) => {
    for (let i = 0; i <= BAYS; i++) {
      const x = -BAYS * BAY / 2 + i * BAY, end = i === 0 ? -1 : i === BAYS ? 1 : 0, cut = { skip: [2, 3] };
      if (end) {                                                        // corner piers with a raised panel
        s.span(Math.min(x, x + end * EDGE), Math.max(x, x + end * EDGE), y0, y1, H - 0.5, H, 'stone', cut);
        s.span(Math.min(x + end * 0.07, x + end * 0.34), Math.max(x + end * 0.07, x + end * 0.34), y0 + 0.07, y1 - 0.06, H - 0.02, H + 0.018, 'stone');
      }
      s.span(x - 0.07, x + 0.07, y0, y1, H - 0.5, H + 0.012, 'stone', cut);
      s.span(x - 0.045, x + 0.045, y, y + FLOOR_H - 0.1, H, H + 0.05, 'stone', cut);              // pilasters run the full height
      if (grand) for (let q = 0; q < 8 && i < BAYS; q++) s.span(x + 0.05 + q * 0.15, x + 0.11 + q * 0.15, y + FLOOR_H - 0.15, y + FLOOR_H - 0.1, H, H + 0.04 + grand * 0.07, 'trim', { fine: 2 }); // dentils under the cornice
      if (i === BAYS) continue;
      const l = x + 0.07, r = x + BAY - 0.07, z0 = H - INSET - 0.01, z1 = H - INSET + 0.03, bar = { fine: 4 };
      s.span(l, r, y0, y0 + 0.025, z0, z1, 'bronze', bar); s.span(l, r, y1 - 0.025, y1, z0, z1, 'bronze', bar);
      s.span(l, l + BAR, y0, y1, z0, z1, 'bronze', bar); s.span(r - BAR, r, y0, y1, z0, z1, 'bronze', bar);
      const m = l + (r - l) * (hash(f * 7 + i) > 0.5 || (f === 3 && i === 4) ? 0.36 : 0.64); // the camera passes through 316 on its wide side
      s.span(m - BAR / 2, m + BAR / 2, y0, y1, z0, z1 - 0.008, 'bronze', bar);
      s.span(l, r, y0 + WIN_H * 0.36, y0 + WIN_H * 0.36 + BAR, z0, z1 - 0.008, 'bronze', bar);
      if (f < 2 || (i !== 0 && i !== BAYS - 1)) continue;               // balconies on the corner bays
      const b0 = x + 0.01, b1 = x + BAY - 0.01, out = H + 0.3, rail = { fine: 2 };
      s.span(b0, b1, y0 - 0.06, y0 - 0.005, H - 0.02, out + 0.03, 'trim', { fine: 7 });
      for (const q of [x + 0.2, x + BAY - 0.2]) s.span(q - 0.035, q + 0.035, y0 - 0.17, y0 - 0.06, H, H + 0.2, 'trim', { fine: 4 });
      for (const [h0, h1] of [[0.02, 0.02 + BAR], [0.3, 0.33]]) { s.span(b0, b1, y0 + h0, y0 + h1, out - 0.012, out + 0.012, 'bronze', rail); for (const q of [b0 + 0.012, b1 - 0.012]) s.span(q - 0.012, q + 0.012, y0 + h0, y0 + h1, H + 0.05, out, 'bronze', rail); }
      for (let q = 0; q <= 10; q++) { const px = b0 + BAR / 2 + q * (b1 - b0 - BAR) / 10; s.span(px - BAR / 2, px + BAR / 2, y0, y0 + 0.31, out - 0.008, out + 0.008, 'bronze', rail); }
      for (const q of [b0 + 0.012, b1 - 0.012]) for (const d of [0.11, 0.21]) s.span(q - 0.008, q + 0.008, y0, y0 + 0.31, H + d - BAR / 2, H + d + BAR / 2, 'bronze', rail);
    }
  }));
}

function roof(world) {
  const k = kit(world, undefined, { lift: FLOORS, fine: 6 }), y = TOP;
  k.span(-H, H, y, y + 0.05, -H, H, 'gravel', { skip: [3] });
  for (const [x0, x1, z0, z1] of [[-H - 0.06, H + 0.06, H - 0.16, H + 0.06], [-H - 0.06, H + 0.06, -H - 0.06, -H + 0.16], [H - 0.16, H + 0.06, -H, H], [-H - 0.06, -H + 0.16, -H, H]]) {
    k.span(x0, x1, y, y + 0.36, z0, z1, 'stone'); k.span(x0 - 0.04, x1 + 0.04, y + 0.36, y + 0.4, z0 - 0.04, z1 + 0.04, 'trim');
  }
  k.box(3.2, 1, 2.6, 'stone', -1.6, y + 0.04, -1.7); k.span(-3.25, 0.05, y + 1.04, y + 1.1, -3.05, -0.35, 'trim');
  for (let i = 0; i < 12; i++) k.slab(1.3, 0.025, 0.05, 'steel', -2.2, y + 0.25 + i * 0.05, -0.39);  // louvres
  k.slab(0.42, 0.8, 0.03, 'bronze', -0.65, y + 0.06, -0.39);
  for (const z of [-2.4, -1.2]) {
    k.box(1.1, 0.46, 0.9, 'steel', 1.4, y + 0.1, z);
    for (const x of [1.13, 1.67]) { k.cyl(0.2, 0.2, 0.05, 'bronze', x, y + 0.56, z, 24); k.cyl(0.16, 0.16, 0.01, 'steel', x, y + 0.61, z, 24); }
    for (let i = 0; i < 6; i++) k.slab(0.9, 0.02, 0.02, 'bronze', 1.4, y + 0.17 + i * 0.055, z + 0.455);
  }
  k.box(0.28, 0.24, 2.3, 'steel', 0.45, y + 0.08, -1.8);
  k.cyl(0.018, 0.028, 2.2, 'bronze', 2.7, y + 0.05, -2.8, 8); k.cyl(0.006, 0.006, 0.6, 'bronze', 2.7, y + 2.2, -2.8, 6);
  for (const [x, z] of [[-3, 1.2], [1.8, 1.6], [-1, 2.4]]) { k.box(0.5, 0.14, 0.5, 'trim', x, y + 0.04, z); k.slab(0.4, 0.02, 0.4, 'solar', x, y + 0.18, z); }
}

/** Letters on the roof edge, made of straight strokes on a steel frame, lit after dark */
function roofSign(world) {
  const k = kit(world, undefined, { lift: FLOORS, fine: 6 }), h = 0.72, w = 0.46, s = 0.115, y = TOP + 0.52, z = H - 0.06, L = 0, R = w, T = h;
  const strokes = { H: [[L, s, 0, T], [R - s, R, 0, T], [s, R - s, h / 2 - s / 2, h / 2 + s / 2]], O: [[L, s, 0, T], [R - s, R, 0, T], [s, R - s, 0, s], [s, R - s, T - s, T]], T: [[w / 2 - s / 2, w / 2 + s / 2, 0, T - s], [L, R, T - s, T]], E: [[L, s, 0, T], [s, R, 0, s], [s, R, T - s, T], [s, R - 0.06, h / 2 - s / 2, h / 2 + s / 2]], L: [[L, s, 0, T], [s, R, 0, s]] };
  const x0 = -(5 * w + 4 * 0.2) / 2;
  [...'HOTEL'].forEach((ch, i) => { const x = x0 + i * (w + 0.2); for (const [a, b, c, d] of strokes[ch]) { k.span(x + a, x + b, y + c, y + d, z - 0.09, z, 'bronze', { skip: [4] }); k.span(x + a + 0.008, x + b - 0.008, y + c + 0.004, y + d - 0.004, z, z + 0.004, 'sign', { skip: [0, 1, 2, 3, 5] }); } });
  for (const q of [0.08, 0.62]) k.span(x0 - 0.1, -x0 + 0.1, y + q, y + q + 0.025, z - 0.14, z - 0.11, 'bronze'); for (let i = 0; i < 6; i++) { const x = x0 + i * (-2 * x0) / 5; k.span(x - 0.014, x + 0.014, TOP + 0.4, y + 0.64, z - 0.14, z - 0.112, 'bronze'); }
}

function groundFloor(world, panes) {
  const k = kit(world, undefined, { fine: 10 });
  k.span(-H - 0.95, H + 0.95, 0, 0.07, -H - 0.95, H + 0.95, 'plinth', { fine: 8, skip: [3] });
  k.span(-H - 0.45, H + 0.45, 0.07, 0.14, -H - 0.45, H + 0.45, 'plinth', { fine: 8, skip: [3] });
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {          // corner piers: base, shaft, capital
    const at = (w, y0, y1, m) => k.span(x * (H - 0.22) - w / 2, x * (H - 0.22) + w / 2, y0, y1, z * (H - 0.22) - w / 2, z * (H - 0.22) + w / 2, m);
    at(0.52, 0.14, 0.26, 'trim'); at(0.44, 0.26, 1.58, 'stone'); at(0.5, 1.58, 1.64, 'trim');
  }
  const ring = (out, y0, y1, m) => { // hollow, so the ceiling inside stays where it is
    for (const [x0, x1, z0, z1] of [[-H - out, H + out, H - 0.3, H + out], [-H - out, H + out, -H - out, -H + 0.3], [H - 0.3, H + out, -H + 0.3, H - 0.3], [-H - out, -H + 0.3, -H + 0.3, H - 0.3]]) k.span(x0, x1, y0, y1, z0, z1, m);
  };
  ring(0, 1.64, 1.8, 'stone'); ring(0.07, 1.72, 1.77, 'stone'); ring(0.13, 1.8, 1.85, 'trim'); ring(0.09, 1.85, 1.9, 'stone');
  k.span(-H + 0.05, -H + 0.15, 0.14, 1.64, -H + 0.2, H - 0.2, 'stone'); k.span(-H + 0.2, H - 0.2, 0.14, 1.64, -H + 0.05, -H + 0.15, 'stone'); // back walls
  FACES.forEach((ry) => k.at(0, 0, ry, (s) => {
    for (let x = -H + 0.25; x <= H - 0.2; x += 0.95) s.span(x - 0.022, x + 0.022, 0.14, 1.64, H - 0.2, H - 0.1, 'bronze');
    for (const y of [0.14, 1.25, 1.6]) s.span(-H + 0.2, H - 0.2, y, y + 0.045, H - 0.19, H - 0.11, 'bronze');
    const pane = new THREE.PlaneGeometry(W - 0.5, 1.5).translate(0, 0.89, H - 0.15).rotateY(ry); panes.push(pane);
  }));
  // Entrance: a dark steel canopy on slim posts, lit from below, over the doors
  k.span(-1.3, 2.1, 1.5, 1.56, H, H + 1.7, 'bronze'); k.span(-1.34, 2.14, 1.44, 1.6, H + 1.66, H + 1.72, 'bronze');
  for (const x of [-1.32, 2.12]) k.span(x - 0.03, x + 0.03, 1.44, 1.6, H, H + 1.7, 'bronze');
  for (const x of [-1.22, 2.02]) k.span(x - 0.025, x + 0.025, 0, 1.5, H + 1.56, H + 1.61, 'bronze');
  for (const x of [-0.7, 0.4, 1.5]) for (const z of [0.45, 1.2]) k.cyl(0.04, 0.04, 0.01, 'lamp', x, 1.492, H + z, 16);
  world.lamps.push({ at: [0.4, 1.48, H + 0.85], size: [2.6, 1.2], col: [1, 0.82, 0.6], power: 1.1 });
  k.span(-1.28, 2.08, 1.475, 1.492, H + 1.722, H + 1.728, 'strip');
  k.slab(1.3, 0.006, 1.7, 'carpet', 0.4, 0.061, H + 1.85); k.slab(1.3, 0.006, 0.44, 'carpet', 0.4, 0.14, H + 0.2); k.slab(1.3, 0.006, 0.5, 'carpet', 0.4, 0.07, H + 0.7);
  for (const x of [-1.75, 2.55]) { k.box(0.42, 0.4, 0.42, 'bronze', x, 0.07, H + 0.68); k.slab(0.36, 0.01, 0.36, 'soil', x, 0.465, H + 0.68); k.grow('shrub', x, 0.68, H + 0.68, 0.25); }
  for (const [x, z] of [[-1, 1], [1, 1], [1, -1]]) FACES.forEach((ry) => { if ((ry && x < 0) || (!ry && z < 0)) return; const px = ry ? H + 0.05 : x * (H - 0.22), pz = ry ? z * (H - 0.22) : H + 0.05; k.box(0.1, 0.3, 0.1, 'bronze', px, 1.0, pz); k.box(0.115, 0.2, 0.115, 'lantern', px, 1.05, pz); }); // wall lanterns
  for (const x of [0.02, 0.1]) k.span(x - 0.01, x + 0.01, 0.5, 1, H - 0.08, H - 0.05, 'brass');
}

export function buildHotel(world) {
  const panes = [];
  groundFloor(world, panes);
  for (let f = 1; f <= FLOORS; f++) storey(world, f);
  roof(world); roofSign(world);
  return { windows: windows(), panes };
}
