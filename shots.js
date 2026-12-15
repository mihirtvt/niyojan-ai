// Scroll picks the story step; each step shows its photo-real still, rendered in Blender from the 3D scene (see render/).
// motion.js moves a camera through the stills as the page scrolls. Without WebGL, or with reduced motion, the plain
// images below crossfade instead. Only the hero loads up front; the rest follow once the page has loaded.
import { createMotion } from './motion.js?v=motion1';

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
const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
const spans = new Map(); // step -> [top, bottom] of all its sections together
let current = null;
let shown = null;        // the step whose picture is on screen

let motion = isStill || exporting ? null : createMotion(document.querySelector('.motion'), {
  urls: (name) => [`assets/shots/${name}.webp`, `assets/shots/depth/${name}.webp`],
  progress: (name) => {
    const [top, bottom] = spans.get(name) ?? [0, 1];
    return Math.max(-1, Math.min(1, ((scrollY + innerHeight * 0.5 - top) / (bottom - top)) * 2 - 1));
  },
  onArrive: dress,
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
  const order = [...shots.keys()];
  const forward = order.indexOf(name) >= order.indexOf(current);
  current = name;
  if (motion) motion.go(name, forward); else dress(name);
  shots.forEach((img, key) => {
    const on = key === name;
    if (on && !motion) load(img);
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
  spans.clear();
  ranges.forEach(([top, bottom, name]) => { const s = spans.get(name); spans.set(name, s ? [Math.min(s[0], top), Math.max(s[1], bottom)] : [top, bottom]); });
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
addEventListener('load', async () => {
  if (!motion) return shots.forEach(load);
  for (const name of shots.keys()) await motion?.load(name); // one at a time, in reading order
}, { once: true });
measure();
if (!isStill && !exporting) {
  import('lenis').then(({ default: Lenis }) => new Lenis({ autoRaf: true, anchors: true, lerp: 0.12 }))
    .catch((err) => console.warn('Smooth scrolling unavailable, using native scroll.', err));
}


// Re-rendering the stills: ?export loads the live 3D scene for render/export.mjs
if (exporting) {
  const canvas = Object.assign(document.createElement('canvas'), { id: 'scene' });
  document.querySelector('.shots').remove();
  document.body.prepend(canvas);
  import('./scene.js');
}
