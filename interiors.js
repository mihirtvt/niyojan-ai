// Rooms inside the hotel, shown as cut-away models floating high above the city, where the studio fog
// hides everything else: the lobby and front desk, the kitchen line, and guest room 316. Modelled in metres.
import * as THREE from 'three';
import { M, kit, person, shrub, bake } from './kit.js';

const ALT = 100; // high enough that the city below is fully inside the fog

/** Floor slab plus back and left walls, with dark section caps where the walls are cut. */
function shell(k, w, d, h, floor, wall) {
  k.slab(w, 0.3, d, floor, 0, -0.3, 0);
  k.slab(w + 0.3, 0.25, d + 0.3, M.cut, -0.15, -0.55, -0.15);
  k.slab(w, h, 0.25, wall, 0, 0, -d / 2 - 0.125);
  k.slab(0.25, h, d + 0.25, wall, -w / 2 - 0.125, 0, -0.125);
  k.slab(w + 0.25, 0.03, 0.25, M.cut, -0.125, h, -d / 2 - 0.125);
  k.slab(0.25, 0.03, d + 0.25, M.cut, -w / 2 - 0.125, h, -0.125);
}

function plant(k, x, z, r = 0.55) {
  k.cyl(0.32, 0.25, 0.6, M.stone, x, 0, z, 16);
  shrub(k, x, z, r, 0.55);
}

function lobby(k) {
  shell(k, 10, 8, 3.4, M.terrazzo, M.stone);
  for (let x = -4.8; x <= -0.6; x += 0.22) k.slab(0.1, 3.4, 0.06, M.wood, x, 0, -3.97);      // timber slat wall
  k.add(new THREE.TorusGeometry(0.34, 0.045, 10, 40), M.teal, -2.7, 2.5, -3.9);              // Manas mark
  for (const z of [-2, 1]) {                                                                  // windows in the side wall
    k.slab(0.08, 2.4, 2.2, M.glass, -5.0, 0.5, z);
    k.slab(0.12, 0.08, 2.3, M.dark, -4.98, 0.46, z); k.slab(0.12, 0.08, 2.3, M.dark, -4.98, 2.9, z);
  }
  // Front desk with two staff and a guest checking in
  k.box(3.8, 1.05, 0.8, M.stone, -2.4, 0, -2.2);
  k.slab(3.9, 0.06, 0.95, M.wood, -2.4, 1.05, -2.2);
  for (const x of [-3.4, -1.5]) k.slab(0.5, 0.32, 0.03, M.dark, x, 1.11, -2.45);
  person(k, -3.3, -3.1, 0, M.navy);
  person(k, -1.5, -3.1, 0, M.navy, { skin: M.skin2 });
  person(k, -2.2, -1.2, Math.PI, M.sage);
  k.box(0.45, 0.65, 0.25, M.dark, -1.6, 0, -0.9);
  for (const x of [-3.6, -2.4, -1.2]) {                                                       // pendants
    k.cyl(0.006, 0.006, 1.2, M.dark, x, 2.2, -2.2, 4);
    k.ball(0.16, M.warm, x, 2.15, -2.2);
  }
  // Lounge
  k.slab(3.8, 0.02, 2.8, M.fabric, 2.6, 0, -1.6);
  k.at(2.6, -3.4, 0, (s) => {
    s.box(2.4, 0.42, 0.95, M.sage, 0, 0, 0);
    s.box(2.4, 0.5, 0.22, M.sage, 0, 0.35, -0.38);
    s.box(0.22, 0.6, 0.95, M.sage, -1.2, 0, 0); s.box(0.22, 0.6, 0.95, M.sage, 1.2, 0, 0);
  });
  k.cyl(0.55, 0.55, 0.38, M.wood, 2.6, 0, -1.8, 24);
  for (const x of [1.7, 3.5]) k.at(x, -0.5, Math.PI, (c) => { c.box(0.85, 0.42, 0.8, M.linen, 0, 0, 0); c.box(0.85, 0.42, 0.2, M.linen, 0, 0.32, -0.32); });
  person(k, 2.1, -3.2, 0, M.fabric, { pose: 'sit', y: 0, skin: M.skin2 });
  plant(k, 4.4, -3.5, 0.7); plant(k, -4.4, 3.4); plant(k, 4.4, 3.4, 0.45);
}

function kitchen(k) {
  shell(k, 10, 7, 3.2, M.concrete, M.tile);
  // Back line: range under the hood, then plating counter with shelves
  k.box(9.4, 0.9, 0.8, M.steel, -0.2, 0, -3.05);
  for (let i = 0; i < 4; i++) {
    const x = -4 + i * 0.9;
    k.cyl(0.18, 0.18, 0.03, M.dark, x, 0.9, -3.05, 16);
    k.cyl(0.2, 0.18, i % 2 ? 0.25 : 0.4, M.steel, x, 0.93, -3.05, 16);
  }
  k.slab(4.2, 0.7, 1, M.steel, -2.65, 2.2, -2.95);
  for (const y of [1.55, 2.15]) k.slab(4.4, 0.04, 0.4, M.steel, 2.4, y, -3.2);
  for (let x = 0.6; x <= 4.2; x += 0.6) for (let n = 0; n < 4; n++) k.cyl(0.13, 0.12, 0.025, M.white, x, 1.6 + n * 0.03, -3.2, 16);
  // The pass: island with heat-lamp shelf and plates going out
  k.box(5, 0.9, 1.1, M.steel, 0.4, 0, -0.4);
  k.slab(5, 0.05, 0.45, M.steel, 0.4, 1.65, -0.4);
  for (const x of [-1.6, 0.4, 2.4]) k.slab(0.025, 0.75, 0.025, M.steel, x, 0.9, -0.4);
  for (let x = -1.5; x <= 2.3; x += 0.95) {
    k.cyl(0.08, 0.1, 0.08, M.warm, x, 1.57, -0.4, 12);
    k.cyl(0.16, 0.13, 0.025, M.white, x, 0.9, -0.4, 18);
    k.ball(0.06, M.paint, x + 0.03, 0.95, -0.38); k.ball(0.05, M.leaf, x - 0.05, 0.94, -0.44);
  }
  // Prep table: boards and a bowl of eggs
  k.box(2.2, 0.9, 0.9, M.steel, -3.6, 0, 1.6);
  k.slab(0.6, 0.04, 0.4, M.wood, -4.1, 0.9, 1.6);
  k.cyl(0.25, 0.18, 0.14, M.steel, -3.2, 0.9, 1.6, 18);
  for (let i = 0; i < 7; i++) k.ball(0.045, M.white, -3.2 + Math.cos(i) * 0.12, 1.05, 1.6 + Math.sin(i) * 0.12);
  // Chefs
  person(k, -3.1, -2.2, Math.PI, M.white, { legs: M.dark, hat: true });
  person(k, 0.6, -1.3, Math.PI, M.white, { legs: M.dark, hat: true, skin: M.skin2 });
  person(k, -3.6, 2.4, Math.PI, M.white, { legs: M.dark, hat: true });
  person(k, 1.4, 0.6, Math.PI, M.navy);                                                         // server at the pass
  // Manas on the wall: the morning's covers
  k.slab(0.06, 0.7, 1.2, M.dark, -4.95, 1.5, -1);
  k.slab(0.02, 0.05, 0.8, M.teal, -4.91, 1.9, -1);
  k.slab(0.06, 2.3, 1.2, M.steel, -4.95, 0, 2.2);                                              // walk-in door
}

function guestRoom(k, beacon) {
  shell(k, 9, 7, 3, M.oak, M.stone);
  // Bedroom
  k.box(2.5, 1.3, 0.14, M.fabric, 1.6, 0, -3.43);
  k.box(2, 0.45, 2.1, M.wood, 1.6, 0, -2.3);
  k.box(1.95, 0.26, 2.05, M.linen, 1.6, 0.45, -2.3);
  k.box(1.6, 0.18, 0.4, M.linen, 1.6, 0.68, -3.05);
  k.slab(2, 0.03, 0.5, M.sage, 1.6, 0.71, -1.6);
  for (const x of [0.25, 2.95]) {
    k.box(0.5, 0.5, 0.42, M.wood, x, 0, -3.1);
    k.cyl(0.06, 0.08, 0.35, M.brass, x, 0.5, -3.1, 10);
    k.cyl(0.14, 0.18, 0.24, M.warm, x, 0.85, -3.1, 16);
  }
  k.slab(1.4, 2.2, 0.06, M.glass, 3.9, 0.5, -3.47);                                            // window
  k.slab(0.5, 2.7, 0.08, M.linen, 4.3, 0, -3.4);
  k.box(1.4, 0.75, 0.6, M.wood, 3.6, 0, 0.8);                                                   // desk and chair
  k.box(0.5, 0.45, 0.5, M.dark, 3.6, 0, 1.4);
  k.slab(1.2, 0.7, 0.04, M.dark, -0.3, 1.1, -3.45);                                             // TV
  // Bathroom behind a glass screen, with the leaking basin
  k.slab(3.2, 0.03, 3.6, M.tile, -2.9, 0, -1.7);
  k.slab(0.06, 2.4, 3.2, M.glass, -1.3, 0.03, -1.9);
  k.box(0.6, 0.85, 1.7, M.stone, -4.15, 0, -1.6);
  k.cyl(0.22, 0.16, 0.12, M.white, -4.1, 0.85, -1.6, 20);
  k.slab(0.06, 0.25, 0.04, M.steel, -4.35, 0.95, -1.6);
  k.slab(0.03, 1, 1.4, M.steel, -4.47, 1.25, -1.6);                                             // mirror
  k.cyl(0.35, 0.35, 0.006, M.water, -3.6, 0.03, -1.2, 24);                                      // the leak
  k.slab(1.1, 0.05, 1.1, M.stone, -3.9, 0, -3);                                                 // shower
  k.slab(0.04, 2.1, 1.1, M.glass, -3.33, 0.05, -3);
  // Housekeeper and cart
  person(k, -0.7, 0.6, -2.2, M.sage, { skin: M.skin2 });
  k.box(1.2, 0.95, 0.5, M.dark, 0.6, 0, 1.9);
  for (let i = 0; i < 3; i++) k.box(0.5, 0.15, 0.4, M.white, 0.35, 0.95 + i * 0.16, 1.9);
  plant(k, 4, -2.4, 0.4);
  beacon.position.set(-4.1, 1.75, -1.6);
  k.group.add(beacon);
}

/** Builds the three interiors. Returns their floor points and the beacon recoloured by room 316's state. */
export function buildInteriors(scene) {
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 }));
  beacon.userData.live = true;
  const place = (x, build) => {
    const g = new THREE.Group();
    g.position.set(x, ALT, 0);
    build(kit(g));
    scene.add(bake(g));
    return new THREE.Vector3(x, ALT, 0);
  };
  return {
    lobby: place(-70, lobby),
    kitchen: place(0, kitchen),
    room: place(70, (k) => guestRoom(k, beacon)),
    beacon,
  };
}
