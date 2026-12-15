// Scroll picks the story step; each step shows its photo-real still, rendered in Blender from the 3D scene (see render/).
// Only the hero image loads up front; the rest follow once the page has loaded, or at once if scrolled to first.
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
let current = null;

function setStep(name) {
  if (!name || name === current) return;
  current = name;
  shots.forEach((img, key) => {
    const on = key === name;
    if (on) load(img);
    img.classList.toggle('is-on', on);
  });
  document.body.style.setProperty('--bg', SKY[name]);
  document.documentElement.dataset.theme = DARK.has(name) ? 'dark' : 'light';
  railLinks.forEach((a) => (a.dataset.for === name ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
  if (name[0] === 't') document.body.dataset.inDay = ''; else delete document.body.dataset.inDay;
}

// Section bounds are measured once (and on reflow) so scrolling never forces a layout read.
let ranges = [];
function measure() {
  ranges = stepEls.map((el) => { const b = el.getBoundingClientRect(); return [b.top + scrollY, b.bottom + scrollY, el.dataset.step]; });
  pick();
}
function pick() {
  const mid = scrollY + innerHeight * 0.5;
  const hit = ranges.find(([top, bottom]) => top <= mid && bottom >= mid);
  if (hit) setStep(hit[2]);
}
new ResizeObserver(measure).observe(document.body);
addEventListener('scroll', pick, { passive: true });
addEventListener('load', () => shots.forEach(load), { once: true });
setStep('hero');

// Re-rendering the stills: ?export loads the live 3D scene for render/export.mjs
if (new URLSearchParams(location.search).has('export')) {
  const canvas = Object.assign(document.createElement('canvas'), { id: 'scene' });
  document.querySelector('.shots').remove();
  document.body.prepend(canvas);
  import('./scene.js');
}
