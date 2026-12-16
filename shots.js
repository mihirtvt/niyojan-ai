// Scroll picks the story step; each step shows its photo-real still, rendered in Blender from the 3D scene (see render/).
// motion.js flies a camera from still to still as the page scrolls, along the frames listed in reel.js. Without WebGL, or
// with reduced motion (unless the visitor asks for the flight), the plain stills take turns instead. Only the hero loads up front; the rest follow after page load.
import { createMotion } from './motion.js?v=flight4';
import { REEL } from './reel.js?v=flight4';

const SKY = {
  hero: '#E6E6E3', drift: '#DEDDDA', shift: '#E7E7E4', flow: '#E8E8E5', team: '#E6E6E3',
  t0630: '#E8E2DB', t0800: '#E7E7E4', t1115: '#E8E8E5', t1400: '#E7E7E4', t1700: '#E6DED5',
  t2330: '#15171B', hood: '#111316', robotics: '#15171B', future: '#E6E6E3',
};
const DARK = new Set(['t2330', 'hood', 'robotics']);
const shots = new Map([...document.querySelectorAll('.shot')].map((img) => [img.dataset.shot, img]));
const stepEls = [...document.querySelectorAll('[data-step]')];
const railLinks = [...document.querySelectorAll('.day-rail a')];
const load = (img) => { if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; } };
const exporting = new URLSearchParams(location.search).has('export');
const reducesMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FLIGHT_KEY = 'camera-flight';
let wantsFlight = false; // asked for on this page, although the device is set to show less motion
try { wantsFlight = localStorage.getItem(FLIGHT_KEY) === 'on'; } catch (err) { console.warn('Saved motion choice not readable.', err); }
const isStill = reducesMotion && !wantsFlight;
const DRIFT = 0.05;      // share of each flight that happens while a section is being read, so the camera never stands still
const stops = [...shots.keys()].map((name) => ({ name, at: REEL.findIndex((f) => f.name === name), top: 0, bottom: 1 })).filter((s) => s.at >= 0);
let current = null;
let shown = null;        // the step whose picture is on screen

/** Place on the reel for a scroll position: a slow drift through each section, and the flight to the next one between them. */
function reelAt(y) {
  const mid = (s) => (s.top + s.bottom) / 2;
  const next = stops.findIndex((s) => mid(s) > y);
  if (next === 0) return stops[0].at;
  if (next < 0) return stops.at(-1).at;
  const a = stops[next - 1], b = stops[next], gap = mid(b) - mid(a), line = (a.bottom + b.top) / 2;
  const half = Math.min(innerHeight * 0.5, gap * 0.45), x = Math.max(0, Math.min(1, (y - line + half) / (2 * half)));
  return a.at + (b.at - a.at) * (DRIFT * ((y - mid(a)) / gap) + (1 - DRIFT) * x * x * (3 - 2 * x));
}

let motion = isStill || exporting ? null : createMotion(document.querySelector('.motion'), {
  reel: REEL,
  urls: ({ name }) => (shots.has(name) ? [`assets/shots/${name}.webp`, `assets/shots/depth/${name}.webp`] : [`assets/reel/${name}.webp`, `assets/reel/${name}_d.webp`]),
  goal: () => reelAt(scrollY + innerHeight * 0.5),
  onMove: (at) => dress(stops.reduce((best, s) => (Math.abs(s.at - at) < Math.abs(best.at - at) ? s : best)).name),
  onLost: () => { motion = null; shots.forEach(load); dress(current); },
});

/** Page colours follow the picture, so they change as it takes over rather than when the scroll crosses the line. */
function dress(name) {
  if (name === shown) return;
  shown = name;
  document.body.style.setProperty('--bg', SKY[name]);
  document.documentElement.dataset.theme = DARK.has(name) ? 'dark' : 'light';
}

// Fourth floor verified: the count climbs the first time the step is reached
const countEl = document.getElementById('verified-count');
const barEl = document.getElementById('verified-bar');
function countUp() {
  if (isStill || countEl.dataset.done) return;
  countEl.dataset.done = '';
  for (let n = 0; n <= 12; n++) setTimeout(() => { countEl.textContent = n; barEl.style.transform = `scaleX(${n / 12})`; }, 350 + n * 110);
}

function setStep(name) {
  if (!name || name === current) return;
  current = name;
  if (!motion) dress(name);
  shots.forEach((img, key) => {
    const on = key === name;
    if (on) load(img);
    img.classList.toggle('is-on', on);
  });
  if (name === 't0800') countUp();
  railLinks.forEach((a) => (a.dataset.for === name ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
  if (name[0] === 't') document.body.dataset.inDay = ''; else delete document.body.dataset.inDay;
}

// Section bounds are measured once (and on reflow) so scrolling never forces a layout read.
let ranges = [];
function measure() {
  ranges = stepEls.map((el) => { const b = el.getBoundingClientRect(); return [b.top + scrollY, b.bottom + scrollY, el.dataset.step]; });
  stops.forEach((s) => {
    const own = ranges.filter((r) => r[2] === s.name);
    s.top = Math.min(...own.map((r) => r[0])); s.bottom = Math.max(...own.map((r) => r[1]));
  });
  pick();
}
function pick() {
  const mid = scrollY + innerHeight * 0.5;
  const hit = ranges.find(([top, bottom]) => top <= mid && bottom >= mid);
  if (hit) setStep(hit[2]);
  motion?.wake();
}
new ResizeObserver(measure).observe(document.body);
addEventListener('scroll', pick, { passive: true });
addEventListener('load', () => { if (motion) motion.start(); else shots.forEach(load); }, { once: true });
measure();
if (!isStill && !exporting) {
  import('lenis').then(({ default: Lenis }) => new Lenis({ autoRaf: true, anchors: true, lerp: 0.12 }))
    .catch((err) => console.warn('Smooth scrolling unavailable, using native scroll.', err));
}

// Devices set to show less motion get the stills, and a button to have the flight all the same
const flightSwitch = document.querySelector('.flight-switch');
if (reducesMotion && !exporting) {
  flightSwitch.hidden = false;
  flightSwitch.textContent = isStill ? 'Turn on camera motion' : 'Turn off camera motion';
  flightSwitch.addEventListener('click', () => {
    try { localStorage.setItem(FLIGHT_KEY, isStill ? 'on' : 'off'); } catch (err) { console.warn('Motion choice not saved.', err); return; }
    location.reload();
  });
}

// Re-rendering the stills: ?export loads the live 3D scene for render/export.mjs
if (exporting) {
  const canvas = Object.assign(document.createElement('canvas'), { id: 'scene' });
  document.querySelector('.shots').remove();
  document.body.prepend(canvas);
  import('./scene.js');
}
