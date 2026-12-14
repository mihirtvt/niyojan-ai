// The city around the hotel, laid out like a real one: a street grid, every block kerbed and filled.
// The hotel sits on the corner of its block with neighbours beside and behind it; across the side road is a
// parking lot, across the junction a park (the camera stands there, so it stays open), and beyond, full city blocks.
// Every surface gets a small procedural canvas texture so nothing reads as flat at grazing angles.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { W } from './hotel.js';

const hash = (n) => ((n * 2654435761) >>> 0) / 4294967296;
function rng(seed) { // mulberry32: deterministic noise so the texture is the same on every load
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Layout (three.js units; one hotel floor is 1.1) ----------
const H = W / 2;                     // hotel half-width
const SW = 2;                        // sidewalk width
const LANE = 6;                      // road width
const STEP = 40;                     // road centre to road centre
const RX = H + 5 + LANE / 2;         // the side road, right of the hotel (runs along z)
const RZ = H + 6 + LANE / 2;         // the front road (runs along x)
const LOT_X = RX - LANE / 2 - SW;    // hotel block's inner edge on the side road
const LOT_Z = RZ - LANE / 2 - SW;    // ...and on the front road
const KS = [-3, -2, -1, 0, 1];       // block indices; block k sits between road k and road k+1
const EXTENT = 200;                  // asphalt under everything, fading into the fog
const wrap = (v, span) => ((((v + span / 2) % span) + span) % span) - span / 2;

// ---------- Textures ----------
function canvasTexture(px, metres, draw, seed = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  draw(c.getContext('2d'), px, rng(px + metres + seed * 977));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.userData.metres = metres; // the real-world size one tile of the texture covers
  return t;
}

function speckle(ctx, px, rand, count, colours, size = 1) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colours[(rand() * colours.length) | 0];
    ctx.fillRect(rand() * px, rand() * px, size, size);
  }
}

const TEX = {
  // Large-format limestone pavers in running bond
  pavers: () => canvasTexture(512, 4, (ctx, px, rand) => {
    const tw = px / 4, th = px / 8;
    for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
      const l = 76 + rand() * 5;
      ctx.fillStyle = `hsl(214 9% ${l}%)`;
      ctx.fillRect(col * tw + (row % 2) * tw / 2, row * th, tw, th);
    }
    speckle(ctx, px, rand, 9000, ['rgb(0 0 0 / .05)', 'rgb(255 255 255 / .2)']);
    ctx.strokeStyle = 'rgb(70 80 95 / .32)'; ctx.lineWidth = 2;
    for (let row = 0; row <= 8; row++) { ctx.beginPath(); ctx.moveTo(0, row * th); ctx.lineTo(px, row * th); ctx.stroke(); }
    for (let row = 0; row < 8; row++) for (let col = 0; col <= 4; col++) {
      const x = col * tw + (row % 2) * tw / 2;
      ctx.beginPath(); ctx.moveTo(x, row * th); ctx.lineTo(x, row * th + th); ctx.stroke();
    }
  }),
  // Concrete sidewalk slabs, 1 m square
  slabs: () => canvasTexture(256, 2, (ctx, px, rand) => {
    ctx.fillStyle = '#aeb4bc'; ctx.fillRect(0, 0, px, px);
    speckle(ctx, px, rand, 6000, ['rgb(0 0 0 / .07)', 'rgb(255 255 255 / .18)']);
    ctx.strokeStyle = 'rgb(60 70 85 / .35)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 2; i++) { const p = (i * px) / 2; ctx.strokeRect(p, -2, 0, px + 4); ctx.strokeRect(-2, p, px + 4, 0); }
  }),
  asphalt: () => canvasTexture(256, 4, (ctx, px, rand) => {
    ctx.fillStyle = '#3b4048'; ctx.fillRect(0, 0, px, px);
    speckle(ctx, px, rand, 14000, ['#2f343b', '#474d56', '#545a63', '#353a41']);
    ctx.fillStyle = 'rgb(255 255 255 / .03)';
    for (let i = 0; i < 6; i++) ctx.fillRect(0, rand() * px, px, 6 + rand() * 10); // worn wheel tracks
  }),
  grass: () => canvasTexture(256, 3, (ctx, px, rand) => {
    ctx.fillStyle = '#5b7650'; ctx.fillRect(0, 0, px, px);
    for (let i = 0; i < 9000; i++) {
      ctx.strokeStyle = ['#4e6a45', '#678459', '#567149', '#718d5f'][(rand() * 4) | 0];
      const x = rand() * px, y = rand() * px;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rand() * 2 - 1, y - 2 - rand() * 3); ctx.stroke();
    }
  }),
};

/** A material whose texture repeats at real-world scale on a w×d surface. */
function surface(tex, w, d, opts = {}) {
  const map = tex.clone();
  map.needsUpdate = true;
  map.repeat.set(w / tex.userData.metres, d / tex.userData.metres);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.92, ...opts });
}

/**
 * Raised slabs (sidewalks, plazas, lawn beds) are collected, then merged per surface by flushSlabs():
 * one draw call per texture plus one for every kerb, however many slabs the city has.
 * Tops use world-space UVs so the texture keeps its real-world scale across merged slabs.
 */
const slabTops = new Map(), slabSides = [];
function slab(scene, tex, x0, x1, z0, z1, h) {
  const w = x1 - x0, d = z1 - z0, metres = tex.userData.metres;
  const top = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, h, (z0 + z1) / 2);
  const pos = top.attributes.position, uv = top.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / metres, -pos.getZ(i) / metres);
  if (!slabTops.has(tex)) slabTops.set(tex, []);
  slabTops.get(tex).push(top);
  slabSides.push(new THREE.BoxGeometry(w, h - 0.004, d).translate((x0 + x1) / 2, (h - 0.004) / 2, (z0 + z1) / 2));
}

function flushSlabs(scene, kerb) {
  for (const [tex, list] of slabTops) {
    const mesh = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const sides = new THREE.Mesh(mergeGeometries(slabSides), kerb);
  sides.receiveShadow = true;
  scene.add(sides);
}

/** Knock a sphere out of round so tree crowns read as foliage, not lollipops. */
function lumpy(source) {
  const geo = mergeVertices(source);
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 1 + 0.18 * Math.sin(v.x * 5.1) * Math.cos(v.y * 4.3) + 0.12 * Math.sin(v.z * 6.7 + v.y * 2);
    pos.setXYZ(i, v.x * k, v.y * k * 0.9, v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function instanced(geo, material, items, place) {
  const mesh = new THREE.InstancedMesh(geo, material, items.length);
  const m = new THREE.Matrix4();
  items.forEach((it, i) => mesh.setMatrixAt(i, place(m, it, i)));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const FLOOR = 1.1, BAY_W = 1.2, ROWS = 16, COLS = 8;

/** Facade grid: one texture tile is COLS bays wide and ROWS floors tall, so windows stay at hotel scale on any tower. */
function facade(wall, glass, frame) {
  return canvasTexture(256, 1, (ctx, px) => {
    const cw = px / COLS, rh = px / ROWS;
    ctx.fillStyle = wall; ctx.fillRect(0, 0, px, px);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      ctx.fillStyle = glass; ctx.fillRect(c * cw + cw * 0.18, r * rh + rh * 0.22, cw * 0.64, rh * 0.6);
      ctx.fillStyle = frame; ctx.fillRect(c * cw + cw * 0.49, r * rh + rh * 0.22, cw * 0.03, rh * 0.6);
    }
  });
}

function lights(seed) {
  return canvasTexture(256, 1, (ctx, px, rand) => {
    const cw = px / COLS, rh = px / ROWS;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, px, px);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (rand() < 0.32) {
      ctx.fillStyle = rand() < 0.75 ? '#ffd9a0' : '#d4e4ff';
      ctx.fillRect(c * cw + cw * 0.18, r * rh + rh * 0.22, cw * 0.64, rh * 0.6);
    }
  }, seed);
}

/** Box with UVs in metres-per-tile, so the facade texture repeats at true floor height; roofs sample plain wall. */
function towerGeometry(w, h, d, x, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const faceW = [d, d, 0, 0, w, w];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    if (!faceW[f]) { uv.setXY(i, 0.005, 0.005); continue; }
    uv.setXY(i, (uv.getX(i) * faceW[f]) / (BAY_W * COLS), (uv.getY(i) * h) / (FLOOR * ROWS));
  }
  g.translate(x, h / 2, z);
  return g;
}

// ---------- Blocks ----------
const kerbMat = new THREE.MeshStandardMaterial({ color: 0xa9b0b9, roughness: 0.85 });

/** Block (i, j): outer edge at the kerb, inner edge behind the sidewalk. */
function block(i, j) {
  const x0 = RX + STEP * i + LANE / 2, x1 = RX + STEP * (i + 1) - LANE / 2;
  const z0 = RZ + STEP * j + LANE / 2, z1 = RZ + STEP * (j + 1) - LANE / 2;
  return { x0, x1, z0, z1, ix0: x0 + SW, ix1: x1 - SW, iz0: z0 + SW, iz1: z1 - SW };
}

/** Collects city buildings into two merged meshes (stone, glass): one draw call each however big the city gets. */
function makeCity() {
  const stone = [], glass = [];
  const add = (cx, cz, w, d, floors, isGlass) => {
    const h = floors * FLOOR;
    const list = isGlass ? glass : stone;
    list.push(towerGeometry(w, h, d, cx, cz));
    list.push(roofGeometry(w * 0.38, 0.7, d * 0.4, cx + w * 0.12, h, cz - d * 0.1)); // rooftop plant room
  };
  return { stone, glass, add };
}

function roofGeometry(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.005, 0.005); // samples plain wall, no windows
  return g.translate(x, y + h / 2, z);
}

/** A generic city block: four lots, buildings pushed to the street edge like a real perimeter block. */
function fillBlock(city, b, seed, downtown) {
  const lw = (b.ix1 - b.ix0) / 2, ld = (b.iz1 - b.iz0) / 2;
  for (let a = 0; a < 2; a++) for (let c = 0; c < 2; c++) {
    const n = seed * 4 + a * 2 + c;
    if (hash(n * 13 + 1) < 0.08) continue; // the odd open lot
    const w = lw - 1 - hash(n * 17) * 3, d = ld - 1 - hash(n * 19) * 3;
    const cx = a === 0 ? b.ix0 + 0.4 + w / 2 : b.ix1 - 0.4 - w / 2;
    const cz = c === 0 ? b.iz0 + 0.4 + d / 2 : b.iz1 - 0.4 - d / 2;
    const floors = Math.round(4 + hash(n * 23) * 7 + (downtown ? hash(n * 29) * 14 : 0));
    city.add(cx, cz, w, d, floors, floors > 12 || hash(n * 31) < 0.3);
  }
}

function slabXZ(scene, tex, x0, x1, z0, z1, h) { slab(scene, tex, x0, x1, z0, z1, h); }

function buildBlocks(scene, t, city) {
  const parks = [];
  for (const i of KS) for (const j of KS) {
    const b = block(i, j);
    if (i === -1 && j === -1) continue;                    // the hotel's block is laid out by buildHotelBlock
    slabXZ(scene, t.slabs, b.x0, b.x1, b.z0, b.z1, 0.12); // sidewalk ring (the interior sits on top of it)
    if (j === 0 && (i === -1 || i === 0)) {                // open blocks in front, where the camera stands
      slabXZ(scene, t.grass, b.ix0, b.ix1, b.iz0, b.iz1, 0.16);
      parks.push(b);
      continue;
    }
    slabXZ(scene, t.concrete, b.ix0, b.ix1, b.iz0, b.iz1, 0.14);
    if (i === 0 && j === -1) { buildParkingBlock(scene, t, city, b); continue; }
    fillBlock(city, b, (i + 5) * 11 + (j + 5), j <= -2);
  }
  return parks;
}

/** The hotel's own block: paved forecourt and lawns at the corner, neighbouring buildings beside and behind. */
function buildHotelBlock(scene, t, city) {
  const b = block(-1, -1);
  // Sidewalk as four strips so the forecourt can sit lower than the kerb, flush with the hotel's base
  slabXZ(scene, t.slabs, b.x0, b.x1, b.z0, b.iz0, 0.12);
  slabXZ(scene, t.slabs, b.x0, b.x1, b.iz1, b.z1, 0.12);
  slabXZ(scene, t.slabs, b.x0, b.ix0, b.iz0, b.iz1, 0.12);
  slabXZ(scene, t.slabs, b.ix1, b.x1, b.iz0, b.iz1, 0.12);
  slabXZ(scene, t.pavers, b.ix0, b.ix1, b.iz0, b.iz1, 0.06);
  slabXZ(scene, t.grass, 3.2, LOT_X - 1, H + 1.4, LOT_Z - 1, 0.2);
  slabXZ(scene, t.grass, H + 1.2, LOT_X - 1, -8, H - 1, 0.2);       // strip along the right facade
  city.add(-16.2, 1.5, 12, 11, 5, false);                           // low neighbour to the left
  city.add(-16.2, -14.5, 12, 13, 8, false);
  city.add(-0.5, -15.5, 14, 11, 7, true);                           // behind the hotel, lower than it
}

/** Across the side road: a surface car park at the front (keeps the camera's sightline open), offices behind. */
function buildParkingBlock(scene, t, city, b) {
  slabXZ(scene, t.asphalt, b.ix0, b.ix1, -4, b.iz1, 0.15);
  city.add(b.ix0 + 7.5, b.iz0 + 7, 14, 12, 6, false);
  city.add(b.ix1 - 7.5, b.iz0 + 7.5, 13, 13, 10, true);
}

// ---------- Road paint ----------
function buildMarkings(scene, t) {
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(EXTENT * 2, EXTENT * 2), surface(t.asphalt, EXTENT * 2, EXTENT * 2, { roughness: 0.96 }));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.y = 0.01;
  asphalt.receiveShadow = true;
  scene.add(asphalt);

  const marks = [];
  const near = (v, roads) => roads.some((r) => Math.abs(v - r) < LANE / 2 + SW + 1.5);
  const xs = KS.concat(2).map((k) => RX + STEP * k), zs = KS.concat(2).map((k) => RZ + STEP * k);
  for (const x of xs) for (let z = -130; z < 130; z += 4) if (!near(z, zs)) marks.push([x, z, 0.12, 1.8]);
  for (const z of zs) for (let x = -130; x < 130; x += 4) if (!near(x, xs)) marks.push([x, z, 1.8, 0.12]);
  for (const x of xs) for (const z of zs) for (let s = -5; s <= 5; s++) {   // zebra crossings at every junction
    marks.push([x + s * 0.5, z - LANE / 2 - SW - 1, 0.3, 1.8], [x + s * 0.5, z + LANE / 2 + SW + 1, 0.3, 1.8]);
    marks.push([x - LANE / 2 - SW - 1, z + s * 0.5, 1.8, 0.3], [x + LANE / 2 + SW + 1, z + s * 0.5, 1.8, 0.3]);
  }
  const lot = block(0, -1);                                                  // parking bays
  for (let x = lot.ix0 + 1; x < lot.ix1; x += 2.6) marks.push([x, 4.9, 0.08, 4.6], [x, -1.2, 0.08, 4.6]);
  const paint = new THREE.MeshStandardMaterial({ color: 0xe9ecf0, roughness: 0.7 });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.01, 1), paint, marks.length);
  // Paint sits just above whatever surface it is on: road level, or the car park slab
  marks.forEach(([x, z, w, d], i) => mesh.setMatrixAt(i, m.compose(p.set(x, x > lot.ix0 && x < lot.ix1 && z > -4 && z < lot.iz1 ? 0.16 : 0.02, z), q, s.set(w, 1, d))));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// ---------- Trees, lamps, cars ----------
const CAR_PALETTE = [0xe8ebef, 0x2b3240, 0x8b939e, 0xf4f5f6, 0x1f4e5f, 0x5b636e, 0xb9c0c8, 0x7a2f2a];

function carMeshes(count) {
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.86, 0.42, 2.05), new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.55 }), count);
  const cabin = new THREE.InstancedMesh(new THREE.BoxGeometry(0.76, 0.34, 1.1), new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.1, metalness: 0.8 }), count);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) body.setColorAt(i, c.setHex(CAR_PALETTE[(hash(i * 41 + count) * CAR_PALETTE.length) | 0]));
  body.castShadow = cabin.castShadow = body.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  const place = (i, x, y, z, yaw = 0) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    body.setMatrixAt(i, m.compose(p.set(x, y + 0.36, z), q, one));
    cabin.setMatrixAt(i, m.compose(p.set(x, y + 0.74, z), q, one));
  };
  return { body, cabin, place };
}

function buildStreetLife(scene, parks) {
  const q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), s = new THREE.Vector3();

  const trees = [];
  for (let z = -20; z <= LOT_Z - 2; z += 4.4) trees.push([LOT_X + SW / 2, z], [RX + LANE / 2 + SW / 2, z + 2.2]);
  for (let x = -21; x <= -11; x += 4.4) trees.push([x, LOT_Z + SW / 2]);
  for (const b of parks) for (let x = b.ix0 + 2; x < b.ix1; x += 3.6) for (let z = b.iz0 + 9; z < b.iz1; z += 4.5)
    if (hash(x * 3 + z * 7) < 0.55) trees.push([x + hash(x + z) * 1.5, z]);  // park trees stay back from the road
  const trunks = instanced(new THREE.CylinderGeometry(0.06, 0.09, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0x4a3f36, roughness: 1 }),
    trees, (m, [x, z]) => m.compose(p.set(x, 0.8, z), q, one));
  const crowns = instanced(lumpy(new THREE.IcosahedronGeometry(0.8, 2)), new THREE.MeshStandardMaterial({ color: 0x55704a, roughness: 0.95 }),
    trees, (m, [x, z], i) => { const k = 0.85 + hash(i * 31) * 0.4; return m.compose(p.set(x, 1.7 * k + 0.3, z), q, s.set(k, k * 1.2, k)); });
  scene.add(trunks, crowns);

  // Street lamps along the hotel's two streets, none in front of the entrance
  const lamps = [];
  for (let z = -18; z <= 2; z += 10) lamps.push([LOT_X + 0.35, z, 1], [RX + LANE / 2 + 0.35, z + 5, -1]);
  lamps.push([-20, LOT_Z + SW - 0.35, 0], [-20, RZ + LANE / 2 + 0.35, 0], [30, RZ + LANE / 2 + 0.35, 0]);
  const pole = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.5, metalness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, emissive: 0xffe2b0, emissiveIntensity: 0, roughness: 0.4 });
  scene.add(
    instanced(new THREE.CylinderGeometry(0.045, 0.06, 3.6, 8), pole, lamps, (m, [x, z]) => m.compose(p.set(x, 1.92, z), q, one)),
    instanced(new THREE.BoxGeometry(0.22, 0.08, 0.5), headMat, lamps, (m, [x, z, dir]) => {
      const off = dir === 0 ? [0, 0.25] : [dir * 0.25, 0];
      return m.compose(p.set(x + off[0], 3.7, z + off[1]), q, dir === 0 ? one : s.set(2.3, 1, 0.44));
    }));

  // Parked cars: kerbside on the side road and in the car park bays
  const parked = [];
  for (let z = -20; z < LOT_Z - 3; z += 4.6) if (hash(z * 5) < 0.75) parked.push([RX - LANE / 2 + 0.6, 0.02, z]);
  for (let z = -18; z < LOT_Z - 3; z += 4.6) if (hash(z * 9) < 0.6) parked.push([RX + LANE / 2 - 0.6, 0.02, z]);
  const lot = block(0, -1);
  for (let x = lot.ix0 + 2.3; x < lot.ix1 - 1; x += 2.6) {
    if (hash(x * 7) < 0.7) parked.push([x, 0.15, 4.9]);
    if (hash(x * 11) < 0.55) parked.push([x, 0.15, -1.2]);
  }
  const still = carMeshes(parked.length);
  parked.forEach(([x, y, z], i) => still.place(i, x, y, z));
  scene.add(still.body, still.cabin);

  // Traffic on the side road: two lanes, opposite directions, evenly spaced so cars never meet in a lane
  const SPAN = 240, PER_LANE = 5, SPEED = 4.5;
  const moving = carMeshes(PER_LANE * 2);
  moving.body.castShadow = moving.cabin.castShadow = false; // keeps the shadow map static while traffic moves
  scene.add(moving.body, moving.cabin);
  const update = (time) => {
    for (let i = 0; i < PER_LANE * 2; i++) {
      const dir = i < PER_LANE ? 1 : -1;
      const z = wrap((i % PER_LANE) * (SPAN / PER_LANE) + dir * SPEED * time + (dir < 0 ? 23 : 0), SPAN);
      moving.place(i, RX + dir * 1.05, 0.02, z, dir < 0 ? Math.PI : 0);
    }
    moving.body.instanceMatrix.needsUpdate = moving.cabin.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { headMat, update };
}

/**
 * Builds the city. Returns the far ground (its colour follows the horizon so it melts into the fog),
 * setNight(dark 0..1) for lamps and windows, and update(time) to move the traffic.
 */
export function buildSurroundings(scene) {
  const t = { pavers: TEX.pavers(), slabs: TEX.slabs(), asphalt: TEX.asphalt(), grass: TEX.grass(), concrete: TEX.slabs() };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshStandardMaterial({ color: 0xa2aab4, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  scene.add(ground);

  buildMarkings(scene, t);
  const city = makeCity();
  const parks = buildBlocks(scene, t, city);
  buildHotelBlock(scene, t, city);
  const life = buildStreetLife(scene, parks);
  flushSlabs(scene, kerbMat);

  const stoneMat = new THREE.MeshStandardMaterial({ map: facade('#b6bec8', '#4c5664', '#aab3bd'), roughness: 0.85,
    emissive: 0xffffff, emissiveMap: lights(1), emissiveIntensity: 0 });
  const glassMat = new THREE.MeshStandardMaterial({ map: facade('#94a4b5', '#6c8096', '#b0bcc9'), roughness: 0.2, metalness: 0.35,
    emissive: 0xffffff, emissiveMap: lights(2), emissiveIntensity: 0 });
  for (const [list, material] of [[city.stone, stoneMat], [city.glass, glassMat]]) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }

  return {
    ground,
    update: life.update,
    setNight(dark) {
      life.headMat.emissiveIntensity = dark * 6;
      stoneMat.emissiveIntensity = glassMat.emissiveIntensity = dark * 0.9;
    },
  };
}
