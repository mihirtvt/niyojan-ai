// Workflow tabs: switch the visible workflow (WAI-ARIA tabs pattern, automatic activation).
const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];

function select(tab, focus) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
  begin();
  if (focus) tab.focus();
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => select(tab));
  tab.addEventListener('keydown', (e) => {
    const keys = { ArrowRight: tabs[(i + 1) % tabs.length], ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length], Home: tabs[0], End: tabs.at(-1) };
    if (!keys[e.key]) return;
    e.preventDefault();
    select(keys[e.key], true);
  });
});

// The wheel plays its workflow: a marker travels round from step to step, each step lights up as it is reached, and the
// result in the middle confirms. It repeats while on screen; pointing at the wheel holds it, the button pauses it.
const UNFOLD_MS = 1300, STEP_MS = 1250, RESULT_MS = 3200, RESET_MS = 500;
const STEPS = 5, RESULT = STEPS + 1;
const sheet = document.querySelector('.flow-sheet');
const pauseBtn = document.createElement('button');
let timer = 0, onScreen = false, paused = false, held = false;

// The marker runs just outside the rims, with a tail of short arcs that fade away behind it
const ORBIT = 215, TAIL = 16, onOrbit = (deg) => [Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180)].map((v) => (v * ORBIT).toFixed(1)).join(' ');
const tail = Array.from({ length: TAIL }, (_, i) => `<path d="M${onOrbit((i - TAIL) * 2.5)}A${ORBIT} ${ORBIT} 0 0 1 ${onOrbit((i - TAIL + 1) * 2.5)}" opacity="${((i + 1) / TAIL).toFixed(2)}"/>`).join('');
const RUNNER = `<svg class="runner" viewBox="-212 -212 424 424" aria-hidden="true" focusable="false">${tail}<circle cy="-${ORBIT}" r="9"/></svg>`;
document.querySelectorAll('.wheel-art').forEach((art) => art.insertAdjacentHTML('afterend', RUNNER));
const wheel = () => sheet.querySelector('.flow-panel:not([hidden]) .wheel');

/** Shows one moment of the run: 0 before the start, 1 to 5 the steps, 6 the result. */
function show(now) {
  const el = wheel(), step = Math.min(Math.max(now, 1), STEPS);
  el.dataset.now = now;
  el.style.setProperty('--turn', `${(step - 1) * 72 - (now ? 0 : 36)}deg`); // the marker waits just before step 1
  el.querySelectorAll('.seg, .spokes li').forEach((part, i) => {
    const n = i % STEPS + 1;
    part.classList.toggle('is-now', n === now);
    part.classList.toggle('is-done', n < now);
  });
}
function next() {
  const now = (Number(wheel().dataset.now ?? 0) + 1) % (RESULT + 1);
  show(now);
  wait(now === RESULT ? RESULT_MS : now ? STEP_MS : RESET_MS);
}
function wait(ms) {
  clearTimeout(timer);
  if (onScreen && !paused && !held) timer = setTimeout(next, ms);
}
function begin() { wheel().append(pauseBtn); show(0); wait(UNFOLD_MS); }

pauseBtn.type = 'button'; pauseBtn.className = 'run-toggle'; pauseBtn.setAttribute('aria-label', 'Pause the animation');
pauseBtn.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="bars" d="M7 5v10M13 5v10"/><path class="play" d="M7 4.5 15 10l-8 5.5z"/></svg>';
pauseBtn.addEventListener('click', () => {
  paused = !paused;
  pauseBtn.setAttribute('aria-label', paused ? 'Play the animation' : 'Pause the animation');
  pauseBtn.classList.toggle('is-paused', paused);
  wait(0);
});
sheet.querySelectorAll('.spokes, .wheel-art').forEach((el) => {
  el.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { held = true; clearTimeout(timer); } });
  el.addEventListener('pointerout', () => { if (held) { held = false; wait(STEP_MS / 2); } });
});
new IntersectionObserver(([e]) => {
  onScreen = e.isIntersecting;
  if (onScreen && !sheet.classList.contains('play')) { sheet.classList.add('play'); begin(); } else wait(STEP_MS);
}, { threshold: 0.35 }).observe(sheet);

// How it works: the three lines draw one after the other as they come into view
const steps = document.querySelector('.steps');
new IntersectionObserver(([e], io) => { if (e.isIntersecting) { steps.classList.add('play'); io.disconnect(); } }).observe(steps);
