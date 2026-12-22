// The live 3D scene behind the page. The camera flies with the scroll (city/path.js is the route). While it moves, every
// picture adds its detail to the one before, carried along with the camera, so a light picture still looks fine. The moment it
// rests, the same view is drawn again and again with tiny shifts and averaged: full sharpness. After that nothing is drawn at all.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCity } from './city/city.js';
import { ROOM_316, DESK_SPOT } from './city/rooms.js';
import { buildRobot } from './city/robot.js';
import { plantGreenery, leafSheet } from './city/trees.js';
import { cameraAt, storyAt, PLACE_AT, WINDOW_316, INSIDE_316 } from './city/path.js';
export { PLACE_AT };
import { ROOMS } from './city/hotel.js';
import { LOOK, PAINTED, ZONES, shared, surface, windowsLook, glassLook, leafLook, skyLook, threadLook, glowLook, coreLook, shadowLook, robotLook } from './city/look.js';

const VERSION = 'city2';                 // of the files in assets/city
const FOCAL_X = 0.615;                   // the camera looks at this share of the width, clear of the text (object-position in styles.css)
const SMOOTH_S = 0.2, MAX_SPEED = 23;   // camera follow: settling time, and top speed on the route per second
const JUMP = 40, DISSOLVE_S = 0.6;       // further than this (a menu link) dissolves instead of racing through the flight
const FRAME_MS = 15, SLOW_MS = 21;       // time to draw one picture while moving, and the pace at which pictures get lighter
const CREEP = 0.004;                     // a move too small to see is left out
const REFINE = 48, REFINE_SHOW = 4;      // pictures averaged once the camera rests, and how many until they have taken over
const SHADOW_SIZE = 2048, MIRROR_SIZE = 256;
const SUN_WIDTH = 0.02;                  // how soft shadows grow with distance
const SUN_STEP = 0.004;                  // in flight, shadows are drawn anew once the sun has moved this far: about a pixel
const NOT_CASTING = new Set(['asphalt', 'paint', 'yellow', 'pavement', 'forecourt', 'grass', 'path', 'yard', 'water', 'soil', 'lamphead']);

const ROOM_SCALE = 3.33;               // room 316 is furnished in metres, the hotel is smaller
const FAR = 420;                         // how far the camera sees
const MIN_SCALE = 0.45, MAX_SCALE = 1;   // how much coarser than the screen a moving picture may be drawn
const PHONE = matchMedia('(max-width: 900px)'); // as in styles.css
const ROBOT_REACH = 12;                  // the robot behind the lobby glass is drawn from this close
const DETAIL_REACH = 24;                 // small things indoors (cups, taps, trims) are left out from further away: less than a pixel
const DETAIL_AREA = 1.5;                 // the surface that makes a material's things small
const ROOM_REACH = 9;                    // it shows through its window from this close
const MAX_PIXELS = 3.7e6;                // of a still picture

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

// ---------- Loading ----------
async function loadTextures(anisotropy) {
  const loader = new THREE.TextureLoader(), get = async (name, set) => Object.assign(await loader.loadAsync(`assets/city/${name}.webp?v=${VERSION}`), set);
  const tile = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy }, light = { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter };
  const [skyMap, lampMap, ...painted] = await Promise.all([get('light-sky', light), get('light-lamps', light), ...PAINTED.flatMap((n) => [get(n, { ...tile, colorSpace: THREE.SRGBColorSpace }), get(`${n}-bump`, tile)])]);
  return { skyMap, lampMap, painted: Object.fromEntries(PAINTED.map((n, i) => [n, { map: painted[i * 2], bump: painted[i * 2 + 1] }])) };
}

// ---------- Scene ----------
function areaOf(geo) {
  const p = geo.attributes.position, i = geo.index, [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3()); let sum = 0;
  for (let t = 0; t < i.count; t += 3) sum += b.fromBufferAttribute(p, i.getX(t + 1)).sub(a.fromBufferAttribute(p, i.getX(t))).cross(c.fromBufferAttribute(p, i.getX(t + 2)).sub(a)).length() / 2;
  return sum;
}
function assemble(city, painted) {
  const main = new THREE.Scene(), room = new THREE.Scene(), sheet = leafSheet(); // main: the city; room: guest room 316
  const bare = (geo) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setAttribute('lift', new THREE.BufferAttribute(Uint8Array.from(geo.attributes.lift.array), 1)); g.setIndex(geo.index); return g; }, solid = [], visible = [bare(city.windows)], small = [], details = [];
  const add = (scene, mesh, order = 0) => { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; scene.add(mesh); return mesh; };
  for (const [name, geo] of city.parts) {
    const isDetail = /@(lobby|kitchen)$/.test(name) && areaOf(geo) < DETAIL_AREA, mesh = add(name.endsWith('@316') ? room : main, new THREE.Mesh(geo, surface(name, painted)), name.includes('@') ? 1 : name === 'asphalt' ? 3 : 2);
    if (!name.includes('@') && !NOT_CASTING.has(name)) solid.push(bare(geo));
    if (isDetail) details.push(mesh);
    if (!name.endsWith('@316')) (isDetail ? small : visible).push(bare(geo));
  }
  add(main, new THREE.Mesh(city.windows, windowsLook()), 1);
  // Guest room 316 takes over from its painted window as the camera comes close: the pane marks where the room shows through
  const mark = new THREE.Scene(), pane = new THREE.PlaneGeometry(1.06, 0.66).translate(WINDOW_316.x, WINDOW_316.y - 0.06, WINDOW_316.z + 0.002); add(mark, new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp })));
  add(mark, new THREE.Mesh(pane, new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }', fragmentShader: 'void main() {}', colorWrite: false, depthFunc: THREE.AlwaysDepth, stencilWrite: true, stencilWriteMask: 0, stencilFunc: THREE.EqualStencilFunc, stencilRef: 1 })), 1); // and empties the depth there, only there: flight needs the city's
  const veil = windowsLook(); veil.transparent = true; veil.depthWrite = false; Object.assign(veil, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  Object.assign(veil, { depthTest: false, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 1 });
  const own = city.windows.clone(), overlay = new THREE.Scene(); own.setDrawRange(ROOMS.findIndex((r) => r.n === 316) * 6, 6); add(overlay, new THREE.Mesh(own, veil));
  for (const [scene, geos, zone] of [[main, city.panes, '@lobby'], [room, city.panes316, '@316']]) for (const g of geos) add(scene, new THREE.Mesh(g, glassLook(scene === main ? '' : zone)), 9);

  const green = plantGreenery(city.trees, city.green, (indoor) => leafLook(sheet, indoor)); green.out.forEach((m) => add(main, m, 2)); green.room.forEach((m) => add(room, Object.assign(m, { material: leafLook(sheet, true, '@316') }), 2));
  add(main, new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), skyLook()), 5);

  // Manas: the core above the roof, its ring, and a thread to every room
  const core = coreLook(); add(main, new THREE.Mesh(new THREE.SphereGeometry(0.62, 64, 40).translate(0, 14.6, 0), core), 2);
  add(main, new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.02, 12, 120).rotateX(Math.PI / 2.4).translate(0, 14.6, 0), core), 2);
  const threads = new THREE.InstancedBufferGeometry(); threads.setAttribute('side', new THREE.Float32BufferAttribute([0, -1, 1, -1, 1, 1, 0, 1], 2)); threads.setIndex([0, 1, 2, 0, 2, 3]);
  threads.setAttribute('to', new THREE.InstancedBufferAttribute(new Float32Array(ROOMS.flatMap((r) => [...r.at.toArray(), r.floor])), 4)); threads.instanceCount = ROOMS.length;
  const lines = add(main, new THREE.Mesh(threads, threadLook()), 10);
  const halo = new THREE.InstancedBufferGeometry(), lit = [{ at: [0, 14.6, 0], tone: [0.12, 0.85, 0.75, -2.3] }, ...city.lamps.filter((l) => l.street).map((l) => ({ at: l.at, tone: [1, 0.78, 0.5, 1.1] }))];
  halo.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2)); halo.setIndex([0, 1, 2, 0, 2, 3]); halo.instanceCount = lit.length;
  halo.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(lit.flatMap((l) => l.at)), 3)); halo.setAttribute('tone', new THREE.InstancedBufferAttribute(new Float32Array(lit.flatMap((l) => l.tone)), 4));
  add(main, new THREE.Mesh(halo, glowLook()), 11);

  const heart = new THREE.Vector3(0, 1.42, 0).applyMatrix4(DESK_SPOT), robot = Object.assign(buildRobot(DESK_SPOT, () => robotLook(heart)), { heart }); main.add(robot.group);

  // Depth alone, drawn first: the costly part of a picture is then done once for every pixel, never for what is hidden
  const early = Object.assign(shadowLook(), { colorWrite: false, side: THREE.FrontSide }); add(main, new THREE.Mesh(mergeGeometries(visible), early), -1); details.push(add(main, new THREE.Mesh(mergeGeometries(small), early), -1));
  const casting = new THREE.Scene(), leaves = shadowLook(sheet); add(casting, new THREE.Mesh(mergeGeometries(solid), shadowLook()));
  green.out.slice(0, 5).forEach((m) => { const s = add(casting, new THREE.InstancedMesh(m.geometry, leaves, m.count)); s.instanceMatrix = m.instanceMatrix; });
  return { main, room, mark, overlay, veil, lines, casting, robot, details };
}

const FULLSCREEN = 'out vec2 vT; void main() { vT = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms, more = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, ...more });

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ goal: () => number, onMove: (at: number) => void, onLost: () => void }} o goal gives the place on the route that belongs to the current scroll position; onMove reports where the camera is;
 *   onLost fires when the graphics card gives up and the plain stills have to take over
 */
export async function createLive(canvas, { goal, onMove, onLost }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false; // the shaders write finished screen colours
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('This graphics card cannot average pictures');
  let lost = false, ready = false; // lost while still loading: throws below, so the caller falls back
  canvas.addEventListener('webglcontextlost', () => { lost = true; if (ready) { cancelAnimationFrame(raf); raf = -1; onLost(); } });
  const textures = await loadTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  shared.uSkyMap.value = textures.skyMap; shared.uLampMap.value = textures.lampMap;
  const city = buildCity(), world = assemble(city, textures.painted), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, FAR), inside = new THREE.Camera();
  inside.matrixWorldAutoUpdate = false;

  // ---------- Sun shadows: a fine map round the hotel, a wide one for the city ----------
  const shadeOf = (half, centre, depth) => {
    const target = new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthBuffer: true, stencilBuffer: false }), map = new THREE.DepthTexture(SHADOW_SIZE, SHADOW_SIZE, THREE.UnsignedIntType);
    map.compareFunction = THREE.LessEqualCompare; map.minFilter = map.magFilter = THREE.LinearFilter; target.depthTexture = map;
    return { target, map, eye: new THREE.OrthographicCamera(-half, half, half, -half, 1, depth * 2), centre: new THREE.Vector3(...centre), depth };
  };
  const near = shadeOf(17, [0, 6, 0], 60), far = shadeOf(78, [-4, 6, -8], 130), toMap = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  shared.uShadeNear.value = near.map; shared.uShadeFar.value = far.map;
  function castShadow(s, sun, matrix) {
    s.eye.position.copy(s.centre).addScaledVector(sun, s.depth); s.eye.lookAt(s.centre); s.eye.updateMatrixWorld();
    matrix.copy(toMap).multiply(s.eye.projectionMatrix).multiply(s.eye.matrixWorldInverse);
    renderer.setRenderTarget(s.target); renderer.clear(); renderer.render(world.casting, s.eye);
  }
  const drawnSun = new THREE.Vector3(); let drawnOpen = -1, wideDue = false, turn = 0;
  function shadows(sun, open, both) { // in flight the two maps take turns, with two pictures between them
    if (!both && (turn = (turn + 1) % 3)) return;
    if (both || wideDue || drawnSun.distanceToSquared(sun) > SUN_STEP ** 2 || Math.abs(drawnOpen - open) > 1e-3) {
      const wide = wideDue; wideDue = !wideDue; drawnSun.copy(sun); drawnOpen = open;
      if (both || !wide) castShadow(near, sun, shared.uToNear.value); if (both || wide) castShadow(far, sun, shared.uToFar.value);
      if (both) wideDue = false;
    }
  }

  // ---------- Light for a place on the route ----------
  function setStory(s) {
    const l = storyAt(s, shared.uRooms.value);
    shared.uNight.value = l.night; shared.uSun.value.copy(l.sun); shared.uSunCol.value.fromArray(l.glow).multiplyScalar(0.98);
    const day = 1 - l.night; shared.uSkyCol.value.set(0.43 * day + 0.018 * l.night, 0.46 * day + 0.024 * l.night, 0.51 * day + 0.042 * l.night);
    shared.uHaze.value.fromArray(l.sky); shared.uExposure.value = 0.95 + 0.2 * l.night; shared.uOpen.value = l.open; world.robot.pose(l.hands); shared.uThreads.value = l.threads;
    world.lines.visible = l.threads > 0.002; ZONES[''].uLampGain.value = 0.1 + 1.6 * l.night; for (const z of ['@lobby', '@kitchen']) ZONES[z].uLampGain.value = 1.25 + 0.75 * l.night; return l;
  }

  // ---------- Reflections: the scene photographs its surroundings once, by day and by night ----------
  function photograph() {
    const spots = [['', [9, 5, 11], world.main, [-60, 0, -60], [60, 60, 60]], ['@lobby', [0.2, 0.95, 2], world.main, [-3.86, 0.2, -0.15], [3.86, 1.69, 3.86]], ['@kitchen', [2.56, 1.18, -0.82], world.main, [0.22, 0.2, -3.74], [3.86, 1.69, 1.48]], ['@316', [ROOM_316.x + 1, ROOM_316.y + 1.5, ROOM_316.z], world.room, [ROOM_316.x - 4.5, ROOM_316.y, ROOM_316.z - 3.5], [ROOM_316.x + 4.5, ROOM_316.y + 2.9, ROOM_316.z + 3.5]]];
    shared.uRaw.value = 1; shared.uMirror.value = 0; world.robot.group.visible = false;
    const shots = [];
    for (const [time, s] of [['uDay', 0], ['uDark', PLACE_AT.robotics]]) {
      const l = setStory(s); shadows(l.sun, 0, true); world.lines.visible = false;
      for (const [zone, at, scene, lo, hi] of spots) {
        const target = new THREE.WebGLCubeRenderTarget(MIRROR_SIZE, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), eye = new THREE.CubeCamera(0.02, 400, target);
        eye.position.set(...at); eye.updateMatrixWorld(); shared.uEye.value.copy(eye.position); eye.update(renderer, scene); shots.push([zone, time, target.texture]);
        ZONES[zone].uBoxLo.value.set(...lo); ZONES[zone].uBoxHi.value.set(...hi); ZONES[zone].uBoxAt.value.set(...at);
      }
    }
    for (const [zone, time, texture] of shots) ZONES[zone][time].value = texture;
    shared.uRaw.value = 0; shared.uMirror.value = 1;
  }
    // ---------- Camera: a 16:9 picture that covers the window, as the stills do ----------
  let width = 1, height = 1, full = [1, 1], scale = 0.6; // window, its picture at rest, and how much coarser a moving one is
  function fit(t) { // to the coarseness of now; only the picture about to be drawn, for the one before is still read
    const [w, h] = full.map((x) => Math.round(x * scale)); if (t.width === w && t.height === h) return;
    t.setSize(w, h); t.depthTexture.dispose(); Object.assign(t.depthTexture.image, { width: w, height: h });
  }
  function aim(s, jx = 0, jy = 0) { // jx, jy: a shift smaller than a pixel, as a share of the picture
    const p = cameraAt(s), n = clamp((Math.hypot(p.pos[0], p.pos[2]) - 7) * 0.08, 0.02, 1.5), slim = PHONE.matches;
    const px = 2 * Math.tan(THREE.MathUtils.degToRad(p.fov / 2)) / Math.max(height, width * 9 / 16) * n * (slim ? 1 + 0.75 * p.fit : 1), side = p.fit * (slim ? 0.5 - FOCAL_X : 0.13), rise = slim ? p.fit * 0.24 : 0; // beside the text, or above it on a phone
    const left = (jx - FOCAL_X - side) * width * px, top = (0.5 - rise + jy) * height * px;
    camera.near = n; camera.projectionMatrix.makePerspective(left, left + width * px, top, top - height * px, n, FAR); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.position.set(...p.pos); camera.lookAt(p.pos[0] + p.fwd[0], p.pos[1] + p.fwd[1], p.pos[2] + p.fwd[2]); camera.updateMatrixWorld();
  }
  // Room 316 is seen by a twin camera that moves exactly as the real one does, at the room's own size
  const seat = new THREE.Vector3(4.35, 1.62, 3.35), toRoom = new THREE.Matrix4().lookAt(seat, new THREE.Vector3(-1.35, 1.15, -2.8), camera.up).setPosition(seat.clone().add(ROOM_316)), off = new THREE.Matrix4();
  function aimInside() {
    const p = camera.position.clone().sub(INSIDE_316.pos).multiplyScalar(ROOM_SCALE);
    inside.matrixWorld.copy(toRoom).multiply(off.makeRotationFromQuaternion(camera.quaternion).setPosition(p)); inside.matrixWorldInverse.copy(inside.matrixWorld).invert();
    inside.projectionMatrix.copy(camera.projectionMatrix); inside.projectionMatrix.elements[14] *= ROOM_SCALE; // same depth values as the city's, so the two pictures join up
  }

  // ---------- One picture ----------
  const screen = (o) => new THREE.WebGLRenderTarget(1, 1, { generateMipmaps: false, ...o }), still = screen({ stencilBuffer: true }), sum = screen({ type: THREE.HalfFloatType, depthBuffer: false }), before = screen({ depthBuffer: false });
  const coarse = () => screen({ stencilBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) });
  let moving = coarse(), past = coarse(); // the coarse picture of now, and of a moment ago
  let carried = screen({ type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', depthBuffer: false }), next = carried.clone(); // ten bits a colour, so that small steps still add up
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(); quad.frustumCulled = false; flat.add(quad);
  const addUp = pass('in vec2 vT; uniform sampler2D uPic; uniform float uShare; out vec4 o; void main() { o = vec4(texture(uPic, vT).rgb, uShare); }', { uPic: null, uShare: 1 }, { transparent: true, blending: THREE.NormalBlending });
  const keep = pass('in vec2 vT; uniform sampler2D uPic; out vec4 o; void main() { o = vec4(texture(uPic, vT).rgb, 1.); }', { uPic: sum.texture }); // a flight sets off from the sharp picture at rest
  // Carries the last picture over to where the camera is now, and adds the new one: every picture is shifted a little, so detail builds up.
  // The city stands still, so what was seen before is right wherever it lay at the same distance: only there may it differ from the coarser new picture
  const carry = pass(`precision highp sampler2D; in vec2 vT; uniform sampler2D uPic, uDeep, uDeepLast, uLast; uniform vec2 uShift; uniform mat4 uBack; uniform float uLens, uFresh, uTurn, uFine; out vec4 o;
    vec3 last(vec2 uv) { // a sharp (Catmull-Rom) look-up in five reads
      vec2 size = vec2(textureSize(uLast, 0)), p = uv * size, c = floor(p - .5) + .5, f = p - c, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w = w1 + w2, m = (c + w2 / w) / size, a = (c - 1.) / size, b = (c + 2.) / size;
      vec4 s = vec4(texture(uLast, vec2(m.x, a.y)).rgb, 1.) * w.x * w0.y + vec4(texture(uLast, vec2(a.x, m.y)).rgb, 1.) * w0.x * w.y + vec4(texture(uLast, m).rgb, 1.) * w.x * w.y + vec4(texture(uLast, vec2(b.x, m.y)).rgb, 1.) * w3.x * w.y + vec4(texture(uLast, vec2(m.x, b.y)).rgb, 1.) * w.x * w3.y;
      return s.rgb / s.a; }
    void main() {
      vec2 size = vec2(textureSize(uPic, 0)), wide = 1. / size, q = (vT - uShift) * size, i = floor(q) + .5, at = i * wide, f = q - i;
      vec3 c = textureLod(uPic, at, 0.).rgb, x0 = textureLodOffset(uPic, at, 0., ivec2(1, 0)).rgb, x1 = textureLodOffset(uPic, at, 0., ivec2(-1, 0)).rgb, x2 = textureLodOffset(uPic, at, 0., ivec2(0, 1)).rgb, x3 = textureLodOffset(uPic, at, 0., ivec2(0, -1)).rgb;
      vec3 lo = min(c, min(min(x0, x1), min(x2, x3))), hi = max(c, max(max(x0, x1), max(x2, x3))), plain = (c + x0 + x1 + x2 + x3) / 5.;
      float d = min(textureLod(uDeep, at, 0.).r, min(min(textureLodOffset(uDeep, at, 0., ivec2(1, 0)).r, textureLodOffset(uDeep, at, 0., ivec2(-1, 0)).r), min(textureLodOffset(uDeep, at, 0., ivec2(0, 1)).r, textureLodOffset(uDeep, at, 0., ivec2(0, -1)).r)));
      float near = exp(-uFine * dot(f, f)); // uFine: a new sample counts for the one screen pixel it hit, not for its neighbours
      vec3 crisp = textureLod(uPic, (i + sign(f) * smoothstep(.3, .7, abs(f))) * wide, 0.).rgb;
      vec4 p = uBack * vec4(vec3(vT, d) * 2. - 1., 1.); p.xyz /= p.w; vec2 was = p.xy * .5 + .5; bool known = uFresh < .5 && all(greaterThan(was, vec2(0.))) && all(lessThan(was, vec2(1.)));
      if (!known) { o = vec4(plain, 1.); return; }
      float far = p.z + uLens; // one over how far away it was a moment ago; and what was seen there then
      vec3 then = vec3(textureLod(uDeepLast, was - wide, 0.).r, textureLod(uDeepLast, was, 0.).r, textureLod(uDeepLast, was + wide, 0.).r) * 2. - 1. + uLens - far; float off = min(abs(then.x), min(abs(then.y), abs(then.z))) / abs(far);
      float same = 1. - smoothstep(.015, .04, off); vec3 room = (hi - lo) * .5 * same + .06 * same;
      o = vec4(mix(clamp(last(was), lo - room, hi + room), mix(plain, crisp, same), mix(mix(.45, .015, same), mix(.6, .1, same), near)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTurn * 5.588238, vec2(.06711056, .00583715)))) - .5) / 1023., 1.); }`, { uPic: null, uDeep: null, uDeepLast: null, uLast: null, uLens: 0, uTurn: 0, uFine: 2.2, uShift: new THREE.Vector2(), uBack: new THREE.Matrix4(), uFresh: 1 });
  const show = pass(`in vec2 vT; uniform sampler2D uPic, uSharp, uBefore; uniform float uRest, uMix, uEdge; out vec4 o;
    void main() { vec3 c = texture(uPic, vT).rgb;
      if (uRest < 1.) { vec2 e = 1. / vec2(textureSize(uPic, 0)); vec3 n = texture(uPic, vT + vec2(0., e.y)).rgb, s = texture(uPic, vT - vec2(0., e.y)).rgb, w = texture(uPic, vT - vec2(e.x, 0.)).rgb, r = texture(uPic, vT + vec2(e.x, 0.)).rgb; // crisper edges while moving, without halos
        c = mix(clamp(c + (c * 4. - n - s - w - r) * uEdge, min(c, min(min(n, s), min(w, r))), max(c, max(max(n, s), max(w, r)))), texture(uSharp, vT).rgb, uRest); }
      else c = texture(uSharp, vT).rgb;
       if (uMix < 1.) c = mix(texture(uBefore, vT).rgb, c, uMix);
      o = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.); }`, { uPic: null, uSharp: sum.texture, uBefore: before.texture, uRest: 0, uMix: 1, uEdge: 0.3 });
  const blit = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(flat, camera); };
  const roomMaterials = new Set(); world.room.traverse((m) => m.material && roomMaterials.add(m.material));
  roomMaterials.forEach((m) => Object.assign(m, { stencilFunc: THREE.EqualStencilFunc, stencilRef: 1, stencilWriteMask: 0 }));

  function draw(s, target, shift, soft) { // shift: which of the tiny shifts; soft: also move the sun a little, for soft shadows
    aim(s, (halton(shift, 2) - 0.5) / target.width, (halton(shift, 3) - 0.5) / target.height);
    const l = setStory(s), sun = l.sun, close = camera.position.distanceTo(INSIDE_316.pos), entered = close < 1.2 && camera.position.z < WINDOW_316.z;
    if (soft) { const a = halton(shift, 5) * 6.283, r = Math.sqrt(halton(shift, 7)) * SUN_WIDTH; sun.add(off3.set(Math.cos(a) * r, (halton(shift, 11) - 0.5) * r, Math.sin(a) * r)).normalize(); }
    if (!entered) shadows(sun, l.open, soft);
    shared.uEye.value.copy(camera.position); shared.uPixel.value.set(2 / target.width, 2 / target.height);
    renderer.setRenderTarget(target); renderer.clear();
    const away = camera.position.distanceTo(world.robot.heart); world.robot.group.visible = away < ROBOT_REACH; for (const m of world.details) m.visible = away < DETAIL_REACH;
    if (!entered) renderer.render(world.main, camera);
    if (close > ROOM_REACH) return;
    if (!entered) renderer.render(world.mark, camera);
    aimInside(); shared.uEye.value.setFromMatrixPosition(inside.matrixWorld); roomMaterials.forEach((m) => { m.stencilWrite = !entered; });
    if (entered) renderer.clearDepth(); renderer.render(world.room, inside);
    shared.uEye.value.copy(camera.position); world.veil.uniforms.uFade.value = smooth((close - ROOM_REACH * 0.45) / (ROOM_REACH * 0.5));
    if (!entered && world.veil.uniforms.uFade.value) renderer.render(world.overlay, camera);
  }
  const off3 = new THREE.Vector3();

  // ---------- Following the scroll ----------
  let at = goal(), speed = 0, raf = 0, last = 0, mix = 1, refined = 0, drawnAt = -1, dirty = true, pause = false, pace = FRAME_MS;
  function follow(dt) { // critically damped: starts and stops gently however the reader scrolls
    const to = goal(); if (Math.abs(to - at) < CREEP && Math.abs(speed) < CREEP * 10) { speed = 0; return; }
    const gap = clamp(at - to, -MAX_SPEED * SMOOTH_S, MAX_SPEED * SMOOTH_S), om = 2 / SMOOTH_S, x = om * dt, decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), tmp = (speed + om * gap) * dt;
    speed = (speed - om * tmp) * decay;
    let next = at - gap + (gap + tmp) * decay;
    if ((to - at > 0) === (next > to) || Math.abs(next - to) < 2e-4) { next = to; speed = 0; }
    at = next;
  }
  const seen = new THREE.Matrix4(), was = new THREE.Matrix4(); let turnOf = 0, lensWas = 0;
  function fly() { // one picture of the flight
    turnOf = turnOf % 16 + 1; [moving, past] = [past, moving]; fit(moving); draw(at, moving, turnOf); const u = carry.uniforms, lens = camera.projectionMatrix.elements;
    u.uPic.value = moving.texture; u.uDeep.value = moving.depthTexture; u.uDeepLast.value = past.depthTexture; u.uTurn.value = turnOf; u.uFine.value = Math.max(2.2, 2 * (full[0] / moving.width) ** 2); u.uLens.value = lensWas; u.uShift.value.set((halton(turnOf, 2) - 0.5) / moving.width, (halton(turnOf, 3) - 0.5) / moving.height);
    aim(at); was.copy(seen); seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uBack.value.copy(seen).invert(); u.uBack.value.premultiply(was); u.uLast.value = carried.texture; lensWas = lens[10];
    blit(carry, next); [carried, next] = [next, carried]; show.uniforms.uPic.value = carried.texture; u.uFresh.value = 0;
  }
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; raf = 0;
    if (speed) pace += (dt * 1000 - pace) * 0.06;
    if (pace > SLOW_MS && scale > MIN_SCALE) { scale = Math.max(MIN_SCALE, scale * 0.85); pace = FRAME_MS; }
    if (Math.abs(goal() - at) > JUMP) { show.uniforms.uBefore.value = null; blit(show, before); show.uniforms.uBefore.value = before.texture; at = goal(); speed = 0; mix = 0; carry.uniforms.uFresh.value = 1; } // menu links dissolve to the new place
    else follow(dt);
    mix = Math.min(1, mix + dt / DISSOLVE_S); show.uniforms.uMix.value = smooth(mix);
    if (at !== drawnAt || dirty) {
      if (refined >= REFINE_SHOW && !dirty) { blit(keep, next); [carried, next] = [next, carried]; show.uniforms.uEdge.value = 0; }
      show.uniforms.uEdge.value = Math.min(0.3, show.uniforms.uEdge.value + 0.02); fly(); drawnAt = at; dirty = false; refined = 0; onMove(at); }
    else if (refined < REFINE && (refined < REFINE_SHOW * 2 || (pause = !pause))) { // the first ones at once, then every other turn, so the graphics card is free the moment the reader scrolls on
      draw(at, still, ++refined, true); addUp.uniforms.uPic.value = still.texture; addUp.uniforms.uShare.value = 1 / refined; blit(addUp, sum); }
    show.uniforms.uRest.value = Math.min(1, refined / REFINE_SHOW);
    blit(show, null); renderer.info.reset();
    if (refined < REFINE || mix < 1 || speed || Math.abs(goal() - at) >= CREEP) wake();
  }
  const wake = () => { if (ready && !raf) { if (performance.now() - last > 100) last = performance.now(); raf = requestAnimationFrame(frame); } };

  /** Finds how fine a moving picture may be on this graphics card: two timed pictures give the cost of a picture and of a pixel. */
  function tune() {
    const time = (k) => { scale = k; const one = new Uint8Array(4); let best = Infinity; for (let i = 0; i < 4; i++) { const t = performance.now(); drawnOpen = -1; fly(); renderer.readRenderTargetPixels(moving, 0, 0, 1, 1, one); if (i) best = Math.min(best, performance.now() - t); } return best; };
    const small = time(0.5), large = time(0.9), perArea = Math.max(1e-3, (large - small) / (0.81 - 0.25)), base = small - perArea * 0.25;
    scale = clamp(Math.sqrt(Math.max(0, FRAME_MS - base) / perArea), MIN_SCALE, MAX_SCALE);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (w * h))); width = w; height = h; full = [Math.round(w * ratio), Math.round(h * ratio)];
    renderer.setPixelRatio(1); renderer.setSize(...full, false); for (const t of [still, sum, before, carried, next]) t.setSize(...full); carry.uniforms.uFresh.value = 1;
    dirty = true; wake();
  }
  resize(); aim(at); await Promise.all([world.main, world.room, world.casting, world.overlay].map((s) => renderer.compileAsync(s, camera)));
  photograph(); tune(); if (lost || renderer.getContext().isContextLost()) throw new Error('Graphics were lost while loading'); ready = true; new ResizeObserver(resize).observe(canvas); resize();
  const tip = new THREE.Vector3();
  /** Where hand i is on the page, in pixels */
  const handAt = (i) => { tip.copy(world.robot.tips[i]).project(camera); return [(tip.x * 0.5 + 0.5) * width, (0.5 - tip.y * 0.5) * height]; };
  return { wake, handAt, get at() { return at; }, get resting() { return refined >= REFINE && mix === 1; }, get scale() { return scale; } };
}
