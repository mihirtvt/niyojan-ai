// The rooms the camera flies into. The lobby and the kitchen are really there, on the hotel's ground floor; guest room 316 is
// drawn at its own size and seen through the window of room 316 (live.js does the joining). All modelled in metres.
import * as THREE from 'three';
import { kit, hash } from './kit.js';

/** A hanging curtain: pleats made of a folded sheet. Runs along x from x0 to x1 at depth z. */
function curtain(k, mat, x0, x1, y, h, z, pleat = 0.11, deep = 0.035) {
  const n = Math.round((x1 - x0) / pleat) * 6, g = new THREE.PlaneGeometry(x1 - x0, h, n, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin((x / pleat) * Math.PI * 2) * deep * (0.8 + 0.4 * hash(Math.floor(x / pleat)))); }
  g.computeVertexNormals();
  k.put(mat, g, (x0 + x1) / 2, y + h / 2, z, 0, 0, 0, { fine: 8 });
}

function downlights(k, spots, y, power) {
  for (const [x, z] of spots) {
    k.put('trim', new THREE.TorusGeometry(0.075, 0.012, 8, 24).rotateX(Math.PI / 2), x, y - 0.004, z);
    k.put('lamp', new THREE.CircleGeometry(0.068, 20).rotateX(Math.PI / 2), x, y - 0.006, z);
    const at = new THREE.Vector3(x, y - 0.03, z).applyMatrix4(k.frame), s = new THREE.Vector3().setFromMatrixScale(k.frame).x;
    k.world.lamps.push({ at: at.toArray(), size: [0.1 * s, 0.1 * s], col: [1, 0.87, 0.72], power: power * s * s, spot: 6 });
  }
}
/** A broad, soft ceiling light standing in for all the light a bright room bounces around */
function panel(k, x0, x1, z0, z1, y, level, col = [1, 0.96, 0.9]) {
  const s = new THREE.Vector3().setFromMatrixScale(k.frame).x, at = new THREE.Vector3((x0 + x1) / 2, y - 0.05, (z0 + z1) / 2).applyMatrix4(k.frame), e = k.frame.elements, turned = Math.abs(e[0]) < 1e-3;
  const size = [(x1 - x0) * s, (z1 - z0) * s]; k.world.lamps.push({ at: at.toArray(), size: turned ? size.reverse() : size, col, power: level * size[0] * size[1], broad: true });
}

function suitcase(k, x, z, ry, mat = 'shell') {
  k.at(x, z, ry, (s) => {
    s.box(0.44, 0.62, 0.25, mat, 0, 0.05, 0, 0, 0, { r: 0.05 }); for (let i = -2; i <= 2; i++) s.box(0.03, 0.5, 0.262, mat, i * 0.075, 0.11, 0, 0, 0, { r: 0.012 });
    for (const a of [-0.17, 0.17]) for (const b of [-0.08, 0.08]) s.put('rubber', new THREE.CylinderGeometry(0.028, 0.028, 0.03, 14), a, 0.028, b, 0, 0, Math.PI / 2);
    for (const a of [-0.1, 0.1]) s.slab(0.014, 0.34, 0.014, 'steel', a, 0.67, -0.08); s.box(0.24, 0.03, 0.035, 'rubber', 0, 1, -0.08);
  });
}
/** The porter's brass trolley, loaded */
function trolley(k, x, z, ry) {
  k.at(x, z, ry, (t) => {
    t.box(1.06, 0.05, 0.6, 'brass', 0, 0.17, 0); t.slab(1, 0.012, 0.54, 'carpet', 0, 0.22, 0);
    for (const s of [-0.27, 0.27]) t.put('brass', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.49, 0.2], [-0.49, 1.25], [-0.42, 1.6], [-0.2, 1.8], [0, 1.84], [0.2, 1.8], [0.42, 1.6], [0.49, 1.25], [0.49, 0.2]].map(([a, b]) => new THREE.Vector3(a, b, s))), 48, 0.014, 10), 0, 0, 0);
    for (const [a, b] of [[0, 1.84], [-0.49, 1.25], [0.49, 1.25]]) t.put('brass', new THREE.CylinderGeometry(0.012, 0.012, 0.54, 10), a, b, 0, 0, Math.PI / 2);
    for (const a of [-0.43, 0.43]) for (const b of [-0.22, 0.22]) t.put('rubber', new THREE.CylinderGeometry(0.075, 0.075, 0.035, 20), a, 0.075, b, 0, 0, Math.PI / 2);
    t.box(0.62, 0.42, 0.24, 'shell', -0.12, 0.23, -0.1, 0, 0, { r: 0.05 }); t.box(0.46, 0.34, 0.2, 'walnut', -0.1, 0.65, -0.1, 0.05, 0, { r: 0.035 }); t.box(0.3, 0.5, 0.2, 'sage', 0.33, 0.23, 0, 0.1, 0, { r: 0.05 }); t.box(0.5, 0.26, 0.2, 'canvasbag', -0.15, 0.23, 0.14, 0, 0, { r: 0.07 });
  });
}
function sofa(k, x, z, ry, w, mat) {
  k.at(x, z, ry, (s) => {
    for (const a of [-w / 2 + 0.12, w / 2 - 0.12]) for (const b of [-0.35, 0.35]) s.cyl(0.02, 0.014, 0.13, 'brass', a, 0, b, 10);
    s.box(w, 0.2, 0.9, mat, 0, 0.13, 0, 0, 0, { r: 0.05 }); s.box(w, 0.66, 0.2, mat, 0, 0.13, -0.36, 0, 0, { r: 0.08 });
    for (const a of [-w / 2 + 0.09, w / 2 - 0.09]) s.box(0.18, 0.48, 0.9, mat, a, 0.13, 0, 0, 0, { r: 0.07 });
    const n = w > 1.5 ? 3 : 1, cw = (w - 0.38) / n;
    for (let i = 0; i < n; i++) { const cx = -w / 2 + 0.19 + cw * (i + 0.5); s.box(cw - 0.012, 0.17, 0.66, mat, cx, 0.32, 0.1, 0, 0, { r: 0.06 }); s.box(cw - 0.03, 0.4, 0.17, mat, cx, 0.46, -0.2, 0, -0.16, { r: 0.07 }); }
  });
}
function lounge(k, x, z, seats = 'linen') {
  k.slab(3.9, 0.018, 3.1, 'rug', x, 0, z + 0.1); sofa(k, x, z - 1.45, 0, 2.4, 'sage');
  k.cyl(0.52, 0.52, 0.045, 'walnut', x, 0.33, z, 40); k.cyl(0.05, 0.05, 0.3, 'brass', x, 0.03, z, 14); k.cyl(0.3, 0.32, 0.02, 'brass', x, 0.018, z, 32);
  k.box(0.3, 0.03, 0.22, 'linen', x - 0.15, 0.375, z + 0.08, 0.3); k.box(0.26, 0.03, 0.2, 'sage', x - 0.14, 0.405, z + 0.08, 0.5);
  k.cyl(0.05, 0.035, 0.16, 'white', x + 0.18, 0.375, z - 0.08, 18); k.grow('plant', x + 0.18, 0.53, z - 0.08, 0.16);
  for (const s of [-0.9, 0.9]) sofa(k, x + s, z + 1.25, Math.PI + s * 0.15, 0.86, seats);
}
/** A stuffed cushion: a rounded square, full in the middle and thin along the seam */
function pillow(k, mat, w, h, t, x, y, z, ry, rx) {
  const g = new THREE.SphereGeometry(1, 40, 24).rotateX(Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const r = Math.min(1, Math.hypot(p.getX(i), p.getY(i))), a = Math.atan2(p.getY(i), p.getX(i)), q = r / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** 0.2; p.setXYZ(i, Math.cos(a) * q * w / 2, Math.sin(a) * q * h / 2, Math.sign(p.getZ(i)) * (1 - r ** 2.6) ** 0.62 * t / 2); }
  g.computeVertexNormals(); k.put(mat, g, x, y, z, ry, rx, 0, { fine: 12 });
}
function potted(k, x, z, h) { k.cyl(0.24, 0.17, 0.46, 'planter', x, 0, z, 28); k.cyl(0.22, 0.22, 0.02, 'soil', x, 0.43, z, 24); k.grow('plant', x, 0.44, z, h); }

function monitor(k, x, y, z, ry) { k.at(x, z, ry, (s) => { s.box(0.54, 0.33, 0.025, 'screen', 0, 0.12, 0); s.slab(0.05, 0.14, 0.02, 'iron', 0, 0, -0.03); s.box(0.2, 0.012, 0.14, 'iron', 0, 0, -0.03); }, y); }

const CEIL = 2.98;
function lobby(k) {
  k.span(-5.03, 10.4, -0.03, 0, -4, 4.06, 'marble', { skip: [3] }); k.span(-5.03, 2.92, CEIL, CEIL + 0.04, -4, 4.06, 'ceiling', { skip: [2] }); k.span(2.92, 10.4, CEIL, CEIL + 0.04, -0.5, 4.06, 'ceiling', { skip: [2] });
  k.span(-5.1, 2.92, 0, CEIL, -4.1, -4, 'wall'); k.span(2.9, 3.1, 0, CEIL, -4, -0.5, 'wall'); k.span(2.9, 10.2, 0, CEIL, -0.7, -0.5, 'wall'); k.span(-5.12, -5.02, 0, CEIL, -4, 4.06, 'wall');
  for (const [x0, x1, z0, z1] of [[-0.55, 2.9, -4, -3.975], [2.875, 2.9, -4, -0.5], [2.9, 10.2, -0.5, -0.475], [-5.02, -4.995, 2.2, 4]]) k.span(x0, x1, 0, 0.1, z0, z1, 'trim');
  // Timber slats on dark oak, lit from above, and the Manas mark: a halo behind the robot
  k.span(-5, -0.48, 0, CEIL, -4, -3.985, 'slatback'); k.slab(4.3, 0.02, 0.05, 'strip', -2.75, CEIL - 0.03, -3.8);
  for (let x = -4.85; x <= -0.6; x += 0.2) k.box(0.085, CEIL, 0.07, 'walnut', x, 0, -3.96, 0, 0, { r: 0.012 });
  k.put('signal', new THREE.TorusGeometry(0.5, 0.022, 14, 96), -2.4, 1.98, -3.86);
  // Side windows: sheer curtains with the daylight behind them
  k.span(-5.02, -4.99, 0.25, 2.75, -3.4, 2.2, 'daylight', { skip: [1, 2, 3, 4, 5] });
  for (const z of [-3.4, -1.53, 0.34, 2.2]) k.span(-5.02, -4.95, 0.22, 2.78, z - 0.03, z + 0.03, 'bronze'); for (const y of [0.22, 2.75]) k.span(-5.02, -4.95, y, y + 0.05, -3.42, 2.22, 'bronze');
  k.at(-4.86, -0.6, Math.PI / 2, (s) => { curtain(s, 'sheer', -2.95, -1.4, 0.03, 2.86, 0); curtain(s, 'sheer', 1.2, 2.95, 0.03, 2.86, 0); s.cyl(0.012, 0.012, 0.01, 'brass', 0, 2.9, 0, 8); });
  // Front desk
  k.box(3.8, 0.92, 0.68, 'greenstone', -2.4, 0.08, -2.2, 0, 0, { r: 0.02 }); k.box(3.7, 0.09, 0.6, 'brass', -2.4, 0, -2.2); k.box(3.98, 0.06, 0.92, 'marbledesk', -2.4, 1, -2.2, 0, 0, { r: 0.015 });
  for (let i = 0; i < 46; i++) k.put('greenstone', new THREE.CylinderGeometry(0.041, 0.041, 0.84, 10, 1, true, -Math.PI / 2, Math.PI), -4.23 + i * 0.0813, 0.53, -1.862); k.slab(3.8, 0.02, 0.05, 'brass', -2.4, 0.1, -1.85);
  k.slab(3.6, 0.012, 0.012, 'strip', -2.4, 0.982, -1.8);
  for (const x of [-4.02, -0.98]) { monitor(k, x, 1.06, -2.35, Math.PI); k.slab(0.36, 0.015, 0.12, 'iron', x, 1.06, -2.55); }
  k.cyl(0.055, 0.035, 0.2, 'white', -0.62, 1.06, -2.05, 20); k.grow('plant', -0.62, 1.25, -2.05, 0.3); k.cyl(0.05, 0.055, 0.012, 'brass', -1.85, 1.06, -1.95, 28); k.ball(0.042, 'brass', -1.85, 1.072, -1.95, 0.8); k.cyl(0.006, 0.006, 0.02, 'brass', -1.85, 1.1, -1.95, 10); k.slab(0.22, 0.004, 0.3, 'white', -3.1, 1.06, -2.05, 0.15);
  trolley(k, 0.25, -0.95, 0.35); k.slab(3.4, 0.014, 1.5, 'carpet', -2.4, 0, -0.55);
  for (const x of [-4.1, -0.7]) { k.cyl(0.005, 0.005, CEIL - 2.12, 'iron', x, 2.12, -2.2, 6); k.cyl(0.03, 0.03, 0.05, 'brass', x, 2.1, -2.2, 14); k.ball(0.15, 'globe', x, 1.97, -2.2); k.world.lamps.push({ at: new THREE.Vector3(x, 1.78, -2.2).applyMatrix4(k.frame).toArray(), size: [0.1, 0.1], col: [1, 0.85, 0.66], power: 0.1 }); }
  // Two lounges, art, a floor lamp and plants
  lounge(k, 1.15, -1.9); lounge(k, 7.1, 1.75);
  for (const [x, w] of [[0.3, 0.7], [1.15, 0.7], [2, 0.7]]) { k.box(w, 0.95, 0.03, 'bronze', x, 1.25, -3.985); k.slab(w - 0.05, 0.9, 0.006, 'art', x, 1.275, -3.966, 0, { uv: [1, 1, Math.floor(x * 3 + 2), 0] }); }
  k.cyl(0.14, 0.15, 0.025, 'brass', 2.55, 0, -3.5, 24); k.cyl(0.01, 0.01, 1.5, 'brass', 2.55, 0, -3.5, 8); k.cyl(0.15, 0.19, 0.26, 'shade', 2.55, 1.45, -3.5, 28);
  potted(k, -4.5, 3.3, 1.35); potted(k, 4, 3.3, 1.2); potted(k, 9.7, 3.4, 1.4); potted(k, 9.7, 0.2, 1.5);
  downlights(k, [[-3.7, 1.5], [-1.3, 1.5], [1.3, 1.5], [-3.7, -0.9], [-1.3, -0.9], [1.3, -0.9], [-3.4, -3.3], [-2, -3.3], [0.3, -3.5], [1.15, -3.5], [2, -3.5], [4.3, 0.5], [6.7, 0.5], [9.1, 0.5], [4.3, 2.7], [6.7, 2.7], [9.1, 2.7]], CEIL, 1.1);
  panel(k, -4.6, 2.6, -3.7, 3.7, CEIL, 0.62); panel(k, 3.2, 10, -0.2, 3.7, CEIL, 0.62);
}

const KCEIL = 2.88;
function kitchen(k) {
  k.span(-5, 5.1, -0.03, 0, -3.5, 3.6, 'quarry', { skip: [3] }); k.span(-5, 5.1, KCEIL, KCEIL + 0.04, -3.5, 3.6, 'ceiling', { skip: [2] });
  k.span(-5, 5.1, 0, KCEIL, -3.55, -3.5, 'metro'); k.span(-5.05, -5, 0, KCEIL, -3.5, 3.6, 'metro'); k.span(5.1, 5.15, 0, KCEIL, -3.5, 3.6, 'metro');
  // The range: doors, rail, burners with pots, under the hood
  const counter = (x0, x1, z0, z1, front, doors) => {
    k.span(x0, x1, 0.1, 0.86, z0, z1, 'steel'); k.box(x1 - x0 + 0.04, 0.04, z1 - z0 + 0.04, 'steelTop', (x0 + x1) / 2, 0.86, (z0 + z1) / 2, 0, 0, { r: 0.012 }); k.span(x0 + 0.05, x1 - 0.05, 0, 0.1, z0 + 0.06, z1 - 0.06, 'iron');
    const w = (x1 - x0) / doors; for (let i = 0; i < doors; i++) { k.box(w - 0.02, 0.68, 0.02, 'steel', x0 + w * (i + 0.5), 0.14, front > 0 ? z1 + 0.008 : z0 - 0.008, 0, 0, { r: 0.006 }); k.box(w * 0.6, 0.018, 0.03, 'steelTop', x0 + w * (i + 0.5), 0.74, front > 0 ? z1 + 0.04 : z0 - 0.04); }
  };
  counter(-4.9, 4.5, -3.48, -2.65, 1, 12);
  for (let i = 0; i < 5; i++) {
    const x = -4.3 + i * 0.82;
    k.cyl(0.2, 0.21, 0.025, 'iron', x, 0.9, -3.05, 24); for (let q = 0; q < 4; q++) k.slab(0.4, 0.018, 0.014, 'iron', x, 0.925, -3.05, q * Math.PI / 4); k.cyl(0.025, 0.025, 0.03, 'iron', x, 0.79, -2.6, 14);
    if (i === 3) { k.cyl(0.17, 0.13, 0.05, 'iron', x, 0.945, -3.05, 28); k.slab(0.03, 0.02, 0.26, 'iron', x, 0.975, -2.78); continue; }
    const r = i % 2 ? 0.15 : 0.19, h = i % 2 ? 0.2 : 0.3; k.cyl(r, r, h, 'steelTop', x, 0.945, -3.05, 32); k.cyl(r * 1.03, r * 1.03, 0.015, 'steelTop', x, 0.945 + h, -3.05, 32); k.cyl(0.02, 0.016, 0.03, 'iron', x, 0.96 + h, -3.05, 12);
    for (const s of [-1, 1]) k.slab(0.06, 0.015, 0.09, 'steelTop', x + s * (r + 0.02), 0.89 + h, -3.05);
  }
  k.box(4.4, 0.42, 1.05, 'steel', -2.6, 2.05, -2.95, 0, 0, { r: 0.02 }); k.box(3.9, 0.5, 0.6, 'steel', -2.6, 2.4, -3.18); for (let i = 0; i < 9; i++) k.slab(0.4, 0.02, 0.8, 'steelTop', -4.4 + i * 0.45, 2.03, -2.95);
  for (const x of [-4, -2.6, -1.2]) k.slab(0.5, 0.01, 0.08, 'lamp', x, 2.035, -2.55);
  // Shelves of plates, bowls and jars; knives on a rail
  for (const y of [1.45, 1.95]) { k.box(4.6, 0.03, 0.38, 'steelTop', 2.45, y, -3.28); for (const x of [0.4, 2.4, 4.4]) k.slab(0.03, 0.16, 0.3, 'steel', x, y - 0.16, -3.32); }
  for (let i = 0; i < 8; i++) { const x = 0.45 + i * 0.52; for (let n = 0; n < 4 + (i % 3); n++) k.cyl(0.13, 0.08, 0.016, 'white', x, 1.48 + n * 0.02, -3.27, 28); if (i % 2) k.cyl(0.08, 0.05, 0.08, 'white', x, 1.98, -3.27, 24); else k.cyl(0.055, 0.055, 0.15, i % 4 ? 'jar' : 'brass', x, 1.98, -3.27, 20); }
  for (let i = 0; i < 9; i++) { k.slab(0.02, 0.17 + (i % 3) * 0.03, 0.004, 'steelTop', 1 + i * 0.12, 1.02, -3.47); k.slab(0.024, 0.09, 0.014, 'iron', 1 + i * 0.12, 1.19 + (i % 3) * 0.03, -3.47); } k.slab(1.2, 0.03, 0.015, 'iron', 1.5, 1.2, -3.485);
  // The pass: plates going out under the heat lamps
  counter(-2.1, 2.9, -0.95, 0.15, 1, 7); k.box(5, 0.035, 0.46, 'steelTop', 0.4, 1.5, -0.4); for (const x of [-2, 0.4, 2.8]) k.cyl(0.018, 0.018, 0.62, 'steelTop', x, 0.89, -0.4, 14);
  for (let i = 0; i < 5; i++) {
    const x = -1.5 + i * 0.95;
    k.cyl(0.006, 0.006, 0.12, 'iron', x, 1.4, -0.4, 8); k.cyl(0.035, 0.1, 0.12, 'copper', x, 1.29, -0.4, 28); k.cyl(0.07, 0.07, 0.006, 'lamp', x, 1.286, -0.4, 20);
    k.world.lamps.push({ at: new THREE.Vector3(x, 1.27, -0.4).applyMatrix4(k.frame).toArray(), size: [0.05, 0.05], col: [1, 0.7, 0.4], power: 0.06, spot: 3 });
    k.cyl(0.17, 0.1, 0.018, 'white', x, 0.9, -0.36, 36); k.cyl(0.1, 0.1, 0.012, 'sauce', x, 0.914, -0.36, 24);
    for (let q = 0; q < 3; q++) k.ball(0.032, ['yolk', 'tomato', 'herb'][q], x + Math.cos(q * 2.1) * 0.045, 0.94, -0.36 + Math.sin(q * 2.1) * 0.045, 0.75);
    for (let q = 0; q < 5; q++) k.slab(0.05, 0.002, 0.016, 'herb', x + Math.cos(q * 1.3) * 0.03, 0.965 + q * 0.003, -0.36 + Math.sin(q * 1.3) * 0.03, q, { fine: 4 });
  }
  // Prep table: board, loaf, eggs
  counter(-4.9, -2.5, 1.15, 2.05, -1, 3); k.box(0.62, 0.035, 0.42, 'wood', -4.25, 0.9, 1.6, 0.1); k.box(0.34, 0.1, 0.15, 'crust', -4.25, 0.935, 1.58, 0.35, 0, { r: 0.05 });
  k.slab(0.26, 0.004, 0.035, 'steelTop', -4, 0.937, 1.74, 0.4); k.slab(0.11, 0.018, 0.025, 'iron', -3.83, 0.937, 1.67, 0.4);
  k.put('steelTop', new THREE.CylinderGeometry(0.24, 0.14, 0.12, 36, 1, true), -3.15, 0.96, 1.55); k.put('steel', new THREE.CylinderGeometry(0.235, 0.135, 0.12, 36, 1, true).scale(-1, 1, 1), -3.15, 0.96, 1.55); k.cyl(0.14, 0.14, 0.01, 'steel', -3.15, 0.9, 1.55, 30);
  for (let i = 0; i < 8; i++) { const a = i * 0.9, r = i ? 0.1 : 0; k.put('egg', new THREE.SphereGeometry(0.048, 22, 16).scale(1, 1, 1.28), -3.15 + Math.cos(a) * r, 0.975 + (i ? 0 : 0.045), 1.55 + Math.sin(a) * r, a * 2.3, 0.4); }
  k.box(0.06, 0.62, 1.1, 'screen', -4.96, 1.4, -1); k.slab(0.01, 0.03, 0.7, 'signal', -4.925, 1.85, -1); for (let i = 0; i < 4; i++) k.slab(0.01, 0.016, 0.45 + hash(i) * 0.3, 'signal', -4.925, 1.5 + i * 0.07, -1);
  k.span(-5, -4.94, 0, 2.2, 2.4, 3.4, 'steel'); k.box(0.05, 0.03, 0.3, 'steelTop', -4.91, 1.05, 2.6);
  downlights(k, [[-3.6, -1.8], [-1.2, -1.8], [1.2, -1.8], [3.6, -1.8], [-3.6, 0.8], [-1.2, 0.8], [1.2, 0.8], [3.6, 0.8], [-1.2, 2.7], [2, 2.7]], KCEIL, 1.5);
  panel(k, -4.6, 4.7, -3.2, 3.2, KCEIL, 0.6, [1, 0.98, 0.95]);
}

/** Guest room 316, with the leaking basin. `panes` gets its glass. */
function guestRoom(k, panes) {
  const h = 2.9, x0 = -4.5, x1 = 4.5, z0 = -3.5, z1 = 3.5;
  k.span(x0, x1, -0.03, 0, z0, z1, 'oakfloor', { skip: [3] }); k.span(x0, x1, h, h + 0.04, z0, z1, 'ceiling', { skip: [2] });
  k.span(x0, x1, 0, h, z0 - 0.05, z0, 'wall', { skip: [0, 1, 2, 3, 5] }); k.span(x0 - 0.05, x0, 0, h, z0, z1, 'wall', { skip: [1, 2, 3, 4, 5] });
  k.span(x0, x1, 0, h, z1, z1 + 0.05, 'wall', { skip: [0, 1, 2, 3, 4] }); k.span(x1, x1 + 0.05, 0, h, z0, z1, 'wall', { skip: [0, 2, 3, 4, 5] });
  for (const [a, b, c, d] of [[-1.25, x1, z0, z0 + 0.02], [x0, x0 + 0.02, 0, z1]]) k.span(a, b, 0, 0.11, c, d, 'trim');
  // Bed: channelled headboard, box base, duvet, pillows, a folded throw
  for (let i = 0; i < 12; i++) k.box(0.235, 1.2, 0.12, 'bluegrey', 0.28 + i * 0.24, 0.1, -3.42, 0, 0, { r: 0.045 });
  k.box(2.1, 0.3, 2.2, 'walnut', 1.6, 0.08, -2.25, 0, 0, { r: 0.03 }); k.box(2, 0.22, 2.1, 'linen', 1.6, 0.36, -2.27, 0, 0, { r: 0.08 }); k.box(2.1, 0.16, 1.55, 'duvet', 1.6, 0.48, -1.98, 0, 0, { r: 0.075 });
  for (const s of [-0.5, 0.5]) { pillow(k, 'linen', 0.84, 0.52, 0.24, 1.6 + s, 0.86, -3.16, s * 0.04, -0.38); pillow(k, 'bluegrey', 0.6, 0.42, 0.2, 1.6 + s * 0.92, 0.8, -2.92, s * 0.1, -0.5); }
  k.box(2.12, 0.035, 0.5, 'sage', 1.6, 0.625, -1.55, 0, 0, { r: 0.012 }); k.box(0.02, 0.3, 0.5, 'sage', 0.54, 0.34, -1.55); k.box(0.02, 0.3, 0.5, 'sage', 2.66, 0.34, -1.55);
  for (const x of [0.12, 3.08]) {
    k.box(0.52, 0.42, 0.44, 'walnut', x, 0.12, -3.2, 0, 0, { r: 0.015 }); k.slab(0.46, 0.004, 0.006, 'iron', x, 0.33, -2.976); for (const s of [-0.2, 0.2]) k.cyl(0.015, 0.012, 0.12, 'brass', x + s, 0, -3.1, 10);
    k.cyl(0.085, 0.1, 0.02, 'brass', x, 0.54, -3.2, 28); k.cyl(0.05, 0.065, 0.26, 'brass', x, 0.56, -3.2, 24); k.put('shade', new THREE.CylinderGeometry(0.13, 0.18, 0.24, 36, 1, true), x, 0.95, -3.2);
    k.world.lamps.push({ at: new THREE.Vector3(x, 0.83, -3.2).applyMatrix4(k.frame).toArray(), size: [0.16, 0.16], col: [1, 0.72, 0.45], power: 0.28 }, { at: new THREE.Vector3(x, 1.09, -3.2).applyMatrix4(k.frame).toArray(), size: [0.16, 0.16], col: [1, 0.72, 0.45], power: 0.5, up: true });
  }
  k.slab(0.16, 0.025, 0.22, 'sage', 3.2, 0.54, -3.05, 0.2);
  k.slab(3.6, 0.016, 2.6, 'rug', 1.6, 0, -1.35);
  // Window with curtains, desk and chair, a screen on the wall, art
  k.span(x1 - 0.02, x1, 0.35, 2.55, -2.3, 0.9, 'daylight', { skip: [0, 2, 3, 4, 5] }); for (const z of [-2.3, -0.7, 0.9]) k.span(x1 - 0.05, x1, 0.32, 2.58, z - 0.025, z + 0.025, 'bronze'); for (const y of [0.32, 2.55]) k.span(x1 - 0.05, x1, y, y + 0.045, -2.3, 0.9, 'bronze');
  k.at(x1 - 0.16, -0.7, -Math.PI / 2, (s) => { curtain(s, 'linen', -2.1, -1.35, 0.02, 2.75, 0); curtain(s, 'linen', 1.35, 2.1, 0.02, 2.75, 0); });
  k.box(1.22, 0.7, 0.035, 'screen', -0.55, 1.15, -3.47, 0, 0, { r: 0.01 }); k.box(1.3, 0.32, 0.36, 'walnut', -0.55, 0.22, -3.3, 0, 0, { r: 0.012 });
  k.box(0.95, 0.035, 1.5, 'walnut', 3.9, 0.72, 2.2); for (const a of [1.5, 2.9]) for (const b of [3.5, 4.3]) k.slab(0.035, 0.72, 0.035, 'iron', b, 0, a);
  k.box(0.9, 0.62, 0.03, 'bronze', 1.6, 1.65, -3.485); k.slab(0.85, 0.57, 0.006, 'art', 1.6, 1.675, -3.466, 0, { uv: [1, 1, 5, 0] });
  // Bathroom behind a glass screen: vanity, basin, the leak, mirror, shower
  k.slab(3.2, 0.012, 3.6, 'bathtile', -2.9, 0, -1.7); k.span(x0, -1.3, 0, h, z0, z0 + 0.015, 'metro'); k.span(x0, x0 + 0.015, 0, h, z0, 0.1, 'metro');
  k.box(0.56, 0.3, 1.75, 'walnut', -4.2, 0.46, -1.6, 0, 0, { r: 0.012 }); k.box(0.6, 0.06, 1.8, 'marbledesk', -4.18, 0.76, -1.6, 0, 0, { r: 0.012 });
  k.cyl(0.23, 0.17, 0.13, 'white', -4.14, 0.82, -1.6, 40); k.cyl(0.2, 0.2, 0.004, 'basin', -4.14, 0.947, -1.6, 36); k.cyl(0.014, 0.014, 0.28, 'brass', -4.4, 0.82, -1.6, 12); k.slab(0.18, 0.016, 0.02, 'brass', -4.32, 1.085, -1.6);
  k.box(0.03, 1, 1.5, 'mirror', -4.46, 1.3, -1.6); k.put('lamp', new THREE.BoxGeometry(0.02, 0.02, 1.4), -4.44, 2.34, -1.6);
  k.put('puddle', new THREE.CircleGeometry(0.42, 40).rotateX(-Math.PI / 2).scale(1, 1, 1.35), -3.55, 0.016, -1.35);
  for (let i = 0; i < 3; i++) k.box(0.34, 0.07, 0.24, 'white', -4.2, 0.82 + i * 0.07, -2.25, 0, 0, { r: 0.03 });
  k.cyl(0.1, 0.1, 0.018, 'brass', -3.9, 2.25, -3.1, 28); k.slab(0.018, 0.018, 0.3, 'brass', -3.9, 2.27, -3.3); k.box(1.1, 0.04, 1.1, 'trim', -3.9, 0, -2.9);
  const pane = (w, hh, x, y, z, ry) => panes.push(new THREE.PlaneGeometry(w, hh).rotateY(ry).applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).premultiply(k.frame)));
  pane(3.4, 2.4, -1.3, 1.2, -1.8, Math.PI / 2); pane(1.1, 2.1, -3.32, 1.05, -2.95, Math.PI / 2);
  for (const z of [-3.48, -1.8, -0.1]) k.slab(0.03, 2.42, 0.03, 'bronze', -1.3, 0, z); k.slab(0.035, 0.035, 3.4, 'bronze', -1.3, 2.4, -1.8);
  // The housekeeper's cart
  k.at(0.35, 1.75, 0.35, (c) => {
    c.box(1, 0.04, 0.52, 'iron', 0, 0.14, 0); c.box(1, 0.04, 0.52, 'iron', 0, 0.86, 0); for (const a of [-0.47, 0.47]) for (const b of [-0.23, 0.23]) { c.cyl(0.014, 0.014, 0.9, 'steelTop', a, 0.12, b, 10); c.put('rubber', new THREE.CylinderGeometry(0.06, 0.06, 0.03, 18), a, 0.06, b, 0, 0, Math.PI / 2); }
    c.box(0.42, 0.6, 0.46, 'canvasbag', -0.25, 0.19, 0, 0, 0, { r: 0.06 });
    for (let i = 0; i < 4; i++) { c.box(0.44, 0.085, 0.36, 'white', 0.22, 0.19 + i * 0.09, 0, 0, 0, { r: 0.035 }); if (i < 3) c.box(0.46, 0.1, 0.36, 'white', -0.2, 0.9 + i * 0.1, 0, 0, 0, { r: 0.04 }); }
    for (let i = 0; i < 4; i++) { c.cyl(0.03, 0.03, 0.16, i % 2 ? 'bottle' : 'white', 0.18 + i * 0.085, 0.9, -0.1, 16); c.cyl(0.012, 0.018, 0.05, 'iron', 0.18 + i * 0.085, 1.06, -0.1, 12); }
  });
  k.cyl(0.28, 0.28, 0.4, 'sage', 3.1, 0.06, -0.1, 36); potted(k, 4.05, -2.9, 1.3);
  downlights(k, [[-3, -2.6], [-3, -0.8], [0.2, -1.6], [2.9, -1.6], [0.2, 1.2], [2.9, 1.2], [-3, 1.6]], h, 1.5);
  panel(k, -4.2, 4.2, -3.2, 3.2, h, 0.5, [1, 0.94, 0.86]);
}

const frameOf = (x, y, z, s, ry = 0) => new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z);
const LOBBY = frameOf(-1.35, 0.2, 1.85, 0.5);
/** Where the robot stands: behind the front desk */
export const DESK_SPOT = new THREE.Matrix4().makeTranslation(-2.4, 0, -3.02).premultiply(LOBBY);
export const ROOM_316 = new THREE.Vector3(70, 100, 0); // far above the city, out of every other view

export function buildRooms(world) {
  const open = (frame, metres, zone, fine) => Object.assign(kit(world, frame, { metres, fine }, zone), { frame });
  const panes316 = [];
  lobby(open(LOBBY, 2, '@lobby', 16));
  kitchen(open(frameOf(2.0425, 0.204, -1.125, 0.515, Math.PI / 2), 1 / 0.515, '@kitchen', 16));
  guestRoom(open(frameOf(...ROOM_316, 1), 1, '@316', 15), panes316);
  return { panes316 };
}
