// Places around the hotel, each on its own patch of the hotel's block: a pool garden on the left,
// a café terrace by the entrance, and the service yard and loading dock behind. Modelled in metres,
// then scaled to the hotel's units (one hotel bay of 1.2 is a 4 m room). Returns each place's ground point.
import * as THREE from 'three';
import { M, kit, person, shrub, bake } from './kit.js';

const S = 0.3;     // metres → scene units
const GROUND = 0.06; // top of the hotel block's paving

function lounger(k, x, z, ry, towel) {
  k.at(x, z, ry, (p) => {
    p.box(0.75, 0.32, 1.95, M.white, 0, 0, 0.1);
    p.box(0.7, 0.1, 1.3, M.linen, 0, 0.32, 0.4);
    p.box(0.7, 0.1, 0.75, M.linen, 0, 0.42, -0.55).rotation.x = 0.55; // head end raised
    if (towel) p.slab(0.5, 0.02, 0.9, towel, 0, 0.43, 0.45);
  });
}

function parasol(k, x, z, w = 2.6, round = true) {
  k.cyl(0.04, 0.05, 2.5, M.dark, x, 0, z, 8);
  if (round) k.cyl(0.03, w / 2, 0.45, M.sand, x, 2.3, z, 12);
  else k.slab(w, 0.08, w, M.sand, x, 2.45, z);
}

function palm(k, x, z, h) {
  k.cyl(0.14, 0.22, h, M.trunk, x, 0, z, 8);
  for (let i = 0; i < 7; i++) {
    const leaf = k.box(0.35, 0.06, 2.2, M.leaf, x, h - 0.05, z, (i / 7) * Math.PI * 2);
    leaf.rotation.order = 'YXZ'; // droop about the leaf's own axis, then fan around the trunk
    leaf.rotation.x = 0.35;
    leaf.translateZ(0.9);
  }
}

function poolGarden(k) {
  k.slab(18, 0.12, 46, M.deck, 0, 0, 0);
  // Pool: coping ring around a recessed water plane
  k.slab(8.8, 0.18, 0.5, M.stone, 1.5, 0, -14.25); k.slab(8.8, 0.18, 0.5, M.stone, 1.5, 0, 10.25);
  k.slab(0.5, 0.18, 24, M.stone, -2.65, 0, -2); k.slab(0.5, 0.18, 24, M.stone, 5.65, 0, -2);
  k.slab(7.8, 0.02, 24, M.water, 1.5, 0.12, -2); // sits just above the deck, no z-fighting
  person(k, 2.6, -4, 0.6, M.skin, { pose: 'stand', y: -0.95 });                   // swimmer, shoulders out
  for (let i = 0; i < 6; i++) {
    const z = -12 + i * 3.6;
    lounger(k, -5.6, z, Math.PI / 2, i % 3 === 0 ? M.teal : i % 2 ? M.white : null);
    if (i % 2 === 0) parasol(k, -5.8, z + 1.8);
  }
  person(k, -5.45, -12 + 0.1, Math.PI / 2, M.navy, { pose: 'lie' });
  person(k, -5.45, -4.8 + 0.1, Math.PI / 2, M.sage, { pose: 'lie', skin: M.skin2 });
  // Pool bar at the far end
  k.box(4.4, 1.1, 1, M.wood, 1.5, 0, 15); k.slab(4.8, 0.06, 1.3, M.stone, 1.5, 1.1, 15);
  parasol(k, -1.4, 16.4); parasol(k, 4.4, 16.4);
  for (const x of [0, 1.5, 3]) k.cyl(0.18, 0.18, 0.75, M.dark, x, 0, 13.9, 12);
  person(k, 1.5, 16, Math.PI, M.white);
  person(k, 0.2, 13.7, 0, M.sage, { pose: 'sit', skin: M.skin2 });
  // Planting along the hotel wall and the far edge
  for (let z = -20; z <= 18; z += 4) { k.box(1.2, 0.6, 3.2, M.stone, 8.2, 0, z); shrub(k, 8.2, z, 0.9, 0.5); }
  for (const z of [-20, -8, 4]) palm(k, -8.6, z, 6);
  for (let x = -8; x <= 8; x += 2) k.slab(1.9, 1.1, 0.06, M.glass, x, 0.12, 22.6);                  // glass fence
}

function cafe(k) {
  k.slab(18, 0.12, 10.4, M.oak, 0, 0, 0);
  k.box(18, 0.55, 0.7, M.stone, 0, 0.12, 4.9);
  for (let x = -8.25; x <= 8.25; x += 1.5) shrub(k, x, 4.9, 0.45, 0.6);
  const tables = [[-6, -1], [-2, 1.2], [2, -1], [6, 1.2]];
  tables.forEach(([x, z], i) => {
    k.cyl(0.05, 0.25, 0.72, M.dark, x, 0.12, z, 10);
    k.cyl(0.5, 0.5, 0.04, M.white, x, 0.84, z, 24);
    k.cyl(0.05, 0.04, 0.1, M.white, x - 0.15, 0.88, z + 0.1, 8);
    for (const a of [0, 2.1, 4.2]) {
      const cx = x + Math.sin(a) * 0.85, cz = z + Math.cos(a) * 0.85;
      k.at(cx, cz, a + Math.PI, (c) => { c.box(0.46, 0.46, 0.44, M.wood, 0, 0.12, 0); c.box(0.46, 0.45, 0.06, M.wood, 0, 0.58, -0.2); });
    }
    parasol(k, x, z, 3, false);
    if (i % 2 === 0) person(k, x + Math.sin(0) * 0.85, z + 0.85, Math.PI, i ? M.sage : M.fabric, { pose: 'sit', y: 0.12 });
    if (i === 2) person(k, x + Math.sin(2.1) * 0.85, z + Math.cos(2.1) * 0.85, 2.1 + Math.PI, M.navy, { pose: 'sit', y: 0.12, skin: M.skin2 });
  });
  person(k, 0.2, -2.6, 0.4, M.white, { legs: M.dark, y: 0.12 });                     // waiter
  k.cyl(0.25, 0.25, 0.03, M.steel, 0.5, 1.15, -2.4, 16);
}

function serviceYard(k) {
  k.slab(36, 0.1, 20, M.concrete, 0, 0, 0);
  for (let x = -16; x <= 16; x += 4) k.slab(0.15, 0.01, 7, M.paint, x, 0.1, 1);              // parking bays
  // Dock: raised platform against the hotel's back wall, two roller doors (one open)
  k.slab(17, 1.2, 3.2, M.stone, -5, 0, 8.3);
  for (let x = -12.5; x <= 2.5; x += 2.5) k.box(0.4, 0.5, 0.25, M.dark, x, 0.5, 6.6);
  k.slab(3.4, 3, 0.1, M.steel, -9, 1.2, 9.75); k.slab(3.4, 3, 0.1, M.cut, -2.5, 1.2, 9.75);
  // Delivery van backed up to the dock
  k.at(-2.5, 3.4, 0, (v) => {
    v.box(2.3, 2.6, 4.4, M.white, 0, 0.55, 0);
    v.box(2.2, 1.7, 1.7, M.white, 0, 0.55, -3);
    v.slab(1.9, 0.6, 0.05, M.cut, 0, 1.45, -3.86);
    v.slab(0.03, 0.25, 3.6, M.teal, 1.16, 1.9, 0.2);
    for (const [x, z] of [[-1.05, -3], [1.05, -3], [-1.05, 1.3], [1.05, 1.3]]) {
      const w = v.cyl(0.42, 0.42, 0.3, M.dark, x, 0.42, z, 16);
      w.rotation.z = Math.PI / 2; w.position.y = 0.42;
    }
  });
  // Pallets, towel cages and boxes on the dock
  for (const [x, n] of [[-12, 3], [-10.4, 2], [-6.4, 3]]) {
    k.slab(1.2, 0.15, 1, M.wood, x, 1.2, 8);
    for (let i = 0; i < n; i++) k.box(1.1, 0.45, 0.9, M.card, x, 1.35 + i * 0.46, 8);
  }
  for (const x of [-13.5, -4.6]) {
    k.slab(0.9, 0.08, 0.7, M.steel, x, 1.3, 9);
    for (let i = 0; i < 5; i++) k.box(0.8, 0.22, 0.6, i % 2 ? M.white : M.linen, x, 1.4 + i * 0.23, 9);
  }
  person(k, -8, 7.7, 0.4, M.navy, { y: 1.2 });
  person(k, 0.3, 4.6, -0.9, M.teal, { skin: M.skin2 });
  k.box(0.55, 0.9, 0.3, M.card, 0.8, 0.1, 4.2);
  // Bins and bollards
  for (const x of [13, 15.2]) k.box(2, 1.4, 1.3, M.sage, x, 0.1, 8.6);
  for (let x = 4; x <= 10; x += 2) k.cyl(0.12, 0.12, 0.9, M.paint, x, 0.1, 6.8, 10);
}

/** Builds the three outdoor places. Returns their ground points (scene units) for the camera. */
export function buildPlaces(scene) {
  const place = (x, z, build) => {
    const g = new THREE.Group();
    g.position.set(x, GROUND, z);
    g.scale.setScalar(S);
    build(kit(g));
    scene.add(bake(g));
    return new THREE.Vector3(x, GROUND, z);
  };
  return {
    pool: place(-7.4, -2.6, poolGarden),
    cafe: place(-7.35, 6.1, cafe),
    dock: place(1.5, -7, serviceYard),
  };
}
