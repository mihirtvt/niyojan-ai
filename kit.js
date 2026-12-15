// A tiny modelling kit for the places around and inside the hotel: soft-edged boxes, cylinders, people,
// and bake(), which merges a finished place into one mesh per material so each place costs a handful of draw calls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
export const M = {
  stone: std(0xe7e4de, 0.85), deck: std(0xd8d3ca, 0.9), concrete: std(0xa9adb2, 0.95), terrazzo: std(0xcdc7bd, 0.55),
  wood: std(0x8a6446, 0.6), oak: std(0xc49e76, 0.65), dark: std(0x2a2d33, 0.5), navy: std(0x2b3442, 0.8),
  linen: std(0xf4f2ee, 0.95), fabric: std(0x9aa3ad, 0.95), sage: std(0x8c9a85, 0.95), sand: std(0xe9e1d3, 0.95),
  brass: std(0xb8925a, 0.35, { metalness: 0.8 }), steel: std(0xc9ced4, 0.3, { metalness: 0.85 }), tile: std(0xf2f2ef, 0.4),
  leaf: std(0x5f7a52, 0.9), trunk: std(0x6b5a48, 1), card: std(0xc49a6c, 0.9), paint: std(0xd8b13a, 0.7),
  skin: std(0xc89f84, 0.8), skin2: std(0x8d6449, 0.8), cut: std(0x34373d, 0.9), white: std(0xfafafa, 0.6),
  teal: std(0x19d3c0, 0.4, { emissive: 0x19d3c0, emissiveIntensity: 0.6 }),
  warm: std(0xfff1d6, 0.5, { emissive: 0xffd29a, emissiveIntensity: 1.4 }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x4fb8c4, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.9 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xb9d3dc, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }),
};

/** Shapes placed by their base (y is the bottom), inside `group`. */
export function kit(group) {
  const add = (geo, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    group.add(m);
    return m;
  };
  const k = {
    group, add,
    box: (w, h, d, mat, x, y, z, ry) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.15), mat, x, y + h / 2, z, ry),
    slab: (w, h, d, mat, x, y, z, ry) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, ry),
    cyl: (rt, rb, h, mat, x, y, z, seg = 18) => add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y + h / 2, z),
    ball: (r, mat, x, y, z) => add(new THREE.SphereGeometry(r, 18, 12), mat, x, y, z),
    /** A sub-assembly at (x, z) turned by ry: build(kit) draws it in its own frame. */
    at: (x, z, ry, build, y = 0) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = ry;
      group.add(g);
      build(kit(g));
      return g;
    },
  };
  return k;
}

/** A stylised figure, about 1.7 m, facing +z. pose: 'stand' | 'sit' | 'lie'. */
const EXPORT = new URLSearchParams(location.search).has('export'); // photo-real renders leave the stylised figures out
export function person(k, x, z, ry, top, { legs = M.navy, skin = M.skin, pose = 'stand', hat = false, y = 0 } = {}) {
  if (EXPORT) return;
  k.at(x, z, ry, (p) => {
    if (pose === 'lie') {
      p.box(0.42, 0.22, 1.25, top, 0, 0, 0);
      p.ball(0.12, skin, 0, 0.14, -0.78);
      return;
    }
    const sit = pose === 'sit';
    const hip = sit ? 0.46 : 0.86;
    if (sit) { p.box(0.36, 0.16, 0.48, legs, 0, hip - 0.12, 0.2); p.box(0.3, hip - 0.04, 0.16, legs, 0, 0, 0.42); }
    else p.box(0.34, hip, 0.2, legs, 0, 0, 0);
    p.box(0.42, 0.6, 0.24, top, 0, hip, 0);
    p.box(0.09, 0.52, 0.11, top, -0.26, hip + 0.06, 0.02);
    p.box(0.09, 0.52, 0.11, top, 0.26, hip + 0.06, 0.02);
    p.ball(0.115, skin, 0, hip + 0.76, 0);
    if (hat) p.cyl(0.11, 0.1, 0.2, M.white, 0, hip + 0.82, 0);
  }, y);
}

/** Round shrub or tree crown. */
export function shrub(k, x, z, r, y = 0) { k.ball(r, M.leaf, x, y + r * 0.85, z); }

/**
 * Merge everything under `group` into one mesh per material, in world space. Meshes marked userData.live
 * (anything the story recolours) are kept as they are.
 */
export function bake(group) {
  group.updateMatrixWorld(true);
  const byMat = new Map(), live = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.live) { live.push(o); return; }
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); // rounded boxes come unindexed
    byMat.get(o.material).push(g.applyMatrix4(o.matrixWorld));
  });
  const out = new THREE.Group();
  for (const [material, geos] of byMat) {
    const m = new THREE.Mesh(mergeGeometries(geos), material);
    m.castShadow = !material.transparent;
    m.receiveShadow = true;
    out.add(m);
  }
  live.forEach((o) => out.attach(o));
  return out;
}
