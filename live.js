// The live 3D scene behind the page. The camera flies with the scroll (city/path.js is the route), and every picture of the flight is
// drawn anew at the full sharpness of the screen: nothing is carried over from the one before, so nothing can blur. When the camera
// rests, the same view is averaged over tiny shifts for perfectly smooth edges. After that nothing is drawn at all.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCity } from './city/city.js';
import { ROOM_316, DESK_SPOT } from './city/rooms.js';
import { buildRobot } from './city/robot.js';
import { plantGreenery, leafSheet } from './city/trees.js';
import { cameraAt, storyAt, DESK, DESK_TURN, placeAt, WINDOW_316, INSIDE_316 } from './city/path.js';
export { placeAt, takeRoute } from './city/path.js';
import { ROOMS } from './city/hotel.js';
import { LOOK, PAINTED, ZONES, shared, surface, windowsLook, glassLook, leafLook, skyLook, threadLook, glowLook, coreLook, depthLook, robotLook } from './city/look.js';

const VERSION = 'city3';                 // of the files in assets/city
const FOCAL_X = 0.615;                   // the camera looks at this share of the width, clear of the text (object-position in styles.css)
const SMOOTH_S = 0.2, MAX_SPEED = 23;   // camera follow: settling time, and top speed on the route per second
const TURN_S = 0.16;                     // how quickly a picked hand comes forward and the view turns to it
const GAZE_S = 0.12, GAZE = [[-0.5, 0.5], [-0.22, 0.22], [-0.5, 1.4]]; // looking around (place.js): how quickly the view follows the hand, and how far it turns sideways, up or down, and zooms (in doublings)
const JUMP = 40, DISSOLVE_S = 0.6;       // further than this (a menu link) dissolves instead of racing through the flight
const FRAME_MS = 16.7, SLOW_MS = 36;     // a picture's turn on the screen, and the pace at which pictures get lighter (battery savers hold every page to 33)
const CREEP = 0.004;                     // a move too small to see is left out
const REFINE = 48, REFINE_SHOW = 4;      // pictures averaged once the camera rests, and how many until they have taken over
const MIRROR_SIZE = 256;

const ROOM_SCALE = 3.33;               // room 316 is furnished in metres, the hotel is smaller
const FAR = 420;                         // how far the camera sees
const MIN_SCALE = 0.5;                   // how much coarser than the screen a moving picture may get on a graphics card that cannot keep up
const UPRIGHT = matchMedia('(max-width: 1100px) and (orientation: portrait)'); // phones and tablets with the card below the 3D, as in styles.css
const SMALL = matchMedia('(max-width: 640px)');
const DRAWS_GLASS = matchMedia('(pointer: fine)'); // the glass is drawn here, not by the browser (styles.css, Surfaces): far cheaper. A touch screen scrolls ahead of the picture, so there the browser does it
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
  const [skyMap, lampMap, ...painted] = await Promise.all([get('light-sky', light), get('light-lamps', light), ...PAINTED.flatMap((n) => [get(n, { ...tile, colorSpace: THREE.SRGBColorSpace }), get(`${n}-bump`, { ...tile, anisotropy: 1 })])]);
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
  const bare = (geo) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setAttribute('lift', new THREE.BufferAttribute(Uint8Array.from(geo.attributes.lift.array), 1)); g.setIndex(geo.index); return g; }, visible = [bare(city.windows)], small = [], details = [];
  const add = (scene, mesh, order = 0) => { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; scene.add(mesh); return mesh; };
  for (const [name, geo] of city.parts) {
    const isDetail = /@(lobby|kitchen)$/.test(name) && areaOf(geo) < DETAIL_AREA, mesh = add(name.endsWith('@316') ? room : main, new THREE.Mesh(geo, surface(name, painted)), name.includes('@') ? 1 : name === 'asphalt' ? 3 : 2);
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
  const early = depthLook(); add(main, new THREE.Mesh(mergeGeometries(visible), early), -1); details.push(add(main, new THREE.Mesh(mergeGeometries(small), early), -1));
  return { main, room, mark, overlay, veil, lines, robot, details };
}

const FULLSCREEN = 'out vec2 vT; void main() { vT = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms, more = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, ...more });

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ goal: () => number, onMove: (at: number) => void, onLost: () => void, back?: number, bar?: Element | null, cards?: Element[] }} o goal gives the place on the route that belongs to the current scroll position; onMove reports where the camera is;
 *   onLost fires when the graphics card gives up and the plain stills have to take over; bar and cards are the panes of glass over the scene; back zooms the picture out, where more of them cover it
 */
export async function createLive(canvas, { goal, onMove, onLost, back = 1, bar = document.querySelector('.nav'), cards = [...document.querySelectorAll('.col, .example, .also, .footer'), bar] }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false; // the shaders write finished screen colours
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('This graphics card cannot average pictures');
  let lost = false, ready = false; // lost while still loading: throws below, so the caller falls back
  canvas.addEventListener('webglcontextlost', () => { lost = true; if (ready) { cancelAnimationFrame(raf); raf = -1; onLost(); } });
  const textures = await loadTextures(Math.min(4, renderer.capabilities.getMaxAnisotropy()));
  shared.uSkyMap.value = textures.skyMap; shared.uLampMap.value = textures.lampMap;
  const city = buildCity(), world = assemble(city, textures.painted), camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, FAR), inside = new THREE.Camera();
  inside.matrixWorldAutoUpdate = false;

  // ---------- The job at the front desk: its hand comes forward. 1.5 is halfway from the second job to the third ----------
  let job = 0; const hands = [1, 0, 0, 0, 0, 0];
  function turn(dt) { // eases towards the job; true while something still moves
    const k = 1 - Math.exp(-dt / TURN_S), ease = (from, to) => (Math.abs(to - from) < 0.002 ? to : from + (to - from) * k), was = hands.join() + DESK.az;
    hands.forEach((h, i) => { hands[i] = ease(h, Math.max(0, 1 - Math.abs(i - job))); }); const a = Math.floor(job), b = Math.ceil(job); DESK.az = ease(DESK.az, DESK_TURN[a] + (DESK_TURN[b] - DESK_TURN[a]) * (job - a));
    return was !== hands.join() + DESK.az;
  }
  const pick = (i) => { if (i !== job) { job = i; dirty = true; wake(); } };

  // ---------- Light for a place on the route ----------
  function setStory(s) {
    const l = storyAt(s, shared.uRooms.value);
    shared.uNight.value = l.night; shared.uSun.value.copy(l.sun); shared.uSunCol.value.fromArray(l.glow).multiplyScalar(0.98);
    const day = 1 - l.night; shared.uSkyCol.value.set(0.43 * day + 0.018 * l.night, 0.46 * day + 0.024 * l.night, 0.51 * day + 0.042 * l.night);
    shared.uHaze.value.fromArray(l.sky); shared.uExposure.value = 0.95 + 0.2 * l.night; shared.uOpen.value = l.open; world.robot.pose(hands.map((h) => h * l.atDesk)); shared.uThreads.value = l.threads;
    world.lines.visible = l.threads > 0.002; ZONES[''].uLampGain.value = 0.1 + 1.6 * l.night; for (const z of ['@lobby', '@kitchen']) ZONES[z].uLampGain.value = 1.25 + 0.75 * l.night;
  }

  // ---------- Reflections: the scene photographs its surroundings once, by day and, if the route has one, by night ----------
  function photograph() {
    const spots = [['', [9, 5, 11], world.main, [-60, 0, -60], [60, 60, 60]], ['@lobby', [0.2, 0.95, 2], world.main, [-3.86, 0.2, -0.15], [3.86, 1.69, 3.86]], ['@kitchen', [2.56, 1.18, -0.82], world.main, [0.22, 0.2, -3.74], [3.86, 1.69, 1.48]], ['@316', [ROOM_316.x + 1, ROOM_316.y + 1.5, ROOM_316.z], world.room, [ROOM_316.x - 4.5, ROOM_316.y, ROOM_316.z - 3.5], [ROOM_316.x + 4.5, ROOM_316.y + 2.9, ROOM_316.z + 3.5]]];
    shared.uRaw.value = 1; shared.uMirror.value = 0; world.robot.group.visible = false;
    const shots = [], day = placeAt('hero') ?? placeAt('t0800'), night = placeAt('t2330');
    for (const [time, s] of night === undefined ? [['uDay', day]] : [['uDay', day], ['uDark', night]]) for (const [zone, at, scene, lo, hi] of spots) {
      setStory(s); world.lines.visible = false;
      const target = new THREE.WebGLCubeRenderTarget(MIRROR_SIZE, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), eye = new THREE.CubeCamera(0.02, 400, target);
      eye.position.set(...at); eye.updateMatrixWorld(); shared.uEye.value.copy(eye.position); eye.update(renderer, scene); shots.push([zone, time, target.texture]);
      ZONES[zone].uBoxLo.value.set(...lo); ZONES[zone].uBoxHi.value.set(...hi); ZONES[zone].uBoxAt.value.set(...at);
    }
    for (const [zone, time, texture] of shots) { ZONES[zone][time].value = texture; if (night === undefined) ZONES[zone].uDark.value = texture; } // a route without a night never shows it
    shared.uRaw.value = 0; shared.uMirror.value = 1;
  }
  // ---------- Camera: a 16:9 picture that covers the window, as the stills do ----------
  let width = 1, height = 1, full = [1, 1], scale = 1; // window, its picture at rest, and how much coarser a moving one is
  // Where the subject sits on the screen, and how far the picture is zoomed out, so that it fits the space the card leaves free
  function framing(fit) {
    if (UPRIGHT.matches) return SMALL.matches ? { x: 0.5, y: 0.29, out: 1.6 + 0.2 * fit } : { x: 0.5, y: 0.33, out: 1.3 + 0.2 * fit };
    return { x: FOCAL_X + 0.13 * fit, y: 0.5, out: 1 + fit * Math.max(0, 1.74 * height / width - 1) };
  }
  // Looking around: outdoors the camera walks round what it looks at, indoors it turns where it stands. What is seen follows the hand either way
  let gaze = [0, 0, 0], gazeTo = [0, 0, 0];
  function turned(p) {
    if (!gaze[0] && !gaze[1]) return p;
    const out = clamp((44 - p.fov) / 12, 0, 1), way = 1 - 2 * out, d = p.d * out, tilt = Math.asin(clamp(-p.fwd[1], -1, 1)), az = Math.atan2(-p.fwd[0], -p.fwd[2]) + gaze[0] * way, el = clamp(tilt - gaze[1] * way, Math.min(tilt, out ? 0.04 : -0.3), 1.2);
    const back = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    return { ...p, pos: p.pos.map((q, i) => q + (p.fwd[i] + back[i]) * d), fwd: back.map((q) => -q) };
  }
  function follows(dt) { // true while the view still turns
    const k = 1 - Math.exp(-dt / GAZE_S), was = gaze; if (gaze.every((g, i) => g === gazeTo[i])) return false;
    gaze = was.map((g, i) => (Math.abs(gazeTo[i] - g) < 4e-4 ? gazeTo[i] : g + (gazeTo[i] - g) * k)); return true;
  }
  const look = (yaw, pitch, zoom) => { gazeTo = [yaw, pitch, zoom].map((g, i) => clamp(g, ...GAZE[i])); dirty = true; wake(); };
  function aim(s, jx = 0, jy = 0) { // jx, jy: a shift smaller than a pixel, as a share of the picture
    const p = turned(cameraAt(s)), n = clamp((Math.hypot(p.pos[0], p.pos[2]) - 7) * 0.08, 0.02, 1.5), { x, y, out } = framing(p.fit);
    const px = 2 * Math.tan(THREE.MathUtils.degToRad(p.fov / 2)) / Math.max(height, width * 9 / 16) * n * out * back / 2 ** gaze[2];
    const left = (jx - x) * width * px, top = (y + jy) * height * px;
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
  const screen = (o) => new THREE.WebGLRenderTarget(1, 1, { generateMipmaps: false, ...o }), still = screen({ stencilBuffer: true }), moving = screen({ stencilBuffer: true }), sum = screen({ type: THREE.HalfFloatType, depthBuffer: false }), before = screen({ depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(); quad.frustumCulled = false; flat.add(quad);
  const addUp = pass('in vec2 vT; uniform sampler2D uPic; uniform float uShare; out vec4 o; void main() { o = vec4(texture(uPic, vT).rgb, uShare); }', { uPic: null, uShare: 1 }, { transparent: true, blending: THREE.NormalBlending });
  // To the screen. A moving picture has its stair-stepped edges smoothed along their own direction (FXAA); all the rest stays as drawn
  const show = pass(`in vec2 vT; uniform sampler2D uPic, uSharp, uBefore; uniform float uRest, uMix; out vec4 o;
    float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
    vec3 moving() { vec2 e = 1. / vec2(textureSize(uPic, 0)); vec3 c = textureLod(uPic, vT, 0.).rgb;
      float m = lum(c), a = lum(textureLod(uPic, vT + e * vec2(-.5, -.5), 0.).rgb), b = lum(textureLod(uPic, vT + e * vec2(.5, -.5), 0.).rgb), g = lum(textureLod(uPic, vT + e * vec2(-.5, .5), 0.).rgb), h = lum(textureLod(uPic, vT + e * vec2(.5, .5), 0.).rgb);
      float lo = min(m, min(min(a, b), min(g, h))), hi = max(m, max(max(a, b), max(g, h))); if (hi - lo < max(.06, hi * .16)) return c;
      vec2 d = vec2(g + h - a - b, a + g - b - h); d = clamp(d / (min(abs(d.x), abs(d.y)) + max((a + b + g + h) * .03, .008)), -8., 8.) * e;
      vec3 two = .5 * (textureLod(uPic, vT - d / 6., 0.).rgb + textureLod(uPic, vT + d / 6., 0.).rgb), four = two * .5 + .25 * (textureLod(uPic, vT - d * .5, 0.).rgb + textureLod(uPic, vT + d * .5, 0.).rgb); float l = lum(four); return l < lo || l > hi ? two : four; }
    void main() { vec3 c = uRest < 1. ? mix(moving(), textureLod(uSharp, vT, 0.).rgb, uRest) : textureLod(uSharp, vT, 0.).rgb;
      if (uMix < 1.) c = mix(textureLod(uBefore, vT, 0.).rgb, c, uMix);
      o = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.); }`, { uPic: moving.texture, uSharp: sum.texture, uBefore: before.texture, uRest: 0, uMix: 1 });
  // Behind a card (uPane: its middle and half its size, in page pixels) the picture is soft, and bends inwards near the rounded edge, as in glass.js
  const glass = pass(`in vec2 vT; uniform sampler2D uPic, uSharp, uBefore; uniform float uRest, uMix, uRound; uniform vec4 uPane; uniform vec2 uPage; out vec4 o;
    vec3 pic(vec2 t) { vec3 c = uRest < 1. ? textureLod(uPic, t, 0.).rgb : vec3(0.); if (uRest > 0.) c = mix(c, textureLod(uSharp, t, 0.).rgb, uRest); return uMix < 1. ? mix(textureLod(uBefore, t, 0.).rgb, c, uMix) : c; }
    void main() { vec2 at = vec2(vT.x, 1. - vT.y) * uPage, p = at - uPane.xy, q = abs(p) - uPane.zw + uRound, k = max(q, 0.); float corner = length(k), depth = uRound - corner - min(max(q.x, q.y), 0.);
      if (depth < 0.) discard;
      float t = clamp(1. - depth / 30., 0., 1.), bend = 65. * (1. - sqrt(1. - t * t)); vec2 to = at - sign(p) * bend * (corner > 0. ? k / corner : q.x > q.y ? vec2(1., 0.) : vec2(0., 1.));
      vec3 c = vec3(0.); for (float j = .5; j < 10.; j++) { vec2 s = (to + 6. * sqrt(j / 10.) * vec2(cos(j * 2.4), sin(j * 2.4))) / uPage; c += pic(vec2(s.x, 1. - s.y)); }
      c /= 10.; o = vec4(clamp(mix(vec3(dot(c, vec3(.299, .587, .114))), c, 1.5), 0., 1.), 1.); }`, { uPic: moving.texture, uSharp: sum.texture, uBefore: before.texture, uRest: 0, uMix: 1, uRound: 0, uPane: new THREE.Vector4(), uPage: new THREE.Vector2() });
  const blit = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(flat, camera); };
  const round = new Map();
  /** Draws the glass of the bar and of every card on the screen at this moment, over the finished picture. While a card slides under the bar,
   *  the browser does the bar (.is-over), as only it can soften the card. */
  function drawGlass() {
    if (!DRAWS_GLASS.matches) return;
    const { uPane, uRound, uPage, uRest, uMix } = glass.uniforms, k = full[0] / width, page = canvas.getBoundingClientRect().top; // the picture may scroll away with its section
    uPage.value.set(width, height); uRest.value = show.uniforms.uRest.value; uMix.value = show.uniforms.uMix.value;
    renderer.setScissorTest(true); const under = bar ? bar.getBoundingClientRect().bottom : 0; let isOver = false;
    for (const card of cards) {
      if (card === bar) { bar.classList.toggle('is-over', isOver); if (isOver) continue; }
      const { left, top: y, width: w, height: h } = card.getBoundingClientRect(), top = y - page; if (!w || top > height || top + h < 0) continue;
      isOver ||= y < under;
      uPane.value.set(left + w / 2, top + h / 2, w / 2, h / 2); uRound.value = Math.min(round.get(card), w / 2, h / 2);
      renderer.setScissor(left * k, (height - top - h) * k, w * k, h * k); blit(glass, null);
    }
    renderer.setScissorTest(false);
  }
  const roomMaterials = new Set(); world.room.traverse((m) => m.material && roomMaterials.add(m.material));
  roomMaterials.forEach((m) => Object.assign(m, { stencilFunc: THREE.EqualStencilFunc, stencilRef: 1, stencilWriteMask: 0 }));

  function draw(s, target, shift = 0) { // shift: which of the tiny shifts, or none
    aim(s, shift && (halton(shift, 2) - 0.5) / target.width, shift && (halton(shift, 3) - 0.5) / target.height);
    setStory(s); const close = camera.position.distanceTo(INSIDE_316.pos), entered = close < 1.2 && camera.position.z < WINDOW_316.z;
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
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; raf = 0;
    if (speed) pace += (dt * 1000 - pace) * 0.02; // about a second of slow pictures in a row, not one busy moment
    if (pace > SLOW_MS && scale > MIN_SCALE) { sizeMoving(Math.max(MIN_SCALE, scale * 0.85)); pace = FRAME_MS; }
    if (Math.abs(goal() - at) > JUMP) { show.uniforms.uBefore.value = null; show.uniforms.uMix.value = 1; blit(show, before); show.uniforms.uBefore.value = before.texture; at = goal(); speed = 0; mix = 0; } // menu links dissolve to the new place
    else follow(dt);
    mix = Math.min(1, mix + dt / DISSOLVE_S); show.uniforms.uMix.value = smooth(mix);
    if (turn(dt) | follows(dt)) dirty = true;
    if (at !== drawnAt || dirty) { draw(at, moving); drawnAt = at; dirty = false; refined = 0; onMove(at); }
    else if (refined < REFINE && (refined < REFINE_SHOW * 2 || (pause = !pause))) { // the first ones at once, then every other turn, so the graphics card is free the moment the reader scrolls on
      draw(at, still, ++refined); addUp.uniforms.uPic.value = still.texture; addUp.uniforms.uShare.value = 1 / refined; blit(addUp, sum);
      if (refined === REFINE && scale < 1) sizeMoving(Math.min(1, scale / 0.85)); } // rested: the next scroll tries finer again
    show.uniforms.uRest.value = Math.min(1, refined / REFINE_SHOW);
    blit(show, null); drawGlass(); renderer.info.reset();
    if (refined < REFINE || mix < 1 || speed || Math.abs(goal() - at) >= CREEP) wake();
  }
  const wake = () => { if (ready && !raf) { if (performance.now() - last > 100) last = performance.now(); raf = requestAnimationFrame(frame); } };

  const sizeMoving = (to = scale) => { scale = to; moving.setSize(...full.map((x) => Math.round(x * scale))); };
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (w * h))); width = w; height = h; full = [Math.round(w * ratio), Math.round(h * ratio)];
    renderer.setPixelRatio(1); renderer.setSize(...full, false); for (const t of [still, sum, before]) t.setSize(...full); sizeMoving();
    for (const e of cards) round.set(e, parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0);
    dirty = true; wake();
  }
  resize(); aim(at); await Promise.all([world.main, world.room, world.overlay].map((s) => renderer.compileAsync(s, camera)));
  photograph(); if (lost || renderer.getContext().isContextLost()) throw new Error('Graphics were lost while loading'); ready = true; new ResizeObserver(resize).observe(canvas); resize();
  const moved = new ResizeObserver(() => wake()); cards.forEach((e) => moved.observe(e)); // a question opens: the glass follows its card
  const tip = new THREE.Vector3();
  /** Where hand i is on the page, in pixels */
  const handAt = (i) => { tip.copy(world.robot.tips[i]).project(camera); return [(tip.x * 0.5 + 0.5) * width, (0.5 - tip.y * 0.5) * height]; };
  /** To a place at once, without the flight */
  const jump = (s) => { at = s; speed = 0; mix = 1; gaze = [0, 0, 0]; gazeTo = [0, 0, 0]; dirty = true; wake(); };
  return { wake, pick, handAt, look, jump, get gaze() { return gazeTo; }, get at() { return at; }, get resting() { return refined >= REFINE && mix === 1; }, get scale() { return scale; } };
}
