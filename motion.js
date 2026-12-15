// Scroll-driven camera over the photo-real stills. Each still has a depth map, so one full-screen shader can move the
// camera through it with true parallax: no 3D library, no geometry, and nothing is drawn while the page is at rest.
const VERT = `attribute vec2 p; varying vec2 v; void main() { v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D imgA, depA, imgB, depB;
uniform vec4 fit;        // cover-fit: scale xy, offset zw
uniform vec3 camA, camB; // sideways, up, forward
uniform float mixB;
const vec2 AXIS = vec2(0.615, 0.5); // optical centre of every render
const float FOCUS = 0.45;           // inverse depth that stays put when the camera slides: the hotel
const float MARGIN = 1.045;         // slight crop, so a move never shows the edge of the still
vec2 at(vec2 q, vec3 cam, float h) { return AXIS + (q - AXIS - cam.xy * (h - FOCUS)) / (MARGIN * (1.0 + cam.z * h)); }
vec3 shot(sampler2D img, sampler2D dep, vec2 q, vec3 cam) {
  const float STEPS = 20.0;
  float near = 1.0, h = 1.0;
  for (float i = 0.0; i <= STEPS; i++) { // walk from near to far until the ray meets the surface
    h = 1.0 - i / STEPS;
    if (texture2D(dep, at(q, cam, h)).r >= h) break;
    near = h;
  }
  for (int i = 0; i < 6; i++) { // then close in on it, so outlines stay crisp
    float m = (near + h) * 0.5;
    if (texture2D(dep, at(q, cam, m)).r >= m) h = m; else near = m;
  }
  return texture2D(img, at(q, cam, h)).rgb;
}
void main() {
  vec2 q = vec2(v.x, 1.0 - v.y) * fit.xy + fit.zw;
  vec3 c = shot(imgB, depB, q, camB);
  if (mixB < 1.0) c = mix(shot(imgA, depA, q, camA), c, mixB);
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 110.0; // fine grain hides banding in skies and walls
  gl_FragColor = vec4(c, 1.0);
}`;
const IMG_W = 1600, IMG_H = 900, FOCAL_X = 0.615;
const FADE_S = 0.75;                    // one place to the next
const FOLLOW = 9;                       // camera damping per second: higher sticks closer to the scroll
const PUSH = 0.22;                      // extra forward travel while leaving a place
const SLIDE = { x: 0.035, y: 0.012, z: 0.13 };
const ease = (t) => t * t * (3 - 2 * t);

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ urls: (name: string) => [string, string], progress: (name: string) => number, onArrive: (name: string) => void, onLost: () => void }} o
 *   progress gives how far a step has been scrolled through, from -1 to 1. onArrive fires as a step takes over the screen,
 *   onLost when the browser drops the canvas and the plain stills have to take over.
 */
export function createMotion(canvas, { urls, progress, onArrive, onLost }) {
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
  const u = Object.fromEntries(['imgA', 'depA', 'imgB', 'depB', 'fit', 'camA', 'camB', 'mixB'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  ['imgA', 'depA', 'imgB', 'depB'].forEach((n, i) => gl.uniform1i(u[n], i));

  function upload(bitmap) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    bitmap.close();
    return t;
  }
  // Drivers copy a texture to the card on its first draw, which would stall the scroll: do that draw early, into 1 pixel
  const spare = gl.createFramebuffer(), dot = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, dot);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, spare); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, dot, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  function warm(name) {
    bind(0, name); bind(2, name);
    gl.bindFramebuffer(gl.FRAMEBUFFER, spare); gl.viewport(0, 0, 1, 1);
    gl.uniform1f(u.mixB, 0.5); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    if (to) bind(2, to);
    if (from) bind(0, from);
  }
  const bitmapOf = async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return createImageBitmap(await r.blob()); // decoded off the main thread
  };
  const ready = new Map(), pending = new Map();
  function load(name) {
    if (!pending.has(name)) {
      pending.set(name, Promise.all(urls(name).map(bitmapOf))
        .then((maps) => { gl.activeTexture(gl.TEXTURE7); ready.set(name, maps.map(upload)); warm(name); wake(); })
        .catch((err) => { pending.delete(name); console.warn('Still not loaded.', err); }));
    }
    return pending.get(name);
  }

  let from = null, to = null, target = null, t = 1, down = true, arrived = true;
  const eased = new Map(); // each place's smoothed scroll progress
  let raf = 0, last = 0, dirty = true;
  const wake = () => { dirty = true; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, 1000 / h); // the stills are 900 px tall; more pixels would add cost, not detail
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const cover = Math.max(w / IMG_W, h / IMG_H), sx = w / (IMG_W * cover), sy = h / (IMG_H * cover);
    gl.uniform4f(u.fit, sx, sy, (1 - sx) * FOCAL_X, (1 - sy) * 0.5);
    wake();
  }
  function bind(unit, name) {
    ready.get(name).forEach((tex, i) => { gl.activeTexture(gl.TEXTURE0 + unit + i); gl.bindTexture(gl.TEXTURE_2D, tex); });
  }
  function camera(loc, name, push, k) {
    const goal = progress(name), was = eased.get(name) ?? goal, s = was + (goal - was) * k;
    eased.set(name, s);
    gl.uniform3f(loc, SLIDE.x * s, SLIDE.y * s, SLIDE.z * (s * 0.5 + 0.5) + push);
    return Math.abs(goal - s) > 0.0005;
  }
  function next() { // queue of one: finish the current fade, then go straight to wherever the reader is now
    if (t < 1 || target === to || !ready.has(target)) return;
    from = to; to = target; t = from ? 0 : 1; arrived = false;
    eased.delete(to);
    bind(2, to); if (from) bind(0, from);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; raf = 0; dirty = false;
    next();
    if (!to) return;
    t = Math.min(1, t + (dt / FADE_S) * (target === to ? 1 : 2.5));
    const m = ease(t), k = 1 - Math.exp(-dt * FOLLOW);
    if (!arrived && m >= 0.4) { arrived = true; onArrive(to); }
    let moving = camera(u.camB, to, down ? 0 : PUSH * (1 - m), k);
    if (t < 1) moving = camera(u.camA, from, down ? PUSH * m : 0, k) || true;
    gl.uniform1f(u.mixB, m);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add('is-on');
    if (moving || dirty || !arrived || (target !== to && ready.has(target))) raf ||= requestAnimationFrame(frame);
  }
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); canvas.remove(); onLost(); }); // phones may drop it in the background
  new ResizeObserver(resize).observe(canvas);
  return {
    load, wake,
    go(name, forward) { target = name; down = forward; load(name); wake(); },
  };
}
