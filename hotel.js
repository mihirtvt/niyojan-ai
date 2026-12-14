// The hotel and its surroundings, built procedurally. Only the front (+z) and right (+x) faces are ever seen.
import * as THREE from 'three';

export const FLOORS = 9, BAYS = 6, BAY = 1.2, FLOOR_H = 1.1, LOBBY_H = 1.9;
const EDGE = 0.45;            // corner pilaster width
const DEPTH = 0.75;           // depth of the room strip behind each facade
const SILL = 0.28, LINTEL = 0.14;
const WIN_H = FLOOR_H - SILL - LINTEL;
export const W = BAYS * BAY + EDGE * 2;
export const TOP = LOBBY_H + FLOORS * FLOOR_H;
export const floorY = (f) => LOBBY_H + (f - 0.5) * FLOOR_H;

const mat = {
  stone: new THREE.MeshStandardMaterial({ color: 0xdde1e6, roughness: 0.82 }),
  band: new THREE.MeshStandardMaterial({ color: 0xc8ced6, roughness: 0.75 }),
  base: new THREE.MeshStandardMaterial({ color: 0x7d8591, roughness: 0.7 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.38, metalness: 0.75 }),
  core: new THREE.MeshStandardMaterial({ color: 0x939aa4, roughness: 0.95 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x8fa3b3, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.22, envMapIntensity: 1.2, depthWrite: false }),
};

function box(parent, w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  m.userData.shell = true; // structure: swapped for the Blender model once assets/hotel.glb loads
  parent.add(m);
  return m;
}

const hash = (n) => ((n * 2654435761) >>> 0) / 4294967296;

// ---------- Rooms ----------
// Every room on a floor is one instance of one mesh, so all 108 rooms cost a few draw calls instead of hundreds.
// Each instance carries its own glow (emissive colour × intensity), written by the story in scene.js.

/** Shader patch: emissive comes from the per-instance `glow` attribute, scaled per surface by PART_MUL. */
function patchGlow(shader) {
  shader.vertexShader = 'attribute vec3 glow;\nvarying vec3 vGlow;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  shader.fragmentShader = 'varying vec3 vGlow;\n' +
    shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vGlow * PART_MUL;');
}
function glowMaterial(params, partMul) {
  const m = new THREE.MeshStandardMaterial(params);
  m.defines = { PART_MUL: partMul.toFixed(2) }; // defines are part of the program cache key, so each multiplier compiles its own variant
  m.onBeforeCompile = patchGlow;
  return m;
}
const ROOM_MATS = [
  glowMaterial({ color: 0x2c2723, roughness: 0.9, side: THREE.BackSide }, 1),    // walls
  glowMaterial({ color: 0x1d1a18, roughness: 0.9, side: THREE.BackSide }, 0.4),  // floor and ceiling
];
const CURTAIN_MAT = glowMaterial({ color: 0xe4e7eb, roughness: 1 }, 0.75);

/** Inside-out room box with its faces reordered so walls and floor/ceiling are two draw groups, not six. */
function roomGeometry() {
  const g = new THREE.BoxGeometry(BAY - 0.3, WIN_H, DEPTH - 0.15);
  const idx = g.index.array, out = [];
  for (const f of [0, 1, 4, 5, 2, 3]) out.push(...idx.slice(f * 6, f * 6 + 6)); // ±x, ±z walls, then ±y
  g.setIndex(out);
  g.clearGroups();
  g.addGroup(0, 24, 0);
  g.addGroup(24, 12, 1);
  return g;
}
const ROOM_GEO = roomGeometry();
const CURTAIN_GEO = new THREE.PlaneGeometry(1, WIN_H * 0.96);

/** Turns a floor's room specs into two instanced meshes (rooms, curtains) sharing one glow buffer. */
function buildFloorRooms(group, specs, rooms) {
  const glow = new THREE.InstancedBufferAttribute(new Float32Array(specs.length * 3), 3);
  glow.setUsage(THREE.DynamicDrawUsage);
  const roomGeo = ROOM_GEO.clone(), curtainGeo = CURTAIN_GEO.clone();
  roomGeo.setAttribute('glow', glow);
  curtainGeo.setAttribute('glow', glow);
  const roomMesh = new THREE.InstancedMesh(roomGeo, ROOM_MATS, specs.length);
  const curtainMesh = new THREE.InstancedMesh(curtainGeo, CURTAIN_MAT, specs.length);
  const m = new THREE.Matrix4(), local = new THREE.Matrix4();
  specs.forEach(({ n, x, y0, face }, i) => {
    const d = DEPTH - 0.15;
    m.copy(face).multiply(local.makeTranslation(x, y0 + WIN_H / 2, -d / 2 - 0.06));
    roomMesh.setMatrixAt(i, m);
    const centre = new THREE.Vector3().setFromMatrixPosition(m);
    const cw = (BAY - 0.3) * (0.22 + hash(n) * 0.3);
    const cx = x + (hash(n + 7) > 0.5 ? 1 : -1) * (BAY - 0.3 - cw) / 2;
    m.copy(face).multiply(local.makeTranslation(cx, y0 + WIN_H / 2, -0.1)).multiply(local.makeScale(cw, 1, 1));
    curtainMesh.setMatrixAt(i, m);
    rooms.push({
      n, look: 'off', glow: new THREE.Color(), local: centre, group,
      write(c) { glow.setXYZ(i, c.r, c.g, c.b); glow.needsUpdate = true; },
    });
  });
  group.add(roomMesh, curtainMesh);
}

/** One facade of one floor in a local frame: x along the face, y up, +z out of the building. */
function buildFace(floorGroup, specs, f, y0, faceIndex, rotY, pos) {
  const face = new THREE.Group();
  face.rotation.y = rotY;
  face.position.copy(pos);
  floorGroup.add(face);

  const span = W - EDGE * 2;
  box(face, W, SILL, 0.3, mat.stone, 0, y0 + SILL / 2, -0.1);                         // spandrel
  box(face, W + 0.12, LINTEL, 0.42, mat.band, 0, y0 + FLOOR_H - LINTEL / 2, -0.05);   // floor band
  const winY = y0 + SILL + WIN_H / 2;
  for (let i = 0; i <= BAYS; i++) {
    const x = -span / 2 + i * BAY;
    const edge = i === 0 || i === BAYS;
    box(face, edge ? EDGE : 0.14, WIN_H, 0.26, mat.stone, edge ? x + (i === 0 ? -EDGE / 2 : EDGE / 2) : x, winY, 0);
  }
  box(face, span, 0.035, 0.08, mat.bronze, 0, y0 + SILL + 0.02, -0.03);              // sill frame
  box(face, span, 0.035, 0.08, mat.bronze, 0, y0 + SILL + WIN_H - 0.02, -0.03);      // head frame
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(span, WIN_H), mat.glass);
  glass.position.set(0, winY, -0.04);
  face.add(glass);

  const faceMatrix = new THREE.Matrix4().makeRotationY(rotY).setPosition(pos);
  for (let i = 0; i < BAYS; i++) {
    specs.push({ n: f * 100 + 12 + faceIndex * BAYS + i, x: -span / 2 + (i + 0.5) * BAY, y0: y0 + SILL, face: faceMatrix });
  }
}

function buildLobby(scene, rooms) {
  const g = new THREE.Group();
  box(g, W + 1.2, 0.14, W + 1.2, mat.base, 0, 0.07, 0);                                   // plinth
  box(g, W - 0.9, LOBBY_H, W - 0.9, mat.core, -0.45, LOBBY_H / 2 + 0.07, -0.45);       // back of house
  // Lobby interior visible through a double-height glass wall
  const wall = new THREE.MeshStandardMaterial({ color: 0x3a312a, roughness: 0.8, side: THREE.BackSide });
  const shade = new THREE.MeshStandardMaterial({ color: 0x241f1b, roughness: 0.8, side: THREE.BackSide });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, LOBBY_H - 0.2, W - 0.4), [wall, wall, shade, shade, wall, wall]);
  hall.position.set(0, LOBBY_H / 2 + 0.1, 0);
  g.add(hall);
  rooms.push({
    n: 0, look: 'off', glow: new THREE.Color(), local: hall.position.clone(), group: null,
    write(c) { wall.emissive.copy(c); shade.emissive.copy(c).multiplyScalar(0.5); },
  });

  for (const [rot, pos] of [[0, new THREE.Vector3(0, 0, W / 2 - 0.15)], [Math.PI / 2, new THREE.Vector3(W / 2 - 0.15, 0, 0)]]) {
    const face = new THREE.Group();
    face.rotation.y = rot;
    face.position.copy(pos);
    g.add(face);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, LOBBY_H - 0.25), mat.glass);
    glass.position.set(0, LOBBY_H / 2 + 0.12, 0);
    face.add(glass);
    for (let x = -W / 2 + 0.25; x <= W / 2 - 0.2; x += 0.95) box(face, 0.05, LOBBY_H - 0.2, 0.1, mat.bronze, x, LOBBY_H / 2 + 0.12, 0.02);
    box(face, W - 0.4, 0.05, 0.1, mat.bronze, 0, 1.25, 0.02);                             // transom
  }
  for (const [x, z] of [[W / 2 - 0.2, W / 2 - 0.2], [-W / 2 + 0.2, W / 2 - 0.2], [W / 2 - 0.2, -W / 2 + 0.2]]) {
    box(g, 0.4, LOBBY_H, 0.4, mat.stone, x, LOBBY_H / 2 + 0.07, z);                       // corner piers
  }
  box(g, W + 0.3, 0.3, W + 0.3, mat.band, 0, LOBBY_H - 0.05, 0);                          // cornice over lobby
  box(g, 3.4, 0.08, 1.7, mat.bronze, 0.4, 1.55, W / 2 + 0.85);                            // entrance canopy
  scene.add(g);
}

function buildRoof(group) {
  const y = TOP;
  box(group, W - 0.1, 0.1, W - 0.1, mat.base, 0, y + 0.05, 0);
  for (const [w, d, x, z] of [[W + 0.12, 0.16, 0, W / 2], [W + 0.12, 0.16, 0, -W / 2], [0.16, W, W / 2, 0], [0.16, W, -W / 2, 0]]) {
    box(group, w, 0.4, d, mat.band, x, y + 0.2, z);                                       // parapet
  }
  box(group, 3.2, 1.0, 2.6, mat.stone, -1.6, y + 0.5, -1.7);                              // plant room
  box(group, 1.1, 0.5, 0.9, mat.base, 1.4, y + 0.25, -2.4);                               // chillers
  box(group, 1.1, 0.5, 0.9, mat.base, 1.4, y + 0.25, -1.2);
  box(group, 0.05, 2.2, 0.05, mat.bronze, 2.7, y + 1.1, -2.8);                          // mast
}

export function buildHotel(scene) {
  const rooms = [];
  buildLobby(scene, rooms);
  const floors = [];
  for (let f = 1; f <= FLOORS; f++) {
    const g = new THREE.Group();
    const y0 = LOBBY_H + (f - 1) * FLOOR_H;
    box(g, W - DEPTH, FLOOR_H, W - DEPTH, mat.core, -DEPTH / 2, y0 + FLOOR_H / 2, -DEPTH / 2);
    const specs = [];
    buildFace(g, specs, f, y0, 0, 0, new THREE.Vector3(0, 0, W / 2));
    buildFace(g, specs, f, y0, 1, Math.PI / 2, new THREE.Vector3(W / 2, 0, 0));
    buildFloorRooms(g, specs, rooms);
    if (f === FLOORS) buildRoof(g);
    scene.add(g);
    floors.push(g);
  }
  return { rooms, floors };
}

/** Sky dome: horizon colour below, sky colour overhead. Fog uses the horizon colour so the ground melts into it. */
export function buildSky(scene) {
  const uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 16), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 vDir; void main(){ gl_FragColor = vec4(mix(horizon, top, smoothstep(0.0, 0.32, vDir.y)), 1.); }',
  }));
  scene.add(sky);
  return { sky, uniforms };
}
