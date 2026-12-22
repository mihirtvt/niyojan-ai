// Cars: parked along the kerbs, in the car park and at the entrance. Modelled in metres, length along z, front at +z.
import * as THREE from 'three';
import { kit, loft } from './kit.js';
import { H } from './hotel.js';

const S = 0.3, wheelAt = [1.36, -1.36];
const BODY = loft([[-2.24, 0.55, 0.1, 0, 0.62, 3], [-2.2, 0.76, 0.24, 0, 0.62, 3.4], [-1.95, 0.87, 0.31, 0, 0.62, 3.8], [-1.0, 0.9, 0.32, 0, 0.6, 4], [0.5, 0.9, 0.31, 0, 0.59, 4], [1.5, 0.88, 0.27, 0, 0.56, 3.8], [2.05, 0.8, 0.2, 0, 0.51, 3.2], [2.24, 0.6, 0.11, 0, 0.47, 3]], { seg: 20, sub: 2 });
const CABIN = loft([[-1.95, 0.6, 0.02, 0, 0.88, 4], [-1.5, 0.68, 0.2, 0, 1.03, 4], [-0.95, 0.7, 0.29, 0, 1.12, 4], [-0.1, 0.7, 0.3, 0, 1.14, 4], [0.35, 0.68, 0.25, 0, 1.09, 4], [1.15, 0.62, 0.02, 0, 0.84, 4]], { seg: 16, sub: 2 });
const ROOF = loft([[-1.3, 0.5, 0.01, 0, 1.33, 4], [-0.95, 0.6, 0.03, 0, 1.4, 4], [-0.1, 0.61, 0.03, 0, 1.43, 4], [0.28, 0.54, 0.012, 0, 1.36, 4]], { seg: 12, sub: 2 });
const TYRE = new THREE.CylinderGeometry(0.325, 0.325, 0.22, 20), RIM = new THREE.CylinderGeometry(0.21, 0.23, 0.232, 14), ARCH = new THREE.CylinderGeometry(0.385, 0.385, 1.79, 22);

function car(k, x, z, ry, paint, taxi) {
  k.at(x, z, ry, (c) => {
    c.put(paint, BODY, 0, 0, 0); c.put('carglass', CABIN, 0, 0, 0); c.put(paint, ROOF, 0, 0, 0);
    for (const s of [-1, 1]) { c.slab(0.03, 0.42, 0.06, 'rubber', s * 0.685, 0.9, -0.3); c.box(0.12, 0.1, 0.16, paint, s * 0.93, 0.92, 0.72); c.slab(0.012, 0.03, 0.16, 'steel', s * 0.905, 0.76, -0.55); c.box(0.36, 0.09, 0.1, 'lamphead', s * 0.56, 0.55, 2.13, s * 0.3); c.box(0.34, 0.09, 0.06, 'tail', s * 0.55, 0.72, -2.2, s * -0.2); }
    for (const q of wheelAt) { c.put('rubber', ARCH, 0, 0.35, q, 0, 0, Math.PI / 2); for (const s of [-0.8, 0.8]) { c.put('rubber', TYRE, s, 0.325, q, 0, 0, Math.PI / 2); c.put('steel', RIM, s, 0.325, q, 0, 0, Math.PI / 2); } }
    c.box(1.0, 0.14, 0.06, 'rubber', 0, 0.34, 2.2); c.slab(0.5, 0.11, 0.02, 'white', 0, 0.46, -2.25);
    if (taxi) c.box(0.42, 0.13, 0.16, 'white', 0, 1.45, -0.2);
  });
}

export function buildCars(world) {
  const k = kit(world, new THREE.Matrix4().makeScale(S, S, S), { fine: 3 }), side = Math.PI / 2, put = (x, z, ry, paint, taxi) => car(k, x / S, z / S, ry, paint, taxi);
  put(0.5, H + 6.42, side, 'taxi', true); put(3.4, H + 6.42, side, 'carblack');                                  // at the entrance
  [['carwhite', -9.6], ['cargrey', -11.5], ['carblue', -15.6]].forEach(([p, x]) => put(x, H + 6.42, side, p));  // along the front road
  put(-5.5, 14.7, -side, 'carblack'); put(20, 14.7, -side, 'carwhite'); put(8.2, 11.6, side, 'cargrey');         // driving
  [['cargrey', -3.6], ['carwhite', -6.2], ['carred', -11]].forEach(([p, z]) => put(9.42, z, Math.PI, p)); put(13.6, -2, 0, 'carblue'); put(10.6, -17, Math.PI, 'carblack');
  [['carwhite', 0], ['cargrey', 1], ['carblack', 3], ['carblue', 4], ['carwhite', 6], ['carred', 7]].forEach(([p, i]) => put(19.35 + i * 2.6, i % 2 ? 4.6 : -1.1, i % 3 ? 0 : Math.PI, p)); // in the car park
}
