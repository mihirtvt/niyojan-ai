// Works out the light map: how much sky and how much lamp light reaches every patch of the city, with all its bounces.
// Run after any change to the shapes in city/:  python -m http.server 5178  and then  node tools/bake.mjs [rays]
// (needs `npm i --no-save playwright-core` and Chrome: the browser builds the city exactly as the page does).
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import os from 'node:os';

const SIZE = 2048, SKY_SCALE = 1.25, LAMP_SCALE = 2.5; // as in city/kit.js and city/look.js
const GATHERS = [24, 48, 1];                              // rays per texel: two rough rounds, then the share of the full count
const LAMP_RAYS = 48;
const GLOWING = { daylight: 1.5, signal: 0.95, sheer: 0.42 }; // surfaces that light the room; lamps are counted on their own
const share = (Type, n) => new Type(new SharedArrayBuffer(n * Type.BYTES_PER_ELEMENT));

// ---------- The city, from the browser ----------
async function fetchCity() {
  const { chromium } = createRequire((process.env.TOOLS ?? process.cwd()) + '/')('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true }), page = await browser.newPage();
  const map = readFileSync('index.html', 'utf8').match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
  await page.route('**/bake.html', (r) => r.fulfill({ contentType: 'text/html', body: map }));
  await page.goto('http://localhost:5178/bake.html');
  const text = await page.evaluate(async () => {
    const { buildCity } = await import('/city/city.js'), { LOOK } = await import('/city/look.js'), THREE = await import('three');
    const city = buildCity(), b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    const pack = (g, name) => ({ name, col: new THREE.Color(LOOK[name.split('@')[0]]?.c ?? '#222222').toArray(), pos: b64(g.attributes.position.array), luv: g.attributes.luv ? b64(g.attributes.luv.array) : null, nor: b64(Float32Array.from(g.attributes.normal.array, (x) => (g.attributes.normal.normalized ? x / 127 : x))), idx: b64(Uint32Array.from(g.index.array)) });
    const trees = city.trees.map(([x, z], i) => { const h = Math.sin(i * 3.3 * 127.1 + 11.7) * 43758.5453, r = 2.7 + (h - Math.floor(h)) * 0.8, g = new THREE.IcosahedronGeometry(1, 1).scale(r * 0.42, r * 0.22, r * 0.42).translate(x, 0.12 + r * 0.72, z); g.setIndex([...Array(g.attributes.position.count).keys()]); return pack(g, 'leaves'); });
    return JSON.stringify({ parts: [...[...city.parts].map(([n, g]) => pack(g, n)), pack(city.windows, 'windows'), ...trees], lamps: city.lamps, charts: city.charts, used: city.used });
  });
  return { browser, page, city: JSON.parse(text) };
}

function gather(city) { // one list of triangles for the whole city
  const un = (s, Type) => { const b = Buffer.from(s, 'base64'); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const parts = city.parts.map((p) => ({ ...p, pos: un(p.pos, Float32Array), nor: un(p.nor, Float32Array), luv: p.luv && un(p.luv, Float32Array), idx: un(p.idx, Uint32Array) }));
  const n = parts.reduce((a, p) => a + p.idx.length / 3, 0), tri = share(Float32Array, n * 9), luv = share(Float32Array, n * 6), nor = share(Float32Array, n * 9), mat = share(Uint8Array, n), col = [], glow = [], porous = [];
  let t = 0;
  parts.forEach((p) => {
    const id = col.length; col.push(p.col); glow.push(GLOWING[p.name.split('@')[0]] ?? 0); porous.push(p.name === 'leaves' ? 0.4 : 0);
    if (id > 255) throw new Error('Too many materials');
    for (let i = 0; i < p.idx.length; i += 3, t++) { mat[t] = id; for (let k = 0; k < 3; k++) { const v = p.idx[i + k]; for (let a = 0; a < 3; a++) { tri[t * 9 + k * 3 + a] = p.pos[v * 3 + a]; nor[t * 9 + k * 3 + a] = p.nor[v * 3 + a]; } luv[t * 6 + k * 2] = p.luv ? p.luv[v * 2] : -1; luv[t * 6 + k * 2 + 1] = p.luv ? p.luv[v * 2 + 1] : -1; } }
  });
  return { n, tri, luv, nor, mat, col, glow, porous };
}

/** Bounding boxes in a tree, so a ray only looks at the few triangles near its path. */
function buildTree({ n, tri }) {
  const box = new Float32Array(n * 6), mid = new Float32Array(n * 3), order = share(Uint32Array, n), nodes = share(Float32Array, n * 2 * 8), link = new Int32Array(nodes.buffer); let used = 1;
  for (let t = 0; t < n; t++) { order[t] = t; for (let a = 0; a < 3; a++) { const x = tri[t * 9 + a], y = tri[t * 9 + 3 + a], z = tri[t * 9 + 6 + a]; box[t * 6 + a] = Math.min(x, y, z); box[t * 6 + 3 + a] = Math.max(x, y, z); mid[t * 3 + a] = (box[t * 6 + a] + box[t * 6 + 3 + a]) / 2; } }
  const BINS = 16, area = (b) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; }, grow = (b, t) => { for (let a = 0; a < 3; a++) { if (box[t * 6 + a] < b[a]) b[a] = box[t * 6 + a]; if (box[t * 6 + 3 + a] > b[a + 3]) b[a + 3] = box[t * 6 + 3 + a]; } }, none = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], join = (a, b) => { for (let i = 0; i < 3; i++) { a[i] = Math.min(a[i], b[i]); a[i + 3] = Math.max(a[i + 3], b[i + 3]); } };
  const todo = [[0, 0, n]];
  while (todo.length) {
    const [id, from, to] = todo.pop(), b = none(), c = none(), at = id * 8;
    for (let i = from; i < to; i++) { const t = order[i]; grow(b, t); for (let a = 0; a < 3; a++) { c[a] = Math.min(c[a], mid[t * 3 + a]); c[a + 3] = Math.max(c[a + 3], mid[t * 3 + a]); } }
    for (let a = 0; a < 3; a++) { nodes[at + a] = b[a]; nodes[at + 4 + a] = b[a + 3]; }
    let best = (to - from) * area(b) , axis = -1, cut = 0;
    if (to - from > 2) for (let a = 0; a < 3; a++) {
      const w = c[a + 3] - c[a]; if (w < 1e-6) continue;
      const bins = Array.from({ length: BINS }, () => ({ k: 0, b: none() })); for (let i = from; i < to; i++) { const t = order[i], q = bins[Math.min(BINS - 1, ((mid[t * 3 + a] - c[a]) / w * BINS) | 0)]; q.k++; grow(q.b, t); }
      const left = [], l = none(); let k = 0; for (let i = 0; i < BINS - 1; i++) { k += bins[i].k; join(l, bins[i].b); left.push(k * area(l)); }
      const r = none(); k = 0; for (let i = BINS - 1; i > 0; i--) { k += bins[i].k; join(r, bins[i].b); const cost = left[i - 1] + k * area(r) + area(b); if (cost < best) { best = cost; axis = a; cut = c[a] + w * i / BINS; } }
    }
    if (axis < 0) { if (to - from > 60000) throw new Error('Cannot split'); link[at + 3] = -from - 1; link[at + 7] = to - from; continue; }
    let i = from, j = to - 1; while (i <= j) { if (mid[order[i] * 3 + axis] < cut) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t; } }
    if (i === from || i === to) i = (from + to) >> 1;
    const kid = used; used += 2; link[at + 3] = kid; link[at + 7] = 0; todo.push([kid, from, i], [kid + 1, i, to]);
  }
  return { order, nodes };
}

/** Which texel lies where: position and normal for every covered texel of the light map. */
function layOut({ n, tri, luv, nor }) {
  const at = share(Float32Array, SIZE * SIZE * 3), up = share(Float32Array, SIZE * SIZE * 3), on = share(Uint8Array, SIZE * SIZE);
  for (const slack of [0.02, 0.35]) for (let t = 0; t < n; t++) { // the second time round: texels just past the rounded edge of a thin face
    const u = luv.subarray(t * 6, t * 6 + 6); if (u[0] < 0) continue;
    const x0 = u[0] * SIZE - 0.5, y0 = u[1] * SIZE - 0.5, x1 = u[2] * SIZE - 0.5 - x0, y1 = u[3] * SIZE - 0.5 - y0, x2 = u[4] * SIZE - 0.5 - x0, y2 = u[5] * SIZE - 0.5 - y0, det = x1 * y2 - x2 * y1; if (Math.abs(det) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(0, y1, y2) + y0 - slack)); y <= Math.min(0, y1, y2) + y0 + Math.max(0, y1, y2) - Math.min(0, y1, y2) + slack; y++) for (let x = Math.max(0, Math.ceil(Math.min(0, x1, x2) + x0 - slack)); x <= Math.max(0, x1, x2) + x0 + slack; x++) {
      let b = ((x - x0) * y2 - (y - y0) * x2) / det, c = ((y - y0) * x1 - (x - x0) * y1) / det, a = 1 - b - c;
      if (slack > 0.1) { if (on[y * SIZE + x]) continue; [a, b, c] = [a, b, c].map((q) => Math.max(0, q)); const all = a + b + c; a /= all; b /= all; c /= all; } else if (a < -0.03 || b < -0.03 || c < -0.03) continue;
      a = a * 0.97 + 0.01; b = b * 0.97 + 0.01; c = c * 0.97 + 0.01; const i = y * SIZE + x, sum = a + b + c; on[i] = 1; // a touch inside the edge
      for (let k = 0; k < 3; k++) { at[i * 3 + k] = (a * tri[t * 9 + k] + b * tri[t * 9 + 3 + k] + c * tri[t * 9 + 6 + k]) / sum; up[i * 3 + k] = a * nor[t * 9 + k] + b * nor[t * 9 + 3 + k] + c * nor[t * 9 + 6 + k]; }
      const l = Math.hypot(up[i * 3], up[i * 3 + 1], up[i * 3 + 2]) || 1; up[i * 3] /= l; up[i * 3 + 1] /= l; up[i * 3 + 2] /= l;
    }
  }
  return { at, up, on };
}

// ---------- Rays (in the workers) ----------
function tracer({ tri, mat, order, nodes, porous }) {
  const link = new Int32Array(nodes.buffer), stack = new Int32Array(128), hit = { t: 0, tri: -1, u: 0, v: 0, back: false };
  let seed = 1; const random = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  function trace(ox, oy, oz, dx, dy, dz, far, any) {
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let top = 0, id = 0, best = far; hit.tri = -1;
    const enter = (n) => { const a = n * 8, x0 = (nodes[a] - ox) * ix, x1 = (nodes[a + 4] - ox) * ix, y0 = (nodes[a + 1] - oy) * iy, y1 = (nodes[a + 5] - oy) * iy, z0 = (nodes[a + 2] - oz) * iz, z1 = (nodes[a + 6] - oz) * iz; const lo = Math.max(x0 < x1 ? x0 : x1, y0 < y1 ? y0 : y1, z0 < z1 ? z0 : z1, 0), hi = Math.min(x0 < x1 ? x1 : x0, y0 < y1 ? y1 : y0, z0 < z1 ? z1 : z0, best); return lo <= hi ? lo : Infinity; };
    for (;;) {
      const a = id * 8, kid = link[a + 3];
      if (kid < 0) {
        for (let i = -kid - 1, e = i + link[a + 7]; i < e; i++) {
          const t = order[i], q = t * 9, e1x = tri[q + 3] - tri[q], e1y = tri[q + 4] - tri[q + 1], e1z = tri[q + 5] - tri[q + 2], e2x = tri[q + 6] - tri[q], e2y = tri[q + 7] - tri[q + 1], e2z = tri[q + 8] - tri[q + 2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
          const f = 1 / det, sx = ox - tri[q], sy = oy - tri[q + 1], sz = oz - tri[q + 2], u = (sx * px + sy * py + sz * pz) * f; if (u < 0 || u > 1) continue;
          const rx = sy * e1z - sz * e1y, ry = sz * e1x - sx * e1z, rz = sx * e1y - sy * e1x, v = (dx * rx + dy * ry + dz * rz) * f; if (v < 0 || u + v > 1) continue;
          const d = (e2x * rx + e2y * ry + e2z * rz) * f; if (d < 1e-4 || d >= best) continue;
          if (porous[mat[t]] && random() < porous[mat[t]]) continue;
          best = d; hit.t = d; hit.tri = t; hit.u = u; hit.v = v; hit.back = det < 0; if (any) return true;
        }
      } else {
        const l = enter(kid), r = enter(kid + 1);
        if (l < r) { if (r < Infinity) stack[top++] = kid + 1; id = kid; continue; }
        if (r < Infinity) { if (l < Infinity) stack[top++] = kid; id = kid + 1; continue; }
      }
      if (!top) return hit.tri >= 0; id = stack[--top];
    }
  }
  return { trace, hit, random, reseed: (s) => { seed = Math.imul(s + 1, 0x9E3779B1) | 0; } };
}

function work(d) {
  const { trace, hit, random, reseed } = tracer(d), { at, up, on, luv, mat, col, glow, lamps, sky, lamp, sky2, lamp2, direct } = d;
  function texel(i, rays, round) {
    const nx = up[i * 3], ny = up[i * 3 + 1], nz = up[i * 3 + 2], ox = at[i * 3] + nx * 1.5e-3, oy = at[i * 3 + 1] + ny * 1.5e-3, oz = at[i * 3 + 2] + nz * 1.5e-3, s = nz < -0.9999 ? -1 : 1 / (1 + nz), b = nz < -0.9999 ? 0 : -nx * ny * s;
    const tx = nz < -0.9999 ? 0 : 1 - nx * nx * s, ty = nz < -0.9999 ? -1 : b, tz = nz < -0.9999 ? 0 : -nx, bx = nz < -0.9999 ? -1 : b, by = nz < -0.9999 ? 0 : 1 - ny * ny * s, bz = nz < -0.9999 ? 0 : -ny;
    const broad = round < 0 ? [] : d.panels.filter((l) => Math.abs(l.at[0] - ox) < 12 && Math.abs(l.at[2] - oz) < 12 && l.at[1] > oy), A = [0, 0, 0], B = [0, 0, 0], turn = random(); let inside = 0;
    for (let k = 0; k < rays; k++) {
      const r2 = (k + random()) / rays, r = Math.sqrt(r2), a = (k * 0.618034 + turn) * 6.283185, x = Math.cos(a) * r, y = Math.sin(a) * r, z = Math.sqrt(1 - r2), dx = tx * x + bx * y + nx * z, dy = ty * x + by * y + ny * z, dz = tz * x + bz * y + nz * z;
      const seen = trace(ox, oy, oz, dx, dy, dz, 400, false);
      if (dy > 0) for (const l of broad) { const far = (l.at[1] - oy) / dy; if (far < (seen ? hit.t : 400) && Math.abs(ox + dx * far - l.at[0]) < l.size[0] / 2 && Math.abs(oz + dz * far - l.at[2]) < l.size[1] / 2) for (let q = 0; q < 3; q++) B[q] += l.col[q] * l.power / (l.size[0] * l.size[1]); }
      if (!seen) { const l = dy > 0 ? 0.9 + 0.25 * dy : 0.25; A[0] += l; A[1] += l; A[2] += l; continue; }
      const t = hit.tri, m = mat[t], c = col[m]; if (hit.back && !d.porous[m]) { inside++; continue; }
      for (let q = 0; q < 3; q++) B[q] += c[q] * glow[m];
      if (luv[t * 6] < 0) { for (let q = 0; q < 3; q++) A[q] += c[q] * 0.3; continue; }
      const w = 1 - hit.u - hit.v, px = Math.round((w * luv[t * 6] + hit.u * luv[t * 6 + 2] + hit.v * luv[t * 6 + 4]) * SIZE - 0.5), py = Math.round((w * luv[t * 6 + 1] + hit.u * luv[t * 6 + 3] + hit.v * luv[t * 6 + 5]) * SIZE - 0.5), p = (py * SIZE + px) * 3;
      for (let q = 0; q < 3; q++) { const al = Math.min(0.85, c[q]); A[q] += al * sky[p + q]; B[q] += al * lamp[p + q]; }
    }
    if (round === 0) on[i] = inside > rays * 0.5 ? 2 : 1; // 2: buried in something else
    const good = Math.max(1, rays - inside); for (let q = 0; q < 3; q++) { sky2[i * 3 + q] = A[q] / good; lamp2[i * 3 + q] = B[q] / good + direct[i * 3 + q]; }
  }
  function lampLight(i) { // straight from the lamps, with soft shadows
    const p = [0, 1, 2].map((q) => at[i * 3 + q] + up[i * 3 + q] * 1.5e-3), n = [0, 1, 2].map((q) => up[i * 3 + q]), near = []; let total = 0;
    for (const l of lamps) { const x = l.at[0] - p[0], y = l.at[1] - p[1], z = l.at[2] - p[2], r = Math.hypot(...l.size) * 0.5, d2 = x * x + y * y + z * z; if (d2 > l.reach * l.reach || x * n[0] + y * n[1] + z * n[2] < -r || (l.up ? y - r > 0 : y + r < 0)) continue; const w = l.power * (l.spot ? (l.spot + 1) * Math.max(0.02, (Math.max(0, y) / Math.sqrt(d2)) ** l.spot) : 1) / (d2 + r * r); near.push([l, w]); total += w; }
    if (!total) return;
    for (let k = 0; k < LAMP_RAYS; k++) {
      let x = (k + random()) / LAMP_RAYS * total, j = 0; while (j < near.length - 1 && x > near[j][1]) x -= near[j++][1];
      const [l, w] = near[j], d = [l.at[0] + (random() - 0.5) * l.size[0] - p[0], l.at[1] - p[1], l.at[2] + (random() - 0.5) * l.size[1] - p[2]], len = Math.hypot(...d), c = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / len, cl = (l.up ? -d[1] : d[1]) / len; if (c <= 0 || cl <= 0) continue;
      const e = l.power * (l.spot ? (l.spot + 1) * cl ** l.spot : cl) * c / (Math.PI * Math.max(len * len, 0.01)); if (trace(...p, d[0] / len, d[1] / len, d[2] / len, len - 0.02, true)) continue;
      for (let q = 0; q < 3; q++) direct[i * 3 + q] += e * l.col[q] * total / w / LAMP_RAYS;
    }
  }
  parentPort.on('message', ({ rays, round, from }) => { for (let y = from; y < from + 8; y++) for (let x = 0; x < SIZE; x++) { const i = y * SIZE + x; if (!on[i]) continue; reseed(i * 4 + round); if (round < 0) lampLight(i); else if (round === 0 || on[i] === 1) texel(i, rays, round); } parentPort.postMessage(0); });
}

// ---------- Tidying: fill buried texels from their neighbours and smooth the grain, never across two patches ----------
function tidy({ charts, on, at, up }, map, soften) {
  const out = new Float32Array(map.length), ok = new Uint8Array(SIZE * SIZE);
  for (const [cx, cy, w, h] of charts) {
    const step = Math.hypot(...[0, 1, 2].map((q) => at[(cy * SIZE + cx) * 3 + q] - at[(cy * SIZE + cx + Math.min(1, w - 1)) * 3 + q])) || 0.1;
    for (let y = cy; y < cy + h; y++) for (let x = cx; x < cx + w; x++) {
      const i = y * SIZE + x; if (on[i] !== 1) continue; let s = 0; const c = [0, 0, 0], R = soften && w > 6 && h > 6 ? 2 : 0;
      for (let v = Math.max(cy, y - R); v <= Math.min(cy + h - 1, y + R); v++) for (let u = Math.max(cx, x - R); u <= Math.min(cx + w - 1, x + R); u++) {
        const j = v * SIZE + u; if (on[j] !== 1) continue; let diff = 0; for (let q = 0; q < 3; q++) diff += Math.abs(Math.sqrt(map[j * 3 + q]) - Math.sqrt(map[i * 3 + q]));
        const f = Math.exp(-((u - x) ** 2 + (v - y) ** 2) * 0.35 - diff * diff * 90) * Math.max(0, up[i * 3] * up[j * 3] + up[i * 3 + 1] * up[j * 3 + 1] + up[i * 3 + 2] * up[j * 3 + 2]); s += f; for (let q = 0; q < 3; q++) c[q] += f * map[j * 3 + q];
      }
      ok[i] = 1; for (let q = 0; q < 3; q++) out[i * 3 + q] = s ? c[q] / s : map[i * 3 + q];
    }
    for (let round = 0; round < Math.max(w, h); round++) {
      const add = [];
      for (let y = cy; y < cy + h; y++) for (let x = cx; x < cx + w; x++) { const i = y * SIZE + x; if (ok[i]) continue; let s = 0; const c = [0, 0, 0]; for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (u >= cx && v >= cy && u < cx + w && v < cy + h && ok[v * SIZE + u]) { s++; for (let q = 0; q < 3; q++) c[q] += out[(v * SIZE + u) * 3 + q]; } if (s) add.push([i, c.map((a) => a / s)]); }
      if (!add.length) { if (round === 0) for (let y = cy; y < cy + h; y++) for (let x = cx; x < cx + w; x++) { const i = (y * SIZE + x) * 3; for (let q = 0; q < 3; q++) if (!ok[i / 3]) out[i + q] = map[i + q]; } break; } // buried altogether: keep what little it sees
      for (const [i, c] of add) { ok[i] = 1; for (let q = 0; q < 3; q++) out[i * 3 + q] = c[q]; }
    }
  }
  map.set(out);
  if (soften) for (const [cx, cy, w, h] of charts) for (let y = cy; y < cy + h; y++) for (let x = cx; x < cx + w; x++) for (let q = 0; q < 3; q++) { // a crease narrower than a texel must not turn black
    let m = 0; for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (u >= cx && v >= cy && u < cx + w && v < cy + h) m = Math.max(m, out[(v * SIZE + u) * 3 + q]);
    const i = (y * SIZE + x) * 3 + q; map[i] = Math.max(map[i], m * 0.45);
  }
}

async function main() {
  const rays = +process.argv[2] || 384, start = Date.now(), say = (s) => process.stdout.write(`${((Date.now() - start) / 1000).toFixed(0)}s ${s}\n`);
  const { browser, page, city } = await fetchCity(); say(`light map ${(city.used * 100).toFixed(0)}% full`);
  const soup = gather(city), tree = buildTree(soup), plan = layOut(soup), map = () => share(Float32Array, SIZE * SIZE * 3); say(`${soup.n} triangles`);
  const lamps = city.lamps.filter((l) => !l.broad).map((l) => ({ ...l, reach: l.street ? 18 : 10 })), panels = city.lamps.filter((l) => l.broad), d = { ...soup, ...tree, ...plan, lamps, panels, sky: map(), lamp: map(), sky2: map(), lamp2: map(), direct: map() }, kept = { charts: city.charts, ...plan };
  const workers = Array.from({ length: Math.max(1, +process.env.CORES || os.cpus().length) }, () => new Worker(new URL(import.meta.url), { workerData: d }));
  const round = (job) => Promise.all(workers.map((w) => new Promise((done, fail) => { w.removeAllListeners(); const next = () => { if (job.from >= SIZE) return done(); w.postMessage({ ...job }); job.from += 8; }; w.on('message', next); w.on('error', fail); next(); })));
  await round({ round: -1, from: 0 }); d.lamp.set(d.direct); say('lamps');
  for (let g = 0; g < GATHERS.length; g++) {
    await round({ round: g, rays: GATHERS[g] === 1 ? rays : GATHERS[g], from: 0 });
    d.sky.set(d.sky2); d.lamp.set(d.lamp2); tidy(kept, d.sky, g === GATHERS.length - 1); tidy(kept, d.lamp, g === GATHERS.length - 1); say(`round ${g + 1}`);
  }
  workers.forEach((w) => w.terminate());
  for (const [name, from, scale] of [['sky', d.sky, SKY_SCALE], ['lamps', d.lamp, LAMP_SCALE]]) {
    const rgb = Buffer.alloc(SIZE * SIZE * 3); for (let i = 0; i < rgb.length; i++) rgb[i] = Math.round(255 * Math.sqrt(Math.min(1, from[i] / scale)));
    const url = await page.evaluate(([b, n]) => { const s = atob(b), c = Object.assign(document.createElement('canvas'), { width: n, height: n }), x = c.getContext('2d'), im = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { for (let q = 0; q < 3; q++) im.data[i * 4 + q] = s.charCodeAt(i * 3 + q); im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c.toDataURL('image/webp', 0.94); }, [rgb.toString('base64'), SIZE]);
    if (process.env.RAW) writeFileSync(`${process.env.RAW}/light-${name}.rgb`, rgb);
    writeFileSync(`assets/city/light-${name}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close(); say('saved assets/city/light-sky.webp and light-lamps.webp');
}
if (isMainThread) await main(); else work(workerData);
