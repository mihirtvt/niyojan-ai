// The places round the hotel: the pool garden on the left, the café terrace by the entrance, the service yard behind.
// Modelled in metres, then scaled to the hotel (one 1.2 bay is a 4 m room).
import * as THREE from 'three';
import { kit, hash } from './kit.js';

const S = 0.3, GROUND = 0.06;

function lounger(k, x, z, ry, towel) {
  k.at(x, z, ry, (p) => {
    for (const s of [-0.34, 0.34]) { p.slab(0.05, 0.06, 1.95, 'teak', s, 0.24, 0.1); for (const q of [-0.7, 0.9]) p.slab(0.05, 0.24, 0.05, 'teak', s, 0, q); }
    for (let i = 0; i < 9; i++) p.slab(0.64, 0.025, 0.09, 'teak', 0, 0.28, -0.1 + i * 0.13);
    p.box(0.64, 0.09, 1.28, 'linen', 0, 0.31, 0.42); p.box(0.64, 0.09, 0.78, 'linen', 0, 0.45, -0.5, 0, 0.5); p.box(0.4, 0.1, 0.22, 'linen', 0, 0.66, -0.72, 0, 0.5);
    if (towel) p.slab(0.5, 0.02, 0.9, towel, 0, 0.4, 0.5);
  });
}

function parasol(k, x, z, w, square) {
  k.cyl(0.28, 0.3, 0.07, 'iron', x, 0, z, 20); k.cyl(0.025, 0.03, 2.5, 'teak', x, 0, z, 10);
  const sides = square ? 4 : 8, r = square ? w / Math.SQRT2 : w / 2;
  k.put('canvas', new THREE.ConeGeometry(r, 0.42, sides, 1, true), x, 2.5, z, square ? Math.PI / 4 : 0);
  k.put('canvas', new THREE.CylinderGeometry(r, r, 0.14, sides, 1, true), x, 2.22, z, square ? Math.PI / 4 : 0);
  k.put('canvasIn', new THREE.ConeGeometry(r * 0.99, 0.4, sides, 1, true).scale(-1, 1, 1), x, 2.48, z, square ? Math.PI / 4 : 0);
  k.ball(0.04, 'teak', x, 2.74, z);
}

function chair(k, x, z, ry, y) {
  k.at(x, z, ry, (c) => {
    for (const a of [-0.2, 0.2]) { c.slab(0.035, 0.44, 0.035, 'teak', a, 0, 0.2); c.slab(0.035, 0.86, 0.035, 'teak', a, 0, -0.2); c.slab(0.04, 0.03, 0.42, 'teak', a, 0.62, 0); c.slab(0.035, 0.2, 0.035, 'teak', a, 0.44, 0.19); }
    c.box(0.42, 0.05, 0.42, 'linen', 0, 0.43, 0); for (const q of [0.56, 0.67, 0.78]) c.slab(0.4, 0.06, 0.02, 'teak', 0, q, -0.2);
  }, y);
}

function pool(k) {
  k.slab(18, 0.12, 46, 'deck', 0, 0, 0, 0, { fine: 7, skip: [3] });
  for (const [w, d, x, z] of [[8.8, 0.5, 1.5, -14.25], [8.8, 0.5, 1.5, 10.25], [0.5, 24, -2.65, -2], [0.5, 24, 5.65, -2]]) k.slab(w, 0.18, d, 'trim', x, 0, z);
  k.put('water', new THREE.PlaneGeometry(7.8, 24).rotateX(-Math.PI / 2), 1.5, 0.135, -2, 0, 0, 0, { fine: 5 });
  for (const s of [-0.22, 0.22]) { k.cyl(0.022, 0.022, 0.9, 'steel', 5.2, 0.1, 6 + s, 10); k.slab(0.5, 0.044, 0.044, 'steel', 5.42, 0.98, 6 + s); k.cyl(0.022, 0.022, 0.9, 'steel', 5.64, 0.1, 6 + s, 10); }
  for (let i = 0; i < 6; i++) {
    const z = -12 + i * 3.6;
    lounger(k, -5.6, z, Math.PI / 2, i % 3 === 0 ? 'towel' : i % 2 ? 'white' : null);
    if (i % 2 === 0) parasol(k, -5.8, z + 1.8, 2.6); else { k.cyl(0.24, 0.24, 0.03, 'teak', -5.9, 0.4, z + 1.7, 18); k.cyl(0.03, 0.03, 0.4, 'teak', -5.9, 0.02, z + 1.7, 8); }
  }
  // The pool bar
  k.box(4.4, 1.05, 1, 'walnut', 1.5, 0.12, 15); for (let i = 0; i < 18; i++) k.slab(0.04, 1, 0.03, 'walnut', -0.6 + i * 0.247, 0.14, 14.49);
  k.box(4.8, 0.07, 1.3, 'trim', 1.5, 1.17, 15); parasol(k, -1.4, 16.4, 2.6); parasol(k, 4.4, 16.4, 2.6);
  for (const x of [0, 1.5, 3]) { k.cyl(0.18, 0.16, 0.07, 'walnut', x, 0.78, 13.9, 18); k.cyl(0.025, 0.025, 0.7, 'iron', x, 0.1, 13.9, 8); k.cyl(0.19, 0.19, 0.02, 'iron', x, 0.12, 13.9, 18); }
  for (let i = 0; i < 6; i++) k.cyl(0.035, 0.035, 0.24, i % 2 ? 'bottle' : 'brass', 0.4 + i * 0.14, 1.24, 15.2, 10);
  // Planting along the hotel wall, palms on the far side, a glass fence at the end
  for (let z = -20; z <= 18; z += 4) { k.box(1.2, 0.6, 3.2, 'planter', 8.2, 0.1, z); k.slab(1.05, 0.02, 3, 'soil', 8.2, 0.69, z); for (const q of [-1, 0, 1]) k.grow('shrub', 8.2, 1.1, z + q * 1.02, 0.6); }
  for (const z of [-20, -8, 4]) { k.grow('palm', -8.1, 0.1, z, 6); k.box(1.2, 0.35, 1.2, 'planter', -8.1, 0.1, z); k.slab(1, 0.02, 1, 'soil', -8.1, 0.44, z); }
  for (let x = -8; x <= 8; x += 2) { k.slab(0.05, 1.15, 0.05, 'steel', x - 1, 0.1, 22.6); k.slab(1.94, 0.04, 0.05, 'steel', x, 1.22, 22.6); }
}

function cafe(k) {
  k.slab(18, 0.12, 10.4, 'oakdeck', 0, 0, 0, 0, { fine: 10, skip: [3] });
  k.box(18, 0.55, 0.7, 'planter', 0, 0.12, 4.9); k.slab(17.7, 0.02, 0.5, 'soil', 0, 0.66, 4.9);
  for (let x = -8.4; x <= 8.4; x += 1.05) k.grow('shrub', x, 0.95, 4.9, 0.42);
  [[-6, -1], [-2, 1.2], [2, -1], [6, 1.2]].forEach(([x, z], i) => {
    k.cyl(0.03, 0.03, 0.7, 'iron', x, 0.12, z, 10); k.cyl(0.24, 0.26, 0.03, 'iron', x, 0.12, z, 20); k.cyl(0.5, 0.5, 0.035, 'trim', x, 0.82, z, 32);
    for (const a of [0.4, 2.5, 4.6]) { const q = a + i; k.cyl(0.035, 0.028, 0.08, 'white', x + Math.sin(q) * 0.26, 0.86, z + Math.cos(q) * 0.26, 14); k.cyl(0.07, 0.05, 0.012, 'white', x + Math.sin(q) * 0.26, 0.855, z + Math.cos(q) * 0.26, 18); }
    for (const a of [0, 2.1, 4.2]) chair(k, x + Math.sin(a) * 0.85, z + Math.cos(a) * 0.85, a + Math.PI, 0.12);
    parasol(k, x, z, 3, true);
  });
}

function wheel(v, x, z) {
  v.put('rubber', new THREE.CylinderGeometry(0.4, 0.4, 0.26, 24), x, 0.4, z, 0, 0, Math.PI / 2); v.put('steel', new THREE.CylinderGeometry(0.22, 0.24, 0.27, 20), x, 0.4, z, 0, 0, Math.PI / 2);
}

function yard(k) {
  k.slab(36, 0.1, 20, 'yard', 0, 0, 0, 0, { fine: 6, skip: [3] });
  for (let x = -16; x <= 16; x += 4) k.slab(0.12, 0.005, 7, 'yellow', x, 0.1, 1);
  k.slab(17, 1.2, 3.2, 'trim', -5, 0, 8.3); k.slab(17, 0.1, 0.08, 'yellow', -5, 1.08, 6.68);
  for (let x = -12.5; x <= 2.5; x += 2.5) k.box(0.35, 0.5, 0.22, 'rubber', x, 0.5, 6.6);
  k.at(-2.5, 3.4, 0, (v) => {                         // delivery van, backed up to the dock
    v.box(2.2, 2.35, 4.5, 'white', 0, 0.62, 0.1, 0, 0, { r: 0.12 }); v.box(2.1, 1.1, 1.9, 'white', 0, 0.5, -3.1, 0, 0, { r: 0.22 });
    v.box(1.96, 0.95, 1.3, 'screen', 0, 1.5, -2.6, 0, 0, { r: 0.2 }); v.box(1.9, 0.1, 1.15, 'white', 0, 2.4, -2.5); v.box(2.12, 0.28, 0.2, 'rubber', 0, 0.42, -4);
    for (const s of [-0.75, 0.75]) { v.box(0.36, 0.2, 0.08, 'lamphead', s, 0.95, -4.02); v.box(0.1, 0.22, 0.1, 'rubber', s * 1.52, 1.6, -3.3); }
    v.slab(0.02, 0.22, 3.6, 'towel', 1.105, 1.9, 0.2); v.slab(0.02, 0.22, 3.6, 'towel', -1.105, 1.9, 0.2);
    for (const z of [-3, 1.4]) for (const s of [-0.98, 0.98]) wheel(v, s, z);
  });
  for (const [x, n] of [[-12, 3], [-10.4, 2], [-6.4, 3]]) {
    for (const q of [-0.4, 0, 0.4]) k.slab(1.2, 0.09, 0.1, 'wood', x, 1.2, 8 + q); for (let i = 0; i < 6; i++) k.slab(0.15, 0.025, 1, 'wood', x - 0.5 + i * 0.2, 1.29, 8);
    for (let i = 0; i < n; i++) for (const s of [-0.28, 0.28]) { k.box(0.53, 0.43, 0.9, 'card', x + s, 1.32 + i * 0.44, 8 + hash(x + i) * 0.04); k.slab(0.06, 0.005, 0.9, 'tape', x + s, 1.752 + i * 0.44, 8 + hash(x + i) * 0.04); }
  }
  for (const x of [-13.5, -4.6]) { k.slab(0.9, 0.06, 0.7, 'steel', x, 1.3, 9); for (const s of [-0.43, 0.43]) k.slab(0.03, 1.5, 0.7, 'steel', x + s, 1.3, 9); for (let i = 0; i < 5; i++) k.box(0.78, 0.2, 0.6, i % 2 ? 'white' : 'linen', x, 1.38 + i * 0.22, 9); }
  for (const x of [13, 15.2]) { k.box(2, 1.15, 1.2, 'bin', x, 0.2, 8.6); k.box(2.06, 0.14, 1.3, 'rubber', x, 1.34, 8.6, 0, 0.06); for (const s of [-0.8, 0.8]) k.cyl(0.09, 0.09, 0.12, 'rubber', x + s, 0.1, 8.1, 12); }
  for (let x = 4; x <= 10; x += 2) { k.cyl(0.1, 0.1, 0.9, 'yellow', x, 0.1, 6.8, 16); k.ball(0.1, 'yellow', x, 1, 6.8); }
}

export function buildPlaces(world) {
  for (const [x, z, build] of [[-7.4, -2.6, pool], [-7.35, 6.1, cafe], [1.5, -7, yard]]) {
    build(kit(world, new THREE.Matrix4().makeScale(S, S, S).setPosition(x, GROUND, z), { fine: 12 }));
  }
}
