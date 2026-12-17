// The camera flight: pictures cut from the rendered film (render/frames.py), scrubbed by the scroll.
// Pictures are fetched around the camera first, then the stretch ahead, sparse before dense, so a slow connection shows a
// coarser flight rather than a stuck one. They are decoded off the main thread and cropped to the window, so a phone holds only the part it shows.
const WIDTH = 1920, HEIGHT = 1080, FOCAL_X = 0.615; // same focus as the stills (object-position in styles.css)
const SMOOTH_S = 0.26, MAX_SPEED = 180;  // camera follow: settling time, and top speed in pictures per second
const REST_S = 0.15;                     // a scroll position held this long counts as resting
const JUMP = 330;                        // further than this (a menu link) dissolves instead of racing through the flight
const AHEAD = 16, BEHIND = 6;            // decoded pictures held around the camera
const FETCH_AHEAD = 45, COARSE = 16;     // downloaded around the camera (counted in steps), and the sparse set for the whole film
const FETCHES = 12, DECODES = 6;         // at once
const FETCH_S = 0.2;                     // about how long a picture takes to download
const DECODE_S = 0.05;                   // about how long a picture takes to decode

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ count: number, url: (i: number) => string, goal: () => number, onMove: (at: number) => void, onLost: () => void }} o
 *   goal gives the place in the film (in pictures) that belongs to the current scroll position; onMove reports where the
 *   camera is; onLost fires when the browser cannot show the pictures and the plain stills have to take over.
 */
export function createMotion(canvas, { count, url, goal, onMove, onLost }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const base = innerWidth > 900 ? 1 : 2;  // phones take every second picture: half the download
  const blobs = new Map(), held = new Map(), fetching = new Set(), decoding = new Set(), failed = new Set();
  let crop = null, version = 0, started = false;
  let shown = -1, at = goal(), speed = 0, way = 1, raf = 0, last = 0, dirty = true, jumping = false, aimed = at, still = 0;

  // ---------- Pictures ----------
  const stride = () => base * (Math.abs(speed) > 90 * base ? 4 : Math.abs(speed) > 45 * base ? 2 : 1); // a fast camera skips pictures nobody could see
  /** Pictures around the camera, closest first, reaching further the way it is heading. */
  function around(ahead, behind, step) {
    const from = Math.round(at / step) * step, list = [from];
    for (let k = 1; k <= Math.max(ahead, behind); k++) {
      if (k <= ahead) list.push(from + way * k * step);
      if (k <= behind) list.push(from - way * k * step);
    }
    return list.filter((i) => i >= 0 && i < count);
  }
  const sparse = Array.from({ length: Math.ceil(count / COARSE) }, (_, k) => k * COARSE);

  function feed() {
    if (!started || !crop) return;
    const near = around(AHEAD, BEHIND, stride()), lead = Math.abs(speed) > 15 ? Math.abs(speed) * DECODE_S : -Infinity;
    for (const i of near) {
      if ((i - at) * way < lead) continue; // the camera would be past it before it is ready
      if (decoding.size >= DECODES) break;
      if (blobs.has(i) && !held.has(i) && !decoding.has(i) && !failed.has(i)) decode(i);
    }
    const reach = lead > 0 ? lead / DECODE_S * FETCH_S : lead;
    const [rough, finer, full] = [4, 2, 1].map((dense) => around(FETCH_AHEAD, FETCH_AHEAD / 3, dense * base));
    for (const i of [...rough.slice(0, AHEAD), ...near, ...sparse, ...rough, ...finer, ...full]) {
      if (fetching.size >= FETCHES) break;
      if ((i - at) * way < reach && !sparse.includes(i)) continue; // the camera would be past it before it is in
      if (!blobs.has(i) && !fetching.has(i) && !failed.has(i)) load(i);
    }
  }
  async function load(i) {
    fetching.add(i);
    try {
      const r = await fetch(url(i));
      if (!r.ok) throw new Error(`${r.status} ${url(i)}`);
      blobs.set(i, await r.blob());
    } catch (err) { drop(i, err); }
    fetching.delete(i); feed();
  }
  async function decode(i) {
    decoding.add(i);
    const made = version;
    try {
      const picture = await createImageBitmap(blobs.get(i), ...crop);
      if (made === version) { held.set(i, picture); wake(); } else picture.close();
    } catch (err) { drop(i, err); }
    decoding.delete(i); feed();
  }
  function drop(i, err) {
    failed.add(i); console.warn('Picture not loaded.', err);
    setTimeout(() => failed.delete(i), 5000); // a dropped connection gets another try
    if (!blobs.size && failed.size === 8) { cancelAnimationFrame(raf); started = false; canvas.remove(); onLost(); }
  }
  function tidy() { // let go of pictures the camera has left behind
    const far = AHEAD * stride() + 4;
    for (const [i, picture] of held) if (Math.abs(i - at) > far) { picture.close(); held.delete(i); }
  }

  // ---------- Camera ----------
  const nearest = (x) => { let best = -1; for (const i of held.keys()) if (best < 0 || Math.abs(i - x) < Math.abs(best - x)) best = i; return best; };
  function draw() {
    const i = Math.floor(at / base) * base, w = (at - i) / base, between = w > 0.02 && w < 0.98 && held.has(i) && held.has(i + base);
    let main = between ? i : nearest(at);
    if (!between && (main - shown) * way < 0 && held.has(shown) && Math.abs(shown - at) < COARSE) main = shown; // never a step back while flying on
    if (main < 0) return;
    shown = main;
    ctx.globalAlpha = 1; ctx.drawImage(held.get(main), 0, 0, canvas.width, canvas.height);
    if (between) { ctx.globalAlpha = w; ctx.drawImage(held.get(i + base), 0, 0, canvas.width, canvas.height); } // a slow camera passes softly from one to the next
    canvas.classList.add('is-on');
  }
  function follow(dt) { // critically damped: starts and stops gently however the reader scrolls
    const aim = goal(); still = Math.abs(aim - aimed) < 1e-3 ? still + dt : 0; aimed = aim;
    const to = still > REST_S ? clamp(Math.round(aim / base) * base, 0, count - 1) : aim; // at rest, glide onto a whole picture: the sharpest view there is
    const gap = clamp(at - to, -MAX_SPEED * SMOOTH_S, MAX_SPEED * SMOOTH_S), om = 2 / SMOOTH_S, x = om * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), tmp = (speed + om * gap) * dt;
    speed = (speed - om * tmp) * decay;
    let next = at - gap + (gap + tmp) * decay;
    if ((to - at > 0) === (next > to)) { next = to; speed = 0; }
    if (next !== at) way = Math.sign(next - at);
    if (held.size && Math.abs(nearest(next) - next) > COARSE) { next = at + (next - at) * 0.25; speed *= 0.8; } // wait for the film, gently
    at = next;
    return still <= REST_S || Math.abs(to - at) > 0.005 || Math.abs(speed) > 0.01;
  }
  function jump() { // menu links: dissolve to the still of the new place, then pick the flight up from there
    jumping = true; canvas.classList.remove('is-on');
    setTimeout(() => { at = goal(); speed = 0; jumping = false; tidy(); onMove(at); feed(); wake(); }, 420);
  }
  const wake = () => { dirty = true; if (!raf && !jumping) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; raf = 0; dirty = false;
    if (Math.abs(goal() - at) > JUMP) return jump();
    const moving = follow(dt);
    tidy(); feed(); draw(); onMove(at);
    if (moving || dirty) raf ||= requestAnimationFrame(frame);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, HEIGHT / h), scale = Math.max(w / WIDTH, h / HEIGHT); // the pictures are no finer than this
    const cw = Math.round(w / scale), ch = Math.round(h / scale);
    crop = [Math.round((WIDTH - cw) * FOCAL_X), Math.round((HEIGHT - ch) / 2), cw, ch];
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    version++; held.forEach((picture) => picture.close()); held.clear();
    feed(); wake();
  }
  new ResizeObserver(resize).observe(canvas);
  return { wake, start() { started = true; feed(); }, get at() { return at; } };
}
