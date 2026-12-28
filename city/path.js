// The camera flight: where the camera is, and what the light, the rooms and the threads are doing, at every point of the way.
// The route is the one the original film took. A place on it is a number: whole legs are weighted by how long they take to fly.
import * as THREE from 'three';
import { H, LOBBY_H, FLOOR_H, ROOMS } from './hotel.js';

const FRAME_X = 0.115;                                 // the subject sits right of centre, clear of the text
const T16 = Math.tan(THREE.MathUtils.degToRad(16)), floorY = (f) => LOBBY_H + (f - 0.5) * FLOOR_H;
/** In front of a window: centre, direction it faces, height of wall in view */
const gate = (x, y, z, az, h) => ({ t: [x + Math.cos(az) * FRAME_X * h * 16 / 9, y, z - Math.sin(az) * FRAME_X * h * 16 / 9], az, el: 0, d: h / (2 * T16) });

// t: what it looks at, az / el: from which side and how steeply, d: distance, fov: lens
const PLACES = {
  hero: { t: [0, 7, 0], az: 0.62, el: 0.12, d: 52.114 }, drift: { t: [0, 6.4, 0], az: 0.95, el: 0.05, d: 40.533 },
  shift: { t: [-7.35, 0.56, 6.1], az: 0.35, el: 0.2, d: 17.371 }, flow: { t: [0, 8.4, 0], az: 0.9, el: 0.22, d: 57.904 },
  lobbyGlass: gate(-2.45, 1.05, 3.87, 0, 1.35), team: { t: [-1.9, 0.86, 0.1], az: -0.135, el: 0.04, d: 3.55, fov: 44 },
  // Manas at the front desk. fit: moves the picture sideways so all six arms are clear of the text (live.js, aim)
  desk: { t: [-2.55, 0.97, 0.4], az: -0.2, el: 0.045, d: 1.6, fov: 44, fit: 1 },
  corner: { t: [1, 2.6, 1.5], az: 0.78, el: 0.16, d: 19 }, kitchenGlass: gate(3.87, 1.05, 0.6, Math.PI / 2, 1.5),
  t0630: { t: [0.9, 0.8, -1.3], az: 0.983, el: 0.05, d: 3.25, fov: 44 }, t0800: { t: [0, 6.75, 0], az: 0.8, el: 0.08, d: 37.638 },
  t1115: { t: [1.963, floorY(3) + 0.06, 2.7], az: 0, el: 0, d: 1, fov: 44.5 }, t1400: { t: [-7.4, 0.46, -2.6], az: 0.3, el: 0.62, d: 28.952 },
  t1700: { t: [1.5, 0.66, -7], az: 1.6, el: 0.85, d: 21.714 }, t2330: { t: [0, 6.6, 0], az: 0.7, el: 0.12, d: 46.324 },
  hood: { t: [0, 14.2, 0], az: 0.6, el: 0.18, d: 63.695 }, robotics: { t: [0, 6.75, 0], az: 1.08, el: 0.05, d: 33.295 }, future: { t: [0, 8, 0], az: 0.6, el: 0.18, d: 52.114 },
};
/** The desk is seen a little more from one side for each of the six jobs; live.js turns it as a job is picked */
export const DESK = PLACES.desk, DESK_TURN = [-0.2, -0.15, -0.06, 0.07, 0.15, 0.19];
// home: down the home page. day: through the six moments of "How it works"; the camera holds still in room 316, or the rounding (SOFT) would leave it in the wall. The trees were planted clear of these flights (inTheWay)
const ROUTES = {
  home: [['hero', 0], ['drift', 5], ['lobbyGlass', 9], ['desk', 6], ['lobbyGlass', 6], ['flow', 9], ['future', 7]],
  day: [['kitchenGlass', 0], ['t0630', 6], ['kitchenGlass', 6], ['t0800', 9], ['t1115', 13], ['t1115', 2.4], ['t1400', 12], ['t1700', 9], ['t2330', 9]],
};
let STOPS, LENGTH;
/** Chooses the route the camera flies on this page; returns its stops, each with its place on the route */
export function takeRoute(name) {
  let sum = 0; STOPS = ROUTES[name].map(([stop, long]) => ({ name: stop, at: (sum += long) })); LENGTH = sum;
  return STOPS;
}
/** Where a place is on the route, if it is on it */
export const placeAt = (name) => STOPS.find((s) => s.name === name)?.at;
takeRoute('home');

// ---------- Light and story ----------
const pick = (n) => ((n * 2654435761) >>> 0) % 100, fourth = (n) => Math.floor(n / 100) === 4, done = (n) => fourth(n) || n === 316 || n === 714;
const teal = [0.026, 1.72, 1.36], red = [3.4, 0.18, 0.07], off = [0, 0, 0], lit = (dark) => [0.7 * (0.6 + dark * 1.1), 0.451 * (0.6 + dark * 1.1), 0.226 * (0.6 + dark * 1.1)];
const STORY = { // sky; sun: height, colour, strength; threads, floors open; room n → colour
  hero: ['#E6E6E3', [0.32, '#fff1df', 3.1], 0, 0, (n, l) => (pick(n) < 50 ? l : off)],
  drift: ['#DEDDDA', [0.55, '#ece8f2', 1.72], 0, 0, (n, l) => (pick(n) > 92 ? red : pick(n) < 40 ? l : off)],
  shift: ['#E7E7E4', [0.9, '#ffffff', 3.45], 0, 0, (n, l) => l],
  flow: ['#E8E8E5', [0.8, '#ffffff', 3.33], 1, 0, (n, l) => (pick(n) < 35 ? teal : l)],
  team: ['#E6E6E3', [0.6, '#fff6ea', 3.22], 0, 0, (n, l) => (pick(n) < 20 ? teal : pick(n) < 60 ? l : off)],
  t0630: ['#E8E2DB', [0.1, '#ffc08e', 2.53], 0, 0, (n, l) => (pick(n) < 30 ? l : off)],
  t0800: ['#E7E7E4', [0.5, '#fff3e0', 3.22], 0.2, 0, (n, l) => (fourth(n) ? teal : pick(n) < 45 ? l : off)],
  t1115: ['#E8E8E5', [0.85, '#ffffff', 3.45], 0, 0, (n, l) => (n === 316 ? red : fourth(n) ? teal : pick(n) < 50 ? l : off)],
  t1400: ['#E7E7E4', [0.75, '#fff8ec', 3.33], 0, 0, (n, l) => (done(n) ? teal : pick(n) < 55 ? l : off)],
  t1700: ['#E6DED5', [0.08, '#ffd6b8', 2.64], 0, 0, (n, l) => (done(n) ? teal : pick(n) < 70 ? l : off)],
  t2330: ['#15171B', [0.6, '#9fb4e8', 0.29], 0.35, 0, (n, l) => (done(n) ? teal : pick(n) < 24 ? l : off)],
  hood: ['#111316', [0.6, '#9fb4e8', 0.34], 1, 1, (n, l) => (done(n) ? teal : l)],
  robotics: ['#15171B', [0.6, '#9fb4e8', 0.29], 0.15, 0, (n, l) => (pick(n) < 70 ? teal : l)],
  future: ['#E6E6E3', [0.32, '#fff1df', 3.1], 1, 0, (n, l) => (pick(n) < 40 ? teal : l)],
};
const LIT_AS = { desk: 'team', lobbyGlass: 'team', corner: 'hero', kitchenGlass: 't0630' };
const lightOf = (name) => {
  const [sky, [high, col, strong], threads, open, room] = STORY[LIT_AS[name] ?? name], night = strong < 1 ? 1 : 0, turn = (PLACES[name].fov && PLACES[name].d > 1.5 ? 0.62 : PLACES[name].az) - 0.62, c = Math.cos(turn), s = Math.sin(turn);
  const hex = new THREE.Color(sky); // the sun turns with the camera, so every place keeps its key light from front right
  return { night, sky: [1, 3, 5].map((i) => parseInt(sky.slice(i, i + 2), 16) / 255), haze: hex.toArray(), sun: new THREE.Vector3(18 * c + 14 * s, 4 + 30 * high, -18 * s + 14 * c).normalize(),
    glow: new THREE.Color(col).multiplyScalar(strong).toArray(), threads, open, rooms: ROOMS.flatMap(({ n }) => room(n, lit(night))) };
};

const mix = (a, b, u) => a + (b - a) * u;
function poseBetween(a, b, u) {
  const d = Math.exp(mix(Math.log(a.d), Math.log(b.d), u));            // distance in even ratios, so an approach feels steady
  const k = Math.abs(Math.log(a.d / b.d)) < 0.7 ? u : (a.d - d) / (a.d - b.d); // on long approaches the aim travels with the distance
  const az = mix(a.az, b.az, u), el = mix(a.el, b.el, u), t = a.t.map((q, i) => mix(q, b.t[i], k)), back = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  return { pos: t.map((q, i) => q + back[i] * d), fwd: back.map((q) => -q), fov: mix(a.fov ?? 32, b.fov ?? 32, u), fit: mix(a.fit ?? 0, b.fit ?? 0, u), d };
}
function legAt(s) {
  s = Math.max(0, Math.min(LENGTH, s));
  let i = 1; while (i < STOPS.length - 1 && STOPS[i].at < s) i++;
  const a = STOPS[i - 1], b = STOPS[i];
  return [a.name, b.name, (s - a.at) / (b.at - a.at)];
}
const SOFT = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2], WEIGHT = [0.06, 0.12, 0.2, 0.24, 0.2, 0.12, 0.06]; // rounds the corners where two legs meet

/** The camera at place s: position, direction, vertical lens angle and distance to what it looks at. */
export function cameraAt(s) {
  const out = { pos: [0, 0, 0], fwd: [0, 0, 0], fov: 0, fit: 0, d: 0 };
  SOFT.forEach((q, j) => {
    const [a, b, u] = legAt(s + q * Math.min(1, s / 1.2, (LENGTH - s) / 1.2)), p = poseBetween(PLACES[a], PLACES[b], u), w = WEIGHT[j];
    for (let i = 0; i < 3; i++) { out.pos[i] += p.pos[i] * w; out.fwd[i] += p.fwd[i] * w; }
    out.fov += p.fov * w; out.fit += p.fit * w; out.d += p.d * w;
  });
  return out;
}

const lights = new Map();
/** Light and story at place s, blended between the two places it lies between. `rooms` is reused from call to call. */
export function storyAt(s, rooms = new Float32Array(ROOMS.length * 3)) {
  const [a, b, u] = legAt(s), [p, q] = [a, b].map((name) => lights.get(name) ?? lights.set(name, lightOf(name)).get(name));
  for (let i = 0; i < rooms.length; i++) rooms[i] = mix(p.rooms[i], q.rooms[i], u);
  const list = (k) => p[k].map((x, i) => mix(x, q[k][i], u));
  return { night: mix(p.night, q.night, u), sky: list('sky'), haze: list('haze'), glow: list('glow'), sun: p.sun.clone().lerp(q.sun, u).normalize(), threads: mix(p.threads, q.threads, u), open: mix(p.open, q.open, u), rooms, atDesk: (a === 'desk' ? 1 - u : 0) + (b === 'desk' ? u : 0) };
}

/** True where a tree or lamp post at (x, z) would stand between the camera and the window it is flying to. */
export function inTheWay(x, z, reach) {
  if (Math.max(Math.abs(x), Math.abs(z)) < 6.5) return false;          // the hotel itself and its entrance
  for (const [from, to] of [['flow', 'lobbyGlass'], ['lobbyGlass', 'corner'], ['corner', 'kitchenGlass'], ['kitchenGlass', 't0800'], ['t0800', 't1115'], ['t1115', 't1400']]) for (let i = 0; i <= 24; i++) {
    const a = PLACES[from], b = PLACES[to], { pos } = poseBetween(a, b, i / 24), t = a.t.map((q, j) => mix(q, b.t[j], i / 24));
    if (Math.hypot(...pos.map((q, j) => q - t[j])) > 22) continue;
    const dx = t[0] - pos[0], dz = t[2] - pos[2], u = Math.max(0, Math.min(1, ((x - pos[0]) * dx + (z - pos[2]) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(pos[0] + dx * u - x, pos[2] + dz * u - z) < reach) return true;
  }
  return false;
}
/** Window centre of room 316, on the glass, and where the camera ends up behind it */
export const WINDOW_316 = { x: 1.8, y: floorY(3) + 0.06, z: H - 0.11 };
export const INSIDE_316 = { pos: new THREE.Vector3(1.963, floorY(3) + 0.06, 3.7) };
