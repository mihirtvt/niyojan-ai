// Scroll picks the step of the story. Behind the page live.js draws the hotel in 3D, live, and flies its camera along with the scroll.
// Each step also has a still of that same scene: it shows until the live one is ready, and stays if the browser cannot draw 3D.
// The flight runs for everyone, also where the device asks for less motion (owner's decision).
const SKY = { hero: '#E6E6E3', drift: '#DEDDDA', desk: '#E6E6E3', flow: '#E8E8E5', future: '#E6E6E3' };
const shots = new Map([...document.querySelectorAll('.shot')].map((img) => [img.dataset.shot, img]));
const stepEls = [...document.querySelectorAll('[data-step]')];
const jobs = [...document.querySelectorAll('.jobs input')];
const HAND_NAMES = ['Check-in', 'Clean rooms', 'Repairs', 'Guest calls', 'Supplies', 'Prices'];
const handTag = document.querySelector('.hand-tag');
const load = (img) => { if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; } };
const DRIFT = 0.05;      // share of each flight that happens while a section is being read, so the camera moves with every scroll
const stops = Object.keys(SKY).map((name) => ({ name, at: 0, top: 0, bottom: 1 })); // at: the step's place on the camera route (city/path.js)
const picked = () => jobs.findIndex((j) => j.checked);
let current = null;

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
const stillsOnly = () => { live = null; handTag.remove(); canvas.remove(); shots.forEach(load); };
async function goLive() {
  try {
    const { createLive, PLACE_AT } = await import('./live.js?v=city6');
    stops.forEach((s) => { s.at = PLACE_AT[s.name]; });
    live = await createLive(canvas, {
      goal: () => routeAt(scrollY + innerHeight * 0.5),
      onMove: (at) => {
        const near = stops.reduce((best, s) => (Math.abs(s.at - at) < Math.abs(best.at - at) ? s : best));
        document.body.style.setProperty('--bg', SKY[near.name]); nameHand(near, at);
      },
      onLost: stillsOnly,
    });
    live.pick(place); canvas.classList.add('is-on');
  } catch (err) { console.warn('Live 3D unavailable, showing stills.', err); stillsOnly(); }
}

/** The name of the job rides above the hand that is doing it, once the camera has reached the desk. */
function nameHand({ name, at: place }, at) {
  const isOut = live && name === 'desk' && Math.abs(at - place) < 1;
  handTag.classList.toggle('is-on', isOut);
  if (!isOut) return;
  handTag.textContent = HAND_NAMES[picked()];
  const hand = live.handAt(picked()), x = Math.max(110, Math.min(innerWidth - 110, hand[0])), y = Math.max(130, hand[1]); // clear of the edges and the top bar
  handTag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${picked() < 3 ? -75 : -25}%, -100%)`; // to the outside, off the robot's face
}

/** Which still belongs to the current step: at the desk, the one for the picked job. */
function showStill() {
  const key = current === 'desk' ? `job${picked() + 1}` : current;
  shots.forEach((img, name) => { if (name === key && !live) load(img); img.classList.toggle('is-on', name === key); });
}

// The desk stays on screen while the page scrolls through its six jobs, and the robot's hands move with the scroll. A tap on a job
// scrolls to its place, so both always agree. Where the card is too tall to stay (styles.css, .pin), only taps change the job.
const desk = document.querySelector('#jobs'), pin = desk.querySelector('.pin');
let lenis = null, isPinned = false, deskTop = 0, deskRun = 1, place = 0; // place: 0 to 5, between two jobs while a hand is on its way
function walkJobs() {
  if (!isPinned) return;
  const x = Math.max(0, Math.min(jobs.length - 1, (scrollY - deskTop) / deskRun * jobs.length - 0.5)), from = Math.floor(x), u = Math.max(0, Math.min(1, (x - from - 0.2) / 0.6));
  place = from + u * u * (3 - 2 * u); live?.pick(place);
  const job = jobs[Math.round(place)];
  if (!job.checked) { job.checked = true; showStill(); }
}
jobs.forEach((j, i) => j.addEventListener('change', () => {
  showStill();
  if (!isPinned) { place = i; live?.pick(i); return; }
  const y = deskTop + deskRun * (i + 0.5) / jobs.length;
  if (lenis) lenis.scrollTo(y, { immediate: true }); else scrollTo({ top: y, behavior: 'instant' });
}));

// Section bounds are measured once (and on reflow) so scrolling never forces a layout read.
let ranges = [];
function measure() {
  ranges = stepEls.map((el) => { const b = el.getBoundingClientRect(); return [b.top + scrollY, b.bottom + scrollY, el.dataset.step]; });
  const box = desk.getBoundingClientRect(); deskTop = box.top + scrollY; deskRun = box.height - innerHeight; isPinned = getComputedStyle(pin).position === 'sticky';
  stops.forEach((s) => {
    const own = ranges.filter((r) => r[2] === s.name);
    s.top = Math.min(...own.map((r) => r[0])); s.bottom = Math.max(...own.map((r) => r[1]));
  });
  follow();
}
function follow() {
  const mid = scrollY + innerHeight * 0.5, hit = ranges.find(([top, bottom]) => top <= mid && bottom >= mid);
  if (hit && hit[2] !== current) { current = hit[2]; showStill(); }
  walkJobs(); live?.wake();
}
new ResizeObserver(measure).observe(document.body);
addEventListener('scroll', follow, { passive: true });
addEventListener('load', goLive, { once: true });
measure();
import('lenis').then(({ default: Lenis }) => { lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.15 }); })
  .catch((err) => console.warn('Smooth scrolling unavailable, using native scroll.', err));
