// Scroll picks the story step. Behind the page live.js draws the hotel in 3D, live, and flies its camera along with the scroll.
// Each step also has a still of that same scene: it shows until the live one is ready, and stays if the browser cannot draw 3D.
// The flight runs for everyone, also where the device asks for less motion (owner's decision).
const SKY = {
  hero: '#E6E6E3', drift: '#DEDDDA', shift: '#E7E7E4', flow: '#E8E8E5', team: '#E6E6E3',
  job1: '#E6E6E3', job2: '#E6E6E3', job3: '#E6E6E3', job4: '#E6E6E3', job5: '#E6E6E3', job6: '#E6E6E3',
  t0630: '#E8E2DB', t0800: '#E7E7E4', t1115: '#E8E8E5', t1400: '#E7E7E4', t1700: '#E6DED5',
  t2330: '#15171B', hood: '#111316', robotics: '#15171B', future: '#E6E6E3',
};
const DARK = new Set(['t2330', 'hood', 'robotics']);
const shots = new Map([...document.querySelectorAll('.shot')].map((img) => [img.dataset.shot, img]));
const stepEls = [...document.querySelectorAll('[data-step]')];
const jobLinks = [...document.querySelectorAll('.jobs a')];
jobLinks.forEach((a) => a.addEventListener('click', () => setTimeout(() => a.focus({ preventScroll: true })))); // Tab goes on to the next job, not past the list
const HAND_NAMES = ['Check-in', 'Housekeeping', 'Repairs', 'Guest calls', 'Restocking', 'Rates'];
const handTag = document.querySelector('.hand-tag');
const railLinks = [...document.querySelectorAll('.day-rail a')];
const load = (img) => { if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; } };
const DRIFT = 0.05;      // share of each flight that happens while a section is being read, so the camera moves with every scroll
const stops = [...shots.keys()].map((name) => ({ name, at: 0, top: 0, bottom: 1 })); // at: the step's place on the camera route (city/path.js)
let current = null;
let shown = null;        // the step whose picture is on screen

/** Place on the route for a scroll position: a slow drift through each section, and the flight to the next one between them. */
function routeAt(y) {
  const mid = (s) => (s.top + s.bottom) / 2;
  const next = stops.findIndex((s) => mid(s) > y);
  if (next === 0) return stops[0].at;
  if (next < 0) return stops.at(-1).at;
  const a = stops[next - 1], b = stops[next], gap = mid(b) - mid(a), line = (a.bottom + b.top) / 2;
  const half = Math.min(innerHeight * 0.5, gap * 0.45), x = Math.max(0, Math.min(1, (y - line + half) / (2 * half)));
  return a.at + (b.at - a.at) * (DRIFT * ((y - mid(a)) / gap) + (1 - DRIFT) * x * x * (3 - 2 * x));
}

let live = null;
const canvas = document.querySelector('.motion');
const stillsOnly = () => { live = null; handTag.remove(); canvas.remove(); shots.forEach(load); dress(current); };
async function goLive() {
  try {
    const { createLive, PLACE_AT } = await import('./live.js?v=city2');
    stops.forEach((s) => { s.at = PLACE_AT[s.name]; });
    live = await createLive(canvas, {
      goal: () => routeAt(scrollY + innerHeight * 0.5),
      onMove: (at) => { const near = stops.reduce((best, s) => (Math.abs(s.at - at) < Math.abs(best.at - at) ? s : best)); dress(near.name); nameHand(near, at); },
      onLost: stillsOnly,
    });
    live.wake(); canvas.classList.add('is-on');
  } catch (err) { console.warn('Live 3D unavailable, showing stills.', err); stillsOnly(); }
}

/** The name of the job rides above the hand that is doing it, once that hand has come forward. */
function nameHand({ name, at: place }, at) {
  const job = name.startsWith('job') ? +name[3] - 1 : -1, isOut = live && job >= 0 && Math.abs(at - place) < 1;
  handTag.classList.toggle('is-on', isOut);
  if (!isOut) return;
  handTag.textContent = HAND_NAMES[job];
  const hand = live.handAt(job), x = Math.max(70, Math.min(innerWidth - 70, hand[0])), y = Math.max(116, hand[1]); // clear of the edges and the top bar
  handTag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
}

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
  if (countEl.dataset.done) return;
  countEl.dataset.done = '';
  for (let n = 0; n <= 12; n++) setTimeout(() => { countEl.textContent = n; barEl.style.transform = `scaleX(${n / 12})`; }, 350 + n * 110);
}

function setStep(name) {
  if (!name || name === current) return;
  current = name;
  if (!live) dress(name);
  shots.forEach((img, key) => {
    const on = key === name;
    if (on && !live) load(img);
    img.classList.toggle('is-on', on);
  });
  if (name === 't0800') countUp();
  jobLinks.forEach((a) => (a.hash === `#job-${name.slice(3)}` ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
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
  live?.wake();
}
new ResizeObserver(measure).observe(document.body);
addEventListener('scroll', pick, { passive: true });
addEventListener('load', goLive, { once: true });
measure();
import('lenis').then(({ default: Lenis }) => new Lenis({ autoRaf: true, anchors: true, lerp: 0.15 }))
  .catch((err) => console.warn('Smooth scrolling unavailable, using native scroll.', err));

