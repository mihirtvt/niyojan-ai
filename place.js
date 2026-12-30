// "One day with Manas": the day as one line of six steps over the live 3D. The camera flies in when the page opens, and a tap on a step
// flies on to its place, through the places in between, while the line fills up. The wheel goes from step to step, dragging looks around, a pinch zooms.
// A still of the same view shows until the 3D is ready, and stays if the browser cannot draw 3D.
const tour = document.querySelector('.tour'), still = tour.querySelector('.shot'), hint = tour.querySelector('.look-hint'), canvas = tour.querySelector('.motion'), line = tour.querySelector('.pipe ol'), next = tour.querySelector('.next');
const moments = [...tour.querySelectorAll('.moment')], steps = [...line.querySelectorAll('button')], names = moments.map((m) => m.dataset.place);
const BACK = 1.28;                          // the picture is zoomed out a little: the bar above and the line below cover its edges
const RUN_UP = 0.6;                         // share of the way from the stop before that is flown when the page opens
const MS_PER_STEP = 230, MIN_MS = 1700, MAX_MS = 3300; // how long a flight takes for its length on the route
const FAR = 40;                             // a step further away than this is not flown to but dissolves (live.js, JUMP)
const PINCH = 0.0144, NOTCH = 0.25;          // zoom, in doublings: for a pixel of a trackpad pinch, and at most at once (also for a key)
const STEP_PX = 40, LINE_PX = 16, PAUSE_MS = 180, HOLD_MS = 1300; // the wheel: how far turns a step, and one turn is one step until it pauses, or for this long if it never does
const DRAG = 1.5, TAP_TURN = 0.6, KEY_TURN = 0.15, TAP_PX = 6; // looking around, in radians for a whole width, a tap at the edge, and an arrow key
let live = null, stops = null, index = 0, trip = { from: 0, to: 0, start: 0, ms: 1 };

const ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2), done = () => performance.now() >= trip.start + trip.ms;
const goal = () => trip.from + (trip.to - trip.from) * ease(Math.max(0, Math.min(1, (performance.now() - trip.start) / trip.ms)));
function fly(from, to) {
  trip = { from, to, start: performance.now(), ms: Math.min(MAX_MS, Math.max(MIN_MS, Math.abs(to - from) * MS_PER_STEP)) };
  const tick = () => { live?.wake(); if (!done()) requestAnimationFrame(tick); }; tick();
}
/** The line is filled as far as the camera has come: 0 at the first step, 1 at the last */
function fill(at) {
  const i = Math.max(0, stops.findLastIndex((s) => s.at <= at)), next = stops[i + 1], part = next ? Math.max(0, Math.min(1, (at - stops[i].at) / (next.at - stops[i].at))) : 0;
  setLine(i + part);
}
function setLine(x) { line.style.setProperty('--done', x / (steps.length - 1)); steps.forEach((b, i) => b.classList.toggle('is-done', i <= x + 0.02)); }

function giveUp() { live = null; canvas.remove(); hint.hidden = true; setLine(index); } // the still and the story stay
async function load() {
  hint.hidden = false;
  try {
    const { createLive, takeRoute } = await import('./live.js?v=city9');
    const route = takeRoute('day'); stops = names.map((name) => { const first = route.findIndex((s) => s.name === name), last = route.findLastIndex((s) => s.name === name); return { at: (route[first].at + route[last].at) / 2, before: route[first - 1].at }; });
    trip = { ...trip, from: stops[index].at, to: stops[index].at };
    live = await createLive(canvas, { goal, onMove: fill, onLost: giveUp, back: BACK, bar: null, cards: [tour.querySelector('.col'), tour.querySelector('.pipe')] });
    hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Drag to look, pinch to zoom' : 'Scroll to go through the day, drag to look around';
    const { at, before } = stops[index], from = at - (at - before) * RUN_UP; live.jump(from); fly(from, at); canvas.classList.add('is-on');
  } catch (err) { console.warn('Live 3D unavailable, showing the still.', err); giveUp(); }
}

function go(i) {
  index = i; moments.forEach((m, j) => { m.hidden = j !== i; }); story.scrollTop = 0;
  steps.forEach((b, j) => { if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  still.src = `assets/shots/${names[i]}.webp`; name(); next.textContent = i < steps.length - 1 ? 'Next' : 'Start again';
  if (!live) { setLine(i); return; }
  hint.hidden = true; const to = stops[i].at; live.look(0, 0, 0); fly(Math.abs(to - live.at) > FAR ? to : live.at, to);
}
const name = () => canvas.setAttribute('aria-label', `3D view: ${moments[index].querySelector('h2').textContent}. Use the arrow keys to look around, plus and minus to zoom.`);
steps.forEach((button, i) => button.addEventListener('click', () => go(i)));
next.hidden = false; next.addEventListener('click', () => go((index + 1) % steps.length));

// Looking around: drag, tap towards one side, or the arrow keys. Zoom: two fingers, or + and -
let held = null; const fingers = new Map(), story = tour.querySelector('.col > :first-child');
const turn = (x, y) => { const [yaw, pitch, zoom] = live.gaze, near = 2 ** -zoom; live.look(yaw + x * near, pitch + y * near, zoom); }; // closer in, the same drag turns less
const zoomBy = (z) => { const [yaw, pitch, zoom] = live.gaze; live.look(yaw, pitch, zoom + z); hint.hidden = true; };
const spread = () => { const [a, b] = [...fingers.values()]; return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)); };
let pushed = 0, spent = false, turnedAt = 0, wheeledAt = 0; // spent: this turn of the wheel has had its step
tour.addEventListener('wheel', (e) => { // down is the next step, up the one before; past the last one the page scrolls on, and back at its top the steps go on
  if (!e.cancelable) return;
  if (e.ctrlKey) { e.preventDefault(); if (live) zoomBy(Math.max(-NOTCH, Math.min(NOTCH, -e.deltaY * PINCH))); return; } // a pinch on a trackpad
  const now = e.timeStamp, y = e.deltaY * (e.deltaMode ? LINE_PX : 1), way = Math.sign(y);
  if (now - wheeledAt > PAUSE_MS) { pushed = 0; spent = false; } wheeledAt = now;
  if (scrollY > 1) { spent = true; turnedAt = now; return; }
  if (story.contains(e.target) && (way > 0 ? story.scrollTop + story.clientHeight < story.scrollHeight - 1 : story.scrollTop > 0)) return; // a long story scrolls first
  if (spent && (now - turnedAt < HOLD_MS || Math.abs(y) < STEP_PX)) { e.preventDefault(); return; } // small moves after a step are a swipe running out
  if (!way || !steps[index + way]) return;
  e.preventDefault(); pushed += y;
  if (Math.abs(pushed) >= STEP_PX) { pushed = 0; spent = true; turnedAt = now; go(index + way); }
}, { passive: false });
canvas.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false }); // two fingers zoom the 3D, not the page
canvas.addEventListener('pointerdown', (e) => { if (!live || e.button !== 0) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); held = fingers.size === 1 ? { x: e.clientX, y: e.clientY, far: 0 } : null; });
canvas.addEventListener('pointermove', (e) => {
  if (!live || !fingers.has(e.pointerId)) return;
  if (fingers.size === 2) { const was = spread(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); zoomBy(Math.log2(spread() / was)); return; }
  if (!held) return;
  const x = e.clientX - held.x, y = e.clientY - held.y; held = { x: e.clientX, y: e.clientY, far: held.far + Math.hypot(x, y) };
  turn(x / innerWidth * DRAG, y / innerWidth * DRAG); if (held.far > TAP_PX) hint.hidden = true;
});
canvas.addEventListener('pointerup', (e) => { if (held && live && held.far <= TAP_PX) turn((0.5 - e.clientX / innerWidth) * TAP_TURN, 0); held = null; });
canvas.addEventListener('lostpointercapture', (e) => { fingers.delete(e.pointerId); held = null; }); // also when the browser takes the drag over
canvas.addEventListener('keydown', (e) => {
  const z = { '+': NOTCH, '=': NOTCH, '-': -NOTCH }[e.key]; if (z && live && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomBy(z); return; }
  const way = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!way || !live) return;
  e.preventDefault(); turn(way[0] * KEY_TURN, way[1] * KEY_TURN);
});

name(); setLine(0);
if (document.readyState === 'complete') load(); else addEventListener('load', load, { once: true });
