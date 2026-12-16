// One unbroken camera flight through the rendered hotel, moved by the scroll. render/flight.py renders key frames along
// the flight with their depth and camera; the shader rebuilds every view in between from the two nearest frames, so the
// camera moves freely without any 3D scene on the page. Nothing is drawn while the page is at rest.
const VERT = `attribute vec2 p; varying vec2 v; void main() { v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D imgA, depA, imgB, depB;
uniform vec4 fit;          // cover-fit: scale xy, offset zw
uniform mat3 rotA, rotB;   // from the moving camera's axes to those of each frame
uniform vec3 movA, movB;   // the moving camera's place, seen from each frame
uniform vec2 lens;         // the moving camera's optical centre x and focal length
uniform vec4 lensA, lensB; // the same for each frame: centre x, focal length in heights, inverse depth of depth-map white, nearest inverse depth
uniform float mixB;
uniform mat3 eyes;         // the moving camera's axes in the world
uniform vec3 eye, upA, upB, lifts; // its place; the world's up axis seen from each frame; how far the floors are open: now, A, B
const float ASPECT = 16.0 / 9.0;
const float LOBBY = 1.9, FLOOR = 1.1, GAP = 0.85, FLOORS = 9.0;
float conf;
vec3 gaze;
vec3 hit(vec3 ray, vec3 mov, vec4 shot, vec4 up, float w) { // image position (xy) and inverse depth (z) of a point along the ray
  vec3 c = ray + mov * w;
  if (up.w != 0.0) { // the hotel's floors lift apart, so a floor sits at a different height in the frame than it does now
    vec3 at = eye * w + gaze;
    if (max(abs(at.x), abs(at.y)) < 4.9 * w) {
      float n = min(floor((at.z / max(w, 1e-5) - LOBBY) / (FLOOR + GAP * lifts.x)) + 1.0, FLOORS);
      c += up.xyz * (max(n, 0.0) * GAP * up.w * w);
    }
  }
  float z = max(-c.z, 1e-3);
  return vec3(shot.x + shot.y * c.x / z / ASPECT, 0.5 - shot.y * c.y / z, w / z);
}
vec3 view(sampler2D img, sampler2D dep, vec2 q, mat3 rot, vec3 mov, vec4 shot, vec4 up) {
  vec3 dir = vec3((q.x - lens.x) * ASPECT / lens.y, (0.5 - q.y) / lens.y, -1.0), ray = rot * dir, s;
  gaze = eyes * dir;
  const float STEPS = 28.0;
  float near = shot.w, w = shot.w, was = hit(ray, mov, shot, up, shot.w).z, found = 0.0, least = 1e9, best = 0.0;
  for (float i = 1.0; i <= STEPS; i++) { // walk away from the camera until the ray meets a surface
    w = shot.w * (1.0 - i / STEPS);
    s = hit(ray, mov, shot, up, w);
    float over = texture2D(dep, s.xy).r * shot.z - s.z;
    if (over >= 0.0 && over < (was - s.z) * 2.0 + 0.004 * shot.z) { found = 1.0; break; } // further in than that: it passes behind something
    if (over < 0.0 && -over < least) { least = -over; best = w; } // nothing met yet: remember the closest miss, it shows what lies beside a hidden spot
    near = w; was = s.z;
  }
  if (found > 0.0) for (int i = 0; i < 5; i++) { // then close in on it, so outlines stay crisp
    float m = (near + w) * 0.5;
    s = hit(ray, mov, shot, up, m);
    if (texture2D(dep, s.xy).r * shot.z >= s.z) w = m; else near = m;
  }
  else w = best;
  s = hit(ray, mov, shot, up, w);
  float gap = abs(texture2D(dep, s.xy).r * shot.z - s.z) / (s.z + 0.02 * shot.z); // at an edge the frame shows something else
  vec2 e = max(-s.xy, s.xy - 1.0);
  conf = mix(0.02, 1.0, found) / (1.0 + gap * gap * 2000.0) * (1.0 - smoothstep(-0.08, 0.002, max(e.x, e.y))) + 0.00005;
  if (found > 0.0 && gap < 0.2) return texture2D(img, s.xy).rgb;
  vec4 soft = vec4(0.0); // hidden in this frame: a soft fill from around it, the furthest surfaces counting most
  for (float i = 0.0; i < 16.0; i++) {
    float r = 0.035 * sqrt((i + 0.5) / 16.0), t = i * 2.4;
    vec2 at = s.xy + r * vec2(cos(t), sin(t) * ASPECT);
    float d = texture2D(dep, at).r + 0.03;
    soft += vec4(texture2D(img, at).rgb, 1.0) / (d * d * d * d);
  }
  return soft.rgb / soft.a;
}
void main() {
  vec2 q = vec2(v.x, 1.0 - v.y) * fit.xy + fit.zw;
  vec3 c = view(imgA, depA, q, rotA, movA, lensA, vec4(upA, lifts.y - lifts.x));
  if (mixB > 0.0) {
    float a = conf * (1.0 - mixB);
    vec3 d = view(imgB, depB, q, rotB, movB, lensB, vec4(upB, lifts.z - lifts.x));
    float b = conf * mixB;
    c = (c * a + d * b) / (a + b);
  }
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 110.0; // fine grain hides banding
  gl_FragColor = vec4(c, 1.0);
}`;
const ASPECT = 16 / 9, FOCAL_X = 0.615;
const SMOOTH_S = 0.26, MAX_SPEED = 26;  // camera follow: settling time, and top speed in frames per second
const REST_S = 0.15;                     // a scroll position held this long counts as resting
const JUMP = 45;                        // further than this (a menu link) dissolves instead of racing through the flight
const AHEAD = 11, BEHIND = 6, KEEP = 12;// frames held on the graphics card around the camera
const THROUGH = 0.14;                   // how much of the way to the glass the camera covers while a window dissolves

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => t * t * (3 - 2 * t);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const spline = (a, b, c, d, t) => b.map((_, i) => b[i] + 0.5 * t * (c[i] - a[i] + t * (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i] + t * (3 * (b[i] - c[i]) + d[i] - a[i]))));
/** Camera axes [right, up, back] looking along `forward`; the camera never rolls. */
const axes = (forward) => { const back = unit(forward).map((x) => -x), right = unit(cross([0, 0, 1], back)); return [right, cross(back, right), back]; };

/**
 * @typedef {{ name: string, room?: boolean, pos?: number[], fwd?: number[], glass?: number, lift: number, f: number, cx: number, inv: number }} Frame
 * @param {HTMLCanvasElement} canvas
 * @param {{ reel: Frame[], urls: (f: Frame) => [string, string], goal: () => number, onMove: (at: number) => void, onLost: () => void }} o
 *   goal gives the place on the reel (in frames) that belongs to the current scroll position; onMove reports where the
 *   camera is; onLost fires when the browser drops the canvas and the plain stills have to take over.
 */
export function createMotion(canvas, { reel, urls, goal, onMove, onLost }) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Motion shader failed, keeping the stills.', gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['imgA', 'depA', 'imgB', 'depB', 'fit', 'rotA', 'rotB', 'movA', 'movB', 'lens', 'lensA', 'lensB', 'mixB', 'eyes', 'eye', 'upA', 'upB', 'lifts'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  ['imgA', 'depA', 'imgB', 'depB'].forEach((n, i) => gl.uniform1i(u[n], i));

  // ---------- Frames: fetched near the camera first, decoded off the main thread, one upload per drawn frame ----------
  const blobs = new Map(), maps = new Map(), textures = new Map(); // by name: the same view can appear twice on the reel
  const failed = new Set();
  let busy = 0, at = goal(), speed = 0, raf = 0, last = 0, dirty = true, jumping = false, aimed = at, still = 0;
  const near = (i) => { const d = i - at; return d >= 0 ? d : -d * 1.6; };
  const wanted = () => [...new Set(reel.map((f, i) => [near(i), f, i - at]).filter(([, , d]) => d > -BEHIND && d < AHEAD).sort((a, b) => a[0] - b[0]).map(([, f]) => f))];
  async function fetchFrame(f) {
    busy++;
    try {
      if (!blobs.has(f.name)) {
        const parts = await Promise.all(urls(f).map(async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); }));
        blobs.set(f.name, parts);
      }
      if (wanted().includes(f)) maps.set(f.name, await Promise.all(blobs.get(f.name).map((b, i) => createImageBitmap(b, i || innerWidth > 900 ? {} : { resizeWidth: 1280, resizeHeight: 720, resizeQuality: 'high' }))));
    } catch (err) { failed.add(f.name); console.warn('Frame not loaded.', err); }
    busy--; feed();
  }
  const inFlight = new Set();
  function feed() {
    const next = wanted().concat(reel.filter((f) => !blobs.has(f.name))); // once the camera's surroundings are in, the rest follows
    for (const f of next) {
      if (busy >= 3) break;
      if (failed.has(f.name) || inFlight.has(f.name) || maps.has(f.name) || textures.has(f.name)) continue;
      inFlight.add(f.name);
      fetchFrame(f).finally(() => { inFlight.delete(f.name); feed(); });
    }
    if (maps.size) wake();
  }
  function upload(bitmap, format, filter) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, bitmap);
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    bitmap.close();
    return t;
  }
  function stock() { // at most one new frame on the card per drawn frame, closest first
    const f = wanted().find((x) => maps.has(x.name)) ?? null;
    if (f) { const [img, dep] = maps.get(f.name); maps.delete(f.name); textures.set(f.name, [upload(img, gl.RGBA, gl.LINEAR), upload(dep, gl.LUMINANCE, gl.NEAREST)]); }
    for (const [name, pair] of textures) {
      if (reel.some((x, i) => x.name === name && Math.abs(i - at) < KEEP)) continue;
      pair.forEach((t) => gl.deleteTexture(t)); textures.delete(name);
    }
    for (const [name, pair] of maps) if (!wanted().some((x) => x.name === name)) { pair.forEach((b) => b.close()); maps.delete(name); }
    feed();
  }

  // ---------- Camera ----------
  const key = (i, from) => { const f = reel[clamp(i, 0, reel.length - 1)]; return f.room ? from : f; };
  function cameraAt(x) { // a smooth curve through the rendered camera positions
    const i = clamp(Math.floor(x), 0, reel.length - 2), b = key(i, reel[i + 1]), c = key(i + 1, b), a = key(i - 1, b), d = key(i + 2, c), t = x - i;
    if (reel[i].room || reel[i + 1].room) { // at a window: carry on towards the glass
      const s = ease(reel[i].room ? 1 - t : t) * THROUGH * b.glass;
      return { pos: b.pos.map((p, j) => p + b.fwd[j] * s), ax: axes(b.fwd) };
    }
    return { pos: spline(a.pos, b.pos, c.pos, d.pos, t), ax: axes(spline(a.fwd, b.fwd, c.fwd, d.fwd, t)) };
  }
  function place(side, f, cam, x, nearest) {
    const unitOf = side === 'A' ? 0 : 2;
    textures.get(f.name).forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + unitOf + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    let rot = [1, 0, 0, 0, 1, 0, 0, 0, 1], mov, far = nearest;
    if (f.room) { // the same picture hangs behind the window, so it grows exactly as the window does while that dissolves
      const k = 1 - THROUGH * ease(1 - Math.min(1, Math.abs(x - reel.indexOf(f))));
      rot = [k, 0, 0, 0, k, 0, 0, 0, 1]; mov = [0, 0, 0]; far = f.inv;
    } else {
      const ax = axes(f.fwd), away = cam.pos.map((p, i) => p - f.pos[i]);
      rot = cam.ax.flatMap((a) => ax.map((b) => dot(b, a))); // columns: the moving camera's axes, in this frame's
      mov = ax.map((b) => dot(b, away));
    }
    gl.uniform3f(u['up' + side], rot[0] * cam.ax[0][2] + rot[3] * cam.ax[1][2] + rot[6] * cam.ax[2][2], rot[1] * cam.ax[0][2] + rot[4] * cam.ax[1][2] + rot[7] * cam.ax[2][2], rot[2] * cam.ax[0][2] + rot[5] * cam.ax[1][2] + rot[8] * cam.ax[2][2]);
    gl.uniformMatrix3fv(u['rot' + side], false, rot);
    gl.uniform3fv(u['mov' + side], mov);
    gl.uniform4f(u['lens' + side], f.room ? FOCAL_X : f.cx, f.f, f.inv, far);
  }
  function draw() {
    let i = clamp(Math.floor(at), 0, reel.length - 2), j = i + 1;
    while (i > 0 && !textures.has(reel[i].name) && !reel[i].room) i--; // a frame still loading: use the nearest ones that are in
    while (j < reel.length - 1 && !textures.has(reel[j].name) && !reel[j].room) j++;
    const A = textures.has(reel[i].name) && reel[i], B = textures.has(reel[j].name) && reel[j];
    if (!A && !B) return false;
    const cam = cameraAt(at), w = clamp((at - i) / (j - i), 0, 1), nearest = Math.max(A && !A.room ? A.inv : 0, B && !B.room ? B.inv : 0) * 1.12;
    const m = (A && A.room) || (B && B.room) ? ease(clamp((w - 0.15) / 0.7, 0, 1)) : w;
    const a = A || B, b = B || A, lift = a.lift + (b.lift - a.lift) * w;
    gl.uniform2f(u.lens, FOCAL_X, a.f + (b.f - a.f) * w);
    gl.uniform3f(u.lifts, lift, a.lift, b.lift); gl.uniform3fv(u.eye, cam.pos); gl.uniformMatrix3fv(u.eyes, false, cam.ax.flat());
    if (A && B) { place('A', A, cam, at, nearest); place('B', B, cam, at, nearest); gl.uniform1f(u.mixB, m); }
    else { place('A', A || B, cam, at, nearest); gl.uniform1f(u.mixB, 0); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
  const loaded = (i) => textures.has(reel[clamp(i, 0, reel.length - 1)].name);
  function follow(dt) { // critically damped: starts and stops gently however the reader scrolls
    const aim = goal(); still = Math.abs(aim - aimed) < 1e-4 ? still + dt : 0; aimed = aim;
    const to = still > REST_S ? Math.round(aim) : aim; // once the reader stops, glide onto the nearest rendered frame: the sharpest view there is
    const gap = clamp(at - to, -MAX_SPEED * SMOOTH_S, MAX_SPEED * SMOOTH_S), om = 2 / SMOOTH_S, x = om * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), tmp = (speed + om * gap) * dt;
    speed = (speed - om * tmp) * decay;
    let next = at - gap + (gap + tmp) * decay;
    if ((to - at > 0) === (next > to)) { next = to; speed = 0; }
    const step = Math.sign(next - at), ahead = step > 0 ? Math.floor(next) + 1 : Math.ceil(next) - 1;
    if (step && !loaded(ahead) && !failed.has(reel[clamp(ahead, 0, reel.length - 1)].name) && !loaded(ahead + step)) { next = at + (next - at) * 0.25; speed *= 0.8; } // wait for the film, gently
    at = next;
    return still <= REST_S || Math.abs(to - at) > 0.0005 || Math.abs(speed) > 0.001;
  }
  function jump() { // menu links: dissolve to the still of the new place, then pick the flight up from there
    jumping = true; canvas.classList.remove('is-on');
    setTimeout(() => { at = goal(); speed = 0; jumping = false; onMove(at); feed(); wake(); }, 420);
  }
  const wake = () => { dirty = true; if (!raf && !jumping) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; raf = 0; dirty = false;
    if (Math.abs(goal() - at) > JUMP) return jump();
    const moving = follow(dt);
    stock();
    onMove(at);
    const near = loaded(Math.round(at)) && draw();
    if (near) canvas.classList.add('is-on');
    if (moving || dirty || maps.size) raf ||= requestAnimationFrame(frame);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 1080 / h); // the frames are no finer than this
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const cover = Math.max(w / ASPECT, h), sx = w / (ASPECT * cover), sy = h / cover;
    gl.uniform4f(u.fit, sx, sy, (1 - sx) * FOCAL_X, (1 - sy) * 0.5);
    wake();
  }
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); canvas.remove(); onLost(); }); // phones may drop it in the background
  new ResizeObserver(resize).observe(canvas);
  return { wake, start: feed, get at() { return at; } };
}
