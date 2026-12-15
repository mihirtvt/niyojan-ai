// Niyojan redesign: one hotel, one day. Scroll drives the sky, the camera and which rooms Manas has verified.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildHotel, buildSky, floorY, FLOORS, TOP } from './hotel.js';
import { buildSurroundings } from './surroundings.js';
import { buildPlaces } from './places.js';
import { buildInteriors } from './interiors.js';

// Motion stops for visitors whose system asks for reduced motion.
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let still = motionQuery.matches;
motionQuery.addEventListener('change', () => {
  still = motionQuery.matches;
  const name = currentName;
  currentName = null;
  setStep(name); // restart the step without timers or flicker
});

const EXPLODE_GAP = 0.85;

// Room looks: emissive colour + intensity. Teal = verified by Manas, red = needs attention.
// 'lit' is scaled by darkness, the way a lit room reads faintly by day and strongly at night.
const LOOKS = {
  off: [0x000000, 0],
  lit: [0xffd29a, 0.7],
  verified: [0x19d3c0, 2.6],
  alert: [0xff4128, 3.4],
};

const hash = (n) => ((n * 2654435761) >>> 0) % 100;
const onFloor4 = (n) => Math.floor(n / 100) === 4;
const STORY = (n) => onFloor4(n) || n === 316 || n === 714; // rooms Manas verified earlier in the day
const LOBBY = 0;

const timers = [];
const later = (ms, fn) => timers.push(setTimeout(fn, ms));
const countEl = document.getElementById('verified-count');
const barEl = document.getElementById('verified-bar');
const setCount = (n) => { countEl.textContent = String(n); barEl.style.transform = `scaleX(${n / 12})`; };

// cam: [azimuth rad, elevation rad, distance, target height]; sun: [elevation 0..1, colour, intensity]
// at: which place the camera looks at (see places.js / interiors.js); the hotel when omitted
const STEPS = {
  hero: { sky: '#E6E6E3', cam: [0.62, 0.12, 36, 7], sun: [0.32, '#fff1df', 2.7], bloom: 0.3, lines: 0, orbit: true,
    rooms: (n) => (n === LOBBY || hash(n) < 50 ? 'lit' : 'off') },
  drift: { sky: '#DEDDDA', cam: [0.95, 0.05, 28, 6.4], sun: [0.55, '#ece8f2', 1.5], bloom: 0.45, lines: 0,
    rooms: (n) => (hash(n) > 92 ? 'alert' : hash(n) < 40 ? 'lit' : 'off'),
    enter: () => { if (!still) timers.push(setInterval(flicker, 240)); } },
  shift: { sky: '#E7E7E4', at: 'cafe', cam: [0.35, 0.2, 12, 0.5], sun: [0.9, '#ffffff', 3], bloom: 0.4, lines: 0,
    rooms: () => 'lit' },
  flow: { sky: '#E8E8E5', cam: [0.9, 0.22, 40, 8.4], sun: [0.8, '#ffffff', 2.9], bloom: 0.4, lines: 1,
    rooms: (n) => (hash(n) < 35 ? 'verified' : 'lit') },
  team: { sky: '#E6E6E3', at: 'lobby', cam: [0.62, 0.5, 26, 1], sun: [0.6, '#fff6ea', 2.8], bloom: 0.2, lines: 0,
    rooms: (n) => (n === LOBBY || hash(n) < 20 ? 'verified' : hash(n) < 60 ? 'lit' : 'off') },
  t0630: { sky: '#E8E2DB', at: 'kitchen', cam: [0.6, 0.5, 25, 1], sun: [0.1, '#ffc08e', 2.2], bloom: 0.45, lines: 0,
    rooms: (n) => (n === LOBBY || hash(n) < 30 ? 'lit' : 'off'),
    enter: () => later(still ? 0 : 1400, () => setLook(LOBBY, 'verified')) },
  t0800: { sky: '#E7E7E4', cam: [0.8, 0.08, 26, floorY(4) + 1], sun: [0.5, '#fff3e0', 2.8], bloom: 0.45, lines: 0.2,
    rooms: (n) => (onFloor4(n) ? 'off' : hash(n) < 45 ? 'lit' : 'off'),
    enter: () => {
      const floor = rooms.filter((r) => onFloor4(r.n));
      setCount(0);
      floor.forEach((r, i) => later(still ? 0 : 500 + i * 260, () => { r.look = 'verified'; setCount(i + 1); }));
    } },
  t1115: { sky: '#E8E8E5', at: 'room', cam: [0.6, 0.55, 24, 0.8], sun: [0.85, '#ffffff', 3], bloom: 0.45, lines: 0,
    rooms: (n) => (n === 316 ? 'alert' : onFloor4(n) ? 'verified' : hash(n) < 50 ? 'lit' : 'off'),
    enter: () => later(still ? 0 : 3200, () => setLook(316, 'verified')) },
  t1400: { sky: '#E7E7E4', at: 'pool', cam: [0.3, 0.62, 20, 0.4], sun: [0.75, '#fff8ec', 2.9], bloom: 0.45, lines: 0,
    rooms: (n) => (n === 714 ? 'off' : STORY(n) ? 'verified' : hash(n) < 55 ? 'lit' : 'off'),
    enter: () => later(still ? 0 : 900, () => setLook(714, 'verified')) },
  t1700: { sky: '#E6DED5', at: 'dock', cam: [1.6, 0.85, 15, 0.6], sun: [0.08, '#ffd6b8', 2.3], bloom: 0.6, lines: 0,
    rooms: (n) => (STORY(n) ? 'verified' : hash(n) < 70 ? 'lit' : 'off') },
  t2330: { sky: '#15171B', cam: [0.7, 0.12, 32, 6.6], sun: [0.6, '#9fb4e8', 0.25], bloom: 0.75, lines: 0.35,
    rooms: (n) => (STORY(n) ? 'verified' : n === LOBBY || hash(n) < 24 ? 'lit' : 'off') },
  hood: { sky: '#111316', cam: [0.6, 0.18, 44, 10], sun: [0.6, '#9fb4e8', 0.3], bloom: 0.45, lines: 1, explode: 1,
    rooms: (n) => (STORY(n) ? 'verified' : 'lit') },
  robotics: { sky: '#15171B', cam: [1.08, 0.05, 23, floorY(4) + 1], sun: [0.6, '#9fb4e8', 0.25], bloom: 0.4, lines: 0.15,
    rooms: (n) => (hash(n) < 70 ? 'verified' : 'lit') },
  future: { sky: '#E6E6E3', cam: [0.6, 0.18, 36, 8], sun: [0.32, '#fff1df', 2.7], bloom: 0.35, lines: 1, orbit: true,
    rooms: (n) => (hash(n) < 40 ? 'verified' : 'lit') },
};

// ---------- State ----------
let rooms = [];
let current = null, currentName = null;
let gl = null;
let spots = {}; // place name → ground point, filled once the scene is built
const HOTEL = new THREE.Vector3();
let shadowDirty = true; // the sun's shadow map is redrawn only when something that casts or receives it moves
const live = { pos: new THREE.Vector3(), az: 0.62, el: 0.12, dist: 36, ty: 7, explode: 0, lines: 0, bloom: 0.3, sunEl: 0.28, sunI: 2.6,
  sky: new THREE.Color(STEPS.hero.sky), sun: new THREE.Color(STEPS.hero.sun[1]) };
const target = { sky: new THREE.Color(STEPS.hero.sky), sun: new THREE.Color() };

function setLook(n, look) {
  const r = rooms.find((x) => x.n === n);
  if (r) r.look = look;
}

function flicker() {
  const r = rooms[(Math.random() * rooms.length) | 0];
  if (r.n === LOBBY) return;
  const roll = Math.random();
  r.look = roll < 0.06 ? 'alert' : roll < 0.55 ? 'lit' : 'off';
}

// ---------- Scene ----------
/**
 * Swap the procedural structure for the Blender-modelled hotel (baked stone, chamfered edges, furnished lobby).
 * Room lights, glass and curtains stay procedural so the story keeps driving them. If the model fails to load,
 * the procedural building simply stays.
 */
function loadModel(scene, floors, aniso) {
  new GLTFLoader().load('assets/hotel.glb', (gltf) => {
    const model = gltf.scene;
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (!o.material.map) return;
      o.material.color.setHex(0xc6d0dc); // tint the warm baked stone toward cool limestone
      o.material.map.anisotropy = aniso; // keeps the facade texture crisp at the camera's grazing angle
    });
    const parts = [['Lobby', scene], ...floors.map((g, i) => [`Floor_${i + 1}`, g])]
      .map(([name, parent]) => [model.getObjectByName(name), parent]);
    if (parts.some(([node]) => !node)) { console.warn('hotel.glb is missing expected nodes; keeping the procedural building.'); return; }
    const shell = [];
    scene.traverse((o) => { if (o.userData.shell) shell.push(o); });
    shell.forEach((o) => o.removeFromParent());
    parts.forEach(([node, parent]) => parent.add(node));
    shadowDirty = true;
    window.__modelReady = true;
  }, undefined, (err) => console.warn('Hotel model failed to load; keeping the procedural building.', err));
}

function initScene(canvas) {
  // antialias is off: the post-processing chain renders to its own targets, so canvas MSAA would only cost memory
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const small = matchMedia('(pointer: coarse)').matches || innerWidth <= 900;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the sky close to its CSS colour, rolls off highlights
  renderer.toneMappingExposure = 0.88;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.fog = new THREE.Fog(0xffffff, 45, 190);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 600);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8c8375, 0.6);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 });
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);

  const { uniforms: skyU } = buildSky(scene);
  const { ground, setNight, update: moveTraffic } = buildSurroundings(scene);
  const hotel = buildHotel(scene);
  rooms = hotel.rooms;
  const floors = hotel.floors;
  const interiors = buildInteriors(scene);
  spots = { ...buildPlaces(scene), ...interiors };
  const room316 = rooms.find((r) => r.n === 316);
  loadModel(scene, floors, renderer.capabilities.getMaxAnisotropy());

  // Manas: a teal mind above the hotel, threaded to every room
  const core = new THREE.Group();
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 4),
    new THREE.MeshStandardMaterial({ color: 0x9ff3ea, emissive: 0x19d3c0, emissiveIntensity: 1.2, roughness: 0.18, metalness: 0.3 }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.018, 8, 96), new THREE.MeshStandardMaterial({ color: 0xd8dee6, emissive: 0x19d3c0, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.3 }));
  ring.rotation.x = Math.PI / 2.4;
  core.add(orb, ring);
  scene.add(core);
  const linePos = new Float32Array(rooms.length * 6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0x19d3c0, transparent: true, opacity: 0, depthWrite: false });
  scene.add(new THREE.LineSegments(lineGeo, lineMat));

  // MSAA on the composer's own targets: the canvas antialias flag has no effect once post-processing is on
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.5, thickness: 1.5, scale: 1, samples: 16 });
  ao.blendIntensity = 0.85;
  composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.22, 1.2); // threshold above sunlit stone: only lit rooms glow
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  if (new URLSearchParams(location.search).has('export')) window.__three = { THREE, scene, camera, sun, hemi, core, setLook, get rooms() { return rooms; }, get live() { return live; } };
  let distMul = 1;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    if (w > 900) {
      // Desktop: centre the hotel in the gap between the glass column (left, .col width) and the
      // cards / day rail (right, .float width), and back off until it fits there, so nothing overlaps it.
      const colX = Math.max(20, w * 0.05);
      const colRight = colX + Math.min(624, w * 0.44) + 24;
      const rightEdge = w - colX - Math.min(256, w * 0.17) - 24;
      const free = rightEdge - colRight;
      camera.setViewOffset(w, h, -((colRight + rightEdge) / 2 - w / 2), 0, w, h);
      distMul = Math.max(1, (0.7 * h) / (free * 0.85));
    } else {
      // Mobile: hotel sits in the top half, above the text panel.
      camera.setViewOffset(w, h, 0, h * 0.2, w, h);
      distMul = Math.max(1, 1.15 / camera.aspect);
    }
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  // ---------- Quality ----------
  // Start from what the device class can usually manage, then let measured frame times decide: drop a level when
  // frames run slower than ~40 fps, climb back when there is clear headroom, never return to a level that failed.
  // Never render below the screen's own resolution (that is what made the hotel look soft): slow GPUs give up
  // glow, ambient shadowing and edge smoothing first; the glass sheets' blur goes only at the last level.
  const LEVELS = [
    { pr: 1, msaa: 0, bloom: false, ao: false, glass: false },
    { pr: 1, msaa: 0, bloom: false, ao: false },
    { pr: 1, msaa: 4, bloom: true, ao: false },
    { pr: 1.25, msaa: 4, bloom: true, ao: false },
    { pr: 1.5, msaa: 4, bloom: true, ao: true },
  ];
  let level = small ? 2 : 3, ceiling = small ? 3 : 4, sum = 0, frames = 0, calm = 0, warmup = 2;
  function applyQuality() {
    const q = LEVELS[level];
    const pr = Math.min(devicePixelRatio, q.pr);
    for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
      if (rt.samples !== q.msaa) { rt.samples = q.msaa; rt.dispose(); } // reallocated at the new sample count on next use
    }
    renderer.setPixelRatio(pr);
    composer.setPixelRatio(pr);
    ao.enabled = q.ao;
    bloom.enabled = q.bloom;
    document.documentElement.classList.toggle('lite', q.glass === false);
    resize();
  }
  function govern(dt) {
    sum += dt; frames++;
    if (sum < 1.5) return;
    const avg = sum / frames;
    sum = frames = 0;
    if (warmup > 0) { warmup--; return; } // shader compiles and the model load skew the first seconds
    if (avg > 1 / 40 && level > 0) { ceiling = --level; calm = 0; applyQuality(); }
    else if (avg < 1 / 56 && level < ceiling && ++calm >= 2) { level++; calm = 0; applyQuality(); }
  }
  applyQuality();
  let shadowKey = '';

  const v = new THREE.Vector3(), tmp = new THREE.Color(), horizon = new THREE.Color(), white = new THREE.Color(1, 1, 1);

  return function render(t, k, dt) {
    govern(dt);
    const dark = THREE.MathUtils.clamp(1 - live.sunI / 2.2, 0, 1); // 0 by day, ~1 at night
    const az = live.az + (current?.orbit && !still ? 0.16 * Math.sin(t * 0.12) : 0);
    const d = live.dist * distMul;
    const p = live.pos;
    const ty = p.y + live.ty + live.explode * 4.2;
    camera.position.set(p.x + Math.sin(az) * Math.cos(live.el) * d, ty + Math.sin(live.el) * d, p.z + Math.cos(az) * Math.cos(live.el) * d);
    camera.lookAt(p.x, ty, p.z);

    // Studio backdrop: sky, horizon and fog are one colour, and the fog starts just behind the hotel,
    // so the city dissolves into the page and the hotel stands alone
    horizon.copy(live.sky);
    skyU.top.value.copy(live.sky);
    skyU.horizon.value.copy(horizon);
    scene.fog.color.copy(horizon);
    const clear = p.y > 50 ? 1.25 : 0.85; // interiors float in clear air: only the city far below is fogged
    scene.fog.near = d * clear;
    scene.fog.far = d * clear + 42;
    ground.material.color.copy(horizon).multiplyScalar(0.8);
    hemi.color.copy(white).lerp(live.sky, 0.4);
    hemi.intensity = 0.2 + live.sunI * 0.14;
    scene.environmentIntensity = 0.12 + live.sunI * 0.12;
    sun.color.copy(live.sun);
    sun.intensity = live.sunI * 1.15;
    // The sun turns with the camera, so every place keeps the hero's key light from front-right
    const turn = live.az - 0.62, c = Math.cos(turn), s = Math.sin(turn);
    sun.target.position.copy(p);
    sun.position.set(p.x + 18 * c + 14 * s, p.y + 4 + 30 * live.sunEl, p.z - 18 * s + 14 * c);
    interiors.beacon.material.emissive.copy(room316.glow); // the leak in 316: red, then teal once fixed
    bloom.strength = live.bloom;
    setNight(dark);
    if (!still) moveTraffic(t);

    floors.forEach((g, i) => { g.position.y = live.explode * (i + 1) * EXPLODE_GAP; });
    core.position.set(0, TOP + 2.8 + live.explode * FLOORS * EXPLODE_GAP, 0);
    if (!still) { core.rotation.y = t * 0.35; ring.rotation.z = t * 0.5; orb.scale.setScalar(1 + 0.04 * Math.sin(t * 2)); }

    const ease = Math.min(1, k * 1.5);
    const showLines = live.lines > 0.01;
    rooms.forEach((r, i) => {
      const [hex, base] = LOOKS[r.look];
      const intensity = r.look === 'lit' ? base * (0.6 + dark * 1.1) : base;
      tmp.setHex(hex).multiplyScalar(intensity);
      if (Math.abs(r.glow.r - tmp.r) + Math.abs(r.glow.g - tmp.g) + Math.abs(r.glow.b - tmp.b) > 0.002) {
        r.write(r.glow.lerp(tmp, ease)); // only rooms still changing touch the GPU buffer
      }
      if (showLines) {
        v.copy(r.local);
        if (r.group) v.y += r.group.position.y;
        linePos.set([core.position.x, core.position.y, core.position.z, v.x, v.y, v.z], i * 6);
      }
    });
    lineGeo.attributes.position.needsUpdate = showLines;
    lineMat.opacity = live.lines * 0.7;
    lineMat.visible = showLines;

    const key = `${live.sunEl.toFixed(2)}|${live.explode.toFixed(2)}|${turn.toFixed(2)}|${p.x.toFixed(0)}|${p.y.toFixed(0)}|${p.z.toFixed(0)}`; // coarse steps: a few shadow redraws per transition, not one per frame
    if (key !== shadowKey || shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowKey = key; shadowDirty = false; }
    composer.render();
  };
}

// ---------- Scroll → step ----------
const stepEls = [...document.querySelectorAll('[data-step]')];
const railLinks = [...document.querySelectorAll('.day-rail a')];

function setStep(name) {
  if (!name || currentName === name) return;
  currentName = name;
  current = STEPS[name];
  timers.splice(0).forEach(clearTimeout);
  rooms.forEach((r) => { r.look = current.rooms(r.n); });
  current.enter?.();
  target.sky.setStyle(current.sky);
  target.sun.setStyle(current.sun[1]);
  railLinks.forEach((a) => (a.dataset.for === name ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
  if (name[0] === 't') document.body.dataset.inDay = ''; else delete document.body.dataset.inDay;
}

// Section bounds are measured once (and again whenever the page reflows) so scrolling never forces a layout read.
let ranges = [];
function measureSteps() {
  ranges = stepEls.map((el) => { const b = el.getBoundingClientRect(); return [b.top + scrollY, b.bottom + scrollY, el.dataset.step]; });
  pickStep();
}
function pickStep() {
  const mid = scrollY + innerHeight * 0.5;
  const hit = ranges.find(([top, bottom]) => top <= mid && bottom >= mid);
  if (hit) setStep(hit[2]);
}
new ResizeObserver(measureSteps).observe(document.body);

try {
  gl = initScene(document.getElementById('scene'));
} catch (err) {
  console.warn('WebGL unavailable, showing the page without the 3D hotel.', err);
  document.getElementById('scene').remove();
}
addEventListener('scroll', pickStep, { passive: true });
setStep('hero');
measureSteps();

// ---------- Loop ----------
const lerp = (a, b, k) => a + (b - a) * k;
let last = performance.now();
let lastBg = '';
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const k = still ? 1 : 1 - Math.exp(-dt * 6); // quick damped follow: each place settles in ~0.5 s
  const [az, el, dist, ty] = current.cam;
  live.az = lerp(live.az, az, k); live.el = lerp(live.el, el, k);
  live.dist = lerp(live.dist, dist, k); live.ty = lerp(live.ty, ty, k);
  live.pos.lerp(spots[current.at] ?? HOTEL, k);
  live.explode = lerp(live.explode, current.explode ?? 0, k);
  live.lines = lerp(live.lines, current.lines, k);
  live.bloom = lerp(live.bloom, current.bloom, k);
  live.sunEl = lerp(live.sunEl, current.sun[0], k);
  live.sunI = lerp(live.sunI, current.sun[2], k);
  live.sky.lerp(target.sky, k);
  live.sun.lerp(target.sun, k);
  const bg = '#' + live.sky.getHexString();
  if (bg !== lastBg) { // restyle the page only while the sky is changing
    document.body.style.setProperty('--bg', bg);
    lastBg = bg;
    // Text follows the backdrop as it fades, flipping where white and black ink have equal contrast (linear luminance ≈ 0.18)
    const { r, g, b } = live.sky;
    const theme = 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18 ? 'dark' : 'light';
    if (document.documentElement.dataset.theme !== theme) document.documentElement.dataset.theme = theme;
  }
  gl?.(now / 1000, k, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
